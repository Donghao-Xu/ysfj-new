# 云上梵境 V9.2 Phase 2：总体规划数据纠错、独立复算与成果闭合说明

- **工作目录（唯一允许写入范围）**：`docs/v9.2-new-masterplan/review-round-02-20261217-0709/`
- **任务性质**：V9.2 全新大型汉传佛教山林寺院总体规划 Phase 2（全量数据纠错、独立复算、空间关系复核、容量重新核算及规划成果闭合）。
- **施工边界**：本轮仅进行规划成果闭合与只读源码/现状核查，**严禁修改任何既有源码（`src/**`、`server.ts`）、配置（`package.json`、`metadata.json`、`index.html`）、既有冻结文档（`docs/V7_3*`、`docs/v74*`、`docs/v80*`、`docs/v82*`）及资源（`public/**`）**；不执行 Build、Deploy、发布或运行态变更。

---

## 一、五态审查结论枚举规范

本轮所有报告、台账、JSON/CSV 及状态矩阵严格且仅使用以下 5 种标准状态：

1. **`PASS`**：已通过本次独立脚本/静态数学复算或已读取现状代码并得到确定实证的事项（**严禁将参数化 2D/AABB 数学复算冒充为 3D GLB 三角网实测**）。
2. **`FAIL`**：存在冲突、重叠、超限或无法闭合的缺陷项（本轮最终复算日志 `failCount = 0`，所有初审发现的道路重叠、入侵、超坡与笔误均已定位并闭合）。
3. **`PENDING`**：规划数据或软件架构接口已完成论证，但尚待后续施工阶段建模、接入、编码或联调验证（例如 54 个 V9.2 实体三维建模、61 条道路施工、`server.ts` 容量闸门实现）。
4. **`NEEDS_APPROVAL`**：涉及既有规划规模指标变更或立项选择，须由项目负责人正式拍板批准的事项（例如 `#28M` 维持 `40×22m/138席` 还是扩建至 `44×24m/154席`，以及三层审批路线中的基准冻结授权）。
5. **`NOT_APPLICABLE`**：超出本轮规划纯数学/空间论证范围或当前环境尚不具备条件的事项（例如真实 3D GLB 网格碰撞检测、建筑给排水/暖通/结构施工图深化、现实施工图荷载计算）。

---

## 二、十六项交付物总览

| 序号 | 文件路径 | 核心内容 |
| :--- | :--- | :--- |
| 01 | `00_README_AND_SCOPE.md` | 本说明与权限边界、状态字典、交付物索引 |
| 02 | `01_MASTER_BOUNDARY.json` | 20 顶点非凸简单多边形红线（`140,000.00㎡` 基准）与连续分段地形函数 `terrainY(x,z)` |
| 03 | `02_ZONES.json` | 9 个矩形建设分区（`36` 角点，`68,420㎡`）+ `V92-Z10` 补集分区（`71,580.0025㎡`） |
| 04 | `03_ENTITIES.json` | 全寺 `54` 个规划实体三维锚点、旋转角、主体/台基/檐口/门阶四组包络与内部核算 |
| 05 | `04_ROADS.json` | 严格拆分的 `61` 条独立道路（8 类）、三维路点、坡度、台阶与 52 节点单连通图 |
| 06 | `05_CAPACITY_INPUTS.json` | 严格剥离 Part A / 非访客辅助 / Part B（对齐 `03`/`04` 实测扣除）/ Part C 翻台参数 |
| 07 | `06_CAPACITY_RESULTS.csv` | `recalculate_all.ts` 自动导出的全寺逐项容量核算总表 |
| 08 | `07_GEOMETRY_AUDIT.md` | 红线、非凸分区、54 实体 3 层 AABB、重点殿堂/净距/视廊与人体尺度深度核查 |
| 09 | `08_ROAD_NETWORK_AUDIT.md` | 61 条道路全表、消防车坡度、Z=-145 转折、VR21 云径折返石阶及 BFS 序列审计 |
| 10 | `09_CAPACITY_AUDIT.md` | 3,000 常态/5,000 峰值承载力闭环核算、笔误纠正及 `server.ts` 10 条原子限流规范 |
| 11 | `10_SPECIAL_ZONES_AUDIT.md` | `#28` 静修院、`POND01` 莲池、`#25/#26/#37` 塔林、`#29/PLAT01` 云海台专项审计 |
| 12 | `11_STATUS_MATRIX.md` | 规划数学、空间几何、现有软件（`server.ts`/V7.4/GLB/音频）诚实状态矩阵 |
| 13 | `12_RECALCULATION_SCRIPTS/` | 独立只读复算脚本 `recalculate_all.ts` 与运行说明 `README.md` |
| 14 | `13_RAW_CALCULATION_LOGS/audit_run_log.txt` | `npx tsx` 实跑输出的原始无删改复算日志（`failCount = 0`） |
| 15 | `14_CHANGELOG.md` | 全部纠偏清单（A/B/C/D 问题、36/36 角点、64->61 路网收口、Part B 实测同步等） |
| 16 | `15_FINAL_REVIEW_REPORT.md` | 十八章节综合终审报告与三层分层审批建议 |

---

## 三、既有代码库现状核查基线（100% 只读参考）

1. **V7.2 / V7.3 冻结边界**：`docs/V7_3_ACCEPTANCE_AND_CODE_FREEZE.md` 明确冻结核心模块与既有基准，本轮零触碰。
2. **V7.4 现状**：`src/v74Temple/` 目录下共 `18` 个源码文件（含 `v74BaselineData.ts`、`v74CollisionConfig.ts`、`v74TerrainBuilder.ts`、`v74RoadBuilder.ts`、`V74TempleScene.ts` 等），代表旧版中小尺度寺院，与本轮 V9.2 140,000㎡ 新总图严格物理隔离。
3. **碰撞与地面胶囊体规范**：`src/spatial/spatialCollisionSystem.ts` 与 `src/spatial/spatialGroundDetector.ts` 中 `V74_WALKER_SPEC` 为胶囊体 `height = 1.72m`、`radius = 0.30m`（直径 `0.60m`）、`eyeHeight = 1.62m`、`stepOffset = 0.28m`、`walkableNormalY >= 0.38`；本报告将其与 `170cm` 人体参照标准严格区隔并列对比。
4. **服务端并发与资源现状**：`server.ts`（`1,065` 行）当前仅维护 `visitors` 在线表与 `SOLO_ROOM_IDS`（`#28-solo-01`..`#28-solo-10`，`22_000ms` TTL 锁），尚无全寺 `3,000/5,000` 准入上限与各殿堂并发锁；`public/models/ai-temple-lab/` 仅存 `8` 个占位 `.glb` 模型；`public/audio/v80/` 尚不存在（`0/18` 音轨）。
