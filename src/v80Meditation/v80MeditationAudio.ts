/**
 * 云上梵境 V8.0.1 静修院独立与大厅联动音频引擎
 *
 * 架构说明：
 * 1. 启动时通过 GET /api/v80/audio-manifest 检查 public/audio/v80/ 实录音轨与木鱼采样是否存在；
 * 2. 若实录音轨存在或用户提供合法外部音频 URL（http/https/站内路径），优先使用 Web Audio API
 *    解码 AudioBuffer 并经由独立 BGM / 木鱼 GainNode 总线实现平滑淡入淡出与交叉渐变；
 * 3. 若当前工作区未挂载任何实录文件（availableCount === 0），诚实回退至「实时声学预览（非实录）」，
 *    绝不伪称合成声场为实录禅音。
 */

export type V80AudioTrackId =
  | "singing-bowl"
  | "mountain-breeze"
  | "night-chant-drone"
  | "silent";

export const V80_AUDIO_TRACK_LABELS: Record<V80AudioTrackId, string> = {
  "singing-bowl": "云山颂钵 · 古寺禅音",
  "mountain-breeze": "松风山泉 · 止观自然",
  "night-chant-drone": "暮钟梵唱 · 沉心禅韵",
  silent: "仅木鱼 / 静默调息",
};

export type V80ManifestTrackInfo = {
  id: string;
  label: string;
  expectedFiles: string[];
  resolvedUrl: string | null;
  available: boolean;
  spec: string;
};

export type V80AudioManifest = {
  ok: boolean;
  directory: string;
  availableCount: number;
  totalSlots: number;
  tracks: V80ManifestTrackInfo[];
  timestamp: number;
};

export type V80AudioSourceMode = "recorded" | "external-url" | "synthetic-preview" | "silent";

export type V80RoomAudioState = {
  roomId: string;
  playing: boolean;
  muted: boolean;
  trackId: V80AudioTrackId;
  bgmVolume: number; // 0..1
  woodfishEnabled: boolean;
  woodfishBpm: number; // 40..120
  woodfishVolume: number; // 0..1
  timerMinutes: number; // 0 = unlimited, 15 | 30 | 45 | 60
  remainingSeconds: number | null;
  externalAudioUrl: string;
  activeSourceMode: V80AudioSourceMode;
  audioError: string | null;
};

export function isValidSafeAudioUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function createDefaultRoomAudioState(
  roomId: string,
  audioMode: "collective" | "independent" | "ambient-only",
): V80RoomAudioState {
  if (audioMode === "collective") {
    return {
      roomId,
      playing: false,
      muted: false,
      trackId: "singing-bowl",
      bgmVolume: 0.45,
      woodfishEnabled: true,
      woodfishBpm: 54,
      woodfishVolume: 0.5,
      timerMinutes: 30,
      remainingSeconds: 30 * 60,
      externalAudioUrl: "",
      activeSourceMode: "synthetic-preview",
      audioError: null,
    };
  }
  return {
    roomId,
    playing: false,
    muted: false,
    trackId: audioMode === "ambient-only" ? "mountain-breeze" : "singing-bowl",
    bgmVolume: 0.4,
    woodfishEnabled: false,
    woodfishBpm: 56,
    woodfishVolume: 0.45,
    timerMinutes: 15,
    remainingSeconds: 15 * 60,
    externalAudioUrl: "",
    activeSourceMode: "synthetic-preview",
    audioError: null,
  };
}

