// maze.js — the sunken labyrinth itself: generation, pathfinding, and the
// placement of the exit portal, brass keys, locked gates, embers and the
// sentinels that patrol the dark.
//
// Wall model: vWall[x][y] is the wall on the left edge of cell (x, y), for
// x in 0..width; hWall[x][y] is the wall on the top edge of cell (x, y), for
// y in 0..height. A locked gate sits on an opened edge and blocks it until
// the bearer spends a brass key.

import { mulberry32, shuffleInPlace } from './rng.js';

export const DIRS = [
  { dx: 1, dy: 0, name: 'east' },
  { dx: -1, dy: 0, name: 'west' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: 0, dy: -1, name: 'north' },
];

export function edgeKey(x, y, dx, dy) {
  // Canonical name of the edge crossed leaving cell (x, y) toward (dx, dy).
  if (dx === 1) return 'v:' + (x + 1) + ',' + y;
  if (dx === -1) return 'v:' + x + ',' + y;
  if (dy === 1) return 'h:' + x + ',' + (y + 1);
  return 'h:' + x + ',' + y;
}

export class Maze {
  constructor(width, height, seed) {
    this.width = width;
    this.height = height;
    this.rand = mulberry32(seed);
    this.vWall = [];
    this.hWall = [];
    for (let x = 0; x <= width; x++) this.vWall.push(new Array(height).fill(true));
    for (let x = 0; x < width; x++) this.hWall.push(new Array(height + 1).fill(true));
    this.gates = new Map(); // edgeKey -> { x, y, dx, dy, open }
    this.carve();
    this.braid(0.14);
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  // Recursive-backtracker carve: a perfect maze first, loops added after.
  carve() {
    const { width, height, rand } = this;
    const seen = new Set(['0,' + (height - 1)]);
    const stack = [{ x: 0, y: height - 1 }];
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const options = DIRS.filter((d) => {
        const nx = cur.x + d.dx;
        const ny = cur.y + d.dy;
        return this.inside(nx, ny) && !seen.has(nx + ',' + ny);
      });
      if (!options.length) {
        stack.pop();
        continue;
      }
      const d = options[Math.floor(rand() * options.length)];
      this.openEdge(cur.x, cur.y, d.dx, d.dy);
      const next = { x: cur.x + d.dx, y: cur.y + d.dy };
      seen.add(next.x + ',' + next.y);
      stack.push(next);
    }
  }

  openEdge(x, y, dx, dy) {
    if (dx === 1) this.vWall[x + 1][y] = false;
    else if (dx === -1) this.vWall[x][y] = false;
    else if (dy === 1) this.hWall[x][y + 1] = false;
    else this.hWall[x][y] = false;
  }

  // Knock out a share of the remaining interior walls so the labyrinth has
  // loops: a wrong turn costs time and oil, but rarely a full backtrack.
  braid(share) {
    const { width, height, rand } = this;
    const candidates = [];
    for (let x = 1; x < width; x++)
      for (let y = 0; y < height; y++) if (this.vWall[x][y]) candidates.push(['v', x, y]);
    for (let x = 0; x < width; x++)
      for (let y = 1; y < height; y++) if (this.hWall[x][y]) candidates.push(['h', x, y]);
    shuffleInPlace(candidates, rand);
    const count = Math.floor(candidates.length * share);
    for (let i = 0; i < count; i++) {
      const [kind, x, y] = candidates[i];
      if (kind === 'v') this.vWall[x][y] = false;
      else this.hWall[x][y] = false;
    }
  }

  wallBetween(x, y, dx, dy) {
    if (dx === 1) return this.vWall[x + 1][y];
    if (dx === -1) return this.vWall[x][y];
    if (dy === 1) return this.hWall[x][y + 1];
    return this.hWall[x][y];
  }

  gateBetween(x, y, dx, dy) {
    return this.gates.get(edgeKey(x, y, dx, dy)) || null;
  }

  // Can a walker cross from (x, y) toward (dx, dy)? Closed gates block
  // everyone; `throughGates` lets the exit search ignore them.
  passable(x, y, dx, dy, throughGates = false) {
    const nx = x + dx;
    const ny = y + dy;
    if (!this.inside(nx, ny)) return false;
    if (this.wallBetween(x, y, dx, dy)) return false;
    const gate = this.gateBetween(x, y, dx, dy);
    if (gate && !gate.open && !throughGates) return false;
    return true;
  }

  // Breadth-first distances (and parents) from a cell.
  flood(sx, sy, throughGates = false) {
    const dist = new Map([[sx + ',' + sy, 0]]);
    const parent = new Map();
    const queue = [{ x: sx, y: sy }];
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head];
      const d0 = dist.get(cur.x + ',' + cur.y);
      for (const d of DIRS) {
        if (!this.passable(cur.x, cur.y, d.dx, d.dy, throughGates)) continue;
        const nx = cur.x + d.dx;
        const ny = cur.y + d.dy;
        const key = nx + ',' + ny;
        if (dist.has(key)) continue;
        dist.set(key, d0 + 1);
        parent.set(key, cur);
        queue.push({ x: nx, y: ny });
      }
    }
    return { dist, parent };
  }

  pathTo(sx, sy, tx, ty, throughGates = false) {
    if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
    const { dist, parent } = this.flood(sx, sy, throughGates);
    if (!dist.has(tx + ',' + ty)) return null;
    const path = [{ x: tx, y: ty }];
    let cur = { x: tx, y: ty };
    while (!(cur.x === sx && cur.y === sy)) {
      cur = parent.get(cur.x + ',' + cur.y);
      path.push(cur);
    }
    return path.reverse();
  }

  deadEnds() {
    const ends = [];
    for (let x = 0; x < this.width; x++) {
      for (let y = 0; y < this.height; y++) {
        let open = 0;
        for (const d of DIRS) if (this.passable(x, y, d.dx, d.dy, true)) open++;
        if (open === 1) ends.push({ x, y });
      }
    }
    return ends;
  }
}

