import type {
  Building,
  Crater,
  CrystalCluster,
  EmoteKind,
  LunarRock,
  PlayerActor,
  RoadSegment,
  StreetLight,
  VillageState,
  Villager,
} from '@moonbase/shared';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface RenderOptions {
  hoveredBuildingId: string | null;
  selectedBuildingId: string | null;
  hoveredActorId: string | null;
  selectedActorId: string | null;
  localPlayerId: string | null;
  animTime: number;
}

interface TerrainCache {
  seed: string;
  canvas: HTMLCanvasElement;
}

let cachedTerrain: TerrainCache | null = null;

function mulberry(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getTerrainCanvas(state: VillageState): HTMLCanvasElement {
  if (cachedTerrain && cachedTerrain.seed === state.seed) {
    return cachedTerrain.canvas;
  }
  const canvas = document.createElement('canvas');
  canvas.width = state.map.width;
  canvas.height = state.map.height;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry(state.rng.seed ^ 0x9e3779b9);

  // 1. Base lunar regolith gradient
  const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bgGrad.addColorStop(0, '#77777D');
  bgGrad.addColorStop(0.5, '#85858B');
  bgGrad.addColorStop(1, '#62636B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle dusty terrain patches
  for (let i = 0; i < 240; i++) {
    const px = rand() * canvas.width;
    const py = rand() * canvas.height;
    const rx = 45 + rand() * 140;
    const ry = 35 + rand() * 110;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(133, 133, 139, 0.25)'
        : i % 3 === 1
          ? 'rgba(98, 99, 107, 0.28)'
          : 'rgba(57, 59, 67, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Scattered lunar micro-pebbles and metallic debris
  for (let i = 0; i < 650; i++) {
    const px = rand() * canvas.width;
    const py = rand() * canvas.height;
    const r = 1 + rand() * 2.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(57,59,67,0.45)' : 'rgba(193,186,176,0.35)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Craters baked into terrain cache
  for (const c of state.map.craters) {
    drawCrater(ctx, c);
  }

  // 3. Roads
  drawRoadNetwork(ctx, state.map.roads);

  // 4. Rocks
  for (const r of state.map.rocks) {
    drawRock(ctx, r);
  }

  cachedTerrain = { seed: state.seed, canvas };
  return canvas;
}

export function drawCrater(ctx: CanvasRenderingContext2D, c: Crater): void {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);

  // Outer raised bright rim
  ctx.fillStyle = 'rgba(170, 170, 178, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0, c.rx * 1.12, c.ry * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rim outline
  ctx.fillStyle = '#5c5d65';
  ctx.strokeStyle = '#393B43';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner depression gradient
  const grad = ctx.createRadialGradient(
    -c.rx * 0.18,
    -c.ry * 0.18,
    c.rx * 0.1,
    0,
    0,
    c.rx
  );
  grad.addColorStop(0, '#393B43');
  grad.addColorStop(0.65, '#4b4c54');
  grad.addColorStop(1, '#71727a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, c.rx * 0.84, c.ry * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rim highlight crescent
  ctx.strokeStyle = 'rgba(215, 215, 224, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, c.rx * 0.96, c.ry * 0.96, 0, Math.PI * 0.95, Math.PI * 1.65);
  ctx.stroke();

  ctx.restore();
}

export function drawRock(ctx: CanvasRenderingContext2D, r: LunarRock): void {
  const rand = mulberry(r.seed);
  ctx.save();
  ctx.translate(r.x, r.y);

  const drawSingleRock = (ox: number, oy: number, rad: number) => {
    // Shadow
    ctx.fillStyle = 'rgba(25, 27, 34, 0.35)';
    ctx.beginPath();
    ctx.ellipse(ox + 3, oy + 4, rad * 1.05, rad * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Irregular polygon
    const pts = 7;
    ctx.beginPath();
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const dist = rad * (0.72 + rand() * 0.38);
      const px = ox + Math.cos(a) * dist;
      const py = oy + Math.sin(a) * dist * 0.82;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = r.kind === 'flat' ? '#50515A' : '#393B43';
    ctx.fill();
    ctx.strokeStyle = '#25262c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top highlight facet
    ctx.fillStyle = 'rgba(133, 133, 139, 0.38)';
    ctx.beginPath();
    ctx.arc(ox - rad * 0.22, oy - rad * 0.2, rad * 0.34, 0, Math.PI * 2);
    ctx.fill();
  };

  if (r.kind === 'cluster') {
    drawSingleRock(-r.radius * 0.55, 2, r.radius * 0.6);
    drawSingleRock(r.radius * 0.45, -3, r.radius * 0.55);
    drawSingleRock(0, r.radius * 0.35, r.radius * 0.72);
  } else {
    drawSingleRock(0, 0, r.radius);
  }
  ctx.restore();
}

function drawRoadNetwork(ctx: CanvasRenderingContext2D, roads: RoadSegment[]): void {
  // Soft shadow border under roads
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const r of roads) {
    ctx.strokeStyle = 'rgba(35, 36, 44, 0.38)';
    ctx.lineWidth = r.width + 12;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();
  }

  // Dark outline
  for (const r of roads) {
    ctx.strokeStyle = '#4e4d4b';
    ctx.lineWidth = r.width + 5;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();
  }

  // Outer concrete curb
  for (const r of roads) {
    ctx.strokeStyle = '#A9A5A1';
    ctx.lineWidth = r.width;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();
  }

  // Inner lighter stone path + paving seams
  for (const r of roads) {
    ctx.strokeStyle = '#C1BAB0';
    ctx.lineWidth = r.width - 14;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();

    // Dashed paving joint line
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 106, 100, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 14]);
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawPlaza(
  ctx: CanvasRenderingContext2D,
  b: Building,
  animTime: number,
  nightAmount: number
): void {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const rad = b.w / 2;

  ctx.save();
  // Ambient shadow
  ctx.fillStyle = 'rgba(25, 27, 34, 0.36)';
  ctx.beginPath();
  ctx.arc(cx + 4, cy + 6, rad + 8, 0, Math.PI * 2);
  ctx.fill();

  // Outer curb ring
  ctx.fillStyle = '#97938d';
  ctx.strokeStyle = '#3b3c42';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Main stone paving
  ctx.fillStyle = '#C1BAB0';
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 12, 0, Math.PI * 2);
  ctx.fill();

  // Concentric stone rings & radial paving tiles
  ctx.strokeStyle = '#928d86';
  ctx.lineWidth = 2;
  for (const ringR of [rad - 36, rad - 74, rad - 118]) {
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    ctx.lineTo(cx + Math.cos(a) * (rad - 14), cy + Math.sin(a) * (rad - 14));
    ctx.stroke();
  }

  // Inner blue/gold mosaic star
  ctx.fillStyle = '#3b537f';
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Central Satellite Communication Monument
  ctx.fillStyle = 'rgba(20, 22, 28, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx + 5, cy + 7, 26, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d7dadf';
  ctx.strokeStyle = '#2d313d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating monument mini-dish
  const dishA = animTime * 0.35;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(dishA);
  ctx.fillStyle = '#f3f1ec';
  ctx.strokeStyle = '#2d313d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(12, 0);
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(12, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Warm plaza lighting halo at dusk/night
  if (nightAmount > 0.05) {
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad);
    glow.addColorStop(0, `rgba(255, 214, 110, ${0.28 * nightAmount})`);
    glow.addColorStop(1, 'rgba(255, 214, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawHouse(
  ctx: CanvasRenderingContext2D,
  b: Building,
  nightAmount: number,
  shadowShift: { x: number; y: number }
): void {
  ctx.save();
  const { x, y, w, h } = b;
  const wallColor = '#f2eadc';
  const roofColor = b.roofColor ?? '#36558f';

  // Soft shadow beneath building
  ctx.fillStyle = 'rgba(22, 24, 32, 0.42)';
  drawRoundedRect(ctx, x + 7 + shadowShift.x, y + 9 + shadowShift.y, w, h, 18);
  ctx.fill();

  // Exterior pipes/vents on side
  ctx.fillStyle = '#9aa1ad';
  ctx.strokeStyle = '#2d313c';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, x - 7, y + h * 0.28, 12, h * 0.34, 4);
  ctx.fill();
  ctx.stroke();

  if (b.variant % 2 === 0) {
    drawRoundedRect(ctx, x + w - 5, y + h * 0.22, 11, 22, 4);
    ctx.fill();
    ctx.stroke();
  }

  // Cream Habitat Base Walls (front-facing bottom wall slightly visible for elevated top-down look)
  ctx.fillStyle = wallColor;
  ctx.strokeStyle = '#292c36';
  ctx.lineWidth = 3.2;
  drawRoundedRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.stroke();

  // Colored Roof (inset slightly from bottom to show cream front facade!)
  const roofMarginX = 7;
  const roofTop = y + 6;
  const roofH = h - 28;
  ctx.fillStyle = roofColor;
  ctx.strokeStyle = '#242731';
  ctx.lineWidth = 2.6;
  drawRoundedRect(ctx, x + roofMarginX, roofTop, w - roofMarginX * 2, roofH, 13);
  ctx.fill();
  ctx.stroke();

  // Roof highlight ridge
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  drawRoundedRect(ctx, x + roofMarginX + 6, roofTop + 5, w - roofMarginX * 2 - 12, roofH * 0.38, 8);
  ctx.fill();

  // Rooftop mini solar panel
  const spW = Math.min(46, w * 0.34);
  const spH = Math.min(24, roofH * 0.42);
  const spX = x + w - spW - 18;
  const spY = roofTop + 12;
  ctx.fillStyle = '#1d3666';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.6;
  ctx.fillRect(spX, spY, spW, spH);
  ctx.strokeRect(spX, spY, spW, spH);
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(spX + spW / 2, spY);
  ctx.lineTo(spX + spW / 2, spY + spH);
  ctx.moveTo(spX, spY + spH / 2);
  ctx.lineTo(spX + spW, spY + spH / 2);
  ctx.stroke();

  // Roof vent fan
  ctx.fillStyle = '#b4bcc8';
  ctx.strokeStyle = '#2d313c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x + 28, roofTop + 22, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front Door & Two Illuminated Windows along bottom facade
  const doorW = 20;
  const doorH = 18;
  const doorX = x + w / 2 - doorW / 2;
  const doorY = y + h - doorH - 2;
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, doorX, doorY, doorW, doorH, 4);
  ctx.fill();
  ctx.stroke();

  // Illuminated windows
  const winPositions = [x + 18, x + w - 36];
  for (const wx of winPositions) {
    const wy = y + h - 18;
    if (nightAmount > 0.1) {
      const wg = ctx.createRadialGradient(wx + 9, wy + 5, 2, wx + 9, wy + 5, 24);
      wg.addColorStop(0, `rgba(255, 206, 84, ${0.45 * nightAmount})`);
      wg.addColorStop(1, 'rgba(255, 206, 84, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx + 9, wy + 5, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#292c36';
    ctx.lineWidth = 1.8;
    drawRoundedRect(ctx, wx, wy, 18, 11, 3);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawCommandCenter(
  ctx: CanvasRenderingContext2D,
  b: Building,
  nightAmount: number,
  shadowShift: { x: number; y: number }
): void {
  drawHouse(ctx, b, nightAmount, shadowShift);
  // Add gold command emblem & dual antenna mast on roof
  const cx = b.x + b.w / 2;
  const cy = b.y + 42;
  ctx.save();
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - 18, cy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx - 18, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawUtilityPod(
  ctx: CanvasRenderingContext2D,
  b: Building,
  nightAmount: number,
  shadowShift: { x: number; y: number }
): void {
  drawHouse(ctx, b, nightAmount, shadowShift);
}

export function drawSolarFarm(
  ctx: CanvasRenderingContext2D,
  b: Building,
  shadowShift: { x: number; y: number }
): void {
  ctx.save();
  const { x, y, w, h } = b;

  // Concrete pad base
  ctx.fillStyle = 'rgba(25,27,34,0.35)';
  drawRoundedRect(ctx, x + 6 + shadowShift.x, y + 6 + shadowShift.y, w, h, 14);
  ctx.fill();

  ctx.fillStyle = '#6e717a';
  ctx.strokeStyle = '#2c2f38';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // Connecting electrical cables
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 25, y + h / 2);
  ctx.lineTo(x + w - 35, y + h / 2);
  ctx.stroke();

  // Grid of photovoltaic solar panels (4x3)
  const cols = 4;
  const rows = 3;
  const gap = 14;
  const pw = (w - 40 - gap * (cols - 1)) / cols;
  const ph = (h - 40 - gap * (rows - 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = x + 20 + c * (pw + gap);
      const py = y + 20 + r * (ph + gap);

      // Panel shadow
      ctx.fillStyle = 'rgba(20, 22, 30, 0.38)';
      ctx.fillRect(px + 3, py + 4, pw, ph);

      // Photovoltaic gradient
      const pGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
      pGrad.addColorStop(0, '#172c58');
      pGrad.addColorStop(0.5, '#254a8a');
      pGrad.addColorStop(1, '#122245');
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);

      // Cell grid lines
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.4)';
      ctx.lineWidth = 1;
      for (let gx = 1; gx < 3; gx++) {
        ctx.beginPath();
        ctx.moveTo(px + (pw * gx) / 3, py);
        ctx.lineTo(px + (pw * gx) / 3, py + ph);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(px, py + ph / 2);
      ctx.lineTo(px + pw, py + ph / 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawSatelliteDish(
  ctx: CanvasRenderingContext2D,
  b: Building,
  animTime: number,
  shadowShift: { x: number; y: number }
): void {
  ctx.save();
  const { x, y, w, h } = b;

  // Pad shadow & base
  ctx.fillStyle = 'rgba(24,26,32,0.38)';
  drawRoundedRect(ctx, x + 6 + shadowShift.x, y + 6 + shadowShift.y, w, h, 16);
  ctx.fill();

  ctx.fillStyle = '#797c85';
  ctx.strokeStyle = '#2d303a';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();

  // Control boxes
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, x + 20, y + 20, 62, 48, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(x + 28, y + 28, 22, 14);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(x + 56, y + 28, 16, 14);

  // Large circular base & parabolic white dish
  const cx = x + w * 0.58;
  const cy = y + h * 0.52;
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dish shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.beginPath();
  ctx.arc(cx + 6, cy + 7, 66, 0, Math.PI * 2);
  ctx.fill();

  // Parabolic dish body
  const dishGrad = ctx.createRadialGradient(cx - 18, cy - 18, 10, cx, cy, 68);
  dishGrad.addColorStop(0, '#ffffff');
  dishGrad.addColorStop(0.7, '#e2e8f0');
  dishGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = dishGrad;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Concentric dish ribs
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();

  // Tripod feed horn
  const angle = Math.sin(animTime * 0.4) * 0.25 - 0.6;
  const fx = cx + Math.cos(angle) * 20;
  const fy = cy + Math.sin(angle) * 20;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const la = (i / 3) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(la) * 56, cy + Math.sin(la) * 56);
    ctx.lineTo(fx, fy);
    ctx.stroke();
  }
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(fx, fy, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawGreenhouse(
  ctx: CanvasRenderingContext2D,
  b: Building,
  nightAmount: number,
  shadowShift: { x: number; y: number }
): void {
  ctx.save();
  const { x, y, w, h } = b;

  if (b.kind === 'crop_plot') {
    // Fenced agricultural terrace
    ctx.fillStyle = '#4e483f';
    ctx.strokeStyle = '#2c2924';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    // Crop rows
    for (let row = 0; row < 4; row++) {
      const ry = y + 22 + row * 34;
      ctx.fillStyle = '#365314';
      ctx.fillRect(x + 18, ry, w - 36, 18);
      for (let col = 0; col < 7; col++) {
        ctx.fillStyle = col % 2 === 0 ? '#4ade80' : '#22c55e';
        ctx.beginPath();
        ctx.arc(x + 30 + col * 28, ry + 9, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Greenhouse shadow & foundation
  ctx.fillStyle = 'rgba(20,24,30,0.4)';
  drawRoundedRect(ctx, x + 7 + shadowShift.x, y + 7 + shadowShift.y, w, h, 22);
  ctx.fill();

  ctx.fillStyle = '#3b4a3e';
  ctx.strokeStyle = '#25302a';
  ctx.lineWidth = 3.2;
  drawRoundedRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.stroke();

  // Lush green hydroponic crop beds inside
  for (let r = 0; r < 3; r++) {
    const by = y + 24 + r * 52;
    ctx.fillStyle = '#2f5e3b';
    drawRoundedRect(ctx, x + 22, by, w - 44, 34, 8);
    ctx.fill();
    for (let c = 0; c < 6; c++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#4ade80' : '#86efac';
      ctx.beginPath();
      ctx.arc(x + 40 + c * 33, by + 17, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Warm grow-light glow at night
  if (nightAmount > 0.1) {
    ctx.fillStyle = `rgba(134, 239, 172, ${0.18 * nightAmount})`;
    drawRoundedRect(ctx, x + 6, y + 6, w - 12, h - 12, 18);
    ctx.fill();
  }

  // Transparent cyan glass dome overlay + metallic arch ribs
  const glassGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  glassGrad.addColorStop(0, 'rgba(165, 243, 252, 0.36)');
  glassGrad.addColorStop(0.5, 'rgba(103, 232, 249, 0.18)');
  glassGrad.addColorStop(1, 'rgba(56, 189, 248, 0.32)');
  ctx.fillStyle = glassGrad;
  drawRoundedRect(ctx, x + 4, y + 4, w - 8, h - 8, 19);
  ctx.fill();

  // Metallic rib frames
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.6;
  for (let i = 1; i <= 4; i++) {
    const rx = x + (w * i) / 5;
    ctx.beginPath();
    ctx.moveTo(rx, y + 4);
    ctx.lineTo(rx, y + h - 4);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x + 4, y + h / 2);
  ctx.lineTo(x + w - 4, y + h / 2);
  ctx.stroke();

  ctx.restore();
}

export function drawTransitTunnel(
  ctx: CanvasRenderingContext2D,
  b: Building,
  animTime: number,
  nightAmount: number
): void {
  ctx.save();
  const { x, y, w, h } = b;

  // Horizontal connecting bridge from village road (x=1850..1970, y=1355..1445)
  ctx.fillStyle = 'rgba(20, 24, 34, 0.42)';
  ctx.fillRect(1840, 1364, 140, 88);
  const bridgeGrad = ctx.createLinearGradient(1840, 1358, 1840, 1442);
  bridgeGrad.addColorStop(0, 'rgba(147, 197, 253, 0.48)');
  bridgeGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.28)');
  bridgeGrad.addColorStop(1, 'rgba(59, 130, 246, 0.48)');
  ctx.fillStyle = bridgeGrad;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.fillRect(1840, 1358, 136, 84);
  ctx.strokeRect(1840, 1358, 136, 84);

  // Main vertical tunnel shadow
  ctx.fillStyle = 'rgba(18, 20, 28, 0.42)';
  drawRoundedRect(ctx, x + 8, y + 8, w, h, 36);
  ctx.fill();

  // Interior track bed
  ctx.fillStyle = '#334155';
  drawRoundedRect(ctx, x, y, w, h, 36);
  ctx.fill();

  // Dual glowing mag-lev rails
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.35, y + 30);
  ctx.lineTo(x + w * 0.35, y + h - 30);
  ctx.moveTo(x + w * 0.65, y + 30);
  ctx.lineTo(x + w * 0.65, y + h - 30);
  ctx.stroke();

  // Animated mag-lev transit shuttle gliding along the tube
  const shuttleY =
    y + 120 + ((Math.sin(animTime * 0.28) * 0.5 + 0.5) * (h - 320));
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, x + 28, shuttleY, w - 56, 86, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(x + 38, shuttleY + 12, w - 76, 12);
  ctx.fillRect(x + 38, shuttleY + 62, w - 76, 12);

  // Transparent blue-tinted cylindrical glass shell
  const tubeGrad = ctx.createLinearGradient(x, y, x + w, y);
  tubeGrad.addColorStop(0, 'rgba(59, 130, 246, 0.44)');
  tubeGrad.addColorStop(0.35, 'rgba(186, 230, 253, 0.22)');
  tubeGrad.addColorStop(0.65, 'rgba(224, 242, 254, 0.14)');
  tubeGrad.addColorStop(1, 'rgba(30, 64, 175, 0.46)');
  ctx.fillStyle = tubeGrad;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, x, y, w, h, 36);
  ctx.fill();
  ctx.stroke();

  // Repeated metallic structural rib rings + warm interior nodes
  for (let ry = y + 70; ry < y + h - 40; ry += 95) {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 2, ry);
    ctx.lineTo(x + w - 2, ry);
    ctx.stroke();

    ctx.fillStyle = nightAmount > 0.1 ? '#fde047' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(x + 12, ry, 4, 0, Math.PI * 2);
    ctx.arc(x + w - 12, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawLandingPad(
  ctx: CanvasRenderingContext2D,
  b: Building,
  animTime: number,
  nightAmount: number,
  shadowShift: { x: number; y: number }
): void {
  ctx.save();
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const rad = Math.min(b.w, b.h) * 0.46;

  // Hexagonal platform
  const hexPath = (r: number, ox = 0, oy = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = cx + ox + Math.cos(a) * r;
      const py = cy + oy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  ctx.fillStyle = 'rgba(20, 22, 30, 0.44)';
  hexPath(rad + 6, shadowShift.x + 6, shadowShift.y + 6);
  ctx.fill();

  ctx.fillStyle = '#4b5563';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  hexPath(rad);
  ctx.fill();
  ctx.stroke();

  // Hazard yellow ring
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 7;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner circle pad
  ctx.fillStyle = '#374151';
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.54, 0, Math.PI * 2);
  ctx.fill();

  // Storage containers & rover at corner
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, b.x + 18, b.y + 22, 46, 28, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2563eb';
  drawRoundedRect(ctx, b.x + 18, b.y + 56, 46, 26, 5);
  ctx.fill();
  ctx.stroke();

  // Corner directional beacons
  const pulse = 0.6 + 0.4 * Math.sin(animTime * 4);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const bx = cx + Math.cos(a) * (rad - 12);
    const by = cy + Math.sin(a) * (rad - 12);
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#ef4444';
    ctx.globalAlpha = nightAmount > 0.2 ? pulse : 0.9;
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Futuristic Rocket sitting on pad
  drawRocket(ctx, cx, cy);

  ctx.restore();
}

export function drawRocket(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Rocket shadow
  ctx.fillStyle = 'rgba(15, 18, 26, 0.45)';
  ctx.beginPath();
  ctx.ellipse(8, 12, 34, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4 Fins
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(16, -6);
    ctx.lineTo(38, 0);
    ctx.lineTo(16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Fuselage (slightly elevated top-down silhouette)
  ctx.fillStyle = '#f1f5f9';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Nose cone & porthole
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(0, -4, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(0, -4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawCrystal(
  ctx: CanvasRenderingContext2D,
  c: CrystalCluster,
  animTime: number,
  surgeActive: boolean,
  nightAmount: number
): void {
  const rand = mulberry(c.seed);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.scale, c.scale);

  const glowRadius = surgeActive ? 68 : 42 + nightAmount * 14;
  const glowAlpha = (surgeActive ? 0.55 : 0.25 + nightAmount * 0.25) *
    (0.85 + 0.15 * Math.sin(animTime * 2.5 + c.seed));

  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, glowRadius);
  glow.addColorStop(0, `rgba(56, 189, 248, ${glowAlpha})`);
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < c.shards; i++) {
    const angle = (i / c.shards) * Math.PI * 2 + rand() * 0.5;
    const len = 13 + rand() * 14;
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, 5);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#0ea5e9' : '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bright facet highlight
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(2, -2);
    ctx.lineTo(len * 0.72, 0);
    ctx.lineTo(2, 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawStreetLight(
  ctx: CanvasRenderingContext2D,
  l: StreetLight,
  animTime: number,
  nightAmount: number
): void {
  ctx.save();
  const flicker = 0.92 + 0.08 * Math.sin(animTime * 3.1 + l.phase);
  const strength = (0.28 + nightAmount * 0.72) * flicker;

  // Golden circular illumination
  const grad = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, 68);
  grad.addColorStop(0, `rgba(253, 224, 71, ${0.42 * strength})`);
  grad.addColorStop(0.5, `rgba(251, 191, 36, ${0.16 * strength})`);
  grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(l.x, l.y, 68, 0, Math.PI * 2);
  ctx.fill();

  // Lamp post & bulb
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(l.x, l.y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(l.x, l.y, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEmoteBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  emote: EmoteKind
): void {
  if (emote === 'none') return;
  ctx.save();
  ctx.translate(x, y - 30);

  // Speech bubble background
  ctx.fillStyle = '#fffdf7';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -14, -14, 28, 22, 8);
  ctx.fill();
  ctx.stroke();

  // Little pointer triangle
  ctx.beginPath();
  ctx.moveTo(-4, 8);
  ctx.lineTo(0, 14);
  ctx.lineTo(4, 8);
  ctx.closePath();
  ctx.fillStyle = '#fffdf7';
  ctx.fill();
  ctx.stroke();

  // Programmatic symbol inside bubble (zero emojis!)
  if (emote === 'heart') {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-3.5, -4, 3.8, 0, Math.PI * 2);
    ctx.arc(3.5, -4, 3.8, 0, Math.PI * 2);
    ctx.moveTo(-7, -2.5);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(7, -2.5);
    ctx.fill();
  } else if (emote === 'anger') {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(0, -3);
    ctx.lineTo(-4, 1);
    ctx.lineTo(5, 5);
    ctx.stroke();
  } else if (emote === 'coin') {
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -3, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (emote === 'whisper') {
    ctx.fillStyle = '#6366f1';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(dx, -3, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emote === 'sleep') {
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -7);
    ctx.lineTo(5, -7);
    ctx.lineTo(-5, 1);
    ctx.lineTo(5, 1);
    ctx.stroke();
  } else if (emote === 'sparkle' || emote === 'wave' || emote === 'laugh') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(2.5, -4.5);
    ctx.lineTo(8, -3);
    ctx.lineTo(2.5, -1.5);
    ctx.lineTo(0, 4);
    ctx.lineTo(-2.5, -1.5);
    ctx.lineTo(-8, -3);
    ctx.lineTo(-2.5, -4.5);
    ctx.closePath();
    ctx.fill();
  } else {
    // chat / work / point
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(6, -5);
    ctx.moveTo(-6, -1);
    ctx.lineTo(3, -1);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    facing: number;
    walkPhase: number;
    moving: boolean;
    suitColor: string;
    visorColor: string;
    name: string;
    emote: EmoteKind;
    selected: boolean;
    hovered: boolean;
    isPlayer: boolean;
    speaking?: boolean;
    chatBubble?: string;
    sleeping?: boolean;
  }
): void {
  ctx.save();
  const bob = opts.moving ? Math.sin(opts.walkPhase) * 2.2 : 0;
  ctx.translate(opts.x, opts.y + bob);

  // Speaking ring for WebRTC proximity voice
  if (opts.speaking) {
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (opts.selected || opts.hovered) {
    ctx.strokeStyle = opts.selected ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 18, 25, 0.42)';
  ctx.beginPath();
  ctx.ellipse(2, 7 - bob, 13, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(opts.facing);

  // Oxygen backpack
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -14, -7, 8, 14, 3);
  ctx.fill();
  ctx.stroke();

  // Suit torso / shoulders
  ctx.fillStyle = opts.suitColor;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet & Visor
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(2, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = opts.sleeping ? '#475569' : opts.visorColor;
  ctx.beginPath();
  ctx.ellipse(5.5, 0, 4.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Player crown/badge
  if (opts.isPlayer) {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -17, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Nameplate when hovered/selected/player
  if (opts.selected || opts.hovered || opts.isPlayer) {
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    const label = opts.name;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    drawRoundedRect(ctx, -tw / 2 - 6, 15, tw + 12, 18, 6);
    ctx.fill();
    ctx.fillStyle = opts.isPlayer ? '#fde047' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 28);
  }

  // Emote or proximity chat bubble
  if (opts.chatBubble) {
    ctx.font = '500 11px system-ui, -apple-system, sans-serif';
    const tw = Math.min(180, ctx.measureText(opts.chatBubble).width + 14);
    ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, -tw / 2, -46, tw, 22, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText(opts.chatBubble.slice(0, 26), 0, -31);
  } else {
    drawEmoteBubble(ctx, 0, 0, opts.emote);
  }

  ctx.restore();
}

export function getNightAmount(hour: number, minute: number): number {
  const h = hour + minute / 60;
  // 0..5 night, 5..7 dawn, 7..18 day, 18..20 dusk, 20..24 night
  if (h >= 7 && h <= 18) return 0;
  if (h > 5 && h < 7) return 1 - (h - 5) / 2;
  if (h > 18 && h < 20) return (h - 18) / 2;
  return 0.88;
}

export function renderMoonbase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: VillageState,
  camera: CameraState,
  opts: RenderOptions
): void {
  const terrain = getTerrainCanvas(state);
  const h = state.clock.hour + state.clock.minute / 60;
  const nightAmount = getNightAmount(state.clock.hour, state.clock.minute);

  // Subtle sun shadow angle across day
  const sunAngle = ((h - 6) / 14) * Math.PI;
  const shadowShift = {
    x: Math.cos(sunAngle) * 5,
    y: Math.sin(sunAngle) * 3 + 2,
  };

  // Clear backdrop (deep space edge)
  ctx.fillStyle = '#191b24';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // 1-3 & 10: Terrain, Craters, Roads, Rocks
  ctx.drawImage(terrain, 0, 0);

  // 4-9: Buildings in proper layered order
  const plaza = state.map.buildings.find((b) => b.kind === 'plaza');
  if (plaza) drawPlaza(ctx, plaza, opts.animTime, nightAmount);

  for (const b of state.map.buildings) {
    if (b.kind === 'greenhouse' || b.kind === 'crop_plot') {
      drawGreenhouse(ctx, b, nightAmount, shadowShift);
    }
  }

  for (const b of state.map.buildings) {
    if (
      b.kind === 'habitat_blue' ||
      b.kind === 'habitat_red' ||
      b.kind === 'habitat_purple' ||
      b.kind === 'cantina' ||
      b.kind === 'med_bay'
    ) {
      drawHouse(ctx, b, nightAmount, shadowShift);
    } else if (b.kind === 'command_center') {
      drawCommandCenter(ctx, b, nightAmount, shadowShift);
    } else if (b.kind === 'utility_pod') {
      drawUtilityPod(ctx, b, nightAmount, shadowShift);
    }
  }

  for (const b of state.map.buildings) {
    if (b.kind === 'solar_farm') drawSolarFarm(ctx, b, shadowShift);
    else if (b.kind === 'comm_station') drawSatelliteDish(ctx, b, opts.animTime, shadowShift);
    else if (b.kind === 'transit_tunnel') drawTransitTunnel(ctx, b, opts.animTime, nightAmount);
    else if (b.kind === 'landing_pad') drawLandingPad(ctx, b, opts.animTime, nightAmount, shadowShift);
  }

  // Crystals
  const surge = state.activeEvent.kind === 'crystal_surge';
  for (const c of state.map.crystals) {
    drawCrystal(ctx, c, opts.animTime, surge, nightAmount);
  }

  // Villagers
  for (const v of state.villagers) {
    drawCharacter(ctx, {
      x: v.x,
      y: v.y,
      facing: v.facing,
      walkPhase: v.walkPhase,
      moving: Math.abs(v.vx) > 1 || Math.abs(v.vy) > 1,
      suitColor: v.suitColor,
      visorColor: v.visorColor,
      name: v.name.split(' ')[0],
      emote: v.emote,
      selected: opts.selectedActorId === v.id,
      hovered: opts.hoveredActorId === v.id,
      isPlayer: false,
      sleeping: v.activity === 'sleeping',
    });
  }

  // Player Avatars (Offline single-player hook & Phase 2 multiplayer players)
  for (const p of Object.values(state.players)) {
    drawCharacter(ctx, {
      x: p.x,
      y: p.y,
      facing: p.facing,
      walkPhase: p.walkPhase,
      moving: Math.abs(p.vx) > 1 || Math.abs(p.vy) > 1,
      suitColor: p.suitColor,
      visorColor: p.accentColor,
      name: p.name,
      emote: p.emote,
      selected: opts.selectedActorId === p.id,
      hovered: opts.hoveredActorId === p.id,
      isPlayer: true,
      speaking: p.speaking,
      chatBubble: p.chatBubble,
    });
  }

  // 11. Streetlights
  for (const l of state.map.streetLights) {
    drawStreetLight(ctx, l, opts.animTime, nightAmount);
  }

  // 12. Selection & hover highlights for buildings
  for (const b of state.map.buildings) {
    const isSel = opts.selectedBuildingId === b.id;
    const isHov = opts.hoveredBuildingId === b.id;
    if (!isSel && !isHov) continue;
    ctx.save();
    ctx.strokeStyle = isSel ? '#facc15' : '#38bdf8';
    ctx.lineWidth = isSel ? 4 : 2.5;
    ctx.setLineDash(isSel ? [] : [8, 6]);
    if (b.kind === 'plaza') {
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawRoundedRect(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  // Day/Night Atmosphere Tint & Meteor Shower streaks in screen space
  if (nightAmount > 0.02) {
    ctx.fillStyle = `rgba(11, 18, 42, ${0.46 * nightAmount})`;
    ctx.fillRect(0, 0, width, height);
  } else if (h >= 17.5 && h <= 19) {
    ctx.fillStyle = 'rgba(217, 119, 6, 0.08)';
    ctx.fillRect(0, 0, width, height);
  }

  if (state.activeEvent.kind === 'meteor_shower') {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const t = (opts.animTime * 0.8 + i * 1.7) % 3;
      if (t < 0.7) {
        const mx = ((i * 313) % width) + t * 240;
        const my = ((i * 179) % (height * 0.5)) + t * 140;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - 48, my - 28);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export function screenToWorld(
  sx: number,
  sy: number,
  width: number,
  height: number,
  camera: CameraState
): { x: number; y: number } {
  return {
    x: (sx - width / 2) / camera.zoom + camera.x,
    y: (sy - height / 2) / camera.zoom + camera.y,
  };
}

export function hitTestEntity(
  wx: number,
  wy: number,
  state: VillageState
): { actorId: string | null; buildingId: string | null } {
  for (const p of Object.values(state.players)) {
    if (Math.hypot(p.x - wx, p.y - wy) <= 20) {
      return { actorId: p.id, buildingId: null };
    }
  }
  for (const v of state.villagers) {
    if (Math.hypot(v.x - wx, v.y - wy) <= 20) {
      return { actorId: v.id, buildingId: null };
    }
  }
  // Check non-plaza buildings first, then plaza
  for (const b of state.map.buildings) {
    if (b.kind === 'plaza') continue;
    if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) {
      return { actorId: null, buildingId: b.id };
    }
  }
  const plaza = state.map.buildings.find((b) => b.kind === 'plaza');
  if (
    plaza &&
    Math.hypot(wx - state.map.plazaCenter.x, wy - state.map.plazaCenter.y) <=
      state.map.plazaCenter.radius
  ) {
    return { actorId: null, buildingId: plaza.id };
  }
  return { actorId: null, buildingId: null };
}
