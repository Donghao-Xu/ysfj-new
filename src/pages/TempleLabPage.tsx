import {
  Activity,
  ArrowLeft,
  Compass,
  Eye,
  EyeOff,
  Info,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  SpatialSceneRenderer,
  type SpatialRendererStatus,
  type SpatialRenderMetrics,
  type SpatialSceneRendererHandle,
} from "@/components/SpatialSceneRenderer";
import {
  SPATIAL_QUALITY_PREFERENCE_LABELS,
  SPATIAL_TIER_SHORT_LABELS,
  type SpatialQualityPreference,
  type SpatialQualityPriorityMode,
} from "@/spatial/spatialPerformance";
import {
  createCustomSpatialSceneSpec,
  detectSplatFormatFromName,
  type SpatialSceneSpec,
} from "@/spatial/spatialSceneConfig";
import {
  XIAOXITIAN_METADATA,
  XIAOXITIAN_TEMPLE_SCENE_SPEC,
} from "@/spatial/xiaoxitianSceneConfig";

const PRIORITY_MODE_LABELS: Record<SpatialQualityPriorityMode, string> = {
  "auto-adaptive": "自适应选档 + 动态稳帧",
  "manual-with-guard": "手动锁定资产 + 移动期动态稳帧",
  "manual-locked": "手动纯锁定（资产与参数固定）",
};

const TIER_SPEC_BADGES: Record<SpatialQualityPreference, string> = {
  auto: "自适应",
  high: "599万 · 80.2MB",
  balanced: "170万 · 27.7MB",
  lite: "69万 · 11.0MB",
};

function formatNumber(n: number): string {
  return n > 0 ? n.toLocaleString("zh-CN") : "—";
}

