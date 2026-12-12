// main.js — LANTERNDEEP game state and loop: the bearer's walk, sentinel
// patrols, lantern oil, keys and gates, scoring, and the screens around a
// run. Maze shape lives in maze.js, drawing in render.js, sound in audio.js.

import { buildDepth } from './maze.js';
import { LanternAudio } from './audio.js';
import { Input } from './input.js';
import { clamp, mulberry32 } from './rng.js';
import {
  VIEW_W, VIEW_H, CELL,
  drawWorld, drawTitle, drawPause, drawLevelClear, drawGameOver, drawWin,
  worldToScreen,
} from './render.js';
import { stageShot } from './shots.js';

const WIN_DEPTH = 5;
const PLAYER_RADIUS = 0.3;
const WALK_SPEED = 3.45; // cells per second
const SPRINT_SPEED = 4.9;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  mode: 'title', // title | play | pause | clear | over | win
  depth: 1,
  runSeed: 20261212,
  maze: null,
  spec: null,
  start: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  keys: [],
  embers: [],
  sentinels: [],
  explored: new Set(),
  player: { x: 0.5, y: 0.5, face: -Math.PI / 2, moving: false, stride: 0, invuln: 0, cellX: 0, cellY: 0 },
  cam: { x: 0, y: 0 },
  hearts: 3,
  oil: 100,
  keysHeld: 0,
  embersGot: 0,
  totalEmbers: 0,
  steps: 0,
  levelTime: 0,
  totalTime: 0,
  score: 0,
  checkpoint: { x: 0.5, y: 0.5 },
  particles: [],
  floaters: [],
  flash: 0,
  muted: false,
  lastClear: null,
  bestScore: Number(localStorage.getItem('lanterndeep-best-score') || 0),
  bestDepth: Number(localStorage.getItem('lanterndeep-best-depth') || 0),
  frozen: false, // screenshot staging holds the clock still
  input: null,
  objectiveText() {
    const gateShut = [...state.maze.gates.values()].some((g) => !g.open);
    if (gateShut && state.keysHeld === 0 && state.keys.some((k) => !k.taken)) {
      return 'A brass gate bars the way — find its key.';
    }
    if (gateShut && state.keysHeld > 0) return 'You hold the brass key. Open the gate.';
    if (!state.explored.has(state.exit.x + ',' + state.exit.y)) {
      return 'Find the golden portal. Follow the map you make.';
    }
    return 'The portal is marked on your map. Go down.';
  },
  get lanternRadius() {
    return 1.9 + 3.9 * clamp(state.oil / 100, 0, 1);
  },
};

const audio = new LanternAudio();
state.input = new Input(canvas, onAction);

// ------------------------------------------------------------ run setup

function loadDepth(depth) {
  const built = buildDepth(depth, state.runSeed);
  state.depth = depth;
  state.spec = built.spec;
  state.maze = built.maze;
  state.start = built.start;
  state.exit = built.exit;
  state.keys = built.keys;
  state.embers = built.embers;
  state.explored = new Set();
  state.embersGot = 0;
  state.keysHeld = 0;
  state.steps = 0;
  state.levelTime = 0;
  state.oil = Math.min(100, state.oil + 35);
  state.player.x = built.start.x + 0.5;
  state.player.y = built.start.y + 0.5;
  state.player.cellX = built.start.x;
  state.player.cellY = built.start.y;
  state.player.invuln = 1;
  state.checkpoint = { x: state.player.x, y: state.player.y };
  state.cam.x = state.player.x;
  state.cam.y = state.player.y;
  state.particles = [];
  state.floaters = [];
  const rand = mulberry32(state.runSeed * 31 + depth * 101);
  state.sentinels = built.spawns.map((s, i) => ({
    x: s.x + 0.5,
    y: s.y + 0.5,
    cellX: s.x,
    cellY: s.y,
    path: [],
    pathAt: 0,
    chasing: false,
    repath: rand() * 0.5,
    phase: i * 1.93,
    wanderRand: mulberry32(state.runSeed + depth * 31337 + i * 7717),
  }));
  revealAround();
}

