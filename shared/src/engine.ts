import { generateDailyDiaries } from './diary.ts';
import { addMemory, clamp, ensureOpinion, fadeMemoriesAndMood, shiftOpinion } from './opinions.ts';
import { findPath, isWalkableTile, worldToTile } from './pathfinding.ts';
import { chance, createRng, nextInt, pickOne } from './rng.ts';
import { passRumorBetween, spawnRumor } from './rumors.ts';
import type {
  ActionResult,
  Building,
  EmoteKind,
  EventCategory,
  EventLogEntry,
  LocationTag,
  PersonalityTrait,
  PlayerAction,
  PlayerActor,
  VillageGlobalEventKind,
  VillageState,
  Villager,
} from './types.ts';
import { createWorldMap, PLAZA_CENTER, WORLD_HEIGHT, WORLD_WIDTH } from './world.ts';

interface VillagerTemplate {
  id: string;
  name: string;
  age: number;
  job: string;
  traits: [PersonalityTrait, PersonalityTrait];
  homeId: string;
  workId: string;
  produces: string;
  suitColor: string;
  visorColor: string;
  startCredits: number;
}

const VILLAGER_TEMPLATES: VillagerTemplate[] = [
  {
    id: 'v_aria',
    name: 'Ananya Sharma',
    age: 32,
    job: 'Hydroponicist',
    traits: ['kind', 'curious'],
    homeId: 'hab_north_1',
    workId: 'greenhouse_alpha',
    produces: 'hydro_greens',
    suitColor: '#58b895',
    visorColor: '#aef3ff',
    startCredits: 42,
  },
  {
    id: 'v_bram',
    name: 'Vikram Deshmukh',
    age: 45,
    job: 'Solar Engineer',
    traits: ['grumpy', 'honest'],
    homeId: 'hab_east_1',
    workId: 'solar_farm',
    produces: 'power_cell',
    suitColor: '#d4823a',
    visorColor: '#ffe08a',
    startCredits: 50,
  },
  {
    id: 'v_cora',
    name: 'Meera Nair',
    age: 28,
    job: 'Comms Officer',
    traits: ['gossipy', 'curious'],
    homeId: 'hab_north_2',
    workId: 'comm_station',
    produces: 'data_chip',
    suitColor: '#8d6bd6',
    visorColor: '#c9f0ff',
    startCredits: 46,
  },
  {
    id: 'v_dax',
    name: 'Rohan Kulkarni',
    age: 38,
    job: 'Crystal Miner',
    traits: ['proud', 'grumpy'],
    homeId: 'hab_south_1',
    workId: 'landing_pad',
    produces: 'blue_crystal',
    suitColor: '#4888d4',
    visorColor: '#a6e9ff',
    startCredits: 54,
  },
  {
    id: 'v_elena',
    name: 'Dr. Kavya Iyer',
    age: 41,
    job: 'Med-Bay Healer',
    traits: ['kind', 'honest'],
    homeId: 'hab_west_1',
    workId: 'med_bay',
    produces: 'med_gel',
    suitColor: '#e06b7f',
    visorColor: '#d9fbff',
    startCredits: 48,
  },
  {
    id: 'v_finn',
    name: 'Kabir Malhotra',
    age: 26,
    job: 'Cargo Pilot',
    traits: ['proud', 'curious'],
    homeId: 'hab_south_2',
    workId: 'landing_pad',
    produces: 'alloy_part',
    suitColor: '#4c99c9',
    visorColor: '#ffe699',
    startCredits: 52,
  },
  {
    id: 'v_gwen',
    name: 'Priya Chatterjee',
    age: 35,
    job: 'Chai Cantina Host',
    traits: ['gossipy', 'kind'],
    homeId: 'hab_plaza_nw',
    workId: 'cantina_hub',
    produces: 'moon_tea',
    suitColor: '#d9695b',
    visorColor: '#fff1b8',
    startCredits: 60,
  },
  {
    id: 'v_hugo',
    name: 'Balwinder Singh',
    age: 50,
    job: 'Habitat Builder',
    traits: ['honest', 'grumpy'],
    homeId: 'hab_west_2',
    workId: 'hab_west_2',
    produces: 'seal_kit',
    suitColor: '#c79b3b',
    visorColor: '#d4f6ff',
    startCredits: 49,
  },
  {
    id: 'v_iris',
    name: 'Nandini Patel',
    age: 24,
    job: 'Astro-Baker',
    traits: ['kind', 'gossipy'],
    homeId: 'hab_plaza_sw',
    workId: 'hab_plaza_sw',
    produces: 'lunar_bread',
    suitColor: '#e0895c',
    visorColor: '#fff5d1',
    startCredits: 44,
  },
  {
    id: 'v_jude',
    name: 'Arjun Reddy',
    age: 30,
    job: 'Quartermaster',
    traits: ['proud', 'honest'],
    homeId: 'hab_plaza_se',
    workId: 'med_bay',
    produces: 'ration_pack',
    suitColor: '#5773ba',
    visorColor: '#c5ebff',
    startCredits: 66,
  },
  {
    id: 'v_kira',
    name: 'Zoya Khan',
    age: 34,
    job: 'Transit Operator',
    traits: ['curious', 'gossipy'],
    homeId: 'hab_east_2',
    workId: 'transit_tunnel',
    produces: 'transit_pass',
    suitColor: '#56a6c7',
    visorColor: '#d2f8ff',
    startCredits: 47,
  },
  {
    id: 'v_leo',
    name: 'Cmdr. Aarav Verma',
    age: 47,
    job: 'Base Commander',
    traits: ['proud', 'curious'],
    homeId: 'cmd_residence',
    workId: 'cmd_residence',
    produces: 'star_chart',
    suitColor: '#4060a6',
    visorColor: '#ffe9a6',
    startCredits: 70,
  },
];

export const ITEM_LABELS: Record<string, string> = {
  hydro_greens: 'Hydro Greens',
  power_cell: 'Power Cell',
  data_chip: 'Data Chip',
  blue_crystal: 'Blue Crystal',
  med_gel: 'Med-Gel',
  alloy_part: 'Alloy Part',
  moon_tea: 'Moon Tea',
  seal_kit: 'Seal Kit',
  lunar_bread: 'Lunar Bread',
  ration_pack: 'Ration Pack',
  transit_pass: 'Transit Pass',
  star_chart: 'Star Chart',
};

const BASE_PRICES: Record<string, number> = {
  hydro_greens: 6,
  power_cell: 10,
  data_chip: 9,
  blue_crystal: 14,
  med_gel: 11,
  alloy_part: 12,
  moon_tea: 5,
  seal_kit: 10,
  lunar_bread: 6,
  ration_pack: 7,
  transit_pass: 8,
  star_chart: 13,
};

function findBuilding(state: VillageState, id: string): Building {
  return state.map.buildings.find((b) => b.id === id) ?? state.map.buildings[0];
}

