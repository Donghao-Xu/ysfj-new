import type { WebGLCapabilityReport } from "@/spatial/spatialAssetLoader";

export type SpatialQualityPreference = "auto" | "high" | "balanced" | "lite";
export type SpatialQualityTier = "high" | "balanced" | "lite";
export type SpatialMotionPhase = "moving" | "settled";
export type SpatialQualityPriorityMode =
  | "auto-adaptive"
  | "manual-with-guard"
  | "manual-locked";

export type SpatialRenderTuning = {
  tier: SpatialQualityTier;
  label: string;
  maxPixelRatio: number;
  motionPixelRatio: number;
  emergencyPixelRatioFloor: number;
  maxStdDev: number;
  motionMaxStdDev: number;
  blurAmount: number;
  motionBlurAmount: number;
  minPixelRadius: number;
  maxPixelRadius: number;
  minAlpha: number;
  clipXY: number;
  maxSh: number;
  updateIntervalMs: number;
  motionUpdateIntervalMs: number;
  minSortIntervalMs: number;
  targetSplatBudgetLabel: string;
};

export type SpatialDeviceSnapshot = {
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  devicePixelRatio: number;
  isLikelyMobile: boolean;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
};

export type FrameWindowStats = {
  fps: number;
  fpsMin: number;
  fpsMax: number;
  avgFrameMs: number;
  p95FrameMs: number;
  frameJitterMs: number;
};

export type DynamicRenderTargets = {
  effectivePixelRatio: number;
  effectiveMaxStdDev: number;
  effectiveBlurAmount: number;
  effectiveUpdateIntervalMs: number;
  effectivePosThresholdM: number;
  effectiveDirDotThreshold: number;
  emergencyScaleBias: number;
};

export const SPATIAL_QUALITY_PREFERENCE_LABELS: Record<
  SpatialQualityPreference,
  string
> = {
  auto: "自适应（推荐）",
  high: "高质量模式",
  balanced: "平衡模式",
  lite: "流畅模式",
};

export const SPATIAL_TIER_SHORT_LABELS: Record<SpatialQualityTier, string> = {
  high: "高质量模式",
  balanced: "平衡模式",
  lite: "流畅模式",
};

let cachedStaticDeviceInfo: Omit<
  SpatialDeviceSnapshot,
  "jsHeapUsedMb" | "jsHeapLimitMb"
> | null = null;

export function collectSpatialDeviceSnapshot(): SpatialDeviceSnapshot {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      hardwareConcurrency: null,
      deviceMemoryGb: null,
      devicePixelRatio: 1,
      isLikelyMobile: false,
      jsHeapUsedMb: null,
      jsHeapLimitMb: null,
    };
  }

  if (!cachedStaticDeviceInfo) {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const hardwareConcurrency =
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency > 0
        ? navigator.hardwareConcurrency
        : null;

    const deviceMemoryGb =
      typeof nav.deviceMemory === "number" && nav.deviceMemory > 0
        ? nav.deviceMemory
        : null;

    const devicePixelRatio =
      typeof window.devicePixelRatio === "number" &&
      window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : 1;

    const coarsePointer =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    const isLikelyMobile = coarsePointer || window.innerWidth <= 768;

    cachedStaticDeviceInfo = {
      hardwareConcurrency,
      deviceMemoryGb,
      devicePixelRatio,
      isLikelyMobile,
    };
  }

  const perf = performance as Performance & {
    memory?: {
      usedJSHeapSize: number;
      jsHeapSizeLimit: number;
    };
  };

  const jsHeapUsedMb =
    perf.memory && typeof perf.memory.usedJSHeapSize === "number"
      ? Math.round(perf.memory.usedJSHeapSize / (1024 * 1024))
      : null;
  const jsHeapLimitMb =
    perf.memory && typeof perf.memory.jsHeapSizeLimit === "number"
      ? Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024))
      : null;

  return {
    ...cachedStaticDeviceInfo,
    jsHeapUsedMb,
    jsHeapLimitMb,
  };
}

/**
 * 基于窗口内真实每帧间隔样本计算 FPS、瞬时波动区间、P95 帧耗时与标准差抖动。
 */