// Depth table: each descent is wider, darker and better guarded.
export function depthSpec(depth) {
  const width = Math.min(15 + (depth - 1) * 2, 27);
  const height = Math.min(11 + (depth - 1) * 2, 19);
  return {
    depth,
    width,
    height,
    sentinels: depth === 1 ? 0 : Math.min(1 + Math.floor((depth - 1) * 0.9), 5),
    gates: depth === 1 ? 0 : depth < 4 ? 1 : 2,
    embers: 8 + depth * 3,
    oilDrainPerSec: 0.55 + depth * 0.09, // percent of a full lantern
    sentinelSpeed: 2.05 + depth * 0.14, // cells per second
    parSeconds: Math.round(width * height * 0.62),
  };
}

// Build one depth: maze, start, exit portal, gates with their keys hidden on
// the reachable side, embers in the dead ends, sentinel spawn cells.
export function buildDepth(depth, runSeed) {
  const spec = depthSpec(depth);
  const maze = new Maze(spec.width, spec.height, runSeed + depth * 7919);
  const rand = maze.rand;
  const start = { x: 0, y: spec.height - 1 };

  // The way out is the cell the flood reaches last: the deepest point of the
  // labyrinth from where the bearer steps in.
  const fromStart = maze.flood(start.x, start.y, true);
  let exit = start;
  let exitDist = -1;
  for (const [key, d] of fromStart.dist) {
    if (d > exitDist) {
      exitDist = d;
      const [x, y] = key.split(',').map(Number);
      exit = { x, y };
    }
  }
  const solution = maze.pathTo(start.x, start.y, exit.x, exit.y, true);

  // Gates bar the true route; each key waits in a branch the bearer can
  // reach without crossing its gate, so every depth is always solvable.
  const keys = [];
  if (spec.gates > 0 && solution.length > 14) {
    const fractions = spec.gates === 1 ? [0.55] : [0.38, 0.72];
    for (const frac of fractions) {
      const at = Math.floor(solution.length * frac);
      const a = solution[at];
      const b = solution[at + 1];
      if (!a || !b) continue;
      const key = edgeKey(a.x, a.y, b.x - a.x, b.y - a.y);
      if (maze.gates.has(key)) continue;
      maze.gates.set(key, { x: a.x, y: a.y, dx: b.x - a.x, dy: b.y - a.y, open: false });
      // With every gate shut so far, where can the bearer still walk?
      const reach = maze.flood(start.x, start.y, false);
      const onRoute = new Set(solution.slice(0, at + 1).map((c) => c.x + ',' + c.y));
      let best = null;
      let bestScore = -1;
      for (const [cellKey, d] of reach.dist) {
        if (onRoute.has(cellKey) || d < 4) continue;
        const [x, y] = cellKey.split(',').map(Number);
        if (keys.some((k) => k.x === x && k.y === y)) continue;
        // Prefer a proper detour: far from the route, deep in a branch.
        const score = d + rand() * 6;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
      if (best) keys.push({ x: best.x, y: best.y, taken: false });
      else maze.gates.delete(key); // nowhere fair to hide the key: no gate
    }
  }

  // Embers reward the dead ends and the long way round.
  const embers = [];
  const takenCells = new Set([start.x + ',' + start.y, exit.x + ',' + exit.y]);
  for (const k of keys) takenCells.add(k.x + ',' + k.y);
  const ends = shuffleInPlace(maze.deadEnds(), rand);
  const everywhere = [];
  for (let x = 0; x < spec.width; x++)
    for (let y = 0; y < spec.height; y++) everywhere.push({ x, y });
  shuffleInPlace(everywhere, rand);
  for (const cell of [...ends, ...everywhere]) {
    if (embers.length >= spec.embers) break;
    const key = cell.x + ',' + cell.y;
    if (takenCells.has(key)) continue;
    if ((fromStart.dist.get(key) || 0) < 3) continue;
    takenCells.add(key);
    embers.push({ x: cell.x, y: cell.y, taken: false, phase: rand() * Math.PI * 2 });
  }

  // Sentinels wake far from the entrance, spread across the maze.
  const spawns = [];
  const farCells = everywhere.filter((c) => (fromStart.dist.get(c.x + ',' + c.y) || 0) > exitDist * 0.45);
  for (const cell of farCells) {
    if (spawns.length >= spec.sentinels) break;
    if (spawns.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 6)) continue;
    spawns.push({ x: cell.x, y: cell.y });
  }

  return { spec, maze, start, exit, exitDist, solution, keys, embers, spawns };
}
