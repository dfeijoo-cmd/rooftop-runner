export const STORAGE_MUTED_KEY = 'rooftop_runner_muted';

const COIN_STREAK_WINDOW_MS = 1150;
const COIN_MAX_STREAK = 10;
const SEMITONE_STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 19];

type AudioContextConstructor = typeof AudioContext;

interface WebkitWindow extends Window {
  webkitAudioContext?: AudioContextConstructor;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private unlocked = false;
  private coinStreak = 0;
  private lastCoinAt = 0;
  private destroyed = false;

  constructor() {
    this.muted = AudioManager.loadMuted();

    window.addEventListener('pointerdown', this.handleFirstGesture, { passive: true, capture: true });
    window.addEventListener('touchstart', this.handleFirstGesture, { passive: true, capture: true });
    window.addEventListener('keydown', this.handleFirstGesture, { passive: true, capture: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private static loadMuted(): boolean {
    try {
      return localStorage.getItem(STORAGE_MUTED_KEY) === '1';
    } catch {
      return false;
    }
  }

  private static saveMuted(muted: boolean): void {
    try {
      localStorage.setItem(STORAGE_MUTED_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted webviews
    }
  }

  private getAudioContextCtor(): AudioContextConstructor | null {
    try {
      const win = window as WebkitWindow;
      return window.AudioContext || win.webkitAudioContext || null;
    } catch {
      return null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.destroyed) return null;
    if (this.ctx) {
      return this.ctx;
    }
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    try {
      const length = Math.floor(ctx.sampleRate * 0.55);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private handleFirstGesture = (): void => {
    this.unlock();
  };

  private handleVisibilityChange = (): void => {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (document.hidden) {
        if (ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      } else if (!this.muted && this.unlocked && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore AudioContext state errors
    }
  };

  public unlock(): void {
    if (this.destroyed) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' && !document.hidden) {
        void ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    } catch {
      // Never throw if AudioContext is blocked
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    AudioManager.saveMuted(muted);

    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (muted && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      } else if (!muted && !document.hidden && this.unlocked && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore AudioContext state errors
    }
  }

  public toggleMute(): boolean {
    const next = !this.muted;
    this.setMuted(next);
    if (!next) {
      this.unlock();
    }
    return next;
  }

  public resetStreak(): void {
    this.coinStreak = 0;
    this.lastCoinAt = 0;
  }

  private prepareContext(): AudioContext | null {
    if (this.muted || this.destroyed || document.hidden) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (ctx.state === 'closed') return null;
      return ctx;
    } catch {
      return null;
    }
  }

  public playJump(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(490, now + 0.14);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.12);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playSlide(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // Low descending body whoosh
      const osc = ctx.createOscillator();
      const oscFilter = ctx.createBiquadFilter();
      const oscGain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.22);

      oscFilter.type = 'lowpass';
      oscFilter.frequency.setValueAtTime(1100, now);
      oscFilter.frequency.exponentialRampToValueAtTime(260, now + 0.22);

      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(0.09, now + 0.02);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(oscFilter);
      oscFilter.connect(oscGain);
      oscGain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);

      // Filtered noise scrape for rolling feel
      const noiseBuffer = this.getNoiseBuffer(ctx);
      if (noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(1.8, now);
        filter.frequency.setValueAtTime(1600, now);
        filter.frequency.exponentialRampToValueAtTime(420, now + 0.24);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        noise.start(now);
        noise.stop(now + 0.26);
      }
    } catch {
      // Ignore synthesis errors
    }
  }

  public playLaneChange(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.065);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(850, now);
      filter.Q.setValueAtTime(1.2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playCoin(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastCoinAt <= COIN_STREAK_WINDOW_MS) {
        this.coinStreak = Math.min(COIN_MAX_STREAK, this.coinStreak + 1);
      } else {
        this.coinStreak = 0;
      }
      this.lastCoinAt = nowMs;

      const semitones = SEMITONE_STEPS[this.coinStreak] ?? 0;
      const baseFreq = 784 * Math.pow(2, semitones / 12);
      const shimmerFreq = baseFreq * 1.5;

      const now = ctx.currentTime;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.connect(ctx.destination);

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(baseFreq, now);
      osc1.frequency.setValueAtTime(shimmerFreq, now + 0.05);

      gain1.gain.setValueAtTime(0.0001, now);
      gain1.gain.linearRampToValueAtTime(0.13, now + 0.008);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc1.connect(gain1);
      gain1.connect(filter);
      osc1.start(now);
      osc1.stop(now + 0.17);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(baseFreq * 2, now + 0.02);

      gain2.gain.setValueAtTime(0.0001, now + 0.02);
      gain2.gain.linearRampToValueAtTime(0.055, now + 0.03);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc2.connect(gain2);
      gain2.connect(filter);
      osc2.start(now + 0.02);
      osc2.stop(now + 0.15);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playCrash(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // Punchy low impact thud
      const osc = ctx.createOscillator();
      const oscFilter = ctx.createBiquadFilter();
      const oscGain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.34);

      oscFilter.type = 'lowpass';
      oscFilter.frequency.setValueAtTime(620, now);
      oscFilter.frequency.exponentialRampToValueAtTime(110, now + 0.34);

      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(0.24, now + 0.01);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      osc.connect(oscFilter);
      oscFilter.connect(oscGain);
      oscGain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.4);

      // Noise crunch burst
      const noiseBuffer = this.getNoiseBuffer(ctx);
      if (noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, now);
        filter.frequency.exponentialRampToValueAtTime(240, now + 0.3);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        noise.start(now);
        noise.stop(now + 0.34);
      }
    } catch {
      // Ignore synthesis errors
    }
  }