export function computeFrameWindowStats(
  frameDeltasMs: number[],
): FrameWindowStats {
  if (frameDeltasMs.length === 0) {
    return {
      fps: 0,
      fpsMin: 0,
      fpsMax: 0,
      avgFrameMs: 0,
      p95FrameMs: 0,
      frameJitterMs: 0,
    };
  }

  let sum = 0;
  let minDt = Number.POSITIVE_INFINITY;
  let maxDt = 0;
  for (let i = 0; i < frameDeltasMs.length; i += 1) {
    const dt = Math.max(1, frameDeltasMs[i]);
    sum += dt;
    if (dt < minDt) minDt = dt;
    if (dt > maxDt) maxDt = dt;
  }

  const avg = sum / frameDeltasMs.length;
  let varianceSum = 0;
  for (let i = 0; i < frameDeltasMs.length; i += 1) {
    const diff = Math.max(1, frameDeltasMs[i]) - avg;
    varianceSum += diff * diff;
  }
  const stdDev = Math.sqrt(varianceSum / frameDeltasMs.length);

  const sorted = [...frameDeltasMs].sort((a, b) => a - b);
  const p95Idx = Math.min(
    sorted.length - 1,
    Math.floor((sorted.length - 1) * 0.95),
  );
  const p95 = Math.max(1, sorted[p95Idx]);

  return {
    fps: Math.max(1, Math.round(1000 / avg)),
    fpsMin: Math.max(1, Math.round(1000 / maxDt)),
    fpsMax: Math.max(1, Math.round(1000 / minDt)),
    avgFrameMs: Number(avg.toFixed(1)),
    p95FrameMs: Number(p95.toFixed(1)),
    frameJitterMs: Number(stdDev.toFixed(1)),
  };
}

export function getSpatialRenderTuning(
  tier: SpatialQualityTier,
  isSoftwareGl: boolean,
): SpatialRenderTuning {
  if (tier === "lite") {
    return {
      tier: "lite",
      label: isSoftwareGl ? "流畅模式（软件兼容）" : "流畅模式",
      maxPixelRatio: isSoftwareGl ? 0.85 : 1.25,
      motionPixelRatio: isSoftwareGl ? 0.78 : 0.95,
      emergencyPixelRatioFloor: isSoftwareGl ? 0.75 : 0.84,
      maxStdDev: Math.sqrt(6.5), // ~2.55，恢复连续表面与轮廓完整度
      motionMaxStdDev: Math.sqrt(5.8), // ~2.41，避免停走切换闪烁
      blurAmount: 0.2, // 抑制过度膨胀粘连，同时保留抗闪烁低通核
      motionBlurAmount: 0.26,
      minPixelRadius: 0.1,
      maxPixelRadius: 480,
      minAlpha: 0.65 / 255,
      clipXY: 1.38, // 放宽边缘视锥外扩裁剪，减弱转向边缘撕裂破碎
      maxSh: 1,
      updateIntervalMs: isSoftwareGl ? 180 : 90,
      motionUpdateIntervalMs: isSoftwareGl ? 240 : 130,
      minSortIntervalMs: 0,
      targetSplatBudgetLabel: "68.8 万点 LoD",
    };
  }

  if (tier === "balanced") {
    return {
      tier: "balanced",
      label: isSoftwareGl ? "平衡模式（兼容保护）" : "平衡模式",
      maxPixelRatio: isSoftwareGl ? 0.95 : 1.6,
      motionPixelRatio: isSoftwareGl ? 0.85 : 1.1,
      emergencyPixelRatioFloor: isSoftwareGl ? 0.8 : 0.92,
      maxStdDev: Math.sqrt(7.5), // ~2.74，接近 Spark 原生默认，消除细碎孔洞
      motionMaxStdDev: Math.sqrt(6.8), // ~2.61，移动期几乎无感知差异
      blurAmount: 0.16, // 较 Spark 默认 0.30 显著减轻佛像五官与悬塑边缘扩散糊化
      motionBlurAmount: 0.24,
      minPixelRadius: 0, // 不剔除远端精细雕刻微点
      maxPixelRadius: 512,
      minAlpha: 0.5 / 255,
      clipXY: 1.4, // 与原生一致，避免大高斯点中心出界即被整颗裁掉
      maxSh: 1,
      updateIntervalMs: 65,
      motionUpdateIntervalMs: 95,
      minSortIntervalMs: 0,
      targetSplatBudgetLabel: "170.4 万点 LoD",
    };
  }

  return {
    tier: "high",
    label: "高质量模式",
    maxPixelRatio: isSoftwareGl ? 1.0 : 2.0, // 静止时在 HiDPI 屏恢复完整 2x 原生清晰度
    motionPixelRatio: isSoftwareGl ? 0.9 : 1.35,
    emergencyPixelRatioFloor: isSoftwareGl ? 0.85 : 1.0,
    maxStdDev: Math.sqrt(8), // ~2.83，Spark 原生无损高斯半径
    motionMaxStdDev: Math.sqrt(7.5), // ~2.74，保持表面与边缘几乎无跳变
    blurAmount: 0.14, // 精细收敛 2D 协方差膨胀，大幅减轻主尊面部与悬塑细节粘连
    motionBlurAmount: 0.22,
    minPixelRadius: 0, // 保留全部精细悬塑与建筑雕刻微点
    maxPixelRadius: 512, // Spark 原生上限，近距离柱壁不裁剪破洞
    minAlpha: 0.5 / 255, // Spark 原生透明度阈值，柔和自然
    clipXY: 1.4, // Spark 原生视口边缘扩展裁剪，转向边缘不闪烁
    maxSh: 3, // 完整释放原始 .sog SH3 视角高光与立体光泽
    updateIntervalMs: 50,
    motionUpdateIntervalMs: 75,
    minSortIntervalMs: 0,
    targetSplatBudgetLabel: "599 万点原档",
  };
}

