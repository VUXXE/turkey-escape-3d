// Procedural Web Audio sound effects and upbeat autumn pulse (100% offline).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.beatTimer = 0;
    this.beatStep = 0;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.14, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration, filterFreq = 900, gainPeak = 0.12) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = gainPeak;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  playGobble() {
    this.unlock();
    const notes = [440, 610, 390, 560, 340];
    notes.forEach((f, idx) => {
      this.tone(f, f * 0.82, 0.075, 'sawtooth', 0.09, idx * 0.055);
    });
  }

  playJump() {
    this.tone(240, 520, 0.14, 'triangle', 0.14);
    this.noise(0.09, 1200, 0.07);
  }

  playDash() {
    this.tone(360, 780, 0.16, 'sine', 0.14);
    this.noise(0.18, 1800, 0.14);
  }

  playPickup(kind = 'corn') {
    if (kind === 'key') {
      this.tone(587, 880, 0.16, 'triangle', 0.16, 0);
      this.tone(880, 1175, 0.22, 'triangle', 0.16, 0.1);
    } else if (kind === 'pumpkin') {
      this.tone(440, 660, 0.14, 'triangle', 0.15, 0);
      this.tone(660, 880, 0.16, 'triangle', 0.13, 0.08);
    } else {
      this.tone(540, 790, 0.11, 'sine', 0.12);
    }
  }

  playAlert() {
    this.tone(520, 740, 0.09, 'square', 0.08, 0);
    this.tone(740, 920, 0.13, 'square', 0.09, 0.08);
  }

  playKnifeWhoosh() {
    this.noise(0.14, 2400, 0.08);
    this.tone(680, 220, 0.12, 'sawtooth', 0.05);
  }

  playHit() {
    this.noise(0.24, 520, 0.2);
    this.tone(380, 120, 0.28, 'sawtooth', 0.18);
  }

  playStageClear() {
    const seq = [523, 659, 784, 1046];
    seq.forEach((f, idx) => this.tone(f, f * 1.02, 0.18, 'triangle', 0.14, idx * 0.09));
  }

  playWin() {
    const seq = [523, 659, 784, 1046, 1318];
    seq.forEach((f, idx) => this.tone(f, f * 1.02, 0.24, 'triangle', 0.16, idx * 0.1));
  }

  playCaught() {
    const seq = [392, 349, 311, 233];
    seq.forEach((f, idx) => this.tone(f, f * 0.92, 0.25, 'sawtooth', 0.13, idx * 0.14));
  }

  updateMusic(dt, playing, stageId) {
    if (this.muted || !playing || !this.ctx || this.ctx.state !== 'running') return;
    const tempo = stageId === 2 ? 0.26 : stageId === 1 ? 0.31 : 0.35;
    this.beatTimer += dt;
    if (this.beatTimer < tempo) return;
    this.beatTimer -= tempo;
    const bass = [146.8, 146.8, 174.6, 196.0, 146.8, 130.8, 174.6, 164.8];
    const lead = [293.7, 349.2, 440.0, 392.0, 349.2, 329.6, 293.7, 440.0];
    const idx = this.beatStep % bass.length;
    this.tone(bass[idx], bass[idx] * 0.98, 0.14, 'triangle', 0.045);
    if (this.beatStep % 2 === 0) {
      this.tone(lead[idx], lead[idx], 0.11, 'sine', 0.032, 0.02);
    }
    this.beatStep += 1;
  }
}
