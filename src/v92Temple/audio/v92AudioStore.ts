import {
  AUDIO_BUILDING_OPTIONS,
  AUDIO_MAJOR_SCENES,
  AUDIO_SCENE_RULES,
  TEMPLE_SFX_META,
  TIME_AUDIO_SLOTS,
  WEATHER_AUDIO_GROUPS,
  type AudioMajorSceneId,
  type AudioSceneRule,
  type AudioUsageRef,
  type BackgroundAudioPrefs,
  type BackgroundAudioTrack,
  type SceneTrackBindings,
  type TempleSfxConfig,
  type TempleSfxId,
  type TempleSfxMap,
  type TimeAudioConfig,
  type TimeAudioSlotId,
  type WeatherAudioConfig,
  type WeatherAudioGroupId,
} from "./v92AudioTypes";

const TRACKS_STORAGE_KEY = "v92_bg_audio_tracks_v1";
const PREFS_STORAGE_KEY = "v92_bg_audio_prefs_v1";
const SCENE_BINDINGS_STORAGE_KEY = "v92_bg_audio_scene_bindings_v1";
const TIME_AUDIO_STORAGE_KEY = "v92_bg_audio_time_bindings_v1";
const WEATHER_AUDIO_STORAGE_KEY = "v92_bg_audio_weather_bindings_v1";
const TEMPLE_SFX_STORAGE_KEY = "v92_temple_sfx_v1";
const IDB_NAME = "yunshang_bg_audio_db";
const IDB_STORE = "blobs";
const IDB_VERSION = 1;

export const DEFAULT_AUDIO_PREFS: BackgroundAudioPrefs = {
  enabled: true,
  autoSwitch: true,
  selectedTrackId: null,
  masterVolume: 0.55,
  fadeEnabled: true,
  muted: false,
  consentGranted: false,
  promptDismissed: false,
};

