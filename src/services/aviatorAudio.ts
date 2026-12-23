export type AviatorSoundMode = "cruise" | "afterburner" | "flyby";

export interface AviatorSoundState {
  enabled: boolean;
  playing: boolean;
  suspended: boolean;
  volume: number;
  mode: AviatorSoundMode;
}

type SoundListener = (state: AviatorSoundState) => void;

const STORAGE_ENABLED_KEY = "aviator-sound-enabled";
const STORAGE_VOLUME_KEY = "aviator-sound-volume";
const STORAGE_MODE_KEY = "aviator-sound-mode";

class AviatorAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private exhaustGain: GainNode | null = null;
  private turbineGain: GainNode | null = null;
  private turbineOscs: OscillatorNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private crackleBuffer: AudioBuffer | null = null;
  private ambientStarted = false;

  private enabled = false;
  private volume = 0.8;
  private mode: AviatorSoundMode = "cruise";
  private listeners = new Set<SoundListener>();
  private lastFlybyAt = 0;
  private unlockBound = false;
  private visibilityBound = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        this.enabled = localStorage.getItem(STORAGE_ENABLED_KEY) === "true";
        const savedVol = Number(localStorage.getItem(STORAGE_VOLUME_KEY));
        if (!Number.isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) {
          this.volume = savedVol;
        }
        const savedMode = localStorage.getItem(STORAGE_MODE_KEY);
        if (savedMode === "cruise" || savedMode === "afterburner" || savedMode === "flyby") {
          this.mode = savedMode;
        }
      } catch {
        // Ignore storage restrictions
      }
      if (this.enabled) {
        this.bindUnlockOnFirstGesture();
      }
      this.bindVisibility();
    }
  }

  public getState(): AviatorSoundState {
    const running = Boolean(this.ctx && this.ctx.state === "running");
    return {
      enabled: this.enabled,
      playing: this.enabled && running,
      suspended: this.enabled && !running,
      volume: this.volume,
      mode: this.mode,
    };
  }

  private emit() {
    const snapshot = this.getState();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public subscribe(listener: SoundListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private bindUnlockOnFirstGesture() {
    if (this.unlockBound || typeof window === "undefined") return;
    this.unlockBound = true;
    const unlock = () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      this.unlockBound = false;
      if (this.enabled && !document.hidden) {
        this.ensureStartedSync();
        this.applyModeMix();
        this.emit();
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }

  private bindVisibility() {
    if (this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx || !this.ambientGain || !this.enabled) return;
      const now = this.ctx.currentTime;
      if (document.hidden) {
        this.ambientGain.gain.cancelScheduledValues(now);
        this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.2);
      } else {
        void this.ctx.resume();
        this.applyModeMix();
      }
      this.emit();
    });
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();

      // Master DynamicsCompressor so loud jet roars feel rich & punchy without clipping
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 1.15;

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.0001;

      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.ctx.onstatechange = () => {
        this.emit();
      };
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Full-spectrum pink-weighted turbulent exhaust noise (audible on laptop & phone speakers)
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        const pink = (b0 + b1 + b2 + b3 + b4 + white * 0.35) * 0.18;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
    }

    this.noiseBuffer = buffer;
    return buffer;
  }

  private getCrackleBuffer(ctx: AudioContext): AudioBuffer {
    if (this.crackleBuffer) return this.crackleBuffer;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    // Supersonic jet afterburner crackle (sharp asymmetric impulses over broadband roar)
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let env = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (Math.random() < 0.008) {
          env = 0.55 + Math.random() * 0.45;
        }
        env *= 0.992;
        data[i] = Math.max(-1, Math.min(1, white * (0.28 + env * 1.4)));
      }
    }

    this.crackleBuffer = buffer;
    return buffer;
  }

  private startAmbientLayers() {
    const ctx = this.getContext();
    if (!ctx || !this.ambientGain || this.ambientStarted) return;
    this.ambientStarted = true;

    const noise = this.getNoiseBuffer(ctx);
    const crackle = this.getCrackleBuffer(ctx);

    // Layer 1: Deep twin-jet body rumble (120–360Hz, boosted for small speakers)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noise;
    rumbleSrc.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 320;
    rumbleFilter.Q.value = 1.4;
    this.rumbleFilter = rumbleFilter;

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.85;

    const rumbleLfo = ctx.createOscillator();
    const rumbleLfoGain = ctx.createGain();
    rumbleLfo.frequency.value = 0.19;
    rumbleLfoGain.gain.value = 55;
    rumbleLfo.connect(rumbleLfoGain);
    rumbleLfoGain.connect(rumbleFilter.frequency);
    rumbleLfo.start();

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.ambientGain);
    rumbleSrc.start();

    // Layer 2: Audible broadband jet exhaust / wind rush (500–2200Hz)
    const exhaustSrc = ctx.createBufferSource();
    exhaustSrc.buffer = crackle;
    exhaustSrc.loop = true;

    const exhaustFilter = ctx.createBiquadFilter();
    exhaustFilter.type = "bandpass";
    exhaustFilter.frequency.value = 880;
    exhaustFilter.Q.value = 0.65;
    this.exhaustFilter = exhaustFilter;

    const exhaustGain = ctx.createGain();
    exhaustGain.gain.value = 0.34;
    this.exhaustGain = exhaustGain;

    const exhaustLfo = ctx.createOscillator();
    const exhaustLfoGain = ctx.createGain();
    exhaustLfo.frequency.value = 0.12;
    exhaustLfoGain.gain.value = 160;
    exhaustLfo.connect(exhaustLfoGain);
    exhaustLfoGain.connect(exhaustFilter.frequency);
    exhaustLfo.start();

    exhaustSrc.connect(exhaustFilter);
    exhaustFilter.connect(exhaustGain);
    exhaustGain.connect(this.ambientGain);
    exhaustSrc.start();

    // Layer 3: Real N1 fan + N2 core turbine whine (bandpass-filtered sawtooth harmonics)
    const turbineBus = ctx.createGain();
    turbineBus.gain.value = 0.16;
    this.turbineGain = turbineBus;

    const turbineFilter = ctx.createBiquadFilter();
    turbineFilter.type = "bandpass";
    turbineFilter.frequency.value = 920;
    turbineFilter.Q.value = 1.6;

    turbineBus.connect(turbineFilter);
    turbineFilter.connect(this.ambientGain);

    // Realistic slightly detuned twin-engine harmonic frequencies
    const freqs = [184, 276, 615, 922];
    this.turbineOscs = freqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? "sawtooth" : "triangle";
      osc.frequency.value = freq;
      osc.detune.value = idx % 2 === 0 ? -9 : 11;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx === 0 ? 0.3 : idx === 1 ? 0.2 : idx === 2 ? 0.18 : 0.12;

      osc.connect(oscGain);
      oscGain.connect(turbineBus);
      osc.start();
      return osc;
    });
  }

  private applyModeMix() {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;

    if (!this.enabled || this.mode === "flyby") {
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.18);
      return;
    }

    const isAfterburner = this.mode === "afterburner";
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(isAfterburner ? 0.92 : 0.56, now, 0.22);

    if (this.rumbleFilter) {
      this.rumbleFilter.frequency.setTargetAtTime(isAfterburner ? 480 : 310, now, 0.22);
    }
    if (this.exhaustFilter) {
      this.exhaustFilter.frequency.setTargetAtTime(isAfterburner ? 1280 : 860, now, 0.22);
    }
    if (this.exhaustGain) {
      this.exhaustGain.gain.setTargetAtTime(isAfterburner ? 0.58 : 0.3, now, 0.22);
    }
    if (this.turbineGain) {
      this.turbineGain.gain.setTargetAtTime(isAfterburner ? 0.26 : 0.14, now, 0.22);
    }

    const baseFreqs = isAfterburner ? [220, 330, 740, 1110] : [184, 276, 615, 922];
    this.turbineOscs.forEach((osc, i) => {
      osc.frequency.setTargetAtTime(baseFreqs[i], now, 0.25);
    });
  }

  private ensureStartedSync(): AudioContext | null {
    const ctx = this.getContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") {
      // Called synchronously inside click handler to satisfy browser autoplay policies
      void ctx.resume();
    }
    this.startAmbientLayers();
    return ctx;
  }

  public setEnabled(next: boolean, withFlyby = true) {
    this.enabled = next;
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, String(next));
    } catch {
      // Ignore storage errors
    }

    if (next) {
      this.ensureStartedSync();
      this.applyModeMix();
      if (withFlyby) {
        this.playFlyby(1.0);
      }
    } else if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }

    this.emit();
  }

  public toggle() {
    // If user previously had enabled=true but browser suspended audio after reload,
    // clicking resumes sound immediately instead of turning it off!
    if (this.enabled && (!this.ctx || this.ctx.state !== "running")) {
      this.ensureStartedSync();
      this.applyModeMix();
      this.playFlyby(1.0);
      this.emit();
      return;
    }
    this.setEnabled(!this.enabled, true);
  }

  public setMode(mode: AviatorSoundMode) {
    this.mode = mode;
    try {
      localStorage.setItem(STORAGE_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    if (!this.enabled) {
      this.setEnabled(true, false);
    } else {
      this.ensureStartedSync();
      this.applyModeMix();
    }
    if (mode === "flyby") {
      this.playFlyby(1.0);
    } else if (mode === "afterburner") {
      this.playTakeoff();
    }
    this.emit();
  }

  public setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(clamped * 1.15, this.ctx.currentTime, 0.05);
    }
    this.emit();
  }

  public playFlyby(intensity = 0.9, force = false) {
    if (!force && !this.enabled) return;
    const perfNow = performance.now();
    if (!force && perfNow - this.lastFlybyAt < 750) return;
    this.lastFlybyAt = perfNow;

    const ctx = this.ensureStartedSync();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const dur = 2.6;
    const level = Math.max(0.15, Math.min(1, intensity));

    // 1. Massive turbulent exhaust roar passing overhead (stereo left -> right)
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.getCrackleBuffer(ctx);
    noiseSrc.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + dur * 0.4);
    bp.frequency.exponentialRampToValueAtTime(220, now + dur);

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 280;
    lowShelf.gain.value = 8;

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.0001, now);
    roarGain.gain.exponentialRampToValueAtTime(0.95 * level, now + dur * 0.38);
    roarGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noiseSrc.connect(bp);
    bp.connect(lowShelf);
    lowShelf.connect(roarGain);

    // 2. Classic fighter-jet Doppler turbine whistle (high approaching -> sharp pitch drop receding)
    const whistle1 = ctx.createOscillator();
    whistle1.type = "sawtooth";
    whistle1.frequency.setValueAtTime(1180, now);
    whistle1.frequency.exponentialRampToValueAtTime(1260, now + dur * 0.32);
    whistle1.frequency.exponentialRampToValueAtTime(420, now + dur * 0.92);

    const whistle2 = ctx.createOscillator();
    whistle2.type = "triangle";
    whistle2.frequency.setValueAtTime(780, now);
    whistle2.frequency.exponentialRampToValueAtTime(840, now + dur * 0.32);
    whistle2.frequency.exponentialRampToValueAtTime(280, now + dur * 0.92);

    const whistleFilter = ctx.createBiquadFilter();
    whistleFilter.type = "bandpass";
    whistleFilter.Q.value = 2.0;
    whistleFilter.frequency.setValueAtTime(1200, now);
    whistleFilter.frequency.exponentialRampToValueAtTime(460, now + dur * 0.95);

    const whistleGain = ctx.createGain();
    whistleGain.gain.setValueAtTime(0.0001, now);
    whistleGain.gain.exponentialRampToValueAtTime(0.28 * level, now + dur * 0.36);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.92);

    whistle1.connect(whistleFilter);
    whistle2.connect(whistleFilter);
    whistleFilter.connect(whistleGain);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.9, now);
      panner.pan.linearRampToValueAtTime(0.9, now + dur);
      roarGain.connect(panner);
      whistleGain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      roarGain.connect(this.masterGain);
      whistleGain.connect(this.masterGain);
    }

    noiseSrc.start(now);
    noiseSrc.stop(now + dur + 0.08);
    whistle1.start(now);
    whistle1.stop(now + dur + 0.05);
    whistle2.start(now);
    whistle2.stop(now + dur + 0.05);
  }

  public playTakeoff() {
    this.enabled = true;
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, "true");
    } catch {
      // Ignore storage errors
    }

    const ctx = this.ensureStartedSync();
    if (!ctx || !this.masterGain) return;
    this.applyModeMix();
    this.emit();

    const now = ctx.currentTime;
    const dur = 4.2;

    // 1. Turbine spool-up whine (idle -> full throttle)
    const spool = ctx.createOscillator();
    spool.type = "sawtooth";
    spool.frequency.setValueAtTime(240, now);
    spool.frequency.exponentialRampToValueAtTime(1480, now + 2.3);
    spool.frequency.exponentialRampToValueAtTime(980, now + dur);

    const spoolSub = ctx.createOscillator();
    spoolSub.type = "triangle";
    spoolSub.frequency.setValueAtTime(160, now);
    spoolSub.frequency.exponentialRampToValueAtTime(960, now + 2.3);
    spoolSub.frequency.exponentialRampToValueAtTime(640, now + dur);

    const spoolFilter = ctx.createBiquadFilter();
    spoolFilter.type = "bandpass";
    spoolFilter.Q.value = 1.6;
    spoolFilter.frequency.setValueAtTime(420, now);
    spoolFilter.frequency.exponentialRampToValueAtTime(1650, now + 2.3);
    spoolFilter.frequency.exponentialRampToValueAtTime(1020, now + dur);

    const spoolGain = ctx.createGain();
    spoolGain.gain.setValueAtTime(0.0001, now);
    spoolGain.gain.exponentialRampToValueAtTime(0.32, now + 1.8);
    spoolGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    spool.connect(spoolFilter);
    spoolSub.connect(spoolFilter);
    spoolFilter.connect(spoolGain);
    spoolGain.connect(this.masterGain);

    // 2. Afterburner ignition thunder + exhaust roar
    const blastSrc = ctx.createBufferSource();
    blastSrc.buffer = this.getCrackleBuffer(ctx);
    blastSrc.loop = true;

    const blastFilter = ctx.createBiquadFilter();
    blastFilter.type = "lowpass";
    blastFilter.frequency.setValueAtTime(260, now);
    blastFilter.frequency.exponentialRampToValueAtTime(2800, now + 1.9);
    blastFilter.frequency.exponentialRampToValueAtTime(460, now + dur);

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.0001, now);
    blastGain.gain.exponentialRampToValueAtTime(0.95, now + 1.75);
    blastGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    blastSrc.connect(blastFilter);
    blastFilter.connect(blastGain);
    blastGain.connect(this.masterGain);

    spool.start(now);
    spool.stop(now + dur + 0.08);
    spoolSub.start(now);
    spoolSub.stop(now + dur + 0.08);
    blastSrc.start(now);
    blastSrc.stop(now + dur + 0.08);
  }
}

export const aviatorAudio = new AviatorAudioEngine();
