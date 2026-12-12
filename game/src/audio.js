// audio.js — every sound in LANTERNDEEP is synthesised with WebAudio:
// a flooded-temple drone, dripping water, footsteps on wet stone, ember
// chimes, the grind of a brass gate, and the sentinel's sting. No files.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.dripTimer = 2;
    this.portalGain = null;
  }

  // Browsers only let audio start from a gesture; main.js calls this on the
  // first key press or click.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.startDrone();
    this.startPortalHum();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  tone({ freq = 440, end = null, type = 'sine', dur = 0.2, gain = 0.15, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.15, gain = 0.12, freq = 800, q = 0.8, delay = 0, sweepTo = null }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  // The temple breathing: two detuned low tones under a slow filter swell.
  startDrone() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain).connect(filter.frequency);
    for (const freq of [55, 55 * 1.5, 110.4]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(gain).connect(this.master);
    lfo.start();
  }

  // A soft shimmering hum whose loudness tracks distance to the exit portal.
  startPortalHum() {
    const ctx = this.ctx;
    this.portalGain = ctx.createGain();
    this.portalGain.gain.value = 0;
    for (const freq of [523.25, 783.99]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(this.portalGain);
      osc.start();
    }
    this.portalGain.connect(this.master);
  }

  setPortalNear(nearness) {
    if (!this.portalGain) return;
    const target = Math.max(0, Math.min(1, nearness)) * 0.05;
    this.portalGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  // Random drips echoing somewhere in the dark, while a run is live.
  update(dt, playing) {
    if (!this.ctx || !playing) return;
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = 1.6 + Math.random() * 4.5;
      const scale = [880, 1046.5, 1174.7, 1318.5, 1568];
      const freq = scale[Math.floor(Math.random() * scale.length)];
      this.tone({ freq, end: freq * 0.55, dur: 0.22, gain: 0.035 });
      this.tone({ freq: freq * 2, end: freq, dur: 0.3, gain: 0.012, delay: 0.16 });
    }
  }

  step(sprinting) {
    this.noise({ dur: 0.07, gain: sprinting ? 0.05 : 0.032, freq: 420 + Math.random() * 160, q: 1.4 });
  }

  ember() {
    this.tone({ freq: 1318.5, dur: 0.35, gain: 0.1 });
    this.tone({ freq: 1975.5, dur: 0.45, gain: 0.07, delay: 0.05 });
  }

  keyPickup() {
    [659.25, 880, 1174.7].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', dur: 0.3, gain: 0.11, delay: i * 0.07 }));
  }

  gateGrind() {
    this.noise({ dur: 0.85, gain: 0.16, freq: 160, sweepTo: 90, q: 2.5 });
    this.tone({ freq: 73.4, end: 49, type: 'sawtooth', dur: 0.85, gain: 0.05 });
    this.tone({ freq: 1568, dur: 0.5, gain: 0.05, delay: 0.8 });
  }

  lockedRattle() {
    this.noise({ dur: 0.12, gain: 0.09, freq: 2400, q: 6 });
    this.noise({ dur: 0.12, gain: 0.07, freq: 1900, q: 6, delay: 0.11 });
  }

  caught() {
    this.tone({ freq: 392, end: 98, type: 'sawtooth', dur: 0.55, gain: 0.14 });
    this.tone({ freq: 415.3, end: 103.8, type: 'sawtooth', dur: 0.55, gain: 0.1 });
    this.noise({ dur: 0.4, gain: 0.12, freq: 900, sweepTo: 200 });
  }

  heart() {
    this.tone({ freq: 523.25, type: 'triangle', dur: 0.4, gain: 0.12 });
    this.tone({ freq: 783.99, type: 'triangle', dur: 0.55, gain: 0.12, delay: 0.1 });
  }

  levelClear() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', dur: 0.6, gain: 0.13, delay: i * 0.11 }));
    this.noise({ dur: 0.9, gain: 0.04, freq: 3200, sweepTo: 5200, q: 1 });
  }

  gameOver() {
    [392, 329.63, 261.63, 196].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', dur: 0.8, gain: 0.13, delay: i * 0.22 }));
  }

  uiClick() {
    this.tone({ freq: 740, end: 520, type: 'triangle', dur: 0.09, gain: 0.07 });
  }
}