export function createDefaultTracks(): BackgroundAudioTrack[] {
  const now = Date.now();
  return [
    {
      id: "builtin-chant-soft",
      name: "轻柔诵经声",
      category: "chanting",
      description: "空灵、悠远、轻柔的和声诵经氛围，营造庄严宁静的寺院日常体验。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "chant-soft",
      defaultVolume: 0.62,
      loop: true,
      fadeInSec: 2.0,
      fadeOutSec: 1.8,
      enabled: true,
      sortOrder: 1,
      targetBuildings: ["#03", "#04", "#05W", "#05", "#09"],
      sceneRules: ["temple-daily", "hall-interior"],
      updatedAt: now,
    },
    {
      id: "builtin-woodfish-bell",
      name: "木鱼 · 钟声 · 磬声",
      category: "ritual",
      description: "清澈木鱼叩击与稀疏古铜大钟、引磬余韵，适合晨暮礼敬与殿堂参学。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "woodfish-bell",
      defaultVolume: 0.58,
      loop: true,
      fadeInSec: 1.6,
      fadeOutSec: 1.6,
      enabled: true,
      sortOrder: 2,
      targetBuildings: ["#01", "#02", "#19", "#15"],
      sceneRules: [],
      updatedAt: now,
    },
    {
      id: "builtin-courtyard-ambience",
      name: "寺院环境氛围声",
      category: "ritual",
      description: "山间清朗微风与古刹庭院的微弱空气感，静谧自然不打扰游览。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "courtyard-ambience",
      defaultVolume: 0.52,
      loop: true,
      fadeInSec: 1.8,
      fadeOutSec: 1.8,
      enabled: true,
      sortOrder: 3,
      targetBuildings: [],
      sceneRules: ["courtyard"],
      updatedAt: now,
    },
    {
      id: "builtin-rain-eaves",
      name: "雨声 · 屋檐滴水声",
      category: "nature",
      description: "细雨轻落青瓦与屋檐断续滴水声，进入静修精舍后默认自动切换。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "rain-eaves",
      defaultVolume: 0.6,
      loop: true,
      fadeInSec: 2.2,
      fadeOutSec: 2.0,
      enabled: true,
      sortOrder: 4,
      targetBuildings: ["#28S*"],
      sceneRules: ["retreat-solo"],
      updatedAt: now,
    },
    {
      id: "builtin-mountain-wind",
      name: "山间风声 · 松涛声",
      category: "nature",
      description: "幽谷山风掠过百年松柏的起伏涛声，进入静修禅堂后默认自动切换。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "mountain-wind",
      defaultVolume: 0.56,
      loop: true,
      fadeInSec: 2.4,
      fadeOutSec: 2.0,
      enabled: true,
      sortOrder: 5,
      targetBuildings: ["#28M"],
      sceneRules: ["retreat-group"],
      updatedAt: now,
    },
    {
      id: "builtin-birds-stream",
      name: "鸟鸣 · 虫鸣 · 溪流声",
      category: "nature",
      description: "潺潺山泉溪水配合偶发林间鸟鸣与轻柔虫鸣，宛如置身清凉山林。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "birds-stream",
      defaultVolume: 0.55,
      loop: true,
      fadeInSec: 2.0,
      fadeOutSec: 1.8,
      enabled: true,
      sortOrder: 6,
      targetBuildings: ["#23", "#35"],
      sceneRules: [],
      updatedAt: now,
    },
    {
      id: "builtin-ethereal-meditation",
      name: "空灵冥想音乐",
      category: "meditation",
      description: "五声音阶泛音钵音与柔缓长音铺底，适合深度禅坐与观心放松。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "ethereal-meditation",
      defaultVolume: 0.58,
      loop: true,
      fadeInSec: 2.5,
      fadeOutSec: 2.2,
      enabled: true,
      sortOrder: 7,
      targetBuildings: ["#20", "#13"],
      sceneRules: [],
      updatedAt: now,
    },
    {
      id: "builtin-winter-wind",
      name: "寒风凛冽 · 冬雪呼啸声",
      category: "nature",
      description: "冬日寒风呼啸山谷、卷雪掠檐的凛冽氛围声，下雪天默认自动切换。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "winter-howling-wind",
      defaultVolume: 0.62,
      loop: true,
      fadeInSec: 2.4,
      fadeOutSec: 2.0,
      enabled: true,
      sortOrder: 8,
      targetBuildings: [],
      sceneRules: [],
      updatedAt: now,
    },
    {
      id: "builtin-thunder-rain",
      name: "雷雨交加 · 滂沱骤雨声",
      category: "nature",
      description: "骤雨倾盆拍打青瓦并伴有稀疏远山闷雷，雷雨天默认自动切换。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "thunder-rain",
      defaultVolume: 0.64,
      loop: true,
      fadeInSec: 2.0,
      fadeOutSec: 1.8,
      enabled: true,
      sortOrder: 9,
      targetBuildings: [],
      sceneRules: [],
      updatedAt: now,
    },
    {
      id: "builtin-night-quiet",
      name: "静夜虫鸣 · 古刹夜韵",
      category: "nature",
      description: "夜幕降临后的幽静山风、稀疏远钟与轻柔秋虫低鸣，无鸟鸣声，夜晚默认自动切换。",
      copyright: "系统内置 · 云上梵境合成音源（免费商用）",
      sourceType: "builtin",
      builtinKey: "night-quiet",
      defaultVolume: 0.54,
      loop: true,
      fadeInSec: 2.2,
      fadeOutSec: 2.0,
      enabled: true,
      sortOrder: 10,
      targetBuildings: [],
      sceneRules: [],
      updatedAt: now,
    },
  ];
}

// --- Subscribers ---
type Listener = () => void;
const listeners = new Set<Listener>();

function emitChange() {
  listeners.forEach((fn) => fn());
}

