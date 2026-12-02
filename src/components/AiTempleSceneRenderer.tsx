import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import * as THREE from "three";
import {
  buildAiTempleExperimentScene,
  type BuiltAiTempleEnvironment,
  type GlbModuleLoadReport,
} from "@/aiTempleLab/aiTempleArchitecture";
import {
  createConfiguredGltfLoader,
  createDefaultSlotInspection,
  DEFAULT_BUILDING_SLOT_TRANSFORM,
  disposeBuildingAssetResources,
  inspectAndPrepareExternalBuildingAsset,
  parseBuildingGltfFromBytes,
  type BuildingSlotStatusSnapshot,
  type BuildingSlotTransform,
} from "@/aiTempleLab/aiTempleBuildingSlotManager";
import {
  createAiTempleMaterialPool,
  type AiTempleMaterialPool,
} from "@/aiTempleLab/aiTempleMaterials";
import {
  AiTempleInteractionController,
  findNearestTempleInteraction,
  type AiTempleInteractionId,
  type AiTempleRitualSnapshot,
  type NearbyInteractionMatch,
} from "@/aiTempleLab/aiTempleInteractions";
import {
  createShanmenAiSkinPool,
  type ShanmenAiSkinPool,
  type ShanmenAiSkinTextureInfo,
  type ShanmenSkinMode,
} from "@/aiTempleLab/aiTempleShanmenSkin";
import {
  type AiTempleBuildingSlotId,
  type AiTempleLabSceneSpec,
} from "@/aiTempleLab/aiTempleSpatialConfig";
import {
  buildMainHallStandaloneV72Spec,
  MAIN_HALL_V7_SPEC,
  validateTempleBuildingSpec,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import { GUANYIN_HALL_V73_PLACEMENT } from "@/aiTempleLab/v73DualHallLayout";
import type {
  BuiltTempleArchitectureStats,
  SpecValidationSummary,
} from "@/aiTempleLab/architecture/templeArchitectureTypes";
import { AI_TEMPLE_ASSET_ROLLOUT_PLAN } from "@/aiTempleLab/assets/aiTempleAssetRegistry";
import type {
  AssetLoaderCacheStats,
  AssetVisualSourceMode,
  TempleAssetRolloutPhase,
  TempleAssetRuntimeDiagnostics,
} from "@/aiTempleLab/assets/aiTempleAssetTypes";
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
  interpolatePose,
  normalizeYawDeg,
  smoothLookAngles,
  smoothMovementInput,
  stepSpatialNavigation,
  type SpatialCameraPose,
  type SpatialMovementInput,
} from "@/spatial/spatialNavigation";
import {
  collectSpatialDeviceSnapshot,
  computeFrameWindowStats,
  type SpatialDeviceSnapshot,
} from "@/spatial/spatialPerformance";
import type { SpatialPathNode } from "@/spatial/spatialSceneConfig";

export type AiTempleRenderQualityMode = "high" | "balanced" | "lite";

export type AiTempleRenderMetrics = {
  fps: number;
  fpsMin: number;
  fpsMax: number;
  avgFrameMs: number;
  p95FrameMs: number;
  frameJitterMs: number;
  cpuRenderMs: number;
  triangles: number;
  drawCalls: number;
  geometriesCount: number;
  texturesCount: number;
  modelObjectCount: number;
  glbSuccessCount: number;
  glbTotalCount: number;
  glbReports: GlbModuleLoadReport[];
  shanmenSlot: BuildingSlotStatusSnapshot;
  mainHallSlot: BuildingSlotStatusSnapshot;
  guanyinHallSlot?: BuildingSlotStatusSnapshot;
  assetRegistryDiagnostics: TempleAssetRuntimeDiagnostics[];
  assetCacheStats: AssetLoaderCacheStats;
  assetRolloutPlan: TempleAssetRolloutPhase[];
  shanmenSkinMode: ShanmenSkinMode;
  shanmenSkinState: "loading" | "ready" | "error" | "procedural";
  shanmenSkinTextures: ShanmenAiSkinTextureInfo[];
  shanmenSkinVramMb: number;
  shanmenSkinError: string | null;
  customModelName: string | null;
  customModelTriangles: number;
  customModelMaterials: number;
  customModelTextures: number;
  hideOriginalSanctuaryForExternal: boolean;
  mainHallSanctuaryVisible: boolean;
  renderModeLabel: string;
  renderWidth: number;
  renderHeight: number;
  renderPixelRatio: number;
  lodEnabled: boolean;
  shadowsEnabled: boolean;
  initElapsedMs: number;
  sceneLoadElapsedMs: number;
  architectureStats: BuiltTempleArchitectureStats[];
  mainHallValidation: SpecValidationSummary;
  guanyinHallValidation?: SpecValidationSummary;
  pose: SpatialCameraPose;
  currentZoneLabel: string;
  nearbyInteraction: NearbyInteractionMatch | null;
  ritualState: AiTempleRitualSnapshot;
  boundaryNotice: string | null;
  collision: CollisionStepReport | null;
  contextLost: boolean;
  capabilities: WebGLCapabilityReport;
  device: SpatialDeviceSnapshot;
};

export type AiTempleRendererStatus =
  | { state: "loading"; progressPct: number; message: string }
  | { state: "ready" }
  | { state: "error"; message: string };

export type AiTempleSceneRendererHandle = {
  setVirtualMovement: (next: Partial<SpatialMovementInput>) => void;
  resetToInitialPose: () => void;
  travelToPathNode: (node: SpatialPathNode) => void;
  requestPointerLock: () => void;
  exitPointerLock: () => void;
  triggerInteraction: (
    id: AiTempleInteractionId,
    options?: { wishText?: string },
  ) => { ok: boolean; feedback: string } | null;
  replaceSlotWithFile: (
    slotId: AiTempleBuildingSlotId,
    file: { name: string; bytes: ArrayBuffer },
  ) => Promise<BuildingSlotStatusSnapshot>;
  replaceSlotWithUrl: (
    slotId: AiTempleBuildingSlotId,
    url: string,
    label?: string,
  ) => Promise<BuildingSlotStatusSnapshot>;
  switchSlotVisualSource: (
    slotId: AiTempleBuildingSlotId,
    mode: AssetVisualSourceMode,
  ) => Promise<BuildingSlotStatusSnapshot>;
  unloadSlot: (slotId: AiTempleBuildingSlotId) => BuildingSlotStatusSnapshot;
  restoreSlotPlaceholder: (
    slotId: AiTempleBuildingSlotId,
  ) => Promise<BuildingSlotStatusSnapshot>;
  updateSlotTransform: (
    slotId: AiTempleBuildingSlotId,
    patch: Partial<BuildingSlotTransform>,
  ) => BuildingSlotStatusSnapshot;
  replaceShanmenWithFile: (file: {
    name: string;
    bytes: ArrayBuffer;
  }) => Promise<BuildingSlotStatusSnapshot>;
  replaceShanmenWithUrl: (
    url: string,
    label?: string,
  ) => Promise<BuildingSlotStatusSnapshot>;
  unloadShanmenSlot: () => BuildingSlotStatusSnapshot;
  restoreShanmenPlaceholder: () => Promise<BuildingSlotStatusSnapshot>;
  updateShanmenTransform: (
    patch: Partial<BuildingSlotTransform>,
  ) => BuildingSlotStatusSnapshot;
  setHideOriginalSanctuaryForExternal: (hide: boolean) => void;
};

