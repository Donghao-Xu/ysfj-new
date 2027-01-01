import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ArrowUpFromLine,
  Award,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Compass,
  Crown,
  Disc,
  DoorClosed,
  DoorOpen,
  Eye,
  Flame,
  Flower2,
  Hand,
  Lock,
  MapPin,
  Moon,
  Mountain,
  MousePointerClick,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  User,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import { V74_WALKER_SPEC } from "@/v74Temple/v74BaselineData";
import { V74_WIND_UNIFORMS } from "@/v74Temple/v74TreePrototypes";
const V80PrayerPlaqueModal = lazy(() =>
  import("@/v80Wishes/V80PrayerPlaqueModal").then((m) => ({
    default: m.V80PrayerPlaqueModal,
  })),
);
const V80EnvironmentPanel = lazy(() =>
  import("@/v80Environment/V80EnvironmentPanel").then((m) => ({
    default: m.V80EnvironmentPanel,
  })),
);
import {
  V80_ALL_SEASONS,
  V80_ALL_WEATHERS,
  V80_WEATHER_LABELS,
  createDefaultV80EnvironmentState,
  getWeatherWindStrength,
  type V80EnvironmentState,
  type V80SeasonKind,
  type V80WeatherKind,
} from "@/v80Environment/v80EnvironmentTypes";
import {
  computeAtmosphereVisualParams,
  computeV80SolarSnapshot,
  type V80SolarSnapshot,
} from "@/v80Environment/v80SolarAstronomy";
import { V92WeatherFXManager, type ShelterRect } from "../world/v92WeatherFX";
import {
  buildLocalEnvironmentState,
  detectUserLocationByIp,
  fetchLiveWeatherForCoords,
  isValidTimezone,
  loadStoredLocalEnv,
  LOCAL_WEATHER_REFRESH_INTERVAL_MS,
  saveStoredLocalEnv,
  shouldRefreshWeather,
  type DetectedUserLocation,
} from "../world/v92LocalWeatherSync";
import { loadV92ConstructionBundle } from "../data/errataDataLoader";
import { createV92MaterialLibrary } from "../world/v92Materials";
import { buildV92Terrain } from "../world/v92TerrainBuilder";
import { buildV92Roads } from "../world/v92RoadBuilder";
import { buildV92Buildings } from "../world/v92BuildingBuilder";
import { createV92DoorSystem, type V92NearbyDoor } from "../world/v92DoorSystem";
import { createV92WalkSystem } from "../world/v92WalkSystem";
import {
  createV92InteractionSystem,
  type V92NearbyStation,
} from "../world/v92Interactions";
import { createV92IncenseRig } from "../world/v92IncenseRig";
import {
  createV92FortuneSystem,
  type V92FortuneDrawRecord,
  type V92FortuneNearby,
} from "../world/v92FortuneSystem";
import {
  createV92TempleMonkNpcs,
  type ExtraHallMonkAnchor,
} from "../world/v92TempleMonkNpcs";
import {
  buildV92PrayerPlaques,
  type V92NearbyWishRack,
} from "../world/v92PrayerPlaques";
import {
  V93_SUMMIT_CENTER_X,
  V93_SUMMIT_CENTER_Z,
} from "../data/v93ExpandedMasterplan";
import {
  createV92GhostPresence,
  type V92GhostPosture,
} from "../presence/v92GhostPresence";
import { auth } from "@/lib/firebase";
import {
  claimSoloRetreatRoom,
  formatCountdownMMSS,
  getMeditationModeLabel,
  getSoloRoomByBuilding,
  getSoloRoomByDoor,
  getSoloRoomById,
  isRoomEffectivelyOccupied,
  releaseSoloRetreatRoom,
  RETREAT_DURATION_OPTIONS,
  subscribeRetreatRooms,
  type RetreatDurationMinutes,
  type RetreatRoomLiveState,
} from "../presence/v92RetreatRooms";
import type { V92SeatSpot, V92ZoneNameBounds } from "../world/v92WorldTypes";
import { V92TempleAudioEngine } from "../audio/v92AudioEngine";
import {
  getMajorSceneLabel,
  getTempleSfxConfig,
  getTimeAudioSlotLabel,
  inferMajorSceneFromPlace,
  inferSceneRuleFromPlace,
  inferTimeAudioSlot,
  loadAudioPrefs,
  loadAudioTracks,
  loadSceneBindings,
  loadTimeAudioConfig,
  loadWeatherAudioConfig,
  resetAudioPrefs,
  resolveTrackForMajorScene,
  resolveTrackForTime,
  resolveTrackForWeather,
  saveAudioPrefs,
  subscribeAudioStore,
} from "../audio/v92AudioStore";
import type {
  BackgroundAudioPrefs,
  BackgroundAudioTrack,
  SceneTrackBindings,
  TimeAudioConfig,
  WeatherAudioConfig,
} from "../audio/v92AudioTypes";
const V92AudioControlPanel = lazy(() =>
  import("./V92AudioControlPanel").then((m) => ({
    default: m.V92AudioControlPanel,
  })),
);
const V92AudioAdminPanel = lazy(() =>
  import("./V92AudioAdminPanel").then((m) => ({
    default: m.V92AudioAdminPanel,
  })),
);
const V92DigitalSutraModal = lazy(() =>
  import("./V92DigitalSutraModal").then((m) => ({
    default: m.V92DigitalSutraModal,
  })),
);
const V92SutraAdminPanel = lazy(() =>
  import("./V92SutraAdminPanel").then((m) => ({
    default: m.V92SutraAdminPanel,
  })),
);
const V92AuthEntryModal = lazy(() =>
  import("./V92AuthEntryModal").then((m) => ({
    default: m.V92AuthEntryModal,
  })),
);
const V92MeritCenterModal = lazy(() =>
  import("./V92MeritCenterModal").then((m) => ({
    default: m.V92MeritCenterModal,
  })),
);
import { loadSutras, subscribeSutraStore } from "../sutra/v92SutraStore";
import { V92TouchJoystick, type TouchMoveVector } from "./V92TouchJoystick";
import { SUTRA_SHELVES, type DigitalSutraRecord, type SutraShelfId } from "../sutra/v92SutraTypes";
import { hasPermission, resolveCurrentActor } from "../rbac/v92RbacStore";
import { V93_HALL19_Z } from "../data/v93ExpandedMasterplan";
import { useAppState } from "@/context/AppContext";
import {
  canUserEnterCliffRoom,
  getAcceptedCliffDoorIdsForUser,
  isVerifiedMember,
  loadLocalCliffRooms,
  loadLocalMeritForest,
  loadLocalMeritProfile,
  recordPracticeEvent,
  subscribeMeritStore,
  syncCliffRoomsFromCloud,
  syncMeritConfigFromCloud,
  syncMeritForestFromCloud,
  syncMyIncomingCliffInvites,
  syncMyMeritProfileFromCloud,
  syncRoomInvitesForOwner,
} from "../merit/v92MeritStore";
import {
  buildV92MeritWorld,
  MERIT_FOREST_CENTER_X,
  MERIT_FOREST_CENTER_Z,
  type NearbyCliffDoor,
  type V92MeritWorldHandle,
} from "../world/v92MeritWorldBuilder";

type TimePreset = "dawn" | "noon" | "dusk" | "night";

const V92_NORMAL_WALK_SPEED_MPS = 2.8;
const V92_FAST_WALK_SPEED_MPS = 5.6;

interface Landmark {
  id: string;
  label: string;
  x: number;
  z: number;
  yawDeg: number; // 0 = facing north (-Z) in first-person
  refY?: number;
}

const LANDMARKS: Landmark[] = [
  { id: "gate", label: "南麓牌坊", x: 0, z: 272, yawDeg: 0 },
  { id: "shanmen", label: "山门殿", x: 0, z: 187, yawDeg: 0 },
  { id: "tianwang", label: "天王殿", x: 0, z: 112, yawDeg: 0 },
  { id: "tianwangIn", label: "天王殿内", x: 0, z: 101.5, yawDeg: 0 },
  { id: "daxiong", label: "大雄宝殿", x: 0, z: 12, yawDeg: 0 },
  { id: "daxiongIn", label: "大雄宝殿内", x: 0, z: -10.5, yawDeg: 0 },
  { id: "fortune", label: "灵签案", x: 21.2, z: -10.6, yawDeg: 0 },
  { id: "guanyin", label: "观音殿", x: 64, z: -16, yawDeg: -90 },
  { id: "wishes", label: "祈愿亭", x: 84, z: -36.5, yawDeg: 0 },
  { id: "wenshu", label: "文殊殿", x: -64, z: -16, yawDeg: 90 },
  { id: "dizang", label: "地藏殿", x: -64, z: -76.0, yawDeg: 90 },
  { id: "fangzhang", label: "方丈禅院", x: -198, z: -76, yawDeg: 90 },
  { id: "jietang", label: "戒堂", x: -198, z: -112, yawDeg: 90 },
  { id: "bell", label: "钟楼", x: 76, z: 134, yawDeg: -90 },
  { id: "fatang", label: "法堂", x: 0, z: -56.0, yawDeg: 0 },
  { id: "sutra", label: "藏经阁", x: 0, z: -96.0, yawDeg: 0 },
  { id: "sutra2f", label: "藏经阁二楼", x: -3.6, z: -108.5, yawDeg: 0, refY: 15.63 },
  { id: "rearGate", label: "后山门", x: 0, z: -136.5, yawDeg: 0 },
  { id: "pagoda", label: "塔林", x: 0, z: -156, yawDeg: 0 },
  { id: "pond", label: "莲池水榭", x: 176, z: -52, yawDeg: -90 },
  { id: "teahouse", label: "莲苑茶寮", x: 248, z: -72, yawDeg: -90 },
  { id: "meditate", label: "静修禅堂", x: 172, z: 44, yawDeg: -90 },
  { id: "retreat", label: "静修精舍", x: 234, z: 28.2, yawDeg: -90 },
  { id: "westCourt", label: "西苑五观院", x: -196, z: -24, yawDeg: 90 },
  { id: "rest", label: "东净房阶", x: 72, z: 202, yawDeg: -90 },
  { id: "vr21", label: "通天云径", x: 0, z: -191.6, yawDeg: 36 },
  { id: "summit", label: "云海观景台", x: 0, z: -277, yawDeg: 0 },
  { id: "cliffRooms", label: "崖壁僧房", x: 76.0, z: -194.5, yawDeg: 0 },
  { id: "meritForest", label: "功德林", x: MERIT_FOREST_CENTER_X, z: MERIT_FOREST_CENTER_Z + 14, yawDeg: 0 },
];

const SKY_PRESETS: Record<
  TimePreset,
  {
    bg: number;
    fog: number;
    fogDensity: number;
    zenith: string;
    horizon: string;
    sunColor: number;
    sunInt: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    exposure: number;
    lanternInt: number;
  }
> = {
  dawn: {
    bg: 0xd9cbb8,
    fog: 0xdccbb4,
    fogDensity: 0.0019,
    zenith: "#4c6c8d",
    horizon: "#e9cca9",
    sunColor: 0xffd2a0,
    sunInt: 2.35,
    sunPos: [140, 92, 120],
    hemiSky: 0xdde5f2,
    hemiGround: 0x5c604e,
    hemiInt: 0.92,
    exposure: 1.0,
    lanternInt: 1.6,
  },
  noon: {
    bg: 0xc2d5e3,
    fog: 0xcad8df,
    fogDensity: 0.0015,
    zenith: "#4f7ba5",
    horizon: "#dce7ed",
    sunColor: 0xfff5e2,
    sunInt: 2.8,
    sunPos: [110, 195, 110],
    hemiSky: 0xe6eff7,
    hemiGround: 0x626b54,
    hemiInt: 1.08,
    exposure: 1.02,
    lanternInt: 0.85,
  },
  dusk: {
    bg: 0x6c6574,
    fog: 0x7b6a72,
    fogDensity: 0.0024,
    zenith: "#24304c",
    horizon: "#cb8e6c",
    sunColor: 0xff9a62,
    sunInt: 1.9,
    sunPos: [-160, 56, 85],
    hemiSky: 0x8b95b3,
    hemiGround: 0x3b3831,
    hemiInt: 0.68,
    exposure: 0.96,
    lanternInt: 2.8,
  },
  night: {
    bg: 0x161c2c,
    fog: 0x1b2236,
    fogDensity: 0.0026,
    zenith: "#0c1324",
    horizon: "#232e4a",
    sunColor: 0xaabfe6,
    sunInt: 0.72,
    sunPos: [-120, 140, -110],
    hemiSky: 0x3b496e,
    hemiGround: 0x16191a,
    hemiInt: 0.36,
    exposure: 0.88,
    lanternInt: 3.6,
  },
};

function hexNumToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, "0")}`;
}

function createSkyDomeTexture(
  zenith: string,
  horizon: string,
  midSky?: string,
  ground?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, zenith);
  if (midSky) grad.addColorStop(0.28, midSky);
  grad.addColorStop(0.48, horizon);
  grad.addColorStop(0.55, horizon);
  grad.addColorStop(1.0, ground || "#3b463d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getWeatherIcon(weather: V80WeatherKind) {
  switch (weather) {
    case "thunderstorm":
      return CloudLightning;
    case "light-rain":
    case "moderate-rain":
    case "heavy-rain":
      return CloudRain;
    case "light-snow":
    case "moderate-snow":
    case "heavy-snow":
      return CloudSnow;
    case "windy":
      return Wind;
    case "fog":
      return CloudFog;
    case "cloudy":
    case "overcast":
    case "post-rain-clear":
      return Cloud;
    default:
      return Sun;
  }
}

const TIME_PRESET_MINUTES: Record<TimePreset, number> = {
  dawn: 6 * 60 + 15,
  noon: 12 * 60 + 15,
  dusk: 18 * 60 + 5,
  night: 21 * 60 + 30,
};

function resolvePresetMinutesForSolar(
  preset: TimePreset,
  solar: Pick<V80SolarSnapshot, "sunriseMinutes" | "sunsetMinutes">,
): number {
  const sr = solar.sunriseMinutes;
  const ss = solar.sunsetMinutes;
  if (!Number.isFinite(sr) || !Number.isFinite(ss) || ss <= sr + 120) {
    return TIME_PRESET_MINUTES[preset];
  }
  const wrap = (m: number) => ((Math.round(m) % 1440) + 1440) % 1440;
  switch (preset) {
    case "dawn":
      return wrap(sr + 22);
    case "noon":
      return wrap((sr + ss) / 2);
    case "dusk":
      return wrap(ss - 22);
    case "night":
      return wrap(ss + 160);
  }
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const info = dbg
    ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
    : String(gl.getParameter(gl.RENDERER));
  return /swiftshader|llvmpipe|software/i.test(info);
}

function resolveZoneName(x: number, z: number, zones: V92ZoneNameBounds[]): string {
  let best: V92ZoneNameBounds | null = null;
  for (const zn of zones) {
    if (x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) {
      if (!best || zn.priority > best.priority) best = zn;
    }
  }
  return best ? best.name : "云上梵境山林";
}

interface ProjectedLabel {
  id: string;
  name: string;
  sx: number;
  sy: number;
  opacity: number;
}

interface V92TempleScenePageProps {
  onOpenDiagnostics: () => void;
}

export function V92TempleScenePage({ onOpenDiagnostics }: V92TempleScenePageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [timePreset, setTimePreset] = useState<TimePreset>("dawn");
  const [dockOpen, setDockOpen] = useState(() =>
    typeof window === "undefined" ? true : window.innerWidth >= 768,
  );
  const [isTouchUi, setIsTouchUi] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia?.("(pointer: coarse)").matches ||
      "ontouchstart" in window ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 768
    );
  });
  const touchMoveRef = useRef<TouchMoveVector>({ x: 0, y: 0, sprint: false });
  const [overviewMode, setOverviewMode] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [activeLandmark, setActiveLandmark] = useState("gate");
  const [currentPlace, setCurrentPlace] = useState("南山迎宾广场");
  const [elevationText, setElevationText] = useState("0.00m");
  const [nearby, setNearby] = useState<V92NearbyStation | null>(null);
  const [nearbyDoor, setNearbyDoor] = useState<V92NearbyDoor | null>(null);
  const [nearbyFortune, setNearbyFortune] = useState<V92FortuneNearby | null>(null);
  const [nearbyWishRack, setNearbyWishRack] = useState<V92NearbyWishRack | null>(null);
  const [nearbySeat, setNearbySeat] = useState<V92SeatSpot | null>(null);
  const [seatedSpot, setSeatedSpot] = useState<V92SeatSpot | null>(null);
  const [wishModalOpen, setWishModalOpen] = useState(false);
  const [wishSyncTick, setWishSyncTick] = useState(0);
  const [fortuneShaking, setFortuneShaking] = useState(false);
  const [fortuneResult, setFortuneResult] = useState<V92FortuneDrawRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sutraOpen, setSutraOpen] = useState(false);
  const [sutraInitialShelf, setSutraInitialShelf] = useState<SutraShelfId | "all">("all");
  const [sutraAdminOpen, setSutraAdminOpen] = useState(false);
  const [nearbyShelfId, setNearbyShelfId] = useState<SutraShelfId | null>(null);
  const [sutraList, setSutraList] = useState<DigitalSutraRecord[]>(() => loadSutras());
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [audioAdminOpen, setAudioAdminOpen] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [audioTracks, setAudioTracks] = useState<BackgroundAudioTrack[]>(() => loadAudioTracks());
  const [audioPrefs, setAudioPrefs] = useState<BackgroundAudioPrefs>(() => loadAudioPrefs());
  const [sceneBindings, setSceneBindings] = useState<SceneTrackBindings>(() => loadSceneBindings());
  const [timeAudioConfig, setTimeAudioConfig] = useState<TimeAudioConfig>(() =>
    loadTimeAudioConfig(),
  );
  const [weatherAudioConfig, setWeatherAudioConfig] = useState<WeatherAudioConfig>(() =>
    loadWeatherAudioConfig(),
  );
  const audioEngineRef = useRef<V92TempleAudioEngine | null>(null);
  const [envState, setEnvState] = useState<V80EnvironmentState>(() => {
    const base = createDefaultV80EnvironmentState();
    const stored = loadStoredLocalEnv();
    if (stored.autoSyncEnabled && stored.location) {
      return buildLocalEnvironmentState(base, stored.location, stored.weather);
    }
    return base;
  });
  const [envPanelOpen, setEnvPanelOpen] = useState(false);
  const [solarSnap, setSolarSnap] = useState<V80SolarSnapshot>(() => {
    const base = createDefaultV80EnvironmentState();
    const stored = loadStoredLocalEnv();
    const initialEnv =
      stored.autoSyncEnabled && stored.location
        ? buildLocalEnvironmentState(base, stored.location, stored.weather)
        : base;
    return computeV80SolarSnapshot(initialEnv, Date.now());
  });
  const envStateRef = useRef<V80EnvironmentState>(envState);
  const envDirtyRef = useRef(true);
  const envPanelOpenRef = useRef(false);
  const envClockOffsetRef = useRef(0);
  envPanelOpenRef.current = envPanelOpen;
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);
  const [stats, setStats] = useState({ chunks: 48, roads: 60, entities: 54, doors: 0, trees: 0 });
  const [retreatRooms, setRetreatRooms] = useState<Record<string, RetreatRoomLiveState>>({});
  const [activeSoloRoomId, setActiveSoloRoomId] = useState<string | null>(null);
  const [soloDurationMin, setSoloDurationMin] = useState<RetreatDurationMinutes>(30);
  const [soloEndsAtMs, setSoloEndsAtMs] = useState<number>(0);
  const [soloDoorOpen, setSoloDoorOpen] = useState<boolean>(false);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const retreatRoomsRef = useRef<Record<string, RetreatRoomLiveState>>({});
  const activeSoloRoomIdRef = useRef<string | null>(null);
  const soloEndsAtMsRef = useRef<number>(0);
  const prevRemoteOccupiedRef = useRef<Record<string, boolean>>({});
  const prayerPlaquesRefreshRef = useRef<((wishes: import("@/v80Wishes/v80WishTypes").V80PrayerWishItem[]) => void) | null>(null);
  const navigate = useNavigate();
  const { authReady, authUser, profile, isEmailVerified, isAdmin, refreshAuthUser } = useAppState();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<"login" | "register">("login");
  const [guestAcknowledged, setGuestAcknowledged] = useState(false);
  const [meritModalOpen, setMeritModalOpen] = useState(false);
  const [nearbyCliffDoor, setNearbyCliffDoor] = useState<NearbyCliffDoor | null>(null);
  const meritWorldRef = useRef<V92MeritWorldHandle | null>(null);
  const seatStartedAtMsRef = useRef<number>(0);
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(6);
  const [loadingStage, setLoadingStage] = useState("正在进入云上梵境…");
  const [loadingDismissed, setLoadingDismissed] = useState(false);
  const [myCliffRoom, setMyCliffRoom] = useState<{ doorNumber: number; ownerName: string } | null>(null);
  const [meritTotal, setMeritTotal] = useState<number>(0);
  const authUidRef = useRef<string | null>(null);
  authUidRef.current = authUser?.uid ?? null;
  const isEmailVerifiedRef = useRef<boolean>(false);
  isEmailVerifiedRef.current = isEmailVerified;

  // Isolated per-tab session identifier so fortune-stick results never bleed across sessions
  const sessionIdRef = useRef<string>("");
  if (!sessionIdRef.current) {
    try {
      const existing = window.sessionStorage.getItem("v93_fortune_session_id");
      if (existing) {
        sessionIdRef.current = existing;
      } else {
        const nextId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        window.sessionStorage.setItem("v93_fortune_session_id", nextId);
        sessionIdRef.current = nextId;
      }
    } catch {
      sessionIdRef.current = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  const getCurrentActorUid = () => auth.currentUser?.uid || sessionIdRef.current;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const updateTouchUi = () => {
      setIsTouchUi(
        window.matchMedia?.("(pointer: coarse)").matches ||
          "ontouchstart" in window ||
          navigator.maxTouchPoints > 0 ||
          window.innerWidth < 768,
      );
    };
    updateTouchUi();
    const mq = window.matchMedia?.("(pointer: coarse)");
    mq?.addEventListener?.("change", updateTouchUi);
    window.addEventListener("resize", updateTouchUi);
    return () => {
      mq?.removeEventListener?.("change", updateTouchUi);
      window.removeEventListener("resize", updateTouchUi);
    };
  }, []);

  const refreshMyCliffRoom = () => {
    const uid = authUidRef.current;
    if (!uid) {
      setMyCliffRoom(null);
      return;
    }
    const own = loadLocalCliffRooms().find((r) => r.ownerUid === uid);
    setMyCliffRoom(own ? { doorNumber: own.doorNumber, ownerName: own.ownerName } : null);
  };

  const refreshMyMeritTotal = () => {
    const uid = authUidRef.current;
    if (!uid || !isEmailVerifiedRef.current) {
      setMeritTotal(0);
      return;
    }
    setMeritTotal(loadLocalMeritProfile(uid).totalMerit);
  };

  // Lifecycle & reactive sync for the background audio engine
  useEffect(() => {
    const engine = new V92TempleAudioEngine();
    audioEngineRef.current = engine;
    const unsub = subscribeAudioStore(() => {
      setAudioTracks(loadAudioTracks());
      setAudioPrefs(loadAudioPrefs());
      setSceneBindings(loadSceneBindings());
      setTimeAudioConfig(loadTimeAudioConfig());
      setWeatherAudioConfig(loadWeatherAudioConfig());
    });
    const unsubSutra = subscribeSutraStore(() => {
      setSutraList(loadSutras());
    });
    const unsubMerit = subscribeMeritStore(() => {
      const rooms = loadLocalCliffRooms();
      const curUser = auth.currentUser;
      const acceptedDoorIds = getAcceptedCliffDoorIdsForUser(curUser?.uid, curUser?.email);
      meritWorldRef.current?.syncCliffRooms(rooms);
      meritWorldRef.current?.enforceDoorAccess({ uid: curUser?.uid, acceptedDoorIds });
      meritWorldRef.current?.syncForestTrees(loadLocalMeritForest());
      refreshMyCliffRoom();
      refreshMyMeritTotal();
    });
    return () => {
      unsub();
      unsubSutra();
      unsubMerit();
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  // Handle homepage URL actions (?verified=1 after clicking email link, ?auth=login|register)
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get("auth");
    const verifiedParam = params.get("verified");
    if (!authParam && !verifiedParam) return;

    if (authParam === "login" || authParam === "register") {
      setAuthInitialMode(authParam);
      setAuthModalOpen(true);
    }
    if (verifiedParam === "1") {
      void refreshAuthUser()
        .then((ok) => {
          if (ok) {
            setGuestAcknowledged(false);
            setAuthModalOpen(false);
            void syncMyMeritProfileFromCloud();
            showToast("邮箱验证成功！欢迎归山，已开启功德与静修记录。");
          } else if (auth.currentUser) {
            setAuthModalOpen(true);
            showToast("正在同步邮箱验证状态，如未刷新请稍候片刻再点「我已完成验证」。");
          }
        })
        .catch(() => {});
    }

    params.delete("auth");
    params.delete("verified");
    const qs = params.toString();
    const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  // Show gentle entry auth / guest dialog & sync cloud merit state AFTER the first 3D frame renders
  useEffect(() => {
    refreshMyCliffRoom();
    refreshMyMeritTotal();
    if (!sceneReady || !authReady) return;
    if (!authUser && !guestAcknowledged) {
      setAuthModalOpen(true);
    } else if (authUser && isEmailVerified) {
      void syncMyMeritProfileFromCloud().then((p) => {
        if (p) setMeritTotal(p.totalMerit);
      });
    }
    void syncMeritConfigFromCloud();
    void syncCliffRoomsFromCloud().then((rooms) => {
      const curUser = auth.currentUser;
      meritWorldRef.current?.syncCliffRooms(rooms);
      refreshMyCliffRoom();
      if (curUser && curUser.emailVerified) {
        void syncMyIncomingCliffInvites(curUser.uid, curUser.email).then(() => {
          meritWorldRef.current?.enforceDoorAccess({
            uid: curUser.uid,
            acceptedDoorIds: getAcceptedCliffDoorIdsForUser(curUser.uid, curUser.email),
          });
        });
        const mine = rooms.find((r) => r.ownerUid === curUser.uid);
        if (mine) {
          void syncRoomInvitesForOwner(mine.doorId);
        }
      } else {
        meritWorldRef.current?.enforceDoorAccess({ uid: null, acceptedDoorIds: new Set() });
      }
    });
    void syncMeritForestFromCloud().then((trees) => meritWorldRef.current?.syncForestTrees(trees));
  }, [sceneReady, authReady, authUser, isEmailVerified, guestAcknowledged]);

  const currentSceneRule = inferSceneRuleFromPlace(currentPlace);
  const currentMajorSceneId = inferMajorSceneFromPlace(currentPlace);
  const currentMajorSceneLabel = getMajorSceneLabel(currentMajorSceneId);
  const audioActorNow = resolveCurrentActor(auth.currentUser);
  const isAudioAdminUser = Boolean(
    audioActorNow.isSuperAdmin ||
      hasPermission(audioActorNow, "audio.edit") ||
      hasPermission(audioActorNow, "audio.upload") ||
      hasPermission(audioActorNow, "audio.rules") ||
      (authUser && isEmailVerified && isAdmin),
  );
  const isMeditatingInRetreatRoom = Boolean(
    seatedSpot &&
      seatedSpot.kind === "sit" &&
      (activeSoloRoomId || /静修|僧房|精舍|禅堂/.test(currentPlace)),
  );
  const canChooseCustomAudio = isAudioAdminUser || isMeditatingInRetreatRoom;

  // Reset custom track override when a normal user leaves meditation in a retreat room
  useEffect(() => {
    if (!canChooseCustomAudio && audioPrefs.selectedTrackId !== null) {
      setAudioPrefs(saveAudioPrefs({ selectedTrackId: null, autoSwitch: true }));
    }
  }, [canChooseCustomAudio, audioPrefs.selectedTrackId]);

  const currentTimeAudioSlot = inferTimeAudioSlot(solarSnap.timePhase);
  const currentTimeAudioSlotLabel = getTimeAudioSlotLabel(currentTimeAudioSlot);

  const weatherResolution = resolveTrackForWeather(
    audioTracks,
    weatherAudioConfig,
    envState.weatherMode,
  );
  const timeResolution = resolveTrackForTime(
    audioTracks,
    timeAudioConfig,
    solarSnap.timePhase,
  );
  const sceneFallbackTrack = resolveTrackForMajorScene(
    audioTracks,
    sceneBindings,
    currentMajorSceneId,
  );
  const hasCustomSelection = Boolean(canChooseCustomAudio && audioPrefs.selectedTrackId);
  const customMatchedTrack =
    hasCustomSelection && audioPrefs.selectedTrackId !== "mute"
      ? audioTracks.find((t) => t.id === audioPrefs.selectedTrackId && t.enabled) ?? null
      : null;

  const audioSourceReason: "custom" | "weather" | "time" | "scene" =
    hasCustomSelection && (audioPrefs.selectedTrackId === "mute" || customMatchedTrack)
      ? "custom"
      : weatherResolution.active
        ? "weather"
        : timeResolution.active
          ? "time"
          : "scene";

  const resolvedAudioTrack: BackgroundAudioTrack | null =
    audioSourceReason === "custom"
      ? audioPrefs.selectedTrackId === "mute"
        ? null
        : customMatchedTrack
      : audioSourceReason === "weather"
        ? weatherResolution.muted
          ? null
          : weatherResolution.track
        : audioSourceReason === "time"
          ? timeResolution.muted
            ? null
            : timeResolution.track
          : sceneFallbackTrack;

  const isWeatherMutedEffective = audioSourceReason === "weather" && weatherResolution.muted;
  const isTimeMutedEffective = audioSourceReason === "time" && timeResolution.muted;

  // Automatically resume previously consented AudioContext on the user's first gesture after reload
  useEffect(() => {
    if (audioUnlocked || !audioPrefs.consentGranted || !audioPrefs.enabled || audioPrefs.muted) {
      return;
    }
    const unlockOnGesture = () => {
      const engine = audioEngineRef.current;
      if (!engine || engine.isUnlocked()) return;
      void engine.unlock().then((ok) => {
        if (ok) setAudioUnlocked(true);
      });
    };
    window.addEventListener("pointerdown", unlockOnGesture, { passive: true, once: true });
    window.addEventListener("keydown", unlockOnGesture, { passive: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture);
      window.removeEventListener("keydown", unlockOnGesture);
    };
  }, [audioUnlocked, audioPrefs.consentGranted, audioPrefs.enabled, audioPrefs.muted]);

  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    engine.setNocturnalMode(currentTimeAudioSlot === "night");
    const isMutedEffective =
      audioPrefs.muted ||
      (canChooseCustomAudio && audioPrefs.selectedTrackId === "mute") ||
      isWeatherMutedEffective ||
      isTimeMutedEffective;
    engine.setSettings({
      enabled: audioPrefs.enabled,
      muted: isMutedEffective,
      masterVolume: audioPrefs.masterVolume,
      fadeEnabled: audioPrefs.fadeEnabled,
    });
    if (!audioPrefs.enabled || isMutedEffective) {
      engine.stopMain(audioPrefs.fadeEnabled ? 0.8 : 0.05);
      return;
    }
    if (audioUnlocked) {
      void engine.switchToTrack(
        resolvedAudioTrack,
        audioSourceReason === "weather" ? 0.6 : audioSourceReason === "time" ? 0.5 : 0.35,
      );
    }
  }, [
    audioPrefs,
    resolvedAudioTrack,
    audioSourceReason,
    audioUnlocked,
    canChooseCustomAudio,
    isWeatherMutedEffective,
    isTimeMutedEffective,
    currentTimeAudioSlot,
  ]);

  const handleUnlockAndEnableAudio = async () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    const ok = await engine.unlock();
    setAudioUnlocked(ok);
    const next = saveAudioPrefs({
      consentGranted: true,
      promptDismissed: true,
      enabled: true,
      muted: false,
      selectedTrackId:
        canChooseCustomAudio && audioPrefs.selectedTrackId !== "mute"
          ? audioPrefs.selectedTrackId
          : null,
    });
    setAudioPrefs(next);
    if (ok) {
      const nextCustom =
        canChooseCustomAudio && next.selectedTrackId
          ? audioTracks.find((t) => t.id === next.selectedTrackId && t.enabled) ?? null
          : null;
      const target =
        nextCustom ??
        (weatherResolution.active
          ? weatherResolution.muted
            ? null
            : weatherResolution.track
          : timeResolution.active
            ? timeResolution.muted
              ? null
              : timeResolution.track
            : sceneFallbackTrack);
      engine.setNocturnalMode(currentTimeAudioSlot === "night");
      await engine.switchToTrack(target);
      showToast(target ? `已开启背景音：${target.name}` : "已开启寺院背景音");
    }
  };

  const handleDismissAudioPrompt = () => {
    setAudioPrefs(saveAudioPrefs({ promptDismissed: true }));
  };

  const handleUpdateAudioPrefs = (patch: Partial<BackgroundAudioPrefs>) => {
    setAudioPrefs(saveAudioPrefs(patch));
  };

  const handleResetAudioPrefs = () => {
    setAudioPrefs(resetAudioPrefs());
    showToast("已恢复默认声音偏好");
  };

  const applyResolvedEnvironmentAudio = async (
    nextWeather: V80WeatherKind,
    nextTimePhase: string,
    toastPrefix: string,
  ) => {
    const nextSlot = inferTimeAudioSlot(nextTimePhase);
    const nextWeatherRes = resolveTrackForWeather(audioTracks, weatherAudioConfig, nextWeather);
    const nextTimeRes = resolveTrackForTime(audioTracks, timeAudioConfig, nextTimePhase);
    const nextTargetMuted = nextWeatherRes.active
      ? nextWeatherRes.muted
      : nextTimeRes.active
        ? nextTimeRes.muted
        : false;
    const nextTargetTrack = nextWeatherRes.active
      ? nextWeatherRes.muted
        ? null
        : nextWeatherRes.track
      : nextTimeRes.active
        ? nextTimeRes.muted
          ? null
          : nextTimeRes.track
        : sceneFallbackTrack;

    // Clear stale non-retreat custom track lock (e.g. admin previously auditioning a track)
    // so explicit climate/time switching immediately reflects auto audio.
    let effectivePrefs = audioPrefs;
    if (
      !isMeditatingInRetreatRoom &&
      audioPrefs.selectedTrackId &&
      audioPrefs.selectedTrackId !== "mute"
    ) {
      effectivePrefs = saveAudioPrefs({ selectedTrackId: null, autoSwitch: true });
      setAudioPrefs(effectivePrefs);
    }

    const explicitlyMuted =
      !effectivePrefs.enabled ||
      effectivePrefs.muted ||
      (canChooseCustomAudio && effectivePrefs.selectedTrackId === "mute");

    if (explicitlyMuted) {
      showToast(`${toastPrefix}（背景音当前已关闭/静音）`);
      return;
    }
    if (isMeditatingInRetreatRoom && effectivePrefs.selectedTrackId) {
      showToast(`${toastPrefix}（保留当前静修自选背景音）`);
      return;
    }

    const engine = audioEngineRef.current;
    if (engine) {
      engine.setNocturnalMode(nextSlot === "night");
      let unlockedNow = audioUnlocked || engine.isUnlocked();
      if (!unlockedNow) {
        unlockedNow = await engine.unlock();
        if (unlockedNow) {
          setAudioUnlocked(true);
          if (!effectivePrefs.consentGranted) {
            setAudioPrefs(saveAudioPrefs({ consentGranted: true, promptDismissed: true }));
          }
        }
      }
      if (unlockedNow) {
        engine.setSettings({
          enabled: effectivePrefs.enabled,
          muted: nextTargetMuted,
          masterVolume: effectivePrefs.masterVolume,
          fadeEnabled: effectivePrefs.fadeEnabled,
        });
        void engine.switchToTrack(nextTargetTrack, 0.55);
      }
    }

    if (nextTargetMuted) {
      showToast(`${toastPrefix} · 当前设为静音`);
    } else if (nextTargetTrack) {
      showToast(`${toastPrefix} · 背景音：${nextTargetTrack.name}`);
    } else {
      showToast(toastPrefix);
    }
  };

  const handleQuickTimePreset = (preset: TimePreset) => {
    apiRef.current?.applyTime(preset);
    const currentSolar = computeV80SolarSnapshot(
      envStateRef.current,
      Date.now() + envClockOffsetRef.current,
    );
    const nextEnv: V80EnvironmentState = {
      ...envStateRef.current,
      timeMode: "manual",
      manualMinutesOfDay: resolvePresetMinutesForSolar(preset, currentSolar),
    };
    const nextSolar = computeV80SolarSnapshot(nextEnv, Date.now() + envClockOffsetRef.current);
    const slotLabel = getTimeAudioSlotLabel(inferTimeAudioSlot(nextSolar.timePhase));
    void applyResolvedEnvironmentAudio(
      envStateRef.current.weatherMode,
      nextSolar.timePhase,
      `已切换时段：${slotLabel}`,
    );
  };

  useEffect(() => {
    envStateRef.current = envState;
    envDirtyRef.current = true;
  }, [envState]);

  const syncUserLoginWeatherAndTime = async (opts: {
    forceLocation?: boolean;
    notify?: boolean;
    overrideLocation?: DetectedUserLocation;
  } = {}) => {
    const stored = loadStoredLocalEnv();
    const loc =
      opts.overrideLocation ?? (await detectUserLocationByIp(Boolean(opts.forceLocation)));
    if (!loc) return;

    const weather = await fetchLiveWeatherForCoords(
      loc.latitude,
      loc.longitude,
      loc.timezone,
    );

    const nextStored = {
      autoSyncEnabled: true,
      location: loc,
      weather: weather ?? stored.weather,
    };
    saveStoredLocalEnv(nextStored);

    const nextEnv = buildLocalEnvironmentState(
      envStateRef.current,
      loc,
      weather ?? stored.weather,
    );
    const nextSolar = computeV80SolarSnapshot(nextEnv, Date.now() + envClockOffsetRef.current);
    envStateRef.current = nextEnv;
    envDirtyRef.current = true;
    setEnvState(nextEnv);
    setSolarSnap(nextSolar);

    if (opts.notify) {
      const tempText =
        nextEnv.cachedTemperatureC !== null
          ? ` ${Math.round(nextEnv.cachedTemperatureC)}°C`
          : "";
      showToast(
        `已同步登录地「${loc.city}」：${nextSolar.localTimeText} · ${V80_WEATHER_LABELS[nextEnv.weatherMode]}${tempText}`,
      );
    }
  };

  // Sync clock offset from server, while automatically detecting user's login location time & live weather
  useEffect(() => {
    if (!sceneReady) return;
    let cancelled = false;
    const localStored = loadStoredLocalEnv();

    void fetch("/api/v80/environment")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok || !data.environment) return;
        const srvEnv = data.environment as V80EnvironmentState;
        if (typeof srvEnv.serverNowMs === "number") {
          envClockOffsetRef.current = srvEnv.serverNowMs - Date.now();
        }
        // Only fall back to global server state when user disabled local auto-sync and has no local location
        if (!loadStoredLocalEnv().autoSyncEnabled && !envStateRef.current.location.configured) {
          envStateRef.current = srvEnv;
          envDirtyRef.current = true;
          setEnvState(srvEnv);
          setSolarSnap(computeV80SolarSnapshot(srvEnv, Date.now() + envClockOffsetRef.current));
        }
      })
      .catch(() => {
        // Keep local real-time solar calculation if backend endpoint is unreachable
      });

    if (localStored.autoSyncEnabled) {
      void syncUserLoginWeatherAndTime({ forceLocation: false, notify: true });
    }

    const timer = window.setInterval(() => {
      if (loadStoredLocalEnv().autoSyncEnabled) {
        void syncUserLoginWeatherAndTime({ forceLocation: false, notify: false });
      }
    }, LOCAL_WEATHER_REFRESH_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      const latest = loadStoredLocalEnv();
      if (latest.autoSyncEnabled && shouldRefreshWeather(latest.weather?.fetchedAt ?? null)) {
        void syncUserLoginWeatherAndTime({ forceLocation: false, notify: false });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // Re-sync whenever a user signs in / switches account while scene is ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneReady, authUser?.uid]);

  const handleUpdateEnvironment = async (payload: Record<string, unknown>) => {
    const prev = envStateRef.current;
    let optimistic: V80EnvironmentState = { ...prev };
    if (payload.resetRealtime === true) {
      optimistic = {
        ...optimistic,
        timeMode: "realtime",
        seasonMode: "auto",
        weatherMode: "clear",
        weatherSyncStatus: optimistic.location.configured ? "cached" : "unconfigured",
        weatherError: null,
        updatedAt: Date.now(),
      };
    } else {
      if (payload.timeMode === "realtime" || payload.timeMode === "manual") {
        optimistic.timeMode = payload.timeMode;
      }
      if (typeof payload.manualMinutesOfDay === "number" && Number.isFinite(payload.manualMinutesOfDay)) {
        optimistic.manualMinutesOfDay = Math.max(0, Math.min(1439, Math.round(payload.manualMinutesOfDay)));
      }
      if (
        payload.seasonMode === "auto" ||
        (typeof payload.seasonMode === "string" &&
          (V80_ALL_SEASONS as readonly string[]).includes(payload.seasonMode))
      ) {
        optimistic.seasonMode = payload.seasonMode as "auto" | V80SeasonKind;
      }
      if (
        typeof payload.weatherMode === "string" &&
        (V80_ALL_WEATHERS as readonly string[]).includes(payload.weatherMode)
      ) {
        optimistic.weatherMode = payload.weatherMode as V80WeatherKind;
        optimistic.weatherSyncStatus = "manual-preview";
      }
      if (payload.location && typeof payload.location === "object") {
        const locRaw = payload.location as Partial<V80EnvironmentState["location"]>;
        optimistic.location = {
          configured: Boolean(locRaw.configured),
          locationName:
            typeof locRaw.locationName === "string" && locRaw.locationName.trim()
              ? locRaw.locationName.trim()
              : optimistic.location.locationName,
          latitude:
            typeof locRaw.latitude === "number" && Number.isFinite(locRaw.latitude)
              ? Math.max(-66, Math.min(66, locRaw.latitude))
              : optimistic.location.latitude,
          longitude:
            typeof locRaw.longitude === "number" && Number.isFinite(locRaw.longitude)
              ? Math.max(-180, Math.min(180, locRaw.longitude))
              : optimistic.location.longitude,
          timezone:
            typeof locRaw.timezone === "string" && locRaw.timezone.trim()
              ? locRaw.timezone.trim()
              : optimistic.location.timezone,
          weatherProvider:
            locRaw.configured && locRaw.weatherProvider === "open-meteo"
              ? "open-meteo"
              : "unconfigured",
        };
      }
    }

    envStateRef.current = optimistic;
    envDirtyRef.current = true;
    setEnvState(optimistic);
    const nextSolarSnap = computeV80SolarSnapshot(optimistic, Date.now() + envClockOffsetRef.current);
    setSolarSnap(nextSolarSnap);

    if (payload.resetRealtime === true) {
      showToast("已恢复现实时间与天气同步");
    } else if (
      typeof payload.weatherMode === "string" &&
      (V80_ALL_WEATHERS as readonly string[]).includes(payload.weatherMode)
    ) {
      const nextWeather = payload.weatherMode as V80WeatherKind;
      await applyResolvedEnvironmentAudio(
        nextWeather,
        nextSolarSnap.timePhase,
        `已切换天气：${V80_WEATHER_LABELS[nextWeather]}`,
      );
    } else if (typeof payload.manualMinutesOfDay === "number" && Number.isFinite(payload.manualMinutesOfDay)) {
      const prevSlot = inferTimeAudioSlot(solarSnap.timePhase);
      const nextSlot = inferTimeAudioSlot(nextSolarSnap.timePhase);
      if (prevSlot !== nextSlot) {
        await applyResolvedEnvironmentAudio(
          optimistic.weatherMode,
          nextSolarSnap.timePhase,
          `已切换时段：${getTimeAudioSlotLabel(nextSlot)}`,
        );
      }
    }

      if (payload.resetRealtime === true) {
        saveStoredLocalEnv({
          ...loadStoredLocalEnv(),
          autoSyncEnabled: true,
        });
        showToast("正在同步登录地实时时间与天气…");
        await syncUserLoginWeatherAndTime({ forceLocation: true, notify: true });
        return;
      }

      if (payload.location && typeof payload.location === "object") {
        const locRaw = payload.location as Partial<V80EnvironmentState["location"]>;
        const lat =
          typeof locRaw.latitude === "number" && Number.isFinite(locRaw.latitude)
            ? Math.max(-66, Math.min(66, locRaw.latitude))
            : optimistic.location.latitude;
        const lon =
          typeof locRaw.longitude === "number" && Number.isFinite(locRaw.longitude)
            ? Math.max(-180, Math.min(180, locRaw.longitude))
            : optimistic.location.longitude;
        const tzRaw =
          typeof locRaw.timezone === "string" && locRaw.timezone.trim()
            ? locRaw.timezone.trim()
            : optimistic.location.timezone;
        const tz = isValidTimezone(tzRaw) ? tzRaw : optimistic.location.timezone;
        const name =
          typeof locRaw.locationName === "string" && locRaw.locationName.trim()
            ? locRaw.locationName.trim()
            : optimistic.location.locationName;

        const customLoc: DetectedUserLocation = {
          city: name,
          locationName: name,
          latitude: lat,
          longitude: lon,
          timezone: tz,
          source: "gps",
          detectedAt: Date.now(),
        };
        if (locRaw.configured && locRaw.weatherProvider === "open-meteo") {
          await syncUserLoginWeatherAndTime({
            overrideLocation: customLoc,
            notify: true,
          });
          return;
        }
      }

      // Pause automatic location sync while user is manually previewing time/season/weather
      saveStoredLocalEnv({
        ...loadStoredLocalEnv(),
        autoSyncEnabled: false,
      });
    }

  const apiRef = useRef<{
    applyTime: (p: TimePreset) => void;
    teleport: (lm: Landmark) => void;
    toggleOverview: () => void;
    requestPointerLock: () => void;
    triggerAnjali: () => void;
    triggerBow: () => void;
    triggerIncense: () => void;
    triggerFlowers: () => void;
    triggerLamp: () => void;
    triggerPrimary: () => void;
    triggerDoor: () => void;
    triggerFortune: () => void;
    triggerWish: () => void;
    triggerSeatToggle: () => void;
    selectSoloDuration: (minutes: RetreatDurationMinutes) => void;
    toggleSoloDoor: () => void;
    finishSoloSession: (expired: boolean) => void;
    setDoorOpen: (doorId: string, open: boolean) => void;
    toggleCliffDoor: (doorId: string) => void;
    jumpToCliffDoor: (doorNumber: number) => void;
  } | null>(null);

  useEffect(() => {
    retreatRoomsRef.current = retreatRooms;
  }, [retreatRooms]);

  useEffect(() => {
    activeSoloRoomIdRef.current = activeSoloRoomId;
  }, [activeSoloRoomId]);

  useEffect(() => {
    soloEndsAtMsRef.current = soloEndsAtMs;
  }, [soloEndsAtMs]);

  useEffect(() => {
    if (!sceneReady) return;
    let unsub: (() => void) | undefined;
    try {
      unsub = subscribeRetreatRooms(
        (rooms) => {
          const myUid = getCurrentActorUid();
          const now = Date.now();
          const merged: Record<string, RetreatRoomLiveState> = { ...rooms };
          // Keep our own local lock overlay visible if signed out or write is in flight
          const ownRoomId = activeSoloRoomIdRef.current;
          if (ownRoomId && soloEndsAtMsRef.current > now) {
            const remote = rooms[ownRoomId];
            if (!remote || remote.status !== "occupied" || remote.occupantUid === myUid) {
              merged[ownRoomId] = {
                roomId: ownRoomId,
                status: "occupied",
                occupantUid: myUid,
                durationMinutes: remote?.durationMinutes || 30,
                endsAtMs: soloEndsAtMsRef.current,
              };
            }
          }
          retreatRoomsRef.current = merged;
          setRetreatRooms(merged);

          const prevOcc = prevRemoteOccupiedRef.current;
          for (const [roomId, st] of Object.entries(merged)) {
            const def = getSoloRoomById(roomId);
            if (!def) continue;
            const occ = isRoomEffectivelyOccupied(st, now);
            const isMine = st.occupantUid === myUid && ownRoomId === roomId;
            if (!isMine && occ && !prevOcc[roomId]) {
              apiRef.current?.setDoorOpen(def.doorId, false);
            } else if (!isMine && !occ && prevOcc[roomId]) {
              apiRef.current?.setDoorOpen(def.doorId, true);
            }
            prevOcc[roomId] = occ && !isMine;
          }
        },
        (msg) => showToast(msg),
      );
    } catch (err) {
      console.warn("retreatRooms listener init skipped:", err);
    }
    return () => {
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneReady]);

  const nearbyDoorSoloRoom = nearbyDoor ? getSoloRoomByDoor(nearbyDoor.door.spec.id) : null;
  const nearbySeatSoloRoom = nearbySeat && nearbySeat.kind === "sit" ? getSoloRoomByBuilding(nearbySeat.hallId) : null;
  const needsLiveTick = Boolean(
    activeSoloRoomId ||
      (nearbyDoorSoloRoom && isRoomEffectivelyOccupied(retreatRooms[nearbyDoorSoloRoom.roomId], nowTickMs)) ||
      (nearbySeatSoloRoom && isRoomEffectivelyOccupied(retreatRooms[nearbySeatSoloRoom.roomId], nowTickMs)),
  );

  useEffect(() => {
    if (!needsLiveTick) return;
    setNowTickMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTickMs(now);
      if (activeSoloRoomIdRef.current && soloEndsAtMsRef.current > 0 && now >= soloEndsAtMsRef.current) {
        apiRef.current?.finishSoloSession(true);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [needsLiveTick]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let wishLoadAborted = false;
    let fadeTimer: number | null = null;
    let teardownRuntime: (() => void) | null = null;
    const disposers: Array<() => void> = [];
    const nextFrame = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    const reportProgress = async (pct: number, stage: string) => {
      if (disposed) return;
      setLoadingProgress(pct);
      setLoadingStage(stage);
      await nextFrame();
    };

    const boot = async () => {
      await reportProgress(12, "初始化渲染器与山间光影…");
      if (disposed) return;

      const bundle = loadV92ConstructionBundle();
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      });
      const isSoftwareGl = detectSoftwareGl(renderer.getContext());
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = SKY_PRESETS.dawn.exposure;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      // Static sun shadows: only re-render shadow map on init, time-of-day change, or while doors animate
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = !isSoftwareGl;
      container.appendChild(renderer.domElement);
      disposers.push(() => {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      });

      const maxAniso = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(SKY_PRESETS.dawn.bg);
      const fog = new THREE.FogExp2(SKY_PRESETS.dawn.fog, SKY_PRESETS.dawn.fogDensity);
      scene.fog = fog;

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.56;
      disposers.push(() => {
        envTarget.dispose();
        pmrem.dispose();
      });

      let skyTex = createSkyDomeTexture(SKY_PRESETS.dawn.zenith, SKY_PRESETS.dawn.horizon);
      const skyGeo = new THREE.SphereGeometry(860, 24, 16);
      const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
      const skyDome = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyDome);
      disposers.push(() => {
        skyGeo.dispose();
        skyMat.dispose();
        skyTex.dispose();
      });

      const hemiLight = new THREE.HemisphereLight(
        SKY_PRESETS.dawn.hemiSky,
        SKY_PRESETS.dawn.hemiGround,
        SKY_PRESETS.dawn.hemiInt,
      );
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(SKY_PRESETS.dawn.sunColor, SKY_PRESETS.dawn.sunInt);
      sunLight.position.set(...SKY_PRESETS.dawn.sunPos);
      sunLight.castShadow = !isSoftwareGl;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 480;
      const sc = 175;
      sunLight.shadow.camera.left = -sc;
      sunLight.shadow.camera.right = sc;
      sunLight.shadow.camera.top = sc;
      sunLight.shadow.camera.bottom = -sc;
      sunLight.shadow.bias = -0.0005;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0xa4c0d8, 0.5);
      rimLight.position.set(-140, 70, -180);
      scene.add(rimLight);

      // Single pooled dynamic interior PointLight following the player so every hall feels warm at 1/25th the shader cost!
      const visitorHallLight = new THREE.PointLight(0xffd28c, 2.8, 28, 1.35);
      visitorHallLight.castShadow = false;
      visitorHallLight.position.set(0, 4.2, 188);
      scene.add(visitorHallLight);

      await reportProgress(26, "生成古建木石材质…");
      if (disposed) return;
      const mats = createV92MaterialLibrary(maxAniso);
      disposers.push(() => mats.dispose());

      await reportProgress(40, "铺设山道与云径水景…");
      if (disposed) return;
      const roads = buildV92Roads(bundle, mats);
      disposers.push(() => roads.dispose());

      await reportProgress(56, "塑形峰峦地形与古树…");
      if (disposed) return;
      const terrain = buildV92Terrain(bundle, mats, roads.walkables);
      disposers.push(() => terrain.dispose());

      await reportProgress(78, "营造全寺殿堂与飞檐…");
      if (disposed) return;
      const buildings = buildV92Buildings(bundle, mats);
      disposers.push(() => buildings.dispose());

      await reportProgress(90, "装配门扇与礼佛陈设…");
      if (disposed) return;
      const doorSystem = createV92DoorSystem(buildings.doorSpecs, mats);
      disposers.push(() => doorSystem.dispose());
      const interactions = createV92InteractionSystem(
        buildings.offeringStations,
        mats,
        buildings.bellAssembly,
      );
      disposers.push(() => interactions.dispose());
      const fortuneSystem = createV92FortuneSystem(mats);
      disposers.push(() => fortuneSystem.dispose());
      const extraHallMonks: ExtraHallMonkAnchor[] = [];
      const hall14 = bundle.entities.find((e) => e.id === "#14");
      if (hall14) {
        extraHallMonks.push({
          hallId: "#14",
          anchor: hall14.anchor,
          rotYDeg: hall14.rotYDeg,
          stylobateH: hall14.stylobate?.height ?? 0.55,
        });
      }
      const sampleMonkGroundY = (x: number, z: number, hintY: number): number => {
        const ty = bundle.getTerrainY(x, z);
        return hintY > 0.25 ? Math.max(ty, hintY) : ty;
      };
      const templeMonks = createV92TempleMonkNpcs(
        buildings.offeringStations,
        sampleMonkGroundY,
        extraHallMonks,
      );
      disposers.push(() => templeMonks.dispose());
      const prayerPlaques = buildV92PrayerPlaques(mats);
      disposers.push(() => prayerPlaques.dispose());
      const incenseRig = createV92IncenseRig(mats);
      disposers.push(() => incenseRig.dispose());
      const ghostPresence = createV92GhostPresence(scene);
      disposers.push(() => ghostPresence.dispose());
      const meritWorld = buildV92MeritWorld((x, z) => bundle.getTerrainY(x, z));
      meritWorldRef.current = meritWorld;
      disposers.push(() => {
        meritWorld.dispose();
        meritWorldRef.current = null;
      });
      meritWorld.syncCliffRooms(loadLocalCliffRooms());
      meritWorld.syncForestTrees(loadLocalMeritForest());
      prayerPlaquesRefreshRef.current = prayerPlaques.refreshPlaques;

      const baseTerrainColorHex = mats.terrain.color.getHex();
      const baseBambooFoliageHex = mats.bambooFoliage.color.getHex();
      const baseBambooFoliage = new THREE.Color(baseBambooFoliageHex);
      const baseBambooMossHex = mats.bambooMossStone.color.getHex();
      const baseBambooMoss = new THREE.Color(baseBambooMossHex);
      const baseMountainEarthHex = mats.mountainEarth.color.getHex();
      const baseMountainEarth = new THREE.Color(baseMountainEarthHex);
      const baseRockStoneHex = mats.rockStone.color.getHex();
      const baseRockStone = new THREE.Color(baseRockStoneHex);
      const winterSnowTint = new THREE.Color(0xdde6f0);
      const winterBambooFoliageTint = new THREE.Color(0x8e7238);
      const winterMossStoneTint = new THREE.Color(0xa69b86);
      const winterEarthTint = new THREE.Color(0x9a896c);
      const v93Shelters: ShelterRect[] = [];
      for (const box of buildings.occluderBoxes) {
        const spanX = box.max.x - box.min.x;
        const spanZ = box.max.z - box.min.z;
        if (spanX < 1.5 || spanZ < 1.5) continue;
        v93Shelters.push({
          minX: box.min.x + 0.2,
          maxX: box.max.x - 0.2,
          minZ: box.min.z + 0.2,
          maxZ: box.max.z - 0.2,
        });
      }
      const weatherFx = new V92WeatherFXManager(
        isSoftwareGl || window.innerWidth < 768,
        v93Shelters,
      );
      scene.add(weatherFx.group);
      disposers.push(() => {
        scene.remove(weatherFx.group);
        weatherFx.dispose();
        mats.terrain.color.setHex(baseTerrainColorHex);
        mats.bambooFoliage.color.setHex(baseBambooFoliageHex);
        mats.bambooMossStone.color.setHex(baseBambooMossHex);
        mats.mountainEarth.color.setHex(baseMountainEarthHex);
        mats.rockStone.color.setHex(baseRockStoneHex);
      });

    const allZones = [...roads.zoneNames, ...buildings.zoneNames];
    const walkSystem = createV92WalkSystem(
      bundle,
      terrain.sampler,
      [...roads.walkables, ...buildings.walkables, ...meritWorld.walkables],
      [
        ...terrain.colliders,
        ...roads.colliders,
        ...buildings.colliders,
        ...doorSystem.colliders,
        ...interactions.colliders,
        ...fortuneSystem.colliders,
        ...templeMonks.colliders,
        ...prayerPlaques.colliders,
        ...meritWorld.colliders,
      ],
    );

    scene.add(
      terrain.group,
      roads.group,
      buildings.group,
      doorSystem.group,
      interactions.group,
      fortuneSystem.group,
      templeMonks.group,
      prayerPlaques.group,
      meritWorld.group,
    );
    scene.updateMatrixWorld(true);

    // Precomputed world-space Box3 bounds (built before static batching) for fast label occlusion checks
    interface OccluderEntry {
      box: THREE.Box3;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    }
    const occluderEntries: OccluderEntry[] = buildings.occluderBoxes.map((box) => ({
      box,
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z,
    }));
    const hitTmp = new THREE.Vector3();

    setStats({
      chunks: terrain.totalChunks,
      roads: roads.builtRoadIds.length,
      entities: buildings.builtEntityIds.length,
      doors: doorSystem.doors.length,
      trees: terrain.treeCount,
    });

    // Multi-tier billowing cloud sea (88 soft layered puffs at Y=74..98m wrapping BELOW the 124m summit & ABOVE the 44..61m cliffside cave rooms!)
    const cloudGroup = new THREE.Group();
    const cloudLayerA = new THREE.Group();
    const cloudLayerB = new THREE.Group();
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudMatLow = new THREE.MeshStandardMaterial({
      color: 0xf4eee6,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    });
    const cloudMatHigh = new THREE.MeshStandardMaterial({
      color: 0xfff8ee,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.58,
    });
    for (let i = 0; i < 88; i++) {
      const ringIdx = i % 3;
      const ang = (i / 88) * Math.PI * 2 + ringIdx * 0.37;
      const rad = ringIdx === 0 ? 52 + (i % 5) * 10 : ringIdx === 1 ? 104 + (i % 6) * 13 : 164 + (i % 7) * 11;
      const isUpper = i % 2 === 0;
      const puff = new THREE.Mesh(cloudGeo, isUpper ? cloudMatHigh : cloudMatLow);
      const sx = 28 + (i % 5) * 7.2;
      const sy = isUpper ? 5.6 + (i % 3) * 1.9 : 6.8 + (i % 3) * 2.2;
      const sz = 20 + (i % 4) * 5.6;
      puff.scale.set(sx, sy, sz);
      const px = V93_SUMMIT_CENTER_X + Math.cos(ang) * rad;
      const pz = V93_SUMMIT_CENTER_Z + Math.sin(ang) * (rad * 0.88);
      puff.position.set(
        px,
        isUpper ? 88.5 + (i % 4) * 2.8 : 74.2 + (i % 4) * 2.6,
        pz,
      );
      if (isUpper) cloudLayerB.add(puff);
      else cloudLayerA.add(puff);
    }
    // Soft continuous cloud blanket directly north below PLAT01 so looking north from 124m shows only boundless clouds
    for (let i = 0; i < 10; i++) {
      const cx = -90 + i * 20;
      const cz = -336 - (i % 2) * 18;
      const veil = new THREE.Mesh(cloudGeo, i % 2 === 0 ? cloudMatLow : cloudMatHigh);
      veil.scale.set(34, 6.4, 24);
      veil.position.set(cx, 78.5 + (i % 3) * 4.5, cz);
      (i % 2 === 0 ? cloudLayerA : cloudLayerB).add(veil);
    }
    cloudGroup.add(cloudLayerA, cloudLayerB);
    scene.add(cloudGroup);

    // Camera (near=0.25 < RADIUS=0.42 cuts depth ratio in half from 9333->4800 while keeping safe lens-to-wall clearance)
    const camera = new THREE.PerspectiveCamera(
      56,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.25,
      1200,
    );
    camera.rotation.order = "YXZ";
    camera.add(incenseRig.group);
    scene.add(camera);

    // OrbitControls ONLY active in Overview Bird's-Eye mode
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 8;
    controls.maxDistance = 380;
    controls.maxPolarAngle = Math.PI * 0.48;

    // First-person walker state inheriting exact V74_WALKER_SPEC dimensions
    const EYE_H = Math.max(V74_WALKER_SPEC.eyeHeight, 2.02); // Dignified monumental-temple standing eye height (2.02m)
    const RADIUS = 0.42; // Exceeds camera.near (0.25m) to prevent near-plane wall clipping

    const fp = {
      x: 0,
      y: 0,
      z: 188,
      yaw: 0, // 0 = facing north (-Z)
      pitch: 0.04,
      overview: false,
      bobPhase: 0,
      ritualType: null as null | "anjali" | "bow",
      ritualTimer: 0,
      ritualDuration: 0,
      seated: null as null | V92SeatSpot,
      standOrigin: null as null | { x: number; y: number; z: number },
      curEyeH: EYE_H,
      smoothGroundY: 0,
      lastSpeed: 0,
    };

    let activeNearby: V92NearbyStation | null = null;
    let activeDoor: V92NearbyDoor | null = null;
    let activeFortune: V92FortuneNearby | null = null;
    let activeWishRack: V92NearbyWishRack | null = null;
    let activeSeat: V92SeatSpot | null = null;
    let activeShelfId: SutraShelfId | null = null;
    let lastPlaceName = "";
    let lastElevKey = "";
    let lastNearbyKey = "";
    let lastDoorKey = "";
    let lastFortuneKey = "";
    let lastWishKey = "";
    let lastSeatKey = "";
    let lastShelfKey = "";
    let lastCliffKey = "";
    let lastLabelSyncMs = 0;
    let lastLodSyncMs = 0;

    const syncCameraFirstPerson = (dt: number) => {
      let bowOffsetY = 0;
      let bowPitch = 0;
      if (fp.ritualType) {
        fp.ritualTimer += dt;
        const p = Math.min(1, fp.ritualTimer / Math.max(0.1, fp.ritualDuration));
        const wave = Math.sin(p * Math.PI);
        if (fp.ritualType === "anjali") {
          bowOffsetY = -0.1 * wave;
          bowPitch = -0.2 * wave;
        } else {
          // Dignified prostration / bow dip and calm rise (shallower when already kneeling)
          const depth = fp.seated ? 0.34 : 0.78;
          bowOffsetY = -depth * wave;
          bowPitch = -0.42 * wave;
        }
        if (p >= 1) {
          fp.ritualType = null;
          fp.ritualTimer = 0;
        }
      }
      const targetEyeH = fp.seated
        ? fp.seated.kind === "kneel"
          ? 0.96
          : 1.24
        : EYE_H;
      fp.curEyeH = dt > 0 ? THREE.MathUtils.damp(fp.curEyeH, targetEyeH, 10, dt) : targetEyeH;
      const groundLambda = fp.y > fp.smoothGroundY ? 36 : 18;
      fp.smoothGroundY = dt > 0 ? THREE.MathUtils.damp(fp.smoothGroundY, fp.y, groundLambda, dt) : fp.y;
      if (fp.y - fp.smoothGroundY > 0.14) fp.smoothGroundY = fp.y - 0.14;
      const incOff = incenseRig.update(dt);
      const bob = !fp.seated && fp.bobPhase > 0 ? Math.abs(Math.sin(fp.bobPhase)) * 0.014 : 0;
      camera.position.set(fp.x, fp.smoothGroundY + fp.curEyeH + bob + bowOffsetY + incOff.dipY, fp.z);
      camera.rotation.set(
        THREE.MathUtils.clamp(fp.pitch + bowPitch + incOff.pitch, -1.25, 1.25),
        fp.yaw,
        0,
        "YXZ",
      );
    };

    const teleportTo = (lm: Landmark) => {
      incenseRig.cancel();
      const g = walkSystem.sampleGround(lm.x, lm.z, lm.refY);
      const safe = walkSystem.resolveCollision(lm.x, lm.z, g.y, RADIUS);
      const safeG = safe.blocked ? walkSystem.sampleGround(safe.x, safe.z, lm.refY) : g;
      fp.x = safe.x;
      fp.y = safeG.y;
      fp.z = safe.z;
      fp.yaw = THREE.MathUtils.degToRad(lm.yawDeg);
      fp.pitch = 0.03;
      fp.bobPhase = 0;
      fp.ritualType = null;
      fp.ritualTimer = 0;
      fp.ritualDuration = 0;
      const prevSoloId = activeSoloRoomIdRef.current;
      if (prevSoloId) {
        const def = getSoloRoomById(prevSoloId);
        activeSoloRoomIdRef.current = null;
        soloEndsAtMsRef.current = 0;
        setActiveSoloRoomId(null);
        setSoloEndsAtMs(0);
        setSoloDoorOpen(false);
        const nextMap = { ...retreatRoomsRef.current };
        if (nextMap[prevSoloId]?.occupantUid === getCurrentActorUid()) {
          nextMap[prevSoloId] = { roomId: prevSoloId, status: "available", occupantUid: "", durationMinutes: 0, endsAtMs: 0 };
          retreatRoomsRef.current = nextMap;
          setRetreatRooms(nextMap);
        }
        if (def) doorSystem.setDoorOpen(def.doorId, true);
        void releaseSoloRetreatRoom(prevSoloId);
      }
      fp.seated = null;
      fp.standOrigin = null;
      fp.curEyeH = EYE_H;
      fp.smoothGroundY = safeG.y;
      fp.lastSpeed = 0;
      setSeatedSpot(null);
      fp.overview = false;
      controls.enabled = false;
      setOverviewMode(false);
      syncCameraFirstPerson(0);
      setActiveLandmark(lm.id);
      const zn = resolveZoneName(fp.x, fp.z, allZones);
      setCurrentPlace(zn);
      lastPlaceName = zn;
      setElevationText(`${g.y.toFixed(2)}m`);
      lastElevKey = g.y.toFixed(2);
    };

    teleportTo(LANDMARKS[0]);

    // Mouse & multi-touch drag look (works smoothly with pointer lock, mouse drag, AND phone touch alongside joystick!)
    let dragging = false;
    let activeLookPointerId: number | null = null;
    let activeLookPointerType: string = "mouse";
    let lastMouseX = 0;
    let lastMouseY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (fp.overview) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (activeLookPointerId !== null) return;
      dragging = true;
      activeLookPointerId = e.pointerId;
      activeLookPointerType = e.pointerType;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (activeLookPointerId !== null && e.pointerId !== activeLookPointerId) return;
      dragging = false;
      activeLookPointerId = null;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (fp.overview) return;
      if (document.pointerLockElement === renderer.domElement) {
        fp.yaw -= e.movementX * 0.0024;
        fp.pitch = THREE.MathUtils.clamp(fp.pitch - e.movementY * 0.0022, -1.22, 1.22);
      } else if (dragging && e.pointerId === activeLookPointerId) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        const isTouch = activeLookPointerType === "touch";
        const yawSens = isTouch ? 0.0054 : 0.0036;
        const pitchSens = isTouch ? 0.0044 : 0.0032;
        fp.yaw -= dx * yawSens;
        fp.pitch = THREE.MathUtils.clamp(fp.pitch - dy * pitchSens, -1.22, 1.22);
      }
    };
    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === renderer.domElement);
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerlockchange", onPointerLockChange);

    // Interaction triggers
    const standUpFromSeat = () => {
      if (seatStartedAtMsRef.current > 0) {
        const elapsedMin = Math.floor((Date.now() - seatStartedAtMsRef.current) / 60_000);
        seatStartedAtMsRef.current = 0;
        if (elapsedMin >= 3) {
          const res = recordPracticeEvent({ action: "meditation", minutes: elapsedMin, note: "寺院坐禅完成" });
          showToast(
            res.ok && res.profile
              ? `${res.message}（总功德 ${res.profile.totalMerit}）`
              : res.message,
          );
        } else if (!isVerifiedMember()) {
          showToast("游客模式体验结束（未累计功德与静修时间，登录后可记录）");
        }
      }
      if (fp.standOrigin) {
        const orig = fp.standOrigin;
        const g = walkSystem.sampleGround(orig.x, orig.z, orig.y);
        fp.x = orig.x;
        fp.y = g.y;
        fp.z = orig.z;
      }
      fp.seated = null;
      fp.standOrigin = null;
      fp.ritualType = null;
      fp.ritualTimer = 0;
      setSeatedSpot(null);
      lastSeatKey = "";
    };
    const clearLocalSoloState = (roomId: string, openDoor: boolean) => {
      const def = getSoloRoomById(roomId);
      activeSoloRoomIdRef.current = null;
      soloEndsAtMsRef.current = 0;
      setActiveSoloRoomId(null);
      setSoloEndsAtMs(0);
      setSoloDoorOpen(openDoor);
      const nextMap = { ...retreatRoomsRef.current };
      nextMap[roomId] = {
        roomId,
        status: "available",
        occupantUid: "",
        durationMinutes: 0,
        endsAtMs: 0,
      };
      retreatRoomsRef.current = nextMap;
      setRetreatRooms(nextMap);
      if (openDoor && def) {
        doorSystem.setDoorOpen(def.doorId, true);
      }
    };
    const finishSoloSession = (expired: boolean) => {
      const soloId = activeSoloRoomIdRef.current;
      if (soloId) {
        clearLocalSoloState(soloId, true);
        void releaseSoloRetreatRoom(soloId);
      }
      standUpFromSeat();
      showToast(
        expired
          ? "静修时长已到，已自动起身并开门，静修室已恢复空闲"
          : "已停止静修并起身，房门已打开",
      );
    };
    const setLocalSoloOccupied = (roomId: string, minutes: RetreatDurationMinutes, endsAtMs: number) => {
      const myUid = getCurrentActorUid();
      activeSoloRoomIdRef.current = roomId;
      soloEndsAtMsRef.current = endsAtMs;
      setActiveSoloRoomId(roomId);
      setSoloDurationMin(minutes);
      setSoloEndsAtMs(endsAtMs);
      setNowTickMs(Date.now());
      const nextMap = { ...retreatRoomsRef.current };
      nextMap[roomId] = {
        roomId,
        status: "occupied",
        occupantUid: myUid,
        durationMinutes: minutes,
        endsAtMs,
      };
      retreatRoomsRef.current = nextMap;
      setRetreatRooms(nextMap);
    };
    const selectSoloDuration = (minutes: RetreatDurationMinutes) => {
      const soloId = activeSoloRoomIdRef.current;
      if (!soloId || !fp.seated) return;
      const def = getSoloRoomById(soloId);
      const nextEndsAt = Date.now() + minutes * 60_000;
      setLocalSoloOccupied(soloId, minutes, nextEndsAt);
      if (def) {
        doorSystem.setDoorOpen(def.doorId, false);
        setSoloDoorOpen(false);
      }
      showToast(`已设置个人静修时长：${minutes}分钟`);
      void claimSoloRetreatRoom(soloId, minutes, sessionIdRef.current).then((res) => {
        if (!res.ok && res.reason === "occupied") {
          finishSoloSession(false);
          showToast("该精舍已被他人进入静修，请选择其他精舍");
        } else if (res.endsAtMs > 0 && activeSoloRoomIdRef.current === soloId) {
          setLocalSoloOccupied(soloId, minutes, res.endsAtMs);
        }
      });
    };
    const toggleSoloDoor = () => {
      const soloId = activeSoloRoomIdRef.current;
      if (!soloId) return;
      const def = getSoloRoomById(soloId);
      if (!def) return;
      const res = doorSystem.toggleDoor(def.doorId);
      if (res.ok) {
        setSoloDoorOpen(res.isOpen);
        showToast(`${res.isOpen ? "已打开" : "已关闭"} ${res.label}`);
        lastDoorKey = "";
      }
    };
    const toggleSeat = () => {
      if (fp.overview) return;
      if (fp.seated) {
        if (activeSoloRoomIdRef.current) {
          finishSoloSession(false);
        } else {
          standUpFromSeat();
          showToast("已起身");
        }
        return;
      }
      if (!activeSeat) return;
      const soloRoom = activeSeat.kind === "sit" ? getSoloRoomByBuilding(activeSeat.hallId) : null;
      if (soloRoom) {
        const myUid = getCurrentActorUid();
        const curState = retreatRoomsRef.current[soloRoom.roomId];
        if (isRoomEffectivelyOccupied(curState, Date.now()) && curState.occupantUid !== myUid) {
          showToast("有人正在静修，暂不可进入");
          return;
        }
      }
      fp.standOrigin = { x: fp.x, y: fp.y, z: fp.z };
      fp.x = activeSeat.x;
      fp.y = activeSeat.y;
      fp.z = activeSeat.z;
      fp.yaw = THREE.MathUtils.degToRad(activeSeat.yawDeg);
      fp.pitch = -0.04;
      fp.bobPhase = 0;
      fp.lastSpeed = 0;
      fp.seated = activeSeat;
      seatStartedAtMsRef.current = Date.now();
      setSeatedSpot(activeSeat);
      lastSeatKey = activeSeat.id;
      if (soloRoom) {
        const defaultMinutes: RetreatDurationMinutes = 30;
        const initEndsAt = Date.now() + defaultMinutes * 60_000;
        setLocalSoloOccupied(soloRoom.roomId, defaultMinutes, initEndsAt);
        doorSystem.setDoorOpen(soloRoom.doorId, false);
        setSoloDoorOpen(false);
        showToast(`已进入个人静修（${defaultMinutes}分钟）· 房门已自动关闭`);
        void claimSoloRetreatRoom(soloRoom.roomId, defaultMinutes, sessionIdRef.current).then((res) => {
          if (!res.ok && res.reason === "occupied") {
            clearLocalSoloState(soloRoom.roomId, false);
            standUpFromSeat();
            showToast("该精舍刚被他人进入静修，请选择其他精舍");
          } else if (res.endsAtMs > 0 && activeSoloRoomIdRef.current === soloRoom.roomId) {
            setLocalSoloOccupied(soloRoom.roomId, defaultMinutes, res.endsAtMs);
          }
        });
        return;
      }
      showToast(
        activeSeat.kind === "kneel"
          ? "已跪拜 · 按 [C] 或 [Space] 起身"
          : "已进入多人静修 · 按 [C] 或 [Space] 起身",
      );
    };
    const startRitual = (kind: "anjali" | "bow") => {
      if (fp.overview) return;
      if (fp.seated && fp.seated.kind === "sit" && kind === "bow") {
        showToast("请先起身再礼拜");
        return;
      }
      fp.ritualType = kind;
      fp.ritualTimer = 0;
      fp.ritualDuration = kind === "anjali" ? 1.5 : 2.8;
      if (kind === "anjali") {
        showToast("合十礼敬 · 身心清净");
      } else {
        showToast(interactions.recordBow(activeNearby?.spec.id ?? null));
      }
    };
    const triggerIncense = () => {
      if (!activeNearby || (activeNearby.spec.kind !== "altar" && activeNearby.spec.kind !== "summit-censer")) return;
      if (incenseRig.isActive()) return;
      const targetStationId = activeNearby.spec.id;
      showToast("合十起香 · 诚心礼敬");
      incenseRig.startOffering(() => {
        const msg = interactions.offerIncense(targetStationId);
        const mRes = recordPracticeEvent({ action: "offering", note: "上香礼敬" });
        showToast(
          mRes.ok && mRes.awarded > 0 && mRes.profile
            ? `${msg} · 功德 +${mRes.awarded}（总功德 ${mRes.profile.totalMerit}）`
            : mRes.guestBlocked
              ? `${msg}（游客不计功德）`
              : msg,
        );
      });
    };
    const triggerFlowers = () => {
      if (!activeNearby || activeNearby.spec.kind !== "altar") return;
      if (incenseRig.isActive()) return;
      const targetStationId = activeNearby.spec.id;
      showToast("捧莲献花 · 诚心供养");
      incenseRig.startRitual("flowers", () => {
        const msg = interactions.offerFlowers(targetStationId);
        const mRes = recordPracticeEvent({ action: "offering", note: "供花礼敬" });
        showToast(
          mRes.ok && mRes.awarded > 0 && mRes.profile
            ? `${msg} · 功德 +${mRes.awarded}（总功德 ${mRes.profile.totalMerit}）`
            : mRes.guestBlocked
              ? `${msg}（游客不计功德）`
              : msg,
        );
      });
    };
    const triggerLamp = () => {
      if (!activeNearby || activeNearby.spec.kind !== "altar") return;
      if (incenseRig.isActive()) return;
      const targetStationId = activeNearby.spec.id;
      if (!activeNearby.state.lampsLit) {
        showToast("擎灯燃明 · 破暗生光");
        incenseRig.startRitual("lamp", () => {
          const res = interactions.toggleLamp(targetStationId);
          const mRes = recordPracticeEvent({ action: "offering", note: "点灯礼敬" });
          showToast(
            mRes.ok && mRes.awarded > 0 && mRes.profile
              ? `${res.message} · 功德 +${mRes.awarded}（总功德 ${mRes.profile.totalMerit}）`
              : mRes.guestBlocked
                ? `${res.message}（游客不计功德）`
                : res.message,
          );
          lastNearbyKey = "";
        });
      } else {
        const res = interactions.toggleLamp(targetStationId);
        showToast(res.message);
        lastNearbyKey = "";
      }
    };
    const triggerPrimary = () => {
      if (activeShelfId && (!activeNearby || activeNearby.spec.kind === "sutra")) {
        if (document.pointerLockElement) document.exitPointerLock();
        setSutraInitialShelf(activeShelfId);
        setSutraOpen(true);
        return;
      }
      if (!activeNearby) return;
      if (activeNearby.spec.kind === "bell") {
        showToast(interactions.strikeBell(true));
        void audioEngineRef.current?.playTempleSfx(getTempleSfxConfig("bell"));
      } else if (activeNearby.spec.kind === "drum") {
        showToast(interactions.strikeDrum(true));
        void audioEngineRef.current?.playTempleSfx(getTempleSfxConfig("drum"));
      } else if (activeNearby.spec.kind === "sutra") {
        if (document.pointerLockElement) document.exitPointerLock();
        setSutraInitialShelf("all");
        setSutraOpen(true);
      } else {
        triggerIncense();
      }
    };
    const triggerDoor = () => {
      if (!activeDoor) {
        if (activeSoloRoomIdRef.current) toggleSoloDoor();
        return;
      }
      const soloRoom = getSoloRoomByDoor(activeDoor.door.spec.id);
      if (soloRoom) {
        const curState = retreatRoomsRef.current[soloRoom.roomId];
        const myUid = getCurrentActorUid();
        if (isRoomEffectivelyOccupied(curState, Date.now()) && curState.occupantUid !== myUid) {
          showToast("有人正在静修，门已锁闭，暂不可进入");
          return;
        }
      }
      if (!soloRoom && activeDoor.door.isOpen) {
        showToast("大殿与公共殿门保持常开，仅静修区静修房间可关闭");
        return;
      }
      const res = doorSystem.toggleDoor(activeDoor.door.spec.id);
      if (res.ok) {
        if (soloRoom && activeSoloRoomIdRef.current === soloRoom.roomId) {
          setSoloDoorOpen(res.isOpen);
        }
        showToast(`${res.isOpen ? "已打开" : "已关闭"} ${res.label}`);
        lastDoorKey = "";
      }
    };
    const triggerFortune = () => {
      if (fortuneSystem.isShaking()) return;
      if (document.pointerLockElement) document.exitPointerLock();
      const res = fortuneSystem.startDraw(sessionIdRef.current, (record) => {
        setFortuneShaking(false);
        setFortuneResult(record);
        showToast(`求得第 ${record.lot.lotNumber} 签 · ${record.lot.grade}`);
      });
      if (res.started) {
        setFortuneShaking(true);
        setFortuneResult(null);
        showToast("诚心摇签中……");
      }
    };
    const triggerWish = () => {
      if (document.pointerLockElement) document.exitPointerLock();
      setWishSyncTick((n) => n + 1);
      setWishModalOpen(true);
    };

    const bgColorObj = new THREE.Color();
    const cloudTintColor = new THREE.Color();
    const lightningColor = new THREE.Color(0xdcebff);
    let lastSkyKey = "";
    let lastAtmSunKey = "";
    let lastAtmUpdateElapsed = -10;
    let lastSolarUiElapsed = -10;
    let prevLightningBoost = 0;

    const applyAtmosphere = (lightningBoost: number, forceSkyRebuild: boolean) => {
      const env = envStateRef.current;
      const solar = computeV80SolarSnapshot(env, Date.now() + envClockOffsetRef.current);
      const atm = computeAtmosphereVisualParams(solar, env.weatherMode, false);

      bgColorObj.setHex(atm.fogHex);
      if (lightningBoost > 0.005) {
        bgColorObj.lerp(lightningColor, Math.min(0.65, lightningBoost * 0.65));
      }
      if (!(scene.background instanceof THREE.Color)) {
        scene.background = bgColorObj.clone();
      } else {
        scene.background.copy(bgColorObj);
      }

      fog.color.copy(bgColorObj);
      fog.density = atm.fogDensity * (env.weatherMode === "clear" ? 0.8 : 0.92);

      hemiLight.color.setHex(atm.hemiSkyHex);
      hemiLight.groundColor.setHex(atm.hemiGroundHex);
      hemiLight.intensity = atm.hemiIntensity + lightningBoost * 1.4;

      const isNightLight = solar.nightFactor > 0.55;
      const dir = isNightLight ? solar.moonDirection : solar.sunDirection;
      const dirLen = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const dx = dir[0] / dirLen;
      const dy = Math.max(0.16, dir[1] / dirLen);
      const dz = dir[2] / dirLen;
      sunLight.position.set(dx * 220, dy * 220, dz * 220);

      if (isNightLight) {
        sunLight.color.setHex(atm.moonColorHex);
        sunLight.intensity = atm.moonIntensity + lightningBoost * 3.8;
      } else {
        sunLight.color.setHex(atm.sunColorHex);
        sunLight.intensity = atm.sunIntensity + lightningBoost * 3.8;
      }
      if (lightningBoost > 0.005) {
        sunLight.color.lerp(lightningColor, Math.min(0.85, lightningBoost));
      }

      renderer.toneMappingExposure = Math.min(1.25, atm.exposure + lightningBoost * 0.28);
      scene.environmentIntensity = Math.max(0.12, atm.envIntensity * 0.68);
      mats.lanternGlow.emissiveIntensity = 0.65 + atm.lanternGlowIntensity * 1.95;

      cloudTintColor.setHex(atm.cloudTintHex);
      if (lightningBoost > 0.005) {
        cloudTintColor.lerp(lightningColor, Math.min(0.7, lightningBoost * 0.7));
      }
      cloudMatLow.color.copy(cloudTintColor);
      cloudMatHigh.color.copy(cloudTintColor).lerp(lightningColor, 0.16);

      terrain.setSeasonState(solar.season, atm.snowCoverFactor);
      meritWorld.setSeasonState(solar.season, atm.snowCoverFactor);
      const snowMix = Math.min(0.62, atm.snowCoverFactor * 0.62);
      if (solar.season === "winter") {
        mats.bambooFoliage.color.copy(winterBambooFoliageTint).lerp(winterSnowTint, Math.min(0.2, snowMix * 0.35));
        mats.bambooMossStone.color.copy(winterMossStoneTint).lerp(winterSnowTint, snowMix * 0.55);
        mats.mountainEarth.color.copy(winterEarthTint).lerp(winterSnowTint, snowMix * 0.65);
        mats.rockStone.color.copy(baseRockStone).lerp(winterSnowTint, snowMix * 0.5);
      } else if (solar.season === "autumn") {
        mats.bambooFoliage.color.copy(baseBambooFoliage).setRGB(0.28, 0.24, 0.08);
        mats.bambooMossStone.color.copy(baseBambooMoss).lerp(winterEarthTint, 0.25);
        mats.mountainEarth.color.copy(baseMountainEarth).lerp(winterEarthTint, 0.2);
        mats.rockStone.color.copy(baseRockStone);
      } else {
        mats.bambooFoliage.color.copy(baseBambooFoliage);
        mats.bambooMossStone.color.copy(baseBambooMoss);
        mats.mountainEarth.color.copy(baseMountainEarth);
        mats.rockStone.color.copy(baseRockStone);
      }

      const skyKey = `${atm.zenithHex >> 4}|${atm.midSkyHex >> 4}|${atm.horizonHex >> 4}|${atm.groundHex >> 4}`;
      if (forceSkyRebuild || skyKey !== lastSkyKey) {
        lastSkyKey = skyKey;
        const nextTex = createSkyDomeTexture(
          hexNumToCss(atm.zenithHex),
          hexNumToCss(atm.horizonHex),
          hexNumToCss(atm.midSkyHex),
          hexNumToCss(atm.groundHex),
        );
        skyMat.map = nextTex;
        skyMat.needsUpdate = true;
        skyTex.dispose();
        skyTex = nextTex;
      }

      const sunKey = `${Math.round(dx * 20)}|${Math.round(dy * 20)}|${Math.round(dz * 20)}`;
      if (!isSoftwareGl && sunKey !== lastAtmSunKey) {
        lastAtmSunKey = sunKey;
        renderer.shadowMap.needsUpdate = true;
      }

      return solar;
    };

    const applyTime = (preset: TimePreset) => {
      const currentSolar = computeV80SolarSnapshot(
        envStateRef.current,
        Date.now() + envClockOffsetRef.current,
      );
      const targetMin = resolvePresetMinutesForSolar(preset, currentSolar);
      const next: V80EnvironmentState = {
        ...envStateRef.current,
        timeMode: "manual",
        manualMinutesOfDay: targetMin,
        updatedAt: Date.now(),
      };
      envStateRef.current = next;
      envDirtyRef.current = true;
      setEnvState(next);
      setTimePreset(preset);
      const solar = applyAtmosphere(0, true);
      setSolarSnap(solar);
      void fetch("/api/v80/environment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeMode: "manual",
          manualMinutesOfDay: targetMin,
        }),
      }).catch(() => {});
    };

    const toggleOverview = () => {
      fp.overview = !fp.overview;
      setOverviewMode(fp.overview);
      if (fp.overview) {
        if (document.pointerLockElement) document.exitPointerLock();
        controls.enabled = true;
        controls.target.set(16, 4, -20);
        camera.position.set(192, 162, 232);
        controls.update();
        setCurrentPlace("全山鸟瞰视角");
      } else {
        controls.enabled = false;
        syncCameraFirstPerson(0);
        const zn = resolveZoneName(fp.x, fp.z, allZones);
        setCurrentPlace(zn);
        lastPlaceName = zn;
      }
    };

    apiRef.current = {
      applyTime,
      teleport: teleportTo,
      toggleOverview,
      requestPointerLock: () => {
        if (!fp.overview) renderer.domElement.requestPointerLock?.();
      },
      triggerAnjali: () => startRitual("anjali"),
      triggerBow: () => startRitual("bow"),
      triggerIncense,
      triggerFlowers,
      triggerLamp,
      triggerPrimary,
      triggerDoor,
      triggerFortune,
      triggerWish,
      triggerSeatToggle: toggleSeat,
      selectSoloDuration,
      toggleSoloDoor,
      finishSoloSession,
      setDoorOpen: (doorId: string, open: boolean) => {
        doorSystem.setDoorOpen(doorId, open);
        if (activeSoloRoomIdRef.current) {
          const def = getSoloRoomById(activeSoloRoomIdRef.current);
          if (def && def.doorId === doorId) setSoloDoorOpen(open);
        }
      },
      toggleCliffDoor: (doorId: string) => {
        const curUser = auth.currentUser;
        const acceptedDoorIds = getAcceptedCliffDoorIdsForUser(curUser?.uid, curUser?.email);
        const res = meritWorld.toggleDoor(doorId, { uid: curUser?.uid, acceptedDoorIds });
        if (res.ok) {
          showToast(`${res.isOpen ? "已推开" : "已掩上"} ${res.label}`);
        } else if (res.reason) {
          showToast(res.reason);
        }
        lastCliffKey = "";
      },
      jumpToCliffDoor: (doorNumber: number) => {
        const target = meritWorld.getCliffDoorTeleport(doorNumber);
        const curUser = auth.currentUser;
        const room = loadLocalCliffRooms().find((r) => r.doorNumber === doorNumber) ?? null;
        teleportTo({ id: "cliffRooms", label: `崖壁僧房 #${doorNumber}`, x: target.x, z: target.z, yawDeg: target.yawDeg });
        if (!room) {
          showToast(`#${String(doorNumber).padStart(3, "0")} 尚未开辟，仅限达到第 9 阶的修行者付费申请为私有领地。`);
        } else if (!canUserEnterCliffRoom(room, curUser?.uid, curUser?.email)) {
          showToast(`已抵达 #${String(doorNumber).padStart(3, "0")} 门前（私有领地，须接受主人邀请方可推门入室）。`);
        }
      },
    };

    // Keyboard controls (WASD/Arrows walk, Shift sprint, C sit/kneel/stand, G anjali, B bow, O door, Q fortune, E/1 incense/bell/sutra, 2 flower, 3 lamp)
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
        if (k.startsWith("arrow")) e.preventDefault();
        keys.add(k);
        if (fp.overview) {
          fp.overview = false;
          controls.enabled = false;
          setOverviewMode(false);
        }
      } else if (k === "c") {
        toggleSeat();
      } else if (fp.seated && (k === " " || k === "escape")) {
        if (k === " ") e.preventDefault();
        toggleSeat();
      } else if (k === "g") {
        startRitual("anjali");
      } else if (k === "b") {
        startRitual("bow");
      } else if (k === "o") {
        triggerDoor();
      } else if (k === "q") {
        if (activeFortune) triggerFortune();
      } else if (k === "p") {
        if (activeWishRack) triggerWish();
      } else if (k === "e" || k === "1") {
        triggerPrimary();
      } else if (k === "2") {
        triggerFlowers();
      } else if (k === "3") {
        triggerLamp();
      } else if (k === "f" && !fp.overview) {
        renderer.domElement.requestPointerLock?.();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keys.clear();
      dragging = false;
      activeLookPointerId = null;
      touchMoveRef.current = { x: 0, y: 0, sprint: false };
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        keys.clear();
        dragging = false;
        activeLookPointerId = null;
        touchMoveRef.current = { x: 0, y: 0, sprint: false };
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Pre-allocated math helpers outside loop
    const projVec = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    const labelRaycaster = new THREE.Raycaster();
    let rafId: number | null = null;
    let prevMs = performance.now();
    let elapsed = 0;
    let cloudPhase = 0;
    let lastLabelSig = "";
    let lastCamPosKey = "";

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      elapsed += dt;

      const activeWeather = envStateRef.current.weatherMode;
      const targetWind = getWeatherWindStrength(activeWeather);
      V74_WIND_UNIFORMS.uWindStrength.value = THREE.MathUtils.damp(
        V74_WIND_UNIFORMS.uWindStrength.value,
        targetWind,
        1.6,
        dt,
      );
      V74_WIND_UNIFORMS.uWindTime.value = elapsed;

      cloudPhase += dt * (1.0 + V74_WIND_UNIFORMS.uWindStrength.value * 1.8);
      cloudLayerA.position.x = Math.sin(cloudPhase * 0.032) * 14.0;
      cloudLayerA.position.z = Math.cos(cloudPhase * 0.024) * 8.0;
      cloudLayerB.position.x = -Math.sin(cloudPhase * 0.022 + 0.8) * 18.0;
      cloudLayerB.position.z = Math.sin(cloudPhase * 0.018) * 10.0;
      if (buildings.waterMesh) buildings.waterMesh.position.y = -0.1 + Math.sin(elapsed * 1.1) * 0.025;
      if (buildings.lotusPads) buildings.lotusPads.position.y = Math.sin(elapsed * 0.9) * 0.02;

      const fx = weatherFx.update(elapsed, dt, camera, activeWeather);
      const lightningActive = fx.lightningBoost > 0.004 || prevLightningBoost > 0.004;
      if (envDirtyRef.current || lightningActive || elapsed - lastAtmUpdateElapsed >= 1.0) {
        const forceSky = envDirtyRef.current;
        envDirtyRef.current = false;
        lastAtmUpdateElapsed = elapsed;
        const solar = applyAtmosphere(fx.lightningBoost, forceSky);
        if (forceSky || (envPanelOpenRef.current && elapsed - lastSolarUiElapsed >= 15.0)) {
          lastSolarUiElapsed = elapsed;
          setSolarSnap(solar);
        }
      }
      prevLightningBoost = fx.lightningBoost;

      const doorsMoving = doorSystem.isAnimating();
      if (doorsMoving) {
        doorSystem.update(dt);
        if (!isSoftwareGl) renderer.shadowMap.needsUpdate = true;
      }
      interactions.update(dt, elapsed);
      fortuneSystem.update(dt);
      templeMonks.update(dt);
      prayerPlaques.update(elapsed);
      meritWorld.update(dt, camera.position.x, camera.position.z);

      if (!fp.overview) {
        const touch = touchMoveRef.current;
        let moveFwd = touch.y;
        let moveSide = touch.x;
        if (keys.has("w") || keys.has("arrowup")) moveFwd += 1;
        if (keys.has("s") || keys.has("arrowdown")) moveFwd -= 1;
        if (keys.has("d") || keys.has("arrowright")) moveSide += 1;
        if (keys.has("a") || keys.has("arrowleft")) moveSide -= 1;

        if (!fp.seated && (Math.abs(moveFwd) > 1e-4 || Math.abs(moveSide) > 1e-4)) {
          // Camera forward projected horizontally from yaw
          const sinY = Math.sin(fp.yaw);
          const cosY = Math.cos(fp.yaw);
          const fwdX = -sinY;
          const fwdZ = -cosY;
          const rightX = cosY;
          const rightZ = -sinY;

          let mx = fwdX * moveFwd + rightX * moveSide;
          let mz = fwdZ * moveFwd + rightZ * moveSide;
          const mLen = Math.hypot(mx, mz);
          const inputMag = Math.min(1, mLen);
          if (mLen > 1e-6) {
            mx /= mLen;
            mz /= mLen;
          }

          const sprinting = keys.has("shift") || touch.sprint;
          const baseSpeed = sprinting ? V92_FAST_WALK_SPEED_MPS : V92_NORMAL_WALK_SPEED_MPS;
          const speed = baseSpeed * inputMag;
          const totalDist = speed * dt;
          // Sub-step movement into <= 0.16m increments so steep temple stairs (#01 山门殿 etc.) never skip treads or trap under thresholds
          const steps = Math.max(1, Math.ceil(totalDist / 0.16));
          const stepDist = totalDist / steps;
          let moved = false;
          let lastGroundKind: string | undefined;

          for (let s = 0; s < steps; s++) {
            const nextX = fp.x + mx * stepDist;
            const nextZ = fp.z + mz * stepDist;
            const resolved = walkSystem.resolveCollision(nextX, nextZ, fp.y, RADIUS, fp.x, fp.z);
            const nextG = walkSystem.sampleGround(resolved.x, resolved.z, fp.y);

            // Step climb guard: allow generous 0.88m catch onto stairs/threshold landings while blocking sheer walls
            const maxStepUp = nextG.surfaceKind === "stair" || lastGroundKind === "stair" ? 0.88 : 0.65;
            if (nextG.y - fp.y <= maxStepUp && fp.y - nextG.y <= 1.8) {
              fp.x = resolved.x;
              fp.z = resolved.z;
              lastGroundKind = nextG.surfaceKind;
              fp.y = nextG.y;
              moved = true;
            } else {
              break;
            }
          }

          if (moved) {
            fp.lastSpeed = speed;
            fp.bobPhase += dt * (lastGroundKind === "stair" ? 3.2 : keys.has("shift") ? 7.0 : 5.2);
          } else {
            fp.lastSpeed = 0;
            fp.bobPhase = 0;
          }
        } else {
          // Gentle ground-sync guard when idle so nobody can stay trapped below a stair/threshold surface
          if (!fp.seated) {
            const idleG = walkSystem.sampleGround(fp.x, fp.z, fp.y);
            if (
              idleG.source === "walkable" &&
              idleG.y > fp.y + 0.03 &&
              idleG.y - fp.y <= 1.15 &&
              (idleG.surfaceKind === "stair" || idleG.surfaceKind === "interior" || idleG.surfaceKind === "apron")
            ) {
              fp.y = idleG.y;
            }
          }
          fp.lastSpeed = 0;
          fp.bobPhase = 0;
        }

        syncCameraFirstPerson(dt);

        // Update live place name, elevation & proximity interaction / door / seat prompts
        const zn = resolveZoneName(fp.x, fp.z, allZones);
        if (zn !== lastPlaceName) {
          lastPlaceName = zn;
          setCurrentPlace(zn);
        }
        const elevKey = fp.y.toFixed(2);
        if (elevKey !== lastElevKey) {
          lastElevKey = elevKey;
          setElevationText(`${elevKey}m`);
        }
        const near = interactions.findNearest(fp.x, fp.y, fp.z);
        activeNearby = near;
        const nearKey = near ? `${near.spec.id}:${near.state.incenseCount}:${near.state.flowersCount}:${near.state.lampsLit}:${near.state.bellStrikes}` : "";
        if (nearKey !== lastNearbyKey) {
          lastNearbyKey = nearKey;
          setNearby(near);
        }
        const nearDoor = doorSystem.findNearest(fp.x, fp.y, fp.z);
        activeDoor = nearDoor;
        const doorKey = nearDoor ? `${nearDoor.door.spec.id}:${nearDoor.door.isOpen ? 1 : 0}` : "";
        if (doorKey !== lastDoorKey) {
          lastDoorKey = doorKey;
          setNearbyDoor(nearDoor);
        }
        const nearFort = fortuneSystem.findNearest(fp.x, fp.y, fp.z);
        activeFortune = nearFort;
        const fortKey = nearFort ? "1" : "";
        if (fortKey !== lastFortuneKey) {
          lastFortuneKey = fortKey;
          setNearbyFortune(nearFort);
        }
        const nearWish = prayerPlaques.findNearest(fp.x, fp.y, fp.z);
        activeWishRack = nearWish;
        const wishKey = nearWish ? nearWish.rack.id : "";
        if (wishKey !== lastWishKey) {
          lastWishKey = wishKey;
          setNearbyWishRack(nearWish);
        }

        // Nearest interactive prayer cushion (kneel) or pavilion stone bench (sit)
        let nearestSeat: V92SeatSpot | null = null;
        if (!fp.seated) {
          let bestDistSq = 1.55 * 1.55;
          for (let i = 0; i < buildings.seatSpots.length; i++) {
            const seat = buildings.seatSpots[i];
            if (Math.abs(seat.y - fp.y) > 0.65) continue;
            const dx = seat.x - fp.x;
            const dz = seat.z - fp.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              nearestSeat = seat;
            }
          }
        }
        activeSeat = nearestSeat;
        const seatKey = nearestSeat ? nearestSeat.id : "";
        if (seatKey !== lastSeatKey) {
          lastSeatKey = seatKey;
          setNearbySeat(nearestSeat);
        }

        // #19 藏经阁 bookshelf proximity detection (1F & 2F floor-aware!)
        let foundShelf: SutraShelfId | null = null;
        if (zn.includes("藏经阁") && fp.y >= 2.2) {
          const curFloor: 1 | 2 = fp.y >= 11.0 ? 2 : 1;
          let bestShelfDistSq = Infinity;
          for (const sh of SUTRA_SHELVES) {
            if (sh.floor !== curFloor) continue;
            const dx = fp.x - sh.localX;
            const dz = fp.z - (V93_HALL19_Z + sh.localZ);
            const dSq = dx * dx + dz * dz;
            if (dSq <= sh.radiusM * sh.radiusM && dSq < bestShelfDistSq) {
              bestShelfDistSq = dSq;
              foundShelf = sh.id;
            }
          }
        }
        activeShelfId = foundShelf;
        const shelfKey = foundShelf ?? "";
        if (shelfKey !== lastShelfKey) {
          lastShelfKey = shelfKey;
          setNearbyShelfId(foundShelf);
        }

        // Cliffside monastic retreat doorway proximity check (live private-territory authorization)
        const curUserNow = auth.currentUser;
        const acceptedDoorIdsNow = getAcceptedCliffDoorIdsForUser(curUserNow?.uid, curUserNow?.email);
        const nearCliff = meritWorld.findNearestCliffDoor(fp.x, fp.y, fp.z, {
          uid: curUserNow?.uid,
          acceptedDoorIds: acceptedDoorIdsNow,
        });
        const cliffKey = nearCliff
          ? `${nearCliff.doorId}:${nearCliff.isOpen ? 1 : 0}:${nearCliff.access}:${nearCliff.record?.ownerName || ""}`
          : "";
        if (cliffKey !== lastCliffKey) {
          lastCliffKey = cliffKey;
          setNearbyCliffDoor(nearCliff);
        }
      } else {
        fp.lastSpeed = 0;
        controls.update();
      }

      // Broadcast & animate silent frosted-white visitor silhouettes over real /ws/v80-presence WebSocket
      const ghostPosture: V92GhostPosture = fp.seated
        ? fp.seated.kind === "kneel"
          ? "bow"
          : "meditate"
        : fp.ritualType === "bow"
          ? "bow"
          : fp.lastSpeed > 0.25
            ? "walk"
            : "idle";
      ghostPresence.update(dt, elapsed, {
        x: fp.x,
        y: fp.y,
        z: fp.z,
        yawDeg: THREE.MathUtils.radToDeg(fp.yaw),
        speed: fp.lastSpeed,
        posture: ghostPosture,
        zoneId: lastPlaceName || "TEMPLE",
      });

      // Gently glide the single pooled sanctuary PointLight with the player so every hall glows warmly
      if (!fp.overview) {
        visitorHallLight.position.set(fp.x, fp.y + 3.2, fp.z);
        const insideMedicineHall = Math.abs(fp.x - 44) < 12 && Math.abs(fp.z - 30) < 12;
        visitorHallLight.color.setHex(insideMedicineHall ? 0xc8fff0 : 0xffd28c);
        visitorHallLight.intensity = fp.y > 0.3 ? 3.4 : 1.6;
      } else {
        visitorHallLight.intensity = 0;
      }

      if (nowMs - lastLodSyncMs > 500) {
        lastLodSyncMs = nowMs;
        terrain.updateLod(camera.position.x, camera.position.y, camera.position.z);
      }

      renderer.render(scene, camera);

      // Update distance-faded & broadphase-occluded 3D hall name badges (~5 Hz, only re-render React on change!)
      if (nowMs - lastLabelSyncMs > 180) {
        lastLabelSyncMs = nowMs;
        const camKey = `${camera.position.x.toFixed(1)}:${camera.position.y.toFixed(1)}:${camera.position.z.toFixed(1)}:${camera.rotation.y.toFixed(2)}:${camera.rotation.x.toFixed(2)}:${fp.overview ? 1 : 0}`;
        if (camKey !== lastCamPosKey) {
          lastCamPosKey = camKey;
          const cw = container.clientWidth;
          const ch = container.clientHeight;
          const visible: ProjectedLabel[] = [];
          const camX = camera.position.x;
          const camY = camera.position.y;
          const camZ = camera.position.z;
          for (let i = 0; i < buildings.hallLabels.length; i++) {
            const hl = buildings.hallLabels[i];
            const dist3D = Math.hypot(camX - hl.x, camY - hl.y, camZ - hl.z);
            const maxD = fp.overview ? 240 : hl.maxDistM;
            if (dist3D < 8 || dist3D > maxD) continue;
            projVec.set(hl.x, hl.y, hl.z).project(camera);
            if (projVec.z < -1 || projVec.z > 1) continue;
            const sx = (projVec.x * 0.5 + 0.5) * cw;
            const sy = (-projVec.y * 0.5 + 0.5) * ch;
            if (sx < 40 || sx > cw - 40 || sy < 40 || sy > ch - 110) continue;

            // Pure Box3 ray intersection against pre-batch architectural occluder bounds (zero mesh triangle raycasts)
            if (!fp.overview && occluderEntries.length > 0) {
              const segMinX = camX < hl.x ? camX : hl.x;
              const segMaxX = camX > hl.x ? camX : hl.x;
              const segMinZ = camZ < hl.z ? camZ : hl.z;
              const segMaxZ = camZ > hl.z ? camZ : hl.z;
              rayDir.set(hl.x - camX, hl.y - camY, hl.z - camZ).divideScalar(dist3D);
              labelRaycaster.set(camera.position, rayDir);
              const farLimitSq = Math.pow(Math.max(0.5, dist3D - 1.2), 2);
              let occluded = false;
              for (let j = 0; j < occluderEntries.length; j++) {
                const oe = occluderEntries[j];
                if (oe.maxX < segMinX || oe.minX > segMaxX || oe.maxZ < segMinZ || oe.minZ > segMaxZ) continue;
                if (labelRaycaster.ray.intersectBox(oe.box, hitTmp)) {
                  if (hitTmp.distanceToSquared(camera.position) < farLimitSq) {
                    occluded = true;
                    break;
                  }
                }
              }
              if (occluded) continue;
            }

            const op = Math.max(0, Math.min(0.9, 1 - dist3D / maxD));
            visible.push({ id: hl.id, name: hl.name, sx, sy, opacity: op });
            if (visible.length >= 10) break;
          }

          let sig = "";
          for (let i = 0; i < visible.length; i++) {
            const v = visible[i];
            sig += `${v.id}:${Math.round(v.sx)}:${Math.round(v.sy)}:${Math.round(v.opacity * 20)}|`;
          }
          if (sig !== lastLabelSig) {
            lastLabelSig = sig;
            setProjectedLabels(visible);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

      // Render first frame before dismissing loading overlay & starting background wish fetch
      await reportProgress(98, "呈献首帧画卷…");
      if (disposed) return;
      const initialSolar = applyAtmosphere(0, true);
      envDirtyRef.current = false;
      setSolarSnap(initialSolar);
      renderer.render(scene, camera);
      setLoadingProgress(100);
      setSceneReady(true);
      fadeTimer = window.setTimeout(() => setLoadingDismissed(true), 280);

      // Deferred non-critical wish plaque refresh after first paint
      void fetch("/api/v80/wishes")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!wishLoadAborted && data && Array.isArray(data.wishes)) {
            prayerPlaques.refreshPlaques(data.wishes);
          }
        })
        .catch(() => {
          // Keep curated default wooden plaques when backend endpoint is unreachable
        });

      rafId = requestAnimationFrame(tick);

      teardownRuntime = () => {
        prayerPlaquesRefreshRef.current = null;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
        renderer.domElement.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerlockchange", onPointerLockChange);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        window.removeEventListener("blur", onBlur);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("resize", onResize);
        controls.dispose();
        camera.remove(incenseRig.group);
        cloudGeo.dispose();
        cloudMatLow.dispose();
        cloudMatHigh.dispose();
      };
    };

    void boot();

    return () => {
      disposed = true;
      wishLoadAborted = true;
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      teardownRuntime?.();
      for (let i = disposers.length - 1; i >= 0; i--) {
        disposers[i]();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1e2521] select-none">
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Subtle distance-faded floating hall name plaques */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {projectedLabels.map((lbl) => (
          <div
            key={lbl.id}
            style={{
              left: `${lbl.sx}px`,
              top: `${lbl.sy}px`,
              opacity: lbl.opacity,
              transform: "translate(-50%, -100%)",
            }}
            className="absolute rounded bg-[#18201b]/75 px-2 py-0.5 text-[11px] font-medium tracking-[0.08em] text-[#f4e6c7] border border-[#d4a852]/35"
          >
            {lbl.name}
          </div>
        ))}
      </div>

      {/* Top-left refined title & live formal place badge */}
      <div className="pointer-events-none fixed left-3 top-3 z-10 flex flex-col gap-1 sm:left-5 sm:top-4">
        <div className="flex items-center gap-2 text-[#f6efe2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
          <Mountain className="h-4 w-4 text-[#e0b25c]" />
          <span className="text-sm font-semibold tracking-[0.14em] sm:text-base">云上梵境 V9.3</span>
        </div>
        <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[#d9ae5a]/35 bg-[#171f1a]/82 px-2 py-1 text-[11px] text-[#f2e5c9] sm:px-2.5 sm:text-xs">
          <MapPin className="h-3.5 w-3.5 text-[#e0b25c]" />
          <span className="font-medium tracking-[0.05em]">{currentPlace}</span>
          <span className="hidden text-[#c5b99e] sm:inline">· 海拔 {elevationText}</span>
        </div>
        <span className="text-[11px] text-[#e5dccb]/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
          {isTouchUi
            ? "左下摇杆漫步 · 拖动屏幕转视角"
            : `${stats.chunks} 地形 · ${stats.roads} 道路 · ${stats.entities} 建筑 · ${stats.doors} 可开合门 · ${stats.trees} 植栽 · WASD 漫步 · [O] 开关门 · [Q] 求签 · [P] 祈愿`}
        </span>
      </div>

      {/* Top-right compact actions */}
      <div className="fixed right-3 top-3 z-10 flex max-w-[60vw] flex-wrap items-center justify-end gap-1.5 sm:right-5 sm:top-4 sm:max-w-none sm:gap-2">
        {!overviewMode && (
          <button
            type="button"
            onClick={() => apiRef.current?.requestPointerLock()}
            className="hidden cursor-pointer items-center gap-1.5 rounded-md border border-[#d6cfc0]/30 bg-[#1a221d]/86 px-2.5 py-1.5 text-xs font-medium text-[#e5dccb] transition hover:bg-[#27332b] md:flex"
          >
            <MousePointerClick className="h-3.5 w-3.5 text-[#e0b25c]" />
            {pointerLocked ? "已锁视角 (ESC)" : "锁视角漫步 (F)"}
          </button>
        )}
        <button
          type="button"
          onClick={() => apiRef.current?.toggleOverview()}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#e0b25c]/40 bg-[#1a221d]/86 px-3 py-1.5 text-xs font-medium text-[#f4ecdc] transition hover:bg-[#27332b]"
        >
          {overviewMode ? <Compass className="h-3.5 w-3.5 text-[#e0b25c]" /> : <Eye className="h-3.5 w-3.5 text-[#e0b25c]" />}
          {overviewMode ? "第一人称" : "全山鸟瞰"}
        </button>
        <button
          type="button"
          onClick={() => {
            setEnvPanelOpen((v) => {
              const next = !v;
              if (next) setAudioPanelOpen(false);
              return next;
            });
          }}
          className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
            envPanelOpen
              ? "border-[#e0b25c]/70 bg-[#2d3b31] text-[#f8e7c1]"
              : "border-[#d6cfc0]/30 bg-[#1a221d]/86 text-[#e5dccb] hover:bg-[#27332b]"
          }`}
          title="时间 · 昼夜 · 四季 · 实景气候"
        >
          {(() => {
            const WeatherIcon = getWeatherIcon(envState.weatherMode);
            return <WeatherIcon className="h-3.5 w-3.5 text-[#e0b25c]" />;
          })()}
          <span>
            {envState.location.configured && envState.weatherSyncStatus === "live"
              ? `${envState.location.locationName} · ${V80_WEATHER_LABELS[envState.weatherMode]}${
                  envState.cachedTemperatureC !== null
                    ? ` ${Math.round(envState.cachedTemperatureC)}°C`
                    : ""
                }`
              : V80_WEATHER_LABELS[envState.weatherMode]}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAudioPanelOpen((v) => {
              const next = !v;
              if (next) setEnvPanelOpen(false);
              return next;
            });
          }}
          className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
            audioPanelOpen
              ? "border-[#e0b25c]/70 bg-[#2d3b31] text-[#f8e7c1]"
              : "border-[#d6cfc0]/30 bg-[#1a221d]/86 text-[#e5dccb] hover:bg-[#27332b]"
          }`}
          title="寺院背景音控制"
        >
          {audioPrefs.muted ||
          !audioPrefs.enabled ||
          (canChooseCustomAudio && audioPrefs.selectedTrackId === "mute") ||
          isWeatherMutedEffective ? (
            <VolumeX className="h-3.5 w-3.5 text-[#c99588]" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[#e0b25c]" />
          )}
          <span>背景音</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (document.pointerLockElement) document.exitPointerLock();
            setMeritModalOpen(true);
          }}
          title={
            authUser && isEmailVerified
              ? `当前累计总功德：${meritTotal} 分（点击打开功德中心）`
              : "查看功德系统（登录后累计功德分）"
          }
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#e0b25c]/50 bg-[#2b2418]/90 px-2.5 py-1.5 text-xs font-medium text-[#f8e7c1] transition hover:bg-[#3a3020]"
        >
          <Award className="h-3.5 w-3.5 text-[#e6be6a]" />
          <span>功德</span>
          {authUser && isEmailVerified && (
            <span className="tabular-nums font-semibold text-[#f3cb72]">· {meritTotal}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            if (document.pointerLockElement) document.exitPointerLock();
            setAuthModalOpen(true);
          }}
          title={
            authUser && isEmailVerified
              ? `${isAdmin ? "永久系统管理员 · " : ""}查看我的信息、修改名字、退出或切换账号`
              : authUser
                ? "邮箱待验证 · 点击验证、切换账号或退出"
                : "登录或注册账号"
          }
          className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
            authUser && isEmailVerified && isAdmin
              ? "border-[#e6be6a]/75 bg-[#5f231d]/92 text-[#ffecb8] hover:bg-[#742c24]"
              : authUser && isEmailVerified
                ? "border-[#8ec198]/45 bg-[#1b291f]/90 text-[#dff5e4] hover:bg-[#24382a]"
                : authUser
                  ? "border-[#d99d43]/60 bg-[#3a2a16]/92 text-[#fde4ae] hover:bg-[#49341b]"
                  : "border-[#c9953c]/50 bg-[#2c2118]/90 text-[#f6dfb3] hover:bg-[#3b2c20]"
          }`}
        >
          {authUser && isEmailVerified && isAdmin ? (
            <Crown className="h-3.5 w-3.5 text-[#f5d27a]" />
          ) : (
            <User className="h-3.5 w-3.5" />
          )}
          <span className="max-w-[110px] truncate">
            {authUser && isEmailVerified
              ? profile?.displayName || authUser.displayName || authUser.email?.split("@")[0] || "已登录"
              : authUser
                ? "待验证 · 账号"
                : "游客 · 登录"}
          </span>
          {authUser && isEmailVerified && isAdmin && (
            <span className="rounded bg-[#c9953c] px-1 py-0.2 text-[9px] font-bold text-[#171c18]">
              管理
            </span>
          )}
        </button>
        {authUser && isEmailVerified && myCliffRoom && (
          <button
            type="button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              apiRef.current?.jumpToCliffDoor(myCliffRoom.doorNumber);
            }}
            title="直达我的个人静修房间门口"
            className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#e6be6a]/65 bg-[#352a19]/92 px-2.5 py-1.5 text-xs font-medium text-[#fae7bd] transition hover:bg-[#473822]"
          >
            <DoorOpen className="h-3.5 w-3.5 text-[#e6be6a]" />
            <span className="max-w-[120px] truncate">
              {myCliffRoom.ownerName} · {String(myCliffRoom.doorNumber).padStart(3, "0")}号静室
            </span>
          </button>
        )}
        {authUser && isEmailVerified && isAdmin && (
          <button
            type="button"
            onClick={onOpenDiagnostics}
            title="内部工程核验面板（仅管理员可见）"
            className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#d6cfc0]/30 bg-[#1a221d]/86 px-3 py-1.5 text-xs font-medium text-[#e5dccb] transition hover:bg-[#27332b]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#8ec198]" />
            3A 核验
          </button>
        )}
      </div>

      {/* Temple loading overlay with real stage progress (fades smoothly after first frame) */}
      {!loadingDismissed && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#141c17] text-[#f4e6c7] transition-opacity duration-300 ${
            sceneReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <div className="flex flex-col items-center gap-4 px-6 text-center">
            <div className="flex items-center gap-2 text-[#e6be6a]">
              <Mountain className="h-6 w-6" />
              <span className="font-serif text-2xl font-semibold tracking-[0.22em]">云上梵境</span>
            </div>
            <div className="h-1.5 w-64 overflow-hidden rounded-full bg-[#243028] ring-1 ring-[#d4a852]/25">
              <div
                className="h-full rounded-full bg-[#d4a852] transition-[width] duration-200 ease-out"
                style={{ width: `${Math.min(100, Math.max(4, loadingProgress))}%` }}
              />
            </div>
            <div className="flex items-center gap-2 text-xs tracking-[0.08em] text-[#cfc5af]">
              <span>{loadingStage}</span>
              <span className="font-mono text-[#e6be6a]">{loadingProgress}%</span>
            </div>
          </div>
        </div>
      )}

      {/* First-entry browser autoplay consent prompt */}
      {!audioUnlocked && !audioPrefs.promptDismissed && (
        <div className="fixed left-5 top-[106px] z-20 flex max-w-[360px] flex-wrap items-center gap-2.5 rounded-xl border border-[#e0b25c]/45 bg-[#171f1a]/92 px-3.5 py-2.5 text-[11px] text-[#f3e6cc] shadow-xl">
          <Volume2 className="h-4 w-4 shrink-0 text-[#e0b25c]" />
          <div className="min-w-[160px] flex-1 leading-4">
            <div className="font-semibold text-[#f8ecd2]">开启寺院背景音？</div>
            <div className="text-[10px] text-[#bfb195]">
              进入寺院自动播放轻柔诵经声，静修空间自动切换雨声/风声
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUnlockAndEnableAudio}
              className="cursor-pointer rounded-md bg-[#c9953c] px-2.5 py-1 text-[11px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
            >
              开启
            </button>
            <button
              type="button"
              onClick={handleDismissAudioPrompt}
              className="cursor-pointer rounded-md bg-[#2a362e] px-2 py-1 text-[11px] text-[#cfc2a7] hover:bg-[#36453b]"
            >
              暂不
            </button>
          </div>
        </div>
      )}

      {/* Subtle center crosshair in first-person mode */}
      {!overviewMode && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div className="h-1.5 w-1.5 rounded-full border border-[#f5e7c9]/70 bg-[#171f1a]/35" />
        </div>
      )}

      {/* Worship / Offering feedback toast */}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 rounded-md border border-[#e0b25c]/45 bg-[#18211b]/92 px-4 py-2 text-xs font-medium tracking-[0.06em] text-[#f7e7c4] shadow-lg">
          {toast}
        </div>
      )}

      {/* Seated / Kneeling serene bar (locked until standing up) */}
      {!overviewMode && seatedSpot && (() => {
        const seatedSolo = seatedSpot.kind === "sit" ? getSoloRoomByBuilding(seatedSpot.hallId) : null;
        const seatedIsSolo = Boolean(seatedSolo && activeSoloRoomId === seatedSolo.roomId);
        const remainingMs = Math.max(0, soloEndsAtMs - nowTickMs);
        return (
          <div className={`fixed left-1/2 z-10 flex flex-wrap items-center justify-center gap-2 -translate-x-1/2 rounded-lg border border-[#e0b25c]/50 bg-[#171f1a]/92 px-3.5 py-2 text-xs text-[#f5e8cb] shadow-lg ${dockOpen ? "bottom-[176px]" : "bottom-16"}`}>
            <span className="flex items-center gap-1.5 font-medium text-[#e8be68]">
              {seatedSpot.kind === "kneel" ? (
                <>跪拜中 · {seatedSpot.label}</>
              ) : seatedIsSolo ? (
                <>
                  <User className="h-3.5 w-3.5" />
                  个人静修 · 有人正在静修 · {seatedSolo!.name} · {formatCountdownMMSS(remainingMs)}
                </>
              ) : (
                <>
                  <Users className="h-3.5 w-3.5" />
                  多人静修 · {seatedSpot.label}
                </>
              )}
            </span>
            {seatedIsSolo && (
              <>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#e0b25c]" />
                  {RETREAT_DURATION_OPTIONS.map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => apiRef.current?.selectSoloDuration(min)}
                      className={`cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium transition ${
                        soloDurationMin === min
                          ? "bg-[#c9953c] text-[#171f1a]"
                          : "bg-[#263229] text-[#e5dac3] ring-1 ring-[#d6a354]/30 hover:bg-[#334237]"
                      }`}
                    >
                      {min}分钟
                    </button>
                  ))}
                </span>
                <button
                  type="button"
                  onClick={() => apiRef.current?.toggleSoloDoor()}
                  className="flex cursor-pointer items-center gap-1 rounded bg-[#423225] px-2.5 py-1 font-medium text-[#f6e3be] ring-1 ring-[#d6a354]/45 hover:bg-[#574231]"
                >
                  {soloDoorOpen ? <DoorClosed className="h-3.5 w-3.5 text-[#e8be68]" /> : <DoorOpen className="h-3.5 w-3.5 text-[#e8be68]" />}
                  {soloDoorOpen ? "关门 [O]" : "开门 [O]"}
                </button>
              </>
            )}
            {seatedSpot.kind === "sit" && (
              <button
                type="button"
                onClick={() => {
                  void audioEngineRef.current?.playTempleSfx(getTempleSfxConfig("woodfish"));
                  showToast("笃 · 敲击木鱼，收摄心神");
                }}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#4a3922] px-2.5 py-1 font-medium text-[#f8ead0] ring-1 ring-[#dfb45c]/45 hover:bg-[#614b2d]"
              >
                <Bell className="h-3.5 w-3.5 text-[#e8be68]" /> 敲木鱼
              </button>
            )}
            {seatedSpot.kind === "kneel" && (
              <button
                type="button"
                onClick={() => apiRef.current?.triggerBow()}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#7b261c] px-2.5 py-1 font-medium text-[#f8ead0] ring-1 ring-[#dfb45c]/45 hover:bg-[#933024]"
              >
                <Hand className="h-3.5 w-3.5" /> 叩拜 [B]
              </button>
            )}
            <button
              type="button"
              onClick={() => apiRef.current?.triggerSeatToggle()}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#b98431] px-2.5 py-1 font-medium text-[#171f1a] hover:bg-[#cc9842]"
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              {seatedIsSolo ? "停止静修（起身） [C / Space]" : "起身 [C / Space]"}
            </button>
          </div>
        );
      })()}

      {/* Context-aware proximity temple interaction, wishing pavilion, fortune-stick stand, seating & hinged door prompt */}
      {!overviewMode && !seatedSpot && (() => {
        const doorSoloDef = nearbyDoor ? getSoloRoomByDoor(nearbyDoor.door.spec.id) : null;
        const showNearbyDoor = Boolean(nearbyDoor && (doorSoloDef || !nearbyDoor.door.isOpen));
        if (!nearby && !showNearbyDoor && !nearbyFortune && !nearbyWishRack && !nearbySeat && !nearbyShelfId && !nearbyCliffDoor) {
          return null;
        }
        const myUid = getCurrentActorUid();
        const seatMode = nearbySeat && nearbySeat.kind === "sit" ? getMeditationModeLabel(nearbySeat.hallId) : null;
        const seatSoloDef = nearbySeat && seatMode === "solo" ? getSoloRoomByBuilding(nearbySeat.hallId) : null;
        const seatSoloState = seatSoloDef ? retreatRooms[seatSoloDef.roomId] : undefined;
        const seatLockedByOther = Boolean(
          seatSoloState && isRoomEffectivelyOccupied(seatSoloState, nowTickMs) && seatSoloState.occupantUid !== myUid,
        );
        const doorSoloState = doorSoloDef ? retreatRooms[doorSoloDef.roomId] : undefined;
        const doorLockedByOther = Boolean(
          doorSoloState && isRoomEffectivelyOccupied(doorSoloState, nowTickMs) && doorSoloState.occupantUid !== myUid,
        );
        return (
        <div className={`fixed left-1/2 z-10 flex max-w-[92vw] flex-wrap items-center justify-center gap-2 -translate-x-1/2 rounded-lg border border-[#e0b25c]/45 bg-[#171f1a]/90 px-3 py-2 text-xs text-[#f5e8cb] shadow-lg ${dockOpen ? "bottom-[176px]" : isTouchUi ? "bottom-[178px]" : "bottom-16"}`}>
          {nearbySeat && (
            <button
              type="button"
              disabled={seatLockedByOther}
              onClick={() => apiRef.current?.triggerSeatToggle()}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-medium ring-1 ${
                seatLockedByOther
                  ? "cursor-not-allowed bg-[#2c2523] text-[#cbb6ac] ring-[#a85f52]/50"
                  : "cursor-pointer bg-[#364438] text-[#f6e8c8] ring-[#d6a354]/45 hover:bg-[#465748]"
              }`}
            >
              {nearbySeat.kind === "kneel" ? (
                <Hand className="h-3.5 w-3.5 text-[#e8be68]" />
              ) : seatLockedByOther ? (
                <Lock className="h-3.5 w-3.5 text-[#e39686]" />
              ) : seatMode === "solo" ? (
                <User className="h-3.5 w-3.5 text-[#e8be68]" />
              ) : (
                <Users className="h-3.5 w-3.5 text-[#e8be68]" />
              )}
              {nearbySeat.kind === "kneel"
                ? "跪拜 [C]"
                : seatLockedByOther && seatSoloState
                  ? `个人静修 · 有人正在静修 (${formatCountdownMMSS(seatSoloState.endsAtMs - nowTickMs)})`
                  : seatMode === "solo"
                    ? "个人静修 [C]"
                    : "多人静修 [C]"}
            </button>
          )}
          {showNearbyDoor && nearbyDoor && (
            <button
              type="button"
              disabled={doorLockedByOther}
              onClick={() => apiRef.current?.triggerDoor()}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-medium ring-1 ${
                doorLockedByOther
                  ? "cursor-not-allowed bg-[#2c2523] text-[#cbb6ac] ring-[#a85f52]/50"
                  : "cursor-pointer bg-[#423225] text-[#f6e3be] ring-[#d6a354]/45 hover:bg-[#574231]"
              }`}
            >
              {doorLockedByOther ? (
                <Lock className="h-3.5 w-3.5 text-[#e39686]" />
              ) : nearbyDoor.door.isOpen ? (
                <DoorClosed className="h-3.5 w-3.5 text-[#e8be68]" />
              ) : (
                <DoorOpen className="h-3.5 w-3.5 text-[#e8be68]" />
              )}
              {doorLockedByOther && doorSoloState
                ? `个人静修 · 有人正在静修 (${formatCountdownMMSS(doorSoloState.endsAtMs - nowTickMs)}) · 暂不可入`
                : `${nearbyDoor.door.isOpen ? `关闭 ${nearbyDoor.door.spec.label}` : `开启 ${nearbyDoor.door.spec.label}`} [O]`}
            </button>
          )}
          {nearbyFortune && (
            <button
              type="button"
              disabled={fortuneShaking}
              onClick={() => apiRef.current?.triggerFortune()}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#7b261c] px-2.5 py-1 font-medium text-[#f7e5be] ring-1 ring-[#dfb45c]/50 hover:bg-[#933024] disabled:opacity-60"
            >
              <ScrollText className="h-3.5 w-3.5 text-[#f0cb78]" />
              {fortuneShaking ? "摇签中…" : "大雄殿求签 [Q]"}
            </button>
          )}
          {nearbyWishRack && (
            <button
              type="button"
              onClick={() => apiRef.current?.triggerWish()}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#8a4d1e] px-2.5 py-1 font-medium text-[#f9ebd0] ring-1 ring-[#e4b964]/50 hover:bg-[#a25c24]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#f6d388]" />
              {nearbyWishRack.rack.name} · 写祈愿牌 [P]
            </button>
          )}
          {nearbyShelfId && (() => {
            const shelfMeta = SUTRA_SHELVES.find((s) => s.id === nearbyShelfId);
            const actorNow = resolveCurrentActor(auth.currentUser);
            const canSeeAdminOnly =
              actorNow.isSuperAdmin ||
              hasPermission(actorNow, "sutra.edit") ||
              hasPermission(actorNow, "sutra.upload");
            const shelfBooks = sutraList.filter(
              (b) =>
                b.shelfId === nearbyShelfId &&
                (canSeeAdminOnly || b.visibility === "public"),
            );
            return (
              <div className="flex flex-wrap items-center gap-1.5 rounded bg-[#2a2319]/90 px-2.5 py-1 ring-1 ring-[#e0b25c]/45">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#e8be68]" />
                <span className="font-semibold text-[#f8e6be]">
                  {shelfMeta?.label} · {shelfMeta?.subtitle}
                </span>
                {shelfBooks.length > 0 && (
                  <span className="max-w-[260px] truncate text-[11px] text-[#d6c7a8]">
                    （{shelfBooks.map((b) => `《${b.title}》`).join("、")}）
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (document.pointerLockElement) document.exitPointerLock();
                    setSutraInitialShelf(nearbyShelfId);
                    setSutraOpen(true);
                  }}
                  className="cursor-pointer rounded bg-[#b98431] px-2 py-0.5 text-[11px] font-semibold text-[#171f1a] hover:bg-[#cc9842]"
                >
                  浏览经书 [E]
                </button>
              </div>
            );
          })()}
          {nearbyCliffDoor && (
            <button
              type="button"
              onClick={() => apiRef.current?.toggleCliffDoor(nearbyCliffDoor.doorId)}
              className={`flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 font-medium ring-1 ${
                nearbyCliffDoor.access === "owner" || nearbyCliffDoor.access === "invited"
                  ? "bg-[#4a3622] text-[#f8e6be] ring-[#e0b25c]/50 hover:bg-[#5f452c]"
                  : "bg-[#2c211e] text-[#e8c6bc] ring-[#b86f60]/45 hover:bg-[#3c2d28]"
              }`}
            >
              {nearbyCliffDoor.access === "owner" || nearbyCliffDoor.access === "invited" ? (
                nearbyCliffDoor.isOpen ? (
                  <DoorClosed className="h-3.5 w-3.5 text-[#e8be68]" />
                ) : (
                  <DoorOpen className="h-3.5 w-3.5 text-[#e8be68]" />
                )
              ) : (
                <Lock className="h-3.5 w-3.5 text-[#e89c8a]" />
              )}
              {nearbyCliffDoor.access === "owner"
                ? `${nearbyCliffDoor.isOpen ? "掩上" : "推开"} #${String(nearbyCliffDoor.doorNumber).padStart(3, "0")} 我的僧房`
                : nearbyCliffDoor.access === "invited"
                  ? `${nearbyCliffDoor.isOpen ? "掩上" : "推开"} #${String(nearbyCliffDoor.doorNumber).padStart(3, "0")} ${nearbyCliffDoor.record?.ownerName || ""}（已受邀）`
                  : nearbyCliffDoor.access === "locked"
                    ? `已上锁 #${String(nearbyCliffDoor.doorNumber).padStart(3, "0")} ${nearbyCliffDoor.record?.ownerName || ""}（需主人邀请）`
                    : `未开辟石窟 #${String(nearbyCliffDoor.doorNumber).padStart(3, "0")}（私有领地）`}
            </button>
          )}
          {nearby && (
            <>
              <span className="font-medium text-[#e8be68]">{nearby.spec.hallName}</span>
          {nearby.spec.kind === "bell" && (
            <button
              type="button"
              onClick={() => apiRef.current?.triggerPrimary()}
              className="flex cursor-pointer items-center gap-1 rounded bg-[#b98431] px-2.5 py-1 font-medium text-[#171f1a] hover:bg-[#cc9842]"
            >
              <Bell className="h-3.5 w-3.5" /> 敲响晨钟 [E]
            </button>
          )}
          {nearby.spec.kind === "drum" && (
            <button
              type="button"
              onClick={() => apiRef.current?.triggerPrimary()}
              className="flex cursor-pointer items-center gap-1 rounded bg-[#8f2e22] px-2.5 py-1 font-medium text-[#f8ead0] hover:bg-[#a6392b]"
            >
              <Disc className="h-3.5 w-3.5" /> 击响暮鼓 [E]
            </button>
          )}
          {nearby.spec.kind === "sutra" && (
            <button
              type="button"
              onClick={() => apiRef.current?.triggerPrimary()}
              className="flex cursor-pointer items-center gap-1 rounded bg-[#b98431] px-2.5 py-1 font-medium text-[#171f1a] hover:bg-[#cc9842]"
            >
              <BookOpen className="h-3.5 w-3.5" /> 研读藏经 [E]
            </button>
          )}
          {(nearby.spec.kind === "altar" || nearby.spec.kind === "summit-censer") && (
            <>
              <button
                type="button"
                onClick={() => apiRef.current?.triggerIncense()}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#8f2e22] px-2 py-1 font-medium text-[#f8ead0] hover:bg-[#a6392b]"
              >
                <Flame className="h-3 w-3" /> 上香 [E]
              </button>
              {nearby.spec.kind === "altar" && (
                <>
                  <button
                    type="button"
                    onClick={() => apiRef.current?.triggerFlowers()}
                    className="flex cursor-pointer items-center gap-1 rounded bg-[#2d4838] px-2 py-1 text-[#e8f0e4] hover:bg-[#3a5d48]"
                  >
                    <Flower2 className="h-3 w-3" /> 献花 [2]
                  </button>
                  <button
                    type="button"
                    onClick={() => apiRef.current?.triggerLamp()}
                    className={`flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[#f8e6bd] ${
                      nearby.state.lampsLit
                        ? "bg-[#9e7224] hover:bg-[#b5842c]"
                        : "bg-[#6b5020] hover:bg-[#826227]"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" /> {nearby.state.lampsLit ? "熄灯 [3]" : "点灯 [3]"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => apiRef.current?.triggerBow()}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#2b372f] px-2 py-1 text-[#efe3ca] hover:bg-[#39493f]"
              >
                <Hand className="h-3 w-3" /> 拜佛 [B]
              </button>
            </>
          )}
            </>
          )}
        </div>
        );
      })()}

      {/* Mobile / Touch virtual walk joystick + sprint toggle */}
      {isTouchUi &&
        loadingDismissed &&
        !overviewMode &&
        !seatedSpot &&
        !authModalOpen &&
        !meritModalOpen &&
        !sutraOpen &&
        !sutraAdminOpen &&
        !audioAdminOpen &&
        !wishModalOpen &&
        !envPanelOpen &&
        !audioPanelOpen && (
          <V92TouchJoystick
            className={`fixed left-4 z-20 ${dockOpen ? "bottom-[190px]" : "bottom-14"}`}
            onChange={(vec) => {
              touchMoveRef.current = vec;
            }}
          />
        )}

      {/* Collapsible unified bottom dock — full 28-landmark teleport grid only for verified admins */}
      <div className="fixed bottom-4 left-1/2 z-10 -translate-x-1/2">
        <div className="flex flex-col items-center rounded-xl border border-[#e0b25c]/30 bg-[#171f1a]/90 shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 px-4 py-1 text-[11px] font-medium tracking-[0.08em] text-[#e8d9be] hover:text-[#f8ebd0]"
          >
            <span>{authUser && isEmailVerified && isAdmin ? "游览导引 · 礼佛 · 天色" : "礼佛 · 藏经 · 天色"}</span>
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>

          {dockOpen && (
            <div className="flex max-w-[94vw] flex-wrap items-center justify-center gap-1 border-t border-[#e0b25c]/20 px-3 py-2">
              {authUser && isEmailVerified && isAdmin && (
                <>
                  {LANDMARKS.map((lm) => {
                    const active = activeLandmark === lm.id && !overviewMode;
                    return (
                      <button
                        key={lm.id}
                        type="button"
                        onClick={() => apiRef.current?.teleport(lm)}
                        className={`cursor-pointer rounded px-2 py-1 text-[11px] font-medium transition ${
                          active
                            ? "bg-[#c9953c] text-[#171f1a]"
                            : "bg-[#253028] text-[#ebe2d2] hover:bg-[#324136]"
                        }`}
                      >
                        {lm.label}
                      </button>
                    );
                  })}
                  <span className="mx-1 h-4 w-px bg-[#e0b25c]/25" />
                </>
              )}

              <button
                type="button"
                onClick={() => apiRef.current?.triggerAnjali()}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#2b372f] px-2 py-1 text-[11px] text-[#f2e5c9] hover:bg-[#39493f]"
              >
                <Hand className="h-3 w-3 text-[#e0b25c]" /> 合十 [G]
              </button>
              <button
                type="button"
                onClick={() => apiRef.current?.triggerBow()}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#2b372f] px-2 py-1 text-[11px] text-[#f2e5c9] hover:bg-[#39493f]"
              >
                拜佛 [B]
              </button>
              <button
                type="button"
                onClick={() => setSutraOpen(true)}
                className="flex cursor-pointer items-center gap-1 rounded bg-[#2b372f] px-2 py-1 text-[11px] text-[#f2e5c9] hover:bg-[#39493f]"
              >
                <BookOpen className="h-3 w-3 text-[#e0b25c]" /> 藏经
              </button>

              <span className="mx-1 h-4 w-px bg-[#e0b25c]/25" />

              {(
                [
                  { id: "dawn" as const, slot: "dawn" as const, label: "清晨", icon: Sunrise },
                  { id: "noon" as const, slot: "day" as const, label: "白天", icon: Sun },
                  { id: "dusk" as const, slot: "dusk" as const, label: "黄昏", icon: Sunset },
                  { id: "night" as const, slot: "night" as const, label: "夜晚", icon: Moon },
                ]
              ).map(({ id, slot, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleQuickTimePreset(id)}
                  className={`flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] transition ${
                    currentTimeAudioSlot === slot
                      ? "bg-[#e0b25c]/25 text-[#f6d692] ring-1 ring-[#e0b25c]/50"
                      : "bg-[#222c25] text-[#cfc6b5] hover:bg-[#2f3c33]"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              ))}

              <button
                type="button"
                title="返回南麓牌坊"
                onClick={() => apiRef.current?.teleport(LANDMARKS[0])}
                className="flex cursor-pointer items-center rounded bg-[#222c25] p-1.5 text-[#cfc6b5] hover:bg-[#2f3c33]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dignified dark-gold Buddhist fortune-lot result card (isolated per session) */}
      {fortuneResult && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d120f]/60 p-4">
          <div className="relative w-full max-w-md rounded-xl border border-[#dfb45c]/55 bg-[#18201b] p-6 text-[#f5e8cb] shadow-2xl">
            <button
              type="button"
              aria-label="收起签文"
              onClick={() => setFortuneResult(null)}
              className="absolute right-3.5 top-3.5 cursor-pointer rounded p-1 text-[#c9b99a] hover:bg-[#2a362e] hover:text-[#f8ebd0]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-[#e6be6a]">
              <ScrollText className="h-4 w-4" />
              <span className="text-xs tracking-[0.18em]">大雄宝殿 · 禅意灵签</span>
            </div>

            <div className="mt-2 flex items-baseline justify-between border-b border-[#d9ae5a]/25 pb-3">
              <div>
                <div className="text-2xl font-semibold tracking-[0.1em] text-[#f8e7c1]">
                  第 {fortuneResult.lot.lotNumber} 签
                </div>
                <div className="mt-0.5 text-sm text-[#d9c7a4]">{fortuneResult.lot.title}</div>
              </div>
              <span className="rounded border border-[#dfb45c]/55 bg-[#6f231b] px-2.5 py-0.5 text-xs font-medium tracking-[0.12em] text-[#fae7bd]">
                {fortuneResult.lot.grade}
              </span>
            </div>

            <div className="my-4 rounded-lg border border-[#d9ae5a]/20 bg-[#121915] px-4 py-3 text-center">
              <div className="grid grid-cols-1 gap-1.5 font-serif text-base tracking-[0.2em] text-[#f6e3b9]">
                {fortuneResult.lot.poem.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 text-xs leading-relaxed text-[#e4d9c4]">
              <div>
                <span className="font-semibold text-[#e6be6a]">【解签】</span>
                {fortuneResult.lot.interpretation}
              </div>
              <div>
                <span className="font-semibold text-[#e6be6a]">【开示】</span>
                {fortuneResult.lot.advice}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#d9ae5a]/20 pt-3.5 text-[11px] text-[#afa38b]">
              <span>本会话第 {fortuneResult.drawCount} 次求签 · 仅作静心自省</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => apiRef.current?.triggerFortune()}
                  className="cursor-pointer rounded bg-[#7b261c] px-3 py-1.5 font-medium text-[#f8e7c1] ring-1 ring-[#dfb45c]/45 hover:bg-[#933024]"
                >
                  重新抽签
                </button>
                <button
                  type="button"
                  onClick={() => setFortuneResult(null)}
                  className="cursor-pointer rounded bg-[#2a362e] px-3 py-1.5 text-[#e8dcc5] hover:bg-[#36463c]"
                >
                  收起
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Phase 1 Digital Sutra Library Reader Modal (#19 藏经阁) */}
      {sutraOpen && (
        <Suspense fallback={null}>
          <V92DigitalSutraModal
            open={sutraOpen}
            onClose={() => setSutraOpen(false)}
            initialShelfId={sutraInitialShelf}
            isAdmin={(() => {
              const a = resolveCurrentActor(auth.currentUser);
              return a.isSuperAdmin || hasPermission(a, "sutra.edit") || hasPermission(a, "sutra.upload");
            })()}
            onOpenAdmin={() => {
              setSutraOpen(false);
              setSutraAdminOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Reused V8.0 Wishing Pavilion Plaque Modal (Express disk JSON persistence + 3D live rack refresh) */}
      {wishModalOpen && (
        <Suspense fallback={null}>
          <V80PrayerPlaqueModal
            open={wishModalOpen}
            syncTick={wishSyncTick}
            onClose={() => setWishModalOpen(false)}
            onWishesChanged={(wishes) => prayerPlaquesRefreshRef.current?.(wishes)}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {/* Unified 7-row client background sound control panel */}
      {audioPanelOpen && (
        <Suspense fallback={null}>
          <V92AudioControlPanel
            open={audioPanelOpen}
            onClose={() => setAudioPanelOpen(false)}
            prefs={audioPrefs}
            tracks={audioTracks}
            currentPlace={currentPlace}
            currentSceneRule={currentSceneRule}
            majorSceneLabel={currentMajorSceneLabel}
            activeTrack={resolvedAudioTrack}
            audioSourceReason={audioSourceReason}
            timeSlotLabel={currentTimeAudioSlotLabel}
            weatherStatusText={V80_WEATHER_LABELS[envState.weatherMode]}
            audioUnlocked={audioUnlocked}
            canChooseCustomTrack={canChooseCustomAudio}
            isMeditatingInRetreatRoom={isMeditatingInRetreatRoom}
            isAdminUser={isAudioAdminUser}
            onUnlockAndEnable={handleUnlockAndEnableAudio}
            onUpdatePrefs={handleUpdateAudioPrefs}
            onResetPrefs={handleResetAudioPrefs}
            onOpenAdmin={() => {
              setAudioPanelOpen(false);
              setAudioAdminOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Lazy-loaded V8.0 Climate / Weather / Solar / Season Panel */}
      {envPanelOpen && (
        <div className="fixed right-5 top-16 z-30">
          <Suspense fallback={null}>
            <V80EnvironmentPanel
              environment={envState}
              solar={solarSnap}
              onUpdateEnvironment={handleUpdateEnvironment}
              onClose={() => setEnvPanelOpen(false)}
            />
          </Suspense>
        </div>
      )}

      {/* Standalone Background Audio Management Modal (RBAC-gated) */}
      {audioAdminOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#e0b25c]/35 bg-[#141c17] p-4 shadow-2xl">
            <Suspense fallback={null}>
              <V92AudioAdminPanel
                theme="dark"
                externalEngine={audioEngineRef.current}
                actor={resolveCurrentActor(auth.currentUser)}
                onClose={() => setAudioAdminOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* Standalone Digital Sutra Library Management Modal (RBAC-gated) */}
      {sutraAdminOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#e0b25c]/35 bg-[#141c17] p-4 shadow-2xl">
            <Suspense fallback={null}>
              <V92SutraAdminPanel
                theme="dark"
                actor={resolveCurrentActor(auth.currentUser)}
                onClose={() => setSutraAdminOpen(false)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* Auth / Account Center / Name Editor / Switch User / Guest Mode Modal */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <V92AuthEntryModal
            open={authModalOpen}
            initialMode={authInitialMode}
            onClose={() => {
              setGuestAcknowledged(true);
              setAuthModalOpen(false);
            }}
            onContinueAsGuest={() => {
              setGuestAcknowledged(true);
              setAuthModalOpen(false);
              showToast("已以游客身份进入寺院（可自由浏览，不计功德与静修时间）");
            }}
            onAuthenticated={() => {
              setGuestAcknowledged(false);
              setAuthModalOpen(false);
              void syncMyMeritProfileFromCloud();
              showToast("欢迎归山！已开启功德与静修记录。");
            }}
            onSignedOut={() => {
              setGuestAcknowledged(true);
              setAuthModalOpen(false);
            }}
            onOpenAdmin={() => navigate("/admin")}
            onOpenMerit={() => setMeritModalOpen(true)}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {/* Merit / Titles / Cliffside Rooms / Merit Forest / Wall / Good Deeds Center */}
      {meritModalOpen && (
        <Suspense fallback={null}>
          <V92MeritCenterModal
            open={meritModalOpen}
            onClose={() => setMeritModalOpen(false)}
            onOpenAuth={() => {
              setMeritModalOpen(false);
              setAuthModalOpen(true);
            }}
            onJumpToCliffDoor={(num) => apiRef.current?.jumpToCliffDoor(num)}
            onJumpToForest={() => {
              const lm = LANDMARKS.find((l) => l.id === "meritForest");
              if (lm) apiRef.current?.teleport(lm);
            }}
            onNotify={showToast}
          />
        </Suspense>
      )}
    </div>
  );
}
