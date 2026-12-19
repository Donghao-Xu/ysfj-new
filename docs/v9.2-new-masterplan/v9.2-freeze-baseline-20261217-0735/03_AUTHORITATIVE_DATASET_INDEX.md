# 03_AUTHORITATIVE_DATASET_INDEX：V9.2 权威基准 `01`—`06` 数据集索引与校验指纹

本索引正式锁定 **`docs/v9.2-new-masterplan/review-round-02-20261217-0709/`** 内的 `01`–`06` 六份数据文件为 **V9.2 唯一权威总体规划基准数据集（版本：`V9.2-Freeze-Baseline-r1`，冻结日期：`2026-12-17`）**。为保持对 Phase 2 原始交付物的绝对零覆写，本索引以 SHA-256 校验指纹锁定原件，并附本轮冻结补充约束说明。

---

## 一、`01`—`06` 权威数据集文件清单

| 序号 | 权威文件路径（相对仓库根目录） | 核心数据体量与作用 | SHA-256 校验指纹（防篡改锁定） | 冻结补充绑定说明 |
| :-: | :--- | :--- | :--- | :--- |
| `01` | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/01_MASTER_BOUNDARY.json` | 20 顶点非凸红线（`140,000.00㎡` 基准，周长 `1,715.4164m`）与连续分段地形函数 `terrainY(x,z)` | `1eb2ebca9193f0cacf57b417a61252443c56586edeca76579ac0620ee6d607c4` | 红线顶点 `V06.x = 186.8667`（4 位保留）与理论值 `186 + 13/15` 均已纳入连续几何双模型证明 |
| `02` | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/02_ZONES.json` | 9 个矩形建设分区（`V92-Z01..Z09`，36 角点，`68,420㎡`）+ `V92-Z10` 补集（`71,580.0025㎡`） | `daa5f7ffcc633846a8b1e2cae54d176a28b7269ad3c607c298c5ccf14066c30a` | 连续包含性已通过 `04_CONTINUOUS_GEOMETRY_PROOF_AND_STATUS.md` 精确 `BigInt` Jordan 曲线定理证明 |
| `03` | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/03_ENTITIES.json` | 全寺 `54` 个实体三维锚点、旋转角、主体/台基/檐口/门阶四层包络与内部净面积核算 | `e9b6ac204940f7d37f05001bc831788783937a5a0f997e06a4fadb2349e14b6d` | 原件 `#28M` 参数即为 `40×22m` / `807.04㎡`；按 `02_B28M_OPTION_A_DECISION_RECORD.md` 正式定案为**方案 A 冻结基准**（原 `NEEDS_APPROVAL` 标签仅作历史保留，扩建案已否决） |
| `04` | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/04_ROADS.json` | 严格拆分的 `61` 条独立道路（`8` 类），三维路点、坡度、台阶及 `52` 节点单连通图 | `41570e75759c79467278c915784a1181496c3089ee1c9204a290cb2dac7e4014` | 全带宽（`centerline ± width/2`）连续红线包含已获精确 `BigInt` 零违规证明 |
| `05` | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/05_CAPACITY_INPUTS.json` | 严格隔离的 Part A（`3,658`）、非访客辅助（`154` 剔除）、Part B（`6,897`）、Part C（`488`/`1,592`）输入表 | `336286ebc02387cbe541114feef37a9ae00a2199491641e1114b13de31c976e5` | 必须联同 `05_CAPACITY_UNIFIED_AND_ABC_CLASSIFICATION.md` 共同生效，严守 `3,000/5,000` 同时在场目标与禁止混淆日翻台之红线 |
| `06` | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/06_CAPACITY_RESULTS.csv` | 由 `recalculate_all.ts` 自动生成的全寺 51 条目容量明细及总汇表 | `6297303c5f7d8a4e04a9e82441490f7ac72ca70dd47ae3ef4807256e1a313a50` | 同时瞬时访客承载力 `11,043` 人；`PartC` 标明 `SEPARATE`，`NonVisitor` 标明 `Included=NO` |

---

## 二、关联复算脚本与冻结校验工具索引

1. **Phase 2 综合复算脚本（只读原件）**：
   - `docs/v9.2-new-masterplan/review-round-02-20261217-0709/12_RECALCULATION_SCRIPTS/recalculate_all.ts`（SHA-256: `59e20a63733447bb8d1fb84dd732454f74a512f0a6a4067ab1fbf121835f3a5f`）
   - 原始日志：`docs/v9.2-new-masterplan/review-round-02-20261217-0709/13_RAW_CALCULATION_LOGS/audit_run_log.txt`（`failCount = 0`）
2. **Freeze Baseline 连续几何补充证明脚本（本轮新增）**：
   - `docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/scripts/prove_continuous_containment.ts`
   - 证明日志：`docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/logs/continuous_proof_log.txt`（`EXACT_CONTINUOUS_CONTAINMENT_PROVEN`）
