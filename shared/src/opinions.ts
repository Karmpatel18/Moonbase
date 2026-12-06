import type {
  Memory,
  MemorySourceType,
  Opinion,
  RelationshipState,
  Villager,
} from './types.ts';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function deriveRelationshipState(
  trust: number,
  affection: number,
  respect: number
): { sentiment: number; state: RelationshipState } {
  const sentiment = Math.round(trust * 0.4 + affection * 0.4 + respect * 0.2);
  let state: RelationshipState = 'neutral';
  if (sentiment >= 60 && trust >= 40) state = 'close friend';
  else if (sentiment >= 32) state = 'friend';
  else if (sentiment >= 12) state = 'friendly';
  else if (sentiment <= -55) state = 'estranged';
  else if (sentiment <= -28) state = 'rival';
  else if (sentiment <= -12 || trust <= -22) state = 'wary';
  return { sentiment, state };
}

export function ensureOpinion(v: Villager, targetId: string, day: number): Opinion {
  let op = v.opinions[targetId];
  if (!op) {
    op = {
      targetId,
      trust: 0,
      affection: 0,
      respect: 0,
      sentiment: 0,
      state: 'neutral',
      lastInteractionDay: day,
    };
    v.opinions[targetId] = op;
  }
  return op;
}

export function shiftOpinion(
  v: Villager,
  targetId: string,
  day: number,
  dTrust: number,
  dAffection: number,
  dRespect: number
): Opinion {
  const op = ensureOpinion(v, targetId, day);
  op.trust = clamp(Math.round(op.trust + dTrust), -100, 100);
  op.affection = clamp(Math.round(op.affection + dAffection), -100, 100);
  op.respect = clamp(Math.round(op.respect + dRespect), -100, 100);
  const derived = deriveRelationshipState(op.trust, op.affection, op.respect);
  op.sentiment = derived.sentiment;
  op.state = derived.state;
  op.lastInteractionDay = day;
  return op;
}

export function addMemory(
  v: Villager,
  input: {
    id: string;
    eventId: string;
    day: number;
    hour: number;
    whoIds: string[];
    what: string;
    whereId: string;
    whereName: string;
    emotionalWeight: number;
    certainty: number;
    sourceType: MemorySourceType;
    sourceId?: string;
    rumorId?: string;
    summary: string;
  }
): Memory {
  const mem: Memory = {
    ...input,
    strength: clamp(0.45 + Math.abs(input.emotionalWeight) * 0.055, 0.35, 1),
  };
  v.memories.unshift(mem);
  // Cap memory count per villager while keeping high-impact memories
  if (v.memories.length > 36) {
    v.memories.sort((a, b) => {
      const scoreA = a.strength * 2 + (a.day === input.day ? 1.5 : 0);
      const scoreB = b.strength * 2 + (b.day === input.day ? 1.5 : 0);
      return scoreB - scoreA;
    });
    v.memories.length = 36;
  }
  return mem;
}

export function fadeMemoriesAndMood(v: Villager): void {
  // Called once per day rollover
  for (const m of v.memories) {
    const persistence = Math.abs(m.emotionalWeight) >= 6 ? 0.04 : 0.11;
    m.strength = clamp(m.strength - persistence, 0.05, 1);
    if (m.sourceType === 'heard') {
      m.certainty = clamp(m.certainty - 0.05, 0.15, 1);
    }
  }
  v.memories = v.memories.filter((m) => m.strength > 0.12);

  // Grudges slowly cool slightly toward 0 unless renewed
  for (const op of Object.values(v.opinions)) {
    if (op.affection < 0) op.affection = Math.min(0, op.affection + 1);
    if (op.trust < 0) op.trust = Math.min(0, op.trust + 1);
    const derived = deriveRelationshipState(op.trust, op.affection, op.respect);
    op.sentiment = derived.sentiment;
    op.state = derived.state;
  }
  v.mood = Math.round(v.mood * 0.85);
}
