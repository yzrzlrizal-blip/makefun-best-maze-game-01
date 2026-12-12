// shots.js — deterministic staged states for the entry screenshots.
// ?shot=play|title|deep|clear deals a fixed maze, walks the map open along
// the true route, poses the bearer and sentinels, and freezes the clock, so
// every screenshot is a real render of the game at a chosen moment.

import { clamp } from './rng.js';
import { VIEW_W, VIEW_H, CELL } from './render.js';

const SHOT_SEED = 48151623;

function exploreAlong(state, cells, radius) {
  for (const cell of cells) {
    const { dist } = state.maze.flood(cell.x, cell.y, true);
    for (const [key, d] of dist) {
      if (d <= radius) state.explored.add(key);
    }
  }
}

function clampCamera(state) {
  const viewX = VIEW_W / CELL / 2;
  const viewY = VIEW_H / CELL / 2;
  state.cam.x = clamp(
    state.player.x,
    Math.min(viewX, state.maze.width / 2),
    Math.max(state.maze.width - viewX, state.maze.width / 2),
  );
  state.cam.y = clamp(
    state.player.y,
    Math.min(viewY, state.maze.height / 2),
    Math.max(state.maze.height - viewY, state.maze.height / 2),
  );
}

function posePlayer(state, cell, faceToward) {
  state.player.x = cell.x + 0.5;
  state.player.y = cell.y + 0.5;
  state.player.cellX = cell.x;
  state.player.cellY = cell.y;
  state.player.invuln = 0;
  state.player.moving = true;
  state.player.stride = 2.2;
  if (faceToward) {
    state.player.face = Math.atan2(faceToward.y - cell.y, faceToward.x - cell.x);
  }
  clampCamera(state);
}

function freeze(state, time) {
  state.frozen = true;
  state.frozenTime = time;
}

// Cover: depth 3, a few steps from the golden portal, map well filled,
// a sentinel drifting in the corridor behind, embers still burning.
function shotPlay(state, api) {
  state.runSeed = 3478439729;
  state.score = 2740;
  state.hearts = 3;
  state.oil = 76;
  api.loadDepth(3);
  state.oil = 76;
  const solution = state.maze.pathTo(state.start.x, state.start.y, state.exit.x, state.exit.y, true);
  const at = solution.length - 5;
  exploreAlong(state, solution.slice(0, at + 1), 3);
  exploreAlong(state, [solution[at]], 5);
  state.explored.add(state.exit.x + ',' + state.exit.y);
  posePlayer(state, solution[at], solution[at + 1]);
  // Gate already opened behind her; key spent.
  for (const gate of state.maze.gates.values()) {
    gate.open = true;
    gate.openAnim = 1;
  }
  for (const key of state.keys) key.taken = true;
  state.keysHeld = 0;
  // Embers: some gathered, two still glowing near the route.
  state.embers.forEach((ember, i) => {
    ember.taken = i < 8;
  });
  state.embersGot = 8;
  const nearA = solution[Math.max(0, at - 3)];
  const nearB = solution[Math.min(solution.length - 1, at + 2)];
  if (state.embers[8]) Object.assign(state.embers[8], { x: nearA.x, y: nearA.y, taken: false });
  if (state.embers[9]) Object.assign(state.embers[9], { x: nearB.x, y: nearB.y, taken: false });
  // The sentinel haunts the corridor she just came down.
  if (state.sentinels[0]) {
    const cell = solution[Math.max(0, at - 6)];
    state.sentinels[0].x = cell.x + 0.5;
    state.sentinels[0].y = cell.y + 0.5;
    state.sentinels[0].chasing = true;
  }
  if (state.sentinels[1]) {
    state.sentinels[1].x = -10;
    state.sentinels[1].y = -10;
  }
  state.levelTime = 104.7;
  state.steps = 79;
  state.mode = 'play';
  freeze(state, 2.31);
}

