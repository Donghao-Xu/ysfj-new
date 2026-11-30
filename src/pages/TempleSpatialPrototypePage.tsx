import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Compass,
  FolderOpen,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  SpatialSceneRenderer,
  type SpatialRenderMetrics,
  type SpatialRendererStatus,
  type SpatialSceneRendererHandle,
} from "@/components/SpatialSceneRenderer";
import { probeSpatialWebCapabilities } from "@/spatial/spatialAssetLoader";
import type { SpatialInteractiveAnchor } from "@/spatial/spatialSceneConfig";
import {
  buildTempleSpatialSceneSpec,
  probeHostedTempleZoneAsset,
  validateTempleZoneReadiness,
} from "@/temple/templeAssetManager";
import { TEMPLE_CAPTURE_GUIDE_SECTIONS } from "@/temple/templeCaptureGuideData";
import { TEMPLE_WORLD_DATUM } from "@/temple/templeCoordinates";
import {
  MATERIAL_CLASSIFICATION_LABELS,
  TEMPLE_V4_MANIFEST,
  type SpatialMediaClassification,
  type TempleZoneMetadata,
} from "@/temple/templeManifest";
import { getConnectionsForZone } from "@/temple/templeSceneConnections";

const SPEED_OPTIONS = [
  { id: "slow", label: "缓步 0.6m/s", value: 0.6 },
  { id: "normal", label: "常步 1.25m/s", value: 1.25 },
  { id: "fast", label: "快步 2.4m/s", value: 2.4 },
] as const;

type BottomTab = "validation" | "guide" | "performance";

type ZoneImportedSource = {
  customFileBytes: Uint8Array | null;
  customFileName: string;
  customUrl: string | null;
  sizeBytes: number | null;
};

