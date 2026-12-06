import type { RngState } from './rng.ts';

export type PersonalityTrait =
  | 'kind'
  | 'grumpy'
  | 'curious'
  | 'gossipy'
  | 'honest'
  | 'proud';

export type LocationTag =
  | 'home'
  | 'work'
  | 'social'
  | 'food'
  | 'rest'
  | 'medical'
  | 'landmark';

export type BuildingKind =
  | 'plaza'
  | 'habitat_blue'
  | 'habitat_red'
  | 'habitat_purple'
  | 'command_center'
  | 'utility_pod'
  | 'solar_farm'
  | 'comm_station'
  | 'greenhouse'
  | 'crop_plot'
  | 'transit_tunnel'
  | 'landing_pad'
  | 'cantina'
  | 'med_bay';

export interface Building {
  id: string;
  name: string;
  kind: BuildingKind;
  x: number; // top-left world x
  y: number; // top-left world y
  w: number;
  h: number;
  doorX: number; // walkable entrance world x
  doorY: number; // walkable entrance world y
  tags: LocationTag[];
  roofColor?: string;
  variant: number;
  occupantIds: string[];
  description: string;
}

export interface Crater {
  id: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  depth: number;
}

export interface LunarRock {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: 'pebble' | 'boulder' | 'flat' | 'cluster';
  seed: number;
}

export interface CrystalCluster {
  id: string;
  x: number;
  y: number;
  scale: number;
  shards: number;
  seed: number;
}

export interface StreetLight {
  id: string;
  x: number;
  y: number;
  phase: number;
}

export interface RoadSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

export type TileKind = 'regolith' | 'road' | 'plaza' | 'blocked' | 'bridge';

export interface WorldMap {
  width: number;
  height: number;
  tileSize: number;
  cols: number;
  rows: number;
  tiles: TileKind[]; // flattened rows * cols
  buildings: Building[];
  roads: RoadSegment[];
  craters: Crater[];
  rocks: LunarRock[];
  crystals: CrystalCluster[];
  streetLights: StreetLight[];
  plazaCenter: { x: number; y: number; radius: number };
}

export interface Needs {
  hunger: number; // 0..100 (100 = full)
  energy: number; // 0..100 (100 = rested)
  social: number; // 0..100
  comfort: number; // 0..100
  purpose: number; // 0..100
}

export type RelationshipState =
  | 'close friend'
  | 'friend'
  | 'friendly'
  | 'neutral'
  | 'wary'
  | 'rival'
  | 'estranged';

export interface Opinion {
  targetId: string;
  trust: number; // -100..100
  affection: number; // -100..100
  respect: number; // -100..100
  sentiment: number; // computed -100..100
  state: RelationshipState;
  lastInteractionDay: number;
}

export type MemorySourceType = 'firsthand' | 'heard';

export interface Memory {
  id: string;
  eventId: string;
  day: number;
  hour: number;
  whoIds: string[];
  what: string;
  whereId: string;
  whereName: string;
  emotionalWeight: number; // -10..10
  certainty: number; // 0..1
  strength: number; // 0..1 (decays unless strong)
  sourceType: MemorySourceType;
  sourceId?: string;
  rumorId?: string;
  summary: string;
}

export type RumorClaimType =
  | 'cheated'
  | 'argued'
  | 'hoarded'
  | 'helped'
  | 'secret_discovery'
  | 'sabotage'
  | 'stranger_whisper';

export interface RumorHop {
  fromId: string;
  toId: string;
  day: number;
  hour: number;
  believed: boolean;
  mutated: boolean;
  mutationNote: string;
  claimSnapshot: string;
  severitySnapshot: number;
}

export interface Rumor {
  id: string;
  originEventId: string;
  originatorId: string;
  subjectId: string;
  targetId?: string;
  claimType: RumorClaimType;
  severity: number; // 1..5
  text: string;
  createdDay: number;
  createdHour: number;
  lineage: RumorHop[];
}

export interface DiaryEntry {
  id: string;
  day: number;
  moodLabel: string;
  text: string;
  linkedEventIds: string[];
  believedRumorIds: string[];
}

