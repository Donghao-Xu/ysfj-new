import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  Database,
  Layers,
  Lock,
  Radio,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  V92_AUTHORITATIVE_BASELINE_VERSION,
  V92_B28M_OPTION_A_SPEC,
  V92_CAPACITY_GOVERNANCE_CONSTANTS,
  V92_PHASE3A_VERSION,
  V92_ROUTE_ISOLATION_SPEC,
} from "../config/v92FreezeConfig";
import { loadFrozenBundleIsomorphic } from "../data/freezeDataLoader";
import { validateFrozenBundle } from "../validation/freezeValidator";
import {
  buildHeightfieldChunkFromSampler,
  evaluateFrozenTerrainReferenceY,
  MultiChunkGroundSampler,
} from "../terrain/MultiChunkGroundSampler";
import { CapacityGovernanceService } from "../capacity/CapacityGovernanceService";
import type { GroundSampleResult, V92LoadedBundle } from "../types/v92Types";
import type { SpaceOccupancySnapshot } from "../capacity/CapacityStore";
import { V92TempleScenePage } from "./V92TempleScenePage";

function buildPrototypeTerrainSampler(bundle: V92LoadedBundle) {
  const sampler = new MultiChunkGroundSampler({
    overlapPolicy: "highest-priority-then-elevation",
    seamToleranceM: 1e-4,
  });
  const segments = bundle.masterBoundary.terrainModel.segments;
  const plat01 = bundle.masterBoundary.terrainModel.cloudSummitPlatformOverride;

  const heightFn = (x: number, z: number) =>
    evaluateFrozenTerrainReferenceY(x, z, segments, plat01);

  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "V92-CHUNK-SOUTH-VALLEY",
      bounds: { minX: -120, maxX: 180, minZ: -42, maxZ: 220 },
      cols: 31,
      rows: 41,
      heightFn,
      priority: 1,
      label: "南门至三殿平坪测试块",
    }),
  );

  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "V92-CHUNK-UPPER-TERRACE",
      bounds: { minX: -120, maxX: 180, minZ: -92, maxZ: -42 },
      cols: 31,
      rows: 26,
      heightFn,
      priority: 1,
      label: "北上院台地与东莲池过渡块",
    }),
  );

  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "V92-CHUNK-SUMMIT-SLOPE",
      bounds: { minX: -100, maxX: 100, minZ: -242, maxZ: -92 },
      cols: 41,
      rows: 51,
      heightFn,
      priority: 1,
      label: "后山塔林及云巅斜坡测试块",
    }),
  );

  // Explicit high-priority override chunk for PLAT01 (Y=28.2m flat summit platform)
  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "V92-CHUNK-PLAT01-OVERRIDE",
      bounds: {
        minX: plat01.xRange[0],
        maxX: plat01.xRange[1],
        minZ: plat01.zRange[0],
        maxZ: plat01.zRange[1],
      },
      cols: 10,
      rows: 10,
      heightFn: () => plat01.elevationY,
      priority: 10,
      label: "PLAT01 云海静修台平顶覆写块",
    }),
  );

  return sampler;
}

export interface V92TempleTestPageProps {
  initialViewMode?: "scene" | "diagnostics";
  onExitDiagnostics?: () => void;
}