function getNearestBuilding(state: VillageState, x: number, y: number): Building {
  let best = state.map.buildings[0];
  let bestDist = Infinity;
  for (const b of state.map.buildings) {
    const d = Math.hypot(b.doorX - x, b.doorY - y);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

function pushEvent(
  state: VillageState,
  category: EventCategory,
  actorIds: string[],
  location: Building,
  text: string,
  notable: boolean
): EventLogEntry {
  state.nextEntitySeq++;
  const entry: EventLogEntry = {
    id: `ev_${state.nextEntitySeq}`,
    day: state.clock.day,
    hour: state.clock.hour,
    minute: Math.floor(state.clock.minute),
    category,
    actorIds,
    locationId: location.id,
    locationName: location.name,
    text,
    notable,
  };
  state.eventLog.unshift(entry);
  if (state.eventLog.length > 260) {
    state.eventLog.length = 260;
  }
  return entry;
}

function getActorName(state: VillageState, id: string): string {
  return (
    state.villagers.find((v) => v.id === id)?.name ??
    state.players[id]?.name ??
    'Unknown'
  );
}

export function createVillage(seed = 'SOL-2049'): VillageState {
  const rng = createRng(seed);
  const map = createWorldMap(rng);

  const villagers: Villager[] = VILLAGER_TEMPLATES.map((tpl) => {
    const home = map.buildings.find((b) => b.id === tpl.homeId) ?? map.buildings[0];
    home.occupantIds.push(tpl.id);

    return {
      id: tpl.id,
      name: tpl.name,
      age: tpl.age,
      job: tpl.job,
      traits: tpl.traits,
      homeId: tpl.homeId,
      workId: tpl.workId,
      produces: tpl.produces,
      suitColor: tpl.suitColor,
      visorColor: tpl.visorColor,
      x: home.doorX + nextInt(rng, -18, 18),
      y: home.doorY + nextInt(rng, -18, 18),
      vx: 0,
      vy: 0,
      facing: 0,
      walkPhase: 0,
      path: [],
      targetBuildingId: null,
      targetActorId: null,
      activity: 'wandering',
      activityLabel: 'Checking airlock seals',
      activityTimer: 2 + nextInt(rng, 0, 5),
      interactionCooldown: nextInt(rng, 2, 8),
      needs: {
        hunger: nextInt(rng, 68, 92),
        energy: nextInt(rng, 70, 95),
        social: nextInt(rng, 52, 86),
        comfort: nextInt(rng, 68, 92),
        purpose: nextInt(rng, 55, 85),
      },
      mood: nextInt(rng, -6, 18),
      credits: tpl.startCredits,
      inventory: {
        [tpl.produces]: 2,
        ration_pack: 1,
      },
      opinions: {},
      memories: [],
      believedRumorIds: [],
      diary: [],
      emote: 'none',
      emoteTimer: 0,
    };
  });

  // Seed initial subtle Moonbase acquaintanceships deterministically
  for (const a of villagers) {
    for (const b of villagers) {
      if (a.id === b.id) continue;
      const op = ensureOpinion(a, b.id, 1);
      const base = nextInt(rng, -10, 22);
      shiftOpinion(a, b.id, 1, base, base + nextInt(rng, -8, 10), nextInt(rng, -6, 15));
      op.lastInteractionDay = 1;
    }
  }

  const state: VillageState = {
    version: 1,
    seed: String(seed),
    rng,
    clock: {
      day: 1,
      hour: 7,
      minute: 15,
      totalMinutes: 7 * 60 + 15,
      speed: 1,
    },
    map,
    villagers,
    players: {},
    rumors: [],
    eventLog: [],
    activeEvent: {
      kind: 'none',
      title: 'Clear Lunar Cycle',
      description: 'Solar arrays nominal and transit airlocks clear.',
      hoursRemaining: 0,
    },
    lastDiaryDay: 0,
    nextEntitySeq: 1,
  };

  const plaza = findBuilding(state, 'plaza_central');
  pushEvent(
    state,
    'world',
    [],
    plaza,
    `Sol 1 begins at Moonbase Craterlight (seed ${seed}). Twelve crew members awaken for shift.`,
    true
  );

  // Give an initial spark rumor so the tracer and gossip web start alive early
  const initEv = pushEvent(
    state,
    'world',
    ['v_dax'],
    findBuilding(state, 'landing_pad'),
    `Rohan Kulkarni logged an unusually bright blue crystal reading near the southern ridge.`,
    true
  );
  spawnRumor(state, {
    originEventId: initEv.id,
    originatorId: 'v_cora',
    subjectId: 'v_dax',
    claimType: 'secret_discovery',
    severity: 2,
    text: `Rohan Kulkarni found a glowing crystal seam and kept the location hush-hush, yaar`,
  });

  return state;
}

function chooseLocationForTag(state: VillageState, v: Villager, tag: LocationTag): Building {
  const candidates = state.map.buildings.filter((b) => b.tags.includes(tag));
  if (candidates.length === 0) return findBuilding(state, 'plaza_central');
  if (tag === 'home') return findBuilding(state, v.homeId);
  if (tag === 'work') return findBuilding(state, v.workId);
  return pickOne(state.rng, candidates);
}

function decideNextGoal(state: VillageState, v: Villager): void {
  const hour = state.clock.hour;
  const isNight = hour >= 22 || hour < 6;
  const isWorkHours = hour >= 8 && hour < 17;
  const isEvening = hour >= 17 && hour < 22;

  // Score candidate goals via utility AI
  const scores: Array<{
    key: 'sleep' | 'eat' | 'work' | 'social' | 'medical' | 'relax';
    score: number;
  }> = [
    {
      key: 'sleep',
      score:
        (100 - v.needs.energy) * 1.45 +
        (isNight ? 48 : 0) +
        (v.needs.energy < 22 ? 60 : 0),
    },
    {
      key: 'eat',
      score:
        (100 - v.needs.hunger) * 1.4 +
        (hour === 7 || hour === 12 || hour === 18 ? 22 : 0) +
        (v.needs.hunger < 24 ? 55 : 0),
    },
    {
      key: 'work',
      score:
        (100 - v.needs.purpose) * 0.95 +
        (isWorkHours ? 36 : -25) +
        (v.traits.includes('proud') ? 10 : 0),
    },
    {
      key: 'social',
      score:
        (100 - v.needs.social) * 1.15 +
        (isEvening ? 34 : 0) +
        (v.traits.includes('gossipy') ? 16 : 0) +
        (v.traits.includes('grumpy') ? -10 : 0),
    },
    {
      key: 'medical',
      score:
        (v.needs.comfort < 30 ? 48 : 8) +
        (state.activeEvent.kind === 'solar_flare' ? 14 : 0),
    },
    {
      key: 'relax',
      score: (100 - v.needs.comfort) * 0.9 + (isNight ? 15 : 8),
    },
  ];

  scores.sort((a, b) => b.score - a.score);
  const chosen = scores[0].key;

  let targetBuilding: Building;
  if (chosen === 'sleep') {
    targetBuilding = findBuilding(state, v.homeId);
    v.activity = 'sleeping';
    v.activityLabel = `Heading to ${targetBuilding.name} to sleep`;
    v.activityTimer = nextInt(state.rng, 10, 18);
  } else if (chosen === 'eat') {
    const hasSnack =
      (v.inventory.lunar_bread ?? 0) > 0 ||
      (v.inventory.ration_pack ?? 0) > 0 ||
      (v.inventory.hydro_greens ?? 0) > 0;
    targetBuilding = hasSnack
      ? chooseLocationForTag(state, v, 'food')
      : findBuilding(state, 'cantina_hub');
    v.activity = 'eating';
    v.activityLabel = `Going for a meal at ${targetBuilding.name}`;
    v.activityTimer = nextInt(state.rng, 6, 11);
  } else if (chosen === 'work') {
    targetBuilding = findBuilding(state, v.workId);
    v.activity = 'working';
    v.activityLabel = `Working shift at ${targetBuilding.name}`;
    v.activityTimer = nextInt(state.rng, 12, 20);
  } else if (chosen === 'social') {
    targetBuilding = chance(state.rng, 0.55)
      ? findBuilding(state, 'plaza_central')
      : findBuilding(state, 'cantina_hub');
    v.activity = 'chatting';
    v.activityLabel = `Visiting ${targetBuilding.name} to socialize`;
    v.activityTimer = nextInt(state.rng, 8, 14);
  } else if (chosen === 'medical') {
    targetBuilding = findBuilding(state, 'med_bay');
    v.activity = 'medical';
    v.activityLabel = `Checking in at Selene Med-Bay`;
    v.activityTimer = nextInt(state.rng, 7, 12);
  } else {
    targetBuilding = chance(state.rng, 0.5)
      ? findBuilding(state, v.homeId)
      : findBuilding(state, 'plaza_central');
    v.activity = 'resting';
    v.activityLabel = `Unwinding near ${targetBuilding.name}`;
    v.activityTimer = nextInt(state.rng, 7, 13);
  }

  v.targetBuildingId = targetBuilding.id;
  const jitterX = nextInt(state.rng, -24, 24);
  const jitterY = nextInt(state.rng, -24, 24);
  const goalX =
    targetBuilding.kind === 'plaza'
      ? PLAZA_CENTER.x + nextInt(state.rng, -110, 110)
      : targetBuilding.doorX + jitterX;
  const goalY =
    targetBuilding.kind === 'plaza'
      ? PLAZA_CENTER.y + nextInt(state.rng, -110, 110)
      : targetBuilding.doorY + jitterY;

  v.path = findPath(state.map, v.x, v.y, goalX, goalY);
}

function fulfillActivity(state: VillageState, v: Villager, simMinutesDelta: number): void {
  if (v.activity === 'sleeping') {
    v.needs.energy = clamp(v.needs.energy + simMinutesDelta * 0.34, 0, 100);
    v.needs.comfort = clamp(v.needs.comfort + simMinutesDelta * 0.22, 0, 100);
    if (chance(state.rng, 0.08)) {
      v.emote = 'sleep';
      v.emoteTimer = 2;
    }
  } else if (v.activity === 'eating') {
    v.needs.hunger = clamp(v.needs.hunger + simMinutesDelta * 0.65, 0, 100);
    v.needs.comfort = clamp(v.needs.comfort + simMinutesDelta * 0.15, 0, 100);
    // Consume food item if available or buy from cantina
    const foods = ['lunar_bread', 'hydro_greens', 'ration_pack', 'moon_tea'];
    const held = foods.find((f) => (v.inventory[f] ?? 0) > 0);
    if (held && v.activityTimer <= 1) {
      v.inventory[held] = Math.max(0, (v.inventory[held] ?? 1) - 1);
    } else if (!held && v.credits >= 5 && v.activityTimer <= 1) {
      v.credits -= 5;
    }
  } else if (v.activity === 'working') {
    v.needs.purpose = clamp(v.needs.purpose + simMinutesDelta * 0.38, 0, 100);
    if (chance(state.rng, 0.06)) {
      v.emote = 'work';
      v.emoteTimer = 2;
    }
    if (v.activityTimer <= 0.6) {
      v.inventory[v.produces] = (v.inventory[v.produces] ?? 0) + 1;
      v.credits += 4;
    }
  } else if (v.activity === 'medical') {
    v.needs.comfort = clamp(v.needs.comfort + simMinutesDelta * 0.55, 0, 100);
    v.needs.energy = clamp(v.needs.energy + simMinutesDelta * 0.2, 0, 100);
  } else if (v.activity === 'resting') {
    v.needs.comfort = clamp(v.needs.comfort + simMinutesDelta * 0.35, 0, 100);
    v.needs.energy = clamp(v.needs.energy + simMinutesDelta * 0.12, 0, 100);
  }
}

function tryVillagerInteraction(state: VillageState, a: Villager, b: Villager): void {
  const opAB = ensureOpinion(a, b.id, state.clock.day);
  const opBA = ensureOpinion(b, a.id, state.clock.day);
  const loc = getNearestBuilding(state, (a.x + b.x) / 2, (a.y + b.y) / 2);

  a.interactionCooldown = nextInt(state.rng, 14, 24);
  b.interactionCooldown = nextInt(state.rng, 14, 24);

  // Determine interaction type from opinions, traits, needs, and rumors
  const mutualSentiment = (opAB.sentiment + opBA.sentiment) / 2;

  // 1. Apology / Reconciliation if estranged or rival and one is kind/honest
  if (
    (opAB.sentiment <= -22 || opBA.sentiment <= -22) &&
    (a.traits.includes('kind') || a.traits.includes('honest')) &&
    chance(state.rng, 0.42)
  ) {
    const accepted = opBA.sentiment > -65 || chance(state.rng, 0.6);
    if (accepted) {
      shiftOpinion(a, b.id, state.clock.day, 12, 14, 8);
      shiftOpinion(b, a.id, state.clock.day, 15, 16, 10);
      a.mood = clamp(a.mood + 10, -100, 100);
      b.mood = clamp(b.mood + 12, -100, 100);
      a.emote = 'heart';
      b.emote = 'heart';
      a.emoteTimer = 3;
      b.emoteTimer = 3;
      a.activity = 'reconciling';
      b.activity = 'reconciling';
      a.activityLabel = `Made peace with ${b.name}`;
      b.activityLabel = `Made peace with ${a.name}`;

      const ev = pushEvent(
        state,
        'repair',
        [a.id, b.id],
        loc,
        `${a.name} apologized to ${b.name} at ${loc.name}, and they cleared the air.`,
        true
      );
      addMemory(a, {
        id: `mem_${++state.nextEntitySeq}`,
        eventId: ev.id,
        day: state.clock.day,
        hour: state.clock.hour,
        whoIds: [b.id],
        what: 'reconciled',
        whereId: loc.id,
        whereName: loc.name,
        emotionalWeight: 6,
        certainty: 1,
        sourceType: 'firsthand',
        summary: `I apologized to ${b.name} and we patched things up`,
      });
      addMemory(b, {
        id: `mem_${++state.nextEntitySeq}`,
        eventId: ev.id,
        day: state.clock.day,
        hour: state.clock.hour,
        whoIds: [a.id],
        what: 'reconciled',
        whereId: loc.id,
        whereName: loc.name,
        emotionalWeight: 7,
        certainty: 1,
        sourceType: 'firsthand',
        summary: `${a.name} apologized sincerely and we made peace`,
      });
      return;
    }
  }

  // 2. Argument if low sentiment or grumpy/proud clash
  const conflictChance =
    (mutualSentiment < -10 ? 0.36 : 0.08) +
    (a.traits.includes('grumpy') ? 0.08 : 0) +
    (b.traits.includes('proud') ? 0.06 : 0);

  if (chance(state.rng, conflictChance)) {
    shiftOpinion(a, b.id, state.clock.day, -12, -16, -8);
    shiftOpinion(b, a.id, state.clock.day, -12, -16, -8);
    a.mood = clamp(a.mood - 12, -100, 100);
    b.mood = clamp(b.mood - 12, -100, 100);
    a.emote = 'anger';
    b.emote = 'anger';
    a.emoteTimer = 3.2;
    b.emoteTimer = 3.2;
    a.activity = 'arguing';
    b.activity = 'arguing';
    a.activityLabel = `Arguing with ${b.name}`;
    b.activityLabel = `Arguing with ${a.name}`;

    const reasons = [
      'airlock scheduling',
      'solar power quotas',
      'missing depot rations',
      'noise near the residential domes',
    ];
    const reason = pickOne(state.rng, reasons);
    const ev = pushEvent(
      state,
      'conflict',
      [a.id, b.id],
      loc,
      `Kalesh alert! ${a.name} and ${b.name} had a full-on argument over ${reason} near ${loc.name}.`,
      true
    );
    addMemory(a, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [b.id],
      what: 'argued',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: -7,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `I argued fiercely with ${b.name} about ${reason}`,
    });
    addMemory(b, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [a.id],
      what: 'argued',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: -7,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${a.name} snapped at me over ${reason}`,
    });

    spawnRumor(state, {
      originEventId: ev.id,
      originatorId: a.id,
      subjectId: b.id,
      targetId: a.id,
      claimType: 'argued',
      severity: 2,
      text: `${b.name} picked a fight with ${a.name} over ${reason}`,
    });
    return;
  }

  // 3. Share Rumor if teller holds any rumor listener hasn't heard
  const shareableRumorId = a.believedRumorIds.find(
    (rid) => !b.believedRumorIds.includes(rid)
  );
  if (
    shareableRumorId &&
    chance(state.rng, a.traits.includes('gossipy') ? 0.58 : 0.28)
  ) {
    const rumor = state.rumors.find((r) => r.id === shareableRumorId);
    if (rumor && rumor.subjectId !== b.id) {
      const res = passRumorBetween(state, a, b, rumor, loc.id, loc.name);
      a.emote = 'whisper';
      b.emote = 'whisper';
      a.emoteTimer = 3;
      b.emoteTimer = 3;
      a.activity = 'gossiping';
      b.activity = 'gossiping';
      a.activityLabel = `Sharing rumor with ${b.name}`;
      b.activityLabel = `Listening to ${a.name}`;
      a.needs.social = clamp(a.needs.social + 14, 0, 100);
      b.needs.social = clamp(b.needs.social + 12, 0, 100);

      pushEvent(state, 'rumor', [a.id, b.id], loc, res.eventText, res.mutated);
      return;
    }
  }

  // 4. Trade if one has surplus produced goods
  const sellerItem = Object.keys(a.inventory).find(
    (k) => (a.inventory[k] ?? 0) >= 2 && (b.inventory[k] ?? 0) === 0
  );
  if (sellerItem && b.credits >= 5 && chance(state.rng, 0.48)) {
    const base = BASE_PRICES[sellerItem] ?? 8;
    const friendMod = opAB.sentiment > 20 ? -2 : opAB.sentiment < -10 ? 4 : 0;
    const supplyMod = (a.inventory[sellerItem] ?? 1) > 3 ? -1 : 1;
    const price = clamp(base + friendMod + supplyMod, 3, 22);
    const unfair = price > base + 2;

    if (b.credits >= price) {
      a.inventory[sellerItem] -= 1;
      b.inventory[sellerItem] = (b.inventory[sellerItem] ?? 0) + 1;
      b.credits -= price;
      a.credits += price;
      a.emote = 'coin';
      b.emote = 'coin';
      a.emoteTimer = 2.6;
      b.emoteTimer = 2.6;
      a.activity = 'trading';
      b.activity = 'trading';
      a.activityLabel = `Sold ${ITEM_LABELS[sellerItem] ?? sellerItem} to ${b.name}`;
      b.activityLabel = `Bought ${ITEM_LABELS[sellerItem] ?? sellerItem} from ${a.name}`;

      if (unfair) {
        shiftOpinion(b, a.id, state.clock.day, -8, -6, -4);
      } else {
        shiftOpinion(a, b.id, state.clock.day, 5, 4, 3);
        shiftOpinion(b, a.id, state.clock.day, 6, 5, 4);
      }

      const ev = pushEvent(
        state,
        'trade',
        [a.id, b.id],
        loc,
        `${a.name} traded ${ITEM_LABELS[sellerItem] ?? sellerItem} to ${b.name} for ${price} Cr${unfair ? ' (steep price!)' : ''}.`,
        unfair
      );
      addMemory(b, {
        id: `mem_${++state.nextEntitySeq}`,
        eventId: ev.id,
        day: state.clock.day,
        hour: state.clock.hour,
        whoIds: [a.id],
        what: unfair ? 'overcharged' : 'fair_trade',
        whereId: loc.id,
        whereName: loc.name,
        emotionalWeight: unfair ? -5 : 4,
        certainty: 1,
        sourceType: 'firsthand',
        summary: unfair
          ? `${a.name} charged me ${price} Cr for ${ITEM_LABELS[sellerItem] ?? sellerItem}`
          : `I bought ${ITEM_LABELS[sellerItem] ?? sellerItem} from ${a.name} for ${price} Cr`,
      });
      if (unfair) {
        spawnRumor(state, {
          originEventId: ev.id,
          originatorId: b.id,
          subjectId: a.id,
          targetId: b.id,
          claimType: 'cheated',
          severity: 2,
          text: `${a.name} overcharged ${b.name} (${price} Cr) for ${ITEM_LABELS[sellerItem] ?? sellerItem}`,
        });
      }
      return;
    }
  }

  // 5. Helpful aid if b is hungry or low comfort and a is kind
  if (
    (b.needs.hunger < 38 || b.needs.comfort < 35) &&
    a.traits.includes('kind') &&
    a.credits >= 8 &&
    chance(state.rng, 0.5)
  ) {
    b.needs.hunger = clamp(b.needs.hunger + 22, 0, 100);
    b.needs.comfort = clamp(b.needs.comfort + 18, 0, 100);
    shiftOpinion(b, a.id, state.clock.day, 10, 12, 8);
    shiftOpinion(a, b.id, state.clock.day, 5, 6, 4);
    a.emote = 'heart';
    b.emote = 'heart';
    a.emoteTimer = 2.8;
    b.emoteTimer = 2.8;
    const ev = pushEvent(
      state,
      'interaction',
      [a.id, b.id],
      loc,
      `${a.name} shared spare provisions with ${b.name} at ${loc.name}.`,
      true
    );
    addMemory(b, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [a.id],
      what: 'helped',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: 6,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${a.name} kindly shared spare provisions when I needed them`,
    });
    spawnRumor(state, {
      originEventId: ev.id,
      originatorId: b.id,
      subjectId: a.id,
      claimType: 'helped',
      severity: 2,
      text: `${a.name} helped ${b.name} out with emergency provisions`,
    });
    return;
  }

  // 6. Friendly chat / shared meal
  const isMealSpot = loc.id === 'cantina_hub' || loc.id === 'plaza_central';
  a.needs.social = clamp(a.needs.social + 20, 0, 100);
  b.needs.social = clamp(b.needs.social + 20, 0, 100);
  if (isMealSpot) {
    a.needs.hunger = clamp(a.needs.hunger + 12, 0, 100);
    b.needs.hunger = clamp(b.needs.hunger + 12, 0, 100);
  }
  shiftOpinion(a, b.id, state.clock.day, 3, 5, 2);
  shiftOpinion(b, a.id, state.clock.day, 3, 5, 2);
  a.mood = clamp(a.mood + 5, -100, 100);
  b.mood = clamp(b.mood + 5, -100, 100);
  a.emote = 'chat';
  b.emote = 'chat';
  a.emoteTimer = 2.5;
  b.emoteTimer = 2.5;
  a.activity = 'chatting';
  b.activity = 'chatting';
  a.activityLabel = isMealSpot ? `Sharing a meal with ${b.name}` : `Chatting with ${b.name}`;
  b.activityLabel = isMealSpot ? `Sharing a meal with ${a.name}` : `Chatting with ${a.name}`;

  const ev = pushEvent(
    state,
    'interaction',
    [a.id, b.id],
    loc,
    isMealSpot
      ? `Chai & gupshup! ${a.name} and ${b.name} shared masala moon tea at ${loc.name}.`
      : `Arey yaar! ${a.name} caught up with ${b.name} for quick gupshup near ${loc.name}.`,
    false
  );
  if (chance(state.rng, 0.35)) {
    addMemory(a, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [b.id],
      what: 'chatted',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: 3,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `Had a pleasant conversation with ${b.name}`,
    });
  }
}

