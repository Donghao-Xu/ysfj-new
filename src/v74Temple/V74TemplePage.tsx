import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Flower2,
  MapPin,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  V74_BUILDINGS,
  V74_CLOUD_PLATFORM,
  V74_WALKER_SPEC,
  V74_ZONES,
} from "@/v74Temple/v74BaselineData";
import {
  V74TempleRenderer,
  type V74LandmarkPreset,
  type V74QualityProfile,
  type V74RendererStatus,
  type V74RenderMetrics,
  type V74TempleRendererHandle,
} from "@/v74Temple/V74TempleRenderer";
import type { V80AudioManifestResponse } from "@/v80Audio/v80AudioRegistry";
import { V80AudioMixerPanel } from "@/v80Audio/V80AudioMixerPanel";
import {
  DEFAULT_V80_MIXER_STATE,
  V80SpatialAudioEngine,
  type V80AudioMixerState,
} from "@/v80Audio/v80SpatialAudioEngine";
import {
  V80_SEASON_LABELS,
  V80_WEATHER_LABELS,
  createDefaultV80EnvironmentState,
  type V80EnvironmentState,
} from "@/v80Environment/v80EnvironmentTypes";
import { computeV80SolarSnapshot } from "@/v80Environment/v80SolarAstronomy";
import { V80EnvironmentPanel } from "@/v80Environment/V80EnvironmentPanel";
import {
  V80MeditationAudioEngine,
  type V80AudioManifest,
  type V80RoomAudioState,
} from "@/v80Meditation/v80MeditationAudio";
import { findV80MeditationRoomAt } from "@/v80Meditation/v80MeditationCompound";
import { V80MeditationControlPanel } from "@/v80Meditation/V80MeditationControlPanel";
import type { V80OfferingAction } from "@/v80Offerings/v80OfferingSystem";
import { V80SutraReaderModal } from "@/v80Sutra/V80SutraReaderModal";
import { V80PrayerPlaqueModal } from "@/v80Wishes/V80PrayerPlaqueModal";
import type { V80PrayerWishItem } from "@/v80Wishes/v80WishTypes";

const V74_LANDMARK_PRESETS: readonly V74LandmarkPreset[] = [
  {
    id: "south-foot",
    label: "南麓石阶下",
    subtitle: "Z01 · Y=-1.68m 登寺起点",
    position: [0.0, -0.06, 87.2],
    yawDeg: 0,
    pitchDeg: 4,
  },
  {
    id: "spawn-open-gate",
    label: "南麓山门御道（迎山门）",
    subtitle: "Z01 · Y=0.00m 开阔直轴御道 · 仰望重檐大山门",
    position: [0.0, 1.62, 76.0],
    yawDeg: 0,
    pitchDeg: -1,
  },
  {
    id: "shanmen",
    label: "#01 大山门殿外",
    subtitle: "Z02 · Y=0.76m 三门并立 · 26.0m重檐歇山大山门",
    position: [0.0, 1.62, 53.5],
    yawDeg: 0,
    pitchDeg: 4,
  },
  {
    id: "bell-tower",
    label: "#12 东钟楼（入内撞钟）",
    subtitle: "Z02 · R06 东路石阶直入钟楼",
    position: [5.5, 1.62, 36.5],
    yawDeg: -90,
    pitchDeg: 2,
  },
  {
    id: "tianwang",
    label: "#02 天王殿",
    subtitle: "Z03 · Y=0.44m 弥勒韦驮阔殿双侧通道",
    position: [0.0, 1.62, 32.2],
    yawDeg: 0,
    pitchDeg: 1,
  },
  {
    id: "prayer-pavilion",
    label: "祈愿长廊（祈愿牌区）",
    subtitle: "Z04 · 东中庭 [13.2, 25.5] 木构祈愿架",
    position: [10.4, 1.62, 25.5],
    yawDeg: -90,
    pitchDeg: -2,
  },
  {
    id: "main-hall",
    label: "#03 大雄宝殿（V7.2冻结）",
    subtitle: "Z05 · Y=0.62m 丹陛主殿",
    position: [0.0, 1.62, -9.0],
    yawDeg: 0,
    pitchDeg: 4,
  },
  {
    id: "guanyin-hall",
    label: "#04 观音殿（V7.3冻结）",
    subtitle: "Z05 · 东院 [+21.5, 0, -14.5]",
    position: [12.0, 1.62, -14.5],
    yawDeg: -90,
    pitchDeg: 2,
  },
  {
    id: "dizang-hall",
    label: "#05 地藏殿（V8.2.1扩建）",
    subtitle: "Z05 · 西院 [-23.1, 0, -14.5]",
    position: [-12.5, 1.62, -14.5],
    yawDeg: 90,
    pitchDeg: 2,
  },
  {
    id: "lotus-pavilion",
    label: "#23 东北莲池水榭",
    subtitle: "Z06 · 放生莲池与水榭台地",
    position: [26.8, 2.22, -25.8],
    yawDeg: 22,
    pitchDeg: -4,
  },
  {
    id: "upper-library",
    label: "#20 重楼藏经阁",
    subtitle: "Z07 · Y=+1.67m 北上院阔朗重楼经阁",
    position: [0.0, 2.82, -37.2],
    yawDeg: 0,
    pitchDeg: 5,
  },
  {
    id: "rear-gate-sl04",
    label: "#27 后山门 · SL-04 石阶",
    subtitle: "Z08 · 二十级登峰石阶起点",
    position: [0.0, 2.82, -55.0],
    yawDeg: 0,
    pitchDeg: 8,
  },
  {
    id: "lingyun-pagoda",
    label: "#24 七层灵云宝塔",
    subtitle: "Z08 · Y=+4.20m 山脊高塔",
    position: [0.0, 5.82, -71.0],
    yawDeg: 0,
    pitchDeg: 14,
  },
  {
    id: "pine-pavilion",
    label: "#25 西松风亭",
    subtitle: "Z09 · Y=+6.00m 苍松岭观景",
    position: [-19.0, 7.62, -84.0],
    yawDeg: 45,
    pitchDeg: -2,
  },
  {
    id: "bamboo-pavilion",
    label: "#26 东竹影静修亭",
    subtitle: "Z09 · Y=+5.40m 翠竹林幽径",
    position: [18.5, 7.02, -80.5],
    yawDeg: -45,
    pitchDeg: -2,
  },
  {
    id: "r21-cloud-forest",
    label: "R21 古木穿云道",
    subtitle: "Z10 · Y=+23.59m 参天古林折返台",
    position: [17.0, 25.21, -158.0],
    yawDeg: 64,
    pitchDeg: 4,
  },
  {
    id: "meditation-gate",
    label: "#28 静修院大禅堂",
    subtitle: "Z11 · Y=+0.62m 东麓独立禅院（144m²大禅堂）",
    position: [46.0, 2.22, 12.0],
    yawDeg: -90,
    pitchDeg: -1,
  },
  {
    id: "meditation-group",
    label: "#28 东院共修静室",
    subtitle: "Z11 · Y=+0.62m 四间团体共修室（45.5m²/间）",
    position: [52.5, 2.22, 1.5],
    yawDeg: 180,
    pitchDeg: -2,
  },
  {
    id: "meditation-solo",
    label: "#28 个人静修精室",
    subtitle: "Z11 · 东麓林间十座独修精舍（32.9m²/座）",
    position: [48.0, 2.04, 22.8],
    yawDeg: 180,
    pitchDeg: -2,
  },
  {
    id: "cloud-summit",
    label: "云海静修台",
    subtitle: "Z10 · Y=+38.00m 扩建高山绝顶（432m²）",
    position: [
      V74_CLOUD_PLATFORM.anchor[0],
      V74_CLOUD_PLATFORM.elevationY + 1.62,
      V74_CLOUD_PLATFORM.anchor[2] + 5.0,
    ],
    yawDeg: 0,
    pitchDeg: -4,
  },
];

