// FR-127: every sound is synthesized with Web Audio in this browser — no audio files, no network.
// Off by default (Settings.soundOn). Effects only follow cues; they never change data.
import type { Cue } from '../app/actions';

export type Sfx =
  | 'bell' | 'creak' | 'slam' | 'dirt' | 'rattle' | 'whoosh' | 'hiss' | 'stamp' | 'bubble' | 'shimmer' | 'fizzle' | 'moan' | 'flutter'
  | 'clink' | 'glass' | 'release' | 'scratch';

type Ctx = AudioContext;

class SoundBank {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private ambience: { stop: () => void } | null = null;
  private enabled = false;
  private unlockBound = false;

  /** Turn sound on or off. The context is created lazily and resumed on the next user gesture. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.ambience?.stop();
      this.ambience = null;
      void this.ctx?.suspend().catch(() => {});
      return;
    }
    if (!this.ensure()) return;
    void this.ctx!.resume().catch(() => {});
    this.bindUnlock();
    if (!this.ambience) this.ambience = this.startAmbience();
  }

  get on(): boolean {
    return this.enabled && !!this.ctx;
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend().catch(() => {});
      else if (this.enabled) void this.ctx.resume().catch(() => {});
    });
    return true;
  }

  /** Browsers start audio only after a gesture: resume on the first press or key after enabling. */
  private bindUnlock(): void {
    if (this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => { if (this.enabled) void this.ctx?.resume().catch(() => {}); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  private noiseSource(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    return src;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  /** Wind through the graveyard and a low organ drone, very quiet. */
  private startAmbience(): { stop: () => void } {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    out.connect(this.master!);
    const wind = this.noiseSource();
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 420;
    band.Q.value = 0.8;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 260;
    lfo.connect(lfoDepth).connect(band.frequency);
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.11;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 0.03;
    gust.connect(gustDepth).connect(windGain.gain);
    wind.connect(band).connect(windGain).connect(out);
    const drone = [55, 55.35, 82.4].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.012;
      o.connect(g).connect(out);
      o.start();
      return o;
    });
    wind.start();
    lfo.start();
    gust.start();
    return {
      stop: () => {
        const t = ctx.currentTime;
        out.gain.setTargetAtTime(0, t, 0.3);
        window.setTimeout(() => {
          [wind, lfo, gust, ...drone].forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
          out.disconnect();
        }, 1500);
      },
    };
  }

  /** `level` (0..1) scales the loudness, for sounds that follow how hard something hit. */
  play(name: Sfx, delay = 0, level = 1): void {
    if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const out = this.master!;
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, peak: number, at = t) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + dur);
      const g = ctx.createGain();
      this.env(g, at, peak, 0.005, dur);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + dur + 0.05);
    };
    const burst = (filter: BiquadFilterType, freq: number, q: number, dur: number, peak: number, at = t, sweepTo?: number) => {
      const src = this.noiseSource();
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.setValueAtTime(freq, at);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
      f.Q.value = q;
      const g = ctx.createGain();
      this.env(g, at, peak, Math.min(0.02, dur / 4), dur);
      src.connect(f).connect(g).connect(out);
      src.start(at, Math.random());
      src.stop(at + dur + 0.05);
    };
    switch (name) {
      case 'bell': // a cracked church bell: inharmonic partials with a long decay
        [[1, 0.32, 3.2], [2.0, 0.16, 2.4], [2.76, 0.12, 1.8], [4.07, 0.06, 1.2], [5.4, 0.04, 0.8]].forEach(([r, a, d]) => tone('sine', 196 * r, 196 * r * 0.995, d, a));
        break;
      case 'creak': { // a crypt door: a scraping sawtooth through a narrow band, wobbling in pitch
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(70, t);
        o.frequency.linearRampToValueAtTime(130, t + 0.75);
        const wob = ctx.createOscillator();
        wob.frequency.value = 23;
        const wobDepth = ctx.createGain();
        wobDepth.gain.value = 18;
        wob.connect(wobDepth).connect(o.frequency);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 950;
        f.Q.value = 9;
        const g = ctx.createGain();
        this.env(g, t, 0.35, 0.08, 0.75);
        o.connect(f).connect(g).connect(out);
        o.start(t); wob.start(t);
        o.stop(t + 0.9); wob.stop(t + 0.9);
        break;
      }
      case 'slam': // coffin lid: a low thump and a puff of wood noise
        tone('sine', 110, 38, 0.35, 0.7);
        burst('lowpass', 700, 0.7, 0.18, 0.35);
        break;
      case 'dirt': // shovelfuls of earth
        for (let i = 0; i < 6; i++) burst('bandpass', 1300 + Math.random() * 700, 1.1, 0.09, 0.22 * (1 - i * 0.12), t + i * (0.08 + Math.random() * 0.04));
        break;
      case 'rattle': // bones clacking, with a jaw chattering at the end
        for (let i = 0; i < 14; i++) burst('highpass', 2400, 0.9, 0.018, 0.22, t + i * (0.035 + Math.random() * 0.035));
        for (let i = 0; i < 5; i++) tone('triangle', 700 + Math.random() * 300, 500, 0.035, 0.12, t + 0.7 + i * 0.07);
        break;
      case 'whoosh': { // a spirit rushing past: a noise sweep and a faint wail
        burst('bandpass', 280, 1.4, 0.95, 0.4, t, 3200);
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(420, t + 0.1);
        o.frequency.exponentialRampToValueAtTime(240, t + 1.1);
        const vib = ctx.createOscillator();
        vib.frequency.value = 6;
        const vibDepth = ctx.createGain();
        vibDepth.gain.value = 9;
        vib.connect(vibDepth).connect(o.frequency);
        const g = ctx.createGain();
        this.env(g, t + 0.1, 0.06, 0.25, 0.9);
        o.connect(g).connect(out);
        o.start(t + 0.1); vib.start(t + 0.1);
        o.stop(t + 1.3); vib.stop(t + 1.3);
        break;
      }
      case 'hiss': // a candle snuffed out
        burst('highpass', 3200, 0.7, 0.45, 0.18);
        break;
      case 'stamp': // wax seal pressed onto parchment
        tone('sine', 140, 55, 0.14, 0.5);
        burst('bandpass', 2200, 2, 0.04, 0.25);
        break;
      case 'bubble': // the cauldron gulps
        tone('sine', 260, 780, 0.11, 0.25);
        tone('sine', 340, 980, 0.09, 0.18, t + 0.12);
        break;
      case 'shimmer': // a rune flares
        [880, 1318.5, 1760, 2637].forEach((f, i) => tone('sine', f, f, 0.6, 0.07, t + i * 0.05));
        break;
      case 'fizzle': // a spell that sputters out
        burst('lowpass', 2400, 0.8, 0.5, 0.25, t, 180);
        break;
      case 'moan': { // a ghost sighs
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(200, t);
        o.frequency.linearRampToValueAtTime(150, t + 1.6);
        const g = ctx.createGain();
        this.env(g, t, 0.05, 0.4, 1.4);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 600;
        o.connect(f).connect(g).connect(out);
        o.start(t);
        o.stop(t + 1.9);
        break;
      }
      case 'flutter': // a cloud of bats
        for (let i = 0; i < 10; i++) burst('bandpass', 3000 + Math.random() * 1500, 3, 0.03, 0.1, t + i * 0.045);
        break;
      case 'clink': { // a soul taps the glass of its jar
        const f = 2400 + Math.random() * 2400;
        const v = Math.max(0.15, Math.min(1, level));
        tone('sine', f, f * 0.997, 0.09 + Math.random() * 0.12, 0.045 * v);
        tone('sine', f * 2.76, f * 2.75, 0.05, 0.012 * v);
        break;
      }
      case 'glass': // the jar bursts: a dull crack, a spray of glass and shards ringing as they land
        tone('sine', 190, 60, 0.16, 0.32);
        burst('highpass', 2600, 0.7, 0.32, 0.38);
        burst('bandpass', 5200, 1.5, 0.5, 0.12, t + 0.03, 2600);
        for (let i = 0; i < 12; i++) {
          const f = 2100 + Math.random() * 4800;
          tone('sine', f, f * 0.995, 0.18 + Math.random() * 0.55, 0.05 * (1 - i * 0.05), t + 0.02 + i * (0.025 + Math.random() * 0.03));
        }
        break;
      case 'scratch': // a fingernail scraping fog off the amount
        burst('bandpass', 1700 + Math.random() * 1400, 1.3, 0.06, 0.09 * Math.max(0.3, Math.min(1, level)));
        break;
      case 'release': { // the freed souls sing as they rise
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
          const at = t + i * 0.09;
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.setValueAtTime(f * 0.985, at);
          o.frequency.linearRampToValueAtTime(f * 1.01, at + 1.6);
          const g = ctx.createGain();
          this.env(g, at, 0.035, 0.35, 1.5);
          o.connect(g).connect(out);
          o.start(at);
          o.stop(at + 2);
        });
        burst('bandpass', 600, 1.2, 1.4, 0.12, t, 4200);
        break;
      }
    }
  }

  /** What each action sounds like. */
  forCue(cue: Cue): void {
    switch (cue.kind) {
      case 'buried': this.play('slam'); this.play('dirt', 0.32); break;
      case 'resurrected': this.play('rattle'); break;
      case 'refreshed': this.play('whoosh'); this.play('bell', 0.9); break;
      case 'fizzled': this.play('fizzle'); break;
      case 'exorcising': this.play('whoosh'); break;
      case 'exorcised': this.play('moan'); break;
      case 'demo': this.play('rattle'); break;
      case 'used': this.play('shimmer'); break;
      case 'created': case 'updated': this.play('stamp'); break;
      case 'sorted': this.play('flutter'); break;
      default: break;
    }
    if (cue.rune && cue.kind !== 'fizzled') this.play('shimmer');
  }
}

export const sound = new SoundBank();