export function step(state: VillageState, realDtSeconds: number): void {
  const dt = Math.min(realDtSeconds, 0.1);
  if (dt <= 0) return;

  // Player movement always runs even if sim paused? No, only if speed > 0 or players move smoothly
  const simSpeed = state.clock.speed;
  updatePlayers(state, dt);

  if (simSpeed === 0) return;

  // 1x = 1 real second = 2 sim minutes -> full 24h lunar cycle takes 12 real minutes at 1x, 45s at 16x
  const simMinutesDelta = dt * 2 * simSpeed;
  const prevHour = state.clock.hour;
  state.clock.minute += simMinutesDelta;
  state.clock.totalMinutes += simMinutesDelta;

  while (state.clock.minute >= 60) {
    state.clock.minute -= 60;
    state.clock.hour += 1;
    if (state.clock.hour >= 24) {
      state.clock.hour = 0;
      const finishedDay = state.clock.day;
      generateDailyDiaries(state, finishedDay);
      state.lastDiaryDay = finishedDay;
      for (const v of state.villagers) {
        fadeMemoriesAndMood(v);
      }
      state.clock.day += 1;
      pushEvent(
        state,
        'world',
        [],
        findBuilding(state, 'plaza_central'),
        `Sol ${state.clock.day} begins. Villagers recorded their Sol ${finishedDay} diaries.`,
        true
      );
    }
  }

  // Hourly global event decay & occasional ambient world event
  if (state.clock.hour !== prevHour) {
    if (state.activeEvent.hoursRemaining > 0) {
      state.activeEvent.hoursRemaining -= 1;
      if (state.activeEvent.hoursRemaining <= 0) {
        state.activeEvent = {
          kind: 'none',
          title: 'Clear Lunar Cycle',
          description: 'Solar arrays nominal and transit airlocks clear.',
          hoursRemaining: 0,
        };
      }
    } else if (state.clock.hour === 10 && chance(state.rng, 0.18)) {
      const kinds: VillageGlobalEventKind[] = [
        'solar_flare',
        'crystal_surge',
        'supply_drop',
        'meteor_shower',
      ];
      triggerWorldEvent(state, pickOne(state.rng, kinds));
    }
  }

  // Update villagers
  const moveSpeed = 76 * (simSpeed >= 16 ? 3.2 : simSpeed >= 4 ? 1.8 : 1);
  for (const v of state.villagers) {
    if (v.emoteTimer > 0) {
      v.emoteTimer = Math.max(0, v.emoteTimer - dt * Math.max(1, simSpeed * 0.5));
      if (v.emoteTimer === 0) v.emote = 'none';
    }
    if (v.interactionCooldown > 0) {
      v.interactionCooldown = Math.max(0, v.interactionCooldown - simMinutesDelta * 0.45);
    }

    // Decay needs
    const flareDrain = state.activeEvent.kind === 'solar_flare' ? 1.35 : 1;
    v.needs.hunger = clamp(v.needs.hunger - simMinutesDelta * 0.055, 0, 100);
    v.needs.energy = clamp(
      v.needs.energy - simMinutesDelta * (v.activity === 'sleeping' ? 0 : 0.048),
      0,
      100
    );
    v.needs.social = clamp(v.needs.social - simMinutesDelta * 0.045, 0, 100);
    v.needs.comfort = clamp(v.needs.comfort - simMinutesDelta * 0.036 * flareDrain, 0, 100);
    v.needs.purpose = clamp(v.needs.purpose - simMinutesDelta * 0.038, 0, 100);

    // Move along path
    if (v.path.length > 0) {
      const wp = v.path[0];
      const dx = wp.x - v.x;
      const dy = wp.y - v.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) {
        v.x = wp.x;
        v.y = wp.y;
        v.path.shift();
      } else {
        const stepDist = Math.min(dist, moveSpeed * dt);
        v.vx = (dx / dist) * moveSpeed;
        v.vy = (dy / dist) * moveSpeed;
        v.x += (dx / dist) * stepDist;
        v.y += (dy / dist) * stepDist;
        v.facing = Math.atan2(dy, dx);
        v.walkPhase += dt * 9;
      }
    } else {
      v.vx = 0;
      v.vy = 0;
      v.activityTimer -= simMinutesDelta * 0.14;
      fulfillActivity(state, v, simMinutesDelta);
      if (v.activityTimer <= 0) {
        decideNextGoal(state, v);
      }
    }
  }

  // Proximity villager-to-villager interactions
  for (let i = 0; i < state.villagers.length; i++) {
    const a = state.villagers[i];
    if (a.interactionCooldown > 0 || a.activity === 'sleeping') continue;
    for (let j = i + 1; j < state.villagers.length; j++) {
      const b = state.villagers[j];
      if (b.interactionCooldown > 0 || b.activity === 'sleeping') continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 58) {
        tryVillagerInteraction(state, a, b);
        break;
      }
    }
  }

  // Villagers notice nearby chatting/speaking players -> "whispering strangers" rumor
  const playerList = Object.values(state.players);
  if (playerList.length >= 2) {
    for (const v of state.villagers) {
      if (v.interactionCooldown > 0) continue;
      const nearPlayers = playerList.filter(
        (p) =>
          (p.speaking || (p.chatBubbleTimer ?? 0) > 0) &&
          Math.hypot(p.x - v.x, p.y - v.y) < 170
      );
      if (nearPlayers.length >= 2 && chance(state.rng, 0.02)) {
        v.interactionCooldown = 20;
        const loc = getNearestBuilding(state, v.x, v.y);
        const ev = pushEvent(
          state,
          'player',
          [v.id, nearPlayers[0].id, nearPlayers[1].id],
          loc,
          `${v.name} noticed ${nearPlayers[0].name} and ${nearPlayers[1].name} whispering near ${loc.name}.`,
          true
        );
        spawnRumor(state, {
          originEventId: ev.id,
          originatorId: v.id,
          subjectId: nearPlayers[0].id,
          targetId: nearPlayers[1].id,
          claimType: 'stranger_whisper',
          severity: 2,
          text: `off-world visitors ${nearPlayers[0].name} and ${nearPlayers[1].name} were whispering secrets near ${loc.name}`,
        });
      }
    }
  }
}