export function V74TemplePage() {
  const rendererRef = useRef<V74TempleRendererHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const medAudioEngineRef = useRef<V80MeditationAudioEngine | null>(null);
  const spatialAudioEngineRef = useRef<V80SpatialAudioEngine | null>(null);

  const [status, setStatus] = useState<V74RendererStatus>({
    state: "loading",
    message: "正在初始化云上梵境 V8.2 全寺三维空间…",
  });
  const [metrics, setMetrics] = useState<V74RenderMetrics | null>(null);
  const [medAudioState, setMedAudioState] = useState<V80RoomAudioState | null>(null);
  const [medAudioManifest, setMedAudioManifest] = useState<V80AudioManifest | null>(null);
  const [spatialMixer, setSpatialMixer] = useState<V80AudioMixerState>(
    DEFAULT_V80_MIXER_STATE,
  );
  const [spatialManifest, setSpatialManifest] =
    useState<V80AudioManifestResponse | null>(null);
  const [environmentState, setEnvironmentState] = useState<V80EnvironmentState>(() =>
    createDefaultV80EnvironmentState(),
  );
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const [paused, setPaused] = useState(false);
  const [activeModal, setActiveModal] = useState<"prayer-wall" | "sutra-library" | null>(null);
  const [zenHudHidden, setZenHudHidden] = useState(false);
  const [showLandmarkDrawer, setShowLandmarkDrawer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showEnvironmentPanel, setShowEnvironmentPanel] = useState(false);
  const [showMixerPanel, setShowMixerPanel] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);

  const [speedMetersPerSec, setSpeedMetersPerSec] = useState<number>(
    V74_WALKER_SPEC.strollSpeedMetersPerSec,
  );
  const [shadowsEnabled, setShadowsEnabled] = useState(true);
  const [lodEnabled, setLodEnabled] = useState(true);
  const [qualityProfile, setQualityProfile] = useState<V74QualityProfile>("auto");
  const [debugCollision, setDebugCollision] = useState(false);
  const [invertHorizontalDrag, setInvertHorizontalDrag] = useState(true);
  const [invertVerticalDrag, setInvertVerticalDrag] = useState(true);

  const [cloudSeaDense, setCloudSeaDense] = useState(false);
  const [seatedMeditation, setSeatedMeditation] = useState(false);
  const [cameraMode, setCameraMode] = useState<"1p" | "3p">("1p");
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const handleInteractionFeedback = useCallback((msg: string) => {
    setFeedbackToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFeedbackToast(null);
    }, 4500);
  }, []);

  useEffect(() => {
    const engine = new V80MeditationAudioEngine();
    medAudioEngineRef.current = engine;
    const spatial = new V80SpatialAudioEngine();
    spatialAudioEngineRef.current = spatial;

    const unsubAudio = engine.subscribe(setMedAudioState);
    const unsubManifest = engine.subscribeManifest(setMedAudioManifest);
    const unsubMixer = spatial.subscribeMixer((mx) => {
      setSpatialMixer(mx);
      engine.setGlobalMixerScales({
        muted: mx.muted,
        master: mx.master,
        meditationMusic: mx.meditationMusic,
        woodfish: mx.woodfish,
      });
    });
    const unsubSpatialManifest = spatial.subscribeManifest(setSpatialManifest);

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "KeyH" && !e.repeat) {
        setZenHudHidden((v) => !v);
      } else if (e.code === "KeyM" && !e.repeat) {
        setShowLandmarkDrawer((v) => !v);
      } else if (e.code === "KeyV" && !e.repeat) {
        setCameraMode((prev) => {
          const next = prev === "1p" ? "3p" : "1p";
          handleInteractionFeedback(
            next === "3p" ? "已切换至第三人称全身视角" : "已切换至第一人称沉浸视角",
          );
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      unsubAudio();
      unsubManifest();
      unsubMixer();
      unsubSpatialManifest();
      engine.dispose();
      spatial.dispose();
      medAudioEngineRef.current = null;
      spatialAudioEngineRef.current = null;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const currentMedRoom = metrics
    ? findV80MeditationRoomAt(metrics.pose.x, metrics.feetY, metrics.pose.z)
    : null;

  useEffect(() => {
    medAudioEngineRef.current?.setActiveRoom(
      currentMedRoom?.id ?? null,
      currentMedRoom?.audioMode ?? "independent",
    );
  }, [currentMedRoom?.id, currentMedRoom?.audioMode]);

  const handleUpdateEnvironment = useCallback(
    async (payload: Record<string, unknown>) => {
      try {
        const resp = await fetch("/api/v80/environment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          error?: string;
          environment?: V80EnvironmentState;
        };
        if (data.ok && data.environment) {
          const offset =
            typeof data.environment.serverNowMs === "number"
              ? data.environment.serverNowMs - Date.now()
              : 0;
          setEnvironmentState(data.environment);
          setServerOffsetMs(offset);
          rendererRef.current?.applyEnvironmentState(data.environment, offset);
        } else if (data.error) {
          handleInteractionFeedback(data.error);
        }
      } catch {
        handleInteractionFeedback("环境状态同步暂未连上服务端，已保持本地参数");
      }
    },
    [handleInteractionFeedback],
  );

  const liveSolar = useMemo(
    () =>
      metrics?.solarSnapshot ??
      computeV80SolarSnapshot(environmentState, Date.now() + serverOffsetMs),
    [metrics?.solarSnapshot, environmentState, serverOffsetMs],
  );

  const handleJumpLandmark = (preset: V74LandmarkPreset) => {
    setSeatedMeditation(false);
    rendererRef.current?.jumpToPose(
      preset.position,
      preset.yawDeg,
      preset.pitchDeg,
    );
    setShowLandmarkDrawer(false);
    handleInteractionFeedback(`已移步至「${preset.label}」`);
  };

  const handleTriggerRitual = () => {
    const msg = rendererRef.current?.triggerNearestInteraction();
    if (msg) {
      handleInteractionFeedback(msg);
    }
  };

  const handleTriggerOffering = (action: V80OfferingAction) => {
    const msg = rendererRef.current?.triggerOffering(action);
    if (msg) {
      handleInteractionFeedback(msg);
    }
  };

  const handleWishesChanged = useCallback((wishes: V80PrayerWishItem[]) => {
    rendererRef.current?.refreshPrayerPlaques(wishes);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#12100d] text-[#efe5d2]">
      <V74TempleRenderer
        ref={rendererRef}
        paused={paused || activeModal !== null}
        speedMetersPerSec={speedMetersPerSec}
        shadowsEnabled={shadowsEnabled}
        lodEnabled={lodEnabled}
        qualityProfile={qualityProfile}
        debugCollision={debugCollision}
        invertHorizontalDrag={invertHorizontalDrag}
        invertVerticalDrag={invertVerticalDrag}
        cloudSeaDense={cloudSeaDense}
        seatedMeditation={seatedMeditation}
        cameraMode={cameraMode}
        spatialAudioEngine={spatialAudioEngineRef.current}
        onEnvironmentUpdate={(env, offsetMs) => {
          setEnvironmentState(env);
          setServerOffsetMs(offsetMs);
        }}
        onStatusChange={setStatus}
        onMetricsUpdate={setMetrics}
        onPointerLockChange={setPointerLocked}
        onTogglePause={() => setPaused((p) => !p)}
        onInteractionFeedback={handleInteractionFeedback}
        onOpenModal={(modal) => setActiveModal(modal)}
      />

      {/* Loading overlay */}
      {status.state === "loading" && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#14110e] px-6 text-center">
          <div className="max-w-md border border-[#c9a86a]/35 bg-[#1b1713] px-8 py-6">
            <p className="text-xs tracking-[0.28em] text-[#c9a86a]">
              云上梵境 · 实景工程
            </p>
            <h1 className="mt-2 text-lg font-medium text-[#f4ead7]">
              V8.2 全寺山林寺院三维空间
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-[#bfb29b]">
              {status.message}
            </p>
          </div>
        </div>
      )}

      {status.state === "error" && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#14110e] px-6 text-center">
          <div className="max-w-md border border-[#b95b4e]/50 bg-[#1e1514] px-8 py-6">
            <h2 className="text-base font-medium text-[#f2cfc8]">
              三维渲染无法启动
            </h2>
            <p className="mt-2 text-xs text-[#d6b6af]">{status.message}</p>
            <Link
              to="/"
              className="mt-4 inline-block border border-[#c9a86a]/40 px-4 py-1.5 text-xs text-[#e5c98f] hover:bg-[#2a231c]"
            >
              返回首页
            </Link>
          </div>
        </div>
      )}

      {/* Zen-mode quick restore pill */}
      {status.state === "ready" && zenHudHidden && (
        <button
          type="button"
          onClick={() => setZenHudHidden(false)}
          className="absolute right-4 top-4 z-30 flex items-center gap-1.5 border border-[#c9a86a]/30 bg-[#17130f]/85 px-3 py-1.5 text-xs text-[#e3cca1] hover:bg-[#241e18]"
        >
          <Eye className="h-3.5 w-3.5" />
          显示导览 [H]
        </button>
      )}

      {/* Main minimalist Zen HUD */}
      {status.state === "ready" && !zenHudHidden && (
        <>
          {/* Responsive top HUD row: info card + compact action bar (zero overlap on mobile & narrow desktop) */}
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2 sm:inset-x-4 sm:top-4 md:flex-row md:items-start md:justify-between">
            <div className="flex w-full flex-col gap-2 md:max-w-[340px]">
              <div className="pointer-events-auto border border-[#c9a86a]/30 bg-[#16120e]/92 px-3 py-2 sm:px-3.5 sm:py-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <Mountain className="h-4 w-4 text-[#d5b372]" />
                    <span className="text-sm font-medium tracking-wide text-[#f4ead7]">
                      云上梵境 V8.2
                    </span>
                  </div>
                  <span className="text-[11px] text-[#cbb68d]">
                    海拔 {metrics ? `${metrics.feetY >= 0 ? "+" : ""}${metrics.feetY.toFixed(2)}m` : "+0.00m"}
                  </span>
                </div>

                <div className="mt-1 text-xs text-[#d8ccb7]">
                  {currentMedRoom
                    ? `静修院 · ${currentMedRoom.name}`
                    : (metrics?.currentZone.name ?? "南麓入山与御道入口区")}
                </div>

                {metrics?.nearestBuilding && (
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#bfa982]">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {metrics.nearestBuilding.isInside ? "殿内 · " : "邻近 · "}
                      {metrics.nearestBuilding.building.id}{" "}
                      {metrics.nearestBuilding.building.name}
                      {!metrics.nearestBuilding.isInside
                        ? ` (${metrics.nearestBuilding.distanceMeters.toFixed(1)}m)`
                        : ""}
                    </span>
                  </div>
                )}

                <div className="mt-1 text-[10px] text-[#9e8e72]">
                  {metrics?.wsConnected
                    ? `静默同游 · 全寺 ${metrics.onlineTotalCount} 人 · 本区 ${metrics.zoneVisitorCount} 人`
                    : "单人静修模式（同游服务未连接）"}
                </div>

                {metrics?.boundaryNotice && (
                  <div className="mt-1.5 border-t border-[#c9a86a]/20 pt-1 text-[11px] text-[#e1b878]">
                    {metrics.boundaryNotice}
                  </div>
                )}
              </div>
            </div>

            {/* Top-right compact actions */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-start gap-1.5 md:justify-end">
            <button
              type="button"
              onClick={() => {
                setShowEnvironmentPanel((v) => !v);
                setShowMixerPanel(false);
                setShowSettings(false);
              }}
              className={`flex items-center gap-1.5 border border-[#c9a86a]/30 px-2.5 py-1.5 text-xs ${
                showEnvironmentPanel
                  ? "bg-[#b8924f] font-medium text-[#17120c]"
                  : "bg-[#16120e]/92 text-[#ead8b8] hover:bg-[#251f18]"
              }`}
              title="现实时间、昼夜、四季与气象实景"
            >
              <Sun className="h-3.5 w-3.5" />
              <span>
                {liveSolar.localTimeText} · {V80_SEASON_LABELS[liveSolar.season].slice(0, 1)} ·{" "}
                {V80_WEATHER_LABELS[environmentState.weatherMode]}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                spatialAudioEngineRef.current?.unlockFromUserGesture();
                setShowMixerPanel((v) => !v);
                setShowEnvironmentPanel(false);
                setShowSettings(false);
              }}
              className={`flex items-center gap-1.5 border border-[#c9a86a]/30 px-2.5 py-1.5 text-xs ${
                showMixerPanel
                  ? "bg-[#b8924f] font-medium text-[#17120c]"
                  : "bg-[#16120e]/92 text-[#ead8b8] hover:bg-[#251f18]"
              }`}
              title="空间实录混音台"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>声场</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCameraMode((prev) => {
                  const next = prev === "1p" ? "3p" : "1p";
                  handleInteractionFeedback(
                    next === "3p" ? "已切换至第三人称全身视角" : "已切换至第一人称沉浸视角",
                  );
                  return next;
                });
              }}
              className={`flex items-center gap-1.5 border border-[#c9a86a]/30 px-2.5 py-1.5 text-xs ${
                cameraMode === "3p"
                  ? "bg-[#b8924f] font-medium text-[#17120c]"
                  : "bg-[#16120e]/92 text-[#ead8b8] hover:bg-[#251f18]"
              }`}
              title="切换第一人称/第三人称视角 [V]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>视角 [V] · {cameraMode === "3p" ? "第三人称" : "第一人称"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowLandmarkDrawer((v) => !v)}
              className="flex items-center gap-1.5 border border-[#c9a86a]/30 bg-[#16120e]/92 px-2.5 py-1.5 text-xs text-[#ead8b8] hover:bg-[#251f18]"
            >
              <Compass className="h-3.5 w-3.5 text-[#d5b372]" />
              导览 [M]
            </button>

            <button
              type="button"
              onClick={() => {
                setSeatedMeditation(false);
                rendererRef.current?.resetToSpawn();
                handleInteractionFeedback("已返回南门主轴起点");
              }}
              className="flex items-center gap-1 border border-[#c9a86a]/30 bg-[#16120e]/92 px-2.5 py-1.5 text-xs text-[#e1d2b7] hover:bg-[#251f18]"
              title="回到起点 [R]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              起点
            </button>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="flex items-center gap-1 border border-[#c9a86a]/30 bg-[#16120e]/92 px-2.5 py-1.5 text-xs text-[#e1d2b7] hover:bg-[#251f18]"
              title="暂停/恢复漫步 [Space]"
            >
              {paused ? (
                <Play className="h-3.5 w-3.5 text-[#d8b46b]" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSettings((v) => !v);
                setShowEnvironmentPanel(false);
                setShowMixerPanel(false);
              }}
              className={`flex items-center gap-1 border border-[#c9a86a]/30 px-2.5 py-1.5 text-xs ${
                showSettings
                  ? "bg-[#b8924f] text-[#17120c]"
                  : "bg-[#16120e]/92 text-[#e1d2b7] hover:bg-[#251f18]"
              }`}
              title="行走与显示设置"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setZenHudHidden(true)}
              className="flex items-center gap-1 border border-[#c9a86a]/30 bg-[#16120e]/92 px-2.5 py-1.5 text-xs text-[#e1d2b7] hover:bg-[#251f18]"
              title="禅净全屏视图 [H]"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
            </div>
          </div>

          {showEnvironmentPanel && (
            <div className="absolute right-4 top-14 z-30">
              <V80EnvironmentPanel
                environment={environmentState}
                solar={liveSolar}
                onUpdateEnvironment={handleUpdateEnvironment}
                onClose={() => setShowEnvironmentPanel(false)}
              />
            </div>
          )}

          {showMixerPanel && spatialAudioEngineRef.current && (
            <div className="absolute right-4 top-14 z-30">
              <V80AudioMixerPanel
                mixer={spatialMixer}
                manifest={spatialManifest}
                acousticWeights={spatialAudioEngineRef.current.getLastWeights()}
                isInsideBuilding={Boolean(metrics?.nearestBuilding?.isInside || currentMedRoom)}
                isUnderRoof={Boolean(metrics?.isUnderRoof)}
                onUpdateMixer={(patch) =>
                  spatialAudioEngineRef.current?.updateMixer(patch)
                }
                onClose={() => setShowMixerPanel(false)}
              />
            </div>
          )}

          {/* Settings popover */}
          {showSettings && (
            <div className="absolute right-4 top-14 z-30 w-72 border border-[#c9a86a]/35 bg-[#17130f]/95 p-3.5 text-xs shadow-xl">
              <div className="flex items-center justify-between border-b border-[#c9a86a]/20 pb-2">
                <span className="font-medium text-[#eedcb9]">漫游与视效调节</span>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="text-[#a8997f] hover:text-[#f2e6cf]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                <div>
                  <div className="flex justify-between text-[11px] text-[#cbbd9f]">
                    <span>漫步步速</span>
                    <span>{speedMetersPerSec.toFixed(1)} m/s</span>
                  </div>
                  <input
                    type="range"
                    min={1.6}
                    max={4.5}
                    step={0.1}
                    value={speedMetersPerSec}
                    onChange={(e) => setSpeedMetersPerSec(Number(e.target.value))}
                    className="mt-1 w-full accent-[#c9a86a]"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>反转鼠标水平拖动视角</span>
                  <input
                    type="checkbox"
                    checked={invertHorizontalDrag}
                    onChange={(e) => setInvertHorizontalDrag(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>反转鼠标俯仰拖动视角</span>
                  <input
                    type="checkbox"
                    checked={invertVerticalDrag}
                    onChange={(e) => setInvertVerticalDrag(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>日光实时阴影</span>
                  <input
                    type="checkbox"
                    checked={shadowsEnabled}
                    onChange={(e) => setShadowsEnabled(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>宝塔 LOD 细节层级</span>
                  <input
                    type="checkbox"
                    checked={lodEnabled}
                    onChange={(e) => setLodEnabled(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>云海涌动增强</span>
                  <input
                    type="checkbox"
                    checked={cloudSeaDense}
                    onChange={(e) => setCloudSeaDense(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>显示虚拟方向垫</span>
                  <input
                    type="checkbox"
                    checked={showTouchPad}
                    onChange={(e) => setShowTouchPad(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d6cab2]">
                  <span>碰撞体积线框（核查）</span>
                  <input
                    type="checkbox"
                    checked={debugCollision}
                    onChange={(e) => setDebugCollision(e.target.checked)}
                    className="accent-[#c9a86a]"
                  />
                </label>

                <div>
                  <div className="mb-1 text-[11px] text-[#cbbd9f]">画质与设备档位</div>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    {(
                      [
                        { id: "auto", label: "自动适配" },
                        { id: "desktop", label: "桌面高画质" },
                        { id: "mobile", label: "移动轻量" },
                      ] as const
                    ).map((qp) => (
                      <button
                        key={qp.id}
                        type="button"
                        onClick={() => setQualityProfile(qp.id)}
                        className={`py-1 ${
                          qualityProfile === qp.id
                            ? "bg-[#b8924f] font-medium text-[#17120c]"
                            : "border border-[#c9a86a]/25 text-[#d6cab2] hover:bg-[#241d16]"
                        }`}
                      >
                        {qp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-0.5 border-t border-[#c9a86a]/20 pt-2 text-[10px] leading-relaxed text-[#a89a7f]">
                  <div>
                    帧率 {metrics ? `${metrics.fps} FPS` : "—"} · 均帧{" "}
                    {metrics ? `${metrics.avgFrameMs}ms` : "—"} · P95{" "}
                    {metrics ? `${metrics.p95FrameMs}ms` : "—"}
                  </div>
                  <div>
                    DrawCalls {metrics?.drawCalls ?? "—"} · 三角面{" "}
                    {metrics ? metrics.triangles.toLocaleString() : "—"}
                  </div>
                  <div>
                    几何 {metrics?.geometriesCount ?? "—"} · 纹理{" "}
                    {metrics?.texturesCount ?? "—"} · 建景{" "}
                    {metrics ? `${metrics.loadMs}ms` : "—"}
                  </div>
                  <div>
                    动态点光 {metrics?.sceneStats.activeDynamicPointLights ?? 2} 盏（池化）· LOD{" "}
                    {metrics?.sceneStats.lodCount ?? "—"} · 当前档位{" "}
                    {metrics?.effectiveProfile === "mobile" ? "移动" : "桌面"}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => rendererRef.current?.requestPointerLock()}
                    className="flex-1 border border-[#c9a86a]/30 bg-[#231d16] py-1 text-[11px] text-[#e5cfa4] hover:bg-[#2f271e]"
                  >
                    {pointerLocked ? "已锁定鼠标视角" : "锁定指针漫游"}
                  </button>
                  <Link
                    to="/"
                    className="border border-[#c9a86a]/25 px-2.5 py-1 text-[11px] text-[#cbbd9f] hover:bg-[#231d16]"
                  >
                    返回首页
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Landmark & 10-zone quick guide drawer */}
          {showLandmarkDrawer && (
            <div className="absolute bottom-4 left-4 top-20 z-30 flex w-80 flex-col border border-[#c9a86a]/35 bg-[#15110e]/95 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#c9a86a]/20 px-4 py-3">
                <div>
                  <h2 className="text-sm font-medium text-[#f1e4cb]">
                    全寺 {V74_ZONES.length} 区导览
                  </h2>
                  <p className="text-[11px] text-[#a6967a]">
                    点击节点可移步观赏，仍保持实时碰撞与行走
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLandmarkDrawer(false)}
                  className="text-[#a8997f] hover:text-[#f2e6cf]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-3">
                <div>
                  <div className="mb-1.5 px-1 text-[11px] tracking-wider text-[#c9a86a]">
                    精选朝山路线节点
                  </div>
                  <div className="space-y-1">
                    {V74_LANDMARK_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleJumpLandmark(preset)}
                        className="flex w-full items-start justify-between border border-[#c9a86a]/15 bg-[#1d1813] px-2.5 py-2 text-left hover:border-[#c9a86a]/45 hover:bg-[#262019]"
                      >
                        <div>
                          <div className="text-xs font-medium text-[#efe2ca]">
                            {preset.label}
                          </div>
                          <div className="text-[10px] text-[#a7987c]">
                            {preset.subtitle}
                          </div>
                        </div>
                        <span className="mt-0.5 text-[10px] text-[#c9a86a]">
                          前往
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 px-1 text-[11px] tracking-wider text-[#c9a86a]">
                    全寺功能分区（{V74_ZONES.length}）与建筑群（
                    {V74_BUILDINGS.length}）
                  </div>
                  <div className="space-y-1.5">
                    {V74_ZONES.map((z) => {
                      const zBuildings = V74_BUILDINGS.filter(
                        (b) => b.zoneId === z.id,
                      );
                      return (
                        <div
                          key={z.id}
                          className="border border-[#c9a86a]/12 bg-[#1a1511] px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between text-[11px] font-medium text-[#e4d2b0]">
                            <span>{z.name}</span>
                            <span className="text-[10px] text-[#a09073]">
                              {z.elevationRangeY[0]}m~{z.elevationRangeY[1]}m
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {zBuildings.map((b) => (
                              <span
                                key={b.id}
                                className="bg-[#251f18] px-1.5 py-0.5 text-[10px] text-[#cbb999]"
                              >
                                {b.id} {b.name}
                              </span>
                            ))}
                            {z.id === "Z10-CLOUD-PATH-SUMMIT" && (
                              <span className="bg-[#2a2319] px-1.5 py-0.5 text-[10px] text-[#e0bf7a]">
                                PLAT-CLOUD-01 云海静修台
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Contextual interaction / Summit meditation bar */}
          <div className="pointer-events-none absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
            {feedbackToast && (
              <div className="border border-[#d5b372]/50 bg-[#1a150f]/95 px-4 py-2 text-xs text-[#f6e8c8] shadow-lg">
                {feedbackToast}
              </div>
            )}

            {metrics?.atCloudSummit && (
              <div className="pointer-events-auto flex items-center gap-2 border border-[#d5b372]/40 bg-[#18140f]/94 px-3 py-1.5 text-xs">
                <Sun className="h-3.5 w-3.5 text-[#e6c173]" />
                <span className="text-[#ead9b7]">云海静修台</span>
                <button
                  type="button"
                  onClick={() => setSeatedMeditation((v) => !v)}
                  className={`px-2 py-0.5 text-[11px] ${
                    seatedMeditation || metrics?.meditationPhase !== "none"
                      ? "bg-[#c9a86a] text-[#17120c] font-medium"
                      : "border border-[#c9a86a]/35 text-[#dfd0b3]"
                  }`}
                >
                  {metrics?.meditationPhase === "sitting_down"
                    ? "正在安坐…"
                    : metrics?.meditationPhase === "standing_up"
                      ? "正在起身…"
                      : seatedMeditation
                        ? "起身站立"
                        : "蒲团静坐"}
                </button>
                <button
                  type="button"
                  onClick={() => setCloudSeaDense((v) => !v)}
                  className={`px-2 py-0.5 text-[11px] ${
                    cloudSeaDense
                      ? "bg-[#c9a86a] text-[#17120c] font-medium"
                      : "border border-[#c9a86a]/35 text-[#dfd0b3]"
                  }`}
                >
                  {cloudSeaDense ? "云涌浓厚" : "轻雾缭绕"}
                </button>
              </div>
            )}

            {metrics?.nearbyOffering && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 border border-[#d5b372]/45 bg-[#19140f]/94 px-3 py-2 text-xs shadow-lg">
                <span className="mr-1 text-[11px] font-medium text-[#e5cfa4]">
                  {metrics.nearbyOffering.hallName} · 殿前礼敬
                </span>
                <button
                  type="button"
                  onClick={() => handleTriggerOffering("lamp")}
                  className={`flex items-center gap-1 border px-2.5 py-1 text-[11px] transition-colors ${
                    metrics.nearbyOffering.lampLit
                      ? "border-[#e6c173]/60 bg-[#3a2b17] text-[#f7e2b2]"
                      : "border-[#c9a86a]/35 bg-[#231c15] text-[#ebe0c8] hover:bg-[#31271d]"
                  }`}
                >
                  <Flame className="h-3 w-3 text-[#f0ba59]" />
                  <span>
                    [1] 敬点长明灯{metrics.nearbyOffering.lampLit ? " · 已明" : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerOffering("incense")}
                  className={`flex items-center gap-1 border px-2.5 py-1 text-[11px] transition-colors ${
                    metrics.nearbyOffering.incenseCount > 0
                      ? "border-[#e6c173]/60 bg-[#3a2b17] text-[#f7e2b2]"
                      : "border-[#c9a86a]/35 bg-[#231c15] text-[#ebe0c8] hover:bg-[#31271d]"
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-[#e3bc6e]" />
                  <span>
                    [2] 敬献清香
                    {metrics.nearbyOffering.incenseCount > 0
                      ? ` ×${metrics.nearbyOffering.incenseCount}`
                      : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerOffering("flowers")}
                  className={`flex items-center gap-1 border px-2.5 py-1 text-[11px] transition-colors ${
                    metrics.nearbyOffering.flowersCount > 0
                      ? "border-[#e6c173]/60 bg-[#3a2b17] text-[#f7e2b2]"
                      : "border-[#c9a86a]/35 bg-[#231c15] text-[#ebe0c8] hover:bg-[#31271d]"
                  }`}
                >
                  <Flower2 className="h-3 w-3 text-[#ebb2bd]" />
                  <span>
                    [3] 敬献鲜花
                    {metrics.nearbyOffering.flowersCount > 0
                      ? ` ×${metrics.nearbyOffering.flowersCount}`
                      : ""}
                  </span>
                </button>
                {!metrics.nearbyInteraction?.modalAction && (
                  <button
                    type="button"
                    onClick={() => handleTriggerOffering("bow")}
                    className="border border-[#c9a86a]/35 bg-[#231c15] px-2.5 py-1 text-[11px] text-[#ebe0c8] hover:bg-[#31271d]"
                  >
                    [E] 合十礼敬
                    {metrics.nearbyOffering.bowCount > 0
                      ? ` (${metrics.nearbyOffering.bowCount})`
                      : ""}
                  </button>
                )}
                {metrics.nearbyOffering.hallId === "#20" && (
                  <button
                    type="button"
                    onClick={() => setActiveModal("sutra-library")}
                    className="flex items-center gap-1 border border-[#d5b372]/50 bg-[#2c2217] px-2.5 py-1 text-[11px] text-[#f4e4bd] hover:bg-[#3b2e20]"
                  >
                    <BookOpen className="h-3 w-3 text-[#e3bc6e]" />
                    <span>藏经阅览</span>
                  </button>
                )}
              </div>
            )}

            {metrics?.nearbyInteraction &&
              (!metrics.nearbyOffering || Boolean(metrics.nearbyInteraction.modalAction)) && (
                <button
                  type="button"
                  onClick={handleTriggerRitual}
                  className="pointer-events-auto flex items-center gap-2 border border-[#d5b372]/50 bg-[#1c1610]/94 px-4 py-2 text-xs text-[#f3e5c5] hover:bg-[#2a2117]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#e3bc6e]" />
                  <span>
                    [E] {metrics.nearbyInteraction.title} ·{" "}
                    {metrics.nearbyInteraction.actionLabel}
                  </span>
                </button>
              )}
          </div>

          {/* Bottom-right independent / collective meditation audio panel inside #28 */}
          {currentMedRoom && medAudioState && (
            <div
              className={`pointer-events-none absolute right-4 z-20 max-h-[62vh] overflow-y-auto ${
                showTouchPad ? "bottom-44" : "bottom-4 sm:bottom-14"
              }`}
            >
              <V80MeditationControlPanel
                room={currentMedRoom}
                audioState={medAudioState}
                manifest={medAudioManifest}
                occupiedSoloRoomsCount={metrics?.occupiedSoloRoomsCount ?? 0}
                seatedMeditation={seatedMeditation}
                meditationPhase={metrics?.meditationPhase ?? "none"}
                onToggleSeated={() => setSeatedMeditation((v) => !v)}
                onUpdateAudio={(patch) =>
                  medAudioEngineRef.current?.updateActiveRoom(patch)
                }
              />
            </div>
          )}

          {/* Bottom-left minimal key hint */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden border border-[#c9a86a]/20 bg-[#16120e]/85 px-3 py-1.5 text-[11px] text-[#bca989] sm:block">
            WASD/方向键 漫步 · Shift 加速 · 鼠标拖拽 环顾 · V 第一/三人称视角 · 1/2/3 点灯供香花 · E 礼敬/互动 · H 禅净模式
          </div>

          {/* Optional mobile virtual D-pad */}
          {showTouchPad && (
            <div className="absolute bottom-5 right-5 z-30 grid grid-cols-3 gap-1 border border-[#c9a86a]/30 bg-[#16120e]/90 p-2">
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
                className="flex h-10 w-10 items-center justify-center bg-[#251f18] text-[#ebd8b5]"
              >
                <ArrowUp className="h-4 w-4" />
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
                className="flex h-10 w-10 items-center justify-center bg-[#251f18] text-[#ebd8b5]"
              >
                <ArrowLeft className="h-4 w-4" />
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
                className="flex h-10 w-10 items-center justify-center bg-[#251f18] text-[#ebd8b5]"
              >
                <ArrowDown className="h-4 w-4" />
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
                className="flex h-10 w-10 items-center justify-center bg-[#251f18] text-[#ebd8b5]"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}

      <V80PrayerPlaqueModal
        open={activeModal === "prayer-wall"}
        syncTick={metrics?.wishSyncTick ?? 0}
        onClose={() => setActiveModal(null)}
        onWishesChanged={handleWishesChanged}
        onNotify={handleInteractionFeedback}
      />

      <V80SutraReaderModal
        open={activeModal === "sutra-library"}
        onClose={() => setActiveModal(null)}
      />
    </div>
  );
}