type Props = {
  sceneSpec: AiTempleLabSceneSpec;
  paused: boolean;
  speedMetersPerSec: number;
  qualityMode: AiTempleRenderQualityMode;
  lodEnabled: boolean;
  shadowsEnabled: boolean;
  debugCollision: boolean;
  invertHorizontalDrag: boolean;
  invertVerticalDrag?: boolean;
  shanmenSkinMode: ShanmenSkinMode;
  activeWishText?: string;
  customGlbFile?: { name: string; bytes: ArrayBuffer } | null;
  onStatusChange: (status: AiTempleRendererStatus) => void;
  onMetricsUpdate: (metrics: AiTempleRenderMetrics) => void;
  onPointerLockChange: (locked: boolean) => void;
  onTogglePause: () => void;
  onInteractionFeedback?: (feedback: string) => void;
};

const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _drawBuf = new THREE.Vector2();
const _customBox = new THREE.Box3();
const _customSize = new THREE.Vector3();
const _customCenter = new THREE.Vector3();
const _ndcPointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function resolveZoneLabel(
  x: number,
  z: number,
  zones: AiTempleLabSceneSpec["zones"],
  sceneId?: string,
): string {
  for (const zone of zones) {
    if (
      x >= zone.bounds.minX &&
      x <= zone.bounds.maxX &&
      z >= zone.bounds.minZ &&
      z <= zone.bounds.maxZ
    ) {
      return zone.label;
    }
  }
  if (sceneId === "v73-dual-halls") return "双殿连通青石广场";
  return zones.length <= 4 ? "大雄宝殿验证场域" : "寺院中轴区";
}

const MODE_LABELS: Record<AiTempleRenderQualityMode, string> = {
  high: "高画质模式（2.0x 分辨率 + 2K 软阴影 + 完整法线 PBR）",
  balanced: "平衡模式（1.5x 分辨率 + 2K 阴影 + LOD）",
  lite: "轻量模式（0.9x 分辨率 + 关闭阴影）",
};

function createOutdoorEnvironmentScene(): {
  scene: THREE.Scene;
  dispose: () => void;
} {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xc5d2da);

  const skyGeo = new THREE.SphereGeometry(20, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(0x55779c) },
      uMid: { value: new THREE.Color(0xb4c7d3) },
      uHorizon: { value: new THREE.Color(0xe6dcc8) },
      uGround: { value: new THREE.Color(0x635748) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vWorldPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, mix(uMid, uTop, smoothstep(0.15, 0.85, h)), smoothstep(0.0, 0.28, h))
          : mix(uHorizon, uGround, smoothstep(0.0, -0.35, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Warm solar highlight disk for authentic bronze & glazed ridge specular reflections
  const sunDiscGeo = new THREE.CircleGeometry(2.4, 16);
  const sunDiscMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.75, 2.05) });
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  sunDisc.position.set(11, 14, 9.5);
  sunDisc.lookAt(0, 0, 0);
  envScene.add(sunDisc);

  return {
    scene: envScene,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      sunDiscGeo.dispose();
      sunDiscMat.dispose();
    },
  };
}

export const AiTempleSceneRenderer = forwardRef<
  AiTempleSceneRendererHandle,
  Props
