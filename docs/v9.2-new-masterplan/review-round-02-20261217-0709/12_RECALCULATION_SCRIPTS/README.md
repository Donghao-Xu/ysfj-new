# 12_RECALCULATION_SCRIPTS 说明

本目录仅包含面向 `docs/v9.2-new-masterplan/review-round-02-20261217-0709/` 规划数据的只读独立复算脚本，不引用、不修改任何项目源码（`src/**`、`server.ts`）。

## 脚本清单

- `recalculate_all.ts`：读取同目录 `01_MASTER_BOUNDARY.json` 至 `05_CAPACITY_INPUTS.json`，独立执行：
  1. 20 顶点非凸总红线鞋带法与三角剖分双算面积、周长、自相交、共线检验；
  2. 9 矩形分区（36 角点）非凸包含、720 边对相交、180 点含、0.5m 密集网格与 Z10 补集校验；
  3. 全寺 54 实体主体/台基/檐口三层 AABB 碰撞与净距检验、分区归属、地形标高贴合、#28M 内部分区与 10 林舍间距检验；
  4. 全寺 61 条独立道路无重复边、L2D/L3D/平均坡度/最大坡度、建筑入侵、消防通道、Z=-145 坡度转折段及基于 `N-ENTRY-SOUTH` 的 3D BFS 单连通遍历；
  5. 山门三门洞外—#38 照壁—#03 大雄宝殿 3D 多射线视廊遮挡检验；
  6. 全寺容量分级隔离自动核算，并自动写入 `06_CAPACITY_RESULTS.csv` 与 `13_RAW_CALCULATION_LOGS/audit_run_log.txt`。

## 运行方式

```bash
npx tsx docs/v9.2-new-masterplan/review-round-02-20261217-0709/12_RECALCULATION_SCRIPTS/recalculate_all.ts
```
