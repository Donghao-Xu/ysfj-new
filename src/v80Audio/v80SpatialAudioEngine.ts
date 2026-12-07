import {
  getWeatherRainIntensity,
  getWeatherWindStrength,
  type V80SeasonKind,
  type V80TimePhase,
  type V80WeatherKind,
} from "@/v80Environment/v80EnvironmentTypes";
import type { V80AudioManifestResponse } from "@/v80Audio/v80AudioRegistry";

export type V80AudioMixerState = {
  muted: boolean;
  master: number; // 0..1
  weather: number; // 0..1
  rain: number; // 0..1
  wind: number; // 0..1
  thunder: number; // 0..1
  nature: number; // 0..1
  woodfish: number; // 0..1
  meditationMusic: number; // 0..1
  bell: number; // 0..1
};

export const DEFAULT_V80_MIXER_STATE: V80AudioMixerState = {
  muted: false,
  master: 0.85,
  weather: 0.8,
  rain: 0.78,
  wind: 0.72,
  thunder: 0.85,
  nature: 0.75,
  woodfish: 0.7,
  meditationMusic: 0.65,
  bell: 0.9,
};

const MIXER_STORAGE_KEY = "v80-spatial-audio-mixer-v1";

function loadStoredMixer(): V80AudioMixerState {
  if (typeof window === "undefined") return { ...DEFAULT_V80_MIXER_STATE };
  try {
    const raw = window.localStorage.getItem(MIXER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_V80_MIXER_STATE };
    const parsed = JSON.parse(raw) as Partial<V80AudioMixerState>;
    const clamp = (v: unknown, fb: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fb;
    return {
      muted: Boolean(parsed.muted),
      master: clamp(parsed.master, DEFAULT_V80_MIXER_STATE.master),
      weather: clamp(parsed.weather, DEFAULT_V80_MIXER_STATE.weather),
      rain: clamp(parsed.rain, DEFAULT_V80_MIXER_STATE.rain),
      wind: clamp(parsed.wind, DEFAULT_V80_MIXER_STATE.wind),
      thunder: clamp(parsed.thunder, DEFAULT_V80_MIXER_STATE.thunder),
      nature: clamp(parsed.nature, DEFAULT_V80_MIXER_STATE.nature),
      woodfish: clamp(parsed.woodfish, DEFAULT_V80_MIXER_STATE.woodfish),
      meditationMusic: clamp(parsed.meditationMusic, DEFAULT_V80_MIXER_STATE.meditationMusic),
      bell: clamp(parsed.bell, DEFAULT_V80_MIXER_STATE.bell),
    };
  } catch {
    return { ...DEFAULT_V80_MIXER_STATE };
  }
}

export type V80SpatialAudioSampleInput = {
  x: number;
  y: number;
  z: number;
  feetY: number;
  isInsideBuilding: boolean;
  isUnderRoof: boolean;
  weather: V80WeatherKind;
  season: V80SeasonKind;
  timePhase: V80TimePhase;
  nightFactor: number;
};

export type V80SpatialAcousticWeights = {
  indoorAttenuation: number;
  eavesDripWeight: number;
  rainLightWeight: number;
  rainHeavyWeight: number;
  windMountainWeight: number;
  windSummitWeight: number;
  birdsWeight: number;
  insectsWeight: number;
  pineWeight: number;
  bambooWeight: number;
  pondWaterWeight: number;
  bellDistanceMeters: number;
  bellGain: number;
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function computeSpatialAcousticWeights(
  input: V80SpatialAudioSampleInput,
): V80SpatialAcousticWeights {
  const rainAmt = getWeatherRainIntensity(input.weather);
  const windAmt = getWeatherWindStrength(input.weather);
  const isPostRain = input.weather === "post-rain-clear";

  const indoorAttenuation = input.isInsideBuilding ? 0.24 : input.isUnderRoof ? 0.58 : 1.0;

  // Under eaves during or right after rain gets stronger eaves drip weight
  const eavesDripWeight =
    (rainAmt > 0 || isPostRain) && input.isUnderRoof && !input.isInsideBuilding
      ? rainAmt > 0
        ? 0.9
        : 0.45
      : rainAmt > 0.25 && input.isInsideBuilding
        ? 0.32
        : 0;

  const rainLightWeight =
    rainAmt > 0 && rainAmt <= 0.45
      ? rainAmt * 2.2 * indoorAttenuation
      : rainAmt > 0.45
        ? Math.max(0.2, 1.0 - rainAmt) * indoorAttenuation
        : 0;
  const rainHeavyWeight =
    rainAmt > 0.45 ? ((rainAmt - 0.4) / 0.6) * indoorAttenuation : 0;

  const summitFactor = clamp01((input.feetY - 24) / 14);
  const windBase = Math.max(0.14, windAmt) * (input.isInsideBuilding ? 0.22 : 1.0);
  const windMountainWeight = windBase * (1 - summitFactor * 0.55);
  const windSummitWeight = windBase * (0.25 + summitFactor * 0.85);

  // Daytime forest birds (quiet during storms/deep night)
  const calmOutdoor = rainAmt < 0.55 && input.weather !== "heavy-snow";
  const birdsWeight =
    calmOutdoor && input.nightFactor < 0.4
      ? (1 - input.nightFactor * 2.2) *
        (input.season === "winter" ? 0.35 : 0.9) *
        (input.isInsideBuilding ? 0.25 : 1.0)
      : 0;

  // Summer/autumn night insects
  const insectsWeight =
    calmOutdoor &&
    input.nightFactor >= 0.4 &&
    (input.season === "summer" || input.season === "autumn")
      ? clamp01((input.nightFactor - 0.35) / 0.5) *
        0.85 *
        (input.isInsideBuilding ? 0.25 : 1.0)
      : 0;

  // East Bamboo Grove around [11..35, -90..-24]
  const inBambooX = input.x >= 8 && input.x <= 38;
  const inBambooZ = input.z >= -92 && input.z <= -22;
  const bambooDist = inBambooX && inBambooZ
    ? 0
    : Math.hypot(
        Math.max(0, 8 - input.x, input.x - 38),
        Math.max(0, -92 - input.z, input.z + 22),
      );
  const bambooWeight = clamp01(1 - bambooDist / 16) * (0.35 + windAmt * 0.65) * indoorAttenuation;

  // Pine forest along west ridge & mountain climb (z < -68 or x < -14)
  const pineProx =
    input.z < -68 ? clamp01((-68 - input.z) / 30) : input.x < -14 ? clamp01((-14 - input.x) / 14) : 0;
  const pineWeight = pineProx * (0.3 + windAmt * 0.7) * indoorAttenuation;

  // Northeast Lotus Pond [21.5, -29.5]
  const pondDist = Math.hypot(input.x - 21.5, input.z + 29.5);
  const pondWaterWeight = clamp01(1 - pondDist / 20) * (input.isInsideBuilding ? 0.3 : 1.0);

  // Bell inverse-distance attenuation relative to #12 东钟楼 [9.2, 0.36, 36.5]
  const bellDistanceMeters = Math.hypot(input.x - 9.2, input.z - 36.5);
  const bellGain = 1 / (1 + bellDistanceMeters / 28);

  return {
    indoorAttenuation,
    eavesDripWeight: clamp01(eavesDripWeight),
    rainLightWeight: clamp01(rainLightWeight),
    rainHeavyWeight: clamp01(rainHeavyWeight),
    windMountainWeight: clamp01(windMountainWeight),
    windSummitWeight: clamp01(windSummitWeight),
    birdsWeight: clamp01(birdsWeight),
    insectsWeight: clamp01(insectsWeight),
    pineWeight: clamp01(pineWeight),
    bambooWeight: clamp01(bambooWeight),
    pondWaterWeight: clamp01(pondWaterWeight),
    bellDistanceMeters,
    bellGain,
  };
}

type ActiveLoopHandle = {
  source: AudioBufferSourceNode;
  gain: GainNode;
};

/**
 * 全景实录空间音频引擎（绝对零合成音 / 零振荡器 / 零白噪声伪装）
 * - 仅在 /api/v80/audio-manifest 检测到的真实录音文件存在时解码播放；
 * - 缺失实录音轨保持完全静默，并如实向用户界面报告「需要用户提供录音」。
 */
export class V80SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outdoorFilter: BiquadFilterNode | null = null;
  private mixerState: V80AudioMixerState = loadStoredMixer();
  private manifest: V80AudioManifestResponse | null = null;
  private decodedCache = new Map<string, AudioBuffer>();
  private loadingUrls = new Set<string>();
  private loopHandles = new Map<string, ActiveLoopHandle>();
  private pendingTimeouts = new Set<number>();
  private lastWeights: V80SpatialAcousticWeights = computeSpatialAcousticWeights({
    x: 0,
    y: 1.62,
    z: 76,
    feetY: 0,
    isInsideBuilding: false,
    isUnderRoof: false,
    weather: "clear",
    season: "spring",
    timePhase: "morning",
    nightFactor: 0,
  });

  private mixerListeners = new Set<(state: V80AudioMixerState) => void>();
  private manifestListeners = new Set<(manifest: V80AudioManifestResponse | null) => void>();
  private disposed = false;

  constructor() {
    void this.refreshManifest();
  }

  public async refreshManifest(): Promise<V80AudioManifestResponse | null> {
    if (typeof window === "undefined" || typeof fetch !== "function") return null;
    try {
      const resp = await fetch("/api/v80/audio-manifest", { cache: "no-store" });
      if (!resp.ok || this.disposed) return null;
      const data = (await resp.json()) as V80AudioManifestResponse;
      if (data && data.ok && Array.isArray(data.tracks)) {
        this.manifest = data;
        for (const fn of this.manifestListeners) {
          fn(this.manifest);
        }
        return data;
      }
    } catch {
      // ignore offline init failure
    }
    return null;
  }

  public getManifest(): V80AudioManifestResponse | null {
    return this.manifest;
  }

  public getMixerState(): V80AudioMixerState {
    return { ...this.mixerState };
  }

  public getLastWeights(): V80SpatialAcousticWeights {
    return this.lastWeights;
  }

  public subscribeMixer(fn: (state: V80AudioMixerState) => void): () => void {
    this.mixerListeners.add(fn);
    fn(this.getMixerState());
    return () => {
      this.mixerListeners.delete(fn);
    };
  }

  public subscribeManifest(fn: (manifest: V80AudioManifestResponse | null) => void): () => void {
    this.manifestListeners.add(fn);
    fn(this.manifest);
    return () => {
      this.manifestListeners.delete(fn);
    };
  }

  public updateMixer(patch: Partial<V80AudioMixerState>): void {
    this.mixerState = {
      ...this.mixerState,
      ...patch,
    };
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(MIXER_STORAGE_KEY, JSON.stringify(this.mixerState));
      } catch {
        // ignore storage quota
      }
    }
    this.applyMasterGain();
    for (const fn of this.mixerListeners) {
      fn(this.getMixerState());
    }
  }

  public unlockFromUserGesture(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.outdoorFilter = this.ctx.createBiquadFilter();
      this.outdoorFilter.type = "lowpass";
      this.outdoorFilter.frequency.value = 18000;
      this.outdoorFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyMasterGain();
    }
    return this.ctx;
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.mixerState.muted ? 0 : this.mixerState.master;
    this.masterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  private getSlotUrl(slotId: string): string | null {
    const slot = this.manifest?.tracks.find((t) => t.id === slotId);
    if (!slot || !slot.available || !slot.resolvedUrl) return null;
    return slot.resolvedUrl;
  }

  private ensureDecodedSlot(url: string): AudioBuffer | null {
    const cached = this.decodedCache.get(url);
    if (cached) return cached;
    if (this.loadingUrls.has(url)) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;

    this.loadingUrls.add(url);
    void fetch(url)
      .then((resp) => (resp.ok ? resp.arrayBuffer() : null))
      .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded && !this.disposed) {
          this.decodedCache.set(url, decoded);
        }
      })
      .catch(() => {
        // Real recording unavailable or corrupt — remain cleanly silent
      })
      .finally(() => {
        this.loadingUrls.delete(url);
      });
    return null;
  }

  private setLoopSlotGain(slotId: string, targetGain: number): void {
    const url = this.getSlotUrl(slotId);
    if (!url || targetGain <= 0.005) {
      const existing = this.loopHandles.get(slotId);
      if (existing && this.ctx) {
        existing.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.22);
      }
      return;
    }

    const buffer = this.ensureDecodedSlot(url);
    const ctx = this.ctx;
    if (!buffer || !ctx || !this.outdoorFilter || ctx.state !== "running") return;

    let handle = this.loopHandles.get(slotId);
    if (!handle) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(this.outdoorFilter);
      source.start(ctx.currentTime);
      handle = { source, gain };
      this.loopHandles.set(slotId, handle);
    }
    handle.gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.22);
  }

  public updateSpatialEnvironment(input: V80SpatialAudioSampleInput): void {
    const w = computeSpatialAcousticWeights(input);
    this.lastWeights = w;

    if (!this.manifest || this.manifest.availableCount === 0) {
      // Zero real recordings loaded on server -> remain strictly silent
      return;
    }

    const ctx = this.ctx;
    if (ctx && this.outdoorFilter) {
      const targetCutoff = input.isInsideBuilding ? 680 : input.isUnderRoof ? 4200 : 18000;
      this.outdoorFilter.frequency.setTargetAtTime(targetCutoff, ctx.currentTime, 0.16);
    }

    const weatherMul = this.mixerState.weather;
    const rainMul = weatherMul * this.mixerState.rain;
    const windMul = weatherMul * this.mixerState.wind;
    const natureMul = this.mixerState.nature;

    this.setLoopSlotGain("rain-light", w.rainLightWeight * rainMul);
    this.setLoopSlotGain("rain-heavy", w.rainHeavyWeight * rainMul);
    this.setLoopSlotGain("rain-eaves", w.eavesDripWeight * rainMul);
    this.setLoopSlotGain("wind-mountain", w.windMountainWeight * windMul);
    this.setLoopSlotGain("wind-summit", w.windSummitWeight * windMul);
    this.setLoopSlotGain("nature-birds-day", w.birdsWeight * natureMul);
    this.setLoopSlotGain("nature-insects-night", w.insectsWeight * natureMul);
    this.setLoopSlotGain("nature-pine", w.pineWeight * natureMul);
    this.setLoopSlotGain("nature-bamboo", w.bambooWeight * natureMul);
    this.setLoopSlotGain("nature-water-stream", w.pondWaterWeight * natureMul);
  }

  private playOneShotSlot(slotId: string, volume: number): boolean {
    if (this.disposed || this.mixerState.muted || this.mixerState.master <= 0.005 || volume <= 0.005) {
      return false;
    }
    const url = this.getSlotUrl(slotId);
    if (!url) return false;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const buffer = this.ensureDecodedSlot(url);
    if (!buffer) return false;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, volume));
    src.connect(g);
    g.connect(this.masterGain);
    src.start(ctx.currentTime);
    return true;
  }

  public playBellStrikeAtDistance(distanceMeters: number): boolean {
    const preferredId =
      distanceMeters < 24 ? "bell-near" : distanceMeters < 72 ? "bell-mid" : "bell-far";
    const candidates = [preferredId, "bell-mid", "bell-near", "bell-far"];
    const atten = 1 / (1 + Math.max(0, distanceMeters) / 28);
    const vol = atten * this.mixerState.bell * this.lastWeights.indoorAttenuation;
    for (const id of candidates) {
      if (this.getSlotUrl(id)) {
        return this.playOneShotSlot(id, vol);
      }
    }
    return false;
  }

  public scheduleThunderAtDistance(distanceMeters: number): void {
    if (typeof window === "undefined") return;
    if (!this.getSlotUrl("thunder-roll")) return;
    const delayMs = Math.round((Math.max(80, distanceMeters) / 343) * 1000);
    const tid = window.setTimeout(() => {
      this.pendingTimeouts.delete(tid);
      const atten = Math.max(0.22, 1 - distanceMeters / 2200);
      const vol =
        atten *
        this.mixerState.weather *
        this.mixerState.thunder *
        this.lastWeights.indoorAttenuation;
      this.playOneShotSlot("thunder-roll", vol);
    }, delayMs);
    this.pendingTimeouts.add(tid);
  }

  public dispose(): void {
    this.disposed = true;
    if (typeof window !== "undefined") {
      for (const tid of this.pendingTimeouts) {
        window.clearTimeout(tid);
      }
    }
    this.pendingTimeouts.clear();
    for (const h of this.loopHandles.values()) {
      try {
        h.source.stop();
        h.source.disconnect();
        h.gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.loopHandles.clear();
    this.decodedCache.clear();
    this.mixerListeners.clear();
    this.manifestListeners.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