function newRun() {
  state.runSeed = (Date.now() % 2147483647) >>> 0;
  state.score = 0;
  state.hearts = 3;
  state.oil = 100;
  state.totalEmbers = 0;
  state.totalTime = 0;
  loadDepth(1);
  state.mode = 'play';
}

function saveBest() {
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    localStorage.setItem('lanterndeep-best-score', String(state.bestScore));
  }
  if (state.depth > state.bestDepth) {
    state.bestDepth = state.depth;
    localStorage.setItem('lanterndeep-best-depth', String(state.bestDepth));
  }
}

// ------------------------------------------------------------- exploring

// The map fills in along the corridors the lantern light reaches: a flood
// through open passages, out to the light's edge.
function revealAround() {
  const pl = state.player;
  const reach = state.lanternRadius + 0.4;
  const { dist } = state.maze.flood(Math.floor(pl.x), Math.floor(pl.y), true);
  for (const [key, d] of dist) {
    if (d <= reach) state.explored.add(key);
  }
}

// -------------------------------------------------------------- movement

// Circle against the wall segments around a point; gates count as walls
// until opened. Returns the corrected position.
function collide(x, y) {
  const maze = state.maze;
  const r = PLAYER_RADIUS;
  const halfThick = 0.085;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const segments = [];
  for (let gx = cx - 1; gx <= cx + 2; gx++) {
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      if (gx >= 0 && gx <= maze.width && gy >= 0 && gy < maze.height && maze.vWall[gx][gy]) {
        segments.push([gx, gy, gx, gy + 1]);
      }
    }
  }
  for (let gx = cx - 1; gx <= cx + 1; gx++) {
    for (let gy = cy - 1; gy <= cy + 2; gy++) {
      if (gx >= 0 && gx < maze.width && gy >= 0 && gy <= maze.height && maze.hWall[gx][gy]) {
        segments.push([gx, gy, gx + 1, gy]);
      }
    }
  }
  for (const gate of maze.gates.values()) {
    if (gate.open) continue;
    const ex = gate.x + 0.5 + gate.dx * 0.5;
    const ey = gate.y + 0.5 + gate.dy * 0.5;
    if (Math.abs(ex - x) > 1.6 || Math.abs(ey - y) > 1.6) continue;
    if (gate.dx !== 0) segments.push([ex, gate.y, ex, gate.y + 1]);
    else segments.push([gate.x, ey, gate.x + 1, ey]);
  }
  for (const [x1, y1, x2, y2] of segments) {
    const nearestX = clamp(x, Math.min(x1, x2) - halfThick, Math.max(x1, x2) + halfThick);
    const nearestY = clamp(y, Math.min(y1, y2) - halfThick, Math.max(y1, y2) + halfThick);
    let dx = x - nearestX;
    let dy = y - nearestY;
    const distSq = dx * dx + dy * dy;
    if (distSq >= r * r) continue;
    if (distSq < 1e-9) {
      // Centre inside the wall slab: push out along its thinner axis.
      if (x1 === x2) x = x < x1 ? x1 - halfThick - r : x1 + halfThick + r;
      else y = y < y1 ? y1 - halfThick - r : y1 + halfThick + r;
      continue;
    }
    const dist = Math.sqrt(distSq);
    x = nearestX + (dx / dist) * r;
    y = nearestY + (dy / dist) * r;
  }
  x = clamp(x, r + 0.09, maze.width - r - 0.09);
  y = clamp(y, r + 0.09, maze.height - r - 0.09);
  return { x, y };
}

function burst(x, y, color, count, speed = 1.4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 0.4,
      life: 0.5 + Math.random() * 0.5,
      max: 1,
      color,
      size: 2 + Math.random() * 2.6,
    });
  }
}

function floater(x, y, text, color = '#ffd76a') {
  state.floaters.push({ x, y, text, color, life: 1.4 });
}

// -------------------------------------------------------------- sentinels

