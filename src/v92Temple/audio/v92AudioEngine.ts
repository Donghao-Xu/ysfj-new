import { getAudioBlob, isSafeAudioUrl } from "./v92AudioStore";
import type {
  BackgroundAudioTrack,
  BuiltinAudioKey,
  TempleSfxConfig,
  TempleSfxId,
} from "./v92AudioTypes";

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
  private activeVoiceTargetGain = 0.55;
  private activeVoiceIsNight = false;
  private isNight = false;
  private transitionSeq = 0;

  setNocturnalMode(isNight: boolean) {
    this.isNight = isNight;
  }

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

  async switchToTrack(track: BackgroundAudioTrack | null, maxFadeSec?: number): Promise<void> {
    const seq = ++this.transitionSeq;
    if (!track || !this.enabled) {
      this.currentTrackId = null;
      this.stopMain(
        this.fadeEnabled ? Math.min(1.2, maxFadeSec ?? 1.2) : 0.05,
      );
      return;
    }
    const needsNocturnalRebuild =
      this.activeVoiceIsNight !== this.isNight &&
      (track.builtinKey === "birds-stream" || track.builtinKey === "courtyard-ambience");
    if (this.currentTrackId === track.id && this.activeVoice && !needsNocturnalRebuild) {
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
    const rawOut = Math.max(0.15, track.fadeOutSec || 1.5);
    const rawIn = Math.max(0.15, track.fadeInSec || 1.5);
    const outSec = this.fadeEnabled
      ? maxFadeSec !== undefined
        ? Math.min(rawOut, maxFadeSec)
        : rawOut
      : 0.04;
    const inSec = this.fadeEnabled
      ? maxFadeSec !== undefined
        ? Math.min(rawIn, maxFadeSec)
        : rawIn
      : 0.04;

    const voice = await this.createVoice(ctx, this.masterGain, track, false);
    if (!voice || seq !== this.transitionSeq) {
      voice?.cleanup();
      return;
    }

    // Fade in new voice promptly so entering a new hall/climate feels immediate
    const now = ctx.currentTime;
    const targetGain = Math.max(0, Math.min(1, track.defaultVolume));
    this.activeVoiceTargetGain = targetGain;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(0.0001, now);
    if (this.fadeEnabled && inSec > 0.06) {
      voice.gain.gain.setTargetAtTime(targetGain, now, Math.max(0.06, inSec * 0.35));
    } else {
      voice.gain.gain.linearRampToValueAtTime(targetGain, now + inSec);
    }

    this.activeVoice = voice;
    this.currentTrackId = track.id;
    this.activeVoiceIsNight = this.isNight;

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
        this.activeVoice.gain.gain.setTargetAtTime(this.activeVoiceTargetGain, now, 0.2);
      }
      this.onPreviewEnded?.(null);
    }
  }

  /**
   * Play a configurable temple ritual SFX (木鱼声 / 钟声 / 鼓声).
   * Supports IndexedDB uploaded blobs, validated http(s) or relative URLs,
   * and authentic procedural Web Audio synthesis fallbacks.
   */
  async playTempleSfx(config: TempleSfxConfig, volumeScale = 1): Promise<boolean> {
    const vol = Math.max(0, Math.min(1, config.volume * volumeScale));
    if (vol <= 0.001) return false;

    if (config.sourceType === "uploaded" && config.blobKey) {
      const blob = await getAudioBlob(config.blobKey);
      if (blob) {
        const url = URL.createObjectURL(blob);
        try {
          const audio = new Audio(url);
          audio.volume = vol;
          const cleanup = () => URL.revokeObjectURL(url);
          audio.onended = cleanup;
          audio.onerror = cleanup;
          await audio.play();
          return true;
        } catch {
          URL.revokeObjectURL(url);
          // fall through to builtin synth
        }
      }
    }

    if (config.sourceType === "url" && isSafeAudioUrl(config.audioUrl)) {
      try {
        const audio = new Audio(config.audioUrl!.trim());
        audio.volume = vol;
        await audio.play();
        return true;
      } catch {
        // fall through to builtin synth
      }
    }

    await this.unlock();
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.playBuiltinSfx(ctx, config.id, vol);
    return true;
  }

  private playBuiltinSfx(ctx: AudioContext, sfxId: TempleSfxId, vol: number) {
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = vol;
    out.connect(ctx.destination);

    if (sfxId === "woodfish") {
      // Crisp hollow camphor-wood `木鱼` knock with body resonance + click
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.075);

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(520, now);
      bp.Q.value = 3.2;

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, now);
      bodyGain.gain.linearRampToValueAtTime(0.68, now + 0.006);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

      osc.connect(bp);
      bp.connect(bodyGain);
      bodyGain.connect(out);
      osc.start(now);
      osc.stop(now + 0.22);

      const overtone = ctx.createOscillator();
      overtone.type = "sine";
      overtone.frequency.setValueAtTime(980, now);
      overtone.frequency.exponentialRampToValueAtTime(620, now + 0.045);
      const ovGain = ctx.createGain();
      ovGain.gain.setValueAtTime(0.0001, now);
      ovGain.gain.linearRampToValueAtTime(0.28, now + 0.003);
      ovGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      overtone.connect(ovGain);
      ovGain.connect(out);
      overtone.start(now);
      overtone.stop(now + 0.09);

      window.setTimeout(() => out.disconnect(), 300);
      return;
    }

    if (sfxId === "bell") {
      // Warm resonant bronze temple bell (`大钟`) chord with long tail
      const partials: Array<[number, number, number]> = [
        [130.81, 0.36, 5.4],
        [261.63, 0.22, 4.2],
        [311.13, 0.13, 3.4],
        [392.0, 0.09, 2.9],
        [523.25, 0.055, 2.2],
      ];
      for (const [freq, amp, dur] of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(amp, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + dur + 0.08);
      }
      window.setTimeout(() => out.disconnect(), 5800);
      return;
    }

    // drum (`暮鼓`)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = "sine";
    bodyOsc.frequency.setValueAtTime(118, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(48, now + 0.32);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.68, now + 0.012);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 2.2);

    const cavityOsc = ctx.createOscillator();
    const cavityGain = ctx.createGain();
    cavityOsc.type = "triangle";
    cavityOsc.frequency.setValueAtTime(152, now);
    cavityOsc.frequency.exponentialRampToValueAtTime(74, now + 0.16);
    cavityGain.gain.setValueAtTime(0.0001, now);
    cavityGain.gain.linearRampToValueAtTime(0.24, now + 0.008);
    cavityGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    cavityOsc.connect(cavityGain);
    cavityGain.connect(out);
    cavityOsc.start(now);
    cavityOsc.stop(now + 0.72);

    const bufLen = Math.floor(ctx.sampleRate * 0.08);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(520, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.3, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(out);
    noise.start(now);

    window.setTimeout(() => out.disconnect(), 2600);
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
    const stopSynth = this.buildProceduralSynth(ctx, gain, key, !isPreview && this.isNight);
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
    suppressBirds = false,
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
      // Serene mountain temple courtyard (NOT rain-like white/pink noise):
      // Very quiet warm air, sparse eaves wind-chimes (`檐铎风铃`), occasional distant bell, and gentle bird note
      const air = makeLoopedNoise("lowpass", 190, 0.55, 0.085);
      const airLfo = ctx.createOscillator();
      airLfo.frequency.value = 0.055;
      const airLg = ctx.createGain();
      airLg.gain.value = 65;
      airLfo.connect(airLg);
      airLg.connect(air.filter.frequency);
      airLfo.start();
      oscs.push(airLfo);
      nodes.push(airLg);

      // Subtle warm temple harmonic drone
      const drone = ctx.createOscillator();
      drone.type = "sine";
      drone.frequency.value = 146.83; // D3 gentle warmth
      const droneG = ctx.createGain();
      droneG.gain.value = 0.025;
      drone.connect(droneG);
      droneG.connect(out);
      drone.start();
      oscs.push(drone);
      nodes.push(droneG);

      // Crisp soft bronze eaves wind-chime (`檐铎`)
      const chimeNotes = [587.33, 659.25, 783.99, 880.0, 1046.5];
      const ringEavesChime = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const f = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = "sine";
        o2.type = "triangle";
        o1.frequency.setValueAtTime(f, now);
        o2.frequency.setValueAtTime(f * 2.0, now);
        const g1 = ctx.createGain();
        const g2 = ctx.createGain();
        g1.gain.setValueAtTime(0.0001, now);
        g1.gain.linearRampToValueAtTime(0.09, now + 0.015);
        g1.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
        g2.gain.setValueAtTime(0.0001, now);
        g2.gain.linearRampToValueAtTime(0.025, now + 0.01);
        g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
        o1.connect(g1);
        o2.connect(g2);
        g1.connect(out);
        g2.connect(out);
        o1.start(now);
        o2.start(now);
        o1.stop(now + 4.0);
        o2.stop(now + 2.0);
        addTimer(ringEavesChime, 4800 + Math.random() * 5200);
      };

      // Distant resonant monastery bell
      const ringDistantBell = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        [146.83, 293.66, 440].forEach((f, idx) => {
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.setValueAtTime(f, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.09 : idx === 1 ? 0.045 : 0.02, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + (6.2 - idx * 1.4));
          o.connect(g);
          g.connect(out);
          o.start(now);
          o.stop(now + 6.4);
        });
        addTimer(ringDistantBell, 14000 + Math.random() * 8000);
      };

      // Occasional distant mountain bird note
      const birdNote = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const f0 = 1950 + Math.random() * 500;
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f0, now);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.22, now + 0.09);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.032, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        o.connect(g);
        g.connect(out);
        o.start(now);
        o.stop(now + 0.18);
        addTimer(birdNote, 6500 + Math.random() * 7000);
      };

      addTimer(ringEavesChime, 500);
      addTimer(ringDistantBell, 2800);
      if (!suppressBirds) {
        addTimer(birdNote, 4500);
      }
    } else if (key === "rain-eaves") {
      // Clear rain wash on clay tiles + gentle water droplets from temple eaves
      makeLoopedNoise("bandpass", 1250, 0.5, 0.72);
      makeLoopedNoise("lowpass", 360, 0.65, 0.52);
      makeLoopedNoise("highpass", 2600, 0.7, 0.16);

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
      const lowWave = makeLoopedNoise("bandpass", 280, 0.85, 0.85);
      const highSigh = makeLoopedNoise("bandpass", 720, 1.15, 0.36);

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
    } else if (key === "winter-howling-wind") {
      // Piercing winter blizzard: deep sub-howl + whistling bandpass howl + icy high gust + gust swells
      const subHowl = makeLoopedNoise("lowpass", 210, 0.85, 0.82);
      const whistle = makeLoopedNoise("bandpass", 560, 5.2, 0.62);
      const icyGust = makeLoopedNoise("bandpass", 1500, 1.9, 0.42);
      makeLoopedNoise("highpass", 2500, 0.7, 0.14);

      const lfoSub = ctx.createOscillator();
      lfoSub.frequency.value = 0.065;
      const gSub = ctx.createGain();
      gSub.gain.value = 110;
      lfoSub.connect(gSub);
      gSub.connect(subHowl.filter.frequency);
      lfoSub.start();

      // Howling pitch glide via two slow LFOs
      const lfoHowl1 = ctx.createOscillator();
      lfoHowl1.frequency.value = 0.09;
      const gHowl1 = ctx.createGain();
      gHowl1.gain.value = 210;
      lfoHowl1.connect(gHowl1);
      gHowl1.connect(whistle.filter.frequency);
      lfoHowl1.start();

      const lfoHowl2 = ctx.createOscillator();
      lfoHowl2.frequency.value = 0.145;
      const gHowl2 = ctx.createGain();
      gHowl2.gain.value = 95;
      lfoHowl2.connect(gHowl2);
      gHowl2.connect(whistle.filter.frequency);
      lfoHowl2.start();

      // Sweeping icy upper wind
      const lfoIce = ctx.createOscillator();
      lfoIce.frequency.value = 0.12;
      const gIce = ctx.createGain();
      gIce.gain.value = 520;
      lfoIce.connect(gIce);
      gIce.connect(icyGust.filter.frequency);
      lfoIce.start();

      oscs.push(lfoSub, lfoHowl1, lfoHowl2, lfoIce);
      nodes.push(gSub, gHowl1, gHowl2, gIce);

      // Periodic stronger blizzard gusts
      const triggerGust = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const peak = 0.88 + Math.random() * 0.26;
        const rise = 1.4 + Math.random() * 1.1;
        const fall = 2.2 + Math.random() * 1.8;
        whistle.gain.gain.cancelScheduledValues(now);
        whistle.gain.gain.setValueAtTime(Math.max(0.28, whistle.gain.gain.value), now);
        whistle.gain.gain.linearRampToValueAtTime(peak, now + rise);
        whistle.gain.gain.linearRampToValueAtTime(0.42, now + rise + fall);

        icyGust.gain.gain.cancelScheduledValues(now);
        icyGust.gain.gain.setValueAtTime(Math.max(0.18, icyGust.gain.gain.value), now);
        icyGust.gain.gain.linearRampToValueAtTime(0.58 + Math.random() * 0.16, now + rise);
        icyGust.gain.gain.linearRampToValueAtTime(0.26, now + rise + fall);

        addTimer(triggerGust, 6200 + Math.random() * 5200);
      };
      addTimer(triggerGust, 800);
    } else if (key === "thunder-rain") {
      // Heavy downpour wash + sharper droplet spray + periodic rolling distant thunder
      makeLoopedNoise("bandpass", 1250, 0.45, 0.88);
      makeLoopedNoise("lowpass", 380, 0.65, 0.68);
      makeLoopedNoise("bandpass", 2800, 0.7, 0.32);

      const triggerThunder = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const dur = 3.8 + Math.random() * 2.0;

        // Filtered rumble noise burst
        const rSrc = ctx.createBufferSource();
        rSrc.buffer = this.getNoiseBuffer(ctx);
        rSrc.loop = true;
        const rLp = ctx.createBiquadFilter();
        rLp.type = "lowpass";
        rLp.frequency.setValueAtTime(160, now);
        rLp.frequency.exponentialRampToValueAtTime(75, now + dur);
        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(0.0001, now);
        rGain.gain.linearRampToValueAtTime(0.58 + Math.random() * 0.16, now + 0.18);
        rGain.gain.exponentialRampToValueAtTime(0.18, now + dur * 0.45);
        rGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        rSrc.connect(rLp);
        rLp.connect(rGain);
        rGain.connect(out);
        rSrc.start(now);
        rSrc.stop(now + dur + 0.1);

        // Deep distant thunder sub-boom
        const boom = ctx.createOscillator();
        boom.type = "sine";
        boom.frequency.setValueAtTime(72, now);
        boom.frequency.exponentialRampToValueAtTime(36, now + dur * 0.65);
        const bGain = ctx.createGain();
        bGain.gain.setValueAtTime(0.0001, now);
        bGain.gain.linearRampToValueAtTime(0.18, now + 0.12);
        bGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.72);
        boom.connect(bGain);
        bGain.connect(out);
        boom.start(now);
        boom.stop(now + dur * 0.8);

        addTimer(triggerThunder, 8000 + Math.random() * 8000);
      };
      addTimer(triggerThunder, 1400);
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

      if (!suppressBirds) {
        addTimer(chirpBird, 900);
      }
      addTimer(cricket, 1900);
    } else if (key === "night-quiet") {
      // Tranquil nocturnal monastery ambience (ZERO bird calls):
      // Soft hushed night mountain air, gentle low harmonic resonance, sparse distant bell & autumn crickets
      const nightAir = makeLoopedNoise("lowpass", 240, 0.55, 0.14);
      const airLfo = ctx.createOscillator();
      airLfo.frequency.value = 0.045;
      const airLg = ctx.createGain();
      airLg.gain.value = 55;
      airLfo.connect(airLg);
      airLg.connect(nightAir.filter.frequency);
      airLfo.start();
      oscs.push(airLfo);
      nodes.push(airLg);

      // Subtle quiet warm night drone
      const drone = ctx.createOscillator();
      drone.type = "sine";
      drone.frequency.value = 110; // A2 calm deep serenity
      const droneG = ctx.createGain();
      droneG.gain.value = 0.032;
      drone.connect(droneG);
      droneG.connect(out);
      drone.start();
      oscs.push(drone);
      nodes.push(droneG);

      // Gentle rhythmic nocturnal crickets (`夜虫轻鸣`)
      const chirpCricket = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        const pulses = 2 + Math.floor(Math.random() * 3);
        const pitch = 3650 + Math.random() * 520;
        for (let i = 0; i < pulses; i++) {
          const t0 = now + i * 0.085;
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.value = pitch;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.009, t0 + 0.016);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);
          o.connect(g);
          g.connect(out);
          o.start(t0);
          o.stop(t0 + 0.078);
        }
        addTimer(chirpCricket, 2200 + Math.random() * 3200);
      };

      // Very sparse distant night bronze bell (`夜半钟声`)
      const ringNightBell = () => {
        if (!alive) return;
        const now = ctx.currentTime;
        [130.81, 261.63, 392.0].forEach((f, idx) => {
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.setValueAtTime(f, now);
          const g = ctx.createGain();
          const peak = idx === 0 ? 0.07 : idx === 1 ? 0.035 : 0.016;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(peak, now + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, now + (6.8 - idx * 1.4));
          o.connect(g);
          g.connect(out);
          o.start(now);
          o.stop(now + 7.1);
        });
        addTimer(ringNightBell, 16000 + Math.random() * 9000);
      };

      addTimer(chirpCricket, 600);
      addTimer(ringNightBell, 3600);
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