export function subscribeAudioStore(fn: Listener): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === TRACKS_STORAGE_KEY ||
      e.key === PREFS_STORAGE_KEY ||
      e.key === SCENE_BINDINGS_STORAGE_KEY ||
      e.key === TIME_AUDIO_STORAGE_KEY ||
      e.key === WEATHER_AUDIO_STORAGE_KEY ||
      e.key === TEMPLE_SFX_STORAGE_KEY
    ) {
      fn();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

// --- Tracks Persistence ---
export function loadAudioTracks(): BackgroundAudioTrack[] {
  const defaults = createDefaultTracks();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(TRACKS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as BackgroundAudioTrack[];
    if (!Array.isArray(parsed) || parsed.length === 0) return defaults;
    // Ensure newly added built-in tracks appear for returning users without wiping uploads/edits
    const existingIds = new Set(parsed.map((t) => t.id));
    const missingBuiltins = defaults.filter(
      (t) => t.sourceType === "builtin" && !existingIds.has(t.id),
    );
    const merged = missingBuiltins.length > 0 ? [...parsed, ...missingBuiltins] : parsed;
    return [...merged].sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return defaults;
  }
}

export function saveAudioTracks(tracks: BackgroundAudioTrack[]): void {
  if (typeof window === "undefined") return;
  const normalized = [...tracks]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((t, i) => ({ ...t, sortOrder: i + 1 }));
  window.localStorage.setItem(TRACKS_STORAGE_KEY, JSON.stringify(normalized));
  emitChange();
}

// --- User Preferences Persistence ---
export function loadAudioPrefs(): BackgroundAudioPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_AUDIO_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    const parsed = JSON.parse(raw) as Partial<BackgroundAudioPrefs>;
    return {
      ...DEFAULT_AUDIO_PREFS,
      ...parsed,
      masterVolume:
        typeof parsed.masterVolume === "number"
          ? Math.max(0, Math.min(1, parsed.masterVolume))
          : DEFAULT_AUDIO_PREFS.masterVolume,
    };
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(patch: Partial<BackgroundAudioPrefs>): BackgroundAudioPrefs {
  const next: BackgroundAudioPrefs = {
    ...loadAudioPrefs(),
    ...patch,
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  }
  emitChange();
  return next;
}

export function resetAudioPrefs(): BackgroundAudioPrefs {
  const current = loadAudioPrefs();
  const next: BackgroundAudioPrefs = {
    ...DEFAULT_AUDIO_PREFS,
    consentGranted: current.consentGranted,
    promptDismissed: current.promptDismissed,
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  }
  emitChange();
  return next;
}

// --- Usage Tracking (prevents accidental deletion of in-use audio) ---
export function getTrackUsages(
  track: BackgroundAudioTrack,
  prefs: BackgroundAudioPrefs,
  sceneBindings?: SceneTrackBindings,
  weatherConfig?: WeatherAudioConfig,
  timeConfig?: TimeAudioConfig,
): AudioUsageRef[] {
  const refs: AudioUsageRef[] = [];
  if (sceneBindings) {
    for (const scene of AUDIO_MAJOR_SCENES) {
      if (sceneBindings[scene.id] === track.id) {
        refs.push({ kind: "major-scene", label: scene.label });
      }
    }
  }
  if (timeConfig) {
    for (const slot of TIME_AUDIO_SLOTS) {
      if (timeConfig.bindings[slot.id] === track.id) {
        refs.push({ kind: "time-slot", label: slot.label });
      }
    }
  }
  if (weatherConfig) {
    for (const group of WEATHER_AUDIO_GROUPS) {
      if (weatherConfig.bindings[group.id] === track.id) {
        refs.push({ kind: "weather-group", label: group.label });
      }
    }
  }
  for (const bid of track.targetBuildings) {
    const found = AUDIO_BUILDING_OPTIONS.find((b) => b.id === bid);
    refs.push({ kind: "building", label: found ? found.label : bid });
  }
  for (const rule of track.sceneRules) {
    const found = AUDIO_SCENE_RULES.find((r) => r.id === rule);
    refs.push({ kind: "scene", label: found ? found.label : rule });
  }
  if (prefs.selectedTrackId === track.id) {
    refs.push({ kind: "preference", label: "当前用户偏好选定" });
  }
  return refs;
}

// --- 10 Major Temple Audio Scene Bindings ---
export function createDefaultSceneBindings(): SceneTrackBindings {
  const out = {} as SceneTrackBindings;
  for (const s of AUDIO_MAJOR_SCENES) {
    out[s.id] = s.defaultTrackId;
  }
  return out;
}

export function loadSceneBindings(): SceneTrackBindings {
  const defaults = createDefaultSceneBindings();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(SCENE_BINDINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SceneTrackBindings>;
    const merged: SceneTrackBindings = { ...defaults };
    for (const s of AUDIO_MAJOR_SCENES) {
      const val = parsed[s.id];
      if (val === null || typeof val === "string") {
        merged[s.id] = val;
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSceneBindings(bindings: SceneTrackBindings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SCENE_BINDINGS_STORAGE_KEY, JSON.stringify(bindings));
  emitChange();
}

export function resetSceneBindings(): SceneTrackBindings {
  const defaults = createDefaultSceneBindings();
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SCENE_BINDINGS_STORAGE_KEY, JSON.stringify(defaults));
  }
  emitChange();
  return defaults;
}

export function inferMajorSceneFromPlace(placeName: string): AudioMajorSceneId {
  if (!placeName) return "entrance-courtyard";
  if (placeName.includes("天王殿")) return "hall-tianwang";
  if (placeName.includes("大雄宝殿") || placeName.includes("大雄殿")) return "hall-mahavira";
  if (placeName.includes("地藏殿")) return "hall-dizang";
  if (placeName.includes("观音殿")) return "hall-guanyin";
  if (placeName.includes("文殊殿")) return "hall-wenshu";
  if (placeName.includes("普贤殿")) return "hall-puxian";
  if (placeName.includes("通天云径") || placeName.includes("云径")) return "cloud-path";
  if (placeName.includes("云海观景台") || placeName.includes("观景台")) return "summit-deck";
  if (
    placeName.includes("静修") ||
    placeName.includes("崖壁僧房") ||
    placeName.includes("僧房") ||
    placeName.includes("精舍") ||
    placeName.includes("禅堂")
  ) {
    return "retreat-zone";
  }
  return "entrance-courtyard";
}

export function getMajorSceneLabel(sceneId: AudioMajorSceneId): string {
  return AUDIO_MAJOR_SCENES.find((s) => s.id === sceneId)?.label ?? "寺庙入口及整个大院";
}

export function resolveTrackForMajorScene(
  tracks: BackgroundAudioTrack[],
  bindings: SceneTrackBindings,
  sceneId: AudioMajorSceneId,
): BackgroundAudioTrack | null {
  const enabledTracks = [...tracks]
    .filter((t) => t.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (enabledTracks.length === 0) return null;

  const boundId = bindings[sceneId];
  if (boundId === "mute") return null;
  if (boundId) {
    const matched = enabledTracks.find((t) => t.id === boundId);
    if (matched) return matched;
  }

  const sceneMeta = AUDIO_MAJOR_SCENES.find((s) => s.id === sceneId);
  if (sceneMeta) {
    const fallback = enabledTracks.find((t) => t.id === sceneMeta.defaultTrackId);
    if (fallback) return fallback;
  }

  return enabledTracks[0];
}

// --- Climate / Weather-Driven Background Audio Overrides ---
export function createDefaultWeatherAudioConfig(): WeatherAudioConfig {
  const bindings = {} as Record<WeatherAudioGroupId, string | null>;
  for (const g of WEATHER_AUDIO_GROUPS) {
    bindings[g.id] = g.defaultTrackId;
  }
  return {
    enabled: true,
    bindings,
  };
}

export function loadWeatherAudioConfig(): WeatherAudioConfig {
  const defaults = createDefaultWeatherAudioConfig();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(WEATHER_AUDIO_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<WeatherAudioConfig>;
    const bindings: Record<WeatherAudioGroupId, string | null> = { ...defaults.bindings };
    if (parsed.bindings && typeof parsed.bindings === "object") {
      for (const g of WEATHER_AUDIO_GROUPS) {
        const val = parsed.bindings[g.id];
        if (val === null || typeof val === "string") {
          bindings[g.id] = val;
        }
      }
    }
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : defaults.enabled,
      bindings,
    };
  } catch {
    return defaults;
  }
}

export function saveWeatherAudioConfig(config: WeatherAudioConfig): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(WEATHER_AUDIO_STORAGE_KEY, JSON.stringify(config));
  emitChange();
}

export function resetWeatherAudioConfig(): WeatherAudioConfig {
  const defaults = createDefaultWeatherAudioConfig();
  if (typeof window !== "undefined") {
    window.localStorage.setItem(WEATHER_AUDIO_STORAGE_KEY, JSON.stringify(defaults));
  }
  emitChange();
  return defaults;
}

export function inferWeatherAudioGroup(weatherKind: string): WeatherAudioGroupId | null {
  switch (weatherKind) {
    case "clear":
    case "cloudy":
    case "post-rain-clear":
      return "clear";
    case "overcast":
      return "overcast";
    case "light-rain":
    case "moderate-rain":
    case "heavy-rain":
      return "rain";
    case "thunderstorm":
      return "thunderstorm";
    case "light-snow":
    case "moderate-snow":
    case "heavy-snow":
      return "snow";
    case "windy":
      return "windy";
    case "fog":
      return "fog";
    default:
      return null;
  }
}

export function getWeatherAudioGroupLabel(groupId: WeatherAudioGroupId): string {
  return WEATHER_AUDIO_GROUPS.find((g) => g.id === groupId)?.label ?? groupId;
}

export function resolveTrackForWeather(
  tracks: BackgroundAudioTrack[],
  config: WeatherAudioConfig,
  weatherKind: string,
): {
  active: boolean;
  muted: boolean;
  track: BackgroundAudioTrack | null;
  groupId: WeatherAudioGroupId | null;
} {
  if (!config.enabled) {
    return { active: false, muted: false, track: null, groupId: null };
  }
  const groupId = inferWeatherAudioGroup(weatherKind);
  if (!groupId) {
    return { active: false, muted: false, track: null, groupId: null };
  }
  const boundId = config.bindings[groupId];
  if (boundId === null || boundId === undefined || boundId === "") {
    return { active: false, muted: false, track: null, groupId };
  }
  if (boundId === "mute") {
    return { active: true, muted: true, track: null, groupId };
  }
  const matched = tracks.find((t) => t.id === boundId && t.enabled);
  if (matched) {
    return { active: true, muted: false, track: matched, groupId };
  }
  return { active: false, muted: false, track: null, groupId };
}

// --- Time-of-Day Driven Background Audio Overrides (清晨 / 白天 / 黄昏 / 夜晚) ---
export function createDefaultTimeAudioConfig(): TimeAudioConfig {
  const bindings = {} as Record<TimeAudioSlotId, string | null>;
  for (const slot of TIME_AUDIO_SLOTS) {
    bindings[slot.id] = slot.defaultTrackId;
  }
  return {
    enabled: true,
    bindings,
  };
}

export function loadTimeAudioConfig(): TimeAudioConfig {
  const defaults = createDefaultTimeAudioConfig();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(TIME_AUDIO_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TimeAudioConfig>;
    const bindings: Record<TimeAudioSlotId, string | null> = { ...defaults.bindings };
    if (parsed.bindings && typeof parsed.bindings === "object") {
      for (const slot of TIME_AUDIO_SLOTS) {
        const val = parsed.bindings[slot.id];
        if (val === null || typeof val === "string") {
          bindings[slot.id] = val;
        }
      }
    }
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : defaults.enabled,
      bindings,
    };
  } catch {
    return defaults;
  }
}

