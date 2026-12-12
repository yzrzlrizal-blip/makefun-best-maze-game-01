// input.js — keyboard, mouse and touch for LANTERNDEEP.
// Arrows / WASD walk, Shift sprints (and burns oil faster), holding the
// mouse steers toward the pointer, and a dragged thumb is a joystick.

export class Input {
  constructor(canvas, onAction) {
    this.canvas = canvas;
    this.onAction = onAction;
    this.keys = new Set();
    this.pointer = null; // { x, y } in canvas pixels while held
    this.stick = null; // { id, ox, oy, x, y } touch joystick
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.onAction(code);
      this.keys.add(code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointer = null;
      this.stick = null;
    });

    const toCanvas = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * this.canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * this.canvas.height,
      };
    };

    this.canvas.addEventListener('mousedown', (e) => {
      this.pointer = toCanvas(e);
      this.onAction('MouseDown');
    });
    window.addEventListener('mousemove', (e) => {
      if (this.pointer) this.pointer = toCanvas(e);
    });
    window.addEventListener('mouseup', () => {
      this.pointer = null;
    });

    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      const p = toCanvas(t);
      this.stick = { id: t.identifier, ox: p.x, oy: p.y, x: p.x, y: p.y };
      this.onAction('TouchDown');
    }, { passive: false });
    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!this.stick) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.stick.id) continue;
        const p = toCanvas(t);
        this.stick.x = p.x;
        this.stick.y = p.y;
      }
    }, { passive: false });
    const endTouch = (e) => {
      if (!this.stick) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) this.stick = null;
      }
    };
    this.canvas.addEventListener('touchend', endTouch);
    this.canvas.addEventListener('touchcancel', endTouch);
  }

  get sprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  // Desired walk direction as a unit-ish vector, or null when idle.
  // `playerScreen` is where the bearer stands on the canvas, for mouse steer.
  direction(playerScreen) {
    let dx = 0;
    let dy = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) dy -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      return { dx: dx / len, dy: dy / len };
    }
    if (this.stick) {
      const vx = this.stick.x - this.stick.ox;
      const vy = this.stick.y - this.stick.oy;
      const len = Math.hypot(vx, vy);
      if (len > 14) {
        const mag = Math.min(1, len / 70);
        return { dx: (vx / len) * mag, dy: (vy / len) * mag };
      }
      return null;
    }
    if (this.pointer && playerScreen) {
      const vx = this.pointer.x - playerScreen.x;
      const vy = this.pointer.y - playerScreen.y;
      const len = Math.hypot(vx, vy);
      if (len > 26) return { dx: vx / len, dy: vy / len };
    }
    return null;
  }
}
