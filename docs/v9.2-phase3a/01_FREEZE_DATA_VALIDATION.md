# 01_FREEZE_DATA_VALIDATION：V9.2 冻结基准数据接入与一致性校验说明

- **实现模块**：
  - `src/v92Temple/config/v92FreezeConfig.ts`
  - `src/v92Temple/data/freezeDataLoader.ts`（浏览器/同构只读加载器）
  - `src/v92Temple/data/freezeDataNodeLoader.ts`（Node 文件系统加载器 + SHA-256 原字节校验）
  - `src/v92Temple/validation/freezeValidator.ts`（严格一致性与方案 A 裁决校验器）
- **权威数据源**：
  - `docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/00_FREEZE_BASELINE_MANIFEST.json`
  - `docs/v9.2-new-masterplan/review-round-02-20261217-0709/01..06`

---

## 一、只读加载架构与防篡改原则

1. **零覆写加载**：浏览器端通过静态只读 JSON 导入读取权威文件；Node 端直接从磁盘读取 `00_FREEZE_BASELINE_MANIFEST.json` 与 `01..06` 全量原始文件并逐一计算 SHA-256。
2. **绝不自动纠偏掩盖冲突**：若任何字段计数、容量、面积或 `#28M` 规格发生偏离，`validateFrozenBundle()` 立即把对应条目与 `overallStatus` 置为 **`BLOCKED`** 并产出冲突报告，绝不自动修改参数。

---

## 二、核心校验项与锁定逻辑

| 校验代码 | 校验对象 | 冻结锁定规则 | 冲突处理 |
| :--- | :--- | :--- | :--- |
| `CHK-MANIFEST-VERSION` | 基线版本 | 必须为 `V9.2-Freeze-Baseline-r1` | 不一致即 `BLOCKED` |
| `CHK-DATASET-SHA256` | `01..06` 原文件 SHA-256 | Node 端严格核对 6 项十六进制摘要（`1eb2eb...` 等） | 任一字节变动即 `BLOCKED` |
| `CHK-BOUNDARY-01` | `01_MASTER_BOUNDARY.json` | 20 顶点、`140,000.0025㎡`（保留两位小数 `140,000.00㎡`）、`PLAT01 Y=28.2m` | 偏离即 `BLOCKED` |
| `CHK-ZONES-02` | `02_ZONES.json` | 9 个矩形分区（36 角点，合计 `68,420㎡`）+ `V92-Z10` 补集（`71,580.0025㎡`） | 偏离即 `BLOCKED` |
| `CHK-ENTITIES-COUNT` | `03_ENTITIES.json` | `54` 个实体完整加载 | 偏离即 `BLOCKED` |
| `CHK-B28M-OPTION-A` | `#28M` 方案 A 裁决 | 锁定 `40.0×22.0×7.6m`、内净 `807.04㎡`（`440+256+111.04`）、主院 `128` 席 + 10 林舍 `#28S01..#28S10` `10` 席 = **`138` 席**；显式拒收 `44×24m / 154席` 方案 B | 传入方案 B 立即 `BLOCKED` |
| `CHK-ROADS-04` | `04_ROADS.json` | `61` 条独立道路，所有 `passThroughPortals` 与 `connectedBuildings` 命中 54 实体 | 断链或合并即 `BLOCKED` |
| `CHK-CAPACITY-05-06` | `05_CAPACITY_INPUTS.json` + `06_CAPACITY_RESULTS.csv` | **同时在场合计（A+B）= `10,555`**（`Part A=3,658` + `Part B=6,897`）；`Part C` 餐饮茶寮单批 `488` / 日翻台 `1,592` **仅作周转人数，严禁并入 A+B**；非访客后勤 `154` 严格剔除；日常/峰值目标 `3,000 / 5,000`；`V92-Z09` 预警/硬上限 **`258 / 287`**（注：只读交叉核对上游 `06_CAPACITY_RESULTS.csv` SUMMARY 行 `11,043 = A+B+C单批`，不把它作为 `A+B` 同时在场容量） | 口径混淆或混入 `154`/`Part C` 即 `BLOCKED` |
| `CHK-PENDING-PRESERVED` | `03` & `04` 状态字段 | 54 实体 / 61 道路之 3D 施工状态诚实保留 `PENDING`（`#28M` 原文 `NEEDS_APPROVAL` 不篡改原档，结合裁决记录锁定方案 A） | 禁止把未施工标 `PASS` |