export function saveTimeAudioConfig(config: TimeAudioConfig): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TIME_AUDIO_STORAGE_KEY, JSON.stringify(config));
  emitChange();
}

export function resetTimeAudioConfig(): TimeAudioConfig {
  const defaults = createDefaultTimeAudioConfig();
  if (typeof window !== "undefined") {
    window.localStorage.setItem(TIME_AUDIO_STORAGE_KEY, JSON.stringify(defaults));
  }
  emitChange();
  return defaults;
}

export function inferTimeAudioSlot(timePhase: string): TimeAudioSlotId {
  switch (timePhase) {
    case "dawn":
      return "dawn";
    case "dusk":
      return "dusk";
    case "night":
      return "night";
    case "morning":
    case "noon":
    case "afternoon":
    default:
      return "day";
  }
}

export function getTimeAudioSlotLabel(slotId: TimeAudioSlotId): string {
  return TIME_AUDIO_SLOTS.find((s) => s.id === slotId)?.label ?? slotId;
}

export function resolveTrackForTime(
  tracks: BackgroundAudioTrack[],
  config: TimeAudioConfig,
  timePhase: string,
): {
  active: boolean;
  muted: boolean;
  track: BackgroundAudioTrack | null;
  slotId: TimeAudioSlotId;
} {
  const slotId = inferTimeAudioSlot(timePhase);
  if (!config.enabled) {
    return { active: false, muted: false, track: null, slotId };
  }
  const boundId = config.bindings[slotId];
  if (boundId === null || boundId === undefined || boundId === "") {
    return { active: false, muted: false, track: null, slotId };
  }
  if (boundId === "mute") {
    return { active: true, muted: true, track: null, slotId };
  }
  const matched = tracks.find((t) => t.id === boundId && t.enabled);
  if (matched) {
    return { active: true, muted: false, track: matched, slotId };
  }
  return { active: false, muted: false, track: null, slotId };
}