function sentinelThink(s, dt) {
  const maze = state.maze;
  const pl = state.player;
  s.repath -= dt;
  const myCell = { x: Math.floor(s.x), y: Math.floor(s.y) };
  const playerCell = { x: Math.floor(pl.x), y: Math.floor(pl.y) };
  const toPlayer = maze.pathTo(myCell.x, myCell.y, playerCell.x, playerCell.y, false);
  const huntRange = 6;
  s.chasing = Boolean(toPlayer && toPlayer.length - 1 <= huntRange && pl.invuln <= 0);
  if (s.repath <= 0 || s.pathAt >= s.path.length) {
    s.repath = s.chasing ? 0.35 : 0.8;
    if (s.chasing && toPlayer) {
      s.path = toPlayer;
    } else {
      // Patrol: drift to a far reachable cell and back through the dark.
      const { dist } = maze.flood(myCell.x, myCell.y, false);
      const options = [];
      for (const [key, d] of dist) if (d >= 5 && d <= 11) options.push(key);
      if (options.length) {
        const [tx, ty] = options[Math.floor(s.wanderRand() * options.length)].split(',').map(Number);
        s.path = maze.pathTo(myCell.x, myCell.y, tx, ty, false) || [];
      } else {
        s.path = [];
      }
    }
    s.pathAt = 1; // path[0] is the cell it already stands in
  }
  if (s.pathAt < s.path.length) {
    const target = s.path[s.pathAt];
    const tx = target.x + 0.5;
    const ty = target.y + 0.5;
    const dx = tx - s.x;
    const dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    const speed = state.spec.sentinelSpeed * (s.chasing ? 1.12 : 0.72);
    if (dist < 0.06) {
      s.pathAt++;
    } else {
      s.x += (dx / dist) * Math.min(dist, speed * dt);
      s.y += (dy / dist) * Math.min(dist, speed * dt);
    }
  }
  s.cellX = Math.floor(s.x);
  s.cellY = Math.floor(s.y);
}

function caughtBySentinel() {
  state.hearts -= 1;
  state.flash = 1;
  state.levelTime += 10;
  audio.caught();
  burst(state.player.x, state.player.y, '#b28cff', 26, 2);
  if (state.hearts <= 0) {
    state.mode = 'over';
    saveBest();
    audio.gameOver();
    audio.setPortalNear(0);
    return;
  }
  floater(state.player.x, state.player.y - 0.6, '-1 heart · +10s', '#ff8a7a');
  state.player.x = state.checkpoint.x;
  state.player.y = state.checkpoint.y;
  state.player.invuln = 2.2;
  state.cam.x = state.player.x;
  state.cam.y = state.player.y;
  for (const s of state.sentinels) {
    s.path = [];
    s.pathAt = 0;
    s.repath = 0.6;
  }
  revealAround();
}

// ---------------------------------------------------------------- update

let stepAcc = 0;
let revealAcc = 0;

