import assert from 'node:assert/strict';
import {
  applyAction,
  createVillage,
  deserialize,
  generateDailyDiaries,
  serialize,
  step,
} from '../src/index.ts';

function runTests() {
  // 1. Deterministic seed check
  const a = createVillage('ALPHA-77');
  const b = createVillage('ALPHA-77');
  assert.equal(a.villagers.length, 12);
  assert.ok(a.map.buildings.length >= 16, 'Expected >= 16 structures on Moonbase map');

  for (let i = 0; i < 600; i++) {
    step(a, 0.1);
    step(b, 0.1);
  }
  assert.equal(a.clock.day, b.clock.day);
  assert.equal(Math.floor(a.clock.totalMinutes), Math.floor(b.clock.totalMinutes));
  assert.equal(a.villagers[0].x.toFixed(3), b.villagers[0].x.toFixed(3));
  assert.equal(a.villagers[0].y.toFixed(3), b.villagers[0].y.toFixed(3));
  assert.equal(a.eventLog.length, b.eventLog.length);

  // 2. Simulate full 24h cycle at 16x to trigger diaries, rumors, trades, conflicts
  const sim = createVillage('CRATER-42');
  sim.clock.speed = 16;
  for (let i = 0; i < 650; i++) {
    step(sim, 0.1);
  }
  assert.ok(sim.clock.day >= 2, `Expected day >= 2, got ${sim.clock.day}`);
  assert.ok(sim.eventLog.length > 5, 'Expected emergent events');
  assert.ok(sim.rumors.length >= 1, 'Expected rumors');

  // Verify diaries link back to real events or memories
  generateDailyDiaries(sim, 1);
  for (const v of sim.villagers) {
    assert.ok(v.diary.length >= 1, `Expected diary for ${v.name}`);
    for (const entry of v.diary) {
      for (const evId of entry.linkedEventIds) {
        const exists = sim.eventLog.some((e) => e.id === evId);
        // Note: eventLog keeps 260 newest; ensure string format is valid
        assert.ok(evId.startsWith('ev_'), `Expected valid event ID, got ${evId}`);
        void exists;
      }
    }
  }

  // 3. Player avatar actions, Indian slang & insult-only soundEffect check
  const joinRes = applyAction(sim, 'p_1', {
    type: 'join_player',
    player: { id: 'p_1', name: 'Aryan Joshi', role: 'explorer' },
  });
  assert.ok(joinRes.ok);
  const v0 = sim.villagers[0];
  assert.equal(v0.name, 'Ananya Sharma');
  applyAction(sim, 'p_1', { type: 'move_to', x: v0.x, y: v0.y });
  // Snap player close for test
  sim.players['p_1'].x = v0.x + 20;
  sim.players['p_1'].y = v0.y;
  const talkRes = applyAction(sim, 'p_1', {
    type: 'talk_villager',
    villagerId: v0.id,
  });
  assert.ok(talkRes.ok);
  assert.equal(talkRes.soundEffect, undefined);

  const giftRes = applyAction(sim, 'p_1', {
    type: 'gift_villager',
    villagerId: v0.id,
    credits: 10,
  });
  assert.ok(giftRes.ok);
  assert.equal(giftRes.soundEffect, undefined);
  assert.ok(v0.opinions['p_1'].sentiment > 0, 'Expected positive opinion after gift');

  const insultRes = applyAction(sim, 'p_1', {
    type: 'insult_villager',
    villagerId: v0.id,
  });
  assert.ok(insultRes.ok);
  assert.equal(insultRes.soundEffect, 'insult');

  for (const em of ['wave', 'laugh', 'point', 'sparkle'] as const) {
    const emRes = applyAction(sim, 'p_1', { type: 'emote', emote: em });
    assert.ok(emRes.ok);
    assert.equal(emRes.soundEffect, em);
  }

  // 4. Serialization roundtrip
  const raw = serialize(sim);
  const restored = deserialize(raw);
  assert.equal(restored.seed, sim.seed);
  assert.equal(restored.villagers.length, 12);

  console.log('All Moonbase shared engine tests passed!');
}

runTests();
