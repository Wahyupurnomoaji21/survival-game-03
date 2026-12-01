// audio.js — synthesised WebAudio SFX: wind, chops, fire crackle, wraith wails.
// No audio files, no network. Everything is oscillators + filtered noise.
export class AudioSys {
  constructor() {
    this.ctx = null; this.muted = false; this.wind = null; this.windGain = null;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      // Looping wind bed: brown-ish noise through a lowpass, gain follows the storm.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; d[i] = last * 3.2; }
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 420;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.05;
      src.connect(filt); filt.connect(this.windGain); this.windGain.connect(this.ctx.destination);
      src.start();
      this.wind = { src, filt };
    } catch { this.ctx = null; }
  }
  setWind(level) {
    if (!this.ctx || !this.windGain) return;
    const target = this.muted ? 0 : 0.03 + level * 0.16;
    this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    if (this.wind) this.wind.filt.frequency.setTargetAtTime(320 + level * 900, this.ctx.currentTime, 0.4);
  }
  toggleMute() { this.muted = !this.muted; this.setWind(this._lastWind || 0); return this.muted; }
  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  _noise(dur, vol, freq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(filt); filt.connect(g); g.connect(this.ctx.destination);
    src.start(t0);
  }
  chop() { this._noise(0.09, 0.5, 1800); this._tone(190, 0.08, 'triangle', 0.22, 90); }
  pickup() { this._tone(660, 0.12, 'sine', 0.25, 990); }
  craft() { this._tone(520, 0.1, 'triangle', 0.3, 780); this._tone(780, 0.14, 'triangle', 0.25, 1040); }
  denied() { this._tone(160, 0.18, 'square', 0.16, 110); }
  swing() { this._noise(0.12, 0.25, 900); }
  hit() { this._tone(220, 0.1, 'sawtooth', 0.2, 70); this._noise(0.08, 0.3, 2400); }
  hurt() { this._tone(140, 0.25, 'sawtooth', 0.3, 60); }
  rumble() { this._noise(1.6, 0.5, 220); this._tone(55, 1.6, 'sine', 0.4, 38); }
  avalanche() { this._noise(2.2, 0.7, 500); this._tone(70, 2.0, 'sine', 0.5, 30); }
  wraith() { this._tone(880, 0.7, 'sine', 0.12, 440); this._tone(932, 0.7, 'sine', 0.1, 466); }
  beacon() { this._tone(392, 0.5, 'triangle', 0.3, 587); this._tone(587, 0.8, 'triangle', 0.25, 784); }
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone(f, 0.5, 'triangle', 0.28), i * 160)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this._tone(f, 0.5, 'triangle', 0.25), i * 200)); }
  fire() { this._noise(0.4, 0.2, 700); }
}