export function TempleSpatialPrototypePage() {
  const navigate = useNavigate();
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<SpatialSceneRendererHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeZoneId, setActiveZoneId] = useState<string>(
    TEMPLE_V4_MANIFEST.zones[0].id,
  );
  const [hostedAvailableByZone, setHostedAvailableByZone] = useState<
    Record<string, boolean>
  >({});
  const [importedByZone, setImportedByZone] = useState<
    Record<string, ZoneImportedSource>
  >({});
  const [customUrlInput, setCustomUrlInput] = useState("");
  const [yawCorrectionDeg, setYawCorrectionDeg] = useState(0);
  const [scaleCorrection, setScaleCorrection] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [paused, setPaused] = useState(false);
  const [speedValue, setSpeedValue] = useState(1.25);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAnchors, setShowAnchors] = useState(false);
  const [debugCollision, setDebugCollision] = useState(false);
  const [selectedAnchor, setSelectedAnchor] =
    useState<SpatialInteractiveAnchor | null>(null);
  const [activeTab, setActiveTab] = useState<BottomTab>("validation");

  const activeZone: TempleZoneMetadata = useMemo(
    () =>
      TEMPLE_V4_MANIFEST.zones.find((z) => z.id === activeZoneId) ??
      TEMPLE_V4_MANIFEST.zones[0],
    [activeZoneId],
  );

  const activeImported = importedByZone[activeZone.id] ?? null;
  const activeHosted = Boolean(hostedAvailableByZone[activeZone.id]);
  const hasRealAssetForZone = Boolean(
    activeHosted ||
      activeImported?.customFileBytes ||
      activeImported?.customUrl,
  );

  const activeSpec = useMemo(
    () =>
      buildTempleSpatialSceneSpec({
        zone: activeZone,
        customUrl: activeImported?.customUrl ?? null,
        customFileName: activeImported?.customFileName,
        sizeBytes: activeImported?.sizeBytes ?? null,
        yawCorrectionDeg,
        scaleCorrection,
      }),
    [activeZone, activeImported, yawCorrectionDeg, scaleCorrection],
  );

  const [status, setStatus] = useState<SpatialRendererStatus>({
    state: "loading",
    progressPct: 0,
    message: "等待导入或检测真实寺院 3DGS 素材…",
  });
  const [metrics, setMetrics] = useState<SpatialRenderMetrics>(() => ({
    fps: 0,
    splatCount: 0,
    loadTimeMs: 0,
    pose: {
      x: TEMPLE_V4_MANIFEST.zones[0].defaultSpawnPose.position[0],
      y: TEMPLE_V4_MANIFEST.zones[0].defaultSpawnPose.position[1],
      z: TEMPLE_V4_MANIFEST.zones[0].defaultSpawnPose.position[2],
      yawDeg: TEMPLE_V4_MANIFEST.zones[0].defaultSpawnPose.yawDeg,
      pitchDeg: TEMPLE_V4_MANIFEST.zones[0].defaultSpawnPose.pitchDeg,
    },
    boundaryNotice: null,
    collision: null,
    contextLost: false,
    capabilities: probeSpatialWebCapabilities(),
  }));

  // Probe public/splats/temple/ on mount to honestly detect whether real temple files exist
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      TEMPLE_V4_MANIFEST.zones.map(async (zone) => {
        const ok = await probeHostedTempleZoneAsset(zone, controller.signal);
        return [zone.id, ok] as const;
      }),
    ).then((entries) => {
      if (controller.signal.aborted) return;
      const map: Record<string, boolean> = {};
      for (const [id, ok] of entries) {
        map[id] = ok;
      }
      setHostedAvailableByZone(map);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const validationItems = useMemo(
    () =>
      validateTempleZoneReadiness({
        zone: activeZone,
        hostedAvailable: activeHosted,
        customFileBytes: activeImported?.customFileBytes ?? null,
        customFileName: activeImported?.customFileName,
        customUrl: activeImported?.customUrl ?? null,
        measuredSplatCount: hasRealAssetForZone ? metrics.splatCount || null : null,
      }),
    [
      activeZone,
      activeHosted,
      activeImported,
      hasRealAssetForZone,
      metrics.splatCount,
    ],
  );

  const connections = useMemo(
    () => getConnectionsForZone(activeZone.id),
    [activeZone.id],
  );

  const handleSelectZone = (zone: TempleZoneMetadata) => {
    setActiveZoneId(zone.id);
    setSelectedAnchor(null);
    setPaused(false);
    setReloadToken((n) => n + 1);
  };

  const handleImportRealTempleFile = async (
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    setImportedByZone((prev) => ({
      ...prev,
      [activeZone.id]: {
        customFileBytes: bytes,
        customFileName: file.name,
        customUrl: null,
        sizeBytes: file.size,
      },
    }));
    setPaused(false);
    setStatus({
      state: "loading",
      progressPct: 0,
      message: `正在装载真实寺院 3DGS：${file.name}…`,
    });
    setReloadToken((n) => n + 1);
    e.target.value = "";
  };

  const handleLoadRemoteTempleUrl = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customUrlInput.trim();
    if (!trimmed) return;
    setImportedByZone((prev) => ({
      ...prev,
      [activeZone.id]: {
        customFileBytes: null,
        customFileName: "",
        customUrl: trimmed,
        sizeBytes: null,
      },
    }));
    setPaused(false);
    setStatus({
      state: "loading",
      progressPct: 0,
      message: "正在连接远程真实寺院 3DGS 地址…",
    });
    setReloadToken((n) => n + 1);
  };

  const clearImportedZoneAsset = () => {
    setImportedByZone((prev) => {
      const next = { ...prev };
      delete next[activeZone.id];
      return next;
    });
    setReloadToken((n) => n + 1);
  };

  const toggleFullscreen = useCallback(async () => {
    const el = stageWrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in iframe
    }
  }, []);

  const bindHoldMove = (patch: {
    forward?: number;
    right?: number;
    up?: number;
  }) => ({
    onPointerDown: () => rendererRef.current?.setVirtualMovement(patch),
    onPointerUp: () =>
      rendererRef.current?.setVirtualMovement({ forward: 0, right: 0, up: 0 }),
    onPointerLeave: () =>
      rendererRef.current?.setVirtualMovement({ forward: 0, right: 0, up: 0 }),
    onPointerCancel: () =>
      rendererRef.current?.setVirtualMovement({ forward: 0, right: 0, up: 0 }),
  });

  const phase1Zones = TEMPLE_V4_MANIFEST.zones.filter(
    (z) => z.phase === "phase-1-priority",
  );
  const phase2Zones = TEMPLE_V4_MANIFEST.zones.filter(
    (z) => z.phase === "phase-2-expansion",
  );

  return (
    <div className="min-h-screen bg-[#f5efe6] text-[#241c18] dark:bg-[#14110f] dark:text-[#efe7da]">
      {/* Top Bar */}
      <header className="border-b border-[#dfd4c4] bg-[#fbf8f3] px-4 py-3 sm:px-6 dark:border-[#2e2621] dark:bg-[#191412]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/spatial-lab")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d8cbb8] bg-white px-3 text-xs font-semibold text-[#3c2d25] hover:bg-[#f2ebe0] whitespace-nowrap shrink-0 cursor-pointer dark:border-[#3a2f28] dark:bg-[#221c18] dark:text-[#e6dac8]"
            >
              <ArrowLeft size={14} />
              <span>返回技术实验室</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("/worlds/buddhist")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d8cbb8] bg-white px-3 text-xs font-medium text-[#5c4a3d] hover:bg-[#f2ebe0] whitespace-nowrap shrink-0 cursor-pointer dark:border-[#3a2f28] dark:bg-[#221c18] dark:text-[#cbbba8]"
            >
              <span>返回佛教正殿</span>
            </button>
            <div>
              <h1 className="font-serif-display text-base font-bold sm:text-lg">
                云上梵境 · 真实寺院空间原型系统（V4.0）
              </h1>
              <p className="text-xs text-[#6f5e50] dark:text-[#a89989]">
                第一阶段连续空间架构 · 山门外 → 山门 → 山门内石路 → 前院 → 回廊 →
                大雄宝殿前庭
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6f5e50] tabular-nums dark:text-[#b2a18f]">
            <span>
              素材状态：
              <strong
                className={
                  hasRealAssetForZone
                    ? "text-[#2c7a52] dark:text-[#72d59b]"
                    : "text-[#922e25] dark:text-[#f08b7d]"
                }
              >
                {hasRealAssetForZone ? "已接入真实 3DGS 样本" : "待导入真实扫描"}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              WebGL2：{metrics.capabilities.webgl2Supported ? "支持" : "不支持"}
            </span>
            {hasRealAssetForZone && (
              <>
                <span aria-hidden="true">·</span>
                <span>FPS：{metrics.fps || "--"}</span>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* Temple 10-Zone Continuous Planning Selector + Real Scan Import Bar */}
        <section className="space-y-3 rounded-xl border border-[#dfd4c4] bg-[#fbf8f3] p-4 dark:border-[#2e2621] dark:bg-[#1b1614]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold tracking-wide text-[#3c2d25] dark:text-[#e5c17c]">
                第一阶段优先连续区域（山门至大雄宝殿前庭）
              </h2>
            </div>
            <div className="text-[11px] text-[#6f5e50] dark:text-[#a89989]">
              统一坐标系：1 单位 = 1 米 · 南进北推 (-Z) · 前院地坪 Y = 0.00m
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {phase1Zones.map((zone) => {
              const active = zone.id === activeZone.id;
              const ready = Boolean(
                hostedAvailableByZone[zone.id] ||
                  importedByZone[zone.id]?.customFileBytes ||
                  importedByZone[zone.id]?.customUrl,
              );
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => handleSelectZone(zone)}
                  className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? "bg-[#922e25] text-[#fff8eb]"
                      : "bg-[#ede4d6] text-[#3f3028] hover:bg-[#e3d7c4] dark:bg-[#28211d] dark:text-[#dfd3c2] dark:hover:bg-[#332a25]"
                  }`}
                >
                  {zone.name}
                  {ready ? "（已加载）" : "（待扫描）"}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#e8decf] pt-2.5 dark:border-[#2d241f]">
            <span className="text-[11px] font-medium text-[#6f5e50] dark:text-[#a89989]">
              二期扩展规划：
            </span>
            {phase2Zones.map((zone) => {
              const active = zone.id === activeZone.id;
              const ready = Boolean(
                hostedAvailableByZone[zone.id] ||
                  importedByZone[zone.id]?.customFileBytes ||
                  importedByZone[zone.id]?.customUrl,
              );
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => handleSelectZone(zone)}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "border-[#922e25] bg-[#922e25]/12 text-[#922e25] dark:text-[#f0a89e]"
                      : "border-[#d8cbb8] bg-white/70 text-[#5f4f42] hover:bg-[#efe6d8] dark:border-[#372d26] dark:bg-[#211b17] dark:text-[#b8a997]"
                  }`}
                >
                  {zone.name}
                  {ready ? " · 已加载" : " · 二期预留"}
                </button>
              );
            })}
          </div>

          {/* Direct Real 3DGS Import & URL Input */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8decf] pt-3 dark:border-[#2d241f]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3c2d25] px-4 py-2 text-xs font-semibold text-[#fff8eb] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer dark:bg-[#b88b44] dark:text-[#1a130f]"
              >
                <FolderOpen size={14} />
                <span>导入当前区域真实 3DGS (.spz / .sog / .ply)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".spz,.ply,.splat,.ksplat,.sog"
                onChange={handleImportRealTempleFile}
                className="hidden"
              />

              {activeImported && (
                <button
                  type="button"
                  onClick={clearImportedZoneAsset}
                  className="min-h-[40px] rounded-lg border border-[#d0c2ad] bg-white px-3 text-xs font-medium text-[#6f3a32] hover:bg-[#f6ece8] whitespace-nowrap shrink-0 cursor-pointer dark:border-[#3c312a] dark:bg-[#221c18] dark:text-[#f0a89e]"
                >
                  卸载当前导入文件
                </button>
              )}
            </div>

            <form
              onSubmit={handleLoadRemoteTempleUrl}
              className="flex min-w-[240px] flex-1 items-center gap-2 sm:max-w-md"
            >
              <input
                type="url"
                value={customUrlInput}
                onChange={(e) => setCustomUrlInput(e.target.value)}
                placeholder="或输入已托管的真实寺院 3DGS URL (.spz / .sog / .ply)"
                className="min-h-[40px] flex-1 rounded-lg border border-[#d6c9b6] bg-white px-3 text-xs text-[#241c18] outline-none focus:border-[#922e25] dark:border-[#3b3029] dark:bg-[#14110f] dark:text-[#efe7da]"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-lg border border-[#d0c2ad] bg-white px-3.5 text-xs font-semibold text-[#3c2d25] hover:bg-[#f2ebe0] whitespace-nowrap shrink-0 cursor-pointer dark:border-[#3b3029] dark:bg-[#221c18] dark:text-[#e6dac8]"
              >
                挂载 URL
              </button>
            </form>
          </div>
        </section>

        {/* Main Viewport Stage: Real 3DGS Renderer if real scan exists, otherwise Honest Awaiting-Real-Scan Blueprint */}
        <section
          ref={stageWrapperRef}
          className={`flex flex-col overflow-hidden rounded-xl border border-[#43352c] bg-[#14110f] ${
            isFullscreen ? "h-screen w-screen rounded-none border-none" : ""
          }`}
        >
          <div
            className={`relative w-full overflow-hidden ${
              isFullscreen
                ? "flex-1"
                : "min-h-[360px] aspect-[4/3] sm:aspect-[16/10] lg:aspect-[16/9]"
            }`}
          >
            {hasRealAssetForZone ? (
              <>
                <SpatialSceneRenderer
                  ref={rendererRef}
                  sceneSpec={activeSpec}
                  customFileBytes={activeImported?.customFileBytes ?? null}
                  customFileName={activeImported?.customFileName}
                  reloadToken={reloadToken}
                  paused={paused}
                  speedMetersPerSec={speedValue}
                  showInteractionAnchors={showAnchors}
                  debugCollision={debugCollision}
                  onStatusChange={setStatus}
                  onMetricsUpdate={setMetrics}
                  onPointerLockChange={setPointerLocked}
                  onTogglePause={() => setPaused((p) => !p)}
                  onSelectAnchor={setSelectedAnchor}
                />

                {/* Top HUD (Zero backdrop-blur over WebGL) */}
                <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3">
                  <div className="pointer-events-auto rounded-lg border border-white/12 bg-[#161210]/92 px-3 py-2 text-xs text-[#f5ece0]">
                    <div className="font-semibold text-[#e5c17c]">
                      {activeZone.name} · 真实 3DGS 空间运行中
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#cbbba8] tabular-nums">
                      坐标 ({metrics.pose.x.toFixed(2)},{" "}
                      {metrics.pose.y.toFixed(2)}, {metrics.pose.z.toFixed(2)})
                      · 偏航 {Math.round(metrics.pose.yawDeg)}° · 点云{" "}
                      {metrics.splatCount.toLocaleString()}
                    </div>
                  </div>

                  <div className="pointer-events-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        pointerLocked
                          ? rendererRef.current?.exitPointerLock()
                          : rendererRef.current?.requestPointerLock()
                      }
                      className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#161210]/92 px-3 text-xs font-medium text-[#fff8eb] hover:bg-[#271e1a] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {pointerLocked ? <Lock size={13} /> : <Unlock size={13} />}
                      <span>
                        {pointerLocked ? "已锁定视角 (Esc)" : "锁定鼠标视角"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#161210]/92 px-3 text-xs font-medium text-[#fff8eb] hover:bg-[#271e1a] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isFullscreen ? (
                        <Minimize2 size={14} />
                      ) : (
                        <Maximize2 size={14} />
                      )}
                      <span>{isFullscreen ? "退出全屏" : "全屏"}</span>
                    </button>
                  </div>
                </div>

                {metrics.boundaryNotice && status.state === "ready" && (
                  <div className="pointer-events-none absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-[#e5c17c]/35 bg-[#161210]/94 px-3 py-1.5 text-xs text-[#e5c17c]">
                    {metrics.boundaryNotice}
                  </div>
                )}

                {debugCollision && status.state === "ready" && (
                  <div className="pointer-events-none absolute right-3 bottom-3 z-20 w-[300px] max-w-[calc(100%-24px)] rounded-lg border border-[#72d59b]/40 bg-[#161210]/95 p-3 text-[11px] leading-relaxed text-[#ece2d3] tabular-nums">
                    <div className="flex items-center justify-between border-b border-white/12 pb-1.5">
                      <span className="font-semibold text-[#72d59b]">
                        寺院碰撞对齐调试面板
                      </span>
                      <span className="text-[10px] text-[#cbbba8]">
                        {activeSpec.navigation.collisionConfig.proxies.length}{" "}
                        个代理体
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div>
                        <span className="text-[#a89989]">状态：</span>
                        {metrics.collision?.isColliding
                          ? metrics.collision.slideActive
                            ? "贴墙/绕柱滑动中"
                            : "碰撞阻挡停驻"
                          : "自由通行中"}
                      </div>
                      {metrics.collision &&
                        metrics.collision.contacts.length > 0 && (
                          <div className="text-[#f2c166]">
                            接触：
                            {metrics.collision.contacts
                              .map((c) => c.label)
                              .join("、")}
                          </div>
                        )}
                      <div>
                        <span className="text-[#a89989]">地面高度：</span>
                        {metrics.collision
                          ? `${metrics.collision.ground.groundY.toFixed(2)}m（${metrics.collision.ground.surfaceLabel}）`
                          : "--"}
                      </div>
                      <div>
                        <span className="text-[#a89989]">地面模式：</span>
                        {metrics.collision?.ground.effectiveModeLabel ?? "--"}
                      </div>
                    </div>
                  </div>
                )}

                {selectedAnchor && showAnchors && (
                  <div className="absolute bottom-4 left-3 z-20 max-w-xs rounded-lg border border-[#e5c17c]/40 bg-[#161210]/94 p-3 text-xs text-[#f5ece0]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-[#e5c17c]">
                        {selectedAnchor.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedAnchor(null)}
                        className="text-[11px] text-[#cbbba8] hover:text-white cursor-pointer"
                      >
                        关闭
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-[#d8cab8]">
                      {selectedAnchor.interactionHint}
                    </p>
                  </div>
                )}

                {status.state === "loading" && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#14110f]/94 p-6 text-center text-[#f5ece0]">
                    <p className="text-sm font-semibold text-[#e5c17c]">
                      {status.message}
                    </p>
                    <div className="mt-3 h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full bg-[#e5c17c] transition-[width] duration-150"
                        style={{ width: `${status.progressPct ?? 35}%` }}
                      />
                    </div>
                  </div>
                )}

                {status.state === "error" && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#14110f]/96 p-6 text-center text-[#f5ece0]">
                    <p className="text-base font-bold text-[#f08b7d]">
                      真实寺院 3DGS 加载失败
                    </p>
                    <p className="mt-2 max-w-md text-xs leading-relaxed text-[#d8cab8]">
                      {status.message}
                    </p>
                    <button
                      type="button"
                      onClick={() => setReloadToken((n) => n + 1)}
                      className="mt-4 min-h-[40px] rounded-lg bg-[#922e25] px-4 text-xs font-semibold text-[#fff8eb] cursor-pointer"
                    >
                      重试加载
                    </button>
                  </div>
                )}
              </>
            ) : (
              /* Honest Awaiting Real Scan Stage (Zero fake 3D game boxes or stretched photos) */
              <div className="flex h-full w-full flex-col justify-between bg-[#161210] p-6 text-[#efe7da] sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="max-w-2xl">
                    <p className="text-xs font-medium text-[#e5c17c]">
                      {activeZone.name} · 真实 3DGS 空间槽位就绪（尚未置入真实扫描素材）
                    </p>
                    <h2 className="mt-1.5 font-serif-display text-lg font-bold text-[#fff8eb] sm:text-xl">
                      当前未加载伪造场景——等待真实寺院 3D Gaussian Splatting 资产接入
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-[#cbbba8]">
                      遵循 V4.0 最高视觉真实性原则：本页绝不使用游戏化低模、普通照片拉伸或全景图冒充真实寺院漫游。
                      当前区域的世界坐标、石阶地面高程、连续衔接区间与建筑尺度碰撞代理模板已就位，导入实拍重建导出的{" "}
                      <code>.spz / .sog / .ply</code> 即可直接进入真实 3DGS 连续漫游。
                    </p>
                  </div>

                  <div className="text-right text-xs text-[#b8a997] tabular-nums">
                    <div>目标资产路径</div>
                    <div className="mt-0.5 font-mono text-[#e5c17c]">
                      {activeZone.expectedLocalPath}
                    </div>
                  </div>
                </div>

                <div className="my-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg border border-white/10 bg-white/5 p-3.5">
                    <div className="text-[11px] text-[#a89989]">
                      建筑尺度与坐标基准
                    </div>
                    <div className="mt-1 font-medium text-[#f5ece0] tabular-nums">
                      原点偏置 ({activeZone.worldOriginOffset.join(", ")}) m
                    </div>
                    <p className="mt-1 text-[11px] text-[#cbbba8]">
                      {activeZone.architecturalScaleNote}
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/5 p-3.5">
                    <div className="text-[11px] text-[#a89989]">
                      预配碰撞与地面约束
                    </div>
                    <div className="mt-1 font-medium text-[#f5ece0] tabular-nums">
                      {activeSpec.navigation.collisionConfig.proxies.length} 个建筑代理 ·{" "}
                      {activeSpec.navigation.collisionConfig.ground.surfaces.length} 个台阶面
                    </div>
                    <p className="mt-1 text-[11px] text-[#cbbba8]">
                      {activeSpec.navigation.collisionConfig.ground.mode}（基准 Y=
                      {activeSpec.navigation.collisionConfig.ground.baseGroundY.toFixed(2)}
                      m）
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/5 p-3.5">
                    <div className="text-[11px] text-[#a89989]">
                      移动端预算上限
                    </div>
                    <div className="mt-1 font-medium text-[#f5ece0] tabular-nums">
                      ≤ {activeZone.mobileBudget.maxFileSizeMb} MB · ≤{" "}
                      {activeZone.mobileBudget.targetMaxSplats.toLocaleString()}{" "}
                      splats
                    </div>
                    <p className="mt-1 text-[11px] text-[#cbbba8]">
                      推荐以 {activeZone.recommendedFormat.toUpperCase()} 格式压缩导出
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#922e25] px-4 text-xs font-semibold text-[#fff8eb] hover:opacity-90 cursor-pointer"
                    >
                      <FolderOpen size={14} />
                      <span>立即导入本地真实寺院 3DGS (.spz / .sog / .ply)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("guide")}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/18 bg-white/8 px-4 text-xs font-medium text-[#f5ece0] hover:bg-white/15 cursor-pointer"
                    >
                      <BookOpen size={14} />
                      <span>查看 18 项手机采集与重建手册</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate("/spatial-lab")}
                    className="min-h-[40px] text-xs text-[#e5c17c] underline underline-offset-4 hover:text-white cursor-pointer"
                  >
                    前往 V3.1 Spatial Walk Lab 测试基础 3DGS 与碰撞系统 →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Control Dock (Enabled when Real 3DGS is active) */}
          {hasRealAssetForZone && (
            <div className="border-t border-[#342923] bg-[#1a1412] p-3.5 text-xs text-[#f5ece0]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#922e25] px-3.5 font-semibold text-[#fff8eb] hover:opacity-90 cursor-pointer"
                  >
                    {paused ? <Play size={14} /> : <Pause size={14} />}
                    <span>{paused ? "恢复控制" : "暂停"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaused(false);
                      rendererRef.current?.resetToInitialPose();
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 font-medium hover:bg-white/18 cursor-pointer"
                  >
                    <RotateCcw size={14} />
                    <span>重置位置</span>
                  </button>

                  <div className="flex items-center gap-1 rounded-lg bg-white/8 p-1">
                    {SPEED_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSpeedValue(opt.value)}
                        className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-medium cursor-pointer ${
                          Math.abs(speedValue - opt.value) < 0.05
                            ? "bg-[#b88b44] text-[#1a130f] font-semibold"
                            : "text-[#d8cab8] hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAnchors((v) => !v)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                      showAnchors
                        ? "border-[#e5c17c]/60 bg-[#b88b44]/25 text-[#e5c17c]"
                        : "border-white/15 bg-white/8 text-[#d8cab8] hover:bg-white/15"
                    }`}
                  >
                    <Sparkles size={13} />
                    <span>礼敬锚点：{showAnchors ? "显" : "隐"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDebugCollision((v) => !v)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                      debugCollision
                        ? "border-[#72d59b]/60 bg-[#72d59b]/20 text-[#72d59b]"
                        : "border-white/15 bg-white/8 text-[#d8cab8] hover:bg-white/15"
                    }`}
                  >
                    <ShieldCheck size={13} />
                    <span>碰撞调试：{debugCollision ? "开" : "关"}</span>
                  </button>
                </div>

                {/* Coordinate Alignment Calibration Controls for newly scanned splats */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#cbbba8]">
                  <label className="flex items-center gap-1.5">
                    <span>偏航校准 {yawCorrectionDeg}°</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={yawCorrectionDeg}
                      onChange={(e) =>
                        setYawCorrectionDeg(Number(e.target.value))
                      }
                      className="w-24 accent-[#b88b44]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>比例 {scaleCorrection.toFixed(2)}x</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={scaleCorrection}
                      onChange={(e) =>
                        setScaleCorrection(Number(e.target.value))
                      }
                      className="w-24 accent-[#b88b44]"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                <div className="text-[11px] text-[#cbbba8]">
                  桌面端：WASD / 方向键漫步 · Shift 加速 · 鼠标拖拽或锁定转头 ·
                  移动端：单指滑屏转向 + 右侧方向键步行
                </div>

                <div className="flex items-center gap-1.5 select-none touch-none">
                  <button
                    type="button"
                    aria-label="向左平移"
                    {...bindHoldMove({ right: -1 })}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/12 text-[#fff8eb] cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="向前漫步"
                    {...bindHoldMove({ forward: 1 })}
                    className="flex h-11 w-14 items-center justify-center rounded-lg border border-[#e5c17c]/40 bg-[#922e25] text-[#fff8eb] cursor-pointer"
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="向后退步"
                    {...bindHoldMove({ forward: -1 })}
                    className="flex h-11 w-14 items-center justify-center rounded-lg border border-white/15 bg-white/12 text-[#fff8eb] cursor-pointer"
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="向右平移"
                    {...bindHoldMove({ right: 1 })}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/12 text-[#fff8eb] cursor-pointer"
                  >
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Bottom Management Tabs: Validation / Capture Guide / Mobile Optimization */}
        <section className="rounded-xl border border-[#dfd4c4] bg-[#fbf8f3] p-4 sm:p-5 dark:border-[#2e2621] dark:bg-[#1b1614]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#e5dac9] pb-3 dark:border-[#2d241f]">
            <button
              type="button"
              onClick={() => setActiveTab("validation")}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                activeTab === "validation"
                  ? "bg-[#922e25] text-[#fff8eb]"
                  : "bg-[#ede4d6] text-[#3f3028] hover:bg-[#e3d7c4] dark:bg-[#28211d] dark:text-[#dfd3c2]"
              }`}
            >
              <Layers size={14} />
              <span>场景规划、空间连接与验收清单</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("guide")}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                activeTab === "guide"
                  ? "bg-[#922e25] text-[#fff8eb]"
                  : "bg-[#ede4d6] text-[#3f3028] hover:bg-[#e3d7c4] dark:bg-[#28211d] dark:text-[#dfd3c2]"
              }`}
            >
              <BookOpen size={14} />
              <span>实景手机拍摄与 3DGS 重建手册（18 条）</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("performance")}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                activeTab === "performance"
                  ? "bg-[#922e25] text-[#fff8eb]"
                  : "bg-[#ede4d6] text-[#3f3028] hover:bg-[#e3d7c4] dark:bg-[#28211d] dark:text-[#dfd3c2]"
              }`}
            >
              <Compass size={14} />
              <span>素材分类边界与移动端性能策略</span>
            </button>
          </div>

          {activeTab === "validation" && (
            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <h3 className="font-serif-display text-sm font-bold">
                    {activeZone.name} · 实景校验与就绪诊断
                  </h3>
                  <p className="mt-1 text-xs text-[#6f5e50] dark:text-[#a89989]">
                    {TEMPLE_WORLD_DATUM.unitLabel} · {activeZone.reconstructionMethod}
                  </p>
                </div>

                <ul className="space-y-2.5">
                  {validationItems.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-[#e3d8c6] bg-white p-3 text-xs dark:border-[#2e2520] dark:bg-[#15110f]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{item.label}</span>
                        <span
                          className={`font-semibold ${
                            item.status === "passed"
                              ? "text-[#2c7a52] dark:text-[#72d59b]"
                              : item.status === "warning"
                                ? "text-[#9c6b19] dark:text-[#f2c166]"
                                : "text-[#922e25] dark:text-[#f08b7d]"
                          }`}
                        >
                          {item.status === "passed"
                            ? "已通过"
                            : item.status === "warning"
                              ? "待核对"
                              : "缺少真实素材"}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#5e4e41] dark:text-[#b8a997]">
                        {item.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-4">
                <div>
                  <h3 className="font-serif-display text-sm font-bold">
                    连续空间连接与高程衔接策略（SceneConnections）
                  </h3>
                  <p className="mt-1 text-xs text-[#6f5e50] dark:text-[#a89989]">
                    同一世界坐标与地面高程衔接；切忌靠二维图片切换跳场景
                  </p>
                </div>

                <div className="space-y-2.5">
                  {[...connections.incoming, ...connections.outgoing].map(
                    (conn) => (
                      <div
                        key={conn.id}
                        className="rounded-lg border border-[#e3d8c6] bg-white p-3 text-xs dark:border-[#2e2520] dark:bg-[#15110f]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[#922e25] dark:text-[#e5c17c]">
                            {conn.label}
                          </span>
                          <span className="text-[11px] text-[#6f5e50] tabular-nums dark:text-[#a89989]">
                            衔接地面 Y={conn.overlapCorridorWorld.groundY.toFixed(2)}m
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#4f4137] dark:text-[#cabaa7]">
                          {conn.elevationMatchCheck} · {conn.sightlineAlignmentNote}
                        </p>
                        <p className="mt-1 text-[11px] text-[#7a6858] dark:text-[#9c8c7c]">
                          连续性提示：{conn.seamlessLimitationNote}
                        </p>
                      </div>
                    ),
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === "guide" && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif-display text-sm font-bold">
                    零门槛手机实景采集与 3DGS 重建完整步骤（同步归档于
                    docs/TEMPLE_CAPTURE_AND_RECONSTRUCTION_GUIDE.md）
                  </h3>
                  <p className="mt-1 text-xs text-[#6f5e50] dark:text-[#a89989]">
                    面向对象：无需编程、无需摄影测量基础的现场采集人员
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {TEMPLE_CAPTURE_GUIDE_SECTIONS.map((sec) => (
                  <article
                    key={sec.number}
                    className="rounded-lg border border-[#e3d8c6] bg-white p-4 text-xs dark:border-[#2e2520] dark:bg-[#15110f]"
                  >
                    <h4 className="font-serif-display text-sm font-bold text-[#241c18] dark:text-[#f2e8da]">
                      {sec.number}. {sec.title}
                    </h4>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#6f5e50] dark:text-[#b8a997]">
                      {sec.summary}
                    </p>
                    <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#3e3128] dark:text-[#dcd0bf]">
                      {sec.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>
                    <p className="mt-2 text-[11px] font-medium text-[#922e25] dark:text-[#f0a89e]">
                      忌讳：{sec.avoid}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}

          {activeTab === "performance" && (
            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="font-serif-display text-sm font-bold">
                  七类素材严格边界（禁止混用或互相冒充）
                </h3>
                <div className="space-y-2">
                  {(
                    Object.keys(
                      MATERIAL_CLASSIFICATION_LABELS,
                    ) as SpatialMediaClassification[]
                  ).map((key) => {
                    const row = MATERIAL_CLASSIFICATION_LABELS[key];
                    return (
                      <div
                        key={key}
                        className="rounded-lg border border-[#e3d8c6] bg-white p-3 text-xs dark:border-[#2e2520] dark:bg-[#15110f]"
                      >
                        <div className="font-semibold">{row.label}</div>
                        <div className="mt-1 text-[11px] text-[#4f4137] dark:text-[#cabaa7]">
                          合法用途：{row.allowedRole}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#922e25] dark:text-[#f0a89e]">
                          禁止替代：{row.forbiddenSubstitution}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 text-xs leading-relaxed">
                <h3 className="font-serif-display text-sm font-bold">
                  资源体积控制、内存释放与移动端设备限制说明
                </h3>
                <div className="space-y-2.5 rounded-lg border border-[#e3d8c6] bg-white p-4 dark:border-[#2e2520] dark:bg-[#15110f]">
                  <p>
                    <strong>1. 压缩格式优先级：</strong>正式托管强烈推荐{" "}
                    <code>.spz</code> 或 <code>.sog</code>（比未压缩{" "}
                    <code>.ply</code> 减小 8~10 倍下载体积），确保 4G/5G 手机在 3
                    秒内完成单区加载。
                  </p>
                  <p>
                    <strong>2. 单区预算上限：</strong>第一阶段每个区域推荐控制在{" "}
                    <code>80 万 ~ 120 万 splats</code>（文件 ≤ 12~18 MB），不以粗暴降低分辨率换性能，而是通过清理天空飞点与规范训练步数保住木材石板细节。
                  </p>
                  <p>
                    <strong>3. 显式销毁防止内存泄漏：</strong>切换区域或卸载时，
                    <code>SpatialSceneRenderer</code> 会在装载下一区域前主动调用{" "}
                    <code>SplatMesh.dispose()</code>、清理调试线框几何体与 GPU
                    缓冲，避免手机浏览器反复切换后内存飙升崩溃。
                  </p>
                  <p>
                    <strong>4. 不同设备性能边界提示：</strong>
                    桌面独显 Chrome/Edge 可稳定保持 60 FPS；中端手机 Safari/Chrome
                    约 30~45 FPS（已按设备像素比自动封顶）；无硬件 GPU
                    加速的软件渲染环境会自动降频防卡死。
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