export function chooseInitialQualityTier(
  caps: WebGLCapabilityReport,
  device: SpatialDeviceSnapshot,
): SpatialQualityTier {
  if (caps.isSoftwareGl) return "lite";
  if (
    device.isLikelyMobile ||
    (device.deviceMemoryGb !== null && device.deviceMemoryGb <= 4) ||
    (device.hardwareConcurrency !== null && device.hardwareConcurrency <= 4)
  ) {
    return "lite";
  }
  if (
    (device.hardwareConcurrency === null || device.hardwareConcurrency >= 6) &&
    (device.deviceMemoryGb === null || device.deviceMemoryGb >= 8)
  ) {
    return "high";
  }
  return "balanced";
}

export function resolveQualityPriorityMode(
  preference: SpatialQualityPreference,
  dynamicOptimizationEnabled: boolean,
): SpatialQualityPriorityMode {
  if (preference === "auto") return "auto-adaptive";
  return dynamicOptimizationEnabled ? "manual-with-guard" : "manual-locked";
}

/**
 * V4.5 清晰度修复与 V4.4 动态稳帧协同控制器：
 * - 静止状态（settled）：立即清零降载偏置（无残余滞后），恢复满档像素比、低膨胀 blurAmount 与高精度排序；
 * - 移动/边走边转状态（moving）：保留 Spark 异步生成+排序解耦，适度收紧移动分辨率并将转向/位移重排阈值收敛至 ~3.1°–4.4° / 75–130ms；
 * - 手动纯锁定（manual-locked）：固定使用满档静态参数。
 */
