import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  Armchair,
  ArrowUpFromLine,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Disc,
  DoorClosed,
  DoorOpen,
  Eye,
  Flame,
  Flower2,
  Hand,
  MapPin,
  Mountain,
  MousePointerClick,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from "lucide-react";
import { V74_WALKER_SPEC } from "@/v74Temple/v74BaselineData";
import { V74_WIND_UNIFORMS } from "@/v74Temple/v74TreePrototypes";
import { V80SutraReaderModal } from "@/v80Sutra/V80SutraReaderModal";
import { V80PrayerPlaqueModal } from "@/v80Wishes/V80PrayerPlaqueModal";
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
import type { V92SeatSpot, V92ZoneNameBounds } from "../world/v92WorldTypes";

type TimePreset = "dawn" | "noon" | "dusk";

const V92_NORMAL_WALK_SPEED_MPS = 1.55;
const V92_FAST_WALK_SPEED_MPS = 2.8;

interface Landmark {
  id: string;
  label: string;
  x: number;
  z: number;
  yawDeg: number; // 0 = facing north (-Z) in first-person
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
};

function createSkyDomeTexture(zenith: string, horizon: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, zenith);
  grad.addColorStop(0.48, horizon);
  grad.addColorStop(0.55, horizon);
  grad.addColorStop(1.0, "#3b463d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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
  const [dockOpen, setDockOpen] = useState(true);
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
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);
  const [stats, setStats] = useState({ chunks: 48, roads: 60, entities: 54, doors: 0, trees: 0 });
  const prayerPlaquesRefreshRef = useRef<((wishes: import("@/v80Wishes/v80WishTypes").V80PrayerWishItem[]) => void) | null>(null);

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

  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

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
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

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

    const maxAniso = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY_PRESETS.dawn.bg);
    const fog = new THREE.FogExp2(SKY_PRESETS.dawn.fog, SKY_PRESETS.dawn.fogDensity);
    scene.fog = fog;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.56;

    let skyTex = createSkyDomeTexture(SKY_PRESETS.dawn.zenith, SKY_PRESETS.dawn.horizon);
    const skyGeo = new THREE.SphereGeometry(860, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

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

    // Build V9.2 World (inheriting mature V7.4 PBR mats, curved roofs, dougong, botanical LOD trees, statues & plaques)
    const mats = createV92MaterialLibrary(maxAniso);
    const roads = buildV92Roads(bundle, mats);
    const terrain = buildV92Terrain(bundle, mats, roads.walkables);
    const buildings = buildV92Buildings(bundle, mats);
    const doorSystem = createV92DoorSystem(buildings.doorSpecs, mats);
    const interactions = createV92InteractionSystem(
      buildings.offeringStations,
      mats,
      buildings.bellAssembly,
    );
    const fortuneSystem = createV92FortuneSystem(mats);
    const prayerPlaques = buildV92PrayerPlaques(mats);
    const incenseRig = createV92IncenseRig(mats);
    const ghostPresence = createV92GhostPresence(scene);
    prayerPlaquesRefreshRef.current = prayerPlaques.refreshPlaques;

    // Load persisted wishes from local Express disk JSON API (graceful offline fallback if unavailable)
    let wishLoadAborted = false;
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

    const allZones = [...roads.zoneNames, ...buildings.zoneNames];
    const walkSystem = createV92WalkSystem(
      bundle,
      terrain.sampler,
      [...roads.walkables, ...buildings.walkables],
      [
        ...terrain.colliders,
        ...roads.colliders,
        ...buildings.colliders,
        ...doorSystem.colliders,
        ...interactions.colliders,
        ...fortuneSystem.colliders,
        ...prayerPlaques.colliders,
      ],
    );

    scene.add(
      terrain.group,
      roads.group,
      buildings.group,
      doorSystem.group,
      interactions.group,
      fortuneSystem.group,
      prayerPlaques.group,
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

    // Multi-tier billowing cloud sea (64 soft layered puffs at Y=33..45m surrounding the 58m summit peak!)
    const cloudGroup = new THREE.Group();
    const cloudLayerA = new THREE.Group();
    const cloudLayerB = new THREE.Group();
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudMatLow = new THREE.MeshStandardMaterial({
      color: 0xf4eee6,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.56,
    });
    const cloudMatHigh = new THREE.MeshStandardMaterial({
      color: 0xfff8ee,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.42,
    });
    for (let i = 0; i < 64; i++) {
      const ringIdx = i % 3;
      const ang = (i / 64) * Math.PI * 2 + ringIdx * 0.37;
      const rad = ringIdx === 0 ? 52 + (i % 5) * 9 : ringIdx === 1 ? 102 + (i % 6) * 11 : 152 + (i % 7) * 8;
      const isUpper = i % 2 === 0;
      const puff = new THREE.Mesh(cloudGeo, isUpper ? cloudMatHigh : cloudMatLow);
      const sx = 20 + (i % 5) * 5.8;
      const sy = isUpper ? 3.8 + (i % 3) * 1.4 : 4.8 + (i % 3) * 1.8;
      const sz = 14 + (i % 4) * 4.5;
      puff.scale.set(sx, sy, sz);
      puff.position.set(
        V93_SUMMIT_CENTER_X + Math.cos(ang) * rad,
        isUpper ? 40.5 + (i % 4) * 1.45 : 33.2 + (i % 4) * 1.65,
        V93_SUMMIT_CENTER_Z + Math.sin(ang) * (rad * 0.86),
      );
      if (isUpper) cloudLayerB.add(puff);
      else cloudLayerA.add(puff);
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
    let lastPlaceName = "";
    let lastElevKey = "";
    let lastNearbyKey = "";
    let lastDoorKey = "";
    let lastFortuneKey = "";
    let lastWishKey = "";
    let lastSeatKey = "";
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
      fp.smoothGroundY = dt > 0 ? THREE.MathUtils.damp(fp.smoothGroundY, fp.y, 16, dt) : fp.y;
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
      const g = walkSystem.sampleGround(lm.x, lm.z);
      const safe = walkSystem.resolveCollision(lm.x, lm.z, g.y, RADIUS);
      const safeG = safe.blocked ? walkSystem.sampleGround(safe.x, safe.z) : g;
      fp.x = safe.x;
      fp.y = safeG.y;
      fp.z = safe.z;
      fp.yaw = THREE.MathUtils.degToRad(lm.yawDeg);
      fp.pitch = 0.03;
      fp.bobPhase = 0;
      fp.ritualType = null;
      fp.ritualTimer = 0;
      fp.ritualDuration = 0;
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

    // Mouse look (works smoothly BOTH with pointer lock AND simple click-drag!)
    let dragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (fp.overview || e.button !== 0) return;
      dragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (fp.overview) return;
      if (document.pointerLockElement === renderer.domElement) {
        fp.yaw -= e.movementX * 0.0024;
        fp.pitch = THREE.MathUtils.clamp(fp.pitch - e.movementY * 0.0022, -1.22, 1.22);
      } else if (dragging) {
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        fp.yaw -= dx * 0.0036;
        fp.pitch = THREE.MathUtils.clamp(fp.pitch - dy * 0.0032, -1.22, 1.22);
      }
    };
    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === renderer.domElement);
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerlockchange", onPointerLockChange);

    // Interaction triggers
    const toggleSeat = () => {
      if (fp.overview) return;
      if (fp.seated) {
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
        showToast("已起身");
        return;
      }
      if (!activeSeat) return;
      fp.standOrigin = { x: fp.x, y: fp.y, z: fp.z };
      fp.x = activeSeat.x;
      fp.y = activeSeat.y;
      fp.z = activeSeat.z;
      fp.yaw = THREE.MathUtils.degToRad(activeSeat.yawDeg);
      fp.pitch = -0.04;
      fp.bobPhase = 0;
      fp.lastSpeed = 0;
      fp.seated = activeSeat;
      setSeatedSpot(activeSeat);
      lastSeatKey = activeSeat.id;
      showToast(
        activeSeat.kind === "kneel"
          ? "已跪拜 · 按 [C] 或 [Space] 起身"
          : "已进入静修 · 按 [C] 或 [Space] 起身",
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
        showToast(interactions.offerIncense(targetStationId));
      });
    };
    const triggerFlowers = () => {
      if (!activeNearby || activeNearby.spec.kind !== "altar") return;
      showToast(interactions.offerFlowers(activeNearby.spec.id));
    };
    const triggerLamp = () => {
      if (!activeNearby || activeNearby.spec.kind !== "altar") return;
      const res = interactions.toggleLamp(activeNearby.spec.id);
      showToast(res.message);
      lastNearbyKey = "";
    };
    const triggerPrimary = () => {
      if (!activeNearby) return;
      if (activeNearby.spec.kind === "bell") {
        showToast(interactions.strikeBell());
      } else if (activeNearby.spec.kind === "drum") {
        showToast(interactions.strikeDrum());
      } else if (activeNearby.spec.kind === "sutra") {
        if (document.pointerLockElement) document.exitPointerLock();
        setSutraOpen(true);
      } else {
        triggerIncense();
      }
    };
    const triggerDoor = () => {
      if (!activeDoor) return;
      const res = doorSystem.toggleDoor(activeDoor.door.spec.id);
      if (res.ok) {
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

    const applyTime = (preset: TimePreset) => {
      const p = SKY_PRESETS[preset];
      scene.background = new THREE.Color(p.bg);
      fog.color.setHex(p.fog);
      fog.density = p.fogDensity;
      hemiLight.color.setHex(p.hemiSky);
      hemiLight.groundColor.setHex(p.hemiGround);
      hemiLight.intensity = p.hemiInt;
      sunLight.color.setHex(p.sunColor);
      sunLight.intensity = p.sunInt;
      sunLight.position.set(...p.sunPos);
      renderer.toneMappingExposure = p.exposure;
      mats.lanternGlow.emissiveIntensity = p.lanternInt;

      const nextTex = createSkyDomeTexture(p.zenith, p.horizon);
      skyMat.map = nextTex;
      skyMat.needsUpdate = true;
      skyTex.dispose();
      skyTex = nextTex;
      if (!isSoftwareGl) renderer.shadowMap.needsUpdate = true;
      setTimePreset(preset);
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
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        keys.clear();
        dragging = false;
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
    let disposed = false;
    let prevMs = performance.now();
    let elapsed = 0;
    let lastLabelSig = "";
    let lastCamPosKey = "";

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      elapsed += dt;

      cloudLayerA.position.x = Math.sin(elapsed * 0.032) * 14.0;
      cloudLayerA.position.z = Math.cos(elapsed * 0.024) * 8.0;
      cloudLayerB.position.x = -Math.sin(elapsed * 0.022 + 0.8) * 18.0;
      cloudLayerB.position.z = Math.sin(elapsed * 0.018) * 10.0;
      if (buildings.waterMesh) buildings.waterMesh.position.y = -0.1 + Math.sin(elapsed * 1.1) * 0.025;
      if (buildings.lotusPads) buildings.lotusPads.position.y = Math.sin(elapsed * 0.9) * 0.02;
      V74_WIND_UNIFORMS.uWindTime.value = elapsed;
      const doorsMoving = doorSystem.isAnimating();
      if (doorsMoving) {
        doorSystem.update(dt);
        if (!isSoftwareGl) renderer.shadowMap.needsUpdate = true;
      }
      interactions.update(dt, elapsed);
      fortuneSystem.update(dt);
      prayerPlaques.update(elapsed);

      if (!fp.overview) {
        let moveFwd = 0;
        let moveSide = 0;
        if (keys.has("w") || keys.has("arrowup")) moveFwd += 1;
        if (keys.has("s") || keys.has("arrowdown")) moveFwd -= 1;
        if (keys.has("d") || keys.has("arrowright")) moveSide += 1;
        if (keys.has("a") || keys.has("arrowleft")) moveSide -= 1;

        if (!fp.seated && (moveFwd !== 0 || moveSide !== 0)) {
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
          if (mLen > 1e-6) {
            mx /= mLen;
            mz /= mLen;
          }

          const speed = keys.has("shift") ? V92_FAST_WALK_SPEED_MPS : V92_NORMAL_WALK_SPEED_MPS;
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

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      wishLoadAborted = true;
      prayerPlaquesRefreshRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      doorSystem.dispose();
      interactions.dispose();
      incenseRig.dispose();
      camera.remove(incenseRig.group);
      fortuneSystem.dispose();
      prayerPlaques.dispose();
      ghostPresence.dispose();
      terrain.dispose();
      roads.dispose();
      buildings.dispose();
      mats.dispose();
      cloudGeo.dispose();
      cloudMatLow.dispose();
      cloudMatHigh.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      skyTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1e2521] select-none">
      <div ref={mountRef} className="h-full w-full" />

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
      <div className="pointer-events-none fixed left-5 top-4 z-10 flex flex-col gap-1">
        <div className="flex items-center gap-2 text-[#f6efe2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
          <Mountain className="h-4 w-4 text-[#e0b25c]" />
          <span className="text-base font-semibold tracking-[0.14em]">云上梵境 V9.3</span>
        </div>
        <div className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[#d9ae5a]/35 bg-[#171f1a]/82 px-2.5 py-1 text-xs text-[#f2e5c9]">
          <MapPin className="h-3.5 w-3.5 text-[#e0b25c]" />
          <span className="font-medium tracking-[0.05em]">{currentPlace}</span>
          <span className="text-[#c5b99e]">· 海拔 {elevationText}</span>
        </div>
        <span className="text-[11px] text-[#e5dccb]/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
          {stats.chunks} 地形 · {stats.roads} 道路 · {stats.entities} 建筑 · {stats.doors} 可开合门 · {stats.trees} 植栽 · WASD 漫步 · [O] 开关门 · [Q] 求签 · [P] 祈愿
        </span>
      </div>

      {/* Top-right compact actions */}
      <div className="fixed right-5 top-4 z-10 flex items-center gap-2">
        {!overviewMode && (
          <button
            type="button"
            onClick={() => apiRef.current?.requestPointerLock()}
            className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#d6cfc0]/30 bg-[#1a221d]/86 px-2.5 py-1.5 text-xs font-medium text-[#e5dccb] transition hover:bg-[#27332b]"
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
          onClick={onOpenDiagnostics}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#d6cfc0]/30 bg-[#1a221d]/86 px-3 py-1.5 text-xs font-medium text-[#e5dccb] transition hover:bg-[#27332b]"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#8ec198]" />
          3A 核验
        </button>
      </div>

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
      {!overviewMode && seatedSpot && (
        <div className={`fixed left-1/2 z-10 flex flex-wrap items-center justify-center gap-2 -translate-x-1/2 rounded-lg border border-[#e0b25c]/50 bg-[#171f1a]/92 px-3.5 py-2 text-xs text-[#f5e8cb] shadow-lg ${dockOpen ? "bottom-[176px]" : "bottom-16"}`}>
          <span className="font-medium text-[#e8be68]">
            {seatedSpot.kind === "kneel" ? `跪拜中 · ${seatedSpot.label}` : `静修中 · ${seatedSpot.label}`}
          </span>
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
            <ArrowUpFromLine className="h-3.5 w-3.5" /> 起身 [C / Space]
          </button>
        </div>
      )}

      {/* Context-aware proximity temple interaction, wishing pavilion, fortune-stick stand, seating & hinged door prompt */}
      {!overviewMode && !seatedSpot && (nearby || nearbyDoor || nearbyFortune || nearbyWishRack || nearbySeat) && (
        <div className={`fixed left-1/2 z-10 flex flex-wrap items-center justify-center gap-2 -translate-x-1/2 rounded-lg border border-[#e0b25c]/45 bg-[#171f1a]/90 px-3 py-2 text-xs text-[#f5e8cb] shadow-lg ${dockOpen ? "bottom-[176px]" : "bottom-16"}`}>
          {nearbySeat && (
            <button
              type="button"
              onClick={() => apiRef.current?.triggerSeatToggle()}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#364438] px-2.5 py-1 font-medium text-[#f6e8c8] ring-1 ring-[#d6a354]/45 hover:bg-[#465748]"
            >
              {nearbySeat.kind === "kneel" ? (
                <Hand className="h-3.5 w-3.5 text-[#e8be68]" />
              ) : (
                <Armchair className="h-3.5 w-3.5 text-[#e8be68]" />
              )}
              {nearbySeat.kind === "kneel" ? "跪拜" : "静修"} [C]
            </button>
          )}
          {nearbyDoor && (
            <button
              type="button"
              onClick={() => apiRef.current?.triggerDoor()}
              className="flex cursor-pointer items-center gap-1.5 rounded bg-[#423225] px-2.5 py-1 font-medium text-[#f6e3be] ring-1 ring-[#d6a354]/45 hover:bg-[#574231]"
            >
              {nearbyDoor.door.isOpen ? <DoorClosed className="h-3.5 w-3.5 text-[#e8be68]" /> : <DoorOpen className="h-3.5 w-3.5 text-[#e8be68]" />}
              {nearbyDoor.door.isOpen ? `关闭 ${nearbyDoor.door.spec.label}` : `开启 ${nearbyDoor.door.spec.label}`} [O]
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
      )}

      {/* Collapsible unified bottom dock (solid translucent, zero backdrop-filter over WebGL) */}
      <div className="fixed bottom-4 left-1/2 z-10 -translate-x-1/2">
        <div className="flex flex-col items-center rounded-xl border border-[#e0b25c]/30 bg-[#171f1a]/90 shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 px-4 py-1 text-[11px] font-medium tracking-[0.08em] text-[#e8d9be] hover:text-[#f8ebd0]"
          >
            <span>游览导引 · 礼佛 · 天色</span>
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>

          {dockOpen && (
            <div className="flex max-w-[94vw] flex-wrap items-center justify-center gap-1 border-t border-[#e0b25c]/20 px-3 py-2">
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
                  { id: "dawn", label: "晨曦", icon: Sunrise },
                  { id: "noon", label: "正午", icon: Sun },
                  { id: "dusk", label: "暮霞", icon: Sunset },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => apiRef.current?.applyTime(id)}
                  className={`flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] transition ${
                    timePreset === id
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

      {/* Inherited mature V8.0 Scripture Library Reader Modal */}
      <V80SutraReaderModal open={sutraOpen} onClose={() => setSutraOpen(false)} />

      {/* Reused V8.0 Wishing Pavilion Plaque Modal (Express disk JSON persistence + 3D live rack refresh) */}
      <V80PrayerPlaqueModal
        open={wishModalOpen}
        syncTick={wishSyncTick}
        onClose={() => setWishModalOpen(false)}
        onWishesChanged={(wishes) => prayerPlaquesRefreshRef.current?.(wishes)}
        onNotify={showToast}
      />
    </div>
  );
}
