import {
  AUDIO_BUILDING_OPTIONS,
  AUDIO_SCENE_RULES,
  type AudioSceneRule,
  type AudioUsageRef,
  type BackgroundAudioPrefs,
  type BackgroundAudioTrack,
} from "./v92AudioTypes";

const TRACKS_STORAGE_KEY = "v92_bg_audio_tracks_v1";
const PREFS_STORAGE_KEY = "v92_bg_audio_prefs_v1";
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
    if (e.key === TRACKS_STORAGE_KEY || e.key === PREFS_STORAGE_KEY) {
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
  if (typeof window === "undefined") return createDefaultTracks();
  try {
    const raw = window.localStorage.getItem(TRACKS_STORAGE_KEY);
    if (!raw) return createDefaultTracks();
    const parsed = JSON.parse(raw) as BackgroundAudioTrack[];
    if (!Array.isArray(parsed) || parsed.length === 0) return createDefaultTracks();
    return [...parsed].sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return createDefaultTracks();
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
): AudioUsageRef[] {
  const refs: AudioUsageRef[] = [];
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
