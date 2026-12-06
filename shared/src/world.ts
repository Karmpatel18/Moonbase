import { chance, nextFloat, nextInt, pickOne, type RngState } from './rng.ts';
import type {
  Building,
  BuildingKind,
  Crater,
  CrystalCluster,
  LocationTag,
  LunarRock,
  RoadSegment,
  StreetLight,
  TileKind,
  WorldMap,
} from './types.ts';

export const WORLD_WIDTH = 2200;
export const WORLD_HEIGHT = 2800;
export const TILE_SIZE = 50;
export const GRID_COLS = WORLD_WIDTH / TILE_SIZE; // 44
export const GRID_ROWS = WORLD_HEIGHT / TILE_SIZE; // 56

export const PLAZA_CENTER = { x: 1050, y: 1400, radius: 195 };

interface BuildingBlueprint {
  id: string;
  name: string;
  kind: BuildingKind;
  x: number;
  y: number;
  w: number;
  h: number;
  doorSide: 'south' | 'north' | 'west' | 'east';
  tags: LocationTag[];
  roofColor?: string;
  description: string;
}

const BLUEPRINTS: BuildingBlueprint[] = [
  // Central Plaza landmark (walkable stone ring)
  {
    id: 'plaza_central',
    name: 'Central Lunar Plaza',
    kind: 'plaza',
    x: PLAZA_CENTER.x - 195,
    y: PLAZA_CENTER.y - 195,
    w: 390,
    h: 390,
    doorSide: 'south',
    tags: ['social', 'landmark'],
    description:
      'Circular stone plaza with concentric paving rings and the central relay monument.',
  },
  // Upper-left Communication Station
  {
    id: 'comm_station',
    name: 'Deep-Space Comm Station',
    kind: 'comm_station',
    x: 200,
    y: 230,
    w: 320,
    h: 250,
    doorSide: 'south',
    tags: ['work', 'landmark'],
    description:
      'High-gain parabolic dish and telemetry array linking the Moonbase to Earth orbit.',
  },
  // Upper-right Solar Farm
  {
    id: 'solar_farm',
    name: 'Helios Solar Array',
    kind: 'solar_farm',
    x: 1380,
    y: 230,
    w: 440,
    h: 290,
    doorSide: 'west',
    tags: ['work', 'landmark'],
    description:
      'Photovoltaic collector field powering the settlement habitats and life support.',
  },
  // Lower-left Greenhouses & Crop Plot
  {
    id: 'greenhouse_alpha',
    name: 'Hydroponic Greenhouse Alpha',
    kind: 'greenhouse',
    x: 180,
    y: 1960,
    w: 250,
    h: 190,
    doorSide: 'east',
    tags: ['work', 'food', 'landmark'],
    description:
      'Pressurized glass biodome cultivating leafy lunar greens and fresh oxygen.',
  },
  {
    id: 'greenhouse_beta',
    name: 'Hydroponic Greenhouse Beta',
    kind: 'greenhouse',
    x: 180,
    y: 2210,
    w: 250,
    h: 190,
    doorSide: 'east',
    tags: ['work', 'food'],
    description:
      'Secondary botanical dome growing herbs, grains, and fruit for the astro-bakery.',
  },
  {
    id: 'crop_plot',
    name: 'Regolith Crop Terrace',
    kind: 'crop_plot',
    x: 500,
    y: 2170,
    w: 230,
    h: 170,
    doorSide: 'north',
    tags: ['work', 'food'],
    description:
      'Fenced experimental micro-dome crop rows with automated drip irrigation.',
  },
  // Right-edge Lunar Transit Tunnel
  {
    id: 'transit_tunnel',
    name: 'Lunar Transit Tunnel',
    kind: 'transit_tunnel',
    x: 1970,
    y: 220,
    w: 140,
    h: 2340,
    doorSide: 'west',
    tags: ['work', 'landmark'],
    description:
      'Transparent pressurized mag-lev tube connecting distant lunar craters to the plaza.',
  },
  // Lower-right Rocket Landing Pad
  {
    id: 'landing_pad',
    name: 'Apollo-IX Landing Pad',
    kind: 'landing_pad',
    x: 1370,
    y: 2020,
    w: 410,
    h: 390,
    doorSide: 'north',
    tags: ['work', 'landmark'],
    description:
      'Reinforced hexagonal pad with hazard beacons, fuel storage, and an orbital shuttle.',
  },

  // Command Residence & Social Hubs around Plaza
  {
    id: 'cmd_residence',
    name: 'Command Residence',
    kind: 'command_center',
    x: 960,
    y: 920,
    w: 180,
    h: 135,
    doorSide: 'south',
    tags: ['home', 'work', 'rest'],
    roofColor: '#2c4170',
    description:
      'Central command hub and Commander Aarav Verma’s quarters overlooking the plaza.',
  },
  {
    id: 'cantina_hub',
    name: 'Craterlight Chai Cantina',
    kind: 'cantina',
    x: 610,
    y: 1315,
    w: 165,
    h: 135,
    doorSide: 'east',
    tags: ['social', 'food', 'rest', 'work'],
    roofColor: '#9f3b3b',
    description:
      'Warm neighborhood tapri & mess hall serving lunar bread, masala moon tea, and evening chugli.',
  },
  {
    id: 'med_bay',
    name: 'Selene Med-Bay & Quartermaster',
    kind: 'med_bay',
    x: 1330,
    y: 1315,
    w: 165,
    h: 135,
    doorSide: 'west',
    tags: ['medical', 'work', 'rest'],
    roofColor: '#365486',
    description:
      'Medical clinic and supply depot stocked with med-gel, ration packs, and seal kits.',
  },

  // Residential Habitats (11 more homes + 3 utility pods = 17 total residential/utility structures)
  {
    id: 'hab_north_1',
    name: 'Habitat N-1 (Ananya)',
    kind: 'habitat_blue',
    x: 615,
    y: 965,
    w: 135,
    h: 105,
    doorSide: 'south',
    tags: ['home', 'rest'],
    roofColor: '#36558f',
    description: 'Cozy blue-roofed dome module belonging to Ananya Sharma.',
  },
  {
    id: 'hab_north_2',
    name: 'Habitat N-2 (Meera)',
    kind: 'habitat_purple',
    x: 1350,
    y: 965,
    w: 135,
    h: 105,
    doorSide: 'south',
    tags: ['home', 'rest'],
    roofColor: '#6b4c80',
    description: 'Purple-roofed residential module of Meera Nair tuned with extra radio antennas.',
  },
  {
    id: 'hab_west_1',
    name: 'Habitat W-1 (Kavya)',
    kind: 'habitat_blue',
    x: 345,
    y: 1125,
    w: 130,
    h: 105,
    doorSide: 'east',
    tags: ['home', 'rest'],
    roofColor: '#3b5d99',
    description: 'Quiet western habitat of Dr. Kavya Iyer stocked with Ayurvedic botanical infusions.',
  },
  {
    id: 'hab_west_2',
    name: 'Habitat W-2 (Balwinder)',
    kind: 'habitat_red',
    x: 345,
    y: 1495,
    w: 135,
    h: 110,
    doorSide: 'east',
    tags: ['home', 'rest', 'work'],
    roofColor: '#a64444',
    description: 'Sturdy habitat and jugaad workshop of builder Balwinder Singh.',
  },
  {
    id: 'hab_east_1',
    name: 'Habitat E-1 (Vikram)',
    kind: 'habitat_red',
    x: 1620,
    y: 1125,
    w: 135,
    h: 105,
    doorSide: 'west',
    tags: ['home', 'rest'],
    roofColor: '#9c3e42',
    description: 'Practical habitat of Vikram Deshmukh near the eastern solar conduit.',
  },
  {
    id: 'hab_east_2',
    name: 'Habitat E-2 (Zoya)',
    kind: 'habitat_purple',
    x: 1620,
    y: 1495,
    w: 135,
    h: 105,
    doorSide: 'west',
    tags: ['home', 'rest'],
    roofColor: '#71538a',
    description: 'Transit-side dwelling of Zoya Khan overlooking the glowing mag-lev tube.',
  },
  {
    id: 'hab_plaza_sw',
    name: 'Habitat SW-1 (Nandini)',
    kind: 'habitat_red',
    x: 615,
    y: 1680,
    w: 140,
    h: 110,
    doorSide: 'north',
    tags: ['home', 'rest', 'food', 'work'],
    roofColor: '#b04a44',
    description: 'Warm astro-bakery and home of Nandini Patel, smelling of fresh lunar bread & naan.',
  },
  {
    id: 'hab_plaza_se',
    name: 'Habitat SE-1 (Arjun)',
    kind: 'habitat_blue',
    x: 1345,
    y: 1680,
    w: 135,
    h: 110,
    doorSide: 'north',
    tags: ['home', 'rest'],
    roofColor: '#375894',
    description: 'Neat hisaab-kitab ledger quarters of Quartermaster Arjun Reddy.',
  },
  {
    id: 'hab_south_1',
    name: 'Habitat S-1 (Rohan)',
    kind: 'habitat_purple',
    x: 900,
    y: 1790,
    w: 130,
    h: 105,
    doorSide: 'north',
    tags: ['home', 'rest'],
    roofColor: '#66497a',
    description: 'Mineral-dusted quarters of Rohan Kulkarni near the southern crystal ridge.',
  },
  {
    id: 'hab_south_2',
    name: 'Habitat S-2 (Kabir)',
    kind: 'habitat_blue',
    x: 1110,
    y: 1790,
    w: 135,
    h: 105,
    doorSide: 'north',
    tags: ['home', 'rest'],
    roofColor: '#3b619e',
    description: 'Flight-log cluttered module of Cargo Pilot Kabir Malhotra.',
  },
  {
    id: 'hab_plaza_nw',
    name: 'Habitat NW-1 (Priya)',
    kind: 'habitat_purple',
    x: 610,
    y: 1125,
    w: 130,
    h: 100,
    doorSide: 'south',
    tags: ['home', 'rest'],
    roofColor: '#765891',
    description: 'Cozy quarters of Priya Chatterjee just north of the Craterlight Chai Cantina.',
  },

  // Utility & Guest Habitation Pods (for visual richness & 15-20 total buildings)
  {
    id: 'pod_north_util',
    name: 'Oxygen Scrubber Pod',
    kind: 'utility_pod',
    x: 990,
    y: 660,
    w: 110,
    h: 90,
    doorSide: 'south',
    tags: ['work'],
    roofColor: '#48607e',
    description: 'Automated atmospheric recycler keeping village air crisp.',
  },
  {
    id: 'pod_west_guest',
    name: 'Rover Garage Pod',
    kind: 'utility_pod',
    x: 345,
    y: 1690,
    w: 120,
    h: 95,
    doorSide: 'east',
    tags: ['work'],
    roofColor: '#8d4747',
    description: 'Maintenance bay for surface rovers and dust suits.',
  },
  {
    id: 'pod_east_guest',
    name: 'Visitor Airlock Pod',
    kind: 'utility_pod',
    x: 1625,
    y: 1690,
    w: 115,
    h: 95,
    doorSide: 'west',
    tags: ['rest', 'social'],
    roofColor: '#5f4b78',
    description: 'Pressurized guest quarters for off-world visitors arriving via transit.',
  },
];