export type VillagerActivity =
  | 'working'
  | 'eating'
  | 'sleeping'
  | 'chatting'
  | 'trading'
  | 'arguing'
  | 'reconciling'
  | 'gossiping'
  | 'resting'
  | 'wandering'
  | 'medical';

export type EmoteKind =
  | 'none'
  | 'heart'
  | 'anger'
  | 'coin'
  | 'whisper'
  | 'chat'
  | 'sleep'
  | 'work'
  | 'sparkle'
  | 'wave'
  | 'laugh'
  | 'point';

export interface Villager {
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
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  walkPhase: number;
  path: Array<{ x: number; y: number }>;
  targetBuildingId: string | null;
  targetActorId: string | null;
  activity: VillagerActivity;
  activityLabel: string;
  activityTimer: number;
  interactionCooldown: number;
  needs: Needs;
  mood: number; // -100..100
  credits: number;
  inventory: Record<string, number>;
  opinions: Record<string, Opinion>;
  memories: Memory[];
  believedRumorIds: string[];
  diary: DiaryEntry[];
  emote: EmoteKind;
  emoteTimer: number;
}

export interface PlayerActor {
  id: string;
  name: string;
  suitColor: string;
  accentColor: string;
  role: 'explorer' | 'trader' | 'gossip' | 'mediator' | 'troublemaker';
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  walkPhase: number;
  targetX: number | null;
  targetY: number | null;
  credits: number;
  inventory: Record<string, number>;
  emote: EmoteKind;
  emoteTimer: number;
  chatBubble?: string;
  chatBubbleTimer?: number;
  speaking: boolean;
  muted: boolean;
  isHost?: boolean;
}

export type EventCategory =
  | 'interaction'
  | 'trade'
  | 'conflict'
  | 'repair'
  | 'rumor'
  | 'world'
  | 'player';

export interface EventLogEntry {
  id: string;
  day: number;
  hour: number;
  minute: number;
  category: EventCategory;
  actorIds: string[];
  locationId: string;
  locationName: string;
  text: string;
  notable: boolean;
}

export type VillageGlobalEventKind =
  | 'none'
  | 'solar_flare'
  | 'crystal_surge'
  | 'supply_drop'
  | 'meteor_shower';

export interface ActiveWorldEvent {
  kind: VillageGlobalEventKind;
  title: string;
  description: string;
  hoursRemaining: number;
}

export interface SimClock {
  day: number;
  hour: number; // 0..23
  minute: number; // 0..59
  totalMinutes: number;
  speed: 0 | 1 | 4 | 16;
}

export interface VillageState {
  version: number;
  seed: string;
  rng: RngState;
  clock: SimClock;
  map: WorldMap;
  villagers: Villager[];
  players: Record<string, PlayerActor>;
  rumors: Rumor[];
  eventLog: EventLogEntry[];
  activeEvent: ActiveWorldEvent;
  lastDiaryDay: number;
  nextEntitySeq: number;
}

export type PlayerAction =
  | { type: 'move_to'; x: number; y: number }
  | { type: 'move_dir'; dx: number; dy: number }
  | { type: 'stop' }
  | { type: 'emote'; emote: EmoteKind }
  | { type: 'set_speaking'; speaking: boolean }
  | { type: 'chat_bubble'; text: string }
  | { type: 'talk_villager'; villagerId: string }
  | { type: 'gift_villager'; villagerId: string; item?: string; credits?: number }
  | { type: 'trade_villager'; villagerId: string }
  | { type: 'help_villager'; villagerId: string }
  | { type: 'insult_villager'; villagerId: string }
  | { type: 'apologize_villager'; villagerId: string }
  | { type: 'spread_rumor'; villagerId: string; rumorId?: string }
  | { type: 'set_speed'; speed: 0 | 1 | 4 | 16 }
  | { type: 'trigger_event'; kind: VillageGlobalEventKind }
  | { type: 'join_player'; player: Partial<PlayerActor> & { id: string; name: string } }
  | { type: 'leave_player'; playerId: string };

export interface ActionResult {
  ok: boolean;
  message: string;
  event?: EventLogEntry;
  soundEffect?: 'insult' | 'wave' | 'laugh' | 'point' | 'sparkle';
}

export interface StoryOfDaySummary {
  day: number;
  headlines: string[];
  topEvents: EventLogEntry[];
  rumorCount: number;
}
