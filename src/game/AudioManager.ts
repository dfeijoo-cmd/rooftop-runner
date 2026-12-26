export const STORAGE_MUTED_KEY = 'rooftop_runner_muted';
export type MusicIntensity = 'menu' | 'normal' | 'fever';
export type SpecialCollectSoundType = 'pizza' | 'burger' | 'football' | 'volleyball';

const COIN_STREAK_WINDOW_MS = 1150;
const COIN_MAX_STREAK = 10;
const SEMITONE_STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 19];

const CUSTOM_AUDIO_BASE_PATH = './assets/audio';
const CUSTOM_SFX_GAIN = 0.95;
const CUSTOM_SFX_COOLDOWN_MS = 250;
const CUSTOM_MUSIC_NORMAL_RATE = 1.0;
const CUSTOM_MUSIC_FEVER_RATE = 1.07;

const CUSTOM_AUDIO_FILES = {
  jump: 'jump.mp3',
  roll: 'roll.mp3',
  crash: 'crash.mp3',
  pizza: 'pizza.mp3',
  burger: 'burger.mp3',
  barca: 'barca.mp3',
  voley: 'voley.mp3',
  fever: 'fever.mp3',
  jackpot: 'jackpot.mp3',
  nearmiss: 'nearmiss.mp3',
  music: 'music.mp3'
} as const;

type CustomAudioSlot = keyof typeof CUSTOM_AUDIO_FILES;

const SPECIAL_COLLECT_SLOT_MAP: Record<SpecialCollectSoundType, CustomAudioSlot> = {
  pizza: 'pizza',
  burger: 'burger',
  football: 'barca',
  volleyball: 'voley'
};

const MUSIC_SCHEDULER_INTERVAL_MS = 50;
const MUSIC_LOOKAHEAD_SEC = 0.14;
const MUSIC_TOTAL_STEPS = 64; // 4 bars x 16 sixteenth-note steps