function updatePlayers(state: VillageState, dt: number): void {
  const speed = 155;
  for (const p of Object.values(state.players)) {
    if (p.emoteTimer > 0) {
      p.emoteTimer = Math.max(0, p.emoteTimer - dt);
      if (p.emoteTimer === 0) p.emote = 'none';
    }
    if ((p.chatBubbleTimer ?? 0) > 0) {
      p.chatBubbleTimer = Math.max(0, (p.chatBubbleTimer ?? 0) - dt);
      if (p.chatBubbleTimer === 0) p.chatBubble = undefined;
    }

    if (p.targetX !== null && p.targetY !== null) {
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) {
        p.x = p.targetX;
        p.y = p.targetY;
        p.targetX = null;
        p.targetY = null;
        p.vx = 0;
        p.vy = 0;
      } else {
        const stepDist = Math.min(dist, speed * dt);
        const nx = clamp(p.x + (dx / dist) * stepDist, 40, WORLD_WIDTH - 40);
        const ny = clamp(p.y + (dy / dist) * stepDist, 40, WORLD_HEIGHT - 40);
        const tile = worldToTile(state.map, nx, ny);
        if (isWalkableTile(state.map, tile.col, tile.row)) {
          p.x = nx;
          p.y = ny;
        } else {
          p.targetX = null;
          p.targetY = null;
        }
        p.vx = (dx / dist) * speed;
        p.vy = (dy / dist) * speed;
        p.facing = Math.atan2(dy, dx);
        p.walkPhase += dt * 11;
      }
    } else if (Math.abs(p.vx) > 0.1 || Math.abs(p.vy) > 0.1) {
      const nx = clamp(p.x + p.vx * dt, 40, WORLD_WIDTH - 40);
      const ny = clamp(p.y + p.vy * dt, 40, WORLD_HEIGHT - 40);
      const tile = worldToTile(state.map, nx, ny);
      if (isWalkableTile(state.map, tile.col, tile.row)) {
        p.x = nx;
        p.y = ny;
      }
      p.facing = Math.atan2(p.vy, p.vx);
      p.walkPhase += dt * 11;
    }
  }
}

