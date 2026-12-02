import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Building2,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Flower2,
  Heart,
  Info,
  Lamp,
  Layers,
  Lock,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { BuildingSlotTransform } from "@/aiTempleLab/aiTempleBuildingSlotManager";
import {
  AI_TEMPLE_WISH_PRESETS,
  type AiTempleInteractionId,
} from "@/aiTempleLab/aiTempleInteractions";
import type { ShanmenSkinMode } from "@/aiTempleLab/aiTempleShanmenSkin";
import {
  AI_TEMPLE_DUAL_V73_SCENE_SPEC,
  AI_TEMPLE_LAB_SCENE_SPEC,
  AI_TEMPLE_STANDALONE_V72_SCENE_SPEC,
  type AiTempleBuildingSlotId,
} from "@/aiTempleLab/aiTempleSpatialConfig";
import {
  getRegistryCategoryLabel,
  getRegistrySubcategoryLabel,
} from "@/aiTempleLab/assets/aiTempleAssetRegistry";
import type {
  AssetMajorCategory,
  AssetVisualSourceMode,
} from "@/aiTempleLab/assets/aiTempleAssetTypes";
import {
  AiTempleSceneRenderer,
  type AiTempleRendererStatus,
  type AiTempleRenderMetrics,
  type AiTempleRenderQualityMode,
  type AiTempleSceneRendererHandle,
} from "@/components/AiTempleSceneRenderer";
import type { SpatialPathNode } from "@/spatial/spatialSceneConfig";

function formatNumber(n: number): string {
  return n > 0 ? n.toLocaleString("zh-CN") : "—";
}

function getInteractionIcon(id: AiTempleInteractionId) {
  switch (id) {
    case "offer-incense":
      return <Flame className="h-3.5 w-3.5 text-[#e6aa65]" />;
    case "light-lamp":
      return <Lamp className="h-3.5 w-3.5 text-[#f2cb72]" />;
    case "offer-flower":
      return <Flower2 className="h-3.5 w-3.5 text-[#e69aae]" />;
    case "make-wish":
      return <Heart className="h-3.5 w-3.5 text-[#e57c6c]" />;
    case "worship-bow":
      return <Sparkles className="h-3.5 w-3.5 text-[#ecd59a]" />;
  }
}