const ROADS: RoadSegment[] = [
  // Main North-South Avenue through Plaza
  { x1: 1050, y1: 520, x2: 1050, y2: 2200, width: 88 },
  // Main West-East Avenue through Plaza and Transit Bridge
  { x1: 280, y1: 1400, x2: 1975, y2: 1400, width: 88 },
  // Inner Residential Loop
  { x1: 545, y1: 1105, x2: 1555, y2: 1105, width: 72 },
  { x1: 545, y1: 1640, x2: 1555, y2: 1640, width: 72 },
  { x1: 545, y1: 1105, x2: 545, y2: 1640, width: 72 },
  { x1: 1555, y1: 1105, x2: 1555, y2: 1640, width: 72 },
  // Upper-Left Spur to Comm Station
  { x1: 545, y1: 1105, x2: 545, y2: 520, width: 66 },
  { x1: 350, y1: 520, x2: 1380, y2: 520, width: 66 },
  // Upper-Right Spur to Solar Farm
  { x1: 1555, y1: 1105, x2: 1555, y2: 520, width: 66 },
  // Lower-Left Spur to Greenhouses & Crop Terrace
  { x1: 545, y1: 1640, x2: 545, y2: 2110, width: 66 },
  { x1: 455, y1: 2110, x2: 1050, y2: 2110, width: 66 },
  // Lower-Right Spur to Rocket Landing Pad
  { x1: 1555, y1: 1640, x2: 1555, y2: 1980, width: 68 },
  { x1: 1050, y1: 1970, x2: 1555, y2: 1970, width: 66 },
];