function updatePlay(dt, t) {
  const pl = state.player;
  state.levelTime += dt;
  state.totalTime += dt;
  if (pl.invuln > 0) pl.invuln -= dt;
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);

  const screen = worldToScreen(state, pl.x, pl.y);
  const dir = state.input.direction(screen);
  pl.moving = Boolean(dir);
  if (dir) {
    const sprinting = state.input.sprinting;
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    const nx = pl.x + dir.dx * speed * dt;
    const ny = pl.y + dir.dy * speed * dt;
    const fixed = collide(nx, ny);
    pl.x = fixed.x;
    pl.y = fixed.y;
    pl.face = Math.atan2(dir.dy, dir.dx);
    pl.stride += dt * (sprinting ? 13 : 9.5);
    stepAcc += dt * speed;
    if (stepAcc > 0.62) {
      stepAcc = 0;
      audio.step(sprinting);
    }
    state.oil = Math.max(0, state.oil - state.spec.oilDrainPerSec * dt * (sprinting ? 2.1 : 1));
    const cellX = Math.floor(pl.x);
    const cellY = Math.floor(pl.y);
    if (cellX !== pl.cellX || cellY !== pl.cellY) {
      pl.cellX = cellX;
      pl.cellY = cellY;
      state.steps += 1;
    }
  } else {
    state.oil = Math.max(0, state.oil - state.spec.oilDrainPerSec * dt * 0.35);
  }

  revealAcc += dt;
  if (revealAcc > 0.12) {
    revealAcc = 0;
    revealAround();
  }

  // Camera glides after the bearer, clamped to the labyrinth.
  const viewCellsX = VIEW_W / CELL / 2;
  const viewCellsY = VIEW_H / CELL / 2;
  const targetX = clamp(pl.x, Math.min(viewCellsX, state.maze.width / 2), Math.max(state.maze.width - viewCellsX, state.maze.width / 2));
  const targetY = clamp(pl.y, Math.min(viewCellsY, state.maze.height / 2), Math.max(state.maze.height - viewCellsY, state.maze.height / 2));
  const ease = 1 - Math.exp(-dt * 5.2);
  state.cam.x += (targetX - state.cam.x) * ease;
  state.cam.y += (targetY - state.cam.y) * ease;

  // Pickups.
  for (const ember of state.embers) {
    if (ember.taken) continue;
    if (Math.hypot(pl.x - (ember.x + 0.5), pl.y - (ember.y + 0.5)) < 0.52) {
      ember.taken = true;
      state.embersGot += 1;
      state.totalEmbers += 1;
      state.oil = Math.min(100, state.oil + 17);
      state.score += 50;
      audio.ember();
      burst(ember.x + 0.5, ember.y + 0.5, '#ffb347', 14, 1.1);
      floater(ember.x + 0.5, ember.y, '+50 · oil');
      if (state.embersGot % 8 === 0 && state.hearts < 3) {
        state.hearts += 1;
        audio.heart();
        floater(pl.x, pl.y - 0.7, '+1 heart', '#ff9a9a');
      }
    }
  }
  for (const key of state.keys) {
    if (key.taken) continue;
    if (Math.hypot(pl.x - (key.x + 0.5), pl.y - (key.y + 0.5)) < 0.55) {
      key.taken = true;
      state.keysHeld += 1;
      state.score += 150;
      audio.keyPickup();
      burst(key.x + 0.5, key.y + 0.5, '#ffd76a', 18, 1.3);
      floater(key.x + 0.5, key.y, 'BRASS KEY +150');
    }
  }

  // Gates: walk into one holding a key and it grinds open; without, it rattles.
  for (const gate of state.maze.gates.values()) {
    if (gate.open) {
      gate.openAnim = Math.min(1, (gate.openAnim || 0) + dt * 1.4);
      continue;
    }
    const ex = gate.x + 0.5 + gate.dx * 0.5;
    const ey = gate.y + 0.5 + gate.dy * 0.5;
    const near = Math.hypot(pl.x - ex, pl.y - ey) < 0.72;
    if (near && state.keysHeld > 0) {
      gate.open = true;
      gate.openAnim = 0;
      state.keysHeld -= 1;
      state.score += 200;
      state.checkpoint = { x: gate.x + gate.dx + 0.5, y: gate.y + gate.dy + 0.5 };
      audio.gateGrind();
      burst(ex, ey, '#e8c476', 22, 1.2);
      floater(ex, ey - 0.6, 'GATE OPEN +200');
      revealAround();
    } else if (near && !gate.rattled) {
      gate.rattled = true;
      audio.lockedRattle();
      floater(ex, ey - 0.6, 'LOCKED — FIND THE BRASS KEY', '#cfe8e2');
      setTimeout(() => { gate.rattled = false; }, 1600);
    }
  }

  // Sentinels.
  for (const s of state.sentinels) {
    sentinelThink(s, dt);
    if (pl.invuln <= 0 && Math.hypot(pl.x - s.x, pl.y - s.y) < 0.52) {
      caughtBySentinel();
      return;
    }
  }

  // Portal hum swells as the way down nears.
  const portalDist = Math.hypot(pl.x - (state.exit.x + 0.5), pl.y - (state.exit.y + 0.5));
  audio.setPortalNear(clamp(1 - portalDist / 7, 0, 1));
  if (Math.random() < dt * 6 && portalDist < 5) {
    burst(state.exit.x + 0.5, state.exit.y + 0.5, '#ffd76a', 1, 0.5);
  }

  // The way down.
  if (Math.floor(pl.x) === state.exit.x && Math.floor(pl.y) === state.exit.y &&
      Math.hypot(pl.x - (state.exit.x + 0.5), pl.y - (state.exit.y + 0.5)) < 0.55) {
    clearDepth();
  }
}