export function triggerWorldEvent(
  state: VillageState,
  kind: VillageGlobalEventKind
): EventLogEntry | null {
  const plaza = findBuilding(state, 'plaza_central');
  if (kind === 'none') return null;

  const meta: Record<
    Exclude<VillageGlobalEventKind, 'none'>,
    { title: string; description: string; hours: number }
  > = {
    solar_flare: {
      title: 'Solar Flare Advisory',
      description: 'Charged particles increase suit comfort drain outdoors.',
      hours: 5,
    },
    crystal_surge: {
      title: 'Blue Crystal Resonance',
      description: 'Mineral veins emit heightened bioluminescent glow.',
      hours: 6,
    },
    supply_drop: {
      title: 'Orbital Supply Drop',
      description: 'Apollo-IX Pad received fresh credits & ration packs for crew.',
      hours: 4,
    },
    meteor_shower: {
      title: 'Lunar Meteor Shower',
      description: 'Streaking micrometeors light the sky; villagers gather to watch.',
      hours: 5,
    },
  };

  const info = meta[kind];
  state.activeEvent = {
    kind,
    title: info.title,
    description: info.description,
    hoursRemaining: info.hours,
  };

  if (kind === 'supply_drop') {
    for (const v of state.villagers) {
      v.inventory.ration_pack = (v.inventory.ration_pack ?? 0) + 1;
      v.credits += 8;
      v.mood = clamp(v.mood + 8, -100, 100);
    }
  } else if (kind === 'meteor_shower') {
    for (const v of state.villagers) {
      v.mood = clamp(v.mood + 6, -100, 100);
      v.emote = 'sparkle';
      v.emoteTimer = 3;
    }
  }

  return pushEvent(
    state,
    'world',
    [],
    plaza,
    `Moonbase Event — ${info.title}: ${info.description}`,
    true
  );
}

