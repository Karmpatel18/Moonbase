import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  applyAction,
  buildAwaySummary,
  createVillage,
  deserialize,
  serialize,
  step,
  type PlayerAction,
  type PlayerActor,
  type VillageState,
} from '@moonbase/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data/rooms');
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');
fs.mkdirSync(DATA_DIR, { recursive: true });

interface ClientMeta {
  ws: WebSocket;
  playerId: string;
  playerName: string;
  roomCode: string;
  lastChatAt: number;
}

interface Room {
  code: string;
  state: VillageState;
  hostId: string | null;
  locked: boolean;
  mutedNames: Set<string>;
  lastSeenByName: Map<string, { day: number; minute: number }>;
  clients: Map<string, ClientMeta>;
}

const rooms = new Map<string, Room>();

function sanitizeName(raw: unknown): string {
  const cleaned = String(raw ?? 'Visitor')
    .replace(/[^a-zA-Z0-9 _\-']/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || 'Visitor';
}

function generateRoomCode(): string {
  const prefixes = ['LUNA', 'CRAT', 'SOL', 'OAK', 'NOVA'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const num = 100 + Math.floor(Math.random() * 899);
  return `${prefix}-${num}`;
}

function roomFilePath(code: string): string {
  return path.join(DATA_DIR, `${code.replace(/[^A-Z0-9-]/g, '')}.json`);
}

function saveRoom(room: Room): void {
  try {
    const payload = {
      code: room.code,
      locked: room.locked,
      lastSeen: Array.from(room.lastSeenByName.entries()),
      stateRaw: serialize(room.state),
    };
    fs.writeFileSync(roomFilePath(room.code), JSON.stringify(payload), 'utf8');
  } catch {
    // Non-fatal persistence error
  }
}

function loadRoomIfExists(code: string): Room | null {
  const file = roomFilePath(code);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const state = deserialize(parsed.stateRaw);
    return {
      code,
      state,
      hostId: null,
      locked: Boolean(parsed.locked),
      mutedNames: new Set(),
      lastSeenByName: new Map(parsed.lastSeen ?? []),
      clients: new Map(),
    };
  } catch {
    return null;
  }
}

function getOrLoadRoom(code: string): Room | null {
  const existing = rooms.get(code);
  if (existing) return existing;
  const loaded = loadRoomIfExists(code);
  if (loaded) rooms.set(code, loaded);
  return loaded;
}

function buildTickPatch(state: VillageState) {
  return {
    version: state.version,
    seed: state.seed,
    rng: state.rng,
    clock: state.clock,
    villagers: state.villagers,
    players: state.players,
    rumors: state.rumors,
    eventLog: state.eventLog,
    activeEvent: state.activeEvent,
    lastDiaryDay: state.lastDiaryDay,
    nextEntitySeq: state.nextEntitySeq,
  };
}

function broadcast(room: Room, payload: unknown): void {
  const msg = JSON.stringify(payload);
  for (const c of room.clients.values()) {
    if (c.ws.readyState === 1) c.ws.send(msg);
  }
}

function broadcastPeers(room: Room): void {
  const peers = Array.from(room.clients.values()).map((c) => ({
    id: c.playerId,
    name: c.playerName,
    muted: room.mutedNames.has(c.playerName.toLowerCase()),
  }));
  broadcast(room, { type: 'peers', peers });
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    activeRooms: rooms.size,
  });
});

