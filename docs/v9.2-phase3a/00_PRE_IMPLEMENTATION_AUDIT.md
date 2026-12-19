# 00_PRE_IMPLEMENTATION_AUDIT：V9.2 Phase 3A 施工前现状审计与隔离边界声明

- **审计阶段**：Phase 3A Stage 1（任何源码写入与路由挂载之前执行）
- **生成时间**：`2026-12-17T16:00:28Z`
- **基准依据**：`V9.2-Freeze-Baseline-r1`（`docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/`）与 Phase 2 权威数据集（`docs/v9.2-new-masterplan/review-round-02-20261217-0709/01..06`）
- **指纹基线清单**：`docs/v9.2-phase3a/BASELINE_SHA256.json`（共锁定 `154` 个受保护文件 + 1 个受控增量观察文件 `src/App.tsx`）

---

## 一、仓库版本控制现状（Git 实情如实记录）

1. **Git 仓库检查命令**：`git status` 与 `ls -la .git`
2. **实际返回结果**：`fatal: not a git repository (or any of the parent directories): .git`（当前容器工作区不含 `.git` 目录）。
3. **合规治理措施**：
   - 严禁伪造 `git status` 或 `git diff` 输出；
   - 在执行任何代码写入前，已对全量受保护目录和关键文件生成加密级 SHA-256 指纹清单 `docs/v9.2-phase3a/BASELINE_SHA256.json`；
   - 后续防篡改与回滚门禁（`src/v92Temple/protection/freezeGuard.ts`）同时检测 `.git` 可用性与基于 `BASELINE_SHA256.json` 的文件系统深度比对（覆盖篡改、删除、重命名、受保护目录内未授权新增文件）。

---

## 二、运行环境、依赖与工具链审计

| 项目 | 实际审计结果 | Phase 3A 处理策略 |
| :--- | :--- | :--- |
| **Node.js / TypeScript** | Node `v22.24.0`，`tsx v4.23.15`，`typescript ~5.9.3` | 复用原生 `node:test` + `node:assert/strict`（`npx tsx --test`），**不新增测试依赖** |
| **前端构建框架** | `vite ^8.3.8`，`react ^19.3.1`，`react-router-dom ^7.18.6`，`tailwindcss ^4.3.5`，`three ^0.187.0` | 完全复用既有 Vite / React / Tailwind / Three 工具链，`package.json` 零改动 |
| **WebSocket / HTTP 服务端** | `express ^5.3.0`，`ws ^8.23.1` | 复用既有 `express` 与 `ws` 构建独立网关模块 `v92PresenceGateway.ts` |
| **Redis 客户端或服务端** | `package.json` 无 `ioredis`/`redis`，`.env.example` 仅含 `PORT=3000`，无运行中 Redis | **严禁擅自安装付费/未批准依赖**；实现 `CapacityStore` 抽象 + `InMemoryAtomicCapacityStore` + `RedisCapacityStoreDesign/LuaSpec`，真实 Redis 集成诚实标 **`PENDING`** |
| **静态检查与构建脚本** | `lint`: `tsc --noEmit`；`build`: `tsc --noEmit && vite build` | 不执行 `deploy`/`publish`，仅在 Phase 3A 收口阶段执行本地静态检查、自动化测试与构建验证 |

---

## 三、受保护目录与文件清单（Phase 3A 绝对零修改边界）

`docs/v9.2-phase3a/BASELINE_SHA256.json` 在代码施工前已锁定以下 `154` 个受保护文件：

1. **V7.2 / V7.3 冻结模块（`24` 个文件）**：
   - `docs/V7_3_ACCEPTANCE_AND_CODE_FREEZE.md`
   - `src/aiTempleLab/**`（`21` 个文件）
   - `src/components/AiTempleSceneRenderer.tsx`
   - `src/pages/AiTempleLabPage.tsx`
2. **V7.4 / V8.0 / V8.2 受保护模块（`83` 个文件）**：
   - `src/v74Temple/**`（含 `v74SnowShader.ts` 等全部文件）
   - `src/v80Audio/**`、`src/v80CloudRetreat/**`、`src/v80Entrance/**`、`src/v80Environment/**`、`src/v80Meditation/**`、`src/v80Multiplayer/**`（含 `v80VisitorAvatars.ts`）、`src/v80Offerings/**`、`src/v80Statues/**`、`src/v80Sutra/**`、`src/v80Wishes/**`
   - `src/v82Architecture/**`
   - `docs/v74-construction/**`、`docs/v74-master-plan/**`、`docs/v80-construction/**`、`docs/v81-construction/**`、`docs/v82-construction/**`