function computeDoor(bp: BuildingBlueprint): { doorX: number; doorY: number } {
  switch (bp.doorSide) {
    case 'south':
      return { doorX: bp.x + bp.w / 2, doorY: bp.y + bp.h + 26 };
    case 'north':
      return { doorX: bp.x + bp.w / 2, doorY: bp.y - 26 };
    case 'east':
      return { doorX: bp.x + bp.w + 26, doorY: bp.y + bp.h / 2 };
    case 'west':
      return { doorX: bp.x - 26, doorY: bp.y + bp.h / 2 };
  }
}

function pointNearRoadOrBuilding(
  x: number,
  y: number,
  buildings: Building[],
  roads: RoadSegment[],
  pad: number
): boolean {
  const dxP = x - PLAZA_CENTER.x;
  const dyP = y - PLAZA_CENTER.y;
  if (Math.hypot(dxP, dyP) < PLAZA_CENTER.radius + pad) return true;

  for (const b of buildings) {
    if (b.kind === 'plaza') continue;
    if (
      x >= b.x - pad &&
      x <= b.x + b.w + pad &&
      y >= b.y - pad &&
      y <= b.y + b.h + pad
    ) {
      return true;
    }
  }
  for (const r of roads) {
    const minX = Math.min(r.x1, r.x2) - r.width / 2 - pad;
    const maxX = Math.max(r.x1, r.x2) + r.width / 2 + pad;
    const minY = Math.min(r.y1, r.y2) - r.width / 2 - pad;
    const maxY = Math.max(r.y1, r.y2) + r.width / 2 + pad;
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) return true;
  }
  return false;
}

