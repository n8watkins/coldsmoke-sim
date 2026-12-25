// Boots in snow, and a buckle or two. Made in code like the rest, and played through Coldsmoke's own mixer, so its volume and mute hold.
export class Steps {
  constructor(audio) { this.audio = audio; this.n = 0; }
  get out() { const { audio } = this; return audio.ctx && audio.ctx.state === 'running' && audio.mix ? audio.mix.sfx : null; }
  noise() {
    const { ctx } = this.audio; if (this.buf?.sampleRate === ctx.sampleRate) return this.buf;
    const n = ctx.sampleRate, b = this.buf = ctx.createBuffer(1, n, n), d = b.getChannelData(0); let hold = 0; // dry snow squeaks: noise that comes in grains
    for (let i = 0; i < n; i++) { if (Math.random() < 0.02) hold = 0.35 + 0.65 * Math.random(); d[i] = (Math.random() * 2 - 1) * hold; hold *= 0.9985; } return b;
  }
  burst(at, len, freq, q, gain, type = 'bandpass') {
    const { ctx } = this.audio, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.noise(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + len * 0.18); g.gain.exponentialRampToValueAtTime(0.0008, at + len); s.connect(f).connect(g).connect(this.out); s.start(at, Math.random() * 0.8, len + 0.05);
  }
  foot(pace) { if (!this.out) return; const t = this.audio.ctx.currentTime, k = 0.10 + 0.03 * pace, r = 0.9 + 0.25 * Math.random(); this.burst(t, 0.13, 1500 * r, 0.8, k); this.burst(t + 0.05, 0.16, 3100 * r, 1.1, k * 0.7); this.burst(t, 0.07, 170, 0.7, k * 1.6, 'lowpass'); this.n++; }
  buckle(i = 0) { if (!this.out) return; const t = this.audio.ctx.currentTime + i; for (let k = 0; k < 5; k++) this.burst(t + k * 0.034, 0.018, 3600 + k * 160, 5, 0.22); }
  thud() { if (!this.out) return; const t = this.audio.ctx.currentTime; this.burst(t, 0.16, 210, 0.8, 0.5, 'lowpass'); this.burst(t, 0.2, 1200, 0.6, 0.10); }
}
