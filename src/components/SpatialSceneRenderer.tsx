import { SparkRenderer, type SplatMesh } from "@sparkjsdev/spark";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import * as THREE from "three";
import {
  loadSpatialSplatAsset,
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
  createSpatialInteractionLayer,
  type SpatialInteractionLayerHandle,
} from "@/spatial/spatialInteractionLayer";
import {
  createPoseFromSpec,
  interpolatePose,
  normalizeYawDeg,
  smoothLookAngles,
  smoothMovementInput,
  stepSpatialNavigation,
  type SpatialCameraPose,
  type SpatialMovementInput,
} from "@/spatial/spatialNavigation";
import type {
  SpatialAssetFormat,
  SpatialInteractiveAnchor,
  SpatialPathNode,
  SpatialSceneSpec,
} from "@/spatial/spatialSceneConfig";
import {
  chooseInitialQualityTier,
  collectSpatialDeviceSnapshot,
  computeDynamicRenderTargets,
  computeFrameWindowStats,
  getSpatialRenderTuning,
  resolveQualityPriorityMode,
  SPATIAL_TIER_SHORT_LABELS,
  stepAdaptiveQualityTier,
  type SpatialDeviceSnapshot,
  type SpatialMotionPhase,
  type SpatialQualityPreference,
  type SpatialQualityPriorityMode,
  type SpatialQualityTier,
  type SpatialRenderTuning,
} from "@/spatial/spatialPerformance";

export type SpatialRenderMetrics = {
  fps: number;
  fpsMin?: number;
  fpsMax?: number;
  avgFrameMs?: number;
  p95FrameMs?: number;
  frameJitterMs?: number;
  cpuRenderMs?: number;
  splatCount: number;
  activeSplats?: number;
  loadTimeMs: number;
  renderPixelRatio?: number;
  renderWidth?: number;
  renderHeight?: number;
  activeQualityTier?: SpatialQualityTier;
  loadedAssetTier?: SpatialQualityTier;
  loadedAssetSizeLabel?: string;
  loadedAssetFormat?: SpatialAssetFormat;
  motionPhase?: SpatialMotionPhase;
  dynamicOptimizationActive?: boolean;
  qualityPriorityMode?: SpatialQualityPriorityMode;
  switchingAssetLabel?: string | null;
  effectiveSortIntervalMs?: number;
  sparkUpdateIntervalMs?: number;
  sparkUpdateMode?: "auto" | "decoupled-throttled";
  activeShDegree?: number;
  activeBlurAmount?: number;
  highlightSoftKneeActive?: boolean;
  lodStatusNote?: string;
  pose: SpatialCameraPose;
  boundaryNotice: string | null;
  collision: CollisionStepReport | null;
  contextLost: boolean;
  capabilities: WebGLCapabilityReport;
  device?: SpatialDeviceSnapshot;
};

export type SpatialRendererStatus =
  | { state: "loading"; progressPct: number | null; message: string }
  | { state: "ready" }
  | { state: "error"; message: string };

export type SpatialSceneRendererHandle = {
  setVirtualMovement: (next: Partial<SpatialMovementInput>) => void;
  resetToInitialPose: () => void;
  travelToPathNode: (node: SpatialPathNode) => void;
  requestPointerLock: () => void;
  exitPointerLock: () => void;
};

type Props = {
  sceneSpec: SpatialSceneSpec;
  customFileBytes?: Uint8Array | null;
  customFileName?: string;
  reloadToken: number;
  paused: boolean;
  speedMetersPerSec: number;
  showInteractionAnchors: boolean;
  debugCollision: boolean;
  invertHorizontalDrag?: boolean;
  naturalWalkMode?: boolean;
  adaptivePerformance?: boolean;
  qualityPreference?: SpatialQualityPreference;
  dynamicOptimizationEnabled?: boolean;
  onStatusChange: (status: SpatialRendererStatus) => void;
  onMetricsUpdate: (metrics: SpatialRenderMetrics) => void;
  onPointerLockChange: (locked: boolean) => void;
  onTogglePause: () => void;
  onSelectAnchor: (anchor: SpatialInteractiveAnchor | null) => void;
};

const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _sparkCamPos = new THREE.Vector3();
const _sparkCamDir = new THREE.Vector3();
const _drawBufSize = new THREE.Vector2();

const MOTION_SETTLE_COOLDOWN_MS = 450;
const MIN_PIXEL_RATIO_SWITCH_MS = 850;
const AUTO_TIER_SWAP_COOLDOWN_MS = 10000;
const AUTO_TIER_HYSTERESIS_WINDOWS = 3;
const TEMPLE_HIGHLIGHT_SOFT_KNEE = 0.84;

/**
 * 基于 @sparkjsdev/spark 原生 splatFragment.glsl，仅增加高光软膝压缩（highlightSoftKnee）：
 * - 对 RGB <= 0.84 的殿内暗部、木雕、佛像金彩保持 100% 原始亮度，绝不压暗全局画面；
 * - 仅对左侧窗户等 > 0.84 及 SH 叠加超过 1.0 的过曝高亮高斯点作平滑 Shoulder 压缩（上限收敛至 ~0.99），
 *   消除预乘 Alpha 叠加溢出导致的白雾泛光。
 */
const TEMPLE_SPLAT_FRAGMENT_SHADER = `precision highp float;
precision highp int;

#include <splatDefines>

uniform float near;
uniform float far;
uniform bool encodeLinear;
uniform float time;
uniform bool debugFlag;
uniform float maxStdDev;
uniform float minAlpha;
uniform bool disableFalloff;
uniform float falloff;
uniform float highlightSoftKnee;

out vec4 fragColor;

in vec4 vRgba;
in vec2 vSplatUv;
in vec3 vNdc;
flat in uint vSplatIndex;
flat in float adjustedStdDev;

#include <logdepthbuf_pars_fragment>

void main() {
    vec4 rgba = vRgba;

    float z2 = dot(vSplatUv, vSplatUv);
    if (z2 > (adjustedStdDev * adjustedStdDev)) {
        discard;
    }

    if (rgba.a <= 1.0) {
        rgba.a = mix(rgba.a, rgba.a * exp(-0.5 * z2), falloff);
    } else {
        float a = exp((rgba.a * rgba.a - 1.0) / 2.718281828459045);
        float alpha = 1.0 - pow(1.0 - exp(-0.5 * z2), a);
        rgba.a = mix(1.0, alpha, falloff);
    }

    if (rgba.a < minAlpha) {
        discard;
    }

    if (highlightSoftKnee > 0.0) {
        float peak = max(rgba.r, max(rgba.g, rgba.b));
        if (peak > highlightSoftKnee) {
            float headroom = max(0.02, 0.99 - highlightSoftKnee);
            float over = peak - highlightSoftKnee;
            float compressedPeak = highlightSoftKnee + headroom * (over / (over + 0.22));
            rgba.rgb *= compressedPeak / peak;
        }
    }

    if (encodeLinear) {
        rgba.rgb = srgbToLinear(rgba.rgb);
    }

    #ifdef PREMULTIPLIED_ALPHA
        fragColor = vec4(rgba.rgb * rgba.a, rgba.a);
    #else
        fragColor = rgba;
    #endif

    #include <logdepthbuf_fragment>
}`;