// Epic 4-bar minor progression (Dm -> Bb -> F -> C)
const BASS_ROOTS_HZ = [73.42, 58.27, 87.31, 65.41] as const;
const ARP_CHORDS_HZ: ReadonlyArray<readonly number[]> = [
  [293.66, 349.23, 440.0, 523.25, 587.33, 440.0, 349.23, 440.0], // Dm
  [233.08, 293.66, 349.23, 440.0, 466.16, 349.23, 293.66, 349.23], // Bb
  [349.23, 440.0, 523.25, 659.25, 698.46, 523.25, 440.0, 523.25], // F
  [261.63, 329.63, 392.0, 493.88, 523.25, 392.0, 329.63, 392.0] // C
];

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

  // Plug-and-play custom MP3 audio cache (loaded once from ./assets/audio/)
  private readonly customBuffers = new Map<CustomAudioSlot, AudioBuffer>();
  private readonly customSlotLastPlayedAt = new Map<CustomAudioSlot, number>();
  private customAudioPreloadStarted = false;
  private customMusicSource: AudioBufferSourceNode | null = null;

  // Procedural synthwave background music engine state
  private musicMasterGain: GainNode | null = null;
  private musicMasterFilter: BiquadFilterNode | null = null;
  private musicSchedulerId: number | null = null;
  private musicPlaying = false;
  private musicIntensity: MusicIntensity = 'normal';
  private musicStep = 0;
  private nextNoteTime = 0;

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

  private ensureMusicBus(ctx: AudioContext): { gain: GainNode; filter: BiquadFilterNode } | null {
    if (this.musicMasterGain && this.musicMasterFilter) {
      return { gain: this.musicMasterGain, filter: this.musicMasterFilter };
    }
    try {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.85, ctx.currentTime);
      filter.frequency.setValueAtTime(this.getTargetMusicCutoff(), ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);

      filter.connect(gain);
      gain.connect(ctx.destination);

      this.musicMasterFilter = filter;
      this.musicMasterGain = gain;
      return { gain, filter };
    } catch {
      return null;
    }
  }

  private getTargetMusicBpm(): number {
    if (this.musicIntensity === 'fever') return 138;
    if (this.musicIntensity === 'menu') return 122;
    return 128;
  }

  private getTargetMusicGain(): number {
    if (this.muted || !this.musicPlaying) return 0.0001;
    if (this.musicIntensity === 'fever') return 0.26;
    if (this.musicIntensity === 'menu') return 0.14;
    return 0.24;
  }

  private getTargetMusicCutoff(): number {
    if (this.musicIntensity === 'fever') return 7200;
    if (this.musicIntensity === 'menu') return 1150;
    return 3400;
  }

  private getTargetCustomMusicPlaybackRate(): number {
    return this.musicIntensity === 'fever'
      ? CUSTOM_MUSIC_FEVER_RATE
      : CUSTOM_MUSIC_NORMAL_RATE;
  }

  private applyMusicMixParameters(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicMasterGain || !this.musicMasterFilter) return;
    try {
      const now = ctx.currentTime;
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setTargetAtTime(this.getTargetMusicGain(), now, 0.06);

      this.musicMasterFilter.frequency.cancelScheduledValues(now);
      this.musicMasterFilter.frequency.setTargetAtTime(this.getTargetMusicCutoff(), now, 0.12);

      if (this.customMusicSource) {
        this.customMusicSource.playbackRate.cancelScheduledValues(now);
        this.customMusicSource.playbackRate.setTargetAtTime(
          this.getTargetCustomMusicPlaybackRate(),
          now,
          0.08
        );
      }
    } catch {
      // Ignore AudioParam errors
    }
  }

  public preloadCustomAudio(): void {
    if (this.destroyed || this.customAudioPreloadStarted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') return;
    this.customAudioPreloadStarted = true;

    const entries = Object.entries(CUSTOM_AUDIO_FILES) as Array<[CustomAudioSlot, string]>;
    for (const [slot, fileName] of entries) {
      void this.loadCustomAudioSlot(ctx, slot, fileName);
    }
  }

  private async loadCustomAudioSlot(
    ctx: AudioContext,
    slot: CustomAudioSlot,
    fileName: string
  ): Promise<void> {
    try {
      const res = await fetch(`${CUSTOM_AUDIO_BASE_PATH}/${fileName}`);
      if (!res.ok) return;
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html')) return;

      const data = await res.arrayBuffer();
      if (data.byteLength === 0 || this.destroyed || this.ctx !== ctx) {
        return;
      }

      const decoded = await ctx.decodeAudioData(data);
      if (this.destroyed || this.ctx !== ctx) return;

      this.customBuffers.set(slot, decoded);

      // If custom music finishes decoding after playback began, switch cleanly from synthwave
      if (
        slot === 'music' &&
        this.musicPlaying &&
        !this.muted &&
        !document.hidden &&
        !this.customMusicSource
      ) {
        this.ensureMusicBus(ctx);
        this.applyMusicMixParameters();
        this.startMusicPlayback(ctx);
      }
    } catch {
      // Missing or unsupported custom audio files fall back silently to synthesized audio
    }
  }

  private playCustomSfx(slot: CustomAudioSlot, ctx: AudioContext): boolean {
    const buffer = this.customBuffers.get(slot);
    if (!buffer) return false;

    const nowMs = performance.now();
    const lastPlayed = this.customSlotLastPlayedAt.get(slot) ?? -Infinity;
    if (nowMs - lastPlayed < CUSTOM_SFX_COOLDOWN_MS) {
      return true;
    }

    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(CUSTOM_SFX_GAIN, ctx.currentTime);
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(ctx.currentTime);
      this.customSlotLastPlayedAt.set(slot, nowMs);
      return true;
    } catch {
      return false;
    }
  }

  private stopCustomMusicSource(): void {
    const source = this.customMusicSource;
    if (!source) return;
    this.customMusicSource = null;
    try {
      source.onended = null;
      source.stop();
    } catch {
      // Ignore if already stopped
    }
    try {
      source.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }

  private startCustomMusicSource(ctx: AudioContext, buffer: AudioBuffer): void {
    if (this.customMusicSource || !this.musicPlaying || this.muted || document.hidden || this.destroyed) {
      return;
    }
    const bus = this.ensureMusicBus(ctx);
    if (!bus) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.setValueAtTime(this.getTargetCustomMusicPlaybackRate(), ctx.currentTime);
      source.connect(bus.gain);
      source.onended = () => {
        if (this.customMusicSource === source) {
          this.customMusicSource = null;
        }
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      source.start(0);
      this.customMusicSource = source;
    } catch {
      this.customMusicSource = null;
    }
  }

  private startMusicPlayback(ctx: AudioContext): void {
    if (!this.musicPlaying || this.muted || document.hidden || this.destroyed) return;
    const customMusicBuffer = this.customBuffers.get('music');
    if (customMusicBuffer) {
      this.clearMusicScheduler();
      this.startCustomMusicSource(ctx, customMusicBuffer);
      return;
    }
    this.stopCustomMusicSource();
    this.startMusicScheduler(ctx);
  }

  private clearMusicScheduler(): void {
    if (this.musicSchedulerId !== null) {
      window.clearInterval(this.musicSchedulerId);
      this.musicSchedulerId = null;
    }
  }

  private startMusicScheduler(ctx: AudioContext): void {
    if (this.musicSchedulerId !== null || this.muted || document.hidden || this.destroyed) return;
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.musicSchedulerId = window.setInterval(
      () => this.tickMusicScheduler(),
      MUSIC_SCHEDULER_INTERVAL_MS
    );
  }

  private tickMusicScheduler(): void {
    if (!this.musicPlaying || this.muted || document.hidden || this.destroyed) {
      this.clearMusicScheduler();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const bus = this.ensureMusicBus(ctx);
    if (!bus) return;

    const now = ctx.currentTime;
    // Guard against catch-up bursts after tab resume or slow frame
    if (this.nextNoteTime < now - 0.12) {
      this.nextNoteTime = now + 0.04;
    }

    const stepDur = 60 / this.getTargetMusicBpm() / 4;
    while (this.nextNoteTime < now + MUSIC_LOOKAHEAD_SEC) {
      this.scheduleMusicStep(ctx, bus.filter, this.musicStep, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.musicStep = (this.musicStep + 1) % MUSIC_TOTAL_STEPS;
    }
  }

  private scheduleMusicStep(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const stepInBar = step % 16;
    const barIdx = (step >> 4) % 4;
    const isFever = this.musicIntensity === 'fever';
    const isMenu = this.musicIntensity === 'menu';

    try {
      // 1) Punchy 4-on-the-floor Kick (beats 1, 2, 3, 4 -> steps 0, 4, 8, 12)
      if (stepInBar % 4 === 0) {
        this.triggerMusicKick(ctx, dest, time, isMenu ? 0.34 : isFever ? 0.54 : 0.48);
      }

      // 2) Rhythmic Snare (beats 2 & 4 -> steps 4, 12) + Hi-Hat pattern
      if (!isMenu && (stepInBar === 4 || stepInBar === 12)) {
        this.triggerMusicSnare(ctx, dest, time, isFever ? 0.27 : 0.22);
      }
      if (stepInBar % 2 === 0) {
        const isOffbeat = stepInBar % 4 === 2;
        this.triggerMusicHiHat(
          ctx,
          dest,
          time,
          isOffbeat ? (isFever ? 0.14 : 0.11) : 0.055,
          isOffbeat ? 0.068 : 0.032
        );
      } else if (isFever) {
        // Driving 16th-note shimmer hi-hats during Fever / Jetpack
        this.triggerMusicHiHat(ctx, dest, time, 0.05, 0.025);
      }

      // 3) Pulsing Synthwave Sawtooth Bass (8th notes in normal, rolling 16ths in fever)
      const bassRoot = BASS_ROOTS_HZ[barIdx];
      const playBass = isFever || stepInBar % 2 === 0 || stepInBar === 15;
      if (playBass) {
        const octaveUp = isFever
          ? stepInBar % 2 === 1
          : stepInBar % 4 === 2 || stepInBar === 15;
        const bassFreq = octaveUp ? bassRoot * 2 : bassRoot;
        // Sidechain duck on kick beats for crisp synthwave pump
        const onKick = stepInBar % 4 === 0;
        const bassGain = onKick ? 0.14 : isFever ? 0.24 : 0.21;
        const bassDur = isFever ? stepDur * 0.82 : stepDur * 1.55;
        this.triggerMusicBass(ctx, dest, time, bassFreq, bassDur, bassGain, isFever);
      }

      // 4) Energetic Melodic Arpeggio / Lead (enters on even bars [2 & 4], opens brighter & continuous in fever)
      const isEvenBar = barIdx === 1 || barIdx === 3;
      if (isFever || (!isMenu && isEvenBar && stepInBar % 2 === 0)) {
        const chord = ARP_CHORDS_HZ[barIdx];
        const noteIdx = isFever ? stepInBar % chord.length : (stepInBar >> 1) % chord.length;
        let arpFreq = chord[noteIdx];
        if (isFever && stepInBar >= 8 && stepInBar % 4 === 0) {
          arpFreq *= 2; // sparkling upper-octave lift in Fever / Jetpack
        }
        const arpDur = isFever ? stepDur * 1.1 : stepDur * 1.65;
        const arpVol = isFever ? 0.13 : 0.095;
        this.triggerMusicArp(ctx, dest, time, arpFreq, arpDur, arpVol, isFever);
      }
    } catch {
      // Never throw inside scheduler callback
    }
  }

  private triggerMusicKick(ctx: AudioContext, dest: AudioNode, time: number, level: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(43, time + 0.095);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private triggerMusicSnare(ctx: AudioContext, dest: AudioNode, time: number, level: number): void {
    const noiseBuffer = this.getNoiseBuffer(ctx);
    if (noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1250, time);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, time);
      nGain.gain.linearRampToValueAtTime(level, time + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.14);
    }

    // Tight snare body snap
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(205, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(112, time + 0.075);

    bodyGain.gain.setValueAtTime(0.0001, time);
    bodyGain.gain.linearRampToValueAtTime(level * 0.62, time + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.095);
  }

  private triggerMusicHiHat(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    level: number,
    dur: number
  ): void {
    const noiseBuffer = this.getNoiseBuffer(ctx);
    if (!noiseBuffer) return;

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7400, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    noise.start(time);
    noise.stop(time + dur + 0.01);
  }

  private triggerMusicBass(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    dur: number,
    level: number,
    isFever: boolean
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(isFever ? 3.2 : 2.4, time);
    filter.frequency.setValueAtTime(isFever ? 1320 : 880, time);
    filter.frequency.exponentialRampToValueAtTime(isFever ? 360 : 250, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private triggerMusicArp(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    dur: number,
    level: number,
    isFever: boolean
  ): void {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscA.type = isFever ? 'sawtooth' : 'triangle';
    oscA.frequency.setValueAtTime(freq, time);

    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq * 1.003, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.4, time);
    filter.frequency.setValueAtTime(isFever ? 4600 : 2200, time);
    filter.frequency.exponentialRampToValueAtTime(isFever ? 1400 : 820, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + dur + 0.015);
    oscB.stop(time + dur + 0.015);
  }

  public startMusic(): void {
    if (this.destroyed) return;
    this.musicPlaying = true;
    if (this.muted || document.hidden) {
      this.clearMusicScheduler();
      this.stopCustomMusicSource();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') return;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      this.preloadCustomAudio();
      this.ensureMusicBus(ctx);
      this.applyMusicMixParameters();
      this.startMusicPlayback(ctx);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.clearMusicScheduler();
    this.stopCustomMusicSource();
    this.musicStep = 0;

    const ctx = this.ctx;
    if (ctx && this.musicMasterGain) {
      try {
        const now = ctx.currentTime;
        this.musicMasterGain.gain.cancelScheduledValues(now);
        this.musicMasterGain.gain.setTargetAtTime(0.0001, now, 0.035);
      } catch {
        // Ignore AudioParam errors
      }
    }
  }

  public setMusicIntensity(level: MusicIntensity): void {
    if (this.musicIntensity === level) return;
    this.musicIntensity = level;
    this.applyMusicMixParameters();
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
    if (document.hidden) {
      this.clearMusicScheduler();
      this.stopCustomMusicSource();
      if (ctx && this.musicMasterGain) {
        try {
          const now = ctx.currentTime;
          this.musicMasterGain.gain.cancelScheduledValues(now);
          this.musicMasterGain.gain.setValueAtTime(0.0001, now);
        } catch {
          // Ignore AudioParam errors
        }
      }
      if (ctx && ctx.state === 'running') {
        try {
          void ctx.suspend().catch(() => {});
        } catch {
          // Ignore AudioContext state errors
        }
      }
      return;
    }

    if (!ctx) return;
    try {
      if (!this.muted && this.unlocked && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (!this.muted && this.musicPlaying) {
        this.applyMusicMixParameters();
        this.startMusicPlayback(ctx);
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
      this.preloadCustomAudio();
      if (!this.muted && this.musicPlaying && !document.hidden) {
        this.ensureMusicBus(ctx);
        this.applyMusicMixParameters();
        this.startMusicPlayback(ctx);
      }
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

    if (muted) {
      this.clearMusicScheduler();
      this.stopCustomMusicSource();
    }

    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (muted) {
        if (this.musicMasterGain) {
          const now = ctx.currentTime;
          this.musicMasterGain.gain.cancelScheduledValues(now);
          this.musicMasterGain.gain.setValueAtTime(0.0001, now);
        }
        if (ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      } else if (!document.hidden && this.unlocked) {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        if (this.musicPlaying) {
          this.ensureMusicBus(ctx);
          this.applyMusicMixParameters();
          this.startMusicPlayback(ctx);
        }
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
    if (this.playCustomSfx('jump', ctx)) return;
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
    if (this.playCustomSfx('roll', ctx)) return;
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

  public playSpecialCollect(type: SpecialCollectSoundType): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    const slot = SPECIAL_COLLECT_SLOT_MAP[type];
    this.playCustomSfx(slot, ctx);
  }

  public playCrash(): void {
    const ctx = this.prepareContext();
    if (!ctx) return;
    if (this.playCustomSfx('crash', ctx)) return;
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
    if (this.playCustomSfx('nearmiss', ctx)) return;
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
    if (this.playCustomSfx('fever', ctx)) return;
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
    if (this.playCustomSfx('jackpot', ctx)) return;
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
    this.stopMusic();
    window.removeEventListener('pointerdown', this.handleFirstGesture, { capture: true });
    window.removeEventListener('touchstart', this.handleFirstGesture, { capture: true });
    window.removeEventListener('keydown', this.handleFirstGesture, { capture: true });
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    try {
      this.musicMasterFilter?.disconnect();
      this.musicMasterGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.musicMasterFilter = null;
    this.musicMasterGain = null;

    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }
    this.noiseBuffer = null;
    this.customBuffers.clear();
    this.customSlotLastPlayedAt.clear();
  }
}