function clearDepth() {
  const timeBonus = Math.max(0, Math.round((state.spec.parSeconds - state.levelTime) * 10));
  const exploredPct = Math.round((state.explored.size / (state.maze.width * state.maze.height)) * 100);
  state.score += 500 + timeBonus;
  state.lastClear = {
    depth: state.depth,
    time: state.levelTime,
    par: state.spec.parSeconds,
    steps: state.steps,
    embers: state.embersGot,
    embersTotal: state.embers.length,
    exploredPct,
    timeBonus,
  };
  audio.levelClear();
  audio.setPortalNear(0);
  burst(state.exit.x + 0.5, state.exit.y + 0.5, '#ffd76a', 40, 2.2);
  saveBest();
  state.mode = state.depth >= WIN_DEPTH && !state.endless ? 'win' : 'clear';
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy -= dt * 0.7;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) {
    f.y -= dt * 0.55;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

// ---------------------------------------------------------------- actions

function onAction(code) {
  audio.unlock();
  if (code === 'KeyM') {
    state.muted = audio.toggleMute();
    return;
  }
  if (state.mode === 'title') {
    if (code === 'Enter' || code === 'Space' || code === 'MouseDown' || code === 'TouchDown') {
      audio.uiClick();
      newRun();
    }
    return;
  }
  if (state.mode === 'play') {
    if (code === 'KeyP' || code === 'Escape') state.mode = 'pause';
    if (code === 'KeyR') newRun();
    return;
  }
  if (state.mode === 'pause') {
    if (code === 'KeyP' || code === 'Escape' || code === 'Enter') state.mode = 'play';
    if (code === 'KeyR') newRun();
    return;
  }
  if (state.mode === 'clear') {
    if (code === 'Enter' || code === 'Space' || code === 'MouseDown') {
      audio.uiClick();
      loadDepth(state.depth + 1);
      state.mode = 'play';
    }
    return;
  }
  if (state.mode === 'win') {
    if (code === 'Enter' || code === 'Space') {
      state.endless = true;
      loadDepth(state.depth + 1);
      state.mode = 'play';
    }
    if (code === 'KeyR') {
      state.endless = false;
      newRun();
    }
    return;
  }
  if (state.mode === 'over') {
    if (code === 'Enter' || code === 'Space' || code === 'MouseDown') {
      state.endless = false;
      newRun();
    }
  }
}

// ------------------------------------------------------------------- loop

loadDepth(1);
state.mode = 'title';

const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) stageShot(state, shotName, { loadDepth, clearDepth });

let lastMs = performance.now();
let clock = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  if (!state.frozen) clock += dt;
  const t = state.frozen ? state.frozenTime : clock;
  if (!state.frozen) {
    if (state.mode === 'play') updatePlay(dt, t);
    else if (state.mode === 'title') {
      // The title drifts over a sleeping maze, lantern wandering the dark.
      state.cam.x = state.maze.width / 2 + Math.sin(clock * 0.11) * 2.4;
      state.cam.y = state.maze.height / 2 + Math.cos(clock * 0.09) * 1.4;
      state.player.x = state.cam.x + Math.sin(clock * 0.23) * 2.2;
      state.player.y = state.cam.y + Math.cos(clock * 0.19) * 1.2;
      state.player.face = clock * 0.23 + Math.PI / 2;
      revealAround();
    }
    updateParticles(dt);
    audio.update(dt, state.mode === 'play');
  }
  drawWorld(ctx, state, t);
  if (state.mode === 'title') drawTitle(ctx, state, t);
  else if (state.mode === 'pause') drawPause(ctx, state);
  else if (state.mode === 'clear') drawLevelClear(ctx, state, t);
  else if (state.mode === 'over') drawGameOver(ctx, state, t);
  else if (state.mode === 'win') drawWin(ctx, state, t);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing; harmless in normal play.
window.__lanterndeep = { state, newRun, loadDepth };
