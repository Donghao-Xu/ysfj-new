import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import * as THREE from "three";
import {
  probeSpatialWebCapabilities,
  type WebGLCapabilityReport,
} from "@/spatial/spatialAssetLoader";
import { SpatialCameraController } from "@/spatial/spatialCameraController";
import {
  createSpatialCollisionDebugLayer,
  type SpatialCollisionDebugHandle,
} from "@/spatial/spatialCollisionDebug";
import {
  SpatialCollisionSystem,
  type CollisionStepReport,
} from "@/spatial/spatialCollisionSystem";
import {
  normalizeYawDeg,
  smoothLookAngles,
  smoothMovementInput,
  stepSpatialNavigation,
  type SpatialCameraPose,
  type SpatialMovementInput,
} from "@/spatial/spatialNavigation";
import type { CollisionProxy } from "@/spatial/spatialCollisionConfig";
import {
  collectSpatialDeviceSnapshot,
  computeFrameWindowStats,
  type SpatialDeviceSnapshot,
} from "@/spatial/spatialPerformance";
import {
  V74_CLOUD_PLATFORM,
  V74_INITIAL_SPAWN,
  V74_WALKER_SPEC,
  findNearestBuildingAtPoint,
  findV74ZoneForPoint,
  type V74BuildingRecord,
  type V74ZoneSpec,
} from "@/v74Temple/v74BaselineData";
import { buildV74CollisionConfig } from "@/v74Temple/v74CollisionConfig";
import {
  buildV74TempleScene,
  findNearestV74Interaction,
  type BuiltV74TempleScene,
  type V74AtmosphereMode,
  type V74InteractionAnchor,
} from "@/v74Temple/v74TempleScene";
import type { V80SpatialAudioEngine } from "@/v80Audio/v80SpatialAudioEngine";
import type { V80EnvironmentState } from "@/v80Environment/v80EnvironmentTypes";
import type { V80SolarSnapshot } from "@/v80Environment/v80SolarAstronomy";
import {
  V80_MEDITATION_ROOMS,
  findNearestMeditationCushion,
  findV80MeditationRoomAt,
  getV80SoloRoomLockProxies,
} from "@/v80Meditation/v80MeditationCompound";
import { V80PresenceClient } from "@/v80Multiplayer/v80PresenceClient";
import type { V80Posture } from "@/v80Multiplayer/v80PresenceTypes";
import {
  V80LocalPlayerAvatar,
  V80VisitorAvatarManager,
} from "@/v80Multiplayer/v80VisitorAvatars";
import type {
  V80NearbyOfferingStation,
  V80OfferingAction,
} from "@/v80Offerings/v80OfferingSystem";
import type { V80PrayerWishItem } from "@/v80Wishes/v80WishTypes";

export type V74RendererStatus =
  | { state: "loading"; message: string }
  | { state: "ready" }
  | { state: "error"; message: string };

export type V74QualityProfile = "auto" | "desktop" | "mobile";

export type V74RenderMetrics = {
  fps: number;
  fpsMin: number;
  fpsMax: number;
  avgFrameMs: number;
  p95FrameMs: number;
  cpuRenderMs: number;
  loadMs: number;
  effectiveProfile: "desktop" | "mobile";
  triangles: number;
  drawCalls: number;
  geometriesCount: number;
  texturesCount: number;
  renderWidth: number;
  renderHeight: number;
  renderPixelRatio: number;
  isSoftwareGl: boolean;
  pose: SpatialCameraPose;
  feetY: number;
  groundModeLabel: string;
  groundSurfaceLabel: string;
  raycastHit: boolean;
  currentZone: V74ZoneSpec;
  nearestBuilding: {
    building: V74BuildingRecord;
    isInside: boolean;
    distanceMeters: number;
  } | null;
  nearbyInteraction: (V74InteractionAnchor & { distance: number }) | null;
  nearbyOffering: V80NearbyOfferingStation | null;
  boundaryNotice: string | null;
  isColliding: boolean;
  slideActive: boolean;
  contactLabels: string[];
  sceneStats: BuiltV74TempleScene["stats"];
  capabilities: WebGLCapabilityReport;
  device: SpatialDeviceSnapshot;
  atCloudSummit: boolean;
  wsConnected: boolean;
  onlineTotalCount: number;
  zoneVisitorCount: number;
  occupiedSoloRoomsCount: number;
  wishSyncTick: number;
  solarSnapshot: V80SolarSnapshot;
  isUnderRoof: boolean;
  cameraMode: "1p" | "3p";
  meditationPhase: "none" | "sitting_down" | "meditating" | "standing_up";
};

export type V74LandmarkPreset = {
  id: string;
  label: string;
  subtitle: string;
  position: [number, number, number];
  yawDeg: number;
  pitchDeg: number;
};

export type V74TempleRendererHandle = {
  setVirtualMovement: (next: Partial<SpatialMovementInput>) => void;
  resetToSpawn: () => void;
  jumpToPose: (pos: [number, number, number], yawDeg?: number, pitchDeg?: number) => void;
  triggerNearestInteraction: () => string | null;
  triggerOffering: (action: V80OfferingAction) => string | null;
  refreshPrayerPlaques: (wishes: readonly V80PrayerWishItem[]) => void;
  setAtmosphereMode: (mode: V74AtmosphereMode) => void;
  applyEnvironmentState: (env: V80EnvironmentState, offsetMs?: number) => void;
  setCloudSeaDense: (dense: boolean) => void;
  requestPointerLock: () => void;
};

type Props = {
  paused: boolean;
  speedMetersPerSec: number;
  shadowsEnabled: boolean;
  lodEnabled: boolean;
  qualityProfile?: V74QualityProfile;
  debugCollision: boolean;
  invertHorizontalDrag: boolean;
  invertVerticalDrag: boolean;
  cloudSeaDense: boolean;
  seatedMeditation: boolean;
  cameraMode?: "1p" | "3p";
  spatialAudioEngine?: V80SpatialAudioEngine | null;
  onEnvironmentUpdate?: (env: V80EnvironmentState, offsetMs: number) => void;
  onStatusChange: (status: V74RendererStatus) => void;
  onMetricsUpdate: (metrics: V74RenderMetrics) => void;
  onPointerLockChange: (locked: boolean) => void;
  onTogglePause: () => void;
  onInteractionFeedback: (msg: string) => void;
  onOpenModal?: (modal: "prayer-wall" | "sutra-library") => void;
};

const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _sizeBuf = new THREE.Vector2();
const _chaseDownRay = new THREE.Raycaster();
const _chaseDownOrigin = new THREE.Vector3();
const _chaseDownDir = new THREE.Vector3(0, -1, 0);
const _chaseDownHits: THREE.Intersection[] = [];

function intersectRayWithBoxProxy(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  rotYDeg: number,
): number {
  const rad = (rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rx = ox - cx;
  const rz = oz - cz;
  const lox = rx * cos - rz * sin;
  const loy = oy - cy;
  const loz = rx * sin + rz * cos;

  const ldx = dx * cos - dz * sin;
  const ldy = dy;
  const ldz = dx * sin + dz * cos;

  let tMin = 0;
  let tMax = 1;

  const checkAxis = (p: number, d: number, half: number): boolean => {
    if (Math.abs(d) < 1e-6) {
      return p >= -half && p <= half;
    }
    let t1 = (-half - p) / d;
    let t2 = (half - p) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    return tMin <= tMax;
  };

  if (!checkAxis(lox, ldx, hx)) return 1;
  if (!checkAxis(loy, ldy, hy)) return 1;
  if (!checkAxis(loz, ldz, hz)) return 1;
  return tMin >= 0.05 && tMin < 1 ? tMin : 1;
}

function clampCameraOutOfWalls(
  camX: number,
  camY: number,
  camZ: number,
  proxies: readonly CollisionProxy[],
  clearance: number,
  out: THREE.Vector3,
): void {
  let x = camX;
  let z = camZ;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < proxies.length; i++) {
      const p = proxies[i];
      if (p.kind !== "box") continue;
      if (p.category !== "building" && p.category !== "wall") continue;
      const halfY = p.size[1] * 0.5;
      if (camY < p.center[1] - halfY || camY > p.center[1] + halfY) continue;

      const rotRad = ((p.rotationYDeg ?? 0) * Math.PI) / 180;
      const cos = Math.cos(rotRad);
      const sin = Math.sin(rotRad);
      const dx = x - p.center[0];
      const dz = z - p.center[2];
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      const hx = p.size[0] * 0.5 + clearance;
      const hz = p.size[2] * 0.5 + clearance;
      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        const penX = hx - Math.abs(lx);
        const penZ = hz - Math.abs(lz);
        let pushLx = lx;
        let pushLz = lz;
        if (penX < penZ) {
          pushLx = lx >= 0 ? hx : -hx;
        } else {
          pushLz = lz >= 0 ? hz : -hz;
        }
        x = p.center[0] + pushLx * cos + pushLz * sin;
        z = p.center[2] - pushLx * sin + pushLz * cos;
      }
    }
  }
  out.set(x, camY, z);
}