// Title over a sleeping depth-1 maze, lantern glow mid-drift.
function shotTitle(state, api) {
  state.runSeed = SHOT_SEED;
  state.score = 0;
  state.hearts = 3;
  state.oil = 100;
  api.loadDepth(1);
  state.oil = 100;
  const solution = state.maze.pathTo(state.start.x, state.start.y, state.exit.x, state.exit.y, true);
  exploreAlong(state, solution.slice(0, Math.floor(solution.length * 0.7)), 3);
  const mid = solution[Math.floor(solution.length * 0.45)];
  posePlayer(state, mid, solution[Math.floor(solution.length * 0.45) + 1]);
  state.levelTime = 0;
  state.steps = 0;
  state.mode = 'title';
  freeze(state, 2.31);
}

// Depth 4: a barred brass gate ahead, key in hand, oil low, two sentinels
// closing in — the wrong-turn cost made visible.
function shotDeep(state, api) {
  state.runSeed = SHOT_SEED;
  state.score = 3980;
  state.hearts = 2;
  state.oil = 34;
  api.loadDepth(4);
  state.oil = 34;
  const solution = state.maze.pathTo(state.start.x, state.start.y, state.exit.x, state.exit.y, true);
  const gates = [...state.maze.gates.values()];
  const firstGate = gates[0];
  let gateIndex = Math.floor(solution.length * 0.38);
  if (firstGate) {
    const idx = solution.findIndex((c) => c.x === firstGate.x && c.y === firstGate.y);
    if (idx > 2) gateIndex = idx;
  }
  const at = Math.max(2, gateIndex - 2);
  exploreAlong(state, solution.slice(0, at + 1), 3);
  exploreAlong(state, [solution[at]], 5);
  posePlayer(state, solution[at], solution[at + 1]);
  for (const key of state.keys) key.taken = true;
  state.keysHeld = 1;
  state.embers.forEach((ember, i) => {
    ember.taken = i < 9;
  });
  state.embersGot = 9;
  const nearEmber = solution[Math.max(0, at - 2)];
  if (state.embers[9]) Object.assign(state.embers[9], { x: nearEmber.x, y: nearEmber.y, taken: false });
  if (state.sentinels[0]) {
    const cell = solution[Math.max(0, at - 4)];
    state.sentinels[0].x = cell.x + 0.5;
    state.sentinels[0].y = cell.y + 0.5;
    state.sentinels[0].chasing = true;
  }
  if (state.sentinels[1]) {
    const cell = solution[Math.min(solution.length - 1, gateIndex + 5)];
    state.sentinels[1].x = cell.x + 0.5;
    state.sentinels[1].y = cell.y + 0.5;
    state.sentinels[1].chasing = false;
  }
  for (let i = 2; i < state.sentinels.length; i++) {
    state.sentinels[i].x = -10;
    state.sentinels[i].y = -10;
  }
  state.levelTime = 167.8;
  state.steps = 118;
  state.mode = 'play';
  freeze(state, 4.16);
}

// The depth-cleared ledger over a mostly-mapped maze.
function shotClear(state, api) {
  state.runSeed = SHOT_SEED;
  state.score = 3260;
  state.hearts = 3;
  state.oil = 58;
  api.loadDepth(3);
  state.oil = 58;
  const solution = state.maze.pathTo(state.start.x, state.start.y, state.exit.x, state.exit.y, true);
  exploreAlong(state, solution, 3);
  posePlayer(state, state.exit, solution[solution.length - 2]);
  for (const gate of state.maze.gates.values()) {
    gate.open = true;
    gate.openAnim = 1;
  }
  for (const key of state.keys) key.taken = true;
  state.embers.forEach((ember, i) => {
    ember.taken = i < 11;
  });
  state.embersGot = 11;
  for (const s of state.sentinels) {
    s.x = -10;
    s.y = -10;
  }
  state.levelTime = 121.6;
  state.steps = 94;
  state.lastClear = {
    depth: 3,
    time: 121.6,
    par: state.spec.parSeconds,
    steps: 94,
    embers: 11,
    embersTotal: state.embers.length,
    exploredPct: Math.round((state.explored.size / (state.maze.width * state.maze.height)) * 100),
    timeBonus: Math.max(0, Math.round((state.spec.parSeconds - 121.6) * 10)),
  };
  state.mode = 'clear';
  freeze(state, 2.31);
}

export function stageShot(state, name, api) {
  if (name === 'play') shotPlay(state, api);
  else if (name === 'title') shotTitle(state, api);
  else if (name === 'deep') shotDeep(state, api);
  else if (name === 'clear') shotClear(state, api);
}
