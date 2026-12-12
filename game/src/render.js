// render.js — drawing LANTERNDEEP: wet stone, lantern light against the
// dark, the map that fills in as you walk, and every screen around the run.
// All art is canvas code; there are no image files.

import { cellHash, clamp, lerp } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const CELL = 72;
const CENTER_X = VIEW_W / 2;
const CENTER_Y = VIEW_H / 2 + 26;

const INK = '#e8f4f2';
const DIM = '#9fc4c9';
const GOLD = '#ffd76a';
const EMBER = '#ffb347';

export function worldToScreen(state, wx, wy) {
  return {
    x: (wx - state.cam.x) * CELL + CENTER_X,
    y: (wy - state.cam.y) * CELL + CENTER_Y,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600', font = 'Georgia, serif') {
  ctx.font = weight + ' ' + size + 'px ' + font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

// ---------------------------------------------------------------- floors

function drawFloorCell(ctx, state, cx, cy) {
  const p = worldToScreen(state, cx, cy);
  const even = (cx + cy) % 2 === 0;
  ctx.fillStyle = even ? '#1b4656' : '#173d4c';
  ctx.fillRect(p.x, p.y, CELL, CELL);
  // Worn stone inset.
  ctx.strokeStyle = 'rgba(140, 210, 205, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(p.x + 5, p.y + 5, CELL - 10, CELL - 10);
  // Speckles and the odd puddle, fixed per cell.
  for (let i = 0; i < 5; i++) {
    const hx = cellHash(cx, cy, i * 3 + 1);
    const hy = cellHash(cx, cy, i * 3 + 2);
    ctx.fillStyle = i % 2 ? 'rgba(190, 235, 225, 0.07)' : 'rgba(0, 0, 0, 0.16)';
    ctx.beginPath();
    ctx.arc(p.x + 8 + hx * (CELL - 16), p.y + 8 + hy * (CELL - 16), 1.6 + hx * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (cellHash(cx, cy, 41) > 0.72) {
    const px = p.x + CELL * (0.3 + cellHash(cx, cy, 42) * 0.4);
    const py = p.y + CELL * (0.35 + cellHash(cx, cy, 43) * 0.3);
    const grad = ctx.createRadialGradient(px, py, 2, px, py, 26);
    grad.addColorStop(0, 'rgba(150, 225, 235, 0.13)');
    grad.addColorStop(1, 'rgba(150, 225, 235, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, 27, 13, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStartRune(ctx, state, t) {
  const p = worldToScreen(state, state.start.x + 0.5, state.start.y + 0.5);
  ctx.strokeStyle = 'rgba(127, 212, 201, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, 17, t * 0.4, t * 0.4 + Math.PI * 1.5);
  ctx.stroke();
}

// ----------------------------------------------------------------- walls

function drawWallSegment(ctx, state, x1, y1, x2, y2, salt) {
  const a = worldToScreen(state, x1, y1);
  const b = worldToScreen(state, x2, y2);
  const thick = CELL * 0.21;
  ctx.lineCap = 'round';
  // Drop shadow into the corridor.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = thick + 5;
  ctx.beginPath();
  ctx.moveTo(a.x + 3, a.y + 6);
  ctx.lineTo(b.x + 3, b.y + 6);
  ctx.stroke();
  // Stone body.
  const grad = ctx.createLinearGradient(a.x, a.y - thick, a.x, a.y + thick);
  grad.addColorStop(0, '#47889a');
  grad.addColorStop(0.45, '#2f6373');
  grad.addColorStop(1, '#1d4756');
  ctx.strokeStyle = grad;
  ctx.lineWidth = thick;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Lit top edge.
  ctx.strokeStyle = 'rgba(168, 232, 222, 0.5)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - thick * 0.32);
  ctx.lineTo(b.x, b.y - thick * 0.32);
  ctx.stroke();
  // Moss creeping along the stone.
  for (let i = 0; i < 4; i++) {
    const f = cellHash(Math.round(x1 * 2) + salt, Math.round(y1 * 2), i * 7 + salt);
    if (f < 0.35) continue;
    const mx = lerp(a.x, b.x, 0.12 + f * 0.76);
    const my = lerp(a.y, b.y, 0.12 + f * 0.76) + (cellHash(salt, i, 9) - 0.5) * thick * 0.7;
    ctx.fillStyle = 'rgba(94, 190, 130, ' + (0.25 + f * 0.3) + ')';
    ctx.beginPath();
    ctx.arc(mx, my, 2 + f * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWalls(ctx, state) {
  const { maze } = state;
  const minCx = Math.max(0, Math.floor(state.cam.x - VIEW_W / CELL / 2) - 1);
  const maxCx = Math.min(maze.width - 1, Math.ceil(state.cam.x + VIEW_W / CELL / 2) + 1);
  const minCy = Math.max(0, Math.floor(state.cam.y - VIEW_H / CELL / 2) - 1);
  const maxCy = Math.min(maze.height - 1, Math.ceil(state.cam.y + VIEW_H / CELL / 2) + 1);
  for (let x = minCx; x <= maxCx + 1; x++) {
    for (let y = minCy; y <= maxCy; y++) {
      if (x <= maze.width && maze.vWall[x][y]) drawWallSegment(ctx, state, x, y, x, y + 1, x * 31 + y);
    }
  }
  for (let x = minCx; x <= maxCx; x++) {
    for (let y = minCy; y <= maxCy + 1; y++) {
      if (y <= maze.height && maze.hWall[x][y]) drawWallSegment(ctx, state, x, y, x + 1, y, x + y * 37);
    }
  }
  // Corner posts where walls meet.
  ctx.fillStyle = '#2c5a68';
  for (let x = minCx; x <= maxCx + 1; x++) {
    for (let y = minCy; y <= maxCy + 1; y++) {
      const touches =
        (x <= maze.width && y < maze.height && maze.vWall[x][y]) ||
        (x <= maze.width && y > 0 && maze.vWall[x][y - 1]) ||
        (y <= maze.height && x < maze.width && maze.hWall[x][y]) ||
        (y <= maze.height && x > 0 && maze.hWall[x - 1][y]);
      if (!touches) continue;
      const p = worldToScreen(state, x, y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, CELL * 0.105, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(168, 232, 222, 0.35)';
      ctx.beginPath();
      ctx.arc(p.x - 2, p.y - 3, CELL * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c5a68';
    }
  }
}

// -------------------------------------------------------------- fixtures

function drawPortal(ctx, state, t) {
  const p = worldToScreen(state, state.exit.x + 0.5, state.exit.y + 0.5);
  const pulse = 1 + Math.sin(t * 2.6) * 0.06;
  const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 58 * pulse);
  glow.addColorStop(0, 'rgba(255, 215, 106, 0.55)');
  glow.addColorStop(0.55, 'rgba(255, 170, 60, 0.18)');
  glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 58 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Stone arch with a swirling doorway of light.
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 6, 25 * pulse, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#8a6a3b';
  ctx.fillRect(p.x - 28 * pulse, p.y + 4, 6, 24);
  ctx.fillRect(p.x + 22 * pulse, p.y + 4, 6, 24);
  const door = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 24);
  door.addColorStop(0, '#fff6d8');
  door.addColorStop(0.6, '#ffd76a');
  door.addColorStop(1, 'rgba(255, 150, 40, 0.25)');
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, 19 * pulse, 25 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 246, 216, 0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a0 = t * (1.4 + i * 0.35) + i * 2.1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 4, (8 + i * 5) * pulse, (12 + i * 6) * pulse, 0, a0, a0 + 2.2);
    ctx.stroke();
  }
  text(ctx, 'THE WAY DOWN', p.x, p.y - 44, 13, GOLD, 'center', '700');
}

function drawGate(ctx, state, gate, t) {
  // Gate sits on the edge leaving (gate.x, gate.y) toward (gate.dx, gate.dy).
  const cx = gate.x + 0.5 + gate.dx * 0.5;
  const cy = gate.y + 0.5 + gate.dy * 0.5;
  const p = worldToScreen(state, cx, cy);
  const vertical = gate.dx !== 0;
  const openFrac = gate.open ? clamp(gate.openAnim, 0, 1) : 0;
  const span = CELL * 0.92;
  const lift = openFrac * span * 0.82;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (!vertical) ctx.rotate(Math.PI / 2);
  // Frame posts and a dark backing so the barred way reads in dim light.
  ctx.fillStyle = 'rgba(46, 32, 14, 0.55)';
  ctx.fillRect(-9, -span / 2, 18, span);
  ctx.fillStyle = '#5d4a2f';
  ctx.fillRect(-8, -span / 2 - 4, 16, 11);
  ctx.fillRect(-8, span / 2 - 7, 16, 11);
  // Brass bars, sliding up into the stone as the gate opens.
  const bars = 5;
  for (let i = 0; i < bars; i++) {
    const by = -span / 2 + (i + 0.5) * (span / bars);
    const grad = ctx.createLinearGradient(-6, 0, 6, 0);
    grad.addColorStop(0, '#8a6a3b');
    grad.addColorStop(0.5, '#e8c476');
    grad.addColorStop(1, '#7a5c30');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 1 - openFrac * 0.85;
    ctx.fillRect(-5, by - 3 - lift, 10, 6);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(60, 44, 22, 0.9)';
  ctx.fillRect(-8, -span / 2 - lift, 4, span);
  ctx.fillRect(4, -span / 2 - lift, 4, span);
  if (!gate.open) {
    // The lock: a brass disc that glints, so a locked way reads at a glance.
    const glint = 0.6 + Math.sin(t * 3.2) * 0.4;
    ctx.fillStyle = '#c9973f';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 200,' + glint + ')';
    ctx.beginPath();
    ctx.arc(-3, -3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a12';
    ctx.beginPath();
    ctx.arc(0, -1, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-1.6, 0, 3.2, 6);
  }
  ctx.restore();
}

function drawKey(ctx, state, key, t) {
  const p = worldToScreen(state, key.x + 0.5, key.y + 0.5);
  const bob = Math.sin(t * 2.4 + key.x) * 3;
  const glow = ctx.createRadialGradient(p.x, p.y + bob, 1, p.x, p.y + bob, 30);
  glow.addColorStop(0, 'rgba(255, 215, 106, 0.5)');
  glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(-0.6 + Math.sin(t * 1.8) * 0.12);
  ctx.strokeStyle = '#e8c476';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(-9, 0, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(16, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(11, 7);
  ctx.moveTo(16, 0);
  ctx.lineTo(16, 9);
  ctx.stroke();
  ctx.restore();
}

function drawEmber(ctx, state, ember, t) {
  const p = worldToScreen(state, ember.x + 0.5, ember.y + 0.5);
  const flick = 0.82 + Math.sin(t * 5 + ember.phase) * 0.18;
  const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 26 * flick);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.65)');
  glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 26 * flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 4.6 * flick, 7 * flick, Math.sin(t * 3 + ember.phase) * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, 2.6, 4.2 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
}

// --------------------------------------------------------------- figures

function drawBearer(ctx, state, t) {
  const pl = state.player;
  if (pl.invuln > 0 && Math.floor(t * 14) % 2 === 0 && state.mode === 'play') return;
  const p = worldToScreen(state, pl.x, pl.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.24, 1.24);
  ctx.translate(-p.x, -p.y);
  const bob = pl.moving ? Math.abs(Math.sin(pl.stride)) * 3.2 : Math.sin(t * 2) * 0.8;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 17, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  const sway = pl.moving ? Math.sin(pl.stride) * 2.4 : 0;
  const cloak = ctx.createLinearGradient(p.x, p.y - 24, p.x, p.y + 20);
  cloak.addColorStop(0, '#2e7d8c');
  cloak.addColorStop(1, '#14424f');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 25 - bob);
  ctx.quadraticCurveTo(p.x + 15, p.y - 12 - bob, p.x + 13 + sway, p.y + 18);
  ctx.quadraticCurveTo(p.x, p.y + 23, p.x - 13 + sway, p.y + 18);
  ctx.quadraticCurveTo(p.x - 15, p.y - 12 - bob, p.x, p.y - 25 - bob);
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 232, 222, 0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hood and face in shadow.
  ctx.fillStyle = '#1b5566';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 17 - bob, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a222c';
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(pl.face) * 2.5, p.y - 16 - bob, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(pl.face) * 4.5 - 2.6, p.y - 16.5 - bob, 1.5, 0, Math.PI * 2);
  ctx.arc(p.x + Math.cos(pl.face) * 4.5 + 2.6, p.y - 16.5 - bob, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward the facing, swinging as she walks.
  const swing = pl.moving ? Math.sin(pl.stride) * 0.35 : Math.sin(t * 1.7) * 0.08;
  const lx = p.x + Math.cos(pl.face) * 17 + Math.cos(pl.face + Math.PI / 2) * swing * 9;
  const ly = p.y - 4 - bob + Math.sin(pl.face) * 10;
  ctx.strokeStyle = '#0e2f3a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(pl.face) * 7, p.y - 8 - bob);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  const flame = 0.85 + Math.sin(t * 9) * 0.15;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 34 * flame);
  glow.addColorStop(0, 'rgba(255, 205, 110, 0.85)');
  glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly, 34 * flame, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a12';
  ctx.fillRect(lx - 7, ly - 10, 14, 3.5);
  ctx.fillRect(lx - 7, ly + 7, 14, 3.5);
  ctx.fillRect(lx - 7, ly - 10, 2.5, 20);
  ctx.fillRect(lx + 4.5, ly - 10, 2.5, 20);
  ctx.fillStyle = '#ffdf9e';
  ctx.beginPath();
  ctx.ellipse(lx, ly, 5.2 * flame, 7.6 * flame, swing * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.ellipse(lx, ly + 2, 2.8, 4.4 * flame, swing * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSentinel(ctx, state, s, t) {
  const p = worldToScreen(state, s.x, s.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.18, 1.18);
  ctx.translate(-p.x, -p.y);
  const drift = Math.sin(t * 2.2 + s.phase) * 3;
  const aura = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 44);
  aura.addColorStop(0, s.chasing ? 'rgba(150, 60, 200, 0.34)' : 'rgba(90, 60, 160, 0.22)');
  aura.addColorStop(1, 'rgba(90, 60, 160, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 20, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tattered shroud.
  const shroud = ctx.createLinearGradient(p.x, p.y - 30, p.x, p.y + 22);
  shroud.addColorStop(0, '#3d2a5e');
  shroud.addColorStop(1, 'rgba(24, 14, 44, 0.92)');
  ctx.fillStyle = shroud;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 31 + drift);
  ctx.quadraticCurveTo(p.x + 16, p.y - 18 + drift, p.x + 14, p.y + 12 + drift);
  for (let i = 0; i < 5; i++) {
    const fx = p.x + 14 - i * 7;
    ctx.lineTo(fx - 3.5, p.y + 21 + drift + Math.sin(t * 4 + s.phase + i * 1.7) * 3);
    ctx.lineTo(fx - 7, p.y + 12 + drift);
  }
  ctx.quadraticCurveTo(p.x - 16, p.y - 18 + drift, p.x, p.y - 31 + drift);
  ctx.fill();
  ctx.strokeStyle = 'rgba(178, 140, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pale mask, burning eyes.
  ctx.fillStyle = '#e6ddf2';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 19 + drift, 8, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const eyeGlow = s.chasing ? 1 : 0.65 + Math.sin(t * 3 + s.phase) * 0.2;
  ctx.fillStyle = 'rgba(255, 70, 70,' + eyeGlow + ')';
  ctx.beginPath();
  ctx.arc(p.x - 3.2, p.y - 20 + drift, 2.1, 0, Math.PI * 2);
  ctx.arc(p.x + 3.2, p.y - 20 + drift, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 24, 70, 0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(p.x - 3, p.y - 11 + drift);
  ctx.quadraticCurveTo(p.x, p.y - 14 + drift, p.x + 3, p.y - 11 + drift);
  ctx.stroke();
  if (s.chasing) text(ctx, '!', p.x, p.y - 46 + drift, 24, '#ff6b6b', 'center', '700');
  ctx.restore();
}

// ------------------------------------------------------------------ dark

let darkCanvas = null;
function drawDarkness(ctx, state, t) {
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW_W;
    darkCanvas.height = VIEW_H;
  }
  const d = darkCanvas.getContext('2d');
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, VIEW_W, VIEW_H);
  d.fillStyle = 'rgba(2, 9, 15, 0.94)';
  d.fillRect(0, 0, VIEW_W, VIEW_H);
  d.globalCompositeOperation = 'destination-out';
  // Remembered corridors stay dimly visible: the map in her head.
  d.fillStyle = 'rgba(0, 0, 0, 0.68)';
  for (const key of state.explored) {
    const [cx, cy] = key.split(',').map(Number);
    const p = worldToScreen(state, cx, cy);
    if (p.x < -CELL || p.y < -CELL || p.x > VIEW_W || p.y > VIEW_H) continue;
    d.fillRect(p.x - 2, p.y - 2, CELL + 4, CELL + 4);
  }
  // Lantern light, breathing with the flame.
  const pl = state.player;
  const p = worldToScreen(state, pl.x, pl.y);
  const flicker = 1 + Math.sin(t * 7.3) * 0.018 + Math.sin(t * 13.7) * 0.012;
  const radius = state.lanternRadius * CELL * flicker;
  const grad = d.createRadialGradient(p.x, p.y, radius * 0.12, p.x, p.y, radius);
  grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.92)');
  grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  d.fillStyle = grad;
  d.beginPath();
  d.arc(p.x, p.y, radius, 0, Math.PI * 2);
  d.fill();
  ctx.drawImage(darkCanvas, 0, 0);
  // Warm cast inside the light.
  const warm = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, radius);
  warm.addColorStop(0, 'rgba(255, 180, 90, 0.22)');
  warm.addColorStop(0.7, 'rgba(255, 160, 70, 0.05)');
  warm.addColorStop(1, 'rgba(255, 160, 70, 0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

// ------------------------------------------------------------------- HUD

function drawHeart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#ff7a7a' : 'rgba(160, 190, 200, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -3, -7, -11, 0, -5);
  ctx.bezierCurveTo(7, -11, 11, -3, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(3, 18, 26, 0.88)';
  ctx.fillRect(0, 0, VIEW_W, 58);
  ctx.fillStyle = 'rgba(127, 212, 201, 0.35)';
  ctx.fillRect(0, 58, VIEW_W, 1.5);
  const sans = 'system-ui, sans-serif';
  text(ctx, 'LANTERNDEEP', 22, 30, 21, INK, 'left', '700');
  text(ctx, 'DEPTH ' + state.depth, 196, 30, 16, GOLD, 'left', '700', sans);
  text(ctx, 'TIME ' + formatTime(state.levelTime), 300, 30, 16, INK, 'left', '600', sans);
  text(ctx, 'STEPS ' + state.steps, 452, 30, 16, INK, 'left', '600', sans);
  text(ctx, 'SCORE ' + state.score, 572, 30, 16, INK, 'left', '600', sans);
  // Embers.
  ctx.fillStyle = EMBER;
  ctx.beginPath();
  ctx.ellipse(716, 30, 5, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, state.embersGot + ' / ' + state.embers.length, 730, 30, 16, INK, 'left', '600', sans);
  // Keys in hand.
  for (let i = 0; i < Math.max(1, state.keys.length); i++) {
    const kx = 806 + i * 26;
    ctx.strokeStyle = i < state.keysHeld ? '#e8c476' : 'rgba(160, 190, 200, 0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(kx, 30, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(kx + 5, 30);
    ctx.lineTo(kx + 15, 30);
    ctx.moveTo(kx + 12, 30);
    ctx.lineTo(kx + 12, 36);
    ctx.stroke();
  }
  // Hearts.
  for (let i = 0; i < 3; i++) drawHeart(ctx, 896 + i * 30, 30, i < state.hearts);
  // Lantern oil.
  text(ctx, 'OIL', 992, 30, 13, DIM, 'left', '700', sans);
  roundRect(ctx, 1026, 22, 150, 14, 7);
  ctx.fillStyle = 'rgba(160, 190, 200, 0.22)';
  ctx.fill();
  const oilFrac = clamp(state.oil / 100, 0, 1);
  if (oilFrac > 0) {
    roundRect(ctx, 1028, 24, 146 * oilFrac, 10, 5);
    ctx.fillStyle = oilFrac < 0.22 ? '#ff7a5c' : EMBER;
    ctx.fill();
  }
  if (state.muted) text(ctx, 'MUTED', 1206, 30, 12, DIM, 'left', '700', sans);
  // Objective line under the bar.
  const goal = state.objectiveText();
  ctx.fillStyle = 'rgba(3, 18, 26, 0.55)';
  const w = ctx.measureText(goal).width;
  roundRect(ctx, 16, 68, Math.max(240, w + 130), 30, 8);
  ctx.fill();
  text(ctx, goal, 30, 84, 15, '#cfe8e2', 'left', '600', sans);
}

function drawMinimap(ctx, state, t) {
  const { maze } = state;
  const panelW = 272;
  const panelH = 196;
  const px = VIEW_W - panelW - 16;
  const py = 68;
  ctx.fillStyle = 'rgba(3, 18, 26, 0.82)';
  roundRect(ctx, px, py, panelW, panelH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 212, 201, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'THE MAP SO FAR', px + 14, py + 18, 12, DIM, 'left', '700', 'system-ui, sans-serif');
  const exploredPct = Math.round((state.explored.size / (maze.width * maze.height)) * 100);
  text(ctx, exploredPct + '%', px + panelW - 14, py + 18, 12, GOLD, 'right', '700', 'system-ui, sans-serif');
  const mapX = px + 12;
  const mapY = py + 32;
  const mapW = panelW - 24;
  const mapH = panelH - 44;
  const cs = Math.min(mapW / maze.width, mapH / maze.height);
  const ox = mapX + (mapW - cs * maze.width) / 2;
  const oy = mapY + (mapH - cs * maze.height) / 2;
  // Explored floor.
  ctx.fillStyle = 'rgba(46, 110, 125, 0.85)';
  for (const key of state.explored) {
    const [cx, cy] = key.split(',').map(Number);
    ctx.fillRect(ox + cx * cs, oy + cy * cs, cs, cs);
  }
  // Explored walls.
  ctx.strokeStyle = 'rgba(190, 235, 228, 0.85)';
  ctx.lineWidth = Math.max(1.4, cs * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const key of state.explored) {
    const [cx, cy] = key.split(',').map(Number);
    if (maze.vWall[cx][cy]) {
      ctx.moveTo(ox + cx * cs, oy + cy * cs);
      ctx.lineTo(ox + cx * cs, oy + (cy + 1) * cs);
    }
    if (maze.vWall[cx + 1][cy]) {
      ctx.moveTo(ox + (cx + 1) * cs, oy + cy * cs);
      ctx.lineTo(ox + (cx + 1) * cs, oy + (cy + 1) * cs);
    }
    if (maze.hWall[cx][cy]) {
      ctx.moveTo(ox + cx * cs, oy + cy * cs);
      ctx.lineTo(ox + (cx + 1) * cs, oy + cy * cs);
    }
    if (maze.hWall[cx][cy + 1]) {
      ctx.moveTo(ox + cx * cs, oy + (cy + 1) * cs);
      ctx.lineTo(ox + (cx + 1) * cs, oy + (cy + 1) * cs);
    }
  }
  ctx.stroke();
  // Gates, keys, embers once seen.
  for (const gate of maze.gates.values()) {
    if (gate.open) continue;
    if (!state.explored.has(gate.x + ',' + gate.y)) continue;
    const gx = ox + (gate.x + 0.5 + gate.dx * 0.5) * cs;
    const gy = oy + (gate.y + 0.5 + gate.dy * 0.5) * cs;
    ctx.fillStyle = '#e8c476';
    ctx.fillRect(gx - cs * 0.32, gy - 2, cs * 0.64, 4);
  }
  for (const key of state.keys) {
    if (key.taken || !state.explored.has(key.x + ',' + key.y)) continue;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cs, oy + (key.y + 0.5) * cs, Math.max(3, cs * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.explored.has(state.exit.x + ',' + state.exit.y)) {
    const ex = ox + (state.exit.x + 0.5) * cs;
    const ey = oy + (state.exit.y + 0.5) * cs;
    const pulse = 1 + Math.sin(t * 3.4) * 0.25;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(4.5, cs * 0.42) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The bearer.
  const pl = state.player;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + pl.x * cs, oy + pl.y * cs, Math.max(3.2, cs * 0.32), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = EMBER;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ---------------------------------------------------------------- screens

function dimOverlay(ctx, alpha = 0.62) {
  ctx.fillStyle = 'rgba(2, 10, 16,' + alpha + ')';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(4, 24, 34, 0.94)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  return { x, y };
}

function blink(t) {
  return 0.55 + Math.sin(t * 3.4) * 0.45;
}

export function drawTitle(ctx, state, t) {
  dimOverlay(ctx, 0.45);
  const cx = VIEW_W / 2;
  text(ctx, 'L A N T E R N D E E P', cx, 168, 72, INK, 'center', '700');
  text(ctx, 'a sunken maze, one lantern, and the way down', cx, 224, 24, GOLD, 'center', '400');
  const lines = [
    'Walk the flooded labyrinth by lantern light. The map fills in as you go;',
    'brass keys open barred gates, embers keep your oil burning, and the',
    'sentinels in the dark do not forgive a wrong turn. Reach the golden',
    'portal to descend — five depths down lies the Heart of the Deep.',
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 292 + i * 30, 19, '#cfe8e2', 'center', '400'));
  const controls = [
    ['ARROWS / WASD', 'walk'],
    ['SHIFT', 'sprint (burns oil)'],
    ['MOUSE / TOUCH', 'hold to steer'],
    ['P · M · R', 'pause · mute · restart'],
  ];
  controls.forEach(([key, what], i) => {
    const x = cx - 330 + i * 220;
    text(ctx, key, x, 470, 16, GOLD, 'center', '700', 'system-ui, sans-serif');
    text(ctx, what, x, 496, 15, DIM, 'center', '400', 'system-ui, sans-serif');
  });
  ctx.globalAlpha = blink(t);
  text(ctx, 'PRESS ENTER OR CLICK TO DESCEND', cx, 578, 26, EMBER, 'center', '700');
  ctx.globalAlpha = 1;
  if (state.bestScore > 0) {
    text(ctx, 'best score ' + state.bestScore + ' · deepest descent ' + state.bestDepth, cx, 632, 16, DIM, 'center', '400');
  }
}

export function drawPause(ctx, state) {
  dimOverlay(ctx, 0.66);
  const { y } = panel(ctx, 520, 300);
  const cx = VIEW_W / 2;
  text(ctx, 'HELD BREATH', cx, y + 62, 40, INK, 'center', '700');
  text(ctx, 'Depth ' + state.depth + ' · ' + formatTime(state.levelTime) + ' · ' + state.steps + ' steps', cx, y + 118, 19, DIM, 'center', '400');
  text(ctx, 'P or ESC — keep walking', cx, y + 172, 18, '#cfe8e2', 'center', '400');
  text(ctx, 'R — restart the descent      M — ' + (state.muted ? 'unmute' : 'mute'), cx, y + 208, 18, '#cfe8e2', 'center', '400');
  text(ctx, 'Embers refill your oil. A sentinel costs a heart and 10 seconds.', cx, y + 252, 15, DIM, 'center', '400');
}

export function drawLevelClear(ctx, state, t) {
  dimOverlay(ctx, 0.5);
  const { y } = panel(ctx, 600, 380);
  const cx = VIEW_W / 2;
  const r = state.lastClear;
  text(ctx, 'DEPTH ' + r.depth + ' CLEARED', cx, y + 58, 42, GOLD, 'center', '700');
  const rows = [
    ['Time', formatTime(r.time) + '   (par ' + formatTime(r.par) + ')'],
    ['Steps', String(r.steps)],
    ['Embers', r.embers + ' / ' + r.embersTotal],
    ['Map explored', r.exploredPct + '%'],
    ['Time bonus', '+' + r.timeBonus],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 190, y + 122 + i * 34, 19, DIM, 'left', '400');
    text(ctx, value, cx + 190, y + 122 + i * 34, 19, INK, 'right', '700', 'system-ui, sans-serif');
  });
  ctx.globalAlpha = blink(t);
  text(ctx, 'ENTER — DESCEND TO DEPTH ' + (state.depth + 1), cx, y + 338, 22, EMBER, 'center', '700');
  ctx.globalAlpha = 1;
}

export function drawGameOver(ctx, state, t) {
  dimOverlay(ctx, 0.72);
  const { y } = panel(ctx, 620, 380);
  const cx = VIEW_W / 2;
  text(ctx, 'THE LANTERN GOES OUT', cx, y + 64, 42, '#ff8a7a', 'center', '700');
  text(ctx, 'The sentinels keep depth ' + state.depth + '. The water keeps the rest.', cx, y + 116, 18, DIM, 'center', '400');
  const rows = [
    ['Final score', String(state.score)],
    ['Deepest descent', String(state.depth)],
    ['Embers gathered', String(state.totalEmbers)],
    ['Total time', formatTime(state.totalTime)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 190, y + 168 + i * 34, 19, DIM, 'left', '400');
    text(ctx, value, cx + 190, y + 168 + i * 34, 19, INK, 'right', '700', 'system-ui, sans-serif');
  });
  ctx.globalAlpha = blink(t);
  text(ctx, 'ENTER — LIGHT THE LANTERN AGAIN', cx, y + 336, 22, EMBER, 'center', '700');
  ctx.globalAlpha = 1;
}

export function drawWin(ctx, state, t) {
  dimOverlay(ctx, 0.55);
  const { y } = panel(ctx, 660, 420);
  const cx = VIEW_W / 2;
  text(ctx, 'THE HEART OF THE DEEP', cx, y + 62, 44, GOLD, 'center', '700');
  text(ctx, 'Five depths down, the lantern finds what the water was hiding:', cx, y + 114, 18, '#cfe8e2', 'center', '400');
  text(ctx, 'a heart of ember-light, still beating. You carry it up.', cx, y + 142, 18, '#cfe8e2', 'center', '400');
  const rows = [
    ['Score', String(state.score)],
    ['Total time', formatTime(state.totalTime)],
    ['Embers gathered', String(state.totalEmbers)],
    ['Hearts to spare', String(state.hearts)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 190, y + 196 + i * 34, 19, DIM, 'left', '400');
    text(ctx, value, cx + 190, y + 196 + i * 34, 19, INK, 'right', '700', 'system-ui, sans-serif');
  });
  ctx.globalAlpha = blink(t);
  text(ctx, 'ENTER — KEEP DESCENDING (ENDLESS)    R — NEW RUN', cx, y + 372, 20, EMBER, 'center', '700');
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ frame

export function drawWorld(ctx, state, t) {
  ctx.fillStyle = '#04141c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const { maze } = state;
  const minCx = Math.max(0, Math.floor(state.cam.x - VIEW_W / CELL / 2) - 1);
  const maxCx = Math.min(maze.width - 1, Math.ceil(state.cam.x + VIEW_W / CELL / 2) + 1);
  const minCy = Math.max(0, Math.floor(state.cam.y - VIEW_H / CELL / 2) - 1);
  const maxCy = Math.min(maze.height - 1, Math.ceil(state.cam.y + VIEW_H / CELL / 2) + 1);
  for (let x = minCx; x <= maxCx; x++)
    for (let y = minCy; y <= maxCy; y++) drawFloorCell(ctx, state, x, y);
  drawStartRune(ctx, state, t);
  drawPortal(ctx, state, t);
  for (const ember of state.embers) if (!ember.taken) drawEmber(ctx, state, ember, t);
  for (const key of state.keys) if (!key.taken) drawKey(ctx, state, key, t);
  drawWalls(ctx, state);
  for (const gate of maze.gates.values()) drawGate(ctx, state, gate, t);
  for (const s of state.sentinels) drawSentinel(ctx, state, s, t);
  drawBearer(ctx, state, t);
  // Particles (ember sparks, gate dust, portal motes).
  for (const pt of state.particles) {
    const p = worldToScreen(state, pt.x, pt.y);
    ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawDarkness(ctx, state, t);
  // Things that shine through the dark once you have seen them.
  if (state.explored.has(state.exit.x + ',' + state.exit.y)) drawPortal(ctx, state, t);
  for (const ember of state.embers) {
    if (!ember.taken && state.explored.has(ember.x + ',' + ember.y)) drawEmber(ctx, state, ember, t);
  }
  for (const key of state.keys) {
    if (!key.taken && state.explored.has(key.x + ',' + key.y)) drawKey(ctx, state, key, t);
  }
  drawBearer(ctx, state, t);
  // Floating score text.
  for (const f of state.floaters) {
    const p = worldToScreen(state, f.x, f.y);
    ctx.globalAlpha = clamp(f.life, 0, 1);
    text(ctx, f.text, p.x, p.y, 17, f.color, 'center', '700', 'system-ui, sans-serif');
  }
  ctx.globalAlpha = 1;
  if (state.flash > 0) {
    ctx.fillStyle = 'rgba(255, 60, 50,' + (state.flash * 0.32) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (state.oil < 22 && state.mode === 'play') {
    const pulse = 0.1 + Math.sin(t * 4) * 0.06;
    const edge = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.78);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(20, 4, 2,' + pulse + ')');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (state.mode !== 'title') {
    drawHud(ctx, state);
    drawMinimap(ctx, state, t);
  }
  // Touch joystick.
  if (state.input && state.input.stick) {
    const st = state.input.stick;
    ctx.strokeStyle = 'rgba(232, 244, 242, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(st.ox, st.oy, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 179, 71, 0.8)';
    ctx.beginPath();
    ctx.arc(st.ox + clamp(st.x - st.ox, -52, 52), st.oy + clamp(st.y - st.oy, -52, 52), 20, 0, Math.PI * 2);
    ctx.fill();
  }
}