function resolveSafeChaseCameraPosition(
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  yawDeg: number,
  pitchDeg: number,
  proxies: readonly CollisionProxy[],
  walkableMeshes: readonly THREE.Object3D[],
  out: THREE.Vector3,
): void {
  const yawRad = (yawDeg * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const cosP = Math.cos(pitchRad);
  const fwdX = -cosP * Math.sin(yawRad);
  const fwdY = Math.sin(pitchRad);
  const fwdZ = -cosP * Math.cos(yawRad);

  const chaseDist = 3.05;
  const rawX = anchorX - fwdX * chaseDist;
  const rawY = anchorY - fwdY * chaseDist + 0.28;
  const rawZ = anchorZ - fwdZ * chaseDist;

  const dx = rawX - anchorX;
  const dy = rawY - anchorY;
  const dz = rawZ - anchorZ;

  let bestT = 1;
  for (let i = 0; i < proxies.length; i++) {
    const p = proxies[i];
    if (p.kind !== "box") continue;
    if (p.category === "step") continue;
    const t = intersectRayWithBoxProxy(
      anchorX,
      anchorY,
      anchorZ,
      dx,
      dy,
      dz,
      p.center[0],
      p.center[1],
      p.center[2],
      p.size[0] * 0.5 + 0.16,
      p.size[1] * 0.5 + 0.16,
      p.size[2] * 0.5 + 0.16,
      p.rotationYDeg ?? 0,
    );
    if (t < bestT) bestT = t;
  }

  const clampedT = bestT < 1 ? Math.max(0.02, bestT - 0.08) : 1;
  let camX = anchorX + dx * clampedT;
  let camY = anchorY + dy * clampedT;
  let camZ = anchorZ + dz * clampedT;

  clampCameraOutOfWalls(camX, camY, camZ, proxies, 0.24, out);
  camX = out.x;
  camZ = out.z;

  // Prevent camera from dipping below terrain, stairs, or pavilion decks
  _chaseDownOrigin.set(camX, camY + 3.0, camZ);
  _chaseDownRay.set(_chaseDownOrigin, _chaseDownDir);
  _chaseDownRay.near = 0.05;
  _chaseDownRay.far = 6.5;
  _chaseDownHits.length = 0;
  _chaseDownRay.intersectObjects(walkableMeshes as THREE.Object3D[], false, _chaseDownHits);
  if (_chaseDownHits.length > 0) {
    const minCamY = _chaseDownHits[0].point.y + 0.36;
    if (camY < minCamY) camY = minCamY;
  }
  out.set(camX, camY, camZ);
}

export const V74TempleRenderer = forwardRef<V74TempleRendererHandle, Props>(
  function V74TempleRenderer(
    {
      paused,
      speedMetersPerSec,
      shadowsEnabled,
      lodEnabled,
      qualityProfile = "auto",
      debugCollision,
      invertHorizontalDrag,
      invertVerticalDrag,
      cloudSeaDense,
      seatedMeditation,
      cameraMode = "1p",
      spatialAudioEngine = null,
      onEnvironmentUpdate,
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onInteractionFeedback,
      onOpenModal,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const pausedRef = useRef(paused);
    const speedRef = useRef(speedMetersPerSec);
    const shadowsRef = useRef(shadowsEnabled);
    const lodRef = useRef(lodEnabled);
    const qualityProfileRef = useRef<V74QualityProfile>(qualityProfile);
    const debugCollisionRef = useRef(debugCollision);
    const invertHRef = useRef(invertHorizontalDrag);
    const invertVRef = useRef(invertVerticalDrag);
    const seatedRef = useRef(seatedMeditation);
    const cameraModeRef = useRef<"1p" | "3p">(cameraMode);
    const spatialAudioRef = useRef<V80SpatialAudioEngine | null>(spatialAudioEngine);
    spatialAudioRef.current = spatialAudioEngine;

    const callbacksRef = useRef({
      onEnvironmentUpdate,
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onInteractionFeedback,
      onOpenModal,
    });
    callbacksRef.current = {
      onEnvironmentUpdate,
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onInteractionFeedback,
      onOpenModal,
    };

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const builtSceneRef = useRef<BuiltV74TempleScene | null>(null);
    const collisionSystemRef = useRef<SpatialCollisionSystem | null>(null);
    const collisionDebugRef = useRef<SpatialCollisionDebugHandle | null>(null);
    const controllerRef = useRef<SpatialCameraController | null>(null);
    const presenceClientRef = useRef<V80PresenceClient | null>(null);
    const wishSyncTickRef = useRef(0);
    const poseRef = useRef<SpatialCameraPose>({
      x: V74_INITIAL_SPAWN.position[0],
      y: V74_INITIAL_SPAWN.position[1],
      z: V74_INITIAL_SPAWN.position[2],
      yawDeg: V74_INITIAL_SPAWN.yawDeg,
      pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
    });
    const targetLookRef = useRef({
      yawDeg: V74_INITIAL_SPAWN.yawDeg,
      pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
    });
    const smoothedInputRef = useRef<SpatialMovementInput>({
      forward: 0,
      right: 0,
      up: 0,
      sprint: false,
    });
    const verticalTrimRef = useRef(0);
    const collisionReportRef = useRef<CollisionStepReport | null>(null);
    const emitNowRef = useRef<() => void>(() => {});
    const jumpToPoseRef = useRef<
      (pos: [number, number, number], yawDeg?: number, pitchDeg?: number) => void
    >(() => {});
    const ritualStateRef = useRef<{
      active: boolean;
      action: V80OfferingAction;
      hallId: string | null;
      startedAtMs: number;
      durationMs: number;
      visualRevealed: boolean;
      hasAlignTarget: boolean;
      alignCompleted: boolean;
      startX: number;
      startZ: number;
      startYawDeg: number;
      targetX: number;
      targetZ: number;
      targetYawDeg: number;
    }>({
      active: false,
      action: "bow",
      hallId: null,
      startedAtMs: 0,
      durationMs: 2400,
      visualRevealed: false,
      hasAlignTarget: false,
      alignCompleted: false,
      startX: 0,
      startZ: 0,
      startYawDeg: 0,
      targetX: 0,
      targetZ: 0,
      targetYawDeg: 0,
    });
    const medPhaseRef = useRef<"none" | "sitting_down" | "meditating" | "standing_up">("none");
    const medPhaseElapsedRef = useRef(0);
    const medSeatTargetRef = useRef<{ x: number; y: number; z: number; yawDeg: number } | null>(null);
    const medStartPosRef = useRef<{ x: number; z: number; yawDeg: number }>({ x: 0, z: 0, yawDeg: 0 });
    const standStartTrimRef = useRef(-0.58);
    const prevSeatedPropRef = useRef(seatedMeditation);

    pausedRef.current = paused;
    speedRef.current = speedMetersPerSec;
    shadowsRef.current = shadowsEnabled;
    lodRef.current = lodEnabled;
    qualityProfileRef.current = qualityProfile;
    debugCollisionRef.current = debugCollision;
    invertHRef.current = invertHorizontalDrag;
    invertVRef.current = invertVerticalDrag;
    seatedRef.current = seatedMeditation;
    cameraModeRef.current = cameraMode;

    useEffect(() => {
      controllerRef.current?.setInvertHorizontalDrag(invertHorizontalDrag);
    }, [invertHorizontalDrag]);

    useEffect(() => {
      controllerRef.current?.setInvertVerticalDrag(invertVerticalDrag);
    }, [invertVerticalDrag]);

    useEffect(() => {
      collisionDebugRef.current?.setEnabled(debugCollision);
    }, [debugCollision]);

    useEffect(() => {
      builtSceneRef.current?.setCloudSeaDense(cloudSeaDense);
    }, [cloudSeaDense]);

    useEffect(() => {
      const r = rendererRef.current;
      const bs = builtSceneRef.current;
      if (!r || !bs) return;
      const caps = probeSpatialWebCapabilities();
      const allowShadow = !caps.isSoftwareGl && shadowsEnabled;
      r.shadowMap.enabled = allowShadow;
      bs.sunLight.castShadow = allowShadow;
      if (allowShadow) r.shadowMap.needsUpdate = true;
    }, [shadowsEnabled]);

    useEffect(() => {
      const r = rendererRef.current;
      const bs = builtSceneRef.current;
      if (!r || !bs) return;
      const caps = probeSpatialWebCapabilities();
      const dev = collectSpatialDeviceSnapshot();
      const eff: "desktop" | "mobile" =
        qualityProfile === "auto" ? (dev.isLikelyMobile ? "mobile" : "desktop") : qualityProfile;
      r.setPixelRatio(
        caps.isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, eff === "mobile" ? 1.15 : 1.5),
      );
      if (bs.sunLight.castShadow) {
        const sSize = eff === "mobile" ? 1024 : 2048;
        if (bs.sunLight.shadow.mapSize.x !== sSize) {
          bs.sunLight.shadow.mapSize.set(sSize, sSize);
          bs.sunLight.shadow.map?.dispose();
          bs.sunLight.shadow.map = null;
          r.shadowMap.needsUpdate = true;
        }
      }
    }, [qualityProfile]);

    useImperativeHandle(
      ref,
      () => ({
        setVirtualMovement: (next) => {
          controllerRef.current?.setVirtualMovement(next);
        },
        resetToSpawn: () => {
          jumpToPoseRef.current(
            V74_INITIAL_SPAWN.position,
            V74_INITIAL_SPAWN.yawDeg,
            V74_INITIAL_SPAWN.pitchDeg,
          );
        },
        jumpToPose: (pos, yawDeg = 0, pitchDeg = -2) => {
          jumpToPoseRef.current(pos, yawDeg, pitchDeg);
        },
        triggerNearestInteraction: () => {
          const nowMs = performance.now();
          if (medPhaseRef.current !== "none") return null;
          if (
            ritualStateRef.current.active &&
            nowMs < ritualStateRef.current.startedAtMs + ritualStateRef.current.durationMs
          ) {
            return null;
          }
          const p = poseRef.current;
          const repCur = collisionReportRef.current;
          const feetX = repCur?.feetPosition[0] ?? p.x;
          const feetY = repCur?.feetPosition[1] ?? p.y - 1.62;
          const feetZ = repCur?.feetPosition[2] ?? p.z;
          const near = findNearestV74Interaction(p.x, p.y, p.z);
          const bs = builtSceneRef.current;
          if (!bs) return null;

          const startRitual = (
            action: V80OfferingAction,
            station: V80NearbyOfferingStation | null,
          ) => {
            const curYaw = normalizeYawDeg(p.yawDeg);
            let targetX = feetX;
            let targetZ = feetZ;
            let targetYawDeg = curYaw;
            let hasAlignTarget = false;
            if (station) {
              const distStand = Math.hypot(station.standPos[0] - feetX, station.standPos[2] - feetZ);
              if (distStand > 0.08 && distStand <= 2.4) {
                targetX = station.standPos[0];
                targetZ = station.standPos[2];
              }
              const dx = station.altarPos[0] - targetX;
              const dz = station.altarPos[2] - targetZ;
              targetYawDeg = normalizeYawDeg((Math.atan2(-dx, -dz) * 180) / Math.PI);
              hasAlignTarget = true;
            }
            ritualStateRef.current = {
              active: true,
              action,
              hallId: station?.hallId ?? null,
              startedAtMs: nowMs,
              durationMs: action === "bow" ? 2400 : 2200,
              visualRevealed: !station,
              hasAlignTarget,
              alignCompleted: !hasAlignTarget,
              startX: feetX,
              startZ: feetZ,
              startYawDeg: curYaw,
              targetX,
              targetZ,
              targetYawDeg,
            };
            smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
          };

          if (near) {
            if (near.id === "v74-bell-tower") {
              const ok = presenceClientRef.current?.triggerBellStrike() ?? false;
              if (!ok) return null;
            }
            spatialAudioRef.current?.unlockFromUserGesture();
            const offerBow =
              near.id !== "v74-bell-tower" && !near.modalAction
                ? bs.triggerOfferingAction(p.x, feetY, p.z, "bow", true)
                : null;
            startRitual("bow", offerBow?.handled ? offerBow.station : null);
            const msg =
              offerBow && offerBow.handled
                ? offerBow.message
                : bs.triggerRitualAnchor(near);
            callbacksRef.current.onInteractionFeedback(msg);
            if (near.modalAction) {
              if (document.pointerLockElement) {
                document.exitPointerLock?.();
              }
              callbacksRef.current.onOpenModal?.(near.modalAction);
            }
            emitNowRef.current();
            return msg;
          }

          const offerRes = bs.triggerOfferingAction(p.x, feetY, p.z, "bow", true);
          if (offerRes.handled) {
            spatialAudioRef.current?.unlockFromUserGesture();
            startRitual("bow", offerRes.station);
            callbacksRef.current.onInteractionFeedback(offerRes.message);
            emitNowRef.current();
            return offerRes.message;
          }
          return null;
        },
        triggerOffering: (action) => {
          const nowMs = performance.now();
          if (medPhaseRef.current !== "none") return null;
          if (
            ritualStateRef.current.active &&
            nowMs < ritualStateRef.current.startedAtMs + ritualStateRef.current.durationMs
          ) {
            return null;
          }
          const bs = builtSceneRef.current;
          if (!bs) return null;
          const p = poseRef.current;
          const repCur = collisionReportRef.current;
          const feetX = repCur?.feetPosition[0] ?? p.x;
          const feetY = repCur?.feetPosition[1] ?? p.y - 1.62;
          const feetZ = repCur?.feetPosition[2] ?? p.z;
          const res = bs.triggerOfferingAction(p.x, feetY, p.z, action, true);
          if (!res.handled) return null;
          spatialAudioRef.current?.unlockFromUserGesture();
          const curYaw = normalizeYawDeg(p.yawDeg);
          let targetX = feetX;
          let targetZ = feetZ;
          let targetYawDeg = curYaw;
          if (res.station) {
            const distStand = Math.hypot(
              res.station.standPos[0] - feetX,
              res.station.standPos[2] - feetZ,
            );
            if (distStand > 0.08 && distStand <= 2.4) {
              targetX = res.station.standPos[0];
              targetZ = res.station.standPos[2];
            }
            const dx = res.station.altarPos[0] - targetX;
            const dz = res.station.altarPos[2] - targetZ;
            targetYawDeg = normalizeYawDeg((Math.atan2(-dx, -dz) * 180) / Math.PI);
          }
          ritualStateRef.current = {
            active: true,
            action,
            hallId: res.station?.hallId ?? null,
            startedAtMs: nowMs,
            durationMs: action === "bow" ? 2400 : 2200,
            visualRevealed: !res.station,
            hasAlignTarget: Boolean(res.station),
            alignCompleted: !res.station,
            startX: feetX,
            startZ: feetZ,
            startYawDeg: curYaw,
            targetX,
            targetZ,
            targetYawDeg,
          };
          smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
          callbacksRef.current.onInteractionFeedback(res.message);
          emitNowRef.current();
          return res.message;
        },
        refreshPrayerPlaques: (wishes) => {
          builtSceneRef.current?.refreshPrayerPlaques(wishes);
        },
        setAtmosphereMode: (mode) => {
          builtSceneRef.current?.setAtmosphereMode(mode);
        },
        applyEnvironmentState: (env, offsetMs = 0) => {
          presenceClientRef.current?.setLocalEnvironmentFallback(env);
          builtSceneRef.current?.setEnvironmentState(env, offsetMs);
          if (rendererRef.current) rendererRef.current.shadowMap.needsUpdate = true;
        },
        setCloudSeaDense: (dense) => {
          builtSceneRef.current?.setCloudSeaDense(dense);
        },
        requestPointerLock: () => {
          controllerRef.current?.requestPointerLock();
        },
      }),
      [],
    );

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      let disposed = false;
      const caps = probeSpatialWebCapabilities();
      if (!caps.webgl2Supported) {
        callbacksRef.current.onStatusChange({
          state: "error",
          message: "当前浏览器不支持 WebGL2，无法启动云上梵境 V8.2 三维场景。",
        });
        return;
      }

      callbacksRef.current.onStatusChange({
        state: "loading",
        message: "正在构建云上梵境 V8.2 恢弘山门、全寺殿堂、#28 静修院与静默同游空间…",
      });

      const buildStartMs = performance.now();
      const device = collectSpatialDeviceSnapshot();
      const initialProfile: "desktop" | "mobile" =
        qualityProfileRef.current === "auto"
          ? device.isLikelyMobile
            ? "mobile"
            : "desktop"
          : qualityProfileRef.current;
      const rect = mount.getBoundingClientRect();
      const initW = Math.max(320, Math.round(rect.width || window.innerWidth || 960));
      const initH = Math.max(240, Math.round(rect.height || window.innerHeight || 540));

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !caps.isSoftwareGl && initialProfile !== "mobile",
          powerPreference: "high-performance",
        });
      } catch {
        callbacksRef.current.onStatusChange({
          state: "error",
          message: "WebGL2 渲染上下文初始化失败，请检查图形加速设置。",
        });
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.98;
      renderer.shadowMap.enabled = !caps.isSoftwareGl && shadowsRef.current;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.setPixelRatio(
        caps.isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, initialProfile === "mobile" ? 1.15 : 1.5),
      );
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.touchAction = "none";
      mount.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const camera = new THREE.PerspectiveCamera(
        58,
        initW / initH,
        0.06,
        initialProfile === "mobile" ? 620 : 760,
      );

      const builtScene = buildV74TempleScene({
        renderer,
        castShadow: !caps.isSoftwareGl && shadowsRef.current,
        isMobileProfile: initialProfile === "mobile",
      });
      if (initialProfile === "mobile" && builtScene.sunLight.castShadow) {
        builtScene.sunLight.shadow.mapSize.set(1024, 1024);
      }
      builtSceneRef.current = builtScene;
      builtScene.setCloudSeaDense(cloudSeaDense);

      const presenceClient = new V80PresenceClient();
      presenceClient.connect();
      presenceClientRef.current = presenceClient;
      const allowShadows = !caps.isSoftwareGl && shadowsRef.current;
      const avatarManager = new V80VisitorAvatarManager(allowShadows);
      builtScene.scene.add(avatarManager.group);
      const localAvatar = new V80LocalPlayerAvatar(allowShadows, "lay-robe");
      builtScene.scene.add(localAvatar.group);

      const unsubEnv = presenceClient.subscribeEnvironment((env, offsetMs) => {
        builtScene.setEnvironmentState(env, offsetMs);
        callbacksRef.current.onEnvironmentUpdate?.(env, offsetMs);
        if (rendererRef.current) rendererRef.current.shadowMap.needsUpdate = true;
      });
      const unsubBell = presenceClient.subscribeBellStruck((ev) => {
        builtScene.triggerBellVisualStrike(ev.struckAt);
        const p = poseRef.current;
        const dist = Math.hypot(p.x - ev.bellPos[0], p.z - ev.bellPos[2]);
        spatialAudioRef.current?.playBellStrikeAtDistance(dist);
        const selfId = presenceClient.getSnapshot().selfId;
        if (selfId && ev.actorId !== selfId) {
          callbacksRef.current.onInteractionFeedback(
            "东钟楼大钟撞响，钟声清越穿林而来…",
          );
        }
      });
      const unsubBellReject = presenceClient.subscribeBellRejected((ev) => {
        callbacksRef.current.onInteractionFeedback(ev.message);
      });

      const loadInitialEnv = async () => {
        try {
          const resp = await fetch("/api/v80/environment", { cache: "no-store" });
          if (!resp.ok || disposed) return;
          const data = (await resp.json()) as {
            ok?: boolean;
            environment?: V80EnvironmentState;
          };
          if (data.ok && data.environment && !disposed) {
            presenceClient.setLocalEnvironmentFallback(data.environment);
          }
        } catch {
          // ignore network errors
        }
      };
      void loadInitialEnv();

      const loadAndSyncWishes = async () => {
        try {
          const resp = await fetch("/api/v80/wishes", { cache: "no-store" });
          if (!resp.ok || disposed) return;
          const data = (await resp.json()) as { ok?: boolean; wishes?: V80PrayerWishItem[] };
          if (data.ok && Array.isArray(data.wishes) && !disposed) {
            builtScene.refreshPrayerPlaques(data.wishes);
          }
        } catch {
          // ignore network errors
        }
      };
      void loadAndSyncWishes();
      const unsubWishes = presenceClient.subscribeWishSync(() => {
        wishSyncTickRef.current += 1;
        void loadAndSyncWishes();
        emitNowRef.current();
      });

      // Update world matrices BEFORE caching Box3 floor bounds in SpatialGroundDetector
      builtScene.scene.updateMatrixWorld(true);

      const collisionConfig = buildV74CollisionConfig();
      const collisionSystem = new SpatialCollisionSystem(collisionConfig);
      collisionSystem.getGroundDetector().setFloorMeshes(builtScene.walkableFloorMeshes);
      collisionSystemRef.current = collisionSystem;

      // Pre-compile WebGL shaders & upload initial tree/snow/wall buffers upfront
      try {
        builtScene.warmUpScene(renderer, camera);
      } catch {
        // Non-fatal fallback
      }
      const totalLoadMs = Math.round(performance.now() - buildStartMs);

      const initReport = collisionSystem.createInitialStateReport(
        V74_INITIAL_SPAWN.position[0],
        V74_INITIAL_SPAWN.position[1],
        V74_INITIAL_SPAWN.position[2],
      );
      collisionReportRef.current = initReport;
      poseRef.current = {
        x: initReport.eyePosition[0],
        y: initReport.eyePosition[1],
        z: initReport.eyePosition[2],
        yawDeg: V74_INITIAL_SPAWN.yawDeg,
        pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
      };
      targetLookRef.current = {
        yawDeg: V74_INITIAL_SPAWN.yawDeg,
        pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
      };

      const debugLayer = createSpatialCollisionDebugLayer(collisionConfig);
      debugLayer.setEnabled(debugCollisionRef.current);
      builtScene.scene.add(debugLayer.group);
      collisionDebugRef.current = debugLayer;

      const applyJump = (
        pos: [number, number, number],
        yawDeg = 0,
        pitchDeg = -2,
      ) => {
        let targetPos: [number, number, number] = pos;
        const targetRoom = findV80MeditationRoomAt(pos[0], pos[1] - 1.62, pos[2]);
        if (
          targetRoom &&
          targetRoom.kind === "solo-room" &&
          presenceClient.isSoloRoomBlockedForSelf(targetRoom.id)
        ) {
          const spawnXZ = targetRoom.outsideSpawnXZ ?? [49.6, 18.0];
          targetPos = [spawnXZ[0], targetRoom.floorY + 1.17, spawnXZ[1]];
          callbacksRef.current.onInteractionFeedback("静修中，暂不可进入");
        }
        verticalTrimRef.current = 0;
        medPhaseRef.current = "none";
        medPhaseElapsedRef.current = 0;
        medSeatTargetRef.current = null;
        ritualStateRef.current.active = false;
        smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
        const rep = collisionSystem.createInitialStateReport(
          targetPos[0],
          targetPos[1],
          targetPos[2],
        );
        collisionReportRef.current = rep;
        poseRef.current = {
          x: rep.eyePosition[0],
          y: rep.eyePosition[1],
          z: rep.eyePosition[2],
          yawDeg,
          pitchDeg,
        };
        targetLookRef.current = { yawDeg, pitchDeg };
        emitNowRef.current();
      };
      jumpToPoseRef.current = applyJump;

      const controller = new SpatialCameraController({
        canvas: renderer.domElement,
        getPose: () => ({
          ...poseRef.current,
          yawDeg: targetLookRef.current.yawDeg,
          pitchDeg: targetLookRef.current.pitchDeg,
        }),
        isPaused: () => pausedRef.current,
        invertHorizontalDrag: invertHRef.current,
        invertVerticalDrag: invertVRef.current,
        pitchBounds: [-65, 68],
        dragSensitivity: 0.17,
        touchSensitivity: 0.22,
        pointerLockSensitivity: 0.13,
        callbacks: {
          onPoseLookChange: (yawDeg, pitchDeg) => {
            targetLookRef.current = { yawDeg, pitchDeg };
          },
          onPointerLockChange: (locked) => {
            callbacksRef.current.onPointerLockChange(locked);
          },
          onTogglePause: () => {
            callbacksRef.current.onTogglePause();
          },
          onResetPose: () => {
            applyJump(
              V74_INITIAL_SPAWN.position,
              V74_INITIAL_SPAWN.yawDeg,
              V74_INITIAL_SPAWN.pitchDeg,
            );
          },
          onInteractKey: () => {
            const nowMs = performance.now();
            if (medPhaseRef.current !== "none") return false;
            if (
              ritualStateRef.current.active &&
              nowMs < ritualStateRef.current.startedAtMs + ritualStateRef.current.durationMs
            ) {
              return true;
            }
            const p = poseRef.current;
            const repCur = collisionReportRef.current;
            const feetX = repCur?.feetPosition[0] ?? p.x;
            const feetY = repCur?.feetPosition[1] ?? p.y - 1.62;
            const feetZ = repCur?.feetPosition[2] ?? p.z;
            const near = findNearestV74Interaction(p.x, p.y, p.z);

            const startRitual = (
              action: V80OfferingAction,
              station: V80NearbyOfferingStation | null,
            ) => {
              const curYaw = normalizeYawDeg(p.yawDeg);
              let targetX = feetX;
              let targetZ = feetZ;
              let targetYawDeg = curYaw;
              let hasAlignTarget = false;
              if (station) {
                const distStand = Math.hypot(
                  station.standPos[0] - feetX,
                  station.standPos[2] - feetZ,
                );
                if (distStand > 0.08 && distStand <= 2.4) {
                  targetX = station.standPos[0];
                  targetZ = station.standPos[2];
                }
                const dx = station.altarPos[0] - targetX;
                const dz = station.altarPos[2] - targetZ;
                targetYawDeg = normalizeYawDeg((Math.atan2(-dx, -dz) * 180) / Math.PI);
                hasAlignTarget = true;
              }
              ritualStateRef.current = {
                active: true,
                action,
                hallId: station?.hallId ?? null,
                startedAtMs: nowMs,
                durationMs: action === "bow" ? 2400 : 2200,
                visualRevealed: !station,
                hasAlignTarget,
                alignCompleted: !hasAlignTarget,
                startX: feetX,
                startZ: feetZ,
                startYawDeg: curYaw,
                targetX,
                targetZ,
                targetYawDeg,
              };
              smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
            };

            if (near) {
              if (near.id === "v74-bell-tower") {
                const ok = presenceClient.triggerBellStrike();
                if (!ok) return true;
              }
              spatialAudioRef.current?.unlockFromUserGesture();
              const offerBow =
                near.id !== "v74-bell-tower" && !near.modalAction
                  ? builtScene.triggerOfferingAction(p.x, feetY, p.z, "bow", true)
                  : null;
              startRitual("bow", offerBow?.handled ? offerBow.station : null);
              const msg =
                offerBow && offerBow.handled
                  ? offerBow.message
                  : builtScene.triggerRitualAnchor(near);
              callbacksRef.current.onInteractionFeedback(msg);
              if (near.modalAction) {
                if (document.pointerLockElement) {
                  document.exitPointerLock?.();
                }
                callbacksRef.current.onOpenModal?.(near.modalAction);
              }
              emitNowRef.current();
              return true;
            }
            const offerRes = builtScene.triggerOfferingAction(p.x, feetY, p.z, "bow", true);
            if (offerRes.handled) {
              spatialAudioRef.current?.unlockFromUserGesture();
              startRitual("bow", offerRes.station);
              callbacksRef.current.onInteractionFeedback(offerRes.message);
              emitNowRef.current();
              return true;
            }
            return false;
          },
        },
      });
      controllerRef.current = controller;

      const onOfferingKey = (e: KeyboardEvent) => {
        if (pausedRef.current || e.repeat) return;
        const nowMs = performance.now();
        if (medPhaseRef.current !== "none") return;
        if (
          ritualStateRef.current.active &&
          nowMs < ritualStateRef.current.startedAtMs + ritualStateRef.current.durationMs
        ) {
          return;
        }
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }
        let action: V80OfferingAction | null = null;
        if (e.code === "Digit1" || e.code === "Numpad1") action = "lamp";
        else if (e.code === "Digit2" || e.code === "Numpad2") action = "incense";
        else if (e.code === "Digit3" || e.code === "Numpad3") action = "flowers";
        if (!action) return;
        const p = poseRef.current;
        const repCur = collisionReportRef.current;
        const feetX = repCur?.feetPosition[0] ?? p.x;
        const feetY = repCur?.feetPosition[1] ?? p.y - 1.62;
        const feetZ = repCur?.feetPosition[2] ?? p.z;
        const res = builtScene.triggerOfferingAction(p.x, feetY, p.z, action, true);
        if (res.handled) {
          e.preventDefault();
          spatialAudioRef.current?.unlockFromUserGesture();
          const curYaw = normalizeYawDeg(p.yawDeg);
          let targetX = feetX;
          let targetZ = feetZ;
          let targetYawDeg = curYaw;
          if (res.station) {
            const distStand = Math.hypot(
              res.station.standPos[0] - feetX,
              res.station.standPos[2] - feetZ,
            );
            if (distStand > 0.08 && distStand <= 2.4) {
              targetX = res.station.standPos[0];
              targetZ = res.station.standPos[2];
            }
            const dx = res.station.altarPos[0] - targetX;
            const dz = res.station.altarPos[2] - targetZ;
            targetYawDeg = normalizeYawDeg((Math.atan2(-dx, -dz) * 180) / Math.PI);
          }
          ritualStateRef.current = {
            active: true,
            action,
            hallId: res.station?.hallId ?? null,
            startedAtMs: nowMs,
            durationMs: 2200,
            visualRevealed: !res.station,
            hasAlignTarget: Boolean(res.station),
            alignCompleted: !res.station,
            startX: feetX,
            startZ: feetZ,
            startYawDeg: curYaw,
            targetX,
            targetZ,
            targetYawDeg,
          };
          smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
          callbacksRef.current.onInteractionFeedback(res.message);
          emitNowRef.current();
        }
      };
      window.addEventListener("keydown", onOfferingKey);

      const resizeObs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(240, Math.round(entry.contentRect.width));
          const h = Math.max(180, Math.round(entry.contentRect.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObs.observe(mount);

      let frameId = 0;
      const startMs = performance.now();
      let lastMs = startMs;
      let lastMetricsMs = 0;
      let fpsAccumMs = 0;
      let cpuRenderAccumMs = 0;
      let frameDeltas: number[] = [];
      let measuredFps = 0;
      let measuredFpsMin = 0;
      let measuredFpsMax = 0;
      let measuredAvgMs = 0;
      let measuredP95Ms = 0;
      let measuredCpuMs = 0;

      let lastShadowRefreshMs = 0;

      const emitMetrics = () => {
        if (disposed) return;
        const p = poseRef.current;
        const rep = collisionReportRef.current ?? initReport;
        const feetY = rep.feetPosition[1];
        const zone = findV74ZoneForPoint(p.x, feetY, p.z);
        const nearestBuilding = findNearestBuildingAtPoint(p.x, feetY, p.z);
        const nearbyInteraction = findNearestV74Interaction(p.x, p.y, p.z);
        const nearbyOffering = builtScene.findNearbyOfferingStation(p.x, feetY, p.z);
        const atCloudSummit =
          p.x >= V74_CLOUD_PLATFORM.bounds.minX - 1.5 &&
          p.x <= V74_CLOUD_PLATFORM.bounds.maxX + 1.5 &&
          p.z >= V74_CLOUD_PLATFORM.bounds.minZ - 1.5 &&
          p.z <= V74_CLOUD_PLATFORM.bounds.maxZ + 1.5 &&
          feetY >= 35.5;

        renderer.getSize(_sizeBuf);
        const snap = presenceClient.getSnapshot();
        const zoneVisitorCount = snap.connected
          ? 1 + snap.remoteVisitors.filter((v) => v.zoneId === zone.id).length
          : 0;
        const effProfile: "desktop" | "mobile" =
          qualityProfileRef.current === "auto"
            ? device.isLikelyMobile
              ? "mobile"
              : "desktop"
            : qualityProfileRef.current;

        const hitSoloDoorLock = rep.contacts.some((c) =>
          c.id.startsWith("v80-solo-lock-"),
        );

        callbacksRef.current.onMetricsUpdate({
          fps: measuredFps,
          fpsMin: measuredFpsMin,
          fpsMax: measuredFpsMax,
          avgFrameMs: measuredAvgMs,
          p95FrameMs: measuredP95Ms,
          cpuRenderMs: measuredCpuMs,
          loadMs: totalLoadMs,
          effectiveProfile: effProfile,
          triangles: renderer.info.render.triangles,
          drawCalls: renderer.info.render.calls,
          geometriesCount: renderer.info.memory.geometries,
          texturesCount: renderer.info.memory.textures,
          renderWidth: Math.round(_sizeBuf.x),
          renderHeight: Math.round(_sizeBuf.y),
          renderPixelRatio: renderer.getPixelRatio(),
          isSoftwareGl: caps.isSoftwareGl,
          pose: { ...p },
          feetY,
          groundModeLabel: rep.ground.effectiveModeLabel,
          groundSurfaceLabel: rep.ground.surfaceLabel,
          raycastHit: rep.ground.raycastHit,
          currentZone: zone,
          nearestBuilding,
          nearbyInteraction,
          nearbyOffering,
          boundaryNotice:
            rep.boundaryNotice ?? (hitSoloDoorLock ? "静修中，暂不可进入" : null),
          isColliding: rep.isColliding,
          slideActive: rep.slideActive,
          contactLabels: rep.contacts.map((c) => c.label),
          sceneStats: builtScene.stats,
          capabilities: caps,
          device,
          atCloudSummit,
          wsConnected: snap.connected,
          onlineTotalCount: snap.connected ? 1 + snap.remoteVisitors.length : 0,
          zoneVisitorCount,
          occupiedSoloRoomsCount: snap.occupiedSoloRooms.length,
          wishSyncTick: wishSyncTickRef.current,
          solarSnapshot: builtScene.getLastSolarSnapshot(),
          isUnderRoof: builtScene.isPointUnderRoof(p.x, p.z),
          cameraMode: cameraModeRef.current,
          meditationPhase: medPhaseRef.current,
        });
      };
      emitNowRef.current = emitMetrics;

      // Software WebGL (SwiftShader) pacing using fenceSync prevents blocking main thread
      const afterDraw = (cb: () => void) => {
        if (!caps.isSoftwareGl) {
          frameId = window.requestAnimationFrame(cb);
          return;
        }
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 160);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 160);
          }
        };
        frameId = window.setTimeout(poll, 8);
      };

      let debugLoopFrozen = false;
      let renderFrameCount = 0;
      let lastBlockedSoloSig = "";
      let lastSoloLockToastMs = 0;

      const stepPhysicsAndRender = (forcedDtSec?: number) => {
        const now = performance.now();
        const rawDeltaMs = Math.max(1, now - lastMs);
        const dtSec = forcedDtSec ?? Math.min(rawDeltaMs / 1000, 0.1);
        lastMs = now;

        const blockedSoloIds = presenceClient.getBlockedSoloRoomIds();
        const blockedSoloSig = blockedSoloIds.join("|");
        if (blockedSoloSig !== lastBlockedSoloSig) {
          lastBlockedSoloSig = blockedSoloSig;
          collisionSystem.setSlotCollisionOverride("v80-solo-room-locks", {
            dynamicProxies: getV80SoloRoomLockProxies(blockedSoloIds),
          });
        }

        const deniedSolo = presenceClient.consumeSoloDeniedNotice();
        if (deniedSolo) {
          const room = V80_MEDITATION_ROOMS.find((r) => r.id === deniedSolo.roomId);
          const spawnXZ = room?.outsideSpawnXZ ?? [49.6, 18.0];
          const spawnEyeY = room ? room.floorY + 1.17 : 2.22;
          applyJump(
            [spawnXZ[0], spawnEyeY, spawnXZ[1]],
            targetLookRef.current.yawDeg,
            targetLookRef.current.pitchDeg,
          );
          callbacksRef.current.onInteractionFeedback(
            deniedSolo.message || "静修中，暂不可进入",
          );
        }

        fpsAccumMs += rawDeltaMs;
        frameDeltas.push(rawDeltaMs);
        if (fpsAccumMs >= 500) {
          const stats = computeFrameWindowStats(frameDeltas);
          measuredFps = stats.fps;
          measuredFpsMin = stats.fpsMin;
          measuredFpsMax = stats.fpsMax;
          measuredAvgMs = stats.avgFrameMs;
          measuredP95Ms = stats.p95FrameMs;
          measuredCpuMs = Number(
            (cpuRenderAccumMs / Math.max(1, frameDeltas.length)).toFixed(1),
          );
          fpsAccumMs = 0;
          frameDeltas = [];
          cpuRenderAccumMs = 0;
        }

        // Seated meditation state machine: sitting_down (align cushion + bend knees) -> meditating -> standing_up -> none
        if (seatedRef.current !== prevSeatedPropRef.current) {
          prevSeatedPropRef.current = seatedRef.current;
          const repCur = collisionReportRef.current ?? initReport;
          if (seatedRef.current) {
            const nearCushion = findNearestMeditationCushion(
              repCur.feetPosition[0],
              repCur.feetPosition[1],
              repCur.feetPosition[2],
              8.5,
            );
            medStartPosRef.current = {
              x: repCur.feetPosition[0],
              z: repCur.feetPosition[2],
              yawDeg: poseRef.current.yawDeg,
            };
            medSeatTargetRef.current = nearCushion
              ? {
                  x: nearCushion.pos[0],
                  y: nearCushion.pos[1],
                  z: nearCushion.pos[2],
                  yawDeg: nearCushion.yawDeg,
                }
              : null;
            medPhaseRef.current = "sitting_down";
            medPhaseElapsedRef.current = 0;
            smoothedInputRef.current.forward = 0;
            smoothedInputRef.current.right = 0;
            smoothedInputRef.current.up = 0;
          } else if (
            medPhaseRef.current === "sitting_down" ||
            medPhaseRef.current === "meditating"
          ) {
            standStartTrimRef.current = verticalTrimRef.current;
            medPhaseRef.current = "standing_up";
            medPhaseElapsedRef.current = 0;
            smoothedInputRef.current.forward = 0;
            smoothedInputRef.current.right = 0;
            smoothedInputRef.current.up = 0;
          }
        }

        const medPhase = medPhaseRef.current;
        if (medPhase === "sitting_down") {
          medPhaseElapsedRef.current += dtSec;
          const u = Math.min(1, medPhaseElapsedRef.current / 0.95);
          const s = u * u * (3 - 2 * u);
          const posAlpha = Math.min(1, medPhaseElapsedRef.current / 0.45);
          const ps = posAlpha * posAlpha * (3 - 2 * posAlpha);
          verticalTrimRef.current = -0.58 * s;

          const tgt = medSeatTargetRef.current;
          const curFeet = (collisionReportRef.current ?? initReport).feetPosition;
          if (tgt) {
            const gx = medStartPosRef.current.x + (tgt.x - medStartPosRef.current.x) * ps;
            const gz = medStartPosRef.current.z + (tgt.z - medStartPosRef.current.z) * ps;
            const dYaw = normalizeYawDeg(tgt.yawDeg - medStartPosRef.current.yawDeg);
            const gYaw = normalizeYawDeg(medStartPosRef.current.yawDeg + dYaw * ps);
            if (u < 0.72) {
              poseRef.current.yawDeg = gYaw;
              targetLookRef.current.yawDeg = gYaw;
            }
            const gnd = collisionSystem.getGroundDetector().detectGround({
              x: gx,
              z: gz,
              currentFeetY: tgt.y,
              stepOffset: 0.45,
              dtSec,
              minY: -12,
              maxY: 64,
            });
            const repSit = collisionReportRef.current ?? initReport;
            repSit.feetPosition = [gx, gnd.groundY, gz];
            repSit.eyePosition = [gx, gnd.groundY + 1.62 + verticalTrimRef.current, gz];
            poseRef.current.x = gx;
            poseRef.current.y = repSit.eyePosition[1];
            poseRef.current.z = gz;
          } else {
            poseRef.current.y = curFeet[1] + 1.62 + verticalTrimRef.current;
          }

          if (u >= 1) {
            medPhaseRef.current = "meditating";
            verticalTrimRef.current = -0.58;
          }
        } else if (medPhase === "standing_up") {
          medPhaseElapsedRef.current += dtSec;
          const u = Math.min(1, medPhaseElapsedRef.current / 0.85);
          const s = u * u * (3 - 2 * u);
          verticalTrimRef.current = standStartTrimRef.current * (1 - s);
          const curFeet = (collisionReportRef.current ?? initReport).feetPosition;
          poseRef.current.y = curFeet[1] + 1.62 + verticalTrimRef.current;
          if (u >= 1) {
            verticalTrimRef.current = 0;
            medPhaseRef.current = "none";
            medSeatTargetRef.current = null;
          }
        } else if (medPhase === "meditating") {
          verticalTrimRef.current = -0.58;
          const curFeet = (collisionReportRef.current ?? initReport).feetPosition;
          poseRef.current.y = curFeet[1] + 1.62 + verticalTrimRef.current;
        }

        // Ritual sequence state machine: smooth altar alignment -> mid-ritual visual reveal -> release
        let activeRitualProgress = 1.0;
        let shadowNeedsRefreshFromRitual = false;
        const rit = ritualStateRef.current;
        if (rit.active) {
          activeRitualProgress = Math.min(
            1,
            Math.max(0, (now - rit.startedAtMs) / rit.durationMs),
          );
          if (rit.hasAlignTarget && !rit.alignCompleted) {
            const uAlign = Math.min(1, activeRitualProgress / 0.25);
            const sAlign = uAlign * uAlign * (3 - 2 * uAlign);
            const repCur = collisionReportRef.current ?? initReport;
            const desiredX = rit.startX + (rit.targetX - rit.startX) * sAlign;
            const desiredZ = rit.startZ + (rit.targetZ - rit.startZ) * sAlign;
            const dxStep = desiredX - repCur.feetPosition[0];
            const dzStep = desiredZ - repCur.feetPosition[2];
            if (Math.hypot(dxStep, dzStep) > 1e-4) {
              const stepRep = collisionSystem.stepMovement({
                currentEyeX: repCur.eyePosition[0],
                currentEyeY: repCur.eyePosition[1],
                currentEyeZ: repCur.eyePosition[2],
                deltaX: dxStep,
                deltaZ: dzStep,
                dtSec,
                verticalTrimOffset: verticalTrimRef.current,
              });
              collisionReportRef.current = stepRep;
              poseRef.current.x = stepRep.eyePosition[0];
              poseRef.current.y = stepRep.eyePosition[1];
              poseRef.current.z = stepRep.eyePosition[2];
            }
            const dYaw = normalizeYawDeg(rit.targetYawDeg - rit.startYawDeg);
            const alignedYaw = normalizeYawDeg(rit.startYawDeg + dYaw * sAlign);
            poseRef.current.yawDeg = alignedYaw;
            targetLookRef.current.yawDeg = alignedYaw;
            if (uAlign >= 1) {
              rit.alignCompleted = true;
            }
          }
          if (activeRitualProgress >= 0.58 && !rit.visualRevealed) {
            rit.visualRevealed = true;
            if (rit.hallId) {
              builtScene.revealOfferingVisual(rit.hallId, rit.action);
              shadowNeedsRefreshFromRitual = true;
              emitNowRef.current();
            }
          }
          if (activeRitualProgress >= 1) {
            rit.active = false;
            emitNowRef.current();
          }
        }

        let movingMag = 0;
        if (!pausedRef.current) {
          const movementLocked =
            medPhaseRef.current !== "none" || ritualStateRef.current.active;
          if (!movementLocked) {
            const rawInput = controller.getMovementInput();
            const moveInput = smoothMovementInput(
              smoothedInputRef.current,
              rawInput,
              dtSec,
              smoothedInputRef.current,
            );
            movingMag = Math.hypot(moveInput.forward, moveInput.right);
            const hasMove =
              Math.abs(moveInput.forward) > 0 ||
              Math.abs(moveInput.right) > 0 ||
              Math.abs(moveInput.up) > 0;

            if (hasMove) {
              const stepRes = stepSpatialNavigation({
                current: poseRef.current,
                input: moveInput,
                dtSec,
                speedMetersPerSec: speedRef.current,
                collisionSystem,
                verticalTrimOffset: verticalTrimRef.current,
              });
              const look = smoothLookAngles(
                stepRes.pose.yawDeg,
                stepRes.pose.pitchDeg,
                targetLookRef.current.yawDeg,
                targetLookRef.current.pitchDeg,
                dtSec,
              );
              poseRef.current = {
                ...stepRes.pose,
                yawDeg: look.yawDeg,
                pitchDeg: look.pitchDeg,
              };
              verticalTrimRef.current = stepRes.nextVerticalTrimOffset;
              collisionReportRef.current = stepRes.collisionReport;
            } else {
              const cur = poseRef.current;
              const tgt = targetLookRef.current;
              if (cur.yawDeg !== tgt.yawDeg || cur.pitchDeg !== tgt.pitchDeg) {
                const look = smoothLookAngles(
                  cur.yawDeg,
                  cur.pitchDeg,
                  tgt.yawDeg,
                  tgt.pitchDeg,
                  dtSec,
                );
                poseRef.current = {
                  ...cur,
                  yawDeg: look.yawDeg,
                  pitchDeg: look.pitchDeg,
                };
              }
            }
          } else {
            // Allow gentle look-around while seated or during non-aligned phase
            const cur = poseRef.current;
            const tgt = targetLookRef.current;
            if (cur.yawDeg !== tgt.yawDeg || cur.pitchDeg !== tgt.pitchDeg) {
              const look = smoothLookAngles(
                cur.yawDeg,
                cur.pitchDeg,
                tgt.yawDeg,
                tgt.pitchDeg,
                dtSec,
              );
              poseRef.current = {
                ...cur,
                yawDeg: look.yawDeg,
                pitchDeg: look.pitchDeg,
              };
            }
          }
        }

        const p = poseRef.current;
        const repNow = collisionReportRef.current ?? initReport;
        const feetYNow = repNow.feetPosition[1];
        const zoneNow = findV74ZoneForPoint(p.x, feetYNow, p.z);
        const medRoomNow = findV80MeditationRoomAt(p.x, feetYNow, p.z);
        let posture: V80Posture = "idle";
        if (medPhaseRef.current === "sitting_down") posture = "sitting_down";
        else if (medPhaseRef.current === "meditating") posture = "meditate";
        else if (medPhaseRef.current === "standing_up") posture = "standing_up";
        else if (ritualStateRef.current.active) posture = ritualStateRef.current.action;
        else if (movingMag > 0.05) posture = "walk";

        const moveSpeedNow =
          movingMag > 0.05 ? speedRef.current * Math.min(1.65, movingMag) : 0;

        presenceClient.sendPose({
          x: repNow.feetPosition[0],
          y: feetYNow,
          z: repNow.feetPosition[2],
          yawDeg: p.yawDeg,
          posture,
          zoneId: zoneNow.id,
          roomId: medRoomNow?.id ?? null,
          speed: moveSpeedNow,
        });
        if (
          repNow.contacts.some((c) => c.id.startsWith("v80-solo-lock-")) &&
          now - lastSoloLockToastMs > 2400
        ) {
          lastSoloLockToastMs = now;
          callbacksRef.current.onInteractionFeedback("静修中，暂不可进入");
        }
        const elapsedSec = (now - startMs) / 1000;
        const presenceSnap = presenceClient.getSnapshot();
        avatarManager.syncVisitors(presenceSnap.remoteVisitors);
        avatarManager.update(
          dtSec,
          elapsedSec,
          camera,
          repNow.feetPosition,
        );
        localAvatar.update({
          feetX: repNow.feetPosition[0],
          feetY: feetYNow,
          feetZ: repNow.feetPosition[2],
          yawDeg: p.yawDeg,
          posture,
          speed: moveSpeedNow,
          cameraMode: cameraModeRef.current,
          dtSec,
          elapsedSec,
          ritualProgress: activeRitualProgress,
        });

        if (debugCollisionRef.current && collisionReportRef.current) {
          debugLayer.updateFromReport(collisionReportRef.current);
        }

        if (cameraModeRef.current === "3p") {
          const anchorY = feetYNow + 1.44 + verticalTrimRef.current * 0.55;
          resolveSafeChaseCameraPosition(
            repNow.feetPosition[0],
            anchorY,
            repNow.feetPosition[2],
            p.yawDeg,
            p.pitchDeg,
            collisionSystem.getActiveProxies(),
            builtScene.walkableFloorMeshes,
            camera.position,
          );
        } else {
          clampCameraOutOfWalls(
            p.x,
            p.y,
            p.z,
            collisionSystem.getActiveProxies(),
            0.32,
            camera.position,
          );
        }
        _euler.set(
          THREE.MathUtils.degToRad(p.pitchDeg),
          THREE.MathUtils.degToRad(p.yawDeg),
          0,
          "YXZ",
        );
        camera.quaternion.setFromEuler(_euler);

        const { treeLodRebuilt } = builtScene.updateFrame(elapsedSec, camera, lodRef.current);
        const lightningEv = builtScene.consumeLightningEvent();
        if (lightningEv) {
          spatialAudioRef.current?.scheduleThunderAtDistance(lightningEv.distanceMeters);
        }

        if (spatialAudioRef.current && now - lastMetricsMs >= 160) {
          const envSnap = presenceClient.getEnvironmentSnapshot().environment;
          const solarNow = builtScene.getLastSolarSnapshot();
          const nbNow = findNearestBuildingAtPoint(p.x, feetYNow, p.z);
          spatialAudioRef.current.updateSpatialEnvironment({
            x: p.x,
            y: p.y,
            z: p.z,
            feetY: feetYNow,
            isInsideBuilding: Boolean(nbNow?.isInside || medRoomNow),
            isUnderRoof: builtScene.isPointUnderRoof(p.x, p.z),
            weather: envSnap.weatherMode,
            season: solarNow.season,
            timePhase: solarNow.timePhase,
            nightFactor: solarNow.nightFactor,
          });
        }

        if (renderer.shadowMap.enabled) {
          const shadowInterval =
            qualityProfileRef.current === "mobile" || device.isLikelyMobile ? 260 : 160;
          if (
            treeLodRebuilt ||
            shadowNeedsRefreshFromRitual ||
            now - lastShadowRefreshMs >= shadowInterval
          ) {
            renderer.shadowMap.needsUpdate = true;
            lastShadowRefreshMs = now;
          }
        }
        const rStart = performance.now();
        renderer.render(builtScene.scene, camera);
        renderFrameCount += 1;
        cpuRenderAccumMs += performance.now() - rStart;

        if (now - lastMetricsMs >= 200) {
          lastMetricsMs = now;
          emitMetrics();
        }
      };

      const tick = () => {
        if (disposed) return;
        if (!debugLoopFrozen) {
          stepPhysicsAndRender();
          afterDraw(tick);
        } else {
          frameId = window.setTimeout(tick, 120);
        }
      };

      // Expose read-only + controlled debug hook for headless runtime audit
      const w = window as unknown as {
        __V74_TEMPLE_DEBUG__?: {
          getSnapshot: () => {
            pose: SpatialCameraPose;
            targetLook: { yawDeg: number; pitchDeg: number };
            feetY: number;
            groundHit: boolean;
            groundSurfaceLabel: string;
            zoneId: string;
            zoneName: string;
            nearestBuildingId: string | null;
            isInsideBuilding: boolean;
            isColliding: boolean;
            contactLabels: string[];
            hitWalkableBoundary: boolean;
            stats: BuiltV74TempleScene["stats"];
            drawCalls: number;
            triangles: number;
            isSoftwareGl: boolean;
            measuredFps: number;
            measuredCpuRenderMs: number;
            cameraMode: "1p" | "3p";
            invertHorizontalDrag: boolean;
            invertVerticalDrag: boolean;
            ritualActive: boolean;
            ritualAction: V80OfferingAction;
            ritualProgress: number;
            cameraPosition: [number, number, number];
            renderFrameCount: number;
          };
          walkSteps: (opts: {
            forward?: number;
            right?: number;
            sprint?: boolean;
            yawDeg?: number;
            pitchDeg?: number;
            steps: number;
            dtSec?: number;
            renderFrame?: boolean;
          }) => {
            endPose: SpatialCameraPose;
            feetY: number;
            groundHit: boolean;
            groundSurfaceLabel: string;
            isColliding: boolean;
            contactLabels: string[];
            hitWalkableBoundary: boolean;
            minFeetY: number;
            maxFeetY: number;
          };
          placeAt: (
            pos: [number, number, number],
            yawDeg?: number,
            pitchDeg?: number,
            renderFrame?: boolean,
          ) => void;
          setAtmosphere: (mode: V74AtmosphereMode) => void;
          setLoopFrozen: (frozen: boolean) => void;
          sampleRitualFrame: (action: V80OfferingAction, progress: number) => void;
        };
      };

      w.__V74_TEMPLE_DEBUG__ = {
        getSnapshot: () => {
          const p = poseRef.current;
          const rep = collisionReportRef.current ?? initReport;
          const fy = rep.feetPosition[1];
          const zn = findV74ZoneForPoint(p.x, fy, p.z);
          const nb = findNearestBuildingAtPoint(p.x, fy, p.z);
          const ritNow = ritualStateRef.current;
          const ritProg = ritNow.active
            ? Math.min(1, Math.max(0, (performance.now() - ritNow.startedAtMs) / ritNow.durationMs))
            : 0;
          return {
            pose: { ...p },
            targetLook: { ...targetLookRef.current },
            feetY: fy,
            groundHit: rep.ground.raycastHit,
            groundSurfaceLabel: rep.ground.surfaceLabel,
            zoneId: zn.id,
            zoneName: zn.name,
            nearestBuildingId: nb ? nb.building.id : null,
            isInsideBuilding: Boolean(nb?.isInside),
            isColliding: rep.isColliding,
            contactLabels: rep.contacts.map((c) => c.label),
            hitWalkableBoundary: rep.hitWalkableBoundary,
            stats: builtScene.stats,
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            isSoftwareGl: caps.isSoftwareGl,
            measuredFps,
            measuredCpuRenderMs: measuredCpuMs,
            cameraMode: cameraModeRef.current,
            invertHorizontalDrag: invertHRef.current,
            invertVerticalDrag: invertVRef.current,
            ritualActive: ritNow.active,
            ritualAction: ritNow.action,
            ritualProgress: ritProg,
            cameraPosition: [camera.position.x, camera.position.y, camera.position.z],
            renderFrameCount,
          };
        },
        walkSteps: ({
          forward = 1,
          right = 0,
          sprint = false,
          yawDeg,
          pitchDeg,
          steps,
          dtSec = 0.05,
          renderFrame = true,
        }) => {
          if (typeof yawDeg === "number") {
            poseRef.current.yawDeg = yawDeg;
            targetLookRef.current.yawDeg = yawDeg;
          }
          if (typeof pitchDeg === "number") {
            poseRef.current.pitchDeg = pitchDeg;
            targetLookRef.current.pitchDeg = pitchDeg;
          }
          let minFeetY = Infinity;
          let maxFeetY = -Infinity;
          let lastRep = collisionReportRef.current ?? initReport;
          for (let i = 0; i < steps; i++) {
            const stepRes = stepSpatialNavigation({
              current: poseRef.current,
              input: { forward, right, up: 0, sprint },
              dtSec,
              speedMetersPerSec: speedRef.current,
              collisionSystem,
              verticalTrimOffset: 0,
            });
            poseRef.current = stepRes.pose;
            lastRep = stepRes.collisionReport;
            collisionReportRef.current = lastRep;
            minFeetY = Math.min(minFeetY, lastRep.feetPosition[1]);
            maxFeetY = Math.max(maxFeetY, lastRep.feetPosition[1]);
          }
          if (renderFrame) {
            if (cameraModeRef.current === "3p") {
              resolveSafeChaseCameraPosition(
                lastRep.feetPosition[0],
                lastRep.feetPosition[1] + 1.44,
                lastRep.feetPosition[2],
                poseRef.current.yawDeg,
                poseRef.current.pitchDeg,
                collisionSystem.getActiveProxies(),
                builtScene.walkableFloorMeshes,
                camera.position,
              );
            } else {
              clampCameraOutOfWalls(
                poseRef.current.x,
                poseRef.current.y,
                poseRef.current.z,
                collisionSystem.getActiveProxies(),
                0.32,
                camera.position,
              );
            }
            _euler.set(
              THREE.MathUtils.degToRad(poseRef.current.pitchDeg),
              THREE.MathUtils.degToRad(poseRef.current.yawDeg),
              0,
              "YXZ",
            );
            camera.quaternion.setFromEuler(_euler);
            builtScene.updateFrame(0, camera, lodRef.current);
            renderer.render(builtScene.scene, camera);
            emitMetrics();
          }
          return {
            endPose: { ...poseRef.current },
            feetY: lastRep.feetPosition[1],
            groundHit: lastRep.ground.raycastHit,
            groundSurfaceLabel: lastRep.ground.surfaceLabel,
            isColliding: lastRep.isColliding,
            contactLabels: lastRep.contacts.map((c) => c.label),
            hitWalkableBoundary: lastRep.hitWalkableBoundary,
            minFeetY,
            maxFeetY,
          };
        },
        placeAt: (pos, yawDeg = 0, pitchDeg = -2, renderFrame = false) => {
          applyJump(pos, yawDeg, pitchDeg);
          if (renderFrame) {
            const repP = collisionReportRef.current ?? initReport;
            if (cameraModeRef.current === "3p") {
              resolveSafeChaseCameraPosition(
                repP.feetPosition[0],
                repP.feetPosition[1] + 1.44,
                repP.feetPosition[2],
                poseRef.current.yawDeg,
                poseRef.current.pitchDeg,
                collisionSystem.getActiveProxies(),
                builtScene.walkableFloorMeshes,
                camera.position,
              );
            } else {
              clampCameraOutOfWalls(
                poseRef.current.x,
                poseRef.current.y,
                poseRef.current.z,
                collisionSystem.getActiveProxies(),
                0.32,
                camera.position,
              );
            }
            _euler.set(
              THREE.MathUtils.degToRad(poseRef.current.pitchDeg),
              THREE.MathUtils.degToRad(poseRef.current.yawDeg),
              0,
              "YXZ",
            );
            camera.quaternion.setFromEuler(_euler);
            builtScene.updateFrame(0, camera, lodRef.current);
            renderer.render(builtScene.scene, camera);
            emitMetrics();
          }
        },
        setAtmosphere: (mode) => {
          builtScene.setAtmosphereMode(mode);
          renderer.render(builtScene.scene, camera);
        },
        setLoopFrozen: (frozen) => {
          debugLoopFrozen = frozen;
        },
        sampleRitualFrame: (action, progress) => {
          const repP = collisionReportRef.current ?? initReport;
          const pNow = poseRef.current;
          if (cameraModeRef.current === "3p") {
            resolveSafeChaseCameraPosition(
              repP.feetPosition[0],
              repP.feetPosition[1] + 1.44,
              repP.feetPosition[2],
              pNow.yawDeg,
              pNow.pitchDeg,
              collisionSystem.getActiveProxies(),
              builtScene.walkableFloorMeshes,
              camera.position,
            );
          } else {
            clampCameraOutOfWalls(
              pNow.x,
              pNow.y,
              pNow.z,
              collisionSystem.getActiveProxies(),
              0.32,
              camera.position,
            );
          }
          _euler.set(
            THREE.MathUtils.degToRad(pNow.pitchDeg),
            THREE.MathUtils.degToRad(pNow.yawDeg),
            0,
            "YXZ",
          );
          camera.quaternion.setFromEuler(_euler);
          localAvatar.update({
            feetX: repP.feetPosition[0],
            feetY: repP.feetPosition[1],
            feetZ: repP.feetPosition[2],
            yawDeg: pNow.yawDeg,
            posture: action,
            speed: 0,
            cameraMode: cameraModeRef.current,
            dtSec: 0.45,
            elapsedSec: 1.0,
            ritualProgress: progress,
          });
          builtScene.updateFrame(1.0, camera, lodRef.current);
          renderer.render(builtScene.scene, camera);
          renderFrameCount += 1;
        },
      };

      // Initial warm render & ready transition
      camera.position.set(poseRef.current.x, poseRef.current.y, poseRef.current.z);
      _euler.set(
        THREE.MathUtils.degToRad(poseRef.current.pitchDeg),
        THREE.MathUtils.degToRad(poseRef.current.yawDeg),
        0,
        "YXZ",
      );
      camera.quaternion.setFromEuler(_euler);
      builtScene.updateFrame(0, camera, lodRef.current);
      renderer.render(builtScene.scene, camera);
      emitMetrics();
      callbacksRef.current.onStatusChange({ state: "ready" });

      afterDraw(tick);

      return () => {
        disposed = true;
        delete w.__V74_TEMPLE_DEBUG__;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        unsubEnv();
        unsubBell();
        unsubBellReject();
        unsubWishes();
        window.removeEventListener("keydown", onOfferingKey);
        resizeObs.disconnect();
        controller.dispose();
        presenceClient.dispose();
        presenceClientRef.current = null;
        avatarManager.dispose();
        localAvatar.dispose();
        debugLayer.dispose();
        builtScene.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }
        rendererRef.current = null;
        builtSceneRef.current = null;
        collisionSystemRef.current = null;
        collisionDebugRef.current = null;
        controllerRef.current = null;
      };
    }, []);

    return <div ref={mountRef} className="h-full w-full touch-none select-none" />;
  },
);