// --- Configurable Temple Specific SFX (木鱼声 / 钟声 / 鼓声) ---
export function createDefaultTempleSfxConfigs(): TempleSfxMap {
  const now = Date.now();
  const map = {} as TempleSfxMap;
  for (const m of TEMPLE_SFX_META) {
    map[m.id] = {
      id: m.id,
      label: m.label,
      description: m.description,
      sourceType: "builtin",
      volume: m.defaultVolume,
      updatedAt: now,
    };
  }
  return map;
}

export function isSafeAudioUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function loadTempleSfxConfigs(): TempleSfxMap {
  const defaults = createDefaultTempleSfxConfigs();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(TEMPLE_SFX_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TempleSfxMap>;
    const merged: TempleSfxMap = { ...defaults };
    for (const m of TEMPLE_SFX_META) {
      const entry = parsed[m.id];
      if (entry && typeof entry === "object") {
        merged[m.id] = {
          ...defaults[m.id],
          ...entry,
          id: m.id,
          label: m.label,
          description: m.description,
          volume:
            typeof entry.volume === "number"
              ? Math.max(0, Math.min(1, entry.volume))
              : m.defaultVolume,
        };
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveTempleSfxConfigs(map: TempleSfxMap): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TEMPLE_SFX_STORAGE_KEY, JSON.stringify(map));
  emitChange();
}

export function getTempleSfxConfig(sfxId: TempleSfxId): TempleSfxConfig {
  return loadTempleSfxConfigs()[sfxId];
}

export function resetTempleSfxConfig(sfxId: TempleSfxId): TempleSfxMap {
  const current = loadTempleSfxConfigs();
  const def = createDefaultTempleSfxConfigs()[sfxId];
  const next: TempleSfxMap = { ...current, [sfxId]: def };
  saveTempleSfxConfigs(next);
  return next;
}

// --- Zone & Building Resolution ---
export function inferSceneRuleFromPlace(placeName: string): AudioSceneRule {
  if (!placeName) return "temple-daily";
  if (placeName.includes("静修精舍")) return "retreat-solo";
  if (placeName.includes("静修禅堂")) return "retreat-group";
  if (
    placeName.includes("广场") ||
    placeName.includes("云径") ||
    placeName.includes("牌坊") ||
    placeName.includes("鸟瞰") ||
    placeName.includes("山林") ||
    placeName.includes("塔林") ||
    placeName.includes("观景台") ||
    placeName.includes("丹墀")
  ) {
    return "courtyard";
  }
  if (
    placeName.includes("殿") ||
    placeName.includes("堂") ||
    placeName.includes("阁") ||
    placeName.includes("院") ||
    placeName.includes("寮") ||
    placeName.includes("水榭") ||
    placeName.includes("茶寮")
  ) {
    return "hall-interior";
  }
  return "temple-daily";
}

export function inferBuildingIdFromPlace(placeName: string): string | null {
  if (!placeName) return null;
  if (placeName.includes("静修精舍")) return "#28S*";
  for (const b of AUDIO_BUILDING_OPTIONS) {
    if (b.id !== "#28S*" && placeName.includes(b.label)) {
      return b.id;
    }
  }
  return null;
}

export function resolveTrackForScene(
  tracks: BackgroundAudioTrack[],
  sceneRule: AudioSceneRule,
  buildingId: string | null,
): BackgroundAudioTrack | null {
  const enabledTracks = [...tracks]
    .filter((t) => t.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (enabledTracks.length === 0) return null;

  // 1. Exact building binding match
  if (buildingId) {
    const byBuilding = enabledTracks.find((t) =>
      t.targetBuildings.includes(buildingId),
    );
    if (byBuilding) return byBuilding;
  }

  // 2. Scene rule match
  const byScene = enabledTracks.find((t) => t.sceneRules.includes(sceneRule));
  if (byScene) return byScene;

  // 3. Fallback to temple-daily default
  const byDaily = enabledTracks.find((t) => t.sceneRules.includes("temple-daily"));
  if (byDaily) return byDaily;

  // 4. First enabled chanting track or first enabled track
  return (
    enabledTracks.find((t) => t.category === "chanting") ?? enabledTracks[0]
  );
}

// --- IndexedDB Binary Blob Store for Uploaded MP3/WAV/AAC/OGG ---
function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open error"));
  });
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(blob, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write error"));
  });
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB read error"));
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(trackId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage cleanup errors
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "内置音源";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "循环";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export async function probeAudioDuration(file: File): Promise<number | undefined> {
  if (typeof document === "undefined") return undefined;
  const url = URL.createObjectURL(file);
  try {
    const duration = await new Promise<number | undefined>((resolve) => {
      const el = document.createElement("audio");
      el.preload = "metadata";
      el.onloadedmetadata = () => {
        resolve(Number.isFinite(el.duration) ? el.duration : undefined);
      };
      el.onerror = () => resolve(undefined);
      el.src = url;
    });
    return duration;
  } finally {
    URL.revokeObjectURL(url);
  }
}