export class V80MeditationAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private woodfishGain: GainNode | null = null;
  private activeOscs: OscillatorNode[] = [];
  private activeBgmBufferSource: AudioBufferSourceNode | null = null;
  private activeBgmChannelGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private woodfishTimerId: number | null = null;
  private countdownTimerId: number | null = null;
  private externalAudioEl: HTMLAudioElement | null = null;
  private externalSourceUrl = "";
  private decodedBufferCache = new Map<string, AudioBuffer>();
  private manifest: V80AudioManifest | null = null;
  private startSequence = 0;

  private roomStates = new Map<string, V80RoomAudioState>();
  private activeRoomId: string | null = null;
  private onChangeListeners = new Set<(state: V80RoomAudioState | null) => void>();
  private onManifestListeners = new Set<(manifest: V80AudioManifest | null) => void>();

  constructor() {
    void this.refreshManifest();
  }

  public async refreshManifest(): Promise<V80AudioManifest | null> {
    if (typeof window === "undefined" || typeof fetch !== "function") return null;
    try {
      const resp = await fetch("/api/v80/audio-manifest", { cache: "no-store" });
      if (!resp.ok) return null;
      const data = (await resp.json()) as V80AudioManifest;
      if (data && data.ok && Array.isArray(data.tracks)) {
        this.manifest = data;
        this.notifyManifest();
        return data;
      }
    } catch {
      // Ignore offline/init fetch failures gracefully
    }
    return null;
  }

  public getManifest(): V80AudioManifest | null {
    return this.manifest;
  }

  public subscribeManifest(listener: (manifest: V80AudioManifest | null) => void): () => void {
    this.onManifestListeners.add(listener);
    listener(this.manifest);
    return () => {
      this.onManifestListeners.delete(listener);
    };
  }

  public subscribe(listener: (state: V80RoomAudioState | null) => void): () => void {
    this.onChangeListeners.add(listener);
    listener(this.getActiveState());
    return () => {
      this.onChangeListeners.delete(listener);
    };
  }

  private notify(): void {
    const st = this.getActiveState();
    for (const fn of this.onChangeListeners) {
      fn(st ? { ...st } : null);
    }
  }

  private notifyManifest(): void {
    for (const fn of this.onManifestListeners) {
      fn(this.manifest);
    }
  }

  public getRoomState(
    roomId: string,
    audioMode: "collective" | "independent" | "ambient-only" = "independent",
  ): V80RoomAudioState {
    let st = this.roomStates.get(roomId);
    if (!st) {
      st = createDefaultRoomAudioState(roomId, audioMode);
      this.roomStates.set(roomId, st);
    }
    return { ...st };
  }

  public getActiveState(): V80RoomAudioState | null {
    if (!this.activeRoomId) return null;
    const st = this.roomStates.get(this.activeRoomId);
    return st ? { ...st } : null;
  }

  public setActiveRoom(
    roomId: string | null,
    audioMode: "collective" | "independent" | "ambient-only" = "independent",
  ): void {
    if (roomId === this.activeRoomId) return;

    this.stopAudioGraph(true);

    if (this.activeRoomId) {
      const prev = this.roomStates.get(this.activeRoomId);
      if (prev) prev.playing = false;
    }

    if (!roomId) {
      this.activeRoomId = null;
      this.notify();
      return;
    }

    this.activeRoomId = roomId;
    if (!this.roomStates.has(roomId)) {
      this.roomStates.set(roomId, createDefaultRoomAudioState(roomId, audioMode));
    }
    this.notify();
  }

  public updateActiveRoom(patch: Partial<Omit<V80RoomAudioState, "roomId">>): void {
    if (!this.activeRoomId) return;
    const prev = this.roomStates.get(this.activeRoomId);
    if (!prev) return;

    const next: V80RoomAudioState = {
      ...prev,
      ...patch,
    };
    if (patch.timerMinutes !== undefined) {
      next.remainingSeconds = patch.timerMinutes > 0 ? patch.timerMinutes * 60 : null;
    }
    if (patch.externalAudioUrl !== undefined || patch.trackId !== undefined) {
      next.audioError = null;
    }
    this.roomStates.set(this.activeRoomId, next);

    const needsRestart =
      patch.playing !== undefined ||
      patch.trackId !== undefined ||
      patch.woodfishEnabled !== undefined ||
      patch.woodfishBpm !== undefined ||
      patch.externalAudioUrl !== undefined;

    if (!next.playing) {
      this.stopAudioGraph(true);
    } else if (needsRestart) {
      void this.startAudioGraph(next);
    } else {
      this.applyLiveVolumes(next);
    }
    this.notify();
  }

  public togglePlay(): void {
    const st = this.getActiveState();
    if (!st) return;
    this.updateActiveRoom({ playing: !st.playing });
  }

  public stopAll(): void {
    this.stopAudioGraph(true);
    if (this.activeRoomId) {
      const st = this.roomStates.get(this.activeRoomId);
      if (st) st.playing = false;
    }
    this.notify();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.woodfishGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.bgmGain.connect(this.masterGain);
      this.woodfishGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.decodedBufferCache.get(url);
    if (cached) return cached;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      this.decodedBufferCache.set(url, buf);
      return buf;
    } catch {
      return null;
    }
  }

  private applyLiveVolumes(st: V80RoomAudioState): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.bgmGain || !this.woodfishGain) return;
    const now = ctx.currentTime;
    const masterTarget = st.muted || !st.playing ? 0.0001 : 1.0;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.14);
    const bgmFactor = st.activeSourceMode === "recorded" ? 0.85 : 0.35;
    this.bgmGain.gain.setTargetAtTime(st.bgmVolume * bgmFactor, now, 0.12);
    this.woodfishGain.gain.setTargetAtTime(st.woodfishVolume * 0.78, now, 0.08);

    if (this.externalAudioEl) {
      this.externalAudioEl.volume = st.muted ? 0 : st.bgmVolume;
      if (st.playing && !st.muted && this.externalAudioEl.paused) {
        void this.externalAudioEl.play().catch(() => {});
      } else if ((!st.playing || st.muted) && !this.externalAudioEl.paused) {
        this.externalAudioEl.pause();
      }
    }
  }

  private clearActiveNodes(): void {
    for (const osc of this.activeOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore stopped oscillator
      }
    }
    this.activeOscs = [];
    if (this.activeBgmBufferSource) {
      try {
        this.activeBgmBufferSource.stop();
        this.activeBgmBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.activeBgmBufferSource = null;
    }
    if (this.activeBgmChannelGain) {
      try {
        this.activeBgmChannelGain.disconnect();
      } catch {
        // ignore
      }
      this.activeBgmChannelGain = null;
    }
    if (this.noiseSource) {
      try {
        this.noiseSource.stop();
        this.noiseSource.disconnect();
      } catch {
        // ignore
      }
      this.noiseSource = null;
    }
    if (this.woodfishTimerId !== null) {
      window.clearInterval(this.woodfishTimerId);
      this.woodfishTimerId = null;
    }
    if (this.countdownTimerId !== null) {
      window.clearInterval(this.countdownTimerId);
      this.countdownTimerId = null;
    }
  }

  private stopAudioGraph(fadeOut: boolean): void {
    this.startSequence += 1;
    if (this.externalAudioEl) {
      this.externalAudioEl.pause();
    }
    if (this.ctx && this.masterGain && fadeOut) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
    this.clearActiveNodes();
  }

  private triggerWoodfishStrike(recordedWoodfishUrl: string | null): void {
    const ctx = this.ctx;
    if (!ctx || !this.woodfishGain) return;

    if (recordedWoodfishUrl) {
      const cached = this.decodedBufferCache.get(recordedWoodfishUrl);
      if (cached) {
        const src = ctx.createBufferSource();
        src.buffer = cached;
        src.connect(this.woodfishGain);
        src.start(ctx.currentTime);
        return;
      }
      void this.loadAudioBuffer(recordedWoodfishUrl);
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(510, now);
    osc.frequency.exponentialRampToValueAtTime(245, now + 0.095);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
    osc.connect(g);
    g.connect(this.woodfishGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private startSyntheticBgmFallback(ctx: AudioContext, trackId: V80AudioTrackId): void {
    if (!this.bgmGain) return;
    if (trackId === "singing-bowl" || trackId === "night-chant-drone") {
      const freqs =
        trackId === "singing-bowl" ? [144, 216, 288, 432] : [108, 162, 216];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = i === 0 ? "sine" : "triangle";
        osc.frequency.value = freqs[i];
        oscGain.gain.value = i === 0 ? 0.22 : 0.08 / (i + 0.5);
        osc.connect(oscGain);
        oscGain.connect(this.bgmGain);
        osc.start();
        this.activeOscs.push(osc);
      }
    } else if (trackId === "mountain-breeze") {
      const bufLen = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + white * 0.04;
        b1 = 0.985 * b1 + white * 0.06;
        data[i] = (b0 + b1) * 0.35;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 340;
      src.connect(filter);
      filter.connect(this.bgmGain);
      src.start();
      this.noiseSource = src;
    }
  }

  private async startAudioGraph(st: V80RoomAudioState): Promise<void> {
    const seq = ++this.startSequence;
    this.clearActiveNodes();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.bgmGain || !this.woodfishGain) return;

    const extUrl = st.externalAudioUrl.trim();
    const recordedTrack = this.manifest?.tracks.find(
      (t) => t.id === st.trackId && t.available && t.resolvedUrl,
    );
    const recordedWoodfish = this.manifest?.tracks.find(
      (t) => t.id === "woodfish-hit" && t.available && t.resolvedUrl,
    );

    if (extUrl.length > 0 && st.trackId !== "silent") {
      if (!isValidSafeAudioUrl(extUrl)) {
        st.activeSourceMode = "synthetic-preview";
        st.audioError = "外部音频地址须为 http(s):// 或站内 /audio/ 路径";
      } else {
        if (!this.externalAudioEl || this.externalSourceUrl !== extUrl) {
          this.externalAudioEl?.pause();
          this.externalAudioEl = new Audio(extUrl);
          this.externalAudioEl.loop = true;
          this.externalSourceUrl = extUrl;
        }
        this.externalAudioEl.volume = st.muted ? 0 : st.bgmVolume;
        st.activeSourceMode = "external-url";
        st.audioError = null;
        void this.externalAudioEl.play().catch(() => {
          st.audioError = "外部音频加载失败，请检查地址跨域或格式";
          this.notify();
        });
      }
    } else if (this.externalAudioEl) {
      this.externalAudioEl.pause();
    }

    if (st.trackId === "silent") {
      st.activeSourceMode = "silent";
    } else if (!extUrl || st.audioError) {
      if (recordedTrack?.resolvedUrl) {
        const buffer = await this.loadAudioBuffer(recordedTrack.resolvedUrl);
        if (seq !== this.startSequence || !st.playing) return;
        if (buffer && this.bgmGain) {
          const chGain = ctx.createGain();
          chGain.gain.setValueAtTime(0.001, ctx.currentTime);
          chGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.35);
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          src.connect(chGain);
          chGain.connect(this.bgmGain);
          src.start(ctx.currentTime);
          this.activeBgmBufferSource = src;
          this.activeBgmChannelGain = chGain;
          st.activeSourceMode = "recorded";
        } else {
          st.activeSourceMode = "synthetic-preview";
          this.startSyntheticBgmFallback(ctx, st.trackId);
        }
      } else {
        st.activeSourceMode = "synthetic-preview";
        this.startSyntheticBgmFallback(ctx, st.trackId);
      }
    }

    if (st.woodfishEnabled) {
      const wfUrl = recordedWoodfish?.resolvedUrl ?? null;
      if (wfUrl) {
        void this.loadAudioBuffer(wfUrl);
      }
      const intervalMs = Math.max(450, Math.round(60000 / Math.max(30, Math.min(120, st.woodfishBpm))));
      this.triggerWoodfishStrike(wfUrl);
      this.woodfishTimerId = window.setInterval(() => {
        const cur = this.getActiveState();
        if (cur?.playing && cur.woodfishEnabled && !cur.muted) {
          this.triggerWoodfishStrike(wfUrl);
        }
      }, intervalMs);
    }

    if (st.timerMinutes > 0) {
      this.countdownTimerId = window.setInterval(() => {
        if (!this.activeRoomId) return;
        const cur = this.roomStates.get(this.activeRoomId);
        if (!cur || !cur.playing || cur.remainingSeconds === null) return;
        const nextRem = Math.max(0, cur.remainingSeconds - 1);
        cur.remainingSeconds = nextRem;
        if (nextRem <= 0) {
          cur.playing = false;
          this.stopAudioGraph(true);
        }
        this.notify();
      }, 1000);
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.setTargetAtTime(st.muted ? 0.0001 : 1.0, now, 0.25);
    const bgmFactor = st.activeSourceMode === "recorded" ? 0.85 : 0.35;
    this.bgmGain.gain.setTargetAtTime(st.bgmVolume * bgmFactor, now, 0.15);
    this.woodfishGain.gain.setTargetAtTime(st.woodfishVolume * 0.78, now, 0.1);
    this.notify();
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.decodedBufferCache.clear();
    this.onChangeListeners.clear();
    this.onManifestListeners.clear();
  }
}