>(function AiTempleSceneRenderer(
  {
    sceneSpec,
    paused,
    speedMetersPerSec,
    qualityMode,
    lodEnabled,
    shadowsEnabled,
    debugCollision,
    invertHorizontalDrag,
    invertVerticalDrag = false,
    shanmenSkinMode,
    activeWishText = "阖家安康 · 岁岁平安",
    customGlbFile,
    onStatusChange,
    onMetricsUpdate,
    onPointerLockChange,
    onTogglePause,
    onInteractionFeedback,
  },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpatialCameraController | null>(null);
  const interactionCtrlRef = useRef<AiTempleInteractionController | null>(null);
  const collisionSystemRef = useRef<SpatialCollisionSystem>(
    new SpatialCollisionSystem(sceneSpec.collisionConfig),
  );
  const collisionDebugRef = useRef<SpatialCollisionDebugHandle | null>(null);
  const collisionReportRef = useRef<CollisionStepReport>(
    collisionSystemRef.current.createInitialStateReport(
      sceneSpec.initialPose.position[0],
      sceneSpec.initialPose.position[1],
      sceneSpec.initialPose.position[2],
    ),
  );

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const builtEnvRef = useRef<BuiltAiTempleEnvironment | null>(null);
  const materialPoolRef = useRef<AiTempleMaterialPool | null>(null);
  const shanmenSkinPoolRef = useRef<ShanmenAiSkinPool | null>(null);
  const shanmenSkinStatusRef = useRef<{
    state: "loading" | "ready" | "error";
    error: string | null;
  }>({ state: "loading", error: null });
  const capabilitiesRef = useRef<WebGLCapabilityReport>(
    probeSpatialWebCapabilities(),
  );

  const poseRef = useRef<SpatialCameraPose>({
    x: sceneSpec.initialPose.position[0],
    y: sceneSpec.initialPose.position[1],
    z: sceneSpec.initialPose.position[2],
    yawDeg: sceneSpec.initialPose.yawDeg,
    pitchDeg: sceneSpec.initialPose.pitchDeg,
  });
  const targetLookRef = useRef<{ yawDeg: number; pitchDeg: number }>({
    yawDeg: sceneSpec.initialPose.yawDeg,
    pitchDeg: sceneSpec.initialPose.pitchDeg,
  });
  const smoothedInputRef = useRef<SpatialMovementInput>({
    forward: 0,
    right: 0,
    up: 0,
    sprint: false,
  });
  const verticalTrimOffsetRef = useRef(0);
  const travelRef = useRef<{
    from: SpatialCameraPose;
    to: SpatialPathNode;
    elapsed: number;
    duration: number;
  } | null>(null);

  const specRef = useRef(sceneSpec);
  const pausedRef = useRef(paused);
  const speedRef = useRef(speedMetersPerSec);
  const qualityModeRef = useRef(qualityMode);
  const lodEnabledRef = useRef(lodEnabled);
  const shadowsEnabledRef = useRef(shadowsEnabled);
  const debugCollisionRef = useRef(debugCollision);
  const invertDragRef = useRef(invertHorizontalDrag);
  const invertVerticalDragRef = useRef(invertVerticalDrag);
  const shanmenSkinModeRef = useRef<ShanmenSkinMode>(shanmenSkinMode);
  const activeWishTextRef = useRef<string>(activeWishText);
  const boundaryNoticeRef = useRef<string | null>(null);
  const contextLostRef = useRef(false);
  const customModelMetaRef = useRef<{
    name: string | null;
    triangles: number;
    materials: number;
    textures: number;
  }>({
    name: null,
    triangles: 0,
    materials: 0,
    textures: 0,
  });
  const forceMetricsEmitRef = useRef<() => void>(() => {});

  specRef.current = sceneSpec;
  pausedRef.current = paused;
  speedRef.current = speedMetersPerSec;
  qualityModeRef.current = qualityMode;
  lodEnabledRef.current = lodEnabled;
  shadowsEnabledRef.current = shadowsEnabled;
  debugCollisionRef.current = debugCollision;
  invertDragRef.current = invertHorizontalDrag;
  invertVerticalDragRef.current = invertVerticalDrag;
  shanmenSkinModeRef.current = shanmenSkinMode;
  activeWishTextRef.current = activeWishText;

  const callbacksRef = useRef({
    onStatusChange,
    onMetricsUpdate,
    onPointerLockChange,
    onTogglePause,
    onInteractionFeedback,
  });
  callbacksRef.current = {
    onStatusChange,
    onMetricsUpdate,
    onPointerLockChange,
    onTogglePause,
    onInteractionFeedback,
  };

  const performResetPoseRef = useRef<() => void>(() => {});
  performResetPoseRef.current = () => {
    verticalTrimOffsetRef.current = 0;
    smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
    boundaryNoticeRef.current = null;
    const init = specRef.current.initialPose;
    const report = collisionSystemRef.current.createInitialStateReport(
      init.position[0],
      init.position[1],
      init.position[2],
    );
    const from = { ...poseRef.current };
    const dist = Math.hypot(
      report.eyePosition[0] - from.x,
      report.eyePosition[1] - from.y,
      report.eyePosition[2] - from.z,
    );
    const angleDiff = Math.max(
      Math.abs(normalizeYawDeg(init.yawDeg - from.yawDeg)),
      Math.abs(init.pitchDeg - from.pitchDeg),
    );
    if (!pausedRef.current && (dist > 0.03 || angleDiff > 0.5)) {
      travelRef.current = {
        from,
        to: {
          id: "ai-reset-pose",
          label: specRef.current.pathNodes[0]?.label ?? "初始起点",
          role: "entrance",
          position: [...report.eyePosition],
          yawDeg: init.yawDeg,
          pitchDeg: init.pitchDeg,
          connectedIds: [],
        },
        elapsed: 0,
        duration: Math.max(0.5, Math.min(1.4, dist * 0.16 + 0.35)),
      };
      return;
    }

    travelRef.current = null;
    collisionReportRef.current = report;
    poseRef.current = {
      x: report.eyePosition[0],
      y: report.eyePosition[1],
      z: report.eyePosition[2],
      yawDeg: init.yawDeg,
      pitchDeg: init.pitchDeg,
    };
    targetLookRef.current = { yawDeg: init.yawDeg, pitchDeg: init.pitchDeg };
  };

  useImperativeHandle(
    ref,
    () => ({
      setVirtualMovement: (next) => {
        if (
          (next.forward && Math.abs(next.forward) > 0) ||
          (next.right && Math.abs(next.right) > 0) ||
          (next.up && Math.abs(next.up) > 0)
        ) {
          travelRef.current = null;
          targetLookRef.current = {
            yawDeg: poseRef.current.yawDeg,
            pitchDeg: poseRef.current.pitchDeg,
          };
        }
        controllerRef.current?.setVirtualMovement(next);
      },
      resetToInitialPose: () => {
        performResetPoseRef.current();
      },
      travelToPathNode: (node) => {
        smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
        const from = { ...poseRef.current };
        const dist = Math.hypot(
          node.position[0] - from.x,
          node.position[1] - from.y,
          node.position[2] - from.z,
        );
        travelRef.current = {
          from,
          to: node,
          elapsed: 0,
          duration: Math.max(0.55, Math.min(2.2, dist * 0.18 + 0.4)),
        };
        boundaryNoticeRef.current = null;
      },
      requestPointerLock: () => {
        controllerRef.current?.requestPointerLock();
      },
      exitPointerLock: () => {
        controllerRef.current?.exitPointerLock();
      },
      triggerInteraction: (id, options) => {
        const ctrl = interactionCtrlRef.current;
        if (!ctrl) return null;
        travelRef.current = null;
        const res = ctrl.trigger(id, {
          wishText: options?.wishText ?? activeWishTextRef.current,
          currentPose: poseRef.current,
          playAudio: true,
        });
        callbacksRef.current.onInteractionFeedback?.(res.feedback);
        forceMetricsEmitRef.current();
        return res;
      },
      replaceSlotWithFile: async (slotId, file) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化，请稍后重试。");
        }
        const snap = await builtEnvRef.current.replaceSlotWithFile(slotId, file);
        forceMetricsEmitRef.current();
        return snap;
      },
      replaceSlotWithUrl: async (slotId, url, label) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化，请稍后重试。");
        }
        const snap = await builtEnvRef.current.replaceSlotWithUrl(
          slotId,
          url,
          label,
        );
        forceMetricsEmitRef.current();
        return snap;
      },
      switchSlotVisualSource: async (slotId, mode) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化，请稍后重试。");
        }
        const snap = await builtEnvRef.current.switchSlotVisualSource(slotId, mode);
        forceMetricsEmitRef.current();
        return snap;
      },
      unloadSlot: (slotId) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化。");
        }
        const snap = builtEnvRef.current.unloadSlot(slotId);
        forceMetricsEmitRef.current();
        return snap;
      },
      restoreSlotPlaceholder: async (slotId) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化。");
        }
        const snap = await builtEnvRef.current.restoreSlotPlaceholder(slotId);
        forceMetricsEmitRef.current();
        return snap;
      },
      updateSlotTransform: (slotId, patch) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化。");
        }
        const snap = builtEnvRef.current.updateSlotTransform(slotId, patch);
        forceMetricsEmitRef.current();
        return snap;
      },
      replaceShanmenWithFile: async (file) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化，请稍后重试。");
        }
        const snap = await builtEnvRef.current.replaceShanmenSlotWithFile(file);
        forceMetricsEmitRef.current();
        return snap;
      },
      replaceShanmenWithUrl: async (url, label) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化，请稍后重试。");
        }
        const snap = await builtEnvRef.current.replaceShanmenSlotWithUrl(
          url,
          label,
        );
        forceMetricsEmitRef.current();
        return snap;
      },
      unloadShanmenSlot: () => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化。");
        }
        const snap = builtEnvRef.current.unloadShanmenSlot();
        forceMetricsEmitRef.current();
        return snap;
      },
      restoreShanmenPlaceholder: async () => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化。");
        }
        const snap = await builtEnvRef.current.restoreShanmenSlotPlaceholder();
        forceMetricsEmitRef.current();
        return snap;
      },
      updateShanmenTransform: (patch) => {
        if (!builtEnvRef.current) {
          throw new Error("实验场景尚未完成初始化。");
        }
        const snap = builtEnvRef.current.updateShanmenSlotTransform(patch);
        forceMetricsEmitRef.current();
        return snap;
      },
      setHideOriginalSanctuaryForExternal: (hide) => {
        if (!builtEnvRef.current) return;
        builtEnvRef.current.setHideOriginalSanctuaryForExternal(hide);
        forceMetricsEmitRef.current();
      },
    }),
    [],
  );

  // Initialize isolated Three.js PBR WebGLRenderer and rebuild cleanly on scene mode change
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    travelRef.current = null;
    verticalTrimOffsetRef.current = 0;
    smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
    boundaryNoticeRef.current = null;

    const sceneEffectStartMs = performance.now();
    let initElapsedMs = 0;
    let sceneLoadElapsedMs = 0;

    const isStandaloneV72 = specRef.current.id === "v72-single-main-hall";
    const isDualV73 = specRef.current.id === "v73-dual-halls";
    const mainHallValidation = validateTempleBuildingSpec(
      isStandaloneV72 || isDualV73
        ? buildMainHallStandaloneV72Spec()
        : MAIN_HALL_V7_SPEC,
    );
    const guanyinHallValidation = isDualV73
      ? validateTempleBuildingSpec(GUANYIN_HALL_V73_PLACEMENT.spec)
      : undefined;

    const caps = probeSpatialWebCapabilities();
    capabilitiesRef.current = caps;

    if (!caps.webgl2Supported) {
      callbacksRef.current.onStatusChange({
        state: "error",
        message: "当前浏览器不支持 WebGL2，无法启动 Three.js 实时 3D 寺院实验。",
      });
      return;
    }

    const rect = mount.getBoundingClientRect();
    const initW = Math.max(320, Math.round(rect.width || 960));
    const initH = Math.max(240, Math.round(rect.height || 540));

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !caps.isSoftwareGl,
        powerPreference: "high-performance",
      });
    } catch {
      callbacksRef.current.onStatusChange({
        state: "error",
        message: "WebGL2 渲染上下文初始化失败，请确认已启用图形加速。",
      });
      return;
    }

    const initDevice = collectSpatialDeviceSnapshot();
    const maxDesktopPr = initDevice.isLikelyMobile ? 1.5 : 2.0;
    const initBalancedPr = initDevice.isLikelyMobile ? 1.25 : 1.5;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = !caps.isSoftwareGl && shadowsEnabledRef.current;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(
      caps.isSoftwareGl
        ? 1
        : qualityModeRef.current === "lite"
          ? 0.9
          : qualityModeRef.current === "high"
            ? Math.min(window.devicePixelRatio || 1, maxDesktopPr)
            : Math.min(window.devicePixelRatio || 1, initBalancedPr),
    );
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    const skyMistColor = new THREE.Color(0xc9ced1);
    scene.background = skyMistColor;
    scene.fog = new THREE.FogExp2(0xc9ced1, 0.006);
    sceneRef.current = scene;

    // Visible atmospheric sky dome (follows camera position so horizon remains distant)
    const skyDomeGeo = new THREE.SphereGeometry(135, 32, 20);
    const skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x597899) },
        uMidSky: { value: new THREE.Color(0xa1b7c5) },
        uHorizon: { value: new THREE.Color(0xd7d6cd) },
        uGround: { value: new THREE.Color(0x88847b) },
        uSunDir: { value: new THREE.Vector3(15, 19, 13).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 sky = h >= 0.0
            ? mix(uHorizon, mix(uMidSky, uZenith, smoothstep(0.12, 0.72, h)), smoothstep(0.0, 0.22, h))
            : mix(uHorizon, uGround, smoothstep(0.0, -0.25, h));
          float sunAmt = max(dot(d, uSunDir), 0.0);
          sky += vec3(0.24, 0.19, 0.12) * pow(sunAmt, 14.0) + vec3(0.18, 0.15, 0.10) * pow(sunAmt, 96.0);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    skyDome.renderOrder = -1;
    skyDome.frustumCulled = false;
    scene.add(skyDome);

    // Outdoor sky + temple courtyard IBL reflection map (replaces indoor RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const outdoorEnv = createOutdoorEnvironmentScene();
    const envTex = pmremGenerator.fromScene(outdoorEnv.scene, 0.035).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.85;
    outdoorEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      specRef.current.cameraFov,
      initW / initH,
      0.16,
      180,
    );
    cameraRef.current = camera;

    // 4-light natural daylight courtyard rig calibrated for realistic photographic albedo textures
    const hemi = new THREE.HemisphereLight(0xd2e4f4, 0x625444, 0.88);
    hemi.position.set(0, 30, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe7c2, 2.15);
    if (isDualV73) {
      sun.position.set(14, 28, -4);
      sun.target.position.set(8, 0, -19);
    } else if (isStandaloneV72) {
      sun.position.set(14, 24, -4);
      sun.target.position.set(0, 0, -22);
    } else {
      sun.position.set(16, 26, 12);
      sun.target.position.set(0, 0, -5);
    }
    scene.add(sun.target);
    sun.castShadow = !caps.isSoftwareGl && shadowsEnabledRef.current;
    const initShadowRes =
      qualityModeRef.current === "lite"
        ? 1024
        : qualityModeRef.current === "high" && !initDevice.isLikelyMobile
          ? 2048
          : 1536;
    sun.shadow.mapSize.set(initShadowRes, initShadowRes);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = isDualV73 ? 82 : isStandaloneV72 ? 68 : 88;
    const frustumHalf = isDualV73 ? 24 : isStandaloneV72 ? 18 : 22;
    const frustumDepthHalf = isDualV73 ? 22 : isStandaloneV72 ? 18 : 28;
    sun.shadow.camera.left = -frustumHalf;
    sun.shadow.camera.right = frustumHalf;
    sun.shadow.camera.top = frustumDepthHalf;
    sun.shadow.camera.bottom = -frustumDepthHalf;
    sun.shadow.bias = -0.00024;
    sun.shadow.normalBias = 0.018;
    sun.shadow.radius = 2.2;
    scene.add(sun);
    sunLightRef.current = sun;

    const rim = new THREE.DirectionalLight(0xbcd2e6, 0.44);
    rim.position.set(-14, 11, -15);
    scene.add(rim);

    // Warm stone-flagstone bounce fill illuminating under-eave brackets and rafters
    const bounceFill = new THREE.DirectionalLight(0xd9be98, 0.34);
    bounceFill.position.set(0, 1.8, 12);
    scene.add(bounceFill);

    const materialPool = createAiTempleMaterialPool(
      renderer.capabilities.getMaxAnisotropy(),
    );
    materialPoolRef.current = materialPool;

    const collisionSystem = new SpatialCollisionSystem(
      specRef.current.collisionConfig,
    );
    collisionSystemRef.current = collisionSystem;

    const initReport = collisionSystem.createInitialStateReport(
      specRef.current.initialPose.position[0],
      specRef.current.initialPose.position[1],
      specRef.current.initialPose.position[2],
    );
    collisionReportRef.current = initReport;
    poseRef.current = {
      x: initReport.eyePosition[0],
      y: initReport.eyePosition[1],
      z: initReport.eyePosition[2],
      yawDeg: specRef.current.initialPose.yawDeg,
      pitchDeg: specRef.current.initialPose.pitchDeg,
    };
    targetLookRef.current = {
      yawDeg: specRef.current.initialPose.yawDeg,
      pitchDeg: specRef.current.initialPose.pitchDeg,
    };

    const debugLayer = createSpatialCollisionDebugLayer(
      specRef.current.collisionConfig,
    );
    debugLayer.setEnabled(debugCollisionRef.current);
    if (debugCollisionRef.current) {
      debugLayer.updateFromReport(initReport);
    }
    scene.add(debugLayer.group);
    collisionDebugRef.current = debugLayer;

    const interactionCtrl = new AiTempleInteractionController();
    scene.add(interactionCtrl.group);
    interactionCtrlRef.current = interactionCtrl;

    const controller = new SpatialCameraController({
      canvas: renderer.domElement,
      getPose: () => ({
        ...poseRef.current,
        yawDeg: targetLookRef.current.yawDeg,
        pitchDeg: targetLookRef.current.pitchDeg,
      }),
      isPaused: () => pausedRef.current,
      invertHorizontalDrag: invertDragRef.current,
      invertVerticalDrag: invertVerticalDragRef.current,
      pitchBounds: [-62, 68],
      dragSensitivity: 0.16,
      touchSensitivity: 0.21,
      pointerLockSensitivity: 0.12,
      callbacks: {
        onPoseLookChange: (yawDeg, pitchDeg) => {
          travelRef.current = null;
          interactionCtrl.clearBowMotion();
          targetLookRef.current = { yawDeg, pitchDeg };
        },
        onPointerLockChange: (locked) => {
          callbacksRef.current.onPointerLockChange(locked);
        },
        onTogglePause: () => {
          callbacksRef.current.onTogglePause();
        },
        onResetPose: () => {
          interactionCtrl.clearBowMotion();
          performResetPoseRef.current();
        },
        onInteractKey: () => {
          const near = findNearestTempleInteraction(poseRef.current, {
            includeInterior: interactionCtrl.isInteriorRitualsEnabled(),
          });
          if (!near) return false;
          travelRef.current = null;
          const res = interactionCtrl.trigger(near.anchor.id, {
            wishText: activeWishTextRef.current,
            currentPose: poseRef.current,
            playAudio: true,
          });
          callbacksRef.current.onInteractionFeedback?.(res.feedback);
          forceMetricsEmitRef.current();
          return true;
        },
        onInspectAnchorAtNdc: (ndcX, ndcY) => {
          if (pausedRef.current) return;
          _ndcPointer.set(ndcX, ndcY);
          _raycaster.setFromCamera(_ndcPointer, camera);
          const hits = _raycaster.intersectObjects(
            interactionCtrl.raycastTargets,
            false,
          );
          const first = hits[0];
          if (!first || first.distance > 4.2) return;
          const interactionId = first.object.userData.interactionId as
            | AiTempleInteractionId
            | undefined;
          if (!interactionId) return;
          travelRef.current = null;
          const res = interactionCtrl.trigger(interactionId, {
            wishText: activeWishTextRef.current,
            currentPose: poseRef.current,
            playAudio: true,
          });
          callbacksRef.current.onInteractionFeedback?.(res.feedback);
          forceMetricsEmitRef.current();
        },
      },
    });
    controllerRef.current = controller;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLostRef.current = true;
    };
    const onContextRestored = () => {
      contextLostRef.current = false;
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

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

    const loadAbort = new AbortController();
    let disposed = false;

    const hasShanmenSlot = specRef.current.buildingSlots.some(
      (s) => s.slotId === "shanmen-gate",
    );

    callbacksRef.current.onStatusChange({
      state: "loading",
      progressPct: 10,
      message: isDualV73
        ? "正在构建 V7.3 大雄宝殿与观音殿双建筑空间组合验证场景…"
        : isStandaloneV72
          ? "正在构建 V7.2 单体大雄宝殿实体结构与空间验证环境…"
          : "正在初始化山门 AI 实景 PBR 皮肤贴图与加载 GLB 建筑模块…",
    });

    initElapsedMs = Number((performance.now() - sceneEffectStartMs).toFixed(1));
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const aiSkinPromise = hasShanmenSlot
      ? createShanmenAiSkinPool({
          basePool: materialPool,
          maxAnisotropy: maxAniso,
          signal: loadAbort.signal,
        })
          .then((skinPool) => {
            if (disposed || loadAbort.signal.aborted) {
              skinPool.dispose();
              return null;
            }
            shanmenSkinPoolRef.current = skinPool;
            shanmenSkinStatusRef.current = { state: "ready", error: null };
            if (builtEnvRef.current) {
              builtEnvRef.current.setShanmenSkin(shanmenSkinModeRef.current, skinPool);
              if (!caps.isSoftwareGl) {
                try {
                  renderer.compile(scene, camera);
                } catch (compileErr) {
                  console.warn("Shanmen AI skin shader compile warning:", compileErr);
                }
              }
              forceMetricsEmitRef.current();
            }
            return skinPool;
          })
          .catch((err) => {
            if (disposed || loadAbort.signal.aborted) return null;
            const msg = err instanceof Error ? err.message : "山门 AI 实景皮肤初始化失败";
            console.warn("Shanmen AI skin load warning:", err);
            shanmenSkinStatusRef.current = { state: "error", error: msg };
            forceMetricsEmitRef.current();
            return null;
          })
      : Promise.resolve(null);

    void buildAiTempleExperimentScene({
      sceneSpec: specRef.current,
      materials: materialPool,
      shanmenSkinMode: shanmenSkinModeRef.current,
      shanmenAiSkinPool: shanmenSkinPoolRef.current,
      castShadow: !caps.isSoftwareGl && shadowsEnabledRef.current,
      renderer,
      maxAnisotropy: maxAniso,
      onWalkableFloorsChange: (meshes) => {
        if (!disposed) {
          collisionSystem.getGroundDetector().setFloorMeshes(meshes);
        }
      },
      onSlotCollisionChange: (slotId, override) => {
        if (disposed) return;
        collisionSystem.setSlotCollisionOverride(slotId, override);
        collisionDebugRef.current?.syncProxies(collisionSystem.getActiveProxies());
        if (debugCollisionRef.current && collisionDebugRef.current) {
          collisionDebugRef.current.updateFromReport(collisionReportRef.current);
        }
      },
      onMainHallSanctuaryChange: (visible) => {
        if (disposed) return;
        interactionCtrl.setInteriorRitualsEnabled(visible);
      },
      signal: loadAbort.signal,
      onProgress: (done, total, msg) => {
        if (disposed || loadAbort.signal.aborted) return;
        const pct = total > 0 ? Math.min(95, Math.round((done / total) * 90 + 10)) : 50;
        callbacksRef.current.onStatusChange({
          state: "loading",
          progressPct: pct,
          message: msg,
        });
      },
    })
      .then(async (built) => {
        if (disposed || loadAbort.signal.aborted) {
          built.dispose();
          return;
        }
        // Ensure AI photographic skin resolves before first ready frame if still decoding
        const resolvedSkin = shanmenSkinPoolRef.current ?? (await aiSkinPromise);
        if (disposed || loadAbort.signal.aborted) {
          built.dispose();
          return;
        }
        builtEnvRef.current = built;
        if (resolvedSkin) {
          built.setShanmenSkin(shanmenSkinModeRef.current, resolvedSkin);
        }
        built.setLodEnabled(lodEnabledRef.current);
        scene.add(built.rootGroup);
        collisionSystem
          .getGroundDetector()
          .setFloorMeshes(built.walkableFloorMeshes);

        if (!caps.isSoftwareGl) {
          try {
            renderer.compile(scene, camera);
          } catch (compileErr) {
            console.warn("Initial scene shader compile warning:", compileErr);
          }
        }

        // Snap initial ground height cleanly against real floor mesh raycast
        const snapInit = collisionSystem.createInitialStateReport(
          poseRef.current.x,
          poseRef.current.y,
          poseRef.current.z,
        );
        collisionReportRef.current = snapInit;
        poseRef.current = {
          ...poseRef.current,
          x: snapInit.eyePosition[0],
          y: snapInit.eyePosition[1],
          z: snapInit.eyePosition[2],
        };
        sceneLoadElapsedMs = Number(
          (performance.now() - sceneEffectStartMs).toFixed(1),
        );

        callbacksRef.current.onStatusChange({ state: "ready" });
      })
      .catch((err) => {
        if (disposed || loadAbort.signal.aborted) return;
        callbacksRef.current.onStatusChange({
          state: "error",
          message:
            err instanceof Error
              ? err.message
              : "3D 实验场景初始化失败，请刷新重试。",
        });
      });

    let frameId = 0;
    let lastTimeMs = performance.now();
    let fpsAccumMs = 0;
    let frameDeltasWindow: number[] = [];
    let cpuRenderAccumMs = 0;
    let measuredFps = 0;
    let measuredFpsMin = 0;
    let measuredFpsMax = 0;
    let measuredAvgFrameMs = 0;
    let measuredP95FrameMs = 0;
    let measuredJitterMs = 0;
    let measuredCpuRenderMs = 0;
    let lastMetricsEmitMs = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDeltaMs = Math.max(1, now - lastTimeMs);
      const dtSec = Math.min(rawDeltaMs / 1000, 0.1);
      lastTimeMs = now;

      fpsAccumMs += rawDeltaMs;
      frameDeltasWindow.push(rawDeltaMs);
      if (fpsAccumMs >= 500) {
        const stats = computeFrameWindowStats(frameDeltasWindow);
        measuredFps = stats.fps;
        measuredFpsMin = stats.fpsMin;
        measuredFpsMax = stats.fpsMax;
        measuredAvgFrameMs = stats.avgFrameMs;
        measuredP95FrameMs = stats.p95FrameMs;
        measuredJitterMs = stats.frameJitterMs;
        measuredCpuRenderMs = Number(
          (cpuRenderAccumMs / Math.max(1, frameDeltasWindow.length)).toFixed(1),
        );
        fpsAccumMs = 0;
        frameDeltasWindow = [];
        cpuRenderAccumMs = 0;
      }

      if (pausedRef.current) {
        smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
      } else if (travelRef.current) {
        const input = controller.getMovementInput();
        if (
          Math.abs(input.forward) > 0.05 ||
          Math.abs(input.right) > 0.05
        ) {
          travelRef.current = null;
          targetLookRef.current = {
            yawDeg: poseRef.current.yawDeg,
            pitchDeg: poseRef.current.pitchDeg,
          };
        } else {
          travelRef.current.elapsed += dtSec;
          const alpha =
            travelRef.current.elapsed / travelRef.current.duration;
          const interp = interpolatePose(
            travelRef.current.from,
            travelRef.current.to,
            alpha,
          );
          poseRef.current = interp;
          targetLookRef.current = {
            yawDeg: interp.yawDeg,
            pitchDeg: interp.pitchDeg,
          };
          collisionReportRef.current =
            collisionSystemRef.current.createInitialStateReport(
              interp.x,
              interp.y,
              interp.z,
            );
          if (alpha >= 1) travelRef.current = null;
        }
      }

      if (!pausedRef.current && !travelRef.current) {
        const rawInput = controller.getMovementInput();
        const moveInput = smoothMovementInput(
          smoothedInputRef.current,
          rawInput,
          dtSec,
          smoothedInputRef.current,
        );
        const hasMove =
          Math.abs(moveInput.forward) > 0 ||
          Math.abs(moveInput.right) > 0 ||
          Math.abs(moveInput.up) > 0;

        if (hasMove) {
          interactionCtrl.clearBowMotion();
          const stepRes = stepSpatialNavigation({
            current: poseRef.current,
            input: moveInput,
            dtSec,
            speedMetersPerSec: speedRef.current,
            collisionSystem: collisionSystemRef.current,
            verticalTrimOffset: verticalTrimOffsetRef.current,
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
          verticalTrimOffsetRef.current = stepRes.nextVerticalTrimOffset;
          collisionReportRef.current = stepRes.collisionReport;
          boundaryNoticeRef.current = stepRes.collisionReport.boundaryNotice;
        } else {
          const bowPose = interactionCtrl.update(dtSec);
          if (bowPose) {
            poseRef.current = bowPose;
            targetLookRef.current = {
              yawDeg: bowPose.yawDeg,
              pitchDeg: bowPose.pitchDeg,
            };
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
        }
      } else {
        interactionCtrl.update(pausedRef.current ? 0 : dtSec);
      }

      const p = poseRef.current;
      if (debugCollisionRef.current && collisionDebugRef.current) {
        collisionDebugRef.current.updateFromReport(collisionReportRef.current);
      }

      camera.position.set(p.x, p.y, p.z);
      skyDome.position.set(p.x, p.y, p.z);
      _euler.set(
        THREE.MathUtils.degToRad(p.pitchDeg),
        THREE.MathUtils.degToRad(p.yawDeg),
        0,
        "YXZ",
      );
      camera.quaternion.setFromEuler(_euler);

      if (!contextLostRef.current) {
        if (lodEnabledRef.current && builtEnvRef.current) {
          for (const lod of builtEnvRef.current.lodNodes) {
            lod.update(camera);
          }
        }
        const renderStart = performance.now();
        renderer.render(scene, camera);
        cpuRenderAccumMs += performance.now() - renderStart;
      }

      const emitMetricsSnapshot = () => {
        renderer.getDrawingBufferSize(_drawBuf);
        const built = builtEnvRef.current;
        const p = poseRef.current;
        const makeFallbackSlot = (
          slotId: AiTempleBuildingSlotId,
          slotLabel: string,
        ): BuildingSlotStatusSnapshot => ({
          slotId,
          slotLabel,
          status: "unloaded",
          isPlaceholderAsset: true,
          sourceLabel: "初始化中",
          sourceUrl: null,
          errorMessage: null,
          transform: {
            ...DEFAULT_BUILDING_SLOT_TRANSFORM,
            positionOffset: [...DEFAULT_BUILDING_SLOT_TRANSFORM.positionOffset],
          },
          inspection: createDefaultSlotInspection(),
          worldBounds: { width: 0, height: 0, depth: 0, minY: 0 },
        });

        callbacksRef.current.onMetricsUpdate({
          fps: measuredFps,
          fpsMin: measuredFpsMin,
          fpsMax: measuredFpsMax,
          avgFrameMs: measuredAvgFrameMs,
          p95FrameMs: measuredP95FrameMs,
          frameJitterMs: measuredJitterMs,
          cpuRenderMs: measuredCpuRenderMs,
          triangles: renderer.info.render.triangles,
          drawCalls: renderer.info.render.calls,
          geometriesCount: renderer.info.memory.geometries,
          texturesCount: renderer.info.memory.textures,
          modelObjectCount:
            (built?.modelObjectCount ?? 0) +
            (customModelMetaRef.current.name ? 1 : 0),
          glbSuccessCount: built?.glbSuccessCount ?? 0,
          glbTotalCount: built?.glbTotalCount ?? specRef.current.glbModules.length,
          glbReports: built?.glbReports ?? [],
          shanmenSlot:
            built?.getSlotStatus("shanmen-gate") ??
            makeFallbackSlot("shanmen-gate", "山门高精度建筑替换插槽"),
          mainHallSlot:
            built?.getSlotStatus("main-hall") ??
            makeFallbackSlot("main-hall", "大雄宝殿高精度主殿替换插槽"),
          guanyinHallSlot: isDualV73
            ? built?.getSlotStatus("guanyin-hall") ??
              makeFallbackSlot("guanyin-hall", "观音殿高精度偏殿替换插槽")
            : undefined,
          assetRegistryDiagnostics: built?.getAssetDiagnostics() ?? [],
          assetCacheStats: built?.getAssetCacheStats() ?? {
            cachedUrlCount: 0,
            inFlightCount: 0,
            totalLoadRequests: 0,
            cacheHits: 0,
            dedupedInFlightHits: 0,
            fallbackActivations: 0,
          },
          assetRolloutPlan: built?.getRolloutPlan() ?? AI_TEMPLE_ASSET_ROLLOUT_PLAN,
          shanmenSkinMode: shanmenSkinModeRef.current,
          shanmenSkinState:
            shanmenSkinModeRef.current === "procedural"
              ? "procedural"
              : shanmenSkinStatusRef.current.state,
          shanmenSkinTextures: shanmenSkinPoolRef.current?.textureInfos ?? [],
          shanmenSkinVramMb: shanmenSkinPoolRef.current?.estimatedVramMb ?? 0,
          shanmenSkinError: shanmenSkinStatusRef.current.error,
          customModelName: customModelMetaRef.current.name,
          customModelTriangles: customModelMetaRef.current.triangles,
          customModelMaterials: customModelMetaRef.current.materials,
          customModelTextures: customModelMetaRef.current.textures,
          hideOriginalSanctuaryForExternal:
            built?.getHideOriginalSanctuaryForExternal() ?? true,
          mainHallSanctuaryVisible:
            built?.isMainHallSanctuaryVisible() ?? true,
          renderModeLabel: caps.isSoftwareGl
            ? "软件兼容模式（Software WebGL）"
            : MODE_LABELS[qualityModeRef.current],
          renderWidth: _drawBuf.x,
          renderHeight: _drawBuf.y,
          renderPixelRatio: renderer.getPixelRatio(),
          lodEnabled: lodEnabledRef.current,
          shadowsEnabled:
            !caps.isSoftwareGl &&
            shadowsEnabledRef.current &&
            qualityModeRef.current !== "lite",
          initElapsedMs,
          sceneLoadElapsedMs,
          architectureStats: built?.architectureStats ?? [],
          mainHallValidation,
          guanyinHallValidation,
          pose: { ...p },
          currentZoneLabel: resolveZoneLabel(
            p.x,
            p.z,
            specRef.current.zones,
            specRef.current.id,
          ),
          nearbyInteraction: findNearestTempleInteraction(p, {
            includeInterior: interactionCtrl.isInteriorRitualsEnabled(),
          }),
          ritualState: interactionCtrl.getSnapshot(),
          boundaryNotice: boundaryNoticeRef.current,
          collision: collisionReportRef.current,
          contextLost: contextLostRef.current,
          capabilities: caps,
          device: collectSpatialDeviceSnapshot(),
        });
      };

      forceMetricsEmitRef.current = emitMetricsSnapshot;

      if (now - lastMetricsEmitMs > 180) {
        lastMetricsEmitMs = now;
        emitMetricsSnapshot();
      }

      if (caps.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (caps.isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      loadAbort.abort();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObs.disconnect();

      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener(
        "webglcontextrestored",
        onContextRestored,
      );

      controller.dispose();
      controllerRef.current = null;

      if (collisionDebugRef.current) {
        scene.remove(collisionDebugRef.current.group);
        collisionDebugRef.current.dispose();
        collisionDebugRef.current = null;
      }
      if (interactionCtrlRef.current) {
        scene.remove(interactionCtrlRef.current.group);
        interactionCtrlRef.current.dispose();
        interactionCtrlRef.current = null;
      }
      if (builtEnvRef.current) {
        scene.remove(builtEnvRef.current.rootGroup);
        builtEnvRef.current.dispose();
        builtEnvRef.current = null;
      }
      if (shanmenSkinPoolRef.current) {
        shanmenSkinPoolRef.current.dispose();
        shanmenSkinPoolRef.current = null;
      }
      materialPool.dispose();
      materialPoolRef.current = null;
      scene.remove(skyDome);
      skyDomeGeo.dispose();
      skyDomeMat.dispose();
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      sunLightRef.current = null;

      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneSpec.id]);

  // Sync qualityMode / LOD / Shadows without tearing down WebGL context
  useEffect(() => {
    const renderer = rendererRef.current;
    const sun = sunLightRef.current;
    const built = builtEnvRef.current;
    const caps = capabilitiesRef.current;
    if (!renderer) return;

    const effectiveShadows =
      !caps.isSoftwareGl && shadowsEnabled && qualityMode !== "lite";
    const dev = collectSpatialDeviceSnapshot();
    const targetShadowRes =
      qualityMode === "lite"
        ? 1024
        : qualityMode === "high" && !dev.isLikelyMobile
          ? 2048
          : 1536;

    renderer.shadowMap.enabled = effectiveShadows;
    if (sun) {
      sun.castShadow = effectiveShadows;
      if (sun.shadow.mapSize.x !== targetShadowRes) {
        sun.shadow.mapSize.set(targetShadowRes, targetShadowRes);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }
    }
    built?.setShadowsEnabled(effectiveShadows);
    built?.setLodEnabled(lodEnabled);

    const highPr = dev.isLikelyMobile ? 1.5 : 2.0;
    const balancedPr = dev.isLikelyMobile ? 1.25 : 1.5;
    const targetPr = caps.isSoftwareGl
      ? 1
      : qualityMode === "lite"
        ? 0.9
        : qualityMode === "high"
          ? Math.min(window.devicePixelRatio || 1, highPr)
          : Math.min(window.devicePixelRatio || 1, balancedPr);
    renderer.setPixelRatio(targetPr);
  }, [qualityMode, lodEnabled, shadowsEnabled]);

  useEffect(() => {
    const built = builtEnvRef.current;
    if (!built) return;
    built.setShanmenSkin(shanmenSkinMode, shanmenSkinPoolRef.current);
    forceMetricsEmitRef.current();
  }, [shanmenSkinMode]);

  useEffect(() => {
    collisionDebugRef.current?.setEnabled(debugCollision);
    if (debugCollision && collisionDebugRef.current) {
      collisionDebugRef.current.updateFromReport(collisionReportRef.current);
    }
  }, [debugCollision]);

  useEffect(() => {
    controllerRef.current?.setInvertHorizontalDrag(invertHorizontalDrag);
  }, [invertHorizontalDrag]);

  useEffect(() => {
    controllerRef.current?.setInvertVerticalDrag(invertVerticalDrag);
  }, [invertVerticalDrag]);

  // Support importing user's external AI-generated .glb/.gltf file into courtyard showcase
  useEffect(() => {
    const built = builtEnvRef.current;
    if (!built) return;

    while (built.customModelContainer.children.length > 0) {
      const child = built.customModelContainer.children[0];
      built.customModelContainer.remove(child);
      disposeBuildingAssetResources(child, {
        disposeMaterialsAndTextures: true,
      });
    }
    customModelMetaRef.current = {
      name: null,
      triangles: 0,
      materials: 0,
      textures: 0,
    };

    if (!customGlbFile) {
      forceMetricsEmitRef.current();
      return;
    }

    let cancelled = false;
    const configured = createConfiguredGltfLoader({
      renderer: rendererRef.current,
    });
    void parseBuildingGltfFromBytes({
      loader: configured.loader,
      bytes: customGlbFile.bytes,
      fileName: customGlbFile.name,
    })
      .then((gltf) => {
        if (cancelled || !builtEnvRef.current) {
          disposeBuildingAssetResources(gltf.scene, {
            disposeMaterialsAndTextures: true,
          });
          return;
        }
        const root = gltf.scene;
        const castShadow =
          !capabilitiesRef.current.isSoftwareGl &&
          shadowsEnabledRef.current &&
          qualityModeRef.current !== "lite";
        const maxAniso =
          rendererRef.current?.capabilities.getMaxAnisotropy() ?? 4;
        const inspection = inspectAndPrepareExternalBuildingAsset(root, {
          castShadow,
          maxAnisotropy: maxAniso,
          preserveOriginalMaterials: true,
        });

        // Normalize bounding size to ~2.4m height and ground bottom flush at y=0
        _customBox.setFromObject(root);
        _customBox.getSize(_customSize);
        const maxDim = Math.max(_customSize.x, _customSize.y, _customSize.z, 0.01);
        const normScale = maxDim > 4.2 || maxDim < 0.8 ? 2.4 / maxDim : 1.0;
        root.scale.setScalar(normScale);
        root.updateMatrixWorld(true);

        _customBox.setFromObject(root);
        _customBox.getCenter(_customCenter);
        root.position.set(
          3.65 - _customCenter.x,
          -_customBox.min.y,
          2.0 - _customCenter.z,
        );

        builtEnvRef.current.customModelContainer.add(root);
        customModelMetaRef.current = {
          name: customGlbFile.name,
          triangles: inspection.triangles,
          materials: inspection.materialCount,
          textures: inspection.textureCount,
        };
        forceMetricsEmitRef.current();
      })
      .catch((err) => {
        console.warn("Custom GLB parse error:", err);
        const message =
          err instanceof Error ? err.message : "前院点景 GLB 模型解析失败";
        callbacksRef.current.onInteractionFeedback?.(`模型解析失败：${message}`);
      })
      .finally(() => {
        configured.dispose();
      });

    return () => {
      cancelled = true;
    };
  }, [customGlbFile]);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
    />
  );
});