export function AiTempleLabPage() {
  const rendererRef = useRef<AiTempleSceneRendererHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slotFileInputRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [sceneMode, setSceneMode] = useState<
    "v73-dual-halls" | "v72-single-hall" | "v70-temple-complex"
  >("v73-dual-halls");
  const activeSceneSpec =
    sceneMode === "v73-dual-halls"
      ? AI_TEMPLE_DUAL_V73_SCENE_SPEC
      : sceneMode === "v72-single-hall"
        ? AI_TEMPLE_STANDALONE_V72_SCENE_SPEC
        : AI_TEMPLE_LAB_SCENE_SPEC;

  const [paused, setPaused] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [speedMetersPerSec, setSpeedMetersPerSec] = useState(
    AI_TEMPLE_DUAL_V73_SCENE_SPEC.defaultSpeed,
  );
  const [qualityMode, setQualityMode] =
    useState<AiTempleRenderQualityMode>("balanced");
  const [lodEnabled, setLodEnabled] = useState(true);
  const [shadowsEnabled, setShadowsEnabled] = useState(true);
  const [debugCollision, setDebugCollision] = useState(false);
  // 默认开启拖屏同向：鼠标向左/右/上/下拖动时，画面视角同步向左/右/上/下顺滑旋转（与全院360°全景一致）
  const [invertHorizontalDrag, setInvertHorizontalDrag] = useState(true);
  const [invertVerticalDrag, setInvertVerticalDrag] = useState(true);
  const [shanmenSkinMode, setShanmenSkinMode] =
    useState<ShanmenSkinMode>("ai-photo");

  // 默认折叠左右工具抽屉，确保三维视口开阔无遮挡
  const [showPerfPanel, setShowPerfPanel] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);

  const [selectedSlotId, setSelectedSlotId] =
    useState<AiTempleBuildingSlotId>("main-hall");
  const [selectedAssetCategory, setSelectedAssetCategory] = useState<
    AssetMajorCategory | "all"
  >("all");
  const [activeWishText, setActiveWishText] = useState<string>(
    AI_TEMPLE_WISH_PRESETS[0],
  );
  const [customWishInput, setCustomWishInput] = useState<string>("");
  const [interactionFeedback, setInteractionFeedback] = useState<string | null>(
    null,
  );

  const [status, setStatus] = useState<AiTempleRendererStatus>({
    state: "loading",
    progressPct: 0,
    message:
      "正在初始化 V7.3 大雄宝殿与观音殿双建筑空间组合、统一尺度校验、连通广场与连续漫游系统…",
  });
  const [metrics, setMetrics] = useState<AiTempleRenderMetrics | null>(null);
  const [activeNodeId, setActiveNodeId] = useState<string>(
    AI_TEMPLE_DUAL_V73_SCENE_SPEC.pathNodes[0]?.id ?? "",
  );
  const [customGlbFile, setCustomGlbFile] = useState<{
    name: string;
    bytes: ArrayBuffer;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [slotBusy, setSlotBusy] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [slotUrlInput, setSlotUrlInput] = useState("");

  useEffect(() => {
    const prevTitle = document.title;
    document.title =
      sceneMode === "v73-dual-halls"
        ? "云上梵境 V7.3 · 多建筑生成体系与双殿空间组合验证 | AI 寺院建筑实验室"
        : sceneMode === "v72-single-hall"
          ? "云上梵境 V7.2 · 单体大雄宝殿真实几何与内部空间验证 | AI 寺院建筑实验室"
          : "云上梵境 V7.0 · 真实寺院建筑生成与沉浸式空间系统 | AI 寺院建筑实验室";
    return () => {
      document.title = prevTitle;
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, [sceneMode]);

  const showTimedFeedback = useCallback((msg: string) => {
    setInteractionFeedback(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setInteractionFeedback(null);
    }, 3600);
  }, []);

  const handleTogglePause = useCallback(() => {
    setPaused((prev) => !prev);
  }, []);

  const handleSwitchSceneMode = useCallback(
    (nextMode: "v73-dual-halls" | "v72-single-hall" | "v70-temple-complex") => {
      if (nextMode === sceneMode) return;
      const nextSpec =
        nextMode === "v73-dual-halls"
          ? AI_TEMPLE_DUAL_V73_SCENE_SPEC
          : nextMode === "v72-single-hall"
            ? AI_TEMPLE_STANDALONE_V72_SCENE_SPEC
            : AI_TEMPLE_LAB_SCENE_SPEC;
      setSceneMode(nextMode);
      setPaused(false);
      setSpeedMetersPerSec(nextSpec.defaultSpeed);
      setActiveNodeId(nextSpec.pathNodes[0]?.id ?? "");
      setSelectedSlotId(
        nextMode === "v70-temple-complex" ? "shanmen-gate" : "main-hall",
      );
      setSlotUrlInput(
        nextMode === "v70-temple-complex"
          ? "/models/ai-temple-lab/shanmen-gate.glb"
          : "",
      );
      setSlotError(null);
      setStatus({
        state: "loading",
        progressPct: 0,
        message:
          nextMode === "v73-dual-halls"
            ? "正在切换至 V7.3 大雄宝殿与观音殿双建筑空间组合模式…"
            : nextMode === "v72-single-hall"
              ? "正在切换至 V7.2 大雄宝殿单体验证模式…"
              : "正在切换至 V7.0 全寺建筑群漫游模式…",
      });
    },
    [sceneMode],
  );

  const handleResetPose = useCallback(() => {
    setActiveNodeId(activeSceneSpec.pathNodes[0]?.id ?? "");
    rendererRef.current?.resetToInitialPose();
  }, [activeSceneSpec]);

  const handleTravelToNode = useCallback((node: SpatialPathNode) => {
    setActiveNodeId(node.id);
    setPaused(false);
    rendererRef.current?.travelToPathNode(node);
  }, []);

  const handleTriggerInteraction = useCallback(
    (id: AiTempleInteractionId) => {
      const wishToUse = customWishInput.trim() || activeWishText;
      const res = rendererRef.current?.triggerInteraction(id, {
        wishText: wishToUse,
      });
      if (res?.feedback) {
        showTimedFeedback(res.feedback);
      }
      if (id === "make-wish" && customWishInput.trim()) {
        setCustomWishInput("");
      }
    },
    [activeWishText, customWishInput, showTimedFeedback],
  );

  const handleGlbFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".glb") && !lower.endsWith(".gltf")) {
        setImportError(
          `不支持「${file.name}」，请选择外部 AI 工具导出的 .glb 或 .gltf 模型文件。`,
        );
        return;
      }
      if (file.size <= 0) {
        setImportError(`文件「${file.name}」为空（0 字节），无法解析。`);
        return;
      }
      setImportError(null);
      try {
        const bytes = await file.arrayBuffer();
        if (lower.endsWith(".glb") && bytes.byteLength >= 4) {
          const magic = new TextDecoder().decode(bytes.slice(0, 4));
          if (magic !== "glTF") {
            setImportError(
              `文件「${file.name}」不是有效的二进制 GLB（缺少 glTF 文件头）。`,
            );
            return;
          }
        }
        setCustomGlbFile({ name: file.name, bytes });
      } catch {
        setImportError("读取本地模型文件失败，请确认文件完整可读。");
      }
    },
    [],
  );

  const handleSlotFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".glb") && !lower.endsWith(".gltf")) {
        setSlotError(
          `不支持「${file.name}」，请选择外部 AI 工具或建模软件导出的 .glb / .gltf 建筑文件。`,
        );
        return;
      }
      if (file.size <= 0) {
        setSlotError(`文件「${file.name}」为空（0 字节），无法替换。`);
        return;
      }

      setSlotError(null);
      setSlotBusy(true);
      try {
        const bytes = await file.arrayBuffer();
        await rendererRef.current?.replaceSlotWithFile(selectedSlotId, {
          name: file.name,
          bytes,
        });
      } catch (err) {
        setSlotError(
          err instanceof Error
            ? err.message
            : `替换建筑模型「${file.name}」失败。`,
        );
      } finally {
        setSlotBusy(false);
      }
    },
    [selectedSlotId],
  );

  const handleSlotUrlLoad = useCallback(
    async (targetUrl?: string) => {
      const url = (targetUrl ?? slotUrlInput).trim();
      setSlotError(null);
      setSlotBusy(true);
      try {
        await rendererRef.current?.replaceSlotWithUrl(selectedSlotId, url);
      } catch (err) {
        setSlotError(
          err instanceof Error ? err.message : `从 URL 载入模型失败：${url}`,
        );
      } finally {
        setSlotBusy(false);
      }
    },
    [selectedSlotId, slotUrlInput],
  );

  const handleSlotUnload = useCallback(() => {
    setSlotError(null);
    try {
      rendererRef.current?.unloadSlot(selectedSlotId);
    } catch (err) {
      setSlotError(
        err instanceof Error ? err.message : "卸载插槽视觉模型失败。",
      );
    }
  }, [selectedSlotId]);

  const handleSlotRestore = useCallback(async () => {
    setSlotError(null);
    setSlotBusy(true);
    try {
      await rendererRef.current?.restoreSlotPlaceholder(selectedSlotId);
    } catch (err) {
      setSlotError(
        err instanceof Error ? err.message : "恢复插槽基准模型失败。",
      );
    } finally {
      setSlotBusy(false);
    }
  }, [selectedSlotId]);

  const handleSlotSwitchSource = useCallback(
    async (mode: AssetVisualSourceMode) => {
      setSlotError(null);
      setSlotBusy(true);
      try {
        await rendererRef.current?.switchSlotVisualSource(selectedSlotId, mode);
      } catch (err) {
        setSlotError(
          err instanceof Error ? err.message : "切换插槽资产模式失败。",
        );
      } finally {
        setSlotBusy(false);
      }
    },
    [selectedSlotId],
  );

  const handleSlotTransform = useCallback(
    (patch: Partial<BuildingSlotTransform>) => {
      rendererRef.current?.updateSlotTransform(selectedSlotId, patch);
    },
    [selectedSlotId],
  );

  const setVirtualMove = useCallback(
    (forward: number, right: number) => {
      rendererRef.current?.setVirtualMovement({ forward, right, up: 0 });
    },
    [],
  );

  const boundaryNotice = metrics?.boundaryNotice ?? null;
  const activeSlot =
    selectedSlotId === "shanmen-gate"
      ? metrics?.shanmenSlot
      : selectedSlotId === "guanyin-hall"
        ? metrics?.guanyinHallSlot
        : metrics?.mainHallSlot;
  const activeSlotSpec =
    activeSceneSpec.buildingSlots.find(
      (s) => s.slotId === selectedSlotId,
    ) ?? activeSceneSpec.buildingSlots[0];
  const nearby = metrics?.nearbyInteraction ?? null;
  const ritual = metrics?.ritualState;

  return (
    <div className="flex min-h-screen flex-col bg-[#121110] text-[#eee7db]">
      {/* 顶部克制控制栏 */}
      <header className="border-b border-[#d6b67c]/15 bg-[#161412] px-4 py-2 sm:px-6">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs text-[#c8b9a0] transition-colors hover:text-[#f2dfc0] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回主页
            </Link>
            <span
              className="h-3.5 w-px bg-[#d6b67c]/20"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium tracking-wide text-[#f6ecdc] sm:text-base">
                {activeSceneSpec.title}
              </h1>
              <p className="truncate text-[11px] text-[#9e907a]">
                {activeSceneSpec.subtitle}
              </p>
            </div>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-2">
            <div className="flex max-w-full flex-wrap border border-[#d6b67c]/25 bg-[#171411]">
              <button
                type="button"
                onClick={() => handleSwitchSceneMode("v73-dual-halls")}
                className={`px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  sceneMode === "v73-dual-halls"
                    ? "bg-[#2c2419] font-medium text-[#f8e6c2]"
                    : "text-[#a99a83] hover:text-[#eee3d0]"
                }`}
              >
                V7.3 双建筑组合验证
              </button>
              <button
                type="button"
                onClick={() => handleSwitchSceneMode("v72-single-hall")}
                className={`border-l border-t border-[#d6b67c]/20 sm:border-t-0 px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  sceneMode === "v72-single-hall"
                    ? "bg-[#2c2419] font-medium text-[#f8e6c2]"
                    : "text-[#a99a83] hover:text-[#eee3d0]"
                }`}
              >
                V7.2 大雄宝殿单体验证
              </button>
              <button
                type="button"
                onClick={() => handleSwitchSceneMode("v70-temple-complex")}
                className={`border-l border-t border-[#d6b67c]/20 sm:border-t-0 px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                  sceneMode === "v70-temple-complex"
                    ? "bg-[#2c2419] font-medium text-[#f8e6c2]"
                    : "text-[#a99a83] hover:text-[#eee3d0]"
                }`}
              >
                V7.0 全寺建筑群
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetPose}
              className="inline-flex items-center gap-1.5 border border-[#d6b67c]/20 bg-[#1c1916] px-2.5 py-1.5 text-xs text-[#e5d5bc] transition-colors hover:border-[#d6b67c]/45 hover:text-[#fff4df] whitespace-nowrap"
              title="平滑复位到初始视角 (R)"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              复位起点
            </button>

            <button
              type="button"
              onClick={handleTogglePause}
              className="inline-flex items-center gap-1.5 border border-[#d6b67c]/20 bg-[#1c1916] px-2.5 py-1.5 text-xs text-[#e5d5bc] transition-colors hover:border-[#d6b67c]/45 hover:text-[#fff4df] whitespace-nowrap"
              title="暂停或继续漫游控制 (Space)"
            >
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  继续漫游
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  暂停
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowPerfPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                showPerfPanel
                  ? "border-[#d6b67c]/55 bg-[#2a241b] text-[#f5dfb8]"
                  : "border-[#d6b67c]/20 bg-[#1c1916] text-[#c8b9a0] hover:border-[#d6b67c]/45"
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              性能测试面板
            </button>

            <button
              type="button"
              onClick={() => setShowInfoPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                showInfoPanel
                  ? "border-[#d6b67c]/55 bg-[#2a241b] text-[#f5dfb8]"
                  : "border-[#d6b67c]/20 bg-[#1c1916] text-[#c8b9a0] hover:border-[#d6b67c]/45"
              }`}
            >
              <Info className="h-3.5 w-3.5" />
              建筑插槽与工具
            </button>
          </div>
        </div>
      </header>

      {/* 主三维视口区域 */}
      <main className="relative flex-1 overflow-hidden min-h-[540px]">
        <AiTempleSceneRenderer
          ref={rendererRef}
          sceneSpec={activeSceneSpec}
          paused={paused}
          speedMetersPerSec={speedMetersPerSec}
          qualityMode={qualityMode}
          lodEnabled={lodEnabled}
          shadowsEnabled={shadowsEnabled}
          debugCollision={debugCollision}
          invertHorizontalDrag={invertHorizontalDrag}
          invertVerticalDrag={invertVerticalDrag}
          shanmenSkinMode={shanmenSkinMode}
          activeWishText={customWishInput.trim() || activeWishText}
          customGlbFile={customGlbFile}
          onStatusChange={setStatus}
          onMetricsUpdate={setMetrics}
          onPointerLockChange={setPointerLocked}
          onTogglePause={handleTogglePause}
          onInteractionFeedback={showTimedFeedback}
        />

        {/* 左上角轻量所在区域与礼敬状态提示（不遮挡中央画面） */}
        {status.state === "ready" && !showInfoPanel && (
          <div className="pointer-events-none absolute left-3 top-3 z-10 border border-[#d6b67c]/20 bg-[#161412]/88 px-3 py-1.5 text-[11px] text-[#e5d5bc] sm:left-4 sm:top-4">
            <div className="font-medium text-[#f2dfc0]">
              {metrics?.currentZoneLabel ?? activeSceneSpec.zones[0]?.label ?? "大雄宝殿南广场"}
            </div>
            {ritual &&
              (ritual.incenseCount > 0 ||
                ritual.lampLit ||
                ritual.flowerCount > 0 ||
                ritual.wishes.length > 0 ||
                ritual.bowCount > 0) && (
                <div className="mt-0.5 flex flex-wrap gap-2 text-[10px] text-[#b9a990]">
                  {ritual.incenseCount > 0 && <span>香 {ritual.incenseCount}</span>}
                  {ritual.wishes.length > 0 && <span>愿 {ritual.wishes.length}</span>}
                  {ritual.lampLit && <span>明灯已燃</span>}
                  {ritual.flowerCount > 0 && <span>花 {ritual.flowerCount}</span>}
                  {ritual.bowCount > 0 && <span>礼佛 {ritual.bowCount}</span>}
                </div>
              )}
          </div>
        )}

        {/* 加载状态遮罩 */}
        {status.state === "loading" && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#121110]/88 p-6">
            <div className="w-full max-w-md border border-[#d6b67c]/25 bg-[#181512] p-5 text-left">
              <div className="flex items-center justify-between text-xs text-[#d6b67c]">
                <span>
                  {sceneMode === "v73-dual-halls"
                    ? "正在构建 V7.3 大雄宝殿与观音殿双殿空间组合"
                    : sceneMode === "v72-single-hall"
                      ? "正在构建 V7.2 大雄宝殿单体真实结构与室内空间"
                      : "正在构建 V7.0 传统寺院建筑群与空间"}
                </span>
                <span>{status.progressPct}%</span>
              </div>
              <div className="mt-2.5 h-1.5 w-full bg-[#2a2520]">
                <div
                  className="h-full bg-[#d6b67c] transition-all duration-200"
                  style={{ width: `${status.progressPct}%` }}
                />
              </div>
              <p className="mt-3 text-xs text-[#cbbba2]">{status.message}</p>
            </div>
          </div>
        )}

        {/* 错误状态遮罩 */}
        {status.state === "error" && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#121110]/92 p-6">
            <div className="w-full max-w-md border border-[#c96a5b]/40 bg-[#1a1514] p-5">
              <h2 className="text-sm font-medium text-[#f2b5aa]">
                实时 3D 实验渲染初始化失败
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#d9c7bc]">
                {status.message}
              </p>
              <Link
                to="/"
                className="mt-4 inline-flex items-center gap-1.5 border border-[#d6b67c]/30 bg-[#231d18] px-3 py-1.5 text-xs text-[#f2dfc0] hover:border-[#d6b67c]/55"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回主页
              </Link>
            </div>
          </div>
        )}

        {/* 暂停提示条 */}
        {paused && status.state === "ready" && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 border border-[#d6b67c]/35 bg-[#161412]/92 px-3.5 py-1.5 text-xs text-[#f2dfc0]">
            漫游已暂停 — 按 Space 或点击「继续漫游」恢复行走
          </div>
        )}

        {/* 空间交互反馈提示 */}
        {interactionFeedback && status.state === "ready" && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 border border-[#d6b67c]/50 bg-[#1c1813]/95 px-4 py-1.5 text-xs text-[#f6e4c1] shadow">
            {interactionFeedback}
          </div>
        )}

        {/* 边界与碰撞提示 */}
        {boundaryNotice && status.state === "ready" && (
          <div className="pointer-events-none absolute bottom-20 left-1/2 z-10 -translate-x-1/2 border border-[#d6b67c]/35 bg-[#161412]/92 px-3.5 py-1.5 text-xs text-[#f0dab4] whitespace-nowrap">
            {boundaryNotice}
          </div>
        )}

        {/* 近距离空间交互情境提示（点灯 / 供花 / 上香 / 祈愿 / 礼佛） */}
        {nearby && status.state === "ready" && !paused && (
          <div className="absolute bottom-4 left-1/2 z-10 w-[min(92vw,420px)] -translate-x-1/2 border border-[#d6b67c]/45 bg-[#171411]/95 px-3.5 py-2.5 text-xs shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium text-[#f5e1bc]">
                  {getInteractionIcon(nearby.anchor.id)}
                  <span className="truncate">{nearby.anchor.title}</span>
                  <span className="font-mono text-[10px] text-[#9e907a]">
                    ({nearby.distanceMeters.toFixed(1)}m)
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#bba98f]">
                  {nearby.anchor.hintText}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleTriggerInteraction(nearby.anchor.id)}
                className="shrink-0 border border-[#d6b67c]/65 bg-[#2d2418] px-3 py-1.5 text-xs font-medium text-[#f8e7c4] transition-colors hover:bg-[#3a2e1f] whitespace-nowrap"
              >
                [E] {nearby.anchor.actionLabel}
              </button>
            </div>

            {nearby.anchor.id === "make-wish" && (
              <div className="mt-2 space-y-1.5 border-t border-[#d6b67c]/15 pt-2">
                <div className="flex flex-wrap gap-1">
                  {AI_TEMPLE_WISH_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setActiveWishText(preset);
                        setCustomWishInput("");
                      }}
                      className={`border px-1.5 py-0.5 text-[10px] ${
                        activeWishText === preset && !customWishInput
                          ? "border-[#d6b67c]/60 bg-[#2b2217] text-[#f5dfb8]"
                          : "border-[#d6b67c]/20 bg-[#1a1714] text-[#b4a48d]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={24}
                  value={customWishInput}
                  onChange={(e) => setCustomWishInput(e.target.value)}
                  placeholder="也可输入简短心愿再按 [E] 或按钮挂牌…"
                  className="w-full border border-[#d6b67c]/20 bg-[#12100e] px-2 py-1 text-[11px] text-[#eee3d0] outline-none focus:border-[#d6b67c]/55"
                />
              </div>
            )}
          </div>
        )}

        {/* 左侧可折叠：漫游控制、AI皮肤与双建筑插槽（默认折叠保持视口开阔） */}
        {showInfoPanel && (
          <aside className="absolute left-3 top-3 z-10 max-h-[calc(100%-1.5rem)] w-80 overflow-y-auto border border-[#d6b67c]/25 bg-[#161412]/95 p-4 text-xs text-[#dfd4c3] shadow-lg sm:left-4 sm:top-4">
            <div className="flex items-center justify-between border-b border-[#d6b67c]/15 pb-2.5">
              <span className="font-medium text-[#f3e5cc]">
                漫游工具、建筑插槽与控制设置
              </span>
              <button
                type="button"
                onClick={() => setShowInfoPanel(false)}
                className="text-[11px] text-[#aa9b84] hover:text-[#f2dfc0]"
              >
                收起
              </button>
            </div>

            {/* 步行速度 */}
            <div className="mt-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#c5b69f]">步行速度</span>
                <span className="font-mono text-[#f2dfc0]">
                  {speedMetersPerSec.toFixed(1)} m/s
                </span>
              </div>
              <input
                type="range"
                min={activeSceneSpec.minSpeed}
                max={activeSceneSpec.maxSpeed}
                step={0.1}
                value={speedMetersPerSec}
                onChange={(e) => setSpeedMetersPerSec(Number(e.target.value))}
                className="w-full accent-[#d6b67c]"
              />
            </div>

            {/* 控制选项 */}
            <div className="mt-4 space-y-2 border-t border-[#d6b67c]/12 pt-3">
              <button
                type="button"
                onClick={() =>
                  pointerLocked
                    ? rendererRef.current?.exitPointerLock()
                    : rendererRef.current?.requestPointerLock()
                }
                className="flex w-full items-center justify-between border border-[#d6b67c]/20 bg-[#1d1a16] px-2.5 py-2 text-left text-xs hover:border-[#d6b67c]/45"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#d6b67c]" />
                  {pointerLocked ? "退出锁定视角 (ESC)" : "锁定鼠标沉浸转向"}
                </span>
                <span className="text-[11px] text-[#a79880]">
                  {pointerLocked ? "已锁定" : "拖拽转向"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !(invertHorizontalDrag && invertVerticalDrag);
                  setInvertHorizontalDrag(next);
                  setInvertVerticalDrag(next);
                }}
                className="flex w-full items-center justify-between border border-[#d6b67c]/20 bg-[#1d1a16] px-2.5 py-2 text-left text-xs hover:border-[#d6b67c]/45"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-[#d6b67c]" />
                  鼠标拖拽转向习惯
                </span>
                <span className="text-[11px] text-[#e8d5b5]">
                  {invertHorizontalDrag && invertVerticalDrag
                    ? "自然同向（拖拽即转向）"
                    : "第一人称（反向推镜）"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDebugCollision((v) => !v)}
                className="flex w-full items-center justify-between border border-[#d6b67c]/20 bg-[#1d1a16] px-2.5 py-2 text-left text-xs hover:border-[#d6b67c]/45"
              >
                <span className="inline-flex items-center gap-1.5">
                  {debugCollision ? (
                    <Eye className="h-3.5 w-3.5 text-[#d6b67c]" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-[#9d8e77]" />
                  )}
                  碰撞代理网格可视化
                </span>
                <span className="text-[11px] text-[#e8d5b5]">
                  {debugCollision ? "显示" : "隐藏"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowTouchPad((v) => !v)}
                className="flex w-full items-center justify-between border border-[#d6b67c]/20 bg-[#1d1a16] px-2.5 py-2 text-left text-xs hover:border-[#d6b67c]/45"
              >
                <span>虚拟方向按键（移动端测试）</span>
                <span className="text-[11px] text-[#e8d5b5]">
                  {showTouchPad ? "开启" : "关闭"}
                </span>
              </button>
            </div>

            {/* V5.2 山门 AI 实景皮肤映射对比验证（仅全寺模式） */}
            {sceneMode === "v70-temple-complex" && (
              <div className="mt-4 border-t border-[#d6b67c]/20 pt-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#f2dfc0]">
                    <Palette className="h-3.5 w-3.5 text-[#d6b67c]" />
                    山门实景皮肤对比验证
                  </span>
                  <span
                    className={`border px-1.5 py-0.5 text-[10px] ${
                      metrics?.shanmenSkinState === "ready"
                        ? "border-[#6fa874]/45 bg-[#1b291d] text-[#a7dfb0]"
                        : metrics?.shanmenSkinState === "error"
                          ? "border-[#c96a5b]/50 bg-[#2a1917] text-[#f2b5aa]"
                          : "border-[#d6b67c]/35 bg-[#241f18] text-[#e8d5b5]"
                    }`}
                  >
                    {metrics?.shanmenSkinState === "ready"
                      ? "AI 实景已生效"
                      : metrics?.shanmenSkinState === "procedural"
                        ? "程序化基准"
                        : metrics?.shanmenSkinState === "error"
                          ? "贴图回退"
                          : "贴图构建中"}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShanmenSkinMode("ai-photo")}
                    className={`border px-2 py-1.5 text-[11px] transition-colors ${
                      shanmenSkinMode === "ai-photo"
                        ? "border-[#d6b67c]/65 bg-[#2b241a] text-[#f6e4c1]"
                        : "border-[#d6b67c]/20 bg-[#1a1714] text-[#a89982] hover:border-[#d6b67c]/45"
                    }`}
                  >
                    AI 实景皮肤 PBR
                  </button>
                  <button
                    type="button"
                    onClick={() => setShanmenSkinMode("procedural")}
                    className={`border px-2 py-1.5 text-[11px] transition-colors ${
                      shanmenSkinMode === "procedural"
                        ? "border-[#d6b67c]/65 bg-[#2b241a] text-[#f6e4c1]"
                        : "border-[#d6b67c]/20 bg-[#1a1714] text-[#a89982] hover:border-[#d6b67c]/45"
                    }`}
                  >
                    原始程序化基准
                  </button>
                </div>
              </div>
            )}

            {/* V7.2 大雄宝殿参数体系与结构协调性校验 */}
            {metrics?.mainHallValidation && (
              <div className="mt-4 border-t border-[#d6b67c]/20 pt-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#f2dfc0]">
                    <Building2 className="h-3.5 w-3.5 text-[#d6b67c]" />
                    大雄宝殿参数体系与结构校验
                  </span>
                  <span
                    className={`border px-1.5 py-0.5 text-[10px] ${
                      metrics.mainHallValidation.valid
                        ? "border-[#6fa874]/45 bg-[#1b291d] text-[#a7dfb0]"
                        : "border-[#c96a5b]/50 bg-[#2a1917] text-[#f2b5aa]"
                    }`}
                  >
                    {metrics.mainHallValidation.valid
                      ? `${metrics.mainHallValidation.checks.length} 项全通过`
                      : "存在协调告警"}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-[#cbbba2]">
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    开间/面阔：{metrics.mainHallValidation.dimensions.spanWidth.toFixed(2)}m
                  </div>
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    进深/廊深：{metrics.mainHallValidation.dimensions.spanDepth.toFixed(2)} +{" "}
                    {metrics.mainHallValidation.dimensions.porchDepth.toFixed(2)}m
                  </div>
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    墙厚/屋面坡度：{metrics.mainHallValidation.dimensions.wallThickness.toFixed(2)}m ·{" "}
                    {metrics.mainHallValidation.dimensions.roofSlopeDeg}°
                  </div>
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    中门/室内净高：{metrics.mainHallValidation.dimensions.doorwayWidth.toFixed(1)}×
                    {metrics.mainHallValidation.dimensions.doorwayHeight.toFixed(2)}m /{" "}
                    {metrics.mainHallValidation.dimensions.interiorClearHeight.toFixed(2)}m
                  </div>
                </div>

                <details className="mt-1.5 text-[10px] text-[#a89982]">
                  <summary className="cursor-pointer text-[#cbbba2] hover:text-[#f2dfc0]">
                    查看 {metrics.mainHallValidation.checks.length} 项协同规则校验明细
                  </summary>
                  <div className="mt-1.5 space-y-1">
                    {metrics.mainHallValidation.checks.map((c) => (
                      <div
                        key={c.id}
                        className="border border-[#d6b67c]/12 bg-[#171411] px-2 py-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[#e6d5b7]">{c.label}</span>
                          <span
                            className={`font-mono ${
                              c.passed ? "text-[#a7dfb0]" : "text-[#f2b5aa]"
                            }`}
                          >
                            {c.passed ? "通过" : "异常"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[#9e907a]">{c.detail}</div>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}

            {/* V7.3 观音殿参数体系与结构协调性校验 */}
            {metrics?.guanyinHallValidation && (
              <div className="mt-4 border-t border-[#d6b67c]/20 pt-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#f2dfc0]">
                    <Building2 className="h-3.5 w-3.5 text-[#d6b67c]" />
                    观音殿参数体系与结构校验
                  </span>
                  <span
                    className={`border px-1.5 py-0.5 text-[10px] ${
                      metrics.guanyinHallValidation.valid
                        ? "border-[#6fa874]/45 bg-[#1b291d] text-[#a7dfb0]"
                        : "border-[#c96a5b]/50 bg-[#2a1917] text-[#f2b5aa]"
                    }`}
                  >
                    {metrics.guanyinHallValidation.valid
                      ? `${metrics.guanyinHallValidation.checks.length} 项全通过`
                      : "存在协调告警"}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-[#cbbba2]">
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    开间/面阔：{metrics.guanyinHallValidation.dimensions.spanWidth.toFixed(2)}m
                  </div>
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    进深/廊深：{metrics.guanyinHallValidation.dimensions.spanDepth.toFixed(2)} +{" "}
                    {metrics.guanyinHallValidation.dimensions.porchDepth.toFixed(2)}m
                  </div>
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    墙厚/屋面坡度：{metrics.guanyinHallValidation.dimensions.wallThickness.toFixed(2)}m ·{" "}
                    {metrics.guanyinHallValidation.dimensions.roofSlopeDeg}°
                  </div>
                  <div className="border border-[#d6b67c]/12 bg-[#1a1714] px-2 py-1">
                    中门/室内净高：{metrics.guanyinHallValidation.dimensions.doorwayWidth.toFixed(1)}×
                    {metrics.guanyinHallValidation.dimensions.doorwayHeight.toFixed(2)}m /{" "}
                    {metrics.guanyinHallValidation.dimensions.interiorClearHeight.toFixed(2)}m
                  </div>
                </div>

                <details className="mt-1.5 text-[10px] text-[#a89982]">
                  <summary className="cursor-pointer text-[#cbbba2] hover:text-[#f2dfc0]">
                    查看 {metrics.guanyinHallValidation.checks.length} 项观音殿规则校验明细
                  </summary>
                  <div className="mt-1.5 space-y-1">
                    {metrics.guanyinHallValidation.checks.map((c) => (
                      <div
                        key={c.id}
                        className="border border-[#d6b67c]/12 bg-[#171411] px-2 py-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[#e6d5b7]">{c.label}</span>
                          <span
                            className={`font-mono ${
                              c.passed ? "text-[#a7dfb0]" : "text-[#f2b5aa]"
                            }`}
                          >
                            {c.passed ? "通过" : "异常"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[#9e907a]">{c.detail}</div>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}

            {/* V6.0/V7.2/V7.3 建筑插槽替换系统 */}
            <div className="mt-4 border-t border-[#d6b67c]/20 pt-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#f2dfc0]">
                  <Building2 className="h-3.5 w-3.5 text-[#d6b67c]" />
                  高精度建筑替换插槽
                </span>
                <span className="border border-[#d6b67c]/35 bg-[#241f18] px-1.5 py-0.5 text-[10px] text-[#ebd2a2]">
                  {activeSlot?.status === "external-glb"
                    ? "外部高精 GLB"
                    : activeSlot?.isFallbackVisual ||
                        activeSlot?.status === "procedural-fallback"
                      ? "程序化基准"
                      : activeSlot?.status === "unloaded"
                        ? "视觉已卸载"
                        : "实体/占位基准"}
                </span>
              </div>

              <div
                className={`mt-2 grid gap-1.5 ${
                  activeSceneSpec.buildingSlots.length > 1
                    ? "grid-cols-2"
                    : "grid-cols-1"
                }`}
              >
                {activeSceneSpec.buildingSlots.map((slotItem) => (
                  <button
                    key={slotItem.slotId}
                    type="button"
                    onClick={() => {
                      setSelectedSlotId(slotItem.slotId);
                      setSlotError(null);
                      setSlotUrlInput(
                        slotItem.slotId === "shanmen-gate"
                          ? "/models/ai-temple-lab/shanmen-gate.glb"
                          : "",
                      );
                    }}
                    className={`border px-2 py-1.5 text-[11px] transition-colors ${
                      selectedSlotId === slotItem.slotId
                        ? "border-[#d6b67c]/65 bg-[#2b241a] text-[#f6e4c1]"
                        : "border-[#d6b67c]/20 bg-[#1a1714] text-[#a89982] hover:border-[#d6b67c]/45"
                    }`}
                  >
                    {slotItem.slotId === "shanmen-gate"
                      ? "山门插槽"
                      : slotItem.slotId === "guanyin-hall"
                        ? "观音殿插槽"
                        : "大雄宝殿插槽"}
                  </button>
                ))}
              </div>

              <p className="mt-1.5 text-[11px] leading-relaxed text-[#a89982]">
                {activeSlotSpec.placeholderNote}
              </p>

              {/* V6.3 视觉来源切换与失败自动回退验证 */}
              <div className="mt-2 border border-[#d6b67c]/15 bg-[#171411] p-2">
                <div className="text-[10px] text-[#cbbba2]">
                  模型来源切换与安全回退验证（不改碰撞与路线）
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    disabled={slotBusy || status.state !== "ready"}
                    onClick={() => void handleSlotSwitchSource("glb")}
                    className={`border px-1.5 py-1 text-[10px] transition-colors disabled:opacity-45 ${
                      activeSlot?.visualSourceMode === "glb" &&
                      !activeSlot?.isFallbackVisual
                        ? "border-[#d6b67c]/65 bg-[#2b241a] text-[#f6e4c1]"
                        : "border-[#d6b67c]/20 bg-[#1d1915] text-[#b4a58e]"
                    }`}
                  >
                    {selectedSlotId === "shanmen-gate" ? "shanmen.glb" : "恢复基准"}
                  </button>
                  <button
                    type="button"
                    disabled={slotBusy || status.state !== "ready"}
                    onClick={() =>
                      void handleSlotSwitchSource("procedural-fallback")
                    }
                    className={`border px-1.5 py-1 text-[10px] transition-colors disabled:opacity-45 ${
                      activeSlot?.visualSourceMode === "procedural-fallback"
                        ? "border-[#d6b67c]/65 bg-[#2b241a] text-[#f6e4c1]"
                        : "border-[#d6b67c]/20 bg-[#1d1915] text-[#b4a58e]"
                    }`}
                  >
                    程序化回退
                  </button>
                  <button
                    type="button"
                    disabled={slotBusy || status.state !== "ready"}
                    onClick={() =>
                      void handleSlotSwitchSource("simulated-error-fallback")
                    }
                    className={`border px-1.5 py-1 text-[10px] transition-colors disabled:opacity-45 ${
                      activeSlot?.visualSourceMode === "simulated-error-fallback"
                        ? "border-[#c98b5b]/70 bg-[#2a1f16] text-[#f4d4b0]"
                        : "border-[#d6b67c]/20 bg-[#1d1915] text-[#b4a58e]"
                    }`}
                    title="模拟外部 GLB 地址 404 失败并验证自动程序化安全回退"
                  >
                    失败回退测
                  </button>
                </div>
              </div>

              <input
                ref={slotFileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleSlotFileSelect}
                className="hidden"
              />

              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={slotBusy || status.state !== "ready"}
                  onClick={() => slotFileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1 border border-[#d6b67c]/45 bg-[#272118] px-2 py-1.5 text-[11px] text-[#f5dfb8] hover:border-[#d6b67c]/75 disabled:opacity-50"
                >
                  <Upload className="h-3 w-3" />
                  替换外部 GLB
                </button>
                <button
                  type="button"
                  disabled={
                    slotBusy ||
                    status.state !== "ready" ||
                    activeSlot?.status === "unloaded"
                  }
                  onClick={handleSlotUnload}
                  className="inline-flex items-center justify-center gap-1 border border-[#c96a5b]/35 bg-[#231917] px-2 py-1.5 text-[11px] text-[#f0b4a9] hover:border-[#c96a5b]/65 disabled:opacity-45"
                >
                  <Trash2 className="h-3 w-3" />
                  卸载外壳模型
                </button>
              </div>

              <button
                type="button"
                disabled={slotBusy || status.state !== "ready"}
                onClick={handleSlotRestore}
                className="mt-1.5 flex w-full items-center justify-center gap-1.5 border border-[#d6b67c]/25 bg-[#1c1915] px-2.5 py-1.5 text-[11px] text-[#e2d1b6] hover:border-[#d6b67c]/55 disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" />
                恢复并重载当前插槽默认资产
              </button>

              <div className="mt-2 flex items-center gap-1.5">
                <input
                  type="text"
                  value={slotUrlInput}
                  onChange={(e) => setSlotUrlInput(e.target.value)}
                  placeholder="输入 .glb / .gltf 模型路径或 URL"
                  className="min-w-0 flex-1 border border-[#d6b67c]/20 bg-[#12100e] px-2 py-1 text-[11px] text-[#e8dcc6] outline-none focus:border-[#d6b67c]/55"
                />
                <button
                  type="button"
                  disabled={slotBusy || status.state !== "ready"}
                  onClick={() => void handleSlotUrlLoad()}
                  className="shrink-0 border border-[#d6b67c]/30 bg-[#221d16] px-2 py-1 text-[11px] text-[#ebd5b0] hover:border-[#d6b67c]/60 disabled:opacity-50"
                >
                  URL 载入
                </button>
              </div>

              {slotError && (
                <div className="mt-2 border border-[#c96a5b]/45 bg-[#271816] px-2.5 py-1.5 text-[11px] text-[#f2b5aa]">
                  {slotError}
                </div>
              )}

              {activeSlot && (
                <div className="mt-2 space-y-1 border border-[#d6b67c]/15 bg-[#1a1714] p-2 text-[10px] text-[#cfc2ab]">
                  <div className="truncate text-[#ead8b9]" title={activeSlot.sourceLabel}>
                    当前：{activeSlot.sourceLabel}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9e907a]">资产性质 / 缓存</span>
                    <span className="font-mono text-[#e5d2b0]">
                      {activeSlot.status === "external-glb"
                        ? "真实外部 GLB"
                        : activeSlot.isFallbackVisual
                          ? "程序化回退"
                          : "占位验证资产"}
                      {activeSlot.reusedFromCache ? " · 缓存复用" : ""}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9e907a]">网格 / 三角面 / 材质</span>
                    <span className="font-mono">
                      {activeSlot.inspection.meshCount}m /{" "}
                      {formatNumber(activeSlot.inspection.triangles)} tris /{" "}
                      {activeSlot.inspection.materialCount} mats
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9e907a]">世界包围尺幅</span>
                    <span className="font-mono">
                      {activeSlot.worldBounds.width}×{activeSlot.worldBounds.height}×
                      {activeSlot.worldBounds.depth}m (minY {activeSlot.worldBounds.minY}m)
                    </span>
                  </div>
                  {activeSlot.materialDiagnostic && (
                    <div className="flex justify-between">
                      <span className="text-[#9e907a]">PBR 贴图 / 材质检查</span>
                      <span
                        className={`font-mono ${
                          activeSlot.materialDiagnostic.overallHealth === "healthy"
                            ? "text-[#a7dfb0]"
                            : activeSlot.materialDiagnostic.overallHealth === "issues"
                              ? "text-[#f2b5aa]"
                              : "text-[#e9c88a]"
                        }`}
                      >
                        {activeSlot.materialDiagnostic.textureCount} tex ·{" "}
                        {activeSlot.materialDiagnostic.overallHealth === "healthy"
                          ? "正常"
                          : activeSlot.materialDiagnostic.overallHealth === "issues"
                            ? "异常告警"
                            : "存在提示"}
                      </span>
                    </div>
                  )}
                  {activeSlot.normalizationReport && (
                    <div className="flex justify-between">
                      <span className="text-[#9e907a]">落地对齐与偏差</span>
                      <span className="font-mono text-[#d9cbb3]">
                        ΔY={activeSlot.normalizationReport.groundingDeltaY}m
                        {activeSlot.normalizationReport.isFloating
                          ? " (悬空)"
                          : activeSlot.normalizationReport.isSinking
                            ? " (沉地)"
                            : " (贴地正常)"}
                      </span>
                    </div>
                  )}
                  {activeSlot.adaptationReport && (
                    <div className="mt-1 space-y-1 border-t border-[#d6b67c]/15 pt-1">
                      <div className="flex justify-between">
                        <span className="text-[#9e907a]">楼梯与通行代理</span>
                        <span className="font-mono text-[#a7dfb0]">
                          {activeSlot.adaptationReport.hasStairs
                            ? `已重建斜坡 (${activeSlot.adaptationReport.stairMinY}→${activeSlot.adaptationReport.stairMaxY}m)`
                            : `平面直连 (${activeSlot.adaptationReport.walkableProxyTriangles} tris)`}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9e907a]">内外空间关联</span>
                        <span
                          className={`font-mono ${
                            activeSlot.adaptationReport.interiorStatus === "closed-exterior"
                              ? "text-[#e9c88a]"
                              : "text-[#a7dfb0]"
                          }`}
                        >
                          {activeSlot.adaptationReport.interiorStatus === "open-interior"
                            ? "含可入内部空间"
                            : activeSlot.adaptationReport.interiorStatus === "open-pass-through"
                              ? "前后贯通门洞"
                              : "闭合外观体（禁穿入）"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9e907a]">动态碰撞体适配</span>
                        <span className="font-mono text-[#d9cbb3]">
                          屏蔽旧 {activeSlot.adaptationReport.suppressedColliderIds.length} 项 · 新增{" "}
                          {activeSlot.adaptationReport.generatedColliderCount} 项
                        </span>
                      </div>
                      <p className="leading-relaxed text-[#cbbba2]">
                        {activeSlot.adaptationReport.summary}
                      </p>
                      {selectedSlotId === "main-hall" &&
                        activeSlot.status === "external-glb" && (
                          <button
                            type="button"
                            onClick={() =>
                              rendererRef.current?.setHideOriginalSanctuaryForExternal(
                                !(metrics?.hideOriginalSanctuaryForExternal ?? true),
                              )
                            }
                            className="mt-1 flex w-full items-center justify-between border border-[#d6b67c]/25 bg-[#161310] px-2 py-1 text-[10px] text-[#e5d2b0] hover:border-[#d6b67c]/55"
                          >
                            <span>原大殿内坛（佛像/供案/金砖）</span>
                            <span className="font-mono">
                              {(metrics?.hideOriginalSanctuaryForExternal ?? true)
                                ? "已隐藏（防错位）"
                                : "临时对照显示"}
                            </span>
                          </button>
                        )}
                    </div>
                  )}
                  {(activeSlot.materialDiagnostic?.warnings.length ||
                    activeSlot.normalizationReport?.warnings.length ||
                    activeSlot.adaptationReport?.warnings.length) ? (
                    <div className="border-t border-[#d6b67c]/15 pt-1 text-[10px] leading-relaxed text-[#e9c88a]">
                      {[
                        ...(activeSlot.adaptationReport?.warnings ?? []),
                        ...(activeSlot.normalizationReport?.warnings ?? []),
                        ...(activeSlot.materialDiagnostic?.warnings ?? []),
                      ]
                        .slice(0, 3)
                        .map((w, idx) => (
                          <div key={`${idx}-${w.slice(0, 12)}`}>• {w}</div>
                        ))}
                    </div>
                  ) : null}
                  {activeSlot.errorMessage && (
                    <div className="border-t border-[#c96a5b]/25 pt-1 text-[10px] text-[#f0b4a9]">
                      异常记录（已启用保护回退）：{activeSlot.errorMessage}
                    </div>
                  )}
                </div>
              )}

              {activeSlot && activeSlot.status !== "unloaded" && (
                <div className="mt-2 space-y-2 border border-[#d6b67c]/12 bg-[#171411] p-2 text-[11px]">
                  <div className="flex items-center justify-between gap-1 text-[10px] text-[#cbbba2]">
                    <span>尺度模式与定位校准</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleSlotTransform({
                            groundToZero: !activeSlot.transform.groundToZero,
                          })
                        }
                        className="border border-[#d6b67c]/25 bg-[#201c16] px-1.5 py-0.5 text-[10px] text-[#d9c7a8]"
                      >
                        {activeSlot.transform.groundToZero ? "自动贴地" : "原始Y"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSlotTransform({
                            fitMode:
                              activeSlot.transform.fitMode === "auto-fit-footprint"
                                ? "real-scale"
                                : "auto-fit-footprint",
                          })
                        }
                        className="border border-[#d6b67c]/30 bg-[#231e17] px-1.5 py-0.5 text-[10px] text-[#ecd8b4]"
                      >
                        {activeSlot.transform.fitMode === "auto-fit-footprint"
                          ? "自动匹配足迹"
                          : "1:1 真实米制"}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-[#a89982]">
                      <span>缩放系数</span>
                      <span className="font-mono text-[#e5d2b0]">
                        {activeSlot.transform.scale.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.2}
                      step={0.02}
                      value={activeSlot.transform.scale}
                      onChange={(e) =>
                        handleSlotTransform({ scale: Number(e.target.value) })
                      }
                      className="w-full accent-[#d6b67c]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[10px] text-[#a89982]">
                      <span>朝向旋转 Y 轴</span>
                      <span className="font-mono text-[#e5d2b0]">
                        {activeSlot.transform.rotationYDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={activeSlot.transform.rotationYDeg}
                      onChange={(e) =>
                        handleSlotTransform({ rotationYDeg: Number(e.target.value) })
                      }
                      className="w-full accent-[#d6b67c]"
                    />
                    <div className="mt-1 grid grid-cols-4 gap-1 text-[10px]">
                      {([-90, 0, 90, 180] as const).map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => handleSlotTransform({ rotationYDeg: deg })}
                          className={`border py-0.5 font-mono ${
                            activeSlot.transform.rotationYDeg === deg
                              ? "border-[#d6b67c]/60 bg-[#2b241a] text-[#f5dfb8]"
                              : "border-[#d6b67c]/20 bg-[#1a1714] text-[#a89982]"
                          }`}
                        >
                          {deg > 0 ? `+${deg}°` : `${deg}°`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1 border-t border-[#d6b67c]/12 pt-1.5">
                    <div className="flex items-center justify-between text-[10px] text-[#a89982]">
                      <span>位置微调偏移 (X / Y / Z)</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleSlotTransform({ positionOffset: [0, 0, 0] })
                        }
                        className="text-[10px] text-[#d6b67c] hover:underline"
                      >
                        归零偏移
                      </button>
                    </div>
                    {(
                      [
                        [0, "X 东西", -6, 6],
                        [1, "Y 高度", -2, 2],
                        [2, "Z 南北", -6, 6],
                      ] as const
                    ).map(([axisIdx, axisLabel, minVal, maxVal]) => (
                      <div key={axisLabel} className="flex items-center gap-2 text-[10px]">
                        <span className="w-11 shrink-0 text-[#9e907a]">{axisLabel}</span>
                        <input
                          type="range"
                          min={minVal}
                          max={maxVal}
                          step={0.05}
                          value={activeSlot.transform.positionOffset[axisIdx]}
                          onChange={(e) => {
                            const nextOffset: [number, number, number] = [
                              ...activeSlot.transform.positionOffset,
                            ];
                            nextOffset[axisIdx] = Number(e.target.value);
                            handleSlotTransform({ positionOffset: nextOffset });
                          }}
                          className="min-w-0 flex-1 accent-[#d6b67c]"
                        />
                        <span className="w-11 shrink-0 text-right font-mono text-[#e5d2b0]">
                          {activeSlot.transform.positionOffset[axisIdx].toFixed(2)}m
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <details className="mt-2 text-[10px] text-[#9e907a]">
                <summary className="cursor-pointer text-[#cbbba2] hover:text-[#ebd5b0]">
                  查看接入规范（{activeSlotSpec.targetFootprint.width}×
                  {activeSlotSpec.targetFootprint.height}×
                  {activeSlotSpec.targetFootprint.depth}m）
                </summary>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                  {activeSlotSpec.requiredArchitecturalDetails.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </details>
            </div>

            {/* V6.3 寺院建筑资产注册表与 6 阶段替换诊断 */}
            {metrics && metrics.assetRegistryDiagnostics.length > 0 && (
              <div className="mt-4 border-t border-[#d6b67c]/15 pt-3">
                <details>
                  <summary className="cursor-pointer text-[11px] font-medium text-[#e5d2b0] hover:text-[#fff1d4]">
                    建筑资产注册表与替换诊断（{metrics.assetRegistryDiagnostics.length} 项）
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(
                      [
                        ["all", "全部"],
                        ["main-building", "主建筑"],
                        ["structural-component", "构件"],
                        ["cloister-connector", "回廊"],
                        ["environment", "环境"],
                      ] as const
                    ).map(([catKey, catLabel]) => (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => setSelectedAssetCategory(catKey)}
                        className={`border px-1.5 py-0.5 text-[10px] ${
                          selectedAssetCategory === catKey
                            ? "border-[#d6b67c]/65 bg-[#2b241a] text-[#f5dfb8]"
                            : "border-[#d6b67c]/20 bg-[#181512] text-[#a79880]"
                        }`}
                      >
                        {catLabel}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-0.5 text-[10px]">
                    {metrics.assetRegistryDiagnostics
                      .filter(
                        (item) =>
                          selectedAssetCategory === "all" ||
                          item.category === selectedAssetCategory,
                      )
                      .map((item) => (
                        <div
                          key={item.id}
                          className="border border-[#d6b67c]/15 bg-[#191613] p-2"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate font-medium text-[#eedbc0]">
                              {item.name}
                            </span>
                            <span
                              className={`shrink-0 border px-1 py-0.5 text-[9px] ${
                                item.activeSourceNature === "external-real-glb"
                                  ? "border-[#6fa874]/50 bg-[#1a271c] text-[#a7dfb0]"
                                  : item.isFallbackActive
                                    ? "border-[#d99b52]/50 bg-[#2a2015] text-[#f2ca94]"
                                    : item.activeSourceNature === "placeholder-glb"
                                      ? "border-[#d6b67c]/40 bg-[#252017] text-[#e8d5b5]"
                                      : "border-[#7d8894]/40 bg-[#1a1d20] text-[#b8c4d0]"
                              }`}
                            >
                              {item.activeSourceNature === "external-real-glb"
                                ? "外部高精GLB"
                                : item.isFallbackActive
                                  ? "程序化回退"
                                  : item.activeSourceNature === "placeholder-glb"
                                    ? "占位GLB"
                                    : "程序化基准"}
                            </span>
                          </div>
                          <div className="mt-1 flex justify-between text-[#9e907a]">
                            <span>
                              {getRegistryCategoryLabel(item.category)} ·{" "}
                              {getRegistrySubcategoryLabel(item.subcategory)}
                            </span>
                            <span className="font-mono text-[#cbbba2]">
                              {item.assetVersion}
                            </span>
                          </div>
                          <div className="mt-0.5 flex justify-between text-[#a89982]">
                            <span className="truncate pr-2">
                              {item.activeFilePath ?? "procedural://inline"}
                            </span>
                            <span className="shrink-0 font-mono">
                              {item.worldBounds.width}×{item.worldBounds.height}×
                              {item.worldBounds.depth}m
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </details>

                <details className="mt-2">
                  <summary className="cursor-pointer text-[10px] text-[#cbbba2] hover:text-[#f2dfc0]">
                    查看 6 阶段真实建筑分批替换规划
                  </summary>
                  <div className="mt-1.5 space-y-1 text-[10px] text-[#a89982]">
                    {metrics.assetRolloutPlan.map((p) => (
                      <div
                        key={p.phase}
                        className="border border-[#d6b67c]/12 bg-[#171411] px-2 py-1.5"
                      >
                        <div className="flex justify-between text-[#e5d2b0]">
                          <span>{p.title}</span>
                          <span className="font-mono text-[9px]">
                            {p.status === "verified-pipeline"
                              ? "已验证"
                              : p.status === "scaffolded"
                                ? "已建接口"
                                : "规划中"}
                          </span>
                        </div>
                        <p className="mt-0.5 leading-relaxed text-[#9e907a]">
                          {p.notes}
                        </p>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}

            {/* 庭院辅助点景实测位 */}
            <div className="mt-4 border-t border-[#d6b67c]/12 pt-3">
              <div className="text-[11px] font-medium text-[#e5d2b0]">
                前院辅助点景实测位（.glb / .gltf）
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#a89982]">
                可在前院东侧空位（x=3.65, z=2.0）置入外部单体建筑或造像模型同台对比。
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={handleGlbFileSelect}
                className="hidden"
              />
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#d6b67c]/35 bg-[#252019] px-2.5 py-1.5 text-xs text-[#f2dfc0] hover:border-[#d6b67c]/65"
                >
                  <Upload className="h-3.5 w-3.5" />
                  导入实测 .glb / .gltf
                </button>
                {customGlbFile && (
                  <button
                    type="button"
                    onClick={() => setCustomGlbFile(null)}
                    className="inline-flex items-center justify-center border border-[#c96a5b]/35 bg-[#241918] p-1.5 text-[#f0b4a9] hover:border-[#c96a5b]/65"
                    title="移除外部导入模型"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {customGlbFile && (
                <div className="mt-2 border border-[#d6b67c]/20 bg-[#1c1915] px-2.5 py-1.5 text-[11px] text-[#dfd1ba]">
                  <div>已载入：{customGlbFile.name}</div>
                  {metrics?.customModelName && (
                    <div className="text-[#a89982]">
                      {formatNumber(metrics.customModelTriangles)} tris ·{" "}
                      {metrics.customModelMaterials} mats ·{" "}
                      {metrics.customModelTextures} tex
                    </div>
                  )}
                </div>
              )}
              {importError && (
                <p className="mt-2 text-[11px] text-[#f0a599]">{importError}</p>
              )}
            </div>

            {/* 后续空间扩展说明 */}
            <div className="mt-4 border-t border-[#d6b67c]/12 pt-3 text-[11px] leading-relaxed text-[#9e907a]">
              <p className="font-medium text-[#cbbba2]">
                {sceneMode === "v73-dual-halls"
                  ? "V7.3 双建筑空间组合范围："
                  : sceneMode === "v72-single-hall"
                    ? "V7.2 单体空间验证范围："
                    : "V6.2 空间扩展接口预留："}
              </p>
              <p className="mt-1">
                {sceneMode === "v73-dual-halls"
                  ? "当前模式并行运行 V7.2 大雄宝殿与新增 V7.3 观音殿（不同面阔/进深/单檐歇山规格与东西朝向），验证统一世界坐标、室外连通广场、台阶爬行与双殿内外交替漫游。"
                  : sceneMode === "v72-single-hall"
                    ? "当前模式聚焦单座大雄宝殿的真实柱网、须弥台基踏步与室内外连续漫游；验证完成后可随时切换回「V7.3 双建筑组合验证」或「V7.0 全寺建筑群」。"
                    : activeSceneSpec.expansionHooks[0]?.targetRouteHint}
              </p>
            </div>
          </aside>
        )}

        {/* 右侧可折叠：实时性能测试面板 */}
        {showPerfPanel && (
          <aside className="absolute right-3 top-3 z-10 max-h-[calc(100%-1.5rem)] w-80 overflow-y-auto border border-[#d6b67c]/25 bg-[#161412]/95 p-4 text-xs text-[#dfd4c3] shadow-lg sm:right-4 sm:top-4">
            <div className="flex items-center justify-between border-b border-[#d6b67c]/15 pb-2.5">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#f3e5cc]">
                <Activity className="h-3.5 w-3.5 text-[#d6b67c]" />
                Mesh / GLB 性能测试面板
              </span>
              <button
                type="button"
                onClick={() => setShowPerfPanel(false)}
                className="text-[11px] text-[#aa9b84] hover:text-[#f2dfc0]"
              >
                收起
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="border border-[#d6b67c]/15 bg-[#1c1915] p-2.5">
                <div className="text-[11px] text-[#9e907a]">实时 FPS</div>
                <div className="mt-0.5 font-mono text-base font-medium text-[#f5dfb8]">
                  {metrics?.fps ? metrics.fps : "—"}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#9e907a]">
                  范围 {metrics?.fpsMin || "—"} ~ {metrics?.fpsMax || "—"}
                </div>
              </div>
              <div className="border border-[#d6b67c]/15 bg-[#1c1915] p-2.5">
                <div className="text-[11px] text-[#9e907a]">单帧耗时 / P95</div>
                <div className="mt-0.5 font-mono text-base font-medium text-[#f5dfb8]">
                  {metrics?.avgFrameMs ? `${metrics.avgFrameMs} ms` : "—"}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#9e907a]">
                  P95 {metrics?.p95FrameMs || "—"} ms · ±
                  {metrics?.frameJitterMs ?? 0}
                </div>
              </div>
            </div>

            <div className="mt-2.5 space-y-1.5 border border-[#d6b67c]/15 bg-[#1b1815] p-2.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#a5967e]">当前场景模型对象数</span>
                <span className="font-mono text-[#eee3d0]">
                  {metrics?.modelObjectCount ?? "—"}（GLB{" "}
                  {metrics?.glbSuccessCount ?? 0}/{metrics?.glbTotalCount ?? 9}）
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">实时渲染三角面数</span>
                <span className="font-mono text-[#eee3d0]">
                  {formatNumber(metrics?.triangles ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">Draw Calls / 显存资源</span>
                <span className="font-mono text-[#eee3d0]">
                  {metrics?.drawCalls ?? "—"} calls /{" "}
                  {metrics?.geometriesCount ?? "—"} geo ·{" "}
                  {metrics?.texturesCount ?? "—"} tex
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">
                  {sceneMode === "v73-dual-halls" ? "大雄宝殿 / 观音殿插槽" : "山门 / 大雄宝殿插槽"}
                </span>
                <span className="font-mono text-[#ecd5ab]">
                  {sceneMode === "v73-dual-halls"
                    ? `${metrics?.mainHallSlot.status === "external-glb" ? "外部" : "基准"} / ${metrics?.guanyinHallSlot?.status === "external-glb" ? "外部" : "基准"}`
                    : `${metrics?.shanmenSlot.status === "external-glb" ? "外部" : metrics?.shanmenSlot.isFallbackVisual ? "回退" : "占位"} / ${metrics?.mainHallSlot.status === "external-glb" ? "外部" : "基准"}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">初始化 / 场景构建耗时</span>
                <span className="font-mono text-[#eee3d0]">
                  {metrics?.initElapsedMs ? `${metrics.initElapsedMs} ms` : "—"} /{" "}
                  {metrics?.sceneLoadElapsedMs ? `${metrics.sceneLoadElapsedMs} ms` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">资产缓存 / 复用 / 回退</span>
                <span className="font-mono text-[#eee3d0]">
                  {metrics?.assetCacheStats.cachedUrlCount ?? 0} URLs ·{" "}
                  {metrics?.assetCacheStats.cacheHits ?? 0} 复用 ·{" "}
                  {metrics?.assetCacheStats.fallbackActivations ?? 0} 回退
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">渲染分辨率</span>
                <span className="font-mono text-[#eee3d0]">
                  {metrics
                    ? `${metrics.renderWidth}×${metrics.renderHeight} @ ${metrics.renderPixelRatio.toFixed(2)}x`
                    : "—"}
                </span>
              </div>
            </div>

            <div className="mt-2.5 space-y-1 border border-[#d6b67c]/15 bg-[#1b1815] p-2.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#a5967e]">所在空间区域</span>
                <span className="text-[#e8d5b5]">
                  {metrics?.currentZoneLabel ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">脚下地面表面</span>
                <span className="text-[#e8d5b5]">
                  {metrics?.collision?.ground.surfaceLabel ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#a5967e]">脚底高度 / 相机坐标</span>
                <span className="font-mono text-[#cbbba2]">
                  {metrics?.collision?.ground
                    ? `y=${metrics.collision.ground.groundY.toFixed(2)}m (${metrics.pose.x.toFixed(1)}, ${metrics.pose.z.toFixed(1)})`
                    : "—"}
                </span>
              </div>
            </div>

            <div className="mt-3 border-t border-[#d6b67c]/15 pt-3">
              <div className="text-[11px] text-[#c5b69f]">画质与阴影档位</div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["high", "高画质"],
                    ["balanced", "平衡"],
                    ["lite", "轻量"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setQualityMode(mode)}
                    className={`border py-1.5 text-[11px] transition-colors whitespace-nowrap ${
                      qualityMode === mode
                        ? "border-[#d6b67c]/60 bg-[#2b241a] text-[#f6e4c1]"
                        : "border-[#d6b67c]/20 bg-[#1c1915] text-[#b4a58e] hover:border-[#d6b67c]/40"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setLodEnabled((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1 border py-1.5 text-[11px] whitespace-nowrap ${
                    lodEnabled
                      ? "border-[#d6b67c]/50 bg-[#272118] text-[#f2dfc0]"
                      : "border-[#d6b67c]/20 bg-[#1c1915] text-[#9e907a]"
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  LOD {lodEnabled ? "开启" : "关闭"}
                </button>
                <button
                  type="button"
                  onClick={() => setShadowsEnabled((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1 border py-1.5 text-[11px] whitespace-nowrap ${
                    shadowsEnabled && qualityMode !== "lite"
                      ? "border-[#d6b67c]/50 bg-[#272118] text-[#f2dfc0]"
                      : "border-[#d6b67c]/20 bg-[#1c1915] text-[#9e907a]"
                  }`}
                >
                  <Sun className="h-3 w-3" />
                  阴影 {shadowsEnabled && qualityMode !== "lite" ? "开启" : "关闭"}
                </button>
              </div>
            </div>

            {metrics && metrics.architectureStats.length > 0 && (
              <div className="mt-3 border-t border-[#d6b67c]/15 pt-3">
                <div className="flex items-center justify-between text-[11px] text-[#c5b69f]">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3 w-3 text-[#d6b67c]" />
                    {sceneMode === "v73-dual-halls"
                      ? `V7.3 双建筑结构统计（${metrics.architectureStats.length} 座）`
                      : `V7.0 官式建筑结构统计（${metrics.architectureStats.length} 座）`}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="border border-[#d6b67c]/10 bg-[#1a1714] px-2 py-1">
                    <span className="text-[#9e907a]">卷杀柱列：</span>
                    <span className="font-mono text-[#eee3d0]">
                      {metrics.architectureStats.reduce((s, a) => s + a.columnCount, 0)} 根
                    </span>
                  </div>
                  <div className="border border-[#d6b67c]/10 bg-[#1a1714] px-2 py-1">
                    <span className="text-[#9e907a]">斗拱攒数：</span>
                    <span className="font-mono text-[#eee3d0]">
                      {metrics.architectureStats.reduce((s, a) => s + a.dougongCount, 0)} 攒
                    </span>
                  </div>
                  <div className="border border-[#d6b67c]/10 bg-[#1a1714] px-2 py-1">
                    <span className="text-[#9e907a]">飞檐椽木：</span>
                    <span className="font-mono text-[#eee3d0]">
                      {metrics.architectureStats.reduce((s, a) => s + a.rafterCount, 0)} 根
                    </span>
                  </div>
                  <div className="border border-[#d6b67c]/10 bg-[#1a1714] px-2 py-1">
                    <span className="text-[#9e907a]">合批筒瓦 / LOD：</span>
                    <span className="font-mono text-[#eee3d0]">
                      {formatNumber(
                        metrics.architectureStats.reduce((s, a) => s + a.tileInstanceCount, 0),
                      )}{" "}
                      / {metrics.architectureStats.reduce((s, a) => s + a.lodCount, 0)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {metrics && metrics.glbReports.length > 0 && (
              <div className="mt-3 border-t border-[#d6b67c]/15 pt-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#c5b69f]">
                  <Box className="h-3 w-3 text-[#d6b67c]" />
                  GLB 模块与缓存状态明细
                </div>
                <div className="mt-1.5 space-y-1 text-[10px]">
                  {metrics.glbReports.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between border border-[#d6b67c]/10 bg-[#1a1714] px-2 py-1"
                    >
                      <span className="truncate pr-2 text-[#ddd1bd]">
                        {r.id}
                        {r.reusedFromCache ? " (缓存)" : ""}
                      </span>
                      <span className="shrink-0 font-mono text-[#a79880]">
                        {r.loaded
                          ? `${formatNumber(r.triangles)} tris`
                          : r.error
                            ? "异常"
                            : "已卸载"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* 移动端触摸方向按键 */}
        {showTouchPad && (
          <div className="absolute bottom-5 left-5 z-10 grid grid-cols-3 gap-1.5 border border-[#d6b67c]/25 bg-[#161412]/90 p-2">
            <div />
            <button
              type="button"
              onPointerDown={() => setVirtualMove(1, 0)}
              onPointerUp={() => setVirtualMove(0, 0)}
              onPointerCancel={() => setVirtualMove(0, 0)}
              onPointerLeave={() => setVirtualMove(0, 0)}
              className="flex h-10 w-10 items-center justify-center border border-[#d6b67c]/25 bg-[#211d18] text-[#f2dfc0] active:bg-[#352d22]"
              aria-label="向前行走"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => setVirtualMove(0, -1)}
              onPointerUp={() => setVirtualMove(0, 0)}
              onPointerCancel={() => setVirtualMove(0, 0)}
              onPointerLeave={() => setVirtualMove(0, 0)}
              className="flex h-10 w-10 items-center justify-center border border-[#d6b67c]/25 bg-[#211d18] text-[#f2dfc0] active:bg-[#352d22]"
              aria-label="向左横移"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={() => setVirtualMove(-1, 0)}
              onPointerUp={() => setVirtualMove(0, 0)}
              onPointerCancel={() => setVirtualMove(0, 0)}
              onPointerLeave={() => setVirtualMove(0, 0)}
              className="flex h-10 w-10 items-center justify-center border border-[#d6b67c]/25 bg-[#211d18] text-[#f2dfc0] active:bg-[#352d22]"
              aria-label="向后退步"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={() => setVirtualMove(0, 1)}
              onPointerUp={() => setVirtualMove(0, 0)}
              onPointerCancel={() => setVirtualMove(0, 0)}
              onPointerLeave={() => setVirtualMove(0, 0)}
              className="flex h-10 w-10 items-center justify-center border border-[#d6b67c]/25 bg-[#211d18] text-[#f2dfc0] active:bg-[#352d22]"
              aria-label="向右横移"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </main>

      {/* 底部快速巡游导览点位与自然操作提示 */}
      <footer className="border-t border-[#d6b67c]/15 bg-[#151311] px-4 py-2 sm:px-6">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-[#9e907a] whitespace-nowrap">
              {sceneMode === "v73-dual-halls"
                ? "双殿巡游机位："
                : sceneMode === "v72-single-hall"
                  ? "验证导览机位："
                  : "院区导览机位："}
            </span>
            {activeSceneSpec.pathNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={() => handleTravelToNode(node)}
                className={`border px-2 py-1 text-[11px] transition-colors whitespace-nowrap ${
                  activeNodeId === node.id
                    ? "border-[#d6b67c]/60 bg-[#2a2319] text-[#f5dfb8]"
                    : "border-[#d6b67c]/20 bg-[#1b1815] text-[#cabaa0] hover:border-[#d6b67c]/45 hover:text-[#f2dfc0]"
                }`}
              >
                {node.label}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-[#8d7f6a] sm:whitespace-nowrap">
            WASD/方向键行走 · 鼠标拖拽旋转视角 · E 礼敬交互 · Shift 加速 · R 复位
          </p>
        </div>
      </footer>
    </div>
  );
}