app.get('/api/rooms', (_req, res) => {
  res.json(
    Array.from(rooms.values()).map((r) => ({
      code: r.code,
      players: r.clients.size,
      day: r.state.clock.day,
      locked: r.locked,
    }))
  );
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let playerSeq = 1;

wss.on('connection', (ws) => {
  let meta: ClientMeta | null = null;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));

      if (msg.type === 'create_room' || msg.type === 'join_room') {
        const playerName = sanitizeName(msg.playerName);
        const suitColor = String(msg.suitColor ?? '#38bdf8');
        const role: PlayerActor['role'] = msg.role ?? 'explorer';
        let room: Room | null = null;

        if (msg.type === 'create_room') {
          let code = generateRoomCode();
          while (rooms.has(code)) code = generateRoomCode();
          const state = createVillage(String(msg.seed || code));
          room = {
            code,
            state,
            hostId: null,
            locked: false,
            mutedNames: new Set(),
            lastSeenByName: new Map(),
            clients: new Map(),
          };
          rooms.set(code, room);
        } else {
          const code = String(msg.roomCode ?? '')
            .trim()
            .toUpperCase();
          room = getOrLoadRoom(code);
          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: `Room ${code} not found.` }));
            return;
          }
          if (room.locked) {
            ws.send(JSON.stringify({ type: 'error', message: `Room ${code} is locked by host.` }));
            return;
          }
        }

        const playerId = `p_${++playerSeq}`;
        if (!room.hostId) room.hostId = playerId;

        const awayRecord = room.lastSeenByName.get(playerName.toLowerCase());
        const awaySummary = awayRecord
          ? buildAwaySummary(room.state, awayRecord.day, awayRecord.minute)
          : [];

        applyAction(room.state, playerId, {
          type: 'join_player',
          player: {
            id: playerId,
            name: playerName,
            suitColor,
            role,
            isHost: room.hostId === playerId,
          },
        });

        meta = {
          ws,
          playerId,
          playerName,
          roomCode: room.code,
          lastChatAt: 0,
        };
        room.clients.set(playerId, meta);

        ws.send(
          JSON.stringify({
            type: 'room_joined',
            roomCode: room.code,
            playerId,
            isHost: room.hostId === playerId,
            locked: room.locked,
            awaySummary,
            state: room.state,
          })
        );
        broadcastPeers(room);
        saveRoom(room);
        return;
      }

      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;

      if (msg.type === 'action') {
        const action = msg.action as PlayerAction;
        if (!action || typeof action.type !== 'string') return;
        if (
          action.type === 'set_speaking' &&
          room.mutedNames.has(meta.playerName.toLowerCase())
        ) {
          return;
        }
        const res = applyAction(room.state, meta.playerId, action);
        if (!res.ok) {
          ws.send(JSON.stringify({ type: 'notice', text: res.message }));
        } else {
          if (res.soundEffect) {
            broadcast(room, { type: 'sfx', kind: res.soundEffect });
          }
          if (
            action.type !== 'move_dir' &&
            action.type !== 'move_to' &&
            action.type !== 'stop' &&
            action.type !== 'set_speaking'
          ) {
            broadcast(room, { type: 'tick', patch: buildTickPatch(room.state) });
            if (
              action.type === 'set_speed' ||
              action.type === 'trigger_event' ||
              action.type === 'talk_villager' ||
              action.type === 'gift_villager' ||
              action.type === 'trade_villager' ||
              action.type === 'help_villager' ||
              action.type === 'insult_villager' ||
              action.type === 'apologize_villager' ||
              action.type === 'spread_rumor'
            ) {
              ws.send(JSON.stringify({ type: 'notice', text: res.message }));
            }
          }
        }
      } else if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      } else if (msg.type === 'chat') {
        const now = Date.now();
        if (now - meta.lastChatAt < 500) return; // Rate limit
        meta.lastChatAt = now;
        if (room.mutedNames.has(meta.playerName.toLowerCase())) {
          ws.send(JSON.stringify({ type: 'notice', text: 'You are muted by the room host.' }));
          return;
        }
        const text = String(msg.text ?? '').trim().slice(0, 180);
        if (!text) return;
        const proximity = Boolean(msg.proximity);

        applyAction(room.state, meta.playerId, {
          type: 'chat_bubble',
          text,
        });

        const sender = room.state.players[meta.playerId];
        const chatPayload = {
          type: 'chat',
          message: {
            id: `chat_${now}_${meta.playerId}`,
            senderId: meta.playerId,
            senderName: meta.playerName,
            text,
            proximity,
            timestamp: now,
          },
        };

        for (const c of room.clients.values()) {
          if (c.ws.readyState !== 1) continue;
          if (proximity && sender) {
            const target = room.state.players[c.playerId];
            if (target && Math.hypot(sender.x - target.x, sender.y - target.y) > 440) {
              continue;
            }
          }
          c.ws.send(JSON.stringify(chatPayload));
        }
      } else if (msg.type === 'rtc_signal') {
        const target = room.clients.get(String(msg.toId ?? ''));
        if (target && target.ws.readyState === 1) {
          target.ws.send(
            JSON.stringify({
              type: 'rtc_signal',
              fromId: meta.playerId,
              signalType: msg.signalType,
              data: msg.data,
            })
          );
        }
      } else if (msg.type === 'host_cmd') {
        if (room.hostId !== meta.playerId) {
          ws.send(JSON.stringify({ type: 'notice', text: 'Only the room host can do that.' }));
          return;
        }
        if (msg.command === 'lock') {
          room.locked = Boolean(msg.locked);
          broadcast(room, {
            type: 'notice',
            text: room.locked ? 'Room locked by host.' : 'Room unlocked by host.',
          });
        } else if (msg.command === 'mute' && msg.targetId) {
          const target = room.clients.get(String(msg.targetId));
          if (target) {
            const key = target.playerName.toLowerCase();
            if (room.mutedNames.has(key)) room.mutedNames.delete(key);
            else room.mutedNames.add(key);
            broadcastPeers(room);
            broadcast(room, {
              type: 'notice',
              text: `${target.playerName} mute toggled by host.`,
            });
          }
        } else if (msg.command === 'kick' && msg.targetId) {
          const target = room.clients.get(String(msg.targetId));
          if (target) {
            target.ws.send(JSON.stringify({ type: 'kicked', reason: 'Kicked by host.' }));
            target.ws.close();
          }
        }
      }
    } catch {
      // Ignore malformed messages
    }
  });

  ws.on('close', () => {
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    room.lastSeenByName.set(meta.playerName.toLowerCase(), {
      day: room.state.clock.day,
      minute: room.state.clock.hour * 60 + Math.floor(room.state.clock.minute),
    });
    room.clients.delete(meta.playerId);
    applyAction(room.state, meta.playerId, {
      type: 'leave_player',
      playerId: meta.playerId,
    });

    if (room.hostId === meta.playerId) {
      const nextClient = room.clients.values().next().value as ClientMeta | undefined;
      room.hostId = nextClient ? nextClient.playerId : null;
      if (nextClient) {
        nextClient.ws.send(JSON.stringify({ type: 'notice', text: 'You are now the room host.' }));
      }
    }

    broadcastPeers(room);
    saveRoom(room);
  });
});

// Authoritative server tick (10 Hz sim, 5 Hz lightweight tick broadcast without static map)
let tickStep = 0;
setInterval(() => {
  tickStep++;
  for (const room of rooms.values()) {
    if (room.clients.size === 0) continue;
    step(room.state, 0.1);
    if (tickStep % 2 === 0) {
      broadcast(room, { type: 'tick', patch: buildTickPatch(room.state) });
    }
  }
  if (tickStep >= 50) {
    tickStep = 0;
    for (const room of rooms.values()) {
      if (room.clients.size > 0) {
        saveRoom(room);
        for (const c of room.clients.values()) {
          if (c.ws.readyState === 1) c.ws.ping();
        }
      }
    }
  }
}, 100);

const PORT = Number(process.env.PORT ?? 3001);
server.listen(PORT, () => {
  console.log(`Moonbase Craterlight server listening on http://localhost:${PORT}`);
});
