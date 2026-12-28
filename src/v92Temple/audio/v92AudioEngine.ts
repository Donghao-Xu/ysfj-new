import { getAudioBlob } from "./v92AudioStore";
import type { BackgroundAudioTrack, BuiltinAudioKey } from "./v92AudioTypes";

interface ActiveVoice {
  trackId: string;
  gain: GainNode;
  cleanup: () => void;
  objectUrl?: string;
}

/**
 * Unified Web Audio engine supporting:
 * - Browser autoplay unlock strictly on user gesture
 * - Smooth crossfading (configurable fadeInSec/fadeOutSec)
 * - Dual backends: authentic procedural ambient synthesis (zero broken URLs)
 *   AND real uploaded MP3/WAV/AAC/OGG audio files loaded from IndexedDB
 * - Dedicated preview/pause playback for the Admin Management panel
 */
export class V92TempleAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeVoice: ActiveVoice | null = null;
  private previewVoice: ActiveVoice | null = null;
  private unlocked = false;
  private masterVolume = 0.55;
  private muted = false;
  private enabled = true;
  private fadeEnabled = true;
  private noiseBuffer: AudioBuffer | null = null;
  private onPreviewEnded?: (trackId: string | null) => void;
  private currentTrackId: string | null = null;
  private transitionSeq = 0;

  setOnPreviewEnded(cb: (trackId: string | null) => void) {
    this.onPreviewEnded = cb;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.getEffectiveMaster();
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private getEffectiveMaster(): number {
    if (!this.enabled || this.muted) return 0;
    return Math.max(0, Math.min(1, this.masterVolume));
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.unlocked = ctx.state === "running";
      return this.unlocked;
    } catch {
      return false;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === "running";
  }

  getCurrentTrackId(): string | null {
    return this.currentTrackId;
  }

  setSettings(opts: {
    enabled?: boolean;
    muted?: boolean;
    masterVolume?: number;
    fadeEnabled?: boolean;
  }) {
    if (typeof opts.enabled === "boolean") this.enabled = opts.enabled;
    if (typeof opts.muted === "boolean") this.muted = opts.muted;
    if (typeof opts.masterVolume === "number") {
      this.masterVolume = Math.max(0, Math.min(1, opts.masterVolume));
    }
    if (typeof opts.fadeEnabled === "boolean") this.fadeEnabled = opts.fadeEnabled;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const target = this.getEffectiveMaster();
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(target, now, this.fadeEnabled ? 0.08 : 0.01);
    }
    if (!this.enabled) {
      this.stopMain(0.35);
    }
  }

  async switchToTrack(track: BackgroundAudioTrack | null): Promise<void> {
    const seq = ++this.transitionSeq;
    if (!track || !this.enabled) {
      this.currentTrackId = null;
      this.stopMain(this.fadeEnabled ? 1.2 : 0.05);
      return;
    }
    if (this.currentTrackId === track.id && this.activeVoice) {
      return;
    }
    if (!this.unlocked) {
      // Remember desired track but respect browser autoplay policy
      this.currentTrackId = track.id;
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }

    const prev = this.activeVoice;
    const outSec = this.fadeEnabled ? Math.max(0.15, track.fadeOutSec || 1.5) : 0.04;
    const inSec = this.fadeEnabled ? Math.max(0.15, track.fadeInSec || 1.5) : 0.04;

    const voice = await this.createVoice(ctx, this.masterGain, track, false);
    if (!voice || seq !== this.transitionSeq) {
      voice?.cleanup();
      return;
    }

    // Fade in new voice
    const now = ctx.currentTime;
    const targetGain = Math.max(0, Math.min(1, track.defaultVolume));
    voice.gain.gain.setValueAtTime(0.0001, now);
    voice.gain.gain.linearRampToValueAtTime(targetGain, now + inSec);

    this.activeVoice = voice;
    this.currentTrackId = track.id;

    // Fade out & clean up previous voice
    if (prev) {
      this.fadeOutAndDispose(ctx, prev, outSec);
    }
  }

  stopMain(fadeSec = 0.8) {
    const ctx = this.ctx;
    if (this.activeVoice && ctx) {
      this.fadeOutAndDispose(ctx, this.activeVoice, fadeSec);
      this.activeVoice = null;
    }
  }

  async previewTrack(track: BackgroundAudioTrack): Promise<boolean> {
    this.stopPreview();
    await this.unlock();
    const ctx = this.ensureContext();
    if (!ctx) return false;

    // Temporarily duck main scene audio while admin auditions a track
    if (this.activeVoice) {
      const now = ctx.currentTime;
      this.activeVoice.gain.gain.cancelScheduledValues(now);
      this.activeVoice.gain.gain.setTargetAtTime(0.05, now, 0.12);
    }

    // Preview routes straight to destination so it plays even if scene ambient is muted
    const voice = await this.createVoice(ctx, ctx.destination, track, true);
    if (!voice) return false;
    const now = ctx.currentTime;
    voice.gain.gain.setValueAtTime(0.0001, now);
    voice.gain.gain.linearRampToValueAtTime(
      Math.max(0.08, Math.min(0.9, track.defaultVolume)),
      now + 0.25,
    );
    this.previewVoice = voice;
    return true;
  }

  stopPreview() {
    const ctx = this.ctx;
    if (this.previewVoice && ctx) {
      const prev = this.previewVoice;
      this.previewVoice = null;
      this.fadeOutAndDispose(ctx, prev, 0.18);
      if (this.activeVoice) {
        const now = ctx.currentTime;
        this.activeVoice.gain.gain.cancelScheduledValues(now);
        this.activeVoice.gain.gain.setTargetAtTime(0.55, now, 0.2);
      }
      this.onPreviewEnded?.(null);
    }
  }

  dispose() {
    this.stopPreview();
    this.stopMain(0.05);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
    this.unlocked = false;
  }

  private fadeOutAndDispose(ctx: AudioContext, voice: ActiveVoice, sec: number) {
    try {
      const now = ctx.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.linearRampToValueAtTime(0.0001, now + sec);
    } catch {
      // ignore closed context
    }
    window.setTimeout(() => {
      voice.cleanup();
      if (voice.objectUrl) URL.revokeObjectURL(voice.objectUrl);
    }, Math.max(80, Math.round(sec * 1000) + 80));
  }

  private async createVoice(
    ctx: AudioContext,
    dest: AudioNode,
    track: BackgroundAudioTrack,
    isPreview: boolean,
  ): Promise<ActiveVoice | null> {
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(dest);

    if (track.sourceType === "uploaded") {
      const blob = await getAudioBlob(track.id);
      if (!blob) {
        gain.disconnect();
        return null;
      }
      const objectUrl = URL.createObjectURL(blob);
      const audioEl = new Audio(objectUrl);
      audioEl.crossOrigin = "anonymous";
      audioEl.loop = isPreview ? false : track.loop;
      audioEl.preload = "auto";
      if (isPreview) {
        audioEl.onended = () => {
          this.previewVoice = null;
          gain.disconnect();
          URL.revokeObjectURL(objectUrl);
          this.onPreviewEnded?.(null);
        };
      }
      const mediaNode = ctx.createMediaElementSource(audioEl);
      mediaNode.connect(gain);
      await audioEl.play().catch(() => {});

      return {
        trackId: track.id,
        gain,
        objectUrl,
        cleanup: () => {
          audioEl.pause();
          audioEl.src = "";
          try {
            mediaNode.disconnect();
            gain.disconnect();
          } catch {
            // ignore
          }
        },
      };
    }

    // Built-in procedural authentic ambient synthesis
    const key: BuiltinAudioKey = track.builtinKey ?? "chant-soft";
    const stopSynth = this.buildProceduralSynth(ctx, gain, key);
    return {
      trackId: track.id,
      gain,
      cleanup: () => {
        stopSynth();
        try {
          gain.disconnect();
        } catch {
          // ignore
        }
      },
    };
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-ish noise
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private buildProceduralSynth(
    ctx: AudioContext,
    out: GainNode,
    key: BuiltinAudioKey,
  ): () => void {
    const nodes: AudioNode[] = [];
    const oscs: OscillatorNode[] = [];
    const srcs: AudioBufferSourceNode[] = [];
    const timers: number[] = [];
    let alive = true;

    const addTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!alive) return;
        fn();
      }, ms);
      timers.push(id);
    };

    const makeLoopedNoise = (filterType: BiquadFilterType, freq: number, q: number, vol: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start();
      srcs.push(src);
      nodes.push(filter, g);
      return { src, filter, gain: g };
    };

    if (key === "chant-soft") {
      // Serene multi-voice monastery chanting harmonic drone with gentle vowel formant swell
      const baseFreqs = [110, 164.81, 220, 277.18]; // A2, E3, A3, C#4 gentle warm chant chord
      const formant = ctx.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.value = 390;
      formant.Q.value = 1.1;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 780;
      formant.connect(lp);
      lp.connect(out);
      nodes.push(formant, lp);

      baseFreqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? "triangle" : "sawtooth";
        osc.frequency.value = f + (idx % 2 === 0 ? 0.35 : -0.35);
        const og = ctx.createGain();
        og.gain.value = idx === 0 ? 0.22 : 0.065;
        osc.connect(og);
        og.connect(formant);
        osc.start();
        oscs.push(osc);
        nodes.push(og);
      });

      // Slow breath-like vowel drift simulating distant soft chanting phrases
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(formant.frequency);
      lfo.start();
      oscs.push(lfo);
      nodes.push(lfoGain);

      // Gentle faint temple air underneath
      makeLoopedNoise("lowpass", 280, 0.7, 0.14);

      // Occasional distant gentle bell harmonic shimmer
      const ringChime = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = 440;
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(0.045, now + 0.08);
        og.gain.exponentialRampToValueAtTime(0.0001, now + 6.0);
        o.connect(og);
        og.connect(out);
        o.start(now);
        o.stop(now + 6.2);
        addTimer(ringChime, 13000 + Math.random() * 9000);
      };
      addTimer(ringChime, 4200);
    } else if (key === "woodfish-bell") {
      // Soft courtyard room air
      makeLoopedNoise("lowpass", 240, 0.6, 0.12);

      // Steady tranquil wooden fish (`木鱼`) hollow strikes
      const hitWoodfish = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(270, now + 0.09);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 460;
        bp.Q.value = 2.6;
        osc.connect(bp);
        bp.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.22);
        addTimer(hitWoodfish, 1450 + Math.random() * 220);
      };

      // Resonant bronze bell & singing chime (`钟声/磬声`)
      const hitBell = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        [196, 392, 587.33].forEach((f, i) => {
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.value = f;
          const g = ctx.createGain();
          const peak = i === 0 ? 0.16 : i === 1 ? 0.07 : 0.035;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(peak, now + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, now + (6.5 - i * 1.4));
          o.connect(g);
          g.connect(out);
          o.start(now);
          o.stop(now + 6.8);
        });
        addTimer(hitBell, 11000 + Math.random() * 6000);
      };

      addTimer(hitWoodfish, 600);
      addTimer(hitBell, 2400);
    } else if (key === "courtyard-ambience") {
      const breeze = makeLoopedNoise("lowpass", 420, 0.7, 0.34);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.06;
      const lg = ctx.createGain();
      lg.gain.value = 180;
      lfo.connect(lg);
      lg.connect(breeze.filter.frequency);
      lfo.start();
      oscs.push(lfo);
      nodes.push(lg);
    } else if (key === "rain-eaves") {
      // Soft rain wash on clay tiles + gentle water droplets from temple eaves
      makeLoopedNoise("bandpass", 1150, 0.55, 0.32);
      makeLoopedNoise("lowpass", 340, 0.6, 0.24);

      const drip = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        const f = 920 + Math.random() * 680;
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.055);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055 + Math.random() * 0.04, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.16);
        addTimer(drip, 420 + Math.random() * 1400);
      };
      addTimer(drip, 380);
    } else if (key === "mountain-wind") {
      // Rising & falling pine forest waves (`松涛`)
      const lowWave = makeLoopedNoise("bandpass", 280, 0.85, 0.42);
      const highSigh = makeLoopedNoise("bandpass", 720, 1.2, 0.16);

      const lfo1 = ctx.createOscillator();
      lfo1.frequency.value = 0.075;
      const g1 = ctx.createGain();
      g1.gain.value = 180;
      lfo1.connect(g1);
      g1.connect(lowWave.filter.frequency);
      lfo1.start();

      const lfo2 = ctx.createOscillator();
      lfo2.frequency.value = 0.11;
      const g2 = ctx.createGain();
      g2.gain.value = 260;
      lfo2.connect(g2);
      g2.connect(highSigh.filter.frequency);
      lfo2.start();

      oscs.push(lfo1, lfo2);
      nodes.push(g1, g2);
    } else if (key === "birds-stream") {
      // Babbling mountain brook + gentle distant bird calls + subtle cricket shimmer
      const brook = makeLoopedNoise("bandpass", 880, 1.15, 0.25);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.45;
      const lg = ctx.createGain();
      lg.gain.value = 210;
      lfo.connect(lg);
      lg.connect(brook.filter.frequency);
      lfo.start();
      oscs.push(lfo);
      nodes.push(lg);
      makeLoopedNoise("lowpass", 360, 0.6, 0.15);

      const chirpBird = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const notes = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < notes; i++) {
          const t0 = now + i * 0.16;
          const o = ctx.createOscillator();
          o.type = "sine";
          const startF = 1850 + Math.random() * 650;
          o.frequency.setValueAtTime(startF, t0);
          o.frequency.exponentialRampToValueAtTime(startF * (1.2 + Math.random() * 0.25), t0 + 0.085);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.045, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
          o.connect(g);
          g.connect(out);
          o.start(t0);
          o.stop(t0 + 0.15);
        }
        addTimer(chirpBird, 3200 + Math.random() * 4800);
      };

      const cricket = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        for (let i = 0; i < 3; i++) {
          const t0 = now + i * 0.075;
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.value = 3900;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.014, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
          o.connect(g);
          g.connect(out);
          o.start(t0);
          o.stop(t0 + 0.07);
        }
        addTimer(cricket, 2600 + Math.random() * 3400);
      };

      addTimer(chirpBird, 900);
      addTimer(cricket, 1900);
    } else if (key === "ethereal-meditation") {
      // Luminous pentatonic singing-bowl drone pads (C3-G3-A3-D4-E4)
      const tones = [130.81, 196.0, 220.0, 293.66, 329.63];
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1150;
      lp.connect(out);
      nodes.push(lp);

      tones.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.14 : 0.065;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05 + idx * 0.018;
        const lg = ctx.createGain();
        lg.gain.value = idx === 0 ? 0.04 : 0.025;
        lfo.connect(lg);
        lg.connect(g.gain);
        osc.connect(g);
        g.connect(lp);
        osc.start();
        lfo.start();
        oscs.push(osc, lfo);
        nodes.push(g, lg);
      });
    }

    return () => {
      alive = false;
      timers.forEach((id) => window.clearTimeout(id));
      oscs.forEach((o) => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // ignore
        }
      });
      srcs.forEach((s) => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      });
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      });
    };
  }
}