export function V92TempleTestPage({
  initialViewMode = "scene",
  onExitDiagnostics,
}: V92TempleTestPageProps = {}) {
  const [viewMode, setViewMode] = useState<"scene" | "diagnostics">(initialViewMode);
  const isDiagnostics = viewMode === "diagnostics";
  const bundle = useMemo(
    () => (isDiagnostics ? loadFrozenBundleIsomorphic() : null),
    [isDiagnostics],
  );
  const validation = useMemo(
    () => (bundle ? validateFrozenBundle(bundle) : null),
    [bundle],
  );
  const sampler = useMemo(
    () => (bundle ? buildPrototypeTerrainSampler(bundle) : null),
    [bundle],
  );

  const [probeX, setProbeX] = useState<string>("0");
  const [probeZ, setProbeZ] = useState<string>("-218");
  const [probeResult, setProbeResult] = useState<GroundSampleResult | null>(null);

  useEffect(() => {
    if (sampler && !probeResult) {
      setProbeResult(sampler.sampleAt(0, -218));
    }
  }, [sampler, probeResult]);

  const govRef = useRef<CapacityGovernanceService | null>(null);
  const [snapshots, setSnapshots] = useState<SpaceOccupancySnapshot[]>([]);
  const [capActionNote, setCapActionNote] = useState<string>(
    "已挂载 V9.2 容量治理原型（内存原子存储；真实 Redis 持久化标记 PENDING）",
  );

  const [wsEndpoint, setWsEndpoint] = useState<string>(
    "ws://127.0.0.1:3001/ws/v92-presence",
  );
  const [wsState, setWsState] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle");
  const [wsNote, setWsNote] = useState<string>(
    "主端口 3000 server.ts 保持冻结（仅允许 /ws/v80-presence）；本通道面向独立网关适配器测试。",
  );

  useEffect(() => {
    if (!bundle) return;
    let cancelled = false;
    void CapacityGovernanceService.createFromFrozenBundle(bundle).then(
      async (svc) => {
        if (cancelled) return;
        govRef.current = svc;
        setSnapshots(await svc.getAllSnapshots());
      },
    );
    return () => {
      cancelled = true;
    };
  }, [bundle]);

  const runProbe = useCallback(
    (xNum: number, zNum: number) => {
      if (!sampler) return;
      setProbeX(Number.isNaN(xNum) ? "NaN" : String(xNum));
      setProbeZ(Number.isNaN(zNum) ? "NaN" : String(zNum));
      setProbeResult(sampler.sampleAt(xNum, zNum));
    },
    [sampler],
  );

  const simulateSoloEnter = useCallback(async (sessionTag: string) => {
    const svc = govRef.current;
    if (!svc) return;
    const res = await svc.enterSpace({
      spaceId: "#28S01",
      userId: `user-${sessionTag}`,
      sessionId: `sess-${sessionTag}`,
      connectionId: `conn-${sessionTag}`,
    });
    setSnapshots(await svc.getAllSnapshots());
    setCapActionNote(
      res.allowed
        ? `精舍 #28S01 锁定成功 (${sessionTag})：当前占用 ${res.occupancy}/${res.hardCap}`
        : `精舍 #28S01 拒绝进入 (${sessionTag})：code=${res.code}, 持有者=${res.holderSessionId ?? "UNKNOWN"}`,
    );
  }, []);

  const simulateSoloRelease = useCallback(async (sessionTag: string) => {
    const svc = govRef.current;
    if (!svc) return;
    const res = await svc.leaveSpace({
      spaceId: "#28S01",
      userId: `user-${sessionTag}`,
      sessionId: `sess-${sessionTag}`,
      connectionId: `conn-${sessionTag}`,
    });
    setSnapshots(await svc.getAllSnapshots());
    setCapActionNote(
      `精舍 #28S01 释放 (${sessionTag})：code=${res.code}, 当前占用 ${res.occupancy}/${res.hardCap}`,
    );
  }, []);

  const testStandaloneWs = useCallback(() => {
    if (typeof WebSocket === "undefined") return;
    setWsState("connecting");
    setWsNote(`正在连接独立测试端点 ${wsEndpoint} ...`);
    try {
      const ws = new WebSocket(wsEndpoint);
      const timer = window.setTimeout(() => {
        if (ws.readyState === WebSocket.CONNECTING) {
          ws.close();
          setWsState("error");
          setWsNote(
            `连接超时：当前未启动独立端口网关（主端口 3000 因 server.ts 冻结拦截非 /ws/v80-presence 握手）。`,
          );
        }
      }, 2500);

      ws.onopen = () => {
        window.clearTimeout(timer);
        ws.send(
          JSON.stringify({
            type: "hello",
            userId: "v92-diag-user",
            sessionId: "v92-diag-session",
          }),
        );
      };

      ws.onmessage = (ev) => {
        setWsState("connected");
        setWsNote(`收到服务端消息：${String(ev.data).slice(0, 180)}...`);
        ws.close();
      };

      ws.onerror = () => {
        window.clearTimeout(timer);
        setWsState("error");
        setWsNote(
          `未能连接 ${wsEndpoint}（请先启动独立网关或运行自动化 WS 测试；主端口 3000 保持未改动）。`,
        );
      };
    } catch (err) {
      setWsState("error");
      setWsNote(
        `WebSocket 初始化异常: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }, [wsEndpoint]);

  const z09Snap = snapshots.find((s) => s.spaceId === "V92-Z09");
  const solo01Snap = snapshots.find((s) => s.spaceId === "#28S01");

  if (viewMode === "scene") {
    return (
      <V92TempleScenePage onOpenDiagnostics={() => setViewMode("diagnostics")} />
    );
  }

  if (!bundle || !validation || !sampler) {
    return null;
  }
  const activeProbe = probeResult ?? sampler.sampleAt(0, -218);

  return (
    <div className="min-h-screen bg-[#f6f1e7] text-[#241c17]">
      <header className="border-b border-[#d8cbb7] bg-[#efe7d8]/90 px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wide text-[#7c3026]">
              <span className="border border-[#922e25]/40 bg-[#922e25]/10 px-2 py-0.5">
                {V92_PHASE3A_VERSION} · 隔离工程验证通道
              </span>
              <span className="border border-[#5c4b37]/30 bg-white/60 px-2 py-0.5 text-[#5c4b37]">
                {V92_AUTHORITATIVE_BASELINE_VERSION}
              </span>
              <span className="border border-amber-700/40 bg-amber-100/80 px-2 py-0.5 text-amber-900">
                3D 正式施工 PENDING
              </span>
            </div>
            <h1 className="mt-2 font-serif text-2xl font-bold text-[#1f1712]">
              云上梵境 V9.2 — Phase 3A 隔离基础工程诊断页
            </h1>
            <p className="mt-1 text-sm text-[#5d4e41]">
              仅用于验证冻结规划数据接入、MultiChunkGroundSampler 地形采样原型与多人限流治理骨架，不替代既有正式入口。
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button
              type="button"
              onClick={() => (onExitDiagnostics ? onExitDiagnostics() : setViewMode("scene"))}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#b5842f]/60 bg-[#1f2922] px-3 py-1.5 text-[#f6e8c8] transition hover:bg-[#2a382e]"
            >
              <Compass className="h-4 w-4 text-[#e0b25c]" />
              返回 3D 场景
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 border border-[#c9b99f] bg-white/80 px-3 py-1.5 text-[#3a2d23] transition hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4" />
              返回正式首页
            </Link>
            <Link
              to="/v74-temple"
              className="inline-flex items-center gap-1.5 border border-[#922e25]/40 bg-[#922e25] px-3 py-1.5 text-[#f9f3e7] transition hover:bg-[#7b251d]"
            >
              进入现有 V8.1.2 寺院
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8">
        {/* Top Metrics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#d8cbb7] bg-white/85 p-4">
            <div className="flex items-center gap-2 text-xs text-[#6d5d4e]">
              <Database className="h-4 w-4 text-[#922e25]" />
              冻结红线与分区
            </div>
            <div className="mt-2 text-xl font-bold">
              {validation.summary.boundaryAreaSqm.toLocaleString()} ㎡
            </div>
            <div className="mt-1 text-xs text-[#5d4e41]">
              {validation.summary.boundaryVertices} 顶点 ·{" "}
              {validation.summary.rectangularZones} 矩形区 + V92-Z10
            </div>
          </div>

          <div className="border border-[#d8cbb7] bg-white/85 p-4">
            <div className="flex items-center gap-2 text-xs text-[#6d5d4e]">
              <Layers className="h-4 w-4 text-[#922e25]" />
              规划实体与道路
            </div>
            <div className="mt-2 text-xl font-bold">
              {validation.summary.entityCount} 实体 /{" "}
              {validation.summary.roadCount} 道路
            </div>
            <div className="mt-1 text-xs text-[#5d4e41]">
              3D 生产建造状态全部保持 PENDING
            </div>
          </div>

          <div className="border border-[#d8cbb7] bg-white/85 p-4">
            <div className="flex items-center gap-2 text-xs text-[#6d5d4e]">
              <Lock className="h-4 w-4 text-[#922e25]" />
              #28M 冻结裁决 ({validation.summary.b28mOption})
            </div>
            <div className="mt-2 text-xl font-bold">
              {V92_B28M_OPTION_A_SPEC.bodyWidthM}×
              {V92_B28M_OPTION_A_SPEC.bodyDepthM}m ·{" "}
              {validation.summary.b28mTotalSeats} 席
            </div>
            <div className="mt-1 text-xs text-[#5d4e41]">
              主院 {validation.summary.b28mMainSeats} + 10 林舍 (净{" "}
              {V92_B28M_OPTION_A_SPEC.interiorNetAreaSqm}㎡)
            </div>
          </div>

          <div className="border border-[#d8cbb7] bg-white/85 p-4">
            <div className="flex items-center gap-2 text-xs text-[#6d5d4e]">
              <Users className="h-4 w-4 text-[#922e25]" />
              同时在场容量 (A+B) 与圣巅限流
            </div>
            <div className="mt-2 text-xl font-bold">
              {validation.summary.simultaneousWorshipStayTotal.toLocaleString()}{" "}
              人
            </div>
            <div className="mt-1 text-xs text-[#5d4e41]">
              Part C 单批 {validation.summary.partCBatchCapacity} / 日翻台{" "}
              {validation.summary.partCDailyTurnover}（仅周转）；Z09 预警{" "}
              {validation.summary.v92Z09WarnThreshold} / 硬上限{" "}
              {validation.summary.v92Z09HardCap}
            </div>
          </div>
        </section>

        {/* Validation Matrix */}
        <section className="border border-[#d8cbb7] bg-white/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece3d5] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#922e25]" />
              <h2 className="font-serif text-lg font-bold">
                冻结规划数据加载与一致性校验结果
              </h2>
            </div>
            <span
              className={`px-2.5 py-0.5 text-xs font-semibold ${
                validation.overallStatus === "PASS"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-red-100 text-red-800"
              }`}
            >
              基准口径校验：{validation.overallStatus}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e5dac9] text-[#6d5d4e]">
                  <th className="py-2 pr-3">校验编号</th>
                  <th className="py-2 pr-3">校验项目</th>
                  <th className="py-2 pr-3">状态</th>
                  <th className="py-2">核验详情</th>
                </tr>
              </thead>
              <tbody>
                {validation.checks.map((chk) => (
                  <tr key={chk.code} className="border-b border-[#f1eadf]">
                    <td className="py-2 pr-3 font-mono text-[#5c4b37]">
                      {chk.code}
                    </td>
                    <td className="py-2 pr-3 font-medium">{chk.title}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`inline-block px-2 py-0.5 font-semibold ${
                          chk.status === "PASS"
                            ? "bg-emerald-100 text-emerald-800"
                            : chk.status === "PENDING"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {chk.status}
                      </span>
                    </td>
                    <td className="py-2 text-[#4b3e34]">{chk.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Ground Sampler Interactive Probe */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="border border-[#d8cbb7] bg-white/90 p-5">
            <div className="flex items-center gap-2 border-b border-[#ece3d5] pb-3">
              <Compass className="h-5 w-5 text-[#922e25]" />
              <h2 className="font-serif text-lg font-bold">
                MultiChunkGroundSampler 多块地形采样探针
              </h2>
            </div>
            <p className="mt-2 text-xs text-[#5d4e41]">
              独立于 <code>spatialGroundDetector.ts</code>。已注册{" "}
              {sampler.listChunks().length} 个测试地形块（含 PLAT01 Y=28.2m
              覆写块）。缺失或非法输入绝不返回伪造 y=0。
            </p>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="text-xs">
                <span className="block text-[#5d4e41]">X (m)</span>
                <input
                  type="text"
                  value={probeX}
                  onChange={(e) => setProbeX(e.target.value)}
                  className="mt-1 w-24 border border-[#c9b99f] bg-[#faf7f0] px-2 py-1 font-mono text-sm"
                />
              </label>
              <label className="text-xs">
                <span className="block text-[#5d4e41]">Z (m)</span>
                <input
                  type="text"
                  value={probeZ}
                  onChange={(e) => setProbeZ(e.target.value)}
                  className="mt-1 w-24 border border-[#c9b99f] bg-[#faf7f0] px-2 py-1 font-mono text-sm"
                />
              </label>
              <button
                type="button"
                onClick={() => runProbe(Number(probeX), Number(probeZ))}
                className="bg-[#922e25] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#78241d]"
              >
                执行采样
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => runProbe(0, 126)}
                className="border border-[#d5c6ae] bg-[#faf7f0] px-2 py-1 hover:bg-[#f0e7d6]"
              >
                #01 山门 (0, 126)
              </button>
              <button
                type="button"
                onClick={() => runProbe(0, -42)}
                className="border border-[#d5c6ae] bg-[#faf7f0] px-2 py-1 hover:bg-[#f0e7d6]"
              >
                接缝边 (0, -42)
              </button>
              <button
                type="button"
                onClick={() => runProbe(0, -218)}
                className="border border-[#d5c6ae] bg-[#faf7f0] px-2 py-1 hover:bg-[#f0e7d6]"
              >
                PLAT01 云巅 (0, -218)
              </button>
              <button
                type="button"
                onClick={() => runProbe(999, 999)}
                className="border border-[#d5c6ae] bg-[#faf7f0] px-2 py-1 hover:bg-[#f0e7d6]"
              >
                缺块测试 (999, 999)
              </button>
              <button
                type="button"
                onClick={() => runProbe(Number.NaN, 0)}
                className="border border-[#d5c6ae] bg-[#faf7f0] px-2 py-1 hover:bg-[#f0e7d6]"
              >
                NaN 非法坐标
              </button>
            </div>

            <div className="mt-4 border border-[#e3d7c3] bg-[#faf7f0] p-3 font-mono text-xs">
              {activeProbe.valid ? (
                <div className="space-y-1 text-emerald-950">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    采样命中：chunkId={activeProbe.chunkId}
                  </div>
                  <div>
                    elevationY = {activeProbe.elevationY.toFixed(4)} m ·
                    slopeDeg = {activeProbe.slopeDeg.toFixed(2)}° (
                    {activeProbe.slopePct.toFixed(2)}%)
                  </div>
                  <div>
                    normal = [{activeProbe.normal.map((n) => n.toFixed(4)).join(", ")}]
                  </div>
                  <div>
                    matchedChunks = [{activeProbe.matchedChunkIds.join(", ")}] ·
                    seamDelta = {activeProbe.seamDeltaM.toFixed(6)} m
                  </div>
                </div>
              ) : (
                <div className="space-y-1 text-red-900">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4" />
                    采样拒绝（未伪造 y=0）：{activeProbe.reason}
                  </div>
                  <div>{activeProbe.detail}</div>
                </div>
              )}
            </div>
          </div>

          {/* Capacity & Presence Gateway Card */}
          <div className="border border-[#d8cbb7] bg-white/90 p-5">
            <div className="flex items-center gap-2 border-b border-[#ece3d5] pb-3">
              <Radio className="h-5 w-5 text-[#922e25]" />
              <h2 className="font-serif text-lg font-bold">
                容量控制原型与 /ws/v92-presence 网关状态
              </h2>
            </div>

            <div className="mt-3 space-y-2 text-xs text-[#4b3e34]">
              <div>
                <strong>全寺目标：</strong>日常同时{" "}
                {V92_CAPACITY_GOVERNANCE_CONSTANTS.dailySimultaneousTarget} /
                峰值同时{" "}
                {V92_CAPACITY_GOVERNANCE_CONSTANTS.peakSimultaneousTarget}；
                <strong>V92-Z09 圣巅：</strong>预警{" "}
                {z09Snap?.warnThreshold ?? 258} / 硬上限{" "}
                {z09Snap?.hardCap ?? 287}（当前 {z09Snap?.occupancy ?? 0}）
              </div>
              <div>
                <strong>#28S01 排他精舍状态：</strong>占用{" "}
                {solo01Snap?.occupancy ?? 0}/{solo01Snap?.hardCap ?? 1}（锁状态{" "}
                {solo01Snap?.level ?? "NORMAL"}）
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void simulateSoloEnter("A")}
                  className="border border-[#c9b99f] bg-[#faf7f0] px-2.5 py-1 hover:bg-[#f0e7d6]"
                >
                  会话 A 申请 #28S01
                </button>
                <button
                  type="button"
                  onClick={() => void simulateSoloEnter("B")}
                  className="border border-[#c9b99f] bg-[#faf7f0] px-2.5 py-1 hover:bg-[#f0e7d6]"
                >
                  会话 B 抢占 #28S01
                </button>
                <button
                  type="button"
                  onClick={() => void simulateSoloRelease("A")}
                  className="border border-[#c9b99f] bg-[#faf7f0] px-2.5 py-1 hover:bg-[#f0e7d6]"
                >
                  会话 A 释放 #28S01
                </button>
              </div>
              <div className="border border-[#e3d7c3] bg-[#faf7f0] px-3 py-2 font-mono text-[11px]">
                {capActionNote}
              </div>
            </div>

            <div className="mt-4 border-t border-[#ece3d5] pt-3 text-xs">
              <div className="font-semibold text-[#3a2d23]">
                WebSocket 端点探测（{V92_ROUTE_ISOLATION_SPEC.wsPath}）
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={wsEndpoint}
                  onChange={(e) => setWsEndpoint(e.target.value)}
                  className="min-w-[240px] flex-1 border border-[#c9b99f] bg-[#faf7f0] px-2 py-1 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={testStandaloneWs}
                  className="bg-[#3a2d23] px-3 py-1 text-xs font-medium text-white hover:bg-[#241c17]"
                >
                  测试 WS 握手
                </button>
              </div>
              <div
                className={`mt-2 px-3 py-2 font-mono text-[11px] ${
                  wsState === "connected"
                    ? "bg-emerald-50 text-emerald-900"
                    : wsState === "error"
                      ? "bg-amber-50 text-amber-900"
                      : "bg-[#faf7f0] text-[#4b3e34]"
                }`}
              >
                {wsNote}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