export function applyAction(
  state: VillageState,
  actorId: string,
  action: PlayerAction
): ActionResult {
  if (action.type === 'set_speed') {
    state.clock.speed = action.speed;
    return { ok: true, message: `Simulation speed set to ${action.speed}x` };
  }

  if (action.type === 'trigger_event') {
    const ev = triggerWorldEvent(state, action.kind);
    return { ok: true, message: ev ? ev.text : 'Cleared event', event: ev ?? undefined };
  }

  if (action.type === 'join_player') {
    const existing = state.players[action.player.id];
    if (existing) {
      existing.name = action.player.name;
      return { ok: true, message: `Reconnected ${existing.name}` };
    }
    const player: PlayerActor = {
      id: action.player.id,
      name: action.player.name,
      suitColor: action.player.suitColor ?? '#38bdf8',
      accentColor: action.player.accentColor ?? '#fbbf24',
      role: action.player.role ?? 'explorer',
      x: action.player.x ?? PLAZA_CENTER.x + 70,
      y: action.player.y ?? PLAZA_CENTER.y + 70,
      vx: 0,
      vy: 0,
      facing: 0,
      walkPhase: 0,
      targetX: null,
      targetY: null,
      credits: 60,
      inventory: { ration_pack: 2, blue_crystal: 1 },
      emote: 'wave',
      emoteTimer: 2.5,
      speaking: false,
      muted: false,
      isHost: action.player.isHost,
    };
    state.players[player.id] = player;
    const ev = pushEvent(
      state,
      'player',
      [player.id],
      findBuilding(state, 'plaza_central'),
      `${player.name} stepped out onto Central Lunar Plaza.`,
      true
    );
    return { ok: true, message: `Joined as ${player.name}`, event: ev };
  }

  if (action.type === 'leave_player') {
    const p = state.players[action.playerId];
    if (!p) return { ok: false, message: 'Player not found' };
    delete state.players[action.playerId];
    const ev = pushEvent(
      state,
      'player',
      [action.playerId],
      findBuilding(state, 'transit_tunnel'),
      `${p.name} departed via the Lunar Transit Tunnel.`,
      false
    );
    return { ok: true, message: `Removed ${p.name}`, event: ev };
  }

  const player = state.players[actorId];
  if (!player) return { ok: false, message: 'Player actor does not exist' };

  if (action.type === 'move_to') {
    player.targetX = clamp(action.x, 40, WORLD_WIDTH - 40);
    player.targetY = clamp(action.y, 40, WORLD_HEIGHT - 40);
    return { ok: true, message: 'Moving' };
  }

  if (action.type === 'move_dir') {
    player.targetX = null;
    player.targetY = null;
    const len = Math.hypot(action.dx, action.dy);
    if (len > 0.01) {
      player.vx = (action.dx / len) * 165;
      player.vy = (action.dy / len) * 165;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    return { ok: true, message: 'Moving' };
  }

  if (action.type === 'stop') {
    player.vx = 0;
    player.vy = 0;
    player.targetX = null;
    player.targetY = null;
    return { ok: true, message: 'Stopped' };
  }

  if (action.type === 'emote') {
    player.emote = action.emote as EmoteKind;
    player.emoteTimer = 3.2;
    const sfx =
      action.emote === 'wave' ||
      action.emote === 'laugh' ||
      action.emote === 'point' ||
      action.emote === 'sparkle'
        ? action.emote
        : undefined;
    return { ok: true, message: `Emote ${action.emote}`, soundEffect: sfx };
  }

  if (action.type === 'set_speaking') {
    player.speaking = action.speaking;
    return { ok: true, message: 'Speaking state updated' };
  }

  if (action.type === 'chat_bubble') {
    player.chatBubble = action.text.slice(0, 90);
    player.chatBubbleTimer = 5;
    return { ok: true, message: 'Chat bubble posted' };
  }

  // Player-to-villager interactions
  const v = state.villagers.find((x) => x.id === action.villagerId);
  if (!v) return { ok: false, message: 'Villager not found' };

  if (Math.hypot(player.x - v.x, player.y - v.y) > 190) {
    return { ok: false, message: `Arre yaar, walk closer to ${v.name} first!` };
  }

  const loc = getNearestBuilding(state, v.x, v.y);

  if (action.type === 'talk_villager') {
    const op = ensureOpinion(v, player.id, state.clock.day);
    const boost = player.role === 'mediator' ? 8 : 5;
    shiftOpinion(v, player.id, state.clock.day, boost, boost + 2, 3);
    v.needs.social = clamp(v.needs.social + 18, 0, 100);
    v.emote = 'chat';
    v.emoteTimer = 2.8;
    const talkLines = [
      `Kya scene hai boss! ${player.name} did full gupshup with ${v.name} (${op.state}) at ${loc.name}.`,
      `Chai-paani vibes! ${player.name} and ${v.name} caught up with mast bindaas baatein near ${loc.name}.`,
      `Arey bhai! ${player.name} chilled and cracked jokes with ${v.name} at ${loc.name}.`,
    ];
    const ev = pushEvent(
      state,
      'player',
      [player.id, v.id],
      loc,
      pickOne(state.rng, talkLines),
      false
    );
    addMemory(v, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [player.id],
      what: 'chatted_player',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: 4,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${player.name} stopped by for mast gupshup with me`,
    });
    return { ok: true, message: `Mast gupshup with ${v.name}, boss!`, event: ev };
  }

  if (action.type === 'gift_villager') {
    const giftCredits = action.credits ?? 8;
    if (player.credits < giftCredits) {
      return { ok: false, message: 'Arre bhai, jeb khaali hai — not enough Cr for baksheesh!' };
    }
    player.credits -= giftCredits;
    v.credits += giftCredits;
    shiftOpinion(v, player.id, state.clock.day, 12, 16, 8);
    v.mood = clamp(v.mood + 14, -100, 100);
    v.emote = 'heart';
    v.emoteTimer = 3.2;
    const giftLines = [
      `Dil jeet liya! ${player.name} gave ${giftCredits} Cr shagan & baksheesh to ${v.name} at ${loc.name}.`,
      `Ek number yaar! ${player.name} blessed ${v.name} with ${giftCredits} Cr baksheesh near ${loc.name}.`,
    ];
    const ev = pushEvent(
      state,
      'player',
      [player.id, v.id],
      loc,
      pickOne(state.rng, giftLines),
      true
    );
    addMemory(v, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [player.id],
      what: 'gifted_by_player',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: 7,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${player.name} gave me ${giftCredits} Cr baksheesh — bilkul ek number!`,
    });
    spawnRumor(state, {
      originEventId: ev.id,
      originatorId: v.id,
      subjectId: player.id,
      claimType: 'helped',
      severity: 2,
      text: `${player.name} is distributing bade dil se baksheesh around ${loc.name}`,
    });
    return { ok: true, message: `Baksheesh (${giftCredits} Cr) given to ${v.name}!`, event: ev };
  }

  if (action.type === 'trade_villager') {
    const item = v.produces;
    if ((v.inventory[item] ?? 0) <= 0) {
      return {
        ok: false,
        message: `Maal khatam ho gaya! ${v.name} is out of ${ITEM_LABELS[item] ?? item}.`,
      };
    }
    const op = ensureOpinion(v, player.id, state.clock.day);
    const base = BASE_PRICES[item] ?? 8;
    const roleDiscount = player.role === 'trader' ? -2 : 0;
    const price = clamp(base + (op.sentiment < 0 ? 3 : -1) + roleDiscount, 3, 20);
    if (player.credits < price) {
      return {
        ok: false,
        message: `Paisa kam pad gaya — need ${price} Cr for ${ITEM_LABELS[item] ?? item}!`,
      };
    }
    player.credits -= price;
    v.credits += price;
    v.inventory[item] -= 1;
    player.inventory[item] = (player.inventory[item] ?? 0) + 1;
    shiftOpinion(v, player.id, state.clock.day, 6, 5, 5);
    v.emote = 'coin';
    v.emoteTimer = 2.8;
    const tradeLines = [
      `Paisa vasool dhanda! ${player.name} bought ${ITEM_LABELS[item] ?? item} from ${v.name} for ${price} Cr.`,
      `Sahi sauda, guru! ${player.name} scored ${ITEM_LABELS[item] ?? item} from ${v.name} at ${price} Cr.`,
    ];
    const ev = pushEvent(
      state,
      'trade',
      [player.id, v.id],
      loc,
      pickOne(state.rng, tradeLines),
      false
    );
    return {
      ok: true,
      message: `Paisa vasool! Bought ${ITEM_LABELS[item] ?? item} for ${price} Cr`,
      event: ev,
    };
  }

  if (action.type === 'help_villager') {
    v.needs.purpose = clamp(v.needs.purpose + 18, 0, 100);
    v.needs.comfort = clamp(v.needs.comfort + 15, 0, 100);
    shiftOpinion(v, player.id, state.clock.day, 10, 10, 12);
    v.emote = 'sparkle';
    v.emoteTimer = 3;
    const helpLines = [
      `Solid jugaad, boss! ${player.name} pitched in to finish ${v.name}'s ${v.job} kaam.`,
      `Full support yaar! ${player.name} helped ${v.name} out with ${v.job} duty at ${loc.name}.`,
    ];
    const ev = pushEvent(
      state,
      'player',
      [player.id, v.id],
      loc,
      pickOne(state.rng, helpLines),
      true
    );
    addMemory(v, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [player.id],
      what: 'helped_by_player',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: 6,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${player.name} pulled off solid jugaad to help with my ${v.job.toLowerCase()} kaam`,
    });
    return { ok: true, message: `Solid jugaad! Helped ${v.name} out.`, event: ev };
  }

  if (action.type === 'insult_villager') {
    shiftOpinion(v, player.id, state.clock.day, -16, -22, -14);
    v.mood = clamp(v.mood - 18, -100, 100);
    v.emote = 'anger';
    v.emoteTimer = 3.5;
    const insultLines = [
      `Full bezzati! ${player.name} roasted ${v.name} ("Bilkul bakwaas kaam hai tera!") in front of ${loc.name}!`,
      `Kalesh alert! ${player.name} told ${v.name} ("Dimag ghutne mein hai kya?") near ${loc.name}!`,
      `Kadak jhatka! ${player.name} insulted ${v.name} ("Chal nikal yahan se!") right outside ${loc.name}!`,
    ];
    const ev = pushEvent(
      state,
      'conflict',
      [player.id, v.id],
      loc,
      pickOne(state.rng, insultLines),
      true
    );
    addMemory(v, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [player.id],
      what: 'insulted_by_player',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: -9,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${player.name} did full bezzati of me in public near ${loc.name}`,
    });
    spawnRumor(state, {
      originEventId: ev.id,
      originatorId: v.id,
      subjectId: player.id,
      targetId: v.id,
      claimType: 'argued',
      severity: 3,
      text: `${player.name} has been starting kalesh and doing bezzati of crew like ${v.name}`,
    });
    return {
      ok: true,
      message: `Full bezzati! ${v.name} is fuming — kalesh started!`,
      event: ev,
      soundEffect: 'insult',
    };
  }

  if (action.type === 'apologize_villager') {
    const bonus = player.role === 'mediator' ? 18 : 12;
    shiftOpinion(v, player.id, state.clock.day, bonus, bonus + 4, 8);
    v.emote = 'heart';
    v.emoteTimer = 3;
    const sorryLines = [
      `Bura mat maano yaar — ${player.name} said "Sorry boss, galti ho gayi" to ${v.name} at ${loc.name}.`,
      `Kalesh sorted! ${player.name} asked ${v.name} for maafi and shook hands near ${loc.name}.`,
    ];
    const ev = pushEvent(
      state,
      'repair',
      [player.id, v.id],
      loc,
      pickOne(state.rng, sorryLines),
      true
    );
    addMemory(v, {
      id: `mem_${++state.nextEntitySeq}`,
      eventId: ev.id,
      day: state.clock.day,
      hour: state.clock.hour,
      whoIds: [player.id],
      what: 'player_apologized',
      whereId: loc.id,
      whereName: loc.name,
      emotionalWeight: 5,
      certainty: 1,
      sourceType: 'firsthand',
      summary: `${player.name} asked for maafi and tried to cool down the kalesh`,
    });
    return { ok: true, message: `Maafi maangi — patched up with ${v.name}!`, event: ev };
  }

  if (action.type === 'spread_rumor') {
    const rumor =
      (action.rumorId
        ? state.rumors.find((r) => r.id === action.rumorId)
        : state.rumors[0]) ?? null;
    if (!rumor) {
      return { ok: false, message: 'Abhi koi masala chugli nahi hai!' };
    }
    const tellerProxy: Villager = {
      ...v,
      id: player.id,
      name: player.name,
      traits: player.role === 'gossip' ? ['gossipy', 'curious'] : ['curious', 'proud'],
    };
    const res = passRumorBetween(state, tellerProxy, v, rumor, loc.id, loc.name);
    v.emote = 'whisper';
    v.emoteTimer = 3;
    const ev = pushEvent(
      state,
      'rumor',
      [player.id, v.id],
      loc,
      `Chugli masala! ${res.eventText}`,
      true
    );
    return { ok: true, message: `Masala whispered: ${res.eventText}`, event: ev };
  }

  return { ok: false, message: 'Unknown action' };
}

export function getState(state: VillageState): VillageState {
  return state;
}

export function serialize(state: VillageState): string {
  return JSON.stringify(state);
}

export function deserialize(raw: string): VillageState {
  const parsed = JSON.parse(raw) as VillageState;
  if (!parsed || !parsed.map || !Array.isArray(parsed.villagers)) {
    throw new Error('Invalid Moonbase save file');
  }
  return parsed;
}

export { getActorName };