3. **显式受保护核心文件与工程配置（`20` 个文件）**：
   - `server.ts`（绝对禁止修改）
   - `src/spatial/**`（含 `spatialGroundDetector.ts` 等 12 个文件，绝对禁止修改）
   - `package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`metadata.json`、`eslint.config.mjs`、`.env.example`
4. **V9.2 权威规划与冻结基准（`27` 个文件）**：
   - `docs/v9.2-new-masterplan/review-round-02-20261217-0709/**`
   - `docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/**`
5. **受控增量观察文件（`1` 个文件）**：
   - `src/App.tsx`：施工前 SHA-256 为 `30f020a68a2b18b9867239fa4136947d1792ab2bdefafb7d24de100b7157c15b`（`6045` 字节）。仅允许按最小增量追加懒加载 `/v92-temple` 路由，严禁改动 `/` 首页或任何已有路由。
6. **既有临时留档说明**：工作区根目录现存 `.tmp_report_v73*.json`、`.tmp_verify_v73*.mjs`、`.tmp_shots/` 属历史验收留档，Phase 3A 保持原样不删不改。

---

## 四、关键技术限制与停止边界提前识别（`server.ts` 升级拦截）

对 `server.ts` 第 `1013–1023` 行执行只读核查发现以下硬性结构约束：

```ts
httpServer.on("upgrade", (req, socket, head) => {
  const reqUrl = req.url ?? "/";
  const pathname = reqUrl.split("?")[0];
  if (pathname === "/ws/v80-presence") {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  } else {
    socket.destroy();
  }
});
```

- **结论**：主端口 `3000` 由未授权修改的 `server.ts` 独占监听，且其 `upgrade` 事件处理器对任何非 `/ws/v80-presence` 的 WebSocket 握手请求执行 `socket.destroy()`。
- **Phase 3A 合规处置**：
  1. 严格遵守“禁止修改旧版 `server.ts`”要求，绝不擅自改动 `server.ts`；
  2. 在 `src/v92Temple/network/v92PresenceGateway.ts` 中完整实现独立 Express HTTP 路由与 `ws` WebSocket 服务端（支持路径 `/ws/v92-presence`），提供 `attachV92ToHttpServer(...)` 挂载适配器与独立端口测试启动器 `startV92StandaloneGateway(...)`，以完成真实协议级 E2E 测试；
  3. **诚实状态标注**：在所有交付文档与验收报告中明确将“在主端口 `3000` 的现役 `server.ts` 上直接挂载 `/ws/v92-presence`”标记为 **`BLOCKED`（受限于 `server.ts` 冻结边界与 `1013–1023` 行硬销毁逻辑，待项目负责人批准 3 行挂接钩子或采用独立网关端口反代后方可打通）**。

---

## 五、权威冻结基准核对摘要（`V9.2-Freeze-Baseline-r1`）

- **红线边界**：`20` 顶点（`verticesXZ`），面积 `140,000.0025㎡`（四舍五入 `140,000.0㎡`），周长 `1715.4164m`；`PLAT01` 覆写标高 `28.2m`。
- **空间分区**：`9` 个矩形建设分区（`V92-Z01..V92-Z09`，共 `36` 角点，合计 `68,420㎡`）+ `V92-Z10` 补集（`71,580.0025㎡`）。
- **规划实体与道路**：`54` 个规划实体（含 `#28M` 方案 A：`40.0×22.0×7.6m`，净内面积 `807.04㎡` = 大禅堂 `440㎡ / 88席` + 4 共修室 `256㎡ / 40席` + 走廊隔墙 `111.04㎡ / 0席`，主院 `128` 席 + 10 林舍 `#28S01..#28S10` `10` 席 = `138` 席；否决方案 B `44×24m / 154席`）与 `61` 条独立道路。
  - 注：`03_ENTITIES.json` 上游原文 `#28M.status` 为 `"NEEDS_APPROVAL"`，依据 `02_B28M_OPTION_A_DECISION_RECORD.md`，校验器必须验证原值未篡改且按冻结决策锁定 Option A。
- **容量与限流边界**：
  - 全寺访客同时承载：`Part A = 3,658`（Core17 `3,149` + Sec12 `371` + `#28` `138`），`Part B = 6,897`，`Part C 单批 = 488`（日翻台 `1,592`），合计 `11,043`；非访客后勤 `154` 严格剔除。
  - 日常同时目标 `3,000` / 法会峰值同时目标 `5,000`。
  - `V92-Z09`（通天云径与云海静修台圣巅区）：`#29` 云巅佛阁 `43` 席 + `PLAT01` (`V92-P09`) `244` 席 = **`287`** 硬上限；预警熔断阈值 `floor(287 * 0.9) = 258`（明确区分 `258` 预警与 `287` 硬上限）。

---

## 六、Phase 3A 计划新增与受控修改文件清单

1. **新增隔离源码目录（`src/v92Temple/`）**：
   - `types/v92Types.ts`
   - `config/v92FreezeConfig.ts`
   - `data/freezeDataLoader.ts`
   - `validation/freezeValidator.ts`
   - `terrain/MultiChunkGroundSampler.ts`
   - `capacity/CapacityStore.ts`
   - `capacity/InMemoryAtomicCapacityStore.ts`
   - `capacity/RedisCapacityStoreDesign.ts`
   - `capacity/CapacityGovernanceService.ts`
   - `presence/v92PresenceProtocol.ts`
   - `network/v92PresenceGateway.ts`
   - `protection/freezeGuard.ts`
   - `ui/V92TempleTestPage.tsx`
   - `tests/*.test.ts`（6 大类自动化测试集）
2. **唯一受控增量修改文件**：
   - `src/App.tsx`：仅追加 `V92TempleTestPage` 懒加载导入与 `<Route path="/v92-temple" ... />`（将在 `06_ROLLBACK_GUIDE.md` 给出精确反向补丁）。
3. **新增 Phase 3A 验收文档目录（`docs/v9.2-phase3a/`）**：
   - `BASELINE_SHA256.json`
   - `00_PRE_IMPLEMENTATION_AUDIT.md`（本文件）
   - `01_FREEZE_DATA_VALIDATION.md`
   - `02_MULTICHUNK_GROUND_SAMPLER.md`
   - `03_V92_TEST_ROUTE.md`
   - `04_PRESENCE_CAPACITY_GATEWAY.md`
   - `05_FREEZE_PROTECTION_AND_GIT_GATES.md`
   - `06_ROLLBACK_GUIDE.md`
   - `FINAL_PHASE3A_ACCEPTANCE_REPORT.md`
