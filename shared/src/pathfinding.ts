import type { TileKind, WorldMap } from './types.ts';

export function getTile(map: WorldMap, col: number, row: number): TileKind {
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return 'blocked';
  return map.tiles[row * map.cols + col];
}

export function isWalkableTile(map: WorldMap, col: number, row: number): boolean {
  return getTile(map, col, row) !== 'blocked';
}

export function worldToTile(map: WorldMap, x: number, y: number): { col: number; row: number } {
  return {
    col: Math.max(0, Math.min(map.cols - 1, Math.floor(x / map.tileSize))),
    row: Math.max(0, Math.min(map.rows - 1, Math.floor(y / map.tileSize))),
  };
}

export function tileToWorld(map: WorldMap, col: number, row: number): { x: number; y: number } {
  return {
    x: (col + 0.5) * map.tileSize,
    y: (row + 0.5) * map.tileSize,
  };
}

function findNearestWalkable(
  map: WorldMap,
  col: number,
  row: number
): { col: number; row: number } {
  if (isWalkableTile(map, col, row)) return { col, row };
  for (let radius = 1; radius <= 8; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
        const nc = col + dc;
        const nr = row + dr;
        if (isWalkableTile(map, nc, nr)) return { col: nc, row: nr };
      }
    }
  }
  return { col: Math.floor(map.plazaCenter.x / map.tileSize), row: Math.floor(map.plazaCenter.y / map.tileSize) };
}

function tileCost(kind: TileKind): number {
  if (kind === 'road' || kind === 'plaza' || kind === 'bridge') return 1;
  if (kind === 'regolith') return 1.55; // Villagers prefer paved lunar paths
  return 999;
}

export function findPath(
  map: WorldMap,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): Array<{ x: number; y: number }> {
  const sRaw = worldToTile(map, startX, startY);
  const gRaw = worldToTile(map, goalX, goalY);
  const start = findNearestWalkable(map, sRaw.col, sRaw.row);
  const goal = findNearestWalkable(map, gRaw.col, gRaw.row);

  if (start.col === goal.col && start.row === goal.row) {
    return [tileToWorld(map, goal.col, goal.row)];
  }

  const total = map.cols * map.rows;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const idx = (c: number, r: number) => r * map.cols + c;
  const startIdx = idx(start.col, start.row);
  const goalIdx = idx(goal.col, goal.row);

  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goal.col - start.col, goal.row - start.row);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  let iterations = 0;
  while (open.length > 0 && iterations < 2500) {
    iterations++;
    let bestPos = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < bestF) {
        bestF = fScore[open[i]];
        bestPos = i;
      }
    }

    const current = open[bestPos];
    open[bestPos] = open[open.length - 1];
    open.pop();
    inOpen[current] = 0;
    closed[current] = 1;

    if (current === goalIdx) {
      const path: Array<{ x: number; y: number }> = [];
      let cur = current;
      while (cur !== -1 && cur !== startIdx) {
        const c = cur % map.cols;
        const r = Math.floor(cur / map.cols);
        path.push(tileToWorld(map, c, r));
        cur = cameFrom[cur];
      }
      path.reverse();
      return path;
    }

    const cc = current % map.cols;
    const cr = Math.floor(current / map.cols);

    for (const [dc, dr, stepMult] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (!isWalkableTile(map, nc, nr)) continue;
      if (dc !== 0 && dr !== 0) {
        if (!isWalkableTile(map, cc + dc, cr) || !isWalkableTile(map, cc, cr + dr)) {
          continue;
        }
      }
      const nIdx = idx(nc, nr);
      if (closed[nIdx]) continue;

      const tentativeG = gScore[current] + stepMult * tileCost(getTile(map, nc, nr));
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(goal.col - nc, goal.row - nr);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  return [tileToWorld(map, goal.col, goal.row)];
}