export function computeDynamicRenderTargets({
  tuning,
  devicePixelRatio,
  viewportWidthPx,
  motionPhase,
  dynamicEnabled,
  avgFrameMs,
  p95FrameMs,
  prevEmergencyScaleBias,
}: {
  tuning: SpatialRenderTuning;
  devicePixelRatio: number;
  viewportWidthPx: number;
  motionPhase: SpatialMotionPhase;
  dynamicEnabled: boolean;
  avgFrameMs: number;
  p95FrameMs: number;
  prevEmergencyScaleBias: number;
}): DynamicRenderTargets {
  const safeDpr = Math.max(0.85, devicePixelRatio || 1);
  const restCap = Math.min(safeDpr, tuning.maxPixelRatio);

  if (!dynamicEnabled) {
    return {
      effectivePixelRatio: Number(restCap.toFixed(2)),
      effectiveMaxStdDev: tuning.maxStdDev,
      effectiveBlurAmount: tuning.blurAmount,
      effectiveUpdateIntervalMs: tuning.updateIntervalMs,
      effectivePosThresholdM: 0.025,
      effectiveDirDotThreshold: 0.9992,
      emergencyScaleBias: 0,
    };
  }

  let nextBias = prevEmergencyScaleBias;
  if (motionPhase === "settled") {
    // 静止观察时立即清零降载偏置，避免下次起步残留低分辨率偏置或缓慢滞后恢复
    nextBias = 0;
  } else if (avgFrameMs > 38 && p95FrameMs > 58) {
    nextBias = Math.min(0.12, prevEmergencyScaleBias + 0.04);
  } else if (avgFrameMs > 0 && avgFrameMs < 26 && p95FrameMs < 40) {
    nextBias = Math.max(0, prevEmergencyScaleBias - 0.03);
  }

  const basePr =
    motionPhase === "moving"
      ? Math.min(safeDpr, tuning.motionPixelRatio)
      : restCap;

  // 保证画布横向采样清晰底线（>= 720px 或容器 1x 宽度），不以模糊画面掩盖卡顿
  const minReadablePr =
    viewportWidthPx > 0 ? Math.min(restCap, 720 / viewportWidthPx) : 0.85;
  const floorPr = Math.max(tuning.emergencyPixelRatioFloor, minReadablePr);
  const appliedBias = motionPhase === "settled" ? 0 : nextBias;
  const targetPr = Math.max(floorPr, Math.min(restCap, basePr - appliedBias));

  const extraInterval = motionPhase === "moving" && nextBias > 0.04 ? 35 : 0;
  const movingPosThreshold =
    tuning.tier === "high" ? 0.06 : tuning.tier === "balanced" ? 0.075 : 0.095;
  const movingDirDotThreshold =
    tuning.tier === "high" ? 0.9985 : tuning.tier === "balanced" ? 0.998 : 0.997;

  return {
    effectivePixelRatio: Number(targetPr.toFixed(2)),
    effectiveMaxStdDev:
      motionPhase === "moving" ? tuning.motionMaxStdDev : tuning.maxStdDev,
    effectiveBlurAmount:
      motionPhase === "moving" ? tuning.motionBlurAmount : tuning.blurAmount,
    effectiveUpdateIntervalMs:
      (motionPhase === "moving"
        ? tuning.motionUpdateIntervalMs
        : tuning.updateIntervalMs) + extraInterval,
    effectivePosThresholdM:
      motionPhase === "moving" ? movingPosThreshold : 0.02,
    effectiveDirDotThreshold:
      motionPhase === "moving" ? movingDirDotThreshold : 0.9994,
    emergencyScaleBias: Number(nextBias.toFixed(2)),
  };
}

/**
 * 仅在 preference === "auto" 且满足连续采样滞回条件时允许跨 LoD 资产档位调整；
 * 手动选择（high/balanced/lite）严格锁定对应 LoD 资产，绝不暗中降级。
 */
export function stepAdaptiveQualityTier({
  currentTier,
  avgFrameMs,
  p95FrameMs,
  preference,
  isSoftwareGl,
  isLikelyMobile,
}: {
  currentTier: SpatialQualityTier;
  avgFrameMs: number;
  p95FrameMs?: number;
  preference: SpatialQualityPreference;
  isSoftwareGl: boolean;
  isLikelyMobile: boolean;
}): SpatialQualityTier {
  if (preference !== "auto") return preference;
  if (isSoftwareGl) return "lite";

  if (avgFrameMs > 42 && (typeof p95FrameMs !== "number" || p95FrameMs > 62)) {
    if (currentTier === "high") return "balanced";
    if (currentTier === "balanced") return "lite";
    return "lite";
  }

  if (
    avgFrameMs > 0 &&
    avgFrameMs < 25 &&
    (typeof p95FrameMs !== "number" || p95FrameMs < 38) &&
    !isLikelyMobile
  ) {
    if (currentTier === "lite") return "balanced";
    if (currentTier === "balanced") return "high";
  }

  return currentTier;
}