export function TempleLabPage() {
  const rendererRef = useRef<SpatialSceneRendererHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [customSpec, setCustomSpec] = useState<SpatialSceneSpec | null>(null);
  const [customFileBytes, setCustomFileBytes] = useState<Uint8Array | null>(null);
  const [customFileName, setCustomFileName] = useState<string | undefined>(
    undefined,
  );
  const [reloadToken, setReloadToken] = useState(0);

  const [paused, setPaused] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [speedMetersPerSec, setSpeedMetersPerSec] = useState(
    XIAOXITIAN_TEMPLE_SCENE_SPEC.navigation.defaultSpeed,
  );
  const [invertHorizontalDrag, setInvertHorizontalDrag] = useState(false);
  const [qualityPreference, setQualityPreference] =
    useState<SpatialQualityPreference>("auto");
  const [dynamicOptimizationEnabled, setDynamicOptimizationEnabled] =
    useState(true);
  const [debugCollision, setDebugCollision] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [showPerfPanel, setShowPerfPanel] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [status, setStatus] = useState<SpatialRendererStatus>({
    state: "loading",
    progressPct: 0,
    message: "正在根据当前设备性能匹配小西天真实 3DGS LoD 层级…",
  });
  const [metrics, setMetrics] = useState<SpatialRenderMetrics | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleSelectAnchor = useCallback(() => {}, []);

  const activeSpec = customSpec ?? XIAOXITIAN_TEMPLE_SCENE_SPEC;

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "小西天大雄宝殿 · 真实 3DGS 实景漫游 | 云上梵境";
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const handleTogglePause = useCallback(() => {
    setPaused((prev) => !prev);
  }, []);

  const handleResetPose = useCallback(() => {
    rendererRef.current?.resetToInitialPose();
  }, []);

  const handleRetryLoad = useCallback(() => {
    setImportError(null);
    setReloadToken((t) => t + 1);
  }, []);

  const handleRestoreXiaoxitian = useCallback(() => {
    setCustomSpec(null);
    setCustomFileBytes(null);
    setCustomFileName(undefined);
    setImportError(null);
    setSpeedMetersPerSec(XIAOXITIAN_TEMPLE_SCENE_SPEC.navigation.defaultSpeed);
    setReloadToken((t) => t + 1);
  }, []);

  const handleLocalFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      const fmt = detectSplatFormatFromName(file.name);
      if (fmt === "unknown") {
        setImportError(
          `不支持的文件格式「${file.name}」，请选择 .sog / .spz / .ply / .splat / .ksplat。`,
        );
        return;
      }
      if (file.size <= 0) {
        setImportError(`文件「${file.name}」为空（0 字节），无法作为 3DGS 空间加载。`);
        return;
      }
      setImportError(null);
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const { getSplatFileType } = await import("@sparkjsdev/spark");
        const magicType = getSplatFileType(bytes);
        if (!magicType && (fmt === "sog" || fmt === "spz" || fmt === "ply")) {
          setImportError(
            `文件「${file.name}」（${(file.size / (1024 * 1024)).toFixed(1)} MB）文件头校验未通过，请确认未损坏或截断。`,
          );
          return;
        }
        const spec = createCustomSpatialSceneSpec({
          title: file.name,
          url: file.name,
          fileName: file.name,
          sizeBytes: file.size,
        });
        setCustomSpec(spec);
        setCustomFileBytes(bytes);
        setCustomFileName(file.name);
        setReloadToken((t) => t + 1);
      } catch {
        setImportError("读取本地 3DGS 文件失败，请确认文件完整可读。");
      }
    },
    [],
  );

  const boundaryNotice = useMemo(() => {
    if (!metrics?.collision?.boundaryNotice) return null;
    return metrics.collision.boundaryNotice;
  }, [metrics]);

  const activeTierLabel = metrics?.loadedAssetTier
    ? SPATIAL_TIER_SHORT_LABELS[metrics.loadedAssetTier]
    : metrics?.activeQualityTier
      ? SPATIAL_TIER_SHORT_LABELS[metrics.activeQualityTier]
      : "平衡模式";

  return (
    <div className="min-h-screen bg-[#120f0d] text-[#efe6d6] flex flex-col">
      {/* 克制安静的顶部栏：仅保留返回、复位、暂停与折叠工具入口 */}
      <header className="border-b border-[#e5c17c]/12 bg-[#161210] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs text-[#cbbba2] hover:text-[#f2dfc0] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回主页
            </Link>
            <span className="h-3.5 w-px bg-[#e5c17c]/20" aria-hidden="true" />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium tracking-wide text-[#f6ecdc] sm:text-base">
                {customSpec
                  ? `自定义 3DGS 场景 · ${customSpec.title}`
                  : "山西隰县小西天 · 大雄宝殿悬塑"}
              </h1>
              <p className="truncate text-[11px] text-[#aa9b84]">
                {customSpec
                  ? customSpec.asset.sourceOrigin
                  : "真实三维高斯泼溅实景 · 分级 LoD 连续步行漫游（CC BY-NC 4.0）"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetPose}
              className="inline-flex items-center gap-1.5 border border-[#e5c17c]/20 bg-[#1c1714] px-2.5 py-1.5 text-xs text-[#e5d5bc] hover:border-[#e5c17c]/45 hover:text-[#fff4df] transition-colors whitespace-nowrap"
              title="平滑复位到大殿初始观察视角 (R)"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              复位视角
            </button>

            <button
              type="button"
              onClick={handleTogglePause}
              className="inline-flex items-center gap-1.5 border border-[#e5c17c]/20 bg-[#1c1714] px-2.5 py-1.5 text-xs text-[#e5d5bc] hover:border-[#e5c17c]/45 hover:text-[#fff4df] transition-colors whitespace-nowrap"
              title="暂停或继续空间移动 (Space)"
            >
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  继续
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  暂停
                </>
              )}
            </button>

            {customSpec && (
              <button
                type="button"
                onClick={handleRestoreXiaoxitian}
                className="inline-flex items-center gap-1.5 border border-[#e5c17c]/40 bg-[#271e16] px-2.5 py-1.5 text-xs text-[#f2d49b] hover:bg-[#33271c] transition-colors whitespace-nowrap"
              >
                切回小西天
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPerfPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                showPerfPanel
                  ? "border-[#e5c17c]/60 bg-[#2a2118] text-[#f3d49b]"
                  : "border-[#e5c17c]/20 bg-[#1c1714] text-[#cbbba2] hover:border-[#e5c17c]/45"
              }`}
              title="展开或收起 FPS、帧耗时波动、实际渲染分辨率、LoD 点数与模式切换"
            >
              <Activity className="h-3.5 w-3.5" />
              性能监测
            </button>

            <button
              type="button"
              onClick={() => setShowInfoPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                showInfoPanel
                  ? "border-[#e5c17c]/60 bg-[#2a2118] text-[#f3d49b]"
                  : "border-[#e5c17c]/20 bg-[#1c1714] text-[#cbbba2] hover:border-[#e5c17c]/45"
              }`}
              title="展开或收起步速、视角设置、调试边界与资产说明"
            >
              <Info className="h-3.5 w-3.5" />
              工具与说明
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".sog,.spz,.ply,.splat,.ksplat"
              onChange={handleLocalFileChange}
              className="hidden"
            />
          </div>
        </div>
      </header>

      {/* 可折叠的真实性能监测、LoD 切换与动态稳帧优先级面板 */}
      {showPerfPanel && (
        <section className="border-b border-[#e5c17c]/14 bg-[#171310] px-4 py-3.5 text-xs text-[#cbbba2] sm:px-6">
          <div className="mx-auto max-w-[1440px] space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border border-[#e5c17c]/14 bg-[#1d1713] p-3">
                <p className="text-[11px] text-[#9f8f79]">
                  FPS · 帧耗时与帧时间波动
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums text-[#f2dfc0]">
                  {metrics ? `${metrics.fps} FPS` : "采样中…"}
                  <span className="ml-2 text-xs font-normal text-[#cbbba2]">
                    {metrics?.avgFrameMs && metrics.avgFrameMs > 0
                      ? `均帧 ${metrics.avgFrameMs.toFixed(1)} ms`
                      : ""}
                  </span>
                </p>
                <p className="mt-1 text-[11px] tabular-nums text-[#b6a68f]">
                  {metrics &&
                  metrics.fpsMin &&
                  metrics.fpsMax &&
                  typeof metrics.frameJitterMs === "number"
                    ? `波动 ${metrics.fpsMin}–${metrics.fpsMax} FPS · 抖动 ±${metrics.frameJitterMs.toFixed(1)} ms · P95 ${(metrics.p95FrameMs ?? metrics.avgFrameMs ?? 0).toFixed(1)} ms`
                    : "正在采集帧时间波动窗口…"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#8d7e69]">
                  {typeof metrics?.cpuRenderMs === "number"
                    ? `CPU 提交 ${metrics.cpuRenderMs.toFixed(1)} ms · 纯 GPU 着色耗时：不可测（WebGL2 未开放）`
                    : "等待首批帧完成统计"}
                </p>
              </div>

              <div className="border border-[#e5c17c]/14 bg-[#1d1713] p-3">
                <p className="text-[11px] text-[#9f8f79]">
                  当前渲染高斯点数与 LoD 资产
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums text-[#f2dfc0]">
                  {metrics?.splatCount
                    ? `${formatNumber(metrics.splatCount)} 点`
                    : "载入中…"}
                  <span className="ml-2 text-xs font-normal text-[#cbbba2]">
                    {metrics?.loadedAssetSizeLabel ?? activeSpec.asset.approxSizeLabel}{" "}
                    {(metrics?.loadedAssetFormat ?? activeSpec.asset.format).toUpperCase()}
                  </span>
                </p>
                <p className="mt-1 text-[11px] tabular-nums text-[#b6a68f]">
                  {metrics?.activeSplats
                    ? `当前激活渲染 ${formatNumber(metrics.activeSplats)} 点（原档 5,987,837 点）· 载入 ${metrics.loadTimeMs} ms`
                    : `原始全量资产 5,987,837 点（80.2 MB .sog）`}
                </p>
                <p className="mt-0.5 text-[11px] text-[#8d7e69]">
                  {metrics?.lodStatusNote || "离线预构建 Spark tiny_lod 分级资产"}
                </p>
              </div>

              <div className="border border-[#e5c17c]/14 bg-[#1d1713] p-3">
                <p className="text-[11px] text-[#9f8f79]">
                  性能模式、实际渲染分辨率与调度
                </p>
                <p className="mt-1 text-sm font-medium text-[#f2dfc0]">
                  {activeTierLabel}
                  <span className="ml-2 text-xs font-normal text-[#e8cfa1]">
                    {metrics?.motionPhase === "moving"
                      ? "移动稳帧协调"
                      : "静止全画质"}
                  </span>
                </p>
                <p className="mt-1 text-[11px] tabular-nums text-[#b6a68f]">
                  {metrics?.renderWidth && metrics?.renderHeight
                    ? `画布分辨率 ${metrics.renderWidth} × ${metrics.renderHeight} @ ${(metrics.renderPixelRatio ?? 1).toFixed(2)}x`
                    : "正在读取画布渲染缓冲区尺寸…"}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-[#8d7e69]">
                  排序节流 {metrics?.sparkUpdateIntervalMs ?? 0} ms · SH
                  {metrics?.activeShDegree ?? 1} · 核模糊{" "}
                  {(metrics?.activeBlurAmount ?? 0.14).toFixed(2)}
                  {metrics?.highlightSoftKneeActive ? " · 窗光柔膝" : ""} ·{" "}
                  {metrics?.qualityPriorityMode
                    ? PRIORITY_MODE_LABELS[metrics.qualityPriorityMode]
                    : "自适应选档"}
                </p>
              </div>

              <div className="border border-[#e5c17c]/14 bg-[#1d1713] p-3">
                <p className="text-[11px] text-[#9f8f79]">
                  设备公开信息（受限项如实标注）
                </p>
                <p className="mt-1 truncate text-xs font-medium text-[#e8d6bc]">
                  {metrics?.capabilities.rendererLabel || "正在检测 WebGL2 上下文…"}
                </p>
                <p className="mt-1 text-[11px] text-[#b6a68f]">
                  {metrics?.device
                    ? `CPU ${metrics.device.hardwareConcurrency ? `${metrics.device.hardwareConcurrency} 线程` : "未公开"} · 内存 ${metrics.device.deviceMemoryGb ? `${metrics.device.deviceMemoryGb} GB` : "未公开"} · ${metrics.device.isLikelyMobile ? "移动端视口" : "桌面视口"}`
                    : "读取浏览器只读指标中…"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#8d7e69]">
                  {metrics?.device
                    ? `JS 堆 ${metrics.device.jsHeapUsedMb !== null ? `${metrics.device.jsHeapUsedMb} MB` : "未公开"} · 真实显存占用：浏览器不可测`
                    : "真实显存占用：浏览器不可测"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#e5c17c]/10 pt-2.5 text-[11px] text-[#9f8f79]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#cbbba2]">性能测试模式：</span>
                {(
                  ["auto", "high", "balanced", "lite"] as SpatialQualityPreference[]
                ).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => setQualityPreference(pref)}
                    className={`border px-2 py-1 transition-colors whitespace-nowrap ${
                      qualityPreference === pref
                        ? "border-[#e5c17c]/60 bg-[#2a2118] text-[#f3d49b]"
                        : "border-[#e5c17c]/18 bg-[#1c1714] text-[#b8a892] hover:border-[#e5c17c]/40"
                    }`}
                    title={`切换至${SPATIAL_QUALITY_PREFERENCE_LABELS[pref]}（${TIER_SPEC_BADGES[pref]}）`}
                  >
                    {SPATIAL_QUALITY_PREFERENCE_LABELS[pref]}
                    {pref !== "auto" && !customSpec && (
                      <span className="ml-1 text-[10px] text-[#9e8d76]">
                        · {TIER_SPEC_BADGES[pref]}
                      </span>
                    )}
                  </button>
                ))}

                {qualityPreference !== "auto" && (
                  <button
                    type="button"
                    onClick={() => setDynamicOptimizationEnabled((v) => !v)}
                    className={`ml-1 border px-2 py-1 transition-colors whitespace-nowrap ${
                      dynamicOptimizationEnabled
                        ? "border-[#72d59b]/50 bg-[#17261d] text-[#9de2b8]"
                        : "border-[#e5c17c]/20 bg-[#1c1714] text-[#b8a892]"
                    }`}
                    title="手动模式下默认锁定所选 3DGS 模型档位；开启此项仅允许移动时温和调节分辨率与排序频率以防卡顿"
                  >
                    动态稳帧保护：{dynamicOptimizationEnabled ? "开" : "关"}
                  </button>
                )}
              </div>

              <span className="text-[#8e7f6b]">
                说明：平衡/流畅档为离线合并降面 LoD（中位高斯半径放大 2.7×–4.4×），如需无损精细悬塑与 SH3 光泽请选「高质量模式（599万原档）」；停步约 0.45s 即清零降载恢复满分辨率与低模糊核。
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 可折叠的步行微调、测试工具与真实资产授权说明面板 */}
      {showInfoPanel && (
        <section className="border-b border-[#e5c17c]/14 bg-[#181310] px-4 py-4 text-xs text-[#cbbba2] sm:px-6">
          <div className="mx-auto grid max-w-[1440px] gap-5 md:grid-cols-3">
            <div className="space-y-3">
              <p className="font-medium text-[#eed9b5]">步行与视角调节</p>
              <label className="flex items-center justify-between gap-3">
                <span className="text-[#cbbba2]">步行速度</span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={activeSpec.navigation.minSpeed}
                    max={activeSpec.navigation.maxSpeed}
                    step={0.1}
                    value={speedMetersPerSec}
                    onChange={(e) => setSpeedMetersPerSec(Number(e.target.value))}
                    className="w-28 accent-[#d8ad66]"
                  />
                  <span className="w-14 text-right tabular-nums text-[#e8cfa1]">
                    {speedMetersPerSec.toFixed(1)} m/s
                  </span>
                </div>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (pointerLocked) {
                      rendererRef.current?.exitPointerLock();
                    } else {
                      rendererRef.current?.requestPointerLock();
                    }
                  }}
                  className="border border-[#e5c17c]/20 bg-[#1d1814] px-2.5 py-1 text-xs text-[#dfd0b8] hover:border-[#e5c17c]/45 transition-colors"
                >
                  {pointerLocked ? "退出鼠标锁定 (Esc)" : "锁定鼠标环顾"}
                </button>

                <button
                  type="button"
                  onClick={() => setInvertHorizontalDrag((v) => !v)}
                  className="border border-[#e5c17c]/20 bg-[#1d1814] px-2.5 py-1 text-xs text-[#dfd0b8] hover:border-[#e5c17c]/45 transition-colors"
                >
                  {invertHorizontalDrag ? "拖拽习惯：同向环顾" : "拖拽习惯：镜头跟随"}
                </button>

                <button
                  type="button"
                  onClick={() => setDebugCollision((v) => !v)}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs transition-colors ${
                    debugCollision
                      ? "border-[#e5c17c]/60 bg-[#2a2118] text-[#f3d49b]"
                      : "border-[#e5c17c]/20 bg-[#1d1814] text-[#cbbba2] hover:border-[#e5c17c]/45"
                  }`}
                >
                  {debugCollision ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  碰撞边界
                </button>

                <button
                  type="button"
                  onClick={() => setShowTouchPad((v) => !v)}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs transition-colors ${
                    showTouchPad
                      ? "border-[#e5c17c]/60 bg-[#2a2118] text-[#f3d49b]"
                      : "border-[#e5c17c]/20 bg-[#1d1814] text-[#cbbba2] hover:border-[#e5c17c]/45"
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  方向按键
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 border border-[#e5c17c]/20 bg-[#1d1814] px-2.5 py-1 text-xs text-[#cbbba2] hover:border-[#e5c17c]/45 hover:text-[#fff4df] transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  导入本地资产
                </button>
              </div>
              <p className="text-[11px] text-[#8d7e69]">
                默认采用 1.62m 成人平视高度与 1.8 m/s 自然室内步行节奏（可调 0.6–3.8 m/s），保留 Q / E 微调视高与 Shift 轻快通行。
              </p>
            </div>

            <div>
              <p className="font-medium text-[#eed9b5]">真实扫描资产来源</p>
              <p className="mt-1 leading-relaxed">
                资产名称：{XIAOXITIAN_METADATA.assetName}
              </p>
              <p className="mt-0.5 leading-relaxed">
                采集团队：{XIAOXITIAN_METADATA.creators}（{XIAOXITIAN_METADATA.publishedDate}）
              </p>
              <p className="mt-0.5 break-all text-[#9f8f79]">
                原始数据集：
                <a
                  href={XIAOXITIAN_METADATA.datasetPageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-[#e5c17c]/40 hover:text-[#f2dfc0]"
                >
                  {XIAOXITIAN_METADATA.datasetPageUrl}
                </a>
              </p>
              <p className="mt-0.5 leading-relaxed text-[#9f8f79]">
                授权协议：{XIAOXITIAN_METADATA.licenseName}（非商业用途，仅用于真实空间漫游技术验证）
              </p>
            </div>

            <div>
              <p className="font-medium text-[#eed9b5]">分级 LoD 与碰撞架构说明</p>
              <p className="mt-1 leading-relaxed">
                当前加载：
                <code className="text-[#e8cfa1]">
                  {customSpec
                    ? activeSpec.asset.url
                    : metrics?.loadedAssetTier === "lite"
                      ? XIAOXITIAN_METADATA.lodLiteManifestPath
                      : metrics?.loadedAssetTier === "balanced"
                        ? XIAOXITIAN_METADATA.lodBalancedManifestPath
                        : XIAOXITIAN_METADATA.localPath}
                </code>
              </p>
              {!customSpec && (
                <p className="mt-0.5 leading-relaxed text-[#9f8f79]">
                  分级方案：{XIAOXITIAN_METADATA.chunkSummary}
                </p>
              )}
              <p className="mt-0.5 leading-relaxed">
                当前点云：
                {metrics?.splatCount
                  ? `${formatNumber(metrics.splatCount)} 点（${metrics.loadedAssetSizeLabel ?? activeSpec.asset.approxSizeLabel}）`
                  : `${formatNumber(XIAOXITIAN_METADATA.splatCount)} 点`}
                {status.state === "ready" && metrics
                  ? ` · ${metrics.fps} FPS · 加载 ${metrics.loadTimeMs} ms`
                  : ""}
              </p>
              <p className="mt-0.5 leading-relaxed text-[#9f8f79]">
                {activeSpec.navigation.collisionConfig.proxyNotice}
              </p>
            </div>
          </div>
        </section>
      )}

      {importError && (
        <div className="border-b border-red-400/30 bg-[#2a1715] px-4 py-2 text-xs text-red-200 sm:px-6">
          <div className="mx-auto max-w-[1440px]">{importError}</div>
        </div>
      )}

      {/* 主体：纯净无遮挡 3DGS 空间视口 */}
      <main className="relative flex-1 min-h-[70vh]">
        <SpatialSceneRenderer
          ref={rendererRef}
          sceneSpec={activeSpec}
          customFileBytes={customFileBytes}
          customFileName={customFileName}
          reloadToken={reloadToken}
          paused={paused}
          speedMetersPerSec={speedMetersPerSec}
          showInteractionAnchors={false}
          debugCollision={debugCollision}
          invertHorizontalDrag={invertHorizontalDrag}
          naturalWalkMode
          adaptivePerformance
          qualityPreference={qualityPreference}
          dynamicOptimizationEnabled={dynamicOptimizationEnabled}
          onStatusChange={setStatus}
          onMetricsUpdate={setMetrics}
          onPointerLockChange={setPointerLocked}
          onTogglePause={handleTogglePause}
          onSelectAnchor={handleSelectAnchor}
        />

        {/* 后台平滑切换 LoD 档位时的无遮挡提示（不黑屏、不打断移动、不复位视角） */}
        {status.state === "ready" && metrics?.switchingAssetLabel && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 border border-[#e5c17c]/35 bg-[#161210]/92 px-3.5 py-1.5 text-xs text-[#f2d49b]">
            正在后台平滑切换至「{metrics.switchingAssetLabel}」…（保持当前视角可继续漫游）
          </div>
        )}

        {/* 加载遮罩（仅首次加载中显示，真实进度，无假图伪装） */}
        {status.state === "loading" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#120f0d]/85 p-6">
            <div className="w-full max-w-md border border-[#e5c17c]/25 bg-[#191411] p-6 text-center">
              <p className="text-sm font-medium tracking-wide text-[#f4e8d4]">
                {status.message}
              </p>
              <div className="mt-4 h-1.5 w-full overflow-hidden bg-[#2b221c]">
                <div
                  className="h-full bg-[#d8ad66] transition-[width] duration-200"
                  style={{
                    width:
                      status.progressPct !== null
                        ? `${Math.max(4, status.progressPct)}%`
                        : "45%",
                  }}
                />
              </div>
              <p className="mt-3 text-[11px] text-[#a5957e]">
                正在通过同源分片与 Spark SplatMesh 原生解析真实 3DGS 点云（按设备自动匹配最优 LoD 层级），请稍候…
              </p>
            </div>
          </div>
        )}

        {/* 真实错误提示（明确错误原因与本地导入入口，绝不以静态图片伪装成功） */}
        {status.state === "error" && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#120f0d]/92 p-6">
            <div className="w-full max-w-lg border border-red-400/35 bg-[#1b1412] p-6">
              <p className="text-sm font-medium text-red-200">
                真实 3DGS 空间加载失败（{activeSpec.asset.format.toUpperCase()}）
              </p>
              <p className="mt-2 break-words text-xs leading-relaxed text-[#d9c8b4]">
                {status.message}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className="border border-[#e5c17c]/35 bg-[#2a2118] px-3 py-1.5 text-xs text-[#f2d49b] hover:bg-[#352a1f]"
                >
                  重新加载小西天场景
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="border border-[#e5c17c]/20 bg-[#1c1714] px-3 py-1.5 text-xs text-[#dfd0b8] hover:border-[#e5c17c]/45"
                >
                  导入本地 .sog / .spz / .ply 文件
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 轻微且不挡视线的边界/止步提示（仅碰墙/抵近供案时出现） */}
        {status.state === "ready" && boundaryNotice && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 border border-[#e5c17c]/30 bg-[#161210]/90 px-3.5 py-1.5 text-xs text-[#eed7ae]">
            {boundaryNotice}
          </div>
        )}

        {/* 按需展开的移动端/无键盘方向垫 */}
        {showTouchPad && status.state === "ready" && (
          <div className="absolute bottom-4 left-4 select-none border border-[#e5c17c]/25 bg-[#161210]/92 p-2.5">
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <div />
              <button
                type="button"
                onPointerDown={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 1 })
                }
                onPointerUp={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 0 })
                }
                onPointerLeave={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 0 })
                }
                onPointerCancel={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 0 })
                }
                className="h-9 w-9 border border-[#e5c17c]/25 bg-[#221c17] text-[#f2dfc0] active:bg-[#3a2f24]"
              >
                前
              </button>
              <div />
              <button
                type="button"
                onPointerDown={() =>
                  rendererRef.current?.setVirtualMovement({ right: -1 })
                }
                onPointerUp={() =>
                  rendererRef.current?.setVirtualMovement({ right: 0 })
                }
                onPointerLeave={() =>
                  rendererRef.current?.setVirtualMovement({ right: 0 })
                }
                onPointerCancel={() =>
                  rendererRef.current?.setVirtualMovement({ right: 0 })
                }
                className="h-9 w-9 border border-[#e5c17c]/25 bg-[#221c17] text-[#f2dfc0] active:bg-[#3a2f24]"
              >
                左
              </button>
              <button
                type="button"
                onPointerDown={() =>
                  rendererRef.current?.setVirtualMovement({ forward: -1 })
                }
                onPointerUp={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 0 })
                }
                onPointerLeave={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 0 })
                }
                onPointerCancel={() =>
                  rendererRef.current?.setVirtualMovement({ forward: 0 })
                }
                className="h-9 w-9 border border-[#e5c17c]/25 bg-[#221c17] text-[#f2dfc0] active:bg-[#3a2f24]"
              >
                后
              </button>
              <button
                type="button"
                onPointerDown={() =>
                  rendererRef.current?.setVirtualMovement({ right: 1 })
                }
                onPointerUp={() =>
                  rendererRef.current?.setVirtualMovement({ right: 0 })
                }
                onPointerLeave={() =>
                  rendererRef.current?.setVirtualMovement({ right: 0 })
                }
                onPointerCancel={() =>
                  rendererRef.current?.setVirtualMovement({ right: 0 })
                }
                className="h-9 w-9 border border-[#e5c17c]/25 bg-[#221c17] text-[#f2dfc0] active:bg-[#3a2f24]"
              >
                右
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 安静的底部观察机位与轻量提示栏 */}
      <footer className="border-t border-[#e5c17c]/12 bg-[#161210] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-xs text-[#b7a78f]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#dfd0b8]">殿内机位：</span>
            {activeSpec.navigation.pathNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => rendererRef.current?.travelToPathNode(node)}
                className="border border-[#e5c17c]/20 bg-[#1d1814] px-2.5 py-1 text-xs text-[#e6d5ba] hover:border-[#e5c17c]/50 hover:text-[#fff3dc] transition-colors whitespace-nowrap"
              >
                {node.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9b8b75]">
            <span>W A S D 缓步 · 鼠标拖拽自由环顾 · R 平滑复位</span>
            <span className="hidden sm:inline text-[#6e604f]" aria-hidden="true">
              |
            </span>
            <span>
              FUNES.WORLD ·{" "}
              <a
                href={XIAOXITIAN_METADATA.licenseUrl}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-[#e5c17c]/30 hover:text-[#d9c4a3]"
              >
                CC BY-NC 4.0
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
