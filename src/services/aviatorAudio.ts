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

class HelicopterAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private hoverGain: GainNode | null = null;
  private fastGain: GainNode | null = null;
  private hoverBuffer: AudioBuffer | null = null;
  private fastBuffer: AudioBuffer | null = null;
  private ambientStarted = false;

  private enabled = false;
  private volume = 0.85;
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

      // Master compressor for punchy, clean rotor slap without clipping
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 4.2;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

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

  /**
   * Builds a seamless stereo PCM helicopter rotor loop containing:
   * - Deep iconic main-rotor "WHOP-WHOP" pressure thumps (with blade A/B asymmetry)
   * - Mid-band blade-vortex slap bursts (clearly audible on laptop & phone speakers)
   * - Tail-rotor high-frequency chop buzz
   * - Subtle turboshaft core hiss & harmonic whine
   */
  private buildRotorLoopBuffer(
    ctx: AudioContext,
    bladeRateHz: number,
    numBlades: number,
    slapStrength: number,
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    // Exact integer number of blade passes so the loop wraps seamlessly with zero clicks
    const exactCycles = numBlades;
    const duration = exactCycles / bladeRateHz;
    const length = Math.round(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);
    const twoPi = Math.PI * 2;
    const tailRate = bladeRateHz * 5;

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const stereoOffset = ch === 0 ? 0 : 0.04; // Tiny stereo width for cockpit airiness
      let lpState = 0;
      let hpState = 0;
      let lastWhite = 0;
      let midBp1 = 0;
      let midBp2 = 0;

      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const phase = (t * bladeRateHz + stereoOffset) % 1;
        const bladeIndex = Math.floor(t * bladeRateHz) % 2;

        // Slight organic asymmetry between blade A and blade B ("wub-WHOP")
        const bladeScale = bladeIndex === 0 ? 1.0 : 0.84;

        // 1. Sharp asymmetric main-rotor blade slap envelope ("WHOP")
        const attack = Math.min(1, phase / 0.085);
        const decay = Math.exp(-Math.pow(Math.max(0, phase - 0.055) / 0.19, 1.35));
        const rotorEnv = attack * decay * bladeScale;

        // Secondary soft vortex tail flutter right behind each blade
        const flutterEnv = Math.exp(-Math.pow(Math.max(0, phase - 0.28) / 0.16, 2)) * 0.28 * bladeScale;

        // 2. Low-frequency air-displacement thump (click-free analytic pitch drop per blade)
        const thumpPhase =
          (twoPi / bladeRateHz) * (72 * phase + 5.6 * (1 - Math.exp(-phase * 10)));
        const thump = Math.sin(thumpPhase) * rotorEnv * 0.85;

        // 3. Broadband air noise shaped into vortex slap + tail rotor chop
        const white = Math.random() * 2 - 1;
        lpState = lpState * 0.88 + white * 0.12;
        hpState = 0.92 * (hpState + white - lastWhite);
        lastWhite = white;

        // Simple 2-pole style resonant mid-band for crisp "CHOP" slap (~380-680Hz)
        midBp1 += (white - midBp1) * 0.14;
        midBp2 += (midBp1 - midBp2) * 0.08;
        const midNoise = (midBp1 - midBp2) * 2.9;

        const slapBurst = (lpState * 2.6 * rotorEnv + midNoise * (rotorEnv * 0.95 + flutterEnv)) * slapStrength;

        // 4. Tail-rotor rapid buzzing chop
        const tailEnv = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(twoPi * tailRate * t)), 2);
        const tailBuzz = hpState * 0.095 * tailEnv;

        // 5. Subtle turboshaft turbine whine & constant air bed
        const turbine =
          (Math.sin(twoPi * 525 * t) * 0.022 + Math.sin(twoPi * 788 * t) * 0.012) *
          (0.8 + 0.2 * slapStrength);
        const airBed = lpState * 0.55 + midNoise * 0.1;

        const sample = (thump + slapBurst + tailBuzz + turbine + airBed) * 0.62;
        data[i] = Math.max(-1, Math.min(1, sample));
      }
    }

    return buffer;
  }

  private getHoverBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.hoverBuffer) {
      // Classic iconic 2-blade heavy helicopter ~5.8 Hz ("WHOP-WHOP-WHOP")
      this.hoverBuffer = this.buildRotorLoopBuffer(ctx, 5.8, 16, 1.0);
    }
    return this.hoverBuffer;
  }

  private getFastBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.fastBuffer) {
      // High-speed forward-flight rotor slap ~7.6 Hz with heavier vortex chop
      this.fastBuffer = this.buildRotorLoopBuffer(ctx, 7.6, 20, 1.28);
    }
    return this.fastBuffer;
  }

  private startAmbientLayers() {
    const ctx = this.getContext();
    if (!ctx || !this.ambientGain || this.ambientStarted) return;
    this.ambientStarted = true;

    const hoverSrc = ctx.createBufferSource();
    hoverSrc.buffer = this.getHoverBuffer(ctx);
    hoverSrc.loop = true;

    this.hoverGain = ctx.createGain();
    this.hoverGain.gain.value = 1;
    hoverSrc.connect(this.hoverGain);
    this.hoverGain.connect(this.ambientGain);
    hoverSrc.start();

    const fastSrc = ctx.createBufferSource();
    fastSrc.buffer = this.getFastBuffer(ctx);
    fastSrc.loop = true;

    this.fastGain = ctx.createGain();
    this.fastGain.gain.value = 0;
    fastSrc.connect(this.fastGain);
    this.fastGain.connect(this.ambientGain);
    fastSrc.start();
  }

  private applyModeMix() {
    if (!this.ctx || !this.ambientGain || !this.hoverGain || !this.fastGain) return;
    const now = this.ctx.currentTime;

    if (!this.enabled || this.mode === "flyby") {
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.16);
      return;
    }

    const isFast = this.mode === "afterburner";
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(isFast ? 0.96 : 0.78, now, 0.22);

    this.hoverGain.gain.cancelScheduledValues(now);
    this.hoverGain.gain.setTargetAtTime(isFast ? 0.0 : 1.0, now, 0.25);

    this.fastGain.gain.cancelScheduledValues(now);
    this.fastGain.gain.setTargetAtTime(isFast ? 1.0 : 0.0, now, 0.25);
  }

  private ensureStartedSync(): AudioContext | null {
    const ctx = this.getContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") {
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
      if (withFlyby && this.mode === "flyby") {
        this.playFlyby(1.0, true);
      }
    } else if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }

    this.emit();
  }

  public toggle() {
    if (this.enabled && (!this.ctx || this.ctx.state !== "running")) {
      this.ensureStartedSync();
      this.applyModeMix();
      if (this.mode === "flyby") {
        this.playFlyby(1.0, true);
      }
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
      this.playFlyby(1.0, true);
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

  /**
   * Plays a dramatic left-to-right stereo helicopter overhead pass-by with Doppler speed drop.
   */
  public playFlyby(intensity = 0.95, force = false) {
    if (!force && !this.enabled) return;
    const perfNow = performance.now();
    if (!force && perfNow - this.lastFlybyAt < 850) return;
    this.lastFlybyAt = perfNow;

    const ctx = this.ensureStartedSync();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const dur = 3.2;
    const level = Math.max(0.2, Math.min(1, intensity));

    const src = ctx.createBufferSource();
    src.buffer = this.getFastBuffer(ctx);
    src.loop = true;
    // Doppler pitch & rotor speed drop as chopper passes overhead
    src.playbackRate.setValueAtTime(1.14, now);
    src.playbackRate.exponentialRampToValueAtTime(1.04, now + dur * 0.42);
    src.playbackRate.exponentialRampToValueAtTime(0.84, now + dur);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 1.0;
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(380, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(1.15 * level, now + dur * 0.44);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.92, now);
      panner.pan.linearRampToValueAtTime(0.92, now + dur);
      gain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      gain.connect(this.masterGain);
    }

    src.start(now);
    src.stop(now + dur + 0.08);
  }

  /**
   * Plays a realistic helicopter rotor startup spool-up from slow single blade slaps to hover RPM.
   */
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
    const dur = 4.4;

    // 1. Rotor blades accelerating from slow idle ("whop ... whop .. whop-whop-whop")
    const rotor = ctx.createBufferSource();
    rotor.buffer = this.getHoverBuffer(ctx);
    rotor.loop = true;
    rotor.playbackRate.setValueAtTime(0.32, now);
    rotor.playbackRate.exponentialRampToValueAtTime(1.06, now + 3.2);
    rotor.playbackRate.exponentialRampToValueAtTime(1.0, now + dur);

    const rotorFilter = ctx.createBiquadFilter();
    rotorFilter.type = "lowpass";
    rotorFilter.frequency.setValueAtTime(360, now);
    rotorFilter.frequency.exponentialRampToValueAtTime(2200, now + 3.0);

    const rotorGain = ctx.createGain();
    rotorGain.gain.setValueAtTime(0.18, now);
    rotorGain.gain.exponentialRampToValueAtTime(1.1, now + 2.8);
    rotorGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    rotor.connect(rotorFilter);
    rotorFilter.connect(rotorGain);
    rotorGain.connect(this.masterGain);

    // 2. Turboshaft engine ignition whine spooling up alongside blades
    const turbine = ctx.createOscillator();
    turbine.type = "triangle";
    turbine.frequency.setValueAtTime(210, now);
    turbine.frequency.exponentialRampToValueAtTime(840, now + 2.8);
    turbine.frequency.exponentialRampToValueAtTime(640, now + dur);

    const turbGain = ctx.createGain();
    turbGain.gain.setValueAtTime(0.0001, now);
    turbGain.gain.exponentialRampToValueAtTime(0.14, now + 1.4);
    turbGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    turbine.connect(turbGain);
    turbGain.connect(this.masterGain);

    rotor.start(now);
    rotor.stop(now + dur + 0.08);
    turbine.start(now);
    turbine.stop(now + dur + 0.08);
  }
}

export const aviatorAudio = new HelicopterAudioEngine();