export function createWorldMap(rng: RngState): WorldMap {
  const buildings: Building[] = BLUEPRINTS.map((bp, idx) => {
    const { doorX, doorY } = computeDoor(bp);
    return {
      id: bp.id,
      name: bp.name,
      kind: bp.kind,
      x: bp.x,
      y: bp.y,
      w: bp.w,
      h: bp.h,
      doorX,
      doorY,
      tags: bp.tags,
      roofColor: bp.roofColor,
      variant: (idx + nextInt(rng, 0, 5)) % 4,
      occupantIds: [],
      description: bp.description,
    };
  });

  // Grid tiles
  const tiles: TileKind[] = new Array(GRID_COLS * GRID_ROWS).fill('regolith');

  const setTile = (c: number, r: number, kind: TileKind) => {
    if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) return;
    tiles[r * GRID_COLS + c] = kind;
  };

  // Mark roads walkable
  for (const road of ROADS) {
    const minX = Math.min(road.x1, road.x2) - road.width / 2;
    const maxX = Math.max(road.x1, road.x2) + road.width / 2;
    const minY = Math.min(road.y1, road.y2) - road.width / 2;
    const maxY = Math.max(road.y1, road.y2) + road.width / 2;
    const c0 = Math.floor(minX / TILE_SIZE);
    const c1 = Math.floor(maxX / TILE_SIZE);
    const r0 = Math.floor(minY / TILE_SIZE);
    const r1 = Math.floor(maxY / TILE_SIZE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cx = (c + 0.5) * TILE_SIZE;
        const kind: TileKind = cx > 1800 && r >= 26 && r <= 29 ? 'bridge' : 'road';
        setTile(c, r, kind);
      }
    }
  }

  // Mark central plaza walkable (except very center monument tile)
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const cx = (c + 0.5) * TILE_SIZE;
      const cy = (r + 0.5) * TILE_SIZE;
      const d = Math.hypot(cx - PLAZA_CENTER.x, cy - PLAZA_CENTER.y);
      if (d <= PLAZA_CENTER.radius) {
        setTile(c, r, d < 36 ? 'blocked' : 'plaza');
      }
    }
  }

  // Mark building footprints blocked (except plaza & landing pad outer apron)
  for (const b of buildings) {
    if (b.kind === 'plaza') continue;
    const inset = b.kind === 'landing_pad' ? 40 : 6;
    const c0 = Math.floor((b.x + inset) / TILE_SIZE);
    const c1 = Math.floor((b.x + b.w - inset) / TILE_SIZE);
    const r0 = Math.floor((b.y + inset) / TILE_SIZE);
    const r1 = Math.floor((b.y + b.h - inset) / TILE_SIZE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        setTile(c, r, 'blocked');
      }
    }
    // Ensure door tile is always walkable
    const dc = Math.floor(b.doorX / TILE_SIZE);
    const dr = Math.floor(b.doorY / TILE_SIZE);
    setTile(dc, dr, 'road');
  }

  // Generate Craters outside roads/buildings
  const craters: Crater[] = [];
  let attempts = 0;
  while (craters.length < 34 && attempts < 500) {
    attempts++;
    const x = nextInt(rng, 70, WORLD_WIDTH - 90);
    const y = nextInt(rng, 70, WORLD_HEIGHT - 90);
    const rx = nextInt(rng, 26, 86);
    const ry = Math.round(rx * (0.72 + nextFloat(rng) * 0.25));
    if (pointNearRoadOrBuilding(x, y, buildings, ROADS, rx + 26)) continue;
    const overlap = craters.some(
      (c) => Math.hypot(c.x - x, c.y - y) < c.rx + rx + 18
    );
    if (overlap) continue;
    craters.push({
      id: `crater_${craters.length}`,
      x,
      y,
      rx,
      ry,
      angle: nextFloat(rng) * Math.PI,
      depth: 0.45 + nextFloat(rng) * 0.5,
    });
    if (rx >= 62) {
      const cc = Math.floor(x / TILE_SIZE);
      const rr = Math.floor(y / TILE_SIZE);
      setTile(cc, rr, 'blocked');
    }
  }

  // Generate Rocks
  const rocks: LunarRock[] = [];
  const rockKinds: LunarRock['kind'][] = ['pebble', 'boulder', 'flat', 'cluster'];
  attempts = 0;
  while (rocks.length < 95 && attempts < 900) {
    attempts++;
    const x = nextInt(rng, 40, WORLD_WIDTH - 50);
    const y = nextInt(rng, 40, WORLD_HEIGHT - 50);
    const kind = pickOne(rng, rockKinds);
    const radius =
      kind === 'pebble'
        ? nextInt(rng, 5, 10)
        : kind === 'boulder'
          ? nextInt(rng, 14, 24)
          : nextInt(rng, 10, 18);
    if (pointNearRoadOrBuilding(x, y, buildings, ROADS, radius + 16)) continue;
    rocks.push({
      id: `rock_${rocks.length}`,
      x,
      y,
      radius,
      kind,
      seed: nextInt(rng, 1, 99999),
    });
  }

  // Generate Electric-Blue Crystal Clusters
  const crystals: CrystalCluster[] = [];
  attempts = 0;
  while (crystals.length < 18 && attempts < 500) {
    attempts++;
    const x = nextInt(rng, 80, WORLD_WIDTH - 140);
    const y = nextInt(rng, 80, WORLD_HEIGHT - 80);
    if (pointNearRoadOrBuilding(x, y, buildings, ROADS, 45)) continue;
    const nearExisting = crystals.some((c) => Math.hypot(c.x - x, c.y - y) < 160);
    if (nearExisting) continue;
    crystals.push({
      id: `crystal_${crystals.length}`,
      x,
      y,
      scale: 0.8 + nextFloat(rng) * 0.65,
      shards: nextInt(rng, 3, 6),
      seed: nextInt(rng, 1, 99999),
    });
  }

  // Streetlights along key intersections & plaza perimeter
  const streetLights: StreetLight[] = [];
  const lightPoints: Array<[number, number]> = [
    [PLAZA_CENTER.x - 165, PLAZA_CENTER.y - 125],
    [PLAZA_CENTER.x + 165, PLAZA_CENTER.y - 125],
    [PLAZA_CENTER.x - 165, PLAZA_CENTER.y + 125],
    [PLAZA_CENTER.x + 165, PLAZA_CENTER.y + 125],
    [545, 1105],
    [1555, 1105],
    [545, 1640],
    [1555, 1640],
    [1050, 1105],
    [1050, 1640],
    [545, 1400],
    [1555, 1400],
    [1050, 520],
    [545, 520],
    [1555, 520],
    [545, 2110],
    [1050, 2110],
    [1555, 1970],
    [1765, 1400],
    [1920, 1360],
    [1920, 1440],
  ];
  lightPoints.forEach(([x, y], i) => {
    streetLights.push({
      id: `light_${i}`,
      x,
      y,
      phase: (i * 0.9) % (Math.PI * 2),
    });
  });

  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    tileSize: TILE_SIZE,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    tiles,
    buildings,
    roads: ROADS,
    craters,
    rocks,
    crystals,
    streetLights,
    plazaCenter: { ...PLAZA_CENTER },
  };
}