  public playExplosion(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // 1. Sub-bass punch dropping 118 Hz -> 28 Hz
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(118, now);
      subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.42);

      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.32, now + 0.01);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 0.48);

      // 2. Crisp mid-punch triangle transient
      const punchOsc = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punchOsc.type = 'triangle';
      punchOsc.frequency.setValueAtTime(240, now);
      punchOsc.frequency.exponentialRampToValueAtTime(52, now + 0.16);

      punchGain.gain.setValueAtTime(0.0001, now);
      punchGain.gain.linearRampToValueAtTime(0.16, now + 0.006);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      punchOsc.connect(punchGain);
      punchGain.connect(ctx.destination);
      punchOsc.start(now);
      punchOsc.stop(now + 0.2);

      // 3. Explosive filtered noise burst
      const noiseBuffer = this.getNoiseBuffer(ctx);
      if (noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.setValueAtTime(1.4, now);
        filter.frequency.setValueAtTime(3200, now);
        filter.frequency.exponentialRampToValueAtTime(160, now + 0.48);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.0001, now);
        noiseGain.gain.linearRampToValueAtTime(0.28, now + 0.008);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(ctx.destination);

        noise.start(now);
        noise.stop(now + 0.52);
      }
    } catch {
      // Ignore synthesis errors
    }
  }

  public playNearMiss(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;

      // Sharp high-pitched adrenaline whoosh (bandpass noise sweep)
      const noiseBuffer = this.getNoiseBuffer(ctx);
      if (noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(3.2, now);
        bp.frequency.setValueAtTime(950, now);
        bp.frequency.exponentialRampToValueAtTime(3600, now + 0.075);
        bp.frequency.exponentialRampToValueAtTime(1100, now + 0.19);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.0001, now);
        nGain.gain.linearRampToValueAtTime(0.19, now + 0.035);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(ctx.destination);

        noise.start(now);
        noise.stop(now + 0.22);
      }

      // Crisp ascending adrenaline zip tone
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.12);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playFeverStart(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6 ascending fanfare

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.setValueAtTime(1800, now);
      masterFilter.frequency.exponentialRampToValueAtTime(5600, now + 0.36);
      masterFilter.connect(ctx.destination);

      for (let i = 0; i < notes.length; i++) {
        const start = now + i * 0.068;
        const dur = i === notes.length - 1 ? 0.34 : 0.15;
        const freq = notes[i];

        const oscSaw = ctx.createOscillator();
        const oscTri = ctx.createOscillator();
        const gain = ctx.createGain();

        oscSaw.type = 'sawtooth';
        oscSaw.frequency.setValueAtTime(freq, start);
        oscTri.type = 'triangle';
        oscTri.frequency.setValueAtTime(freq * 2, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(i === notes.length - 1 ? 0.14 : 0.11, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        oscSaw.connect(gain);
        oscTri.connect(gain);
        gain.connect(masterFilter);

        oscSaw.start(start);
        oscTri.start(start);
        oscSaw.stop(start + dur + 0.02);
        oscTri.stop(start + dur + 0.02);
      }
    } catch {
      // Ignore synthesis errors
    }
  }

  public playJackpot(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Fast cascading golden prize arpeggio (G5 -> B5 -> D6 -> G6 -> B6 -> D7)
      const freqs = [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32];

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(6200, now);
      filter.connect(ctx.destination);

      for (let i = 0; i < freqs.length; i++) {
        const start = now + i * 0.048;
        const dur = i === freqs.length - 1 ? 0.28 : 0.14;
        const f = freqs[i];

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(f, start);
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(f * 1.5, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.13, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(filter);

        osc1.start(start);
        osc2.start(start);
        osc1.stop(start + dur + 0.02);
        osc2.stop(start + dur + 0.02);
      }
    } catch {
      // Ignore synthesis errors
    }
  }

  public destroy(): void {
    this.destroyed = true;
    window.removeEventListener('pointerdown', this.handleFirstGesture, { capture: true });
    window.removeEventListener('touchstart', this.handleFirstGesture, { capture: true });
    window.removeEventListener('keydown', this.handleFirstGesture, { capture: true });
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}
