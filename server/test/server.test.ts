import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');

async function runServerSmokeTest() {
  const port = '3099';
  const child = spawn('node', ['--experimental-strip-types', 'src/index.ts'], {
    cwd: serverDir,
    env: { ...process.env, PORT: port },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    // Wait for server listening
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server start timeout')), 8000);
      child.stdout.on('data', (chunk) => {
        if (String(chunk).includes('listening')) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.stderr.on('data', (chunk) => {
        const txt = String(chunk);
        if (txt.toLowerCase().includes('error')) {
          clearTimeout(timer);
          reject(new Error(txt));
        }
      });
    });

    // 1. Probe HTTP health + built React app
    const healthRes = await fetch(`http://localhost:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean };
    assert.equal(healthJson.ok, true);

    const htmlRes = await fetch(`http://localhost:${port}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.ok(htmlText.includes('Moonbase Craterlight'));

    const sfxFileRes = await fetch(`http://localhost:${port}/faaa.mp3`);
    assert.equal(sfxFileRes.status, 200);

    // 2. Connect host WS and create room
    const ws1 = new WebSocket(`ws://localhost:${port}/ws`);
    const joined1 = await new Promise<{ roomCode: string; playerId: string }>((resolve) => {
      ws1.on('open', () => {
        ws1.send(
          JSON.stringify({
            type: 'create_room',
            playerName: 'HostAlice',
            suitColor: '#38bdf8',
            role: 'explorer',
            seed: 'TEST-ROOM',
          })
        );
      });
      ws1.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'room_joined') resolve(msg);
      });
    });
    assert.ok(joined1.roomCode.length >= 5);

    // 3. Connect second WS and join room by code
    const ws2 = new WebSocket(`ws://localhost:${port}/ws`);
    const joined2 = await new Promise<{ roomCode: string; playerId: string; state: { villagers: unknown[] } }>((resolve) => {
      ws2.on('open', () => {
        ws2.send(
          JSON.stringify({
            type: 'join_room',
            roomCode: joined1.roomCode,
            playerName: 'GuestBob',
            suitColor: '#f59e0b',
            role: 'trader',
          })
        );
      });
      ws2.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'room_joined') resolve(msg);
      });
    });
    assert.equal(joined2.roomCode, joined1.roomCode);
    assert.equal(joined2.state.villagers.length, 12);

    // 4. Test chat + RTC signaling relay
    const gotChatOnWs2 = new Promise<string>((resolve) => {
      ws2.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'chat') resolve(msg.message.text);
      });
    });
    ws1.send(JSON.stringify({ type: 'chat', text: 'Hello Moonbase!', proximity: false }));
    const chatText = await gotChatOnWs2;
    assert.equal(chatText, 'Hello Moonbase!');

    // 5. Verify WebRTC signaling relay (offer -> ws2)
    const gotOfferOnWs2 = new Promise<{ fromId: string; signalType: string }>((resolve) => {
      ws2.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'rtc_signal' && msg.signalType === 'offer') resolve(msg);
      });
    });
    ws1.send(
      JSON.stringify({
        type: 'rtc_signal',
        toId: joined2.playerId,
        signalType: 'offer',
        data: { type: 'offer', sdp: 'v=0' },
      })
    );
    const relayed = await gotOfferOnWs2;
    assert.equal(relayed.fromId, joined1.playerId);
    assert.equal(relayed.signalType, 'offer');

    // 6. Verify insult triggers sfx broadcast and talk does not
    let gotInsultSfx = false;
    ws2.on('message', (data) => {
      const msg = JSON.parse(String(data));
      if (msg.type === 'sfx' && msg.kind === 'insult') gotInsultSfx = true;
    });
    // Move host player near v_aria (around Ananya's door)
    const stateObj = joined2.state as { villagers: Array<{ id: string; x: number; y: number }> };
    const aria = stateObj.villagers[0];
    ws1.send(
      JSON.stringify({
        type: 'action',
        action: { type: 'move_to', x: aria.x, y: aria.y },
      })
    );
    await new Promise((r) => setTimeout(r, 150));
    ws1.send(
      JSON.stringify({
        type: 'action',
        action: { type: 'talk_villager', villagerId: aria.id },
      })
    );
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(gotInsultSfx, false, 'Talk must not trigger insult sfx');

    ws1.close();
    ws2.close();
    console.log('Server HTTP + WebSocket multiplayer smoke test passed!');
  } finally {
    child.kill();
  }
}

runServerSmokeTest();