export const SpatialSceneRenderer = forwardRef<SpatialSceneRendererHandle, Props>(
  function SpatialSceneRenderer(
    {
      sceneSpec,
      customFileBytes,
      customFileName,
      reloadToken,
      paused,
      speedMetersPerSec,
      showInteractionAnchors,
      debugCollision,
      invertHorizontalDrag = false,
      naturalWalkMode = false,
      adaptivePerformance = false,
      qualityPreference = "auto",
      dynamicOptimizationEnabled = true,
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onSelectAnchor,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const controllerRef = useRef<SpatialCameraController | null>(null);
    const interactionRef = useRef<SpatialInteractionLayerHandle | null>(null);
    const collisionSystemRef = useRef<SpatialCollisionSystem>(
      new SpatialCollisionSystem(sceneSpec.navigation.collisionConfig),
    );
    const collisionDebugRef = useRef<SpatialCollisionDebugHandle | null>(null);
    const collisionReportRef = useRef<CollisionStepReport>(
      collisionSystemRef.current.createInitialStateReport(
        sceneSpec.navigation.initialPose.position[0],
        sceneSpec.navigation.initialPose.position[1],
        sceneSpec.navigation.initialPose.position[2],
      ),
    );
    const verticalTrimOffsetRef = useRef<number>(0);

    const sceneThreeRef = useRef<THREE.Scene | null>(null);
    const activeSplatRef = useRef<SplatMesh | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const poseRef = useRef<SpatialCameraPose>(
      createPoseFromSpec(sceneSpec.navigation.initialPose),
    );
    const travelRef = useRef<{
      from: SpatialCameraPose;
      to: SpatialPathNode;
      elapsed: number;
      duration: number;
    } | null>(null);

    const specRef = useRef(sceneSpec);
    const customBytesRef = useRef(customFileBytes);
    const pausedRef = useRef(paused);
    const speedRef = useRef(speedMetersPerSec);
    const showAnchorsRef = useRef(showInteractionAnchors);
    const debugCollisionRef = useRef(debugCollision);
    const invertHorizontalDragRef = useRef(invertHorizontalDrag);
    const naturalWalkModeRef = useRef(naturalWalkMode);
    const adaptivePerformanceRef = useRef(adaptivePerformance);
    const qualityPreferenceRef =
      useRef<SpatialQualityPreference>(qualityPreference);
    const dynamicOptEnabledRef = useRef<boolean>(dynamicOptimizationEnabled);

    const rendererInstanceRef = useRef<THREE.WebGLRenderer | null>(null);
    const sparkInstanceRef = useRef<SparkRenderer | null>(null);
    const viewportCssWidthRef = useRef<number>(960);

    const activeTierRef = useRef<SpatialQualityTier>("balanced");
    const loadedAssetTierRef = useRef<SpatialQualityTier>("balanced");
    const loadedAssetMetaRef = useRef<{
      sizeLabel: string;
      format: SpatialAssetFormat;
      lodNote: string;
    }>({
      sizeLabel: sceneSpec.asset.approxSizeLabel,
      format: sceneSpec.asset.format,
      lodNote: "正在准备空间资产…",
    });

    const currentTuningRef = useRef<SpatialRenderTuning>(
      getSpatialRenderTuning("balanced", false),
    );
    const motionPhaseRef = useRef<SpatialMotionPhase>("settled");
    const lastMotionMsRef = useRef<number>(0);
    const lastPixelRatioSwitchMsRef = useRef<number>(0);
    const emergencyScaleBiasRef = useRef<number>(0);
    const effectiveUpdateIntervalRef = useRef<number>(75);
    const effectivePosThresholdRef = useRef<number>(0.02);
    const effectiveDirDotThresholdRef = useRef<number>(0.9994);
    const lastAssetSwapMsRef = useRef<number>(0);
    const autoTierCandidateRef = useRef<{
      tier: SpatialQualityTier | null;
      streak: number;
    }>({ tier: null, streak: 0 });
    const switchingAssetLabelRef = useRef<string | null>(null);
    const swapAbortRef = useRef<AbortController | null>(null);

    const applyTuningFnRef = useRef<
      ((tier: SpatialQualityTier, forcePixelRatioNow?: boolean) => void) | null
    >(null);
    const requestAssetTierFnRef = useRef<
      ((nextTier: SpatialQualityTier) => void) | null
    >(null);

    const sparkForceSyncRef = useRef(0);
    const sparkUpdateInFlightRef = useRef(false);
    const lastSparkUpdateMsRef = useRef(0);
    const pendingRestSortRef = useRef(false);
    const lastSparkPosRef = useRef(new THREE.Vector3(NaN, NaN, NaN));
    const lastSparkDirRef = useRef(new THREE.Vector3(0, 0, -1));

    const smoothedInputRef = useRef<SpatialMovementInput>({
      forward: 0,
      right: 0,
      up: 0,
      sprint: false,
    });
    const targetLookRef = useRef<{ yawDeg: number; pitchDeg: number }>({
      yawDeg: sceneSpec.navigation.initialPose.yawDeg,
      pitchDeg: sceneSpec.navigation.initialPose.pitchDeg,
    });
    const splatCountRef = useRef(0);
    const loadTimeRef = useRef(0);
    const boundaryNoticeRef = useRef<string | null>(null);
    const contextLostRef = useRef(false);
    const capabilitiesRef = useRef<WebGLCapabilityReport>(
      probeSpatialWebCapabilities(),
    );
    const deviceSnapshotRef = useRef<SpatialDeviceSnapshot>(
      collectSpatialDeviceSnapshot(),
    );

    const callbacksRef = useRef({
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onSelectAnchor,
    });
    callbacksRef.current = {
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onSelectAnchor,
    };

    specRef.current = sceneSpec;
    customBytesRef.current = customFileBytes;
    pausedRef.current = paused;
    speedRef.current = speedMetersPerSec;
    showAnchorsRef.current = showInteractionAnchors;
    debugCollisionRef.current = debugCollision;
    invertHorizontalDragRef.current = invertHorizontalDrag;
    naturalWalkModeRef.current = naturalWalkMode;
    adaptivePerformanceRef.current = adaptivePerformance;
    qualityPreferenceRef.current = qualityPreference;
    dynamicOptEnabledRef.current = dynamicOptimizationEnabled;

    const performResetPoseRef = useRef<() => void>(() => {});
    performResetPoseRef.current = () => {
      verticalTrimOffsetRef.current = 0;
      smoothedInputRef.current.forward = 0;
      smoothedInputRef.current.right = 0;
      smoothedInputRef.current.up = 0;
      smoothedInputRef.current.sprint = false;
      boundaryNoticeRef.current = null;

      const init = specRef.current.navigation.initialPose;
      const report = collisionSystemRef.current.createInitialStateReport(
        init.position[0],
        init.position[1],
        init.position[2],
      );

      if (naturalWalkModeRef.current && !pausedRef.current) {
        const from = { ...poseRef.current };
        const dist = Math.hypot(
          report.eyePosition[0] - from.x,
          report.eyePosition[1] - from.y,
          report.eyePosition[2] - from.z,
        );
        const yawDiff = Math.abs(normalizeYawDeg(init.yawDeg - from.yawDeg));
        const pitchDiff = Math.abs(init.pitchDeg - from.pitchDeg);
        const angleDiff = Math.max(yawDiff, pitchDiff);

        if (dist > 0.02 || angleDiff > 0.5) {
          travelRef.current = {
            from,
            to: {
              id: "reset-initial-pose",
              label: "初始视角",
              role: "entrance",
              position: [
                report.eyePosition[0],
                report.eyePosition[1],
                report.eyePosition[2],
              ],
              yawDeg: init.yawDeg,
              pitchDeg: init.pitchDeg,
              connectedIds: [],
            },
            elapsed: 0,
            duration: Math.max(
              0.55,
              Math.min(1.35, dist * 0.22 + (angleDiff / 180) * 0.45 + 0.35),
            ),
          };
          return;
        }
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
      targetLookRef.current = {
        yawDeg: init.yawDeg,
        pitchDeg: init.pitchDeg,
      };
      if (debugCollisionRef.current) {
        collisionDebugRef.current?.updateFromReport(report);
      }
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
          smoothedInputRef.current.forward = 0;
          smoothedInputRef.current.right = 0;
          smoothedInputRef.current.up = 0;
          smoothedInputRef.current.sprint = false;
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
            duration: Math.max(0.65, Math.min(2.8, dist * 0.75 + 0.45)),
          };
          boundaryNoticeRef.current = null;
        },
        requestPointerLock: () => {
          controllerRef.current?.requestPointerLock();
        },
        exitPointerLock: () => {
          controllerRef.current?.exitPointerLock();
        },
      }),
      [],
    );

    // Initialize isolated WebGL2 + SparkRenderer once per mount
    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      const caps = probeSpatialWebCapabilities();
      capabilitiesRef.current = caps;
      const deviceSnap = collectSpatialDeviceSnapshot();
      deviceSnapshotRef.current = deviceSnap;

      if (!caps.webgl2Supported) {
        callbacksRef.current.onStatusChange({
          state: "error",
          message:
            "当前浏览器或设备不支持 WebGL2，无法运行 3D Gaussian Splatting 真实空间渲染。",
        });
        callbacksRef.current.onMetricsUpdate({
          fps: 0,
          avgFrameMs: 0,
          cpuRenderMs: 0,
          splatCount: 0,
          activeSplats: 0,
          loadTimeMs: 0,
          renderPixelRatio: 1,
          renderWidth: 0,
          renderHeight: 0,
          activeQualityTier: "lite",
          loadedAssetTier: "lite",
          effectiveSortIntervalMs: 0,
          pose: poseRef.current,
          boundaryNotice: null,
          collision: collisionReportRef.current,
          contextLost: false,
          capabilities: caps,
          device: deviceSnap,
        });
        return;
      }

      const rect = mount.getBoundingClientRect();
      const initW = Math.max(320, Math.round(rect.width || 960));
      const initH = Math.max(240, Math.round(rect.height || 540));
      viewportCssWidthRef.current = initW;

      // Per SparkRenderer best practice: antialias: false improves splat performance
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          powerPreference: "high-performance",
          alpha: false,
        });
      } catch {
        callbacksRef.current.onStatusChange({
          state: "error",
          message: "WebGL2 渲染上下文创建失败，请检查硬件加速设置或刷新重试。",
        });
        return;
      }

      const initialTier: SpatialQualityTier = adaptivePerformanceRef.current
        ? qualityPreferenceRef.current === "auto"
          ? chooseInitialQualityTier(caps, deviceSnap)
          : qualityPreferenceRef.current
        : caps.isSoftwareGl
          ? "lite"
          : "high";
      activeTierRef.current = initialTier;
      loadedAssetTierRef.current = initialTier;

      const initialTuning = getSpatialRenderTuning(initialTier, caps.isSoftwareGl);
      currentTuningRef.current = initialTuning;
      effectiveUpdateIntervalRef.current = initialTuning.updateIntervalMs;

      const initialPixelRatio = adaptivePerformanceRef.current
        ? Math.min(window.devicePixelRatio || 1, initialTuning.maxPixelRatio)
        : caps.isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, 2);

      renderer.setPixelRatio(initialPixelRatio);
      renderer.setSize(initW, initH);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0x14110f, 1);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      mount.appendChild(renderer.domElement);
      rendererInstanceRef.current = renderer;

      const threeScene = new THREE.Scene();
      threeScene.background = new THREE.Color(0x14110f);
      sceneThreeRef.current = threeScene;

      const camera = new THREE.PerspectiveCamera(65, initW / initH, 0.05, 400);
      cameraRef.current = camera;

      const spark = new SparkRenderer({
        renderer,
        autoUpdate: !adaptivePerformanceRef.current,
        sortRadial: true,
        minSortIntervalMs: adaptivePerformanceRef.current
          ? initialTuning.minSortIntervalMs
          : caps.isSoftwareGl
            ? 40
            : 0,
        fragmentShader: TEMPLE_SPLAT_FRAGMENT_SHADER,
        extraUniforms: {
          highlightSoftKnee: {
            value: specRef.current.asset.isTempleScan
              ? TEMPLE_HIGHLIGHT_SOFT_KNEE
              : 0.0,
          },
        },
        ...(adaptivePerformanceRef.current
          ? {
              maxStdDev: initialTuning.maxStdDev,
              blurAmount: initialTuning.blurAmount,
              minPixelRadius: initialTuning.minPixelRadius,
              maxPixelRadius: initialTuning.maxPixelRadius,
              minAlpha: initialTuning.minAlpha,
              clipXY: initialTuning.clipXY,
            }
          : {}),
      });
      sparkInstanceRef.current = spark;
      threeScene.add(spark);

      let measuredAvgFrameMs = 0;
      let measuredP95FrameMs = 0;

      const applyDynamicTargets = (
        tuning: SpatialRenderTuning,
        forcePixelRatioNow = false,
      ) => {
        if (!adaptivePerformanceRef.current) return;
        const nowMs = performance.now();
        const dynamicAllowed =
          qualityPreferenceRef.current === "auto" ||
          dynamicOptEnabledRef.current;

        const targets = computeDynamicRenderTargets({
          tuning,
          devicePixelRatio: window.devicePixelRatio || 1,
          viewportWidthPx: viewportCssWidthRef.current,
          motionPhase: motionPhaseRef.current,
          dynamicEnabled: dynamicAllowed,
          avgFrameMs: measuredAvgFrameMs,
          p95FrameMs: measuredP95FrameMs,
          prevEmergencyScaleBias: emergencyScaleBiasRef.current,
        });

        emergencyScaleBiasRef.current = targets.emergencyScaleBias;
        effectiveUpdateIntervalRef.current = targets.effectiveUpdateIntervalMs;
        effectivePosThresholdRef.current = targets.effectivePosThresholdM;
        effectiveDirDotThresholdRef.current = targets.effectiveDirDotThreshold;
        spark.maxStdDev = targets.effectiveMaxStdDev;
        spark.blurAmount = targets.effectiveBlurAmount;

        const curPr = renderer.getPixelRatio();
        const prDiff = Math.abs(curPr - targets.effectivePixelRatio);
        if (
          prDiff >= 0.04 &&
          (forcePixelRatioNow ||
            nowMs - lastPixelRatioSwitchMsRef.current >=
              MIN_PIXEL_RATIO_SWITCH_MS)
        ) {
          renderer.setPixelRatio(targets.effectivePixelRatio);
          lastPixelRatioSwitchMsRef.current = nowMs;
        }
      };

      const applyTuningToEngine = (
        tier: SpatialQualityTier,
        forcePixelRatioNow = false,
      ) => {
        if (!adaptivePerformanceRef.current) return;
        const tuning = getSpatialRenderTuning(tier, caps.isSoftwareGl);
        activeTierRef.current = tuning.tier;
        currentTuningRef.current = tuning;
        emergencyScaleBiasRef.current = 0;
        spark.minPixelRadius = tuning.minPixelRadius;
        spark.maxPixelRadius = tuning.maxPixelRadius;
        spark.minAlpha = tuning.minAlpha;
        spark.clipXY = tuning.clipXY;
        spark.minSortIntervalMs = tuning.minSortIntervalMs;

        applyDynamicTargets(tuning, forcePixelRatioNow);

        const mesh = activeSplatRef.current;
        if (mesh && mesh.maxSh !== tuning.maxSh) {
          mesh.maxSh = tuning.maxSh;
          mesh.packedSplats?.setMaxSh(tuning.maxSh);
          sparkForceSyncRef.current = Math.max(sparkForceSyncRef.current, 1);
        }
      };
      applyTuningFnRef.current = applyTuningToEngine;

      const requestAssetTierSwap = (nextTier: SpatialQualityTier) => {
        if (!adaptivePerformanceRef.current) return;
        const spec = specRef.current;
        if (customBytesRef.current || !spec.asset.lodTiers?.[nextTier]) {
          return;
        }
        if (nextTier === loadedAssetTierRef.current) {
          if (swapAbortRef.current) {
            swapAbortRef.current.abort();
            swapAbortRef.current = null;
            switchingAssetLabelRef.current = null;
          }
          return;
        }

        // Cancel any previous in-flight background swap and keep current mesh visible
        swapAbortRef.current?.abort();
        const swapController = new AbortController();
        swapAbortRef.current = swapController;

        const tierInfo = spec.asset.lodTiers[nextTier];
        switchingAssetLabelRef.current = tierInfo
          ? `${SPATIAL_TIER_SHORT_LABELS[nextTier]}（${tierInfo.approxSizeLabel}）`
          : SPATIAL_TIER_SHORT_LABELS[nextTier];

        void loadSpatialSplatAsset({
          sceneSpec: spec,
          assetTier: nextTier,
          signal: swapController.signal,
          onProgress: (pct) => {
            if (swapController.signal.aborted) return;
            if (pct !== null) {
              switchingAssetLabelRef.current = tierInfo
                ? `${SPATIAL_TIER_SHORT_LABELS[nextTier]} ${pct}%`
                : `${SPATIAL_TIER_SHORT_LABELS[nextTier]} ${pct}%`;
            }
          },
        })
          .then((result) => {
            if (swapController.signal.aborted || disposed) {
              result.mesh.dispose();
              return;
            }
            const tuning = getSpatialRenderTuning(
              result.resolvedTier,
              caps.isSoftwareGl,
            );
            result.mesh.maxSh = tuning.maxSh;
            result.mesh.packedSplats?.setMaxSh(tuning.maxSh);

            const previousMesh = activeSplatRef.current;
            threeScene.add(result.mesh);
            activeSplatRef.current = result.mesh;
            loadedAssetTierRef.current = result.resolvedTier;
            loadedAssetMetaRef.current = {
              sizeLabel: result.assetSizeLabel,
              format: result.assetFormat,
              lodNote: result.lodNote,
            };
            splatCountRef.current = result.splatCount;
            loadTimeRef.current = result.loadTimeMs;
            lastAssetSwapMsRef.current = performance.now();
            switchingAssetLabelRef.current = null;

            sparkForceSyncRef.current = 2;
            lastSparkUpdateMsRef.current = 0;
            pendingRestSortRef.current = false;
            lastSparkPosRef.current.set(NaN, NaN, NaN);
            applyTuningToEngine(result.resolvedTier, true);

            if (previousMesh && previousMesh !== result.mesh) {
              threeScene.remove(previousMesh);
              previousMesh.dispose();
            }
          })
          .catch(() => {
            if (!swapController.signal.aborted) {
              switchingAssetLabelRef.current = null;
            }
          });
      };
      requestAssetTierFnRef.current = requestAssetTierSwap;

      const controller = new SpatialCameraController({
        canvas: renderer.domElement,
        getPose: () =>
          naturalWalkModeRef.current
            ? {
                ...poseRef.current,
                yawDeg: targetLookRef.current.yawDeg,
                pitchDeg: targetLookRef.current.pitchDeg,
              }
            : poseRef.current,
        isPaused: () => pausedRef.current,
        invertHorizontalDrag: invertHorizontalDragRef.current,
        pitchBounds: naturalWalkModeRef.current ? [-58, 68] : [-72, 72],
        dragSensitivity: naturalWalkModeRef.current ? 0.16 : 0.18,
        touchSensitivity: naturalWalkModeRef.current ? 0.21 : 0.24,
        pointerLockSensitivity: naturalWalkModeRef.current ? 0.12 : 0.14,
        callbacks: {
          onPoseLookChange: (yawDeg, pitchDeg) => {
            travelRef.current = null;
            targetLookRef.current = { yawDeg, pitchDeg };
            lastMotionMsRef.current = performance.now();
            if (!naturalWalkModeRef.current) {
              poseRef.current = { ...poseRef.current, yawDeg, pitchDeg };
            }
          },
          onPointerLockChange: (locked) => {
            callbacksRef.current.onPointerLockChange(locked);
          },
          onTogglePause: () => {
            callbacksRef.current.onTogglePause();
          },
          onResetPose: () => {
            performResetPoseRef.current();
          },
          onInspectAnchorAtNdc: (ndcX, ndcY) => {
            if (!showAnchorsRef.current) return;
            const hit =
              interactionRef.current?.raycastAnchorAtNdc(ndcX, ndcY, camera) ??
              null;
            interactionRef.current?.highlightAnchor(hit?.id ?? null);
            callbacksRef.current.onSelectAnchor(hit);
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
      renderer.domElement.addEventListener(
        "webglcontextrestored",
        onContextRestored,
      );

      const resizeObs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(240, Math.round(entry.contentRect.width));
          const h = Math.max(180, Math.round(entry.contentRect.height));
          viewportCssWidthRef.current = w;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObs.observe(mount);

      let disposed = false;
      let frameId = 0;
      let lastTimeMs = performance.now();
      let fpsAccumMs = 0;
      let frameDeltasWindow: number[] = [];
      let measuredFps = 0;
      let measuredFpsMin = 0;
      let measuredFpsMax = 0;
      let measuredJitterMs = 0;
      let cpuRenderAccumMs = 0;
      let measuredCpuRenderMs = 0;
      let lastAdaptiveEvalMs = performance.now();
      let lastDynamicTuningEvalMs = 0;
      let lastMetricsEmitMs = 0;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 75);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 70);
          }
        };
        frameId = window.setTimeout(poll, 6);
      };

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const rawDeltaMs = Math.max(1, now - lastTimeMs);
        const dtSec = Math.min(rawDeltaMs / 1000, 0.125);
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
            (cpuRenderAccumMs / Math.max(1, frameDeltasWindow.length)).toFixed(
              1,
            ),
          );
          fpsAccumMs = 0;
          frameDeltasWindow = [];
          cpuRenderAccumMs = 0;
        }

        const prevPose = poseRef.current;

        if (pausedRef.current) {
          smoothedInputRef.current.forward = 0;
          smoothedInputRef.current.right = 0;
          smoothedInputRef.current.up = 0;
          smoothedInputRef.current.sprint = false;
        }

        // Smooth guided path-node travel OR direct free movement via SpatialNavigation
        if (!pausedRef.current && travelRef.current) {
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
            if (alpha >= 1) {
              travelRef.current = null;
            }
          }
        }

        if (!pausedRef.current && !travelRef.current) {
          const rawInput = controller.getMovementInput();
          const moveInput = naturalWalkModeRef.current
            ? smoothMovementInput(
                smoothedInputRef.current,
                rawInput,
                dtSec,
                smoothedInputRef.current,
              )
            : rawInput;

          const hasMove =
            Math.abs(moveInput.forward) > 0 ||
            Math.abs(moveInput.right) > 0 ||
            Math.abs(moveInput.up) > 0;

          if (hasMove) {
            const stepResult = stepSpatialNavigation({
              current: poseRef.current,
              input: moveInput,
              dtSec,
              speedMetersPerSec: speedRef.current,
              collisionSystem: collisionSystemRef.current,
              verticalTrimOffset: verticalTrimOffsetRef.current,
            });
            if (naturalWalkModeRef.current) {
              const look = smoothLookAngles(
                stepResult.pose.yawDeg,
                stepResult.pose.pitchDeg,
                targetLookRef.current.yawDeg,
                targetLookRef.current.pitchDeg,
                dtSec,
              );
              poseRef.current = {
                ...stepResult.pose,
                yawDeg: look.yawDeg,
                pitchDeg: look.pitchDeg,
              };
            } else {
              poseRef.current = stepResult.pose;
            }
            verticalTrimOffsetRef.current = stepResult.nextVerticalTrimOffset;
            collisionReportRef.current = stepResult.collisionReport;
            boundaryNoticeRef.current =
              stepResult.collisionReport.boundaryNotice;
          } else if (naturalWalkModeRef.current) {
            const cur = poseRef.current;
            const tgt = targetLookRef.current;
            if (
              cur.yawDeg !== tgt.yawDeg ||
              cur.pitchDeg !== tgt.pitchDeg
            ) {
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
        const posDelta = Math.hypot(
          p.x - prevPose.x,
          p.y - prevPose.y,
          p.z - prevPose.z,
        );
        const angleDelta =
          Math.abs(normalizeYawDeg(p.yawDeg - prevPose.yawDeg)) +
          Math.abs(p.pitchDeg - prevPose.pitchDeg);
        if (posDelta > 0.0018 || angleDelta > 0.08 || travelRef.current) {
          lastMotionMsRef.current = now;
        }

        const nextMotionPhase: SpatialMotionPhase =
          now - lastMotionMsRef.current < MOTION_SETTLE_COOLDOWN_MS
            ? "moving"
            : "settled";
        const phaseChanged = nextMotionPhase !== motionPhaseRef.current;
        if (phaseChanged) {
          motionPhaseRef.current = nextMotionPhase;
          if (nextMotionPhase === "settled") {
            pendingRestSortRef.current = true;
          }
        }

        // 动态分辨率、过绘半径与移动/驻停平滑恢复控制（驻停即时恢复满档清晰度，移动降载受滞回节流避免画布频闪）
        if (
          adaptivePerformanceRef.current &&
          splatCountRef.current > 0 &&
          (phaseChanged || now - lastDynamicTuningEvalMs >= 240)
        ) {
          lastDynamicTuningEvalMs = now;
          const forceRestoreOnSettle =
            phaseChanged && nextMotionPhase === "settled";
          applyDynamicTargets(currentTuningRef.current, forceRestoreOnSettle);
        }

        // 仅在 preference === "auto" 且满足连续 3 个采样窗口（约 6 秒）滞回条件与冷却时间时，才跨 LoD 资产切换
        if (
          adaptivePerformanceRef.current &&
          qualityPreferenceRef.current === "auto" &&
          !pausedRef.current &&
          !switchingAssetLabelRef.current &&
          splatCountRef.current > 0 &&
          now - lastAdaptiveEvalMs >= 2000 &&
          measuredAvgFrameMs > 0
        ) {
          lastAdaptiveEvalMs = now;
          const nextTier = stepAdaptiveQualityTier({
            currentTier: activeTierRef.current,
            avgFrameMs: measuredAvgFrameMs,
            p95FrameMs: measuredP95FrameMs,
            preference: qualityPreferenceRef.current,
            isSoftwareGl: caps.isSoftwareGl,
            isLikelyMobile: deviceSnapshotRef.current.isLikelyMobile,
          });
          if (nextTier !== activeTierRef.current) {
            if (autoTierCandidateRef.current.tier === nextTier) {
              autoTierCandidateRef.current.streak += 1;
            } else {
              autoTierCandidateRef.current = { tier: nextTier, streak: 1 };
            }

            if (
              autoTierCandidateRef.current.streak >=
                AUTO_TIER_HYSTERESIS_WINDOWS &&
              now - lastAssetSwapMsRef.current >= AUTO_TIER_SWAP_COOLDOWN_MS
            ) {
              autoTierCandidateRef.current = { tier: null, streak: 0 };
              applyTuningToEngine(nextTier, false);
              if (specRef.current.asset.lodTiers?.[nextTier]) {
                requestAssetTierSwap(nextTier);
              }
            }
          } else {
            autoTierCandidateRef.current = { tier: null, streak: 0 };
          }
        }

        if (debugCollisionRef.current && collisionDebugRef.current) {
          collisionDebugRef.current.updateFromReport(
            collisionReportRef.current,
          );
        }

        camera.position.set(p.x, p.y, p.z);
        _euler.set(
          THREE.MathUtils.degToRad(p.pitchDeg),
          THREE.MathUtils.degToRad(p.yawDeg),
          0,
          "YXZ",
        );
        camera.quaternion.setFromEuler(_euler);

        if (!contextLostRef.current) {
          // 解耦 Spark 点云生成与深度排序调度（置于渲染前发起，消除 1 帧视角/SH 滞后；停步瞬时补齐高精度排序）
          if (adaptivePerformanceRef.current && splatCountRef.current > 0) {
            camera.updateMatrixWorld();
            camera.getWorldPosition(_sparkCamPos);
            camera.getWorldDirection(_sparkCamDir);
            const lastPos = lastSparkPosRef.current;
            const lastDir = lastSparkDirRef.current;
            const hasPrev = Number.isFinite(lastPos.x);
            const posDist = hasPrev ? _sparkCamPos.distanceTo(lastPos) : 999;
            const dirDot = hasPrev ? _sparkCamDir.dot(lastDir) : -1;

            if (posDist > 0.002 || dirDot < 0.9999) {
              pendingRestSortRef.current = true;
            }

            const elapsedSinceSpark = now - lastSparkUpdateMsRef.current;
            const forceInitialSync =
              sparkForceSyncRef.current > 0 || spark.activeSplats === 0;
            const movedEnough =
              posDist > effectivePosThresholdRef.current ||
              dirDot < effectiveDirDotThresholdRef.current;
            const stationaryCatchup =
              pendingRestSortRef.current &&
              motionPhaseRef.current === "settled" &&
              !movedEnough;
            const intervalElapsed =
              elapsedSinceSpark >= effectiveUpdateIntervalRef.current;

            if (
              !sparkUpdateInFlightRef.current &&
              !spark.sorting &&
              (forceInitialSync ||
                stationaryCatchup ||
                (intervalElapsed && movedEnough))
            ) {
              if (sparkForceSyncRef.current > 0) {
                sparkForceSyncRef.current -= 1;
              }
              if (stationaryCatchup || motionPhaseRef.current === "settled") {
                pendingRestSortRef.current = false;
              }
              lastPos.copy(_sparkCamPos);
              lastDir.copy(_sparkCamDir);
              lastSparkUpdateMsRef.current = now;
              sparkUpdateInFlightRef.current = true;
              spark
                .update({ scene: threeScene, camera })
                .catch(() => {})
                .finally(() => {
                  sparkUpdateInFlightRef.current = false;
                });
            }
          }

          const renderStart = performance.now();
          renderer.render(threeScene, camera);
          cpuRenderAccumMs += performance.now() - renderStart;
        }

        if (now - lastMetricsEmitMs > 180) {
          lastMetricsEmitMs = now;
          renderer.getDrawingBufferSize(_drawBufSize);
          callbacksRef.current.onMetricsUpdate({
            fps: measuredFps,
            fpsMin: measuredFpsMin,
            fpsMax: measuredFpsMax,
            avgFrameMs: measuredAvgFrameMs,
            p95FrameMs: measuredP95FrameMs,
            frameJitterMs: measuredJitterMs,
            cpuRenderMs: measuredCpuRenderMs,
            splatCount: splatCountRef.current,
            activeSplats: spark.activeSplats || splatCountRef.current,
            loadTimeMs: loadTimeRef.current,
            renderPixelRatio: renderer.getPixelRatio(),
            renderWidth: _drawBufSize.x,
            renderHeight: _drawBufSize.y,
            activeQualityTier: activeTierRef.current,
            loadedAssetTier: loadedAssetTierRef.current,
            loadedAssetSizeLabel: loadedAssetMetaRef.current.sizeLabel,
            loadedAssetFormat: loadedAssetMetaRef.current.format,
            motionPhase: motionPhaseRef.current,
            dynamicOptimizationActive:
              qualityPreferenceRef.current === "auto" ||
              dynamicOptEnabledRef.current,
            qualityPriorityMode: resolveQualityPriorityMode(
              qualityPreferenceRef.current,
              dynamicOptEnabledRef.current,
            ),
            switchingAssetLabel: switchingAssetLabelRef.current,
            effectiveSortIntervalMs: adaptivePerformanceRef.current
              ? effectiveUpdateIntervalRef.current
              : spark.minSortIntervalMs,
            sparkUpdateIntervalMs: adaptivePerformanceRef.current
              ? effectiveUpdateIntervalRef.current
              : spark.minSortIntervalMs,
            sparkUpdateMode: adaptivePerformanceRef.current
              ? "decoupled-throttled"
              : "auto",
            activeShDegree:
              activeSplatRef.current?.maxSh ??
              specRef.current.asset.maxSh ??
              3,
            activeBlurAmount: Number(spark.blurAmount.toFixed(2)),
            highlightSoftKneeActive:
              Number(
                (
                  spark.material.uniforms.highlightSoftKnee as
                    | { value?: number }
                    | undefined
                )?.value ?? 0,
              ) > 0,
            lodStatusNote: loadedAssetMetaRef.current.lodNote,
            pose: { ...p },
            boundaryNotice: boundaryNoticeRef.current,
            collision: collisionReportRef.current,
            contextLost: contextLostRef.current,
            capabilities: caps,
            device: collectSpatialDeviceSnapshot(),
          });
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
        swapAbortRef.current?.abort();
        swapAbortRef.current = null;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObs.disconnect();

        renderer.domElement.removeEventListener(
          "webglcontextlost",
          onContextLost,
        );
        renderer.domElement.removeEventListener(
          "webglcontextrestored",
          onContextRestored,
        );

        controller.dispose();
        controllerRef.current = null;

        if (activeSplatRef.current) {
          threeScene.remove(activeSplatRef.current);
          activeSplatRef.current.dispose();
          activeSplatRef.current = null;
        }
        if (interactionRef.current) {
          threeScene.remove(interactionRef.current.group);
          interactionRef.current.dispose();
          interactionRef.current = null;
        }
        if (collisionDebugRef.current) {
          threeScene.remove(collisionDebugRef.current.group);
          collisionDebugRef.current.dispose();
          collisionDebugRef.current = null;
        }

        threeScene.remove(spark);
        spark.dispose();
        renderer.dispose();
        applyTuningFnRef.current = null;
        requestAssetTierFnRef.current = null;

        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }
        sceneThreeRef.current = null;
        cameraRef.current = null;
        rendererInstanceRef.current = null;
        sparkInstanceRef.current = null;
      };
    }, []);

    // Load initial 3DGS SplatMesh + rebuild decoupled interaction & collision layers whenever sceneSpec or reloadToken changes
    useEffect(() => {
      const threeScene = sceneThreeRef.current;
      if (!threeScene || !capabilitiesRef.current.webgl2Supported) return;

      swapAbortRef.current?.abort();
      swapAbortRef.current = null;
      switchingAssetLabelRef.current = null;
      autoTierCandidateRef.current = { tier: null, streak: 0 };
      const abortController = new AbortController();

      if (activeSplatRef.current) {
        threeScene.remove(activeSplatRef.current);
        activeSplatRef.current.dispose();
        activeSplatRef.current = null;
      }
      if (interactionRef.current) {
        threeScene.remove(interactionRef.current.group);
        interactionRef.current.dispose();
        interactionRef.current = null;
      }
      if (collisionDebugRef.current) {
        threeScene.remove(collisionDebugRef.current.group);
        collisionDebugRef.current.dispose();
        collisionDebugRef.current = null;
      }

      splatCountRef.current = 0;
      loadTimeRef.current = 0;
      travelRef.current = null;
      verticalTrimOffsetRef.current = 0;
      smoothedInputRef.current.forward = 0;
      smoothedInputRef.current.right = 0;
      smoothedInputRef.current.up = 0;
      smoothedInputRef.current.sprint = false;
      boundaryNoticeRef.current = null;

      if (sparkInstanceRef.current) {
        const kneeUniform = sparkInstanceRef.current.material.uniforms
          .highlightSoftKnee as { value: number } | undefined;
        if (kneeUniform) {
          kneeUniform.value = sceneSpec.asset.isTempleScan
            ? TEMPLE_HIGHLIGHT_SOFT_KNEE
            : 0.0;
        }
      }

      if (cameraRef.current) {
        const nextFov = sceneSpec.navigation.cameraFov ?? 65;
        if (cameraRef.current.fov !== nextFov) {
          cameraRef.current.fov = nextFov;
          cameraRef.current.updateProjectionMatrix();
        }
      }

      const collisionSystem = new SpatialCollisionSystem(
        sceneSpec.navigation.collisionConfig,
      );
      collisionSystemRef.current = collisionSystem;

      const init = sceneSpec.navigation.initialPose;
      const initReport = collisionSystem.createInitialStateReport(
        init.position[0],
        init.position[1],
        init.position[2],
      );
      collisionReportRef.current = initReport;
      poseRef.current = {
        x: initReport.eyePosition[0],
        y: initReport.eyePosition[1],
        z: initReport.eyePosition[2],
        yawDeg: init.yawDeg,
        pitchDeg: init.pitchDeg,
      };
      targetLookRef.current = {
        yawDeg: init.yawDeg,
        pitchDeg: init.pitchDeg,
      };

      const interactionLayer = createSpatialInteractionLayer(
        sceneSpec.interactiveAnchors,
      );
      interactionLayer.setVisible(showAnchorsRef.current);
      threeScene.add(interactionLayer.group);
      interactionRef.current = interactionLayer;

      const debugLayer = createSpatialCollisionDebugLayer(
        sceneSpec.navigation.collisionConfig,
      );
      debugLayer.setEnabled(debugCollisionRef.current);
      if (debugCollisionRef.current) {
        debugLayer.updateFromReport(initReport);
      }
      threeScene.add(debugLayer.group);
      collisionDebugRef.current = debugLayer;

      const caps = capabilitiesRef.current;
      const initialLoadTier: SpatialQualityTier = adaptivePerformanceRef.current
        ? qualityPreferenceRef.current === "auto"
          ? chooseInitialQualityTier(caps, deviceSnapshotRef.current)
          : qualityPreferenceRef.current
        : caps.isSoftwareGl
          ? "lite"
          : "high";

      applyTuningFnRef.current?.(initialLoadTier, true);

      callbacksRef.current.onSelectAnchor(null);
      callbacksRef.current.onStatusChange({
        state: "loading",
        progressPct: 0,
        message: `正在加载 3DGS 场景「${sceneSpec.title}」…`,
      });

      void loadSpatialSplatAsset({
        sceneSpec,
        assetTier: initialLoadTier,
        customFileBytes,
        customFileName,
        signal: abortController.signal,
        onProgress: (pct, message) => {
          if (abortController.signal.aborted) return;
          callbacksRef.current.onStatusChange({
            state: "loading",
            progressPct: pct,
            message,
          });
        },
      })
        .then((result) => {
          if (abortController.signal.aborted) {
            result.mesh.dispose();
            return;
          }
          if (adaptivePerformanceRef.current) {
            const tuning = getSpatialRenderTuning(
              result.resolvedTier,
              caps.isSoftwareGl,
            );
            activeTierRef.current = tuning.tier;
            currentTuningRef.current = tuning;
            result.mesh.maxSh = tuning.maxSh;
            result.mesh.packedSplats?.setMaxSh(tuning.maxSh);
            sparkForceSyncRef.current = 2;
            lastSparkUpdateMsRef.current = 0;
            pendingRestSortRef.current = false;
            lastSparkPosRef.current.set(NaN, NaN, NaN);
          }
          activeSplatRef.current = result.mesh;
          loadedAssetTierRef.current = result.resolvedTier;
          loadedAssetMetaRef.current = {
            sizeLabel: result.assetSizeLabel,
            format: result.assetFormat,
            lodNote: result.lodNote,
          };
          splatCountRef.current = result.splatCount;
          loadTimeRef.current = result.loadTimeMs;
          threeScene.add(result.mesh);
          applyTuningFnRef.current?.(result.resolvedTier, true);
          callbacksRef.current.onStatusChange({ state: "ready" });
        })
        .catch((err) => {
          if (abortController.signal.aborted) return;
          const msg =
            err instanceof Error
              ? err.message
              : "3DGS 场景加载失败，请检查网络连接或资产格式。";
          callbacksRef.current.onStatusChange({
            state: "error",
            message: msg,
          });
        });

      return () => {
        abortController.abort();
      };
    }, [sceneSpec, customFileBytes, customFileName, reloadToken]);

    // Sync interaction anchors layer visibility independently without reloading splats
    useEffect(() => {
      interactionRef.current?.setVisible(showInteractionAnchors);
    }, [showInteractionAnchors]);

    // Sync collision debug overlay visibility independently without reloading splats
    useEffect(() => {
      collisionDebugRef.current?.setEnabled(debugCollision);
      if (debugCollision && collisionDebugRef.current) {
        collisionDebugRef.current.updateFromReport(collisionReportRef.current);
      }
    }, [debugCollision]);

    // Sync horizontal drag inversion preference without reinitializing WebGL context
    useEffect(() => {
      controllerRef.current?.setInvertHorizontalDrag(invertHorizontalDrag);
    }, [invertHorizontalDrag]);

    // Sync natural walk look options without reinitializing WebGL context
    useEffect(() => {
      controllerRef.current?.setLookOptions(
        naturalWalkMode
          ? {
              pitchBounds: [-58, 68],
              dragSensitivity: 0.16,
              touchSensitivity: 0.21,
              pointerLockSensitivity: 0.12,
            }
          : {
              pitchBounds: [-72, 72],
              dragSensitivity: 0.18,
              touchSensitivity: 0.24,
              pointerLockSensitivity: 0.14,
            },
      );
    }, [naturalWalkMode]);

    // Sync qualityPreference -> apply engine tuning + seamless LoD tier swap
    useEffect(() => {
      if (!adaptivePerformance) return;
      autoTierCandidateRef.current = { tier: null, streak: 0 };
      const caps = capabilitiesRef.current;
      const nextTier: SpatialQualityTier =
        qualityPreference === "auto"
          ? chooseInitialQualityTier(caps, deviceSnapshotRef.current)
          : qualityPreference;
      applyTuningFnRef.current?.(nextTier, true);
      if (splatCountRef.current > 0) {
        requestAssetTierFnRef.current?.(nextTier);
      }
    }, [adaptivePerformance, qualityPreference]);

    // Sync dynamicOptimizationEnabled independently without resetting active tier or swapping asset
    useEffect(() => {
      if (!adaptivePerformance) return;
      applyTuningFnRef.current?.(activeTierRef.current, true);
    }, [adaptivePerformance, dynamicOptimizationEnabled]);

    // Suppress unused helper lint if createPoseFromSpec isn't called directly
    void createPoseFromSpec;

    return (
      <div
        ref={mountRef}
        className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
      />
    );
  },
);
