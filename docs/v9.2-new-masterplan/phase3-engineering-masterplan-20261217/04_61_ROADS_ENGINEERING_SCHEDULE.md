# 04_61_ROADS_ENGINEERING_SCHEDULE：61 条独立道路、52 节点路网与登山云径工程方案

本清单严格依据 `04_ROADS.json`（SHA-256 已验真）编制，全寺精确维持 **`61` 条独立道路实体（`8` 大类）**、**`52` 个三维连通节点**、**总二维水平长 `3,353.94 m`**、**总三维路径长 `3,358.19 m`**、**道路毛投影总面积 `11,674.21 ㎡`**、`dupEdges = 0`、`intrusions = 0`。当前 3D 路面工程施工状态为 **`PENDING`**。

---

## 一、8 大类道路工程技术指标汇总

| 序号 | 分类编码 (`category`) | 独立条数 | 2D 总长 (m) | 3D 总长 (m) | 投影面积 (㎡) | 路面宽范围 (m) | 铺装与工程构造标准 |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `imperial-axis`（御道中轴） | `5` | `200.40` | `200.40` | `1,215.68` | `5.0 ~ 8.0` | 御道花岗岩大条石中铺+两侧青石平铺，含 `#01/#02` 门阶（`8`/`10` 级） |
| 2 | `courtyard-cross`（庭院横道） | `9` | `303.75` | `303.75` | `973.43` | `2.6 ~ 3.6` | 青石板满铺，`#38` 绕壁双侧道、`VR02-REST` 绕避 `#30` 南缘 |
| 3 | `wing-corridor`（厢房连廊与阶道） | `12` | `696.75` | `697.13` | `2,112.29` | `2.4 ~ 5.2` | 连廊花岗岩条石+`VR13` 北上院丹陛梯（`5.2m` 宽、`16` 级、`32.00%` 坡） |
| 4 | `fire-lane`（消防应急通道） | `3` | `755.34` | `755.49` | `4,154.34` | `5.5` | 重载加厚花岗岩条石路面，全线坡度严格 **`<= 6.00%`**，零台阶可通车 |
| 5 | `garden-waterfront`（莲池园林亲水路） | `3` | `299.21` | `299.51` | `801.21` | `2.6 ~ 2.8` | 绕避 `#04` 北缘及 `POND01` 北岸退距 `2.50m`，竹苔石+`VR18-LINK` 16 级台阶 |
| 6 | `meditation-link`（静修院与十林舍支路） | `12` | `490.31` | `490.31` | `969.35` | `1.8 ~ 3.4` | 严格独立保留 `10` 条林舍小径（`B15..B17`, `B31`, `B34..B39`），竹苔小青石 |
| 7 | `rear-mountain-trail`（后山塔林及环山步道） | `16` | `500.18` | `500.77` | `1,167.12` | `2.2 ~ 3.8` | 严格保留 `VR20R1-S1..S5` / `VR20R2-S6..S10`（`6.20%`）及跨 `Z=-145` 转折 `VR20M`（`11.40%`） |
| 8 | `cloud-summit-stair`（通天云径登山石阶） | `1` | `107.99` | `110.83` | `280.78` | `2.6` | 纯步行 `7` 梯段（`160` 级 × `0.14m`）+ `6` 水平歇脚平台（`25.80%` max），双向 `1.2m` 石栏 |
| **合计** | **8 大类** | **`61`** | **`3,353.94`** | **`3,358.19`** | **`11,674.21`** | `1.8 ~ 8.0` | **52/52 节点 3D 单连通，零侵入，零重复边** |

---

## 二、全寺 61 条独立道路工程明细总表（逐条核自 `04_ROADS.json`）

| 序号 | 道路 ID | 分类 | 分区 | 起讫节点 | 宽(m) | 2D长(m) | 3D长(m) | 投影面积(㎡) | 平均坡度 | 最大分段坡 | 台阶/平台 | 铺装材质 |
| :-: | :--- | :--- | :---: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |
| 1 | `VR01` | `imperial-axis` | `V92-Z01` | `N-ENTRY-SOUTH` -> `N-STELE-CROSS` | 6.0 | 40.00 | 40.00 | 240.00 | 0.00% | 0.00% | 0 / 0 | `granite-imperial` |
| 2 | `VR02` | `imperial-axis` | `V92-Z01` | `N-STELE-CROSS` -> `N-SHANMEN-S` | 8.0 | 23.00 | 23.00 | 184.00 | 0.00% | 0.00% | 0 / 0 | `granite-imperial` |
| 3 | `VR04` | `imperial-axis` | `V92-Z02` | `N-SHANMEN-S` -> `N-WALL-S` | 5.4 | 23.70 | 23.70 | 127.98 | 0.00% | 0.00% | 8 / 1 | `granite-imperial` |
| 4 | `VR07` | `imperial-axis` | `V92-Z03` | `N-WALL-N` -> `N-TIANWANG-N` | 5.0 | 45.70 | 45.70 | 228.50 | 0.00% | 0.00% | 10 / 1 | `granite-imperial` |
| 5 | `VR08` | `imperial-axis` | `V92-Z03` | `N-TIANWANG-N` -> `N-AXIS-CORE` | 6.4 | 68.00 | 68.00 | 435.20 | 0.00% | 0.00% | 0 / 0 | `granite-imperial` |
| 6 | `VR02-W` | `courtyard-cross` | `V92-Z01` | `N-STELE-CROSS` -> `N-STELE-W` | 3.6 | 20.80 | 20.80 | 74.88 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 7 | `VR02-E` | `courtyard-cross` | `V92-Z01` | `N-STELE-CROSS` -> `N-STELE-E` | 3.6 | 20.80 | 20.80 | 74.88 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 8 | `VR02-REST` | `courtyard-cross` | `V92-Z01` | `N-STELE-E` -> `N-REST-S` | 2.6 | 23.61 | 23.61 | 61.38 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 9 | `VR05-W` | `courtyard-cross` | `V92-Z02` | `N-WALL-S` -> `N-WALL-N` | 3.4 | 39.63 | 39.63 | 134.73 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 10 | `VR05-E` | `courtyard-cross` | `V92-Z02` | `N-WALL-S` -> `N-WALL-N` | 3.4 | 39.63 | 39.63 | 134.73 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 11 | `VR06-W` | `courtyard-cross` | `V92-Z02` | `N-WALL-N` -> `N-DRUM-E` | 3.2 | 37.40 | 37.40 | 119.66 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 12 | `VR06-E` | `courtyard-cross` | `V92-Z02` | `N-WALL-N` -> `N-BELL-W` | 3.2 | 37.40 | 37.40 | 119.66 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 13 | `VR09-W` | `courtyard-cross` | `V92-Z03` | `N-MID-CROSS` -> `N-WING-W` | 3.0 | 42.25 | 42.25 | 126.75 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 14 | `VR09-E` | `courtyard-cross` | `V92-Z03` | `N-MID-CROSS` -> `N-WING-E` | 3.0 | 42.25 | 42.25 | 126.75 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 15 | `VR10-W` | `wing-corridor` | `V92-Z04` | `N-AXIS-CORE` -> `N-TRIPLE-W` | 3.8 | 39.25 | 39.25 | 149.15 | 0.00% | 0.00% | 0 / 0 | `granite-flagstone` |
| 16 | `VR10-E` | `wing-corridor` | `V92-Z04` | `N-AXIS-CORE` -> `N-TRIPLE-E` | 3.8 | 39.25 | 39.25 | 149.15 | 0.00% | 0.00% | 0 / 0 | `granite-flagstone` |
| 17 | `VR11-W1` | `wing-corridor` | `V92-Z03` | `N-DRUM-E` -> `N-WING-W` | 3.0 | 69.80 | 69.80 | 209.41 | 0.00% | 0.00% | 0 / 0 | `cloister-stone` |
| 18 | `VR11-W2` | `wing-corridor` | `V92-Z03` | `N-WING-W` -> `N-TRIPLE-W` | 3.0 | 62.00 | 62.00 | 186.00 | 0.00% | 0.00% | 0 / 0 | `cloister-stone` |
| 19 | `VR11-E1` | `wing-corridor` | `V92-Z03` | `N-BELL-W` -> `N-WING-E` | 3.0 | 69.80 | 69.80 | 209.41 | 0.00% | 0.00% | 0 / 0 | `cloister-stone` |
| 20 | `VR11-E2` | `wing-corridor` | `V92-Z03` | `N-WING-E` -> `N-TRIPLE-E` | 3.0 | 62.00 | 62.00 | 186.00 | 0.00% | 0.00% | 0 / 0 | `cloister-stone` |
| 21 | `VR11-RESTW` | `wing-corridor` | `V92-Z03` | `N-WING-W` -> `N-REST-W` | 2.4 | 49.05 | 49.05 | 117.72 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 22 | `VR12-W` | `wing-corridor` | `V92-Z04` | `N-TRIPLE-W` -> `N-REAR-C` | 3.4 | 52.25 | 52.25 | 177.65 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 23 | `VR12-E` | `wing-corridor` | `V92-Z04` | `N-TRIPLE-E` -> `N-REAR-C` | 3.4 | 52.25 | 52.25 | 177.65 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 24 | `VR13` | `wing-corridor` | `V92-Z05` | `N-REAR-C` -> `N-DHARMA-S` | 5.2 | 10.50 | 10.87 | 54.60 | 22.86% | 32.00% | 16 / 1 | `granite-imperial` |
| 25 | `VR14-W` | `wing-corridor` | `V92-Z05` | `N-DHARMA-S` -> `N-DHARMA-N` | 2.6 | 95.30 | 95.30 | 247.78 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 26 | `VR14-E` | `wing-corridor` | `V92-Z05` | `N-DHARMA-S` -> `N-DHARMA-N` | 2.6 | 95.30 | 95.30 | 247.78 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 27 | `VR16W` | `fire-lane` | `V92-Z10` | `N-STELE-W` -> `N-REAR-GATE-W` | 5.5 | 348.25 | 348.32 | 1915.38 | 0.78% | 6.00% | 0 / 0 | `granite-flagstone` |
| 28 | `VR17E` | `fire-lane` | `V92-Z10` | `N-STELE-E` -> `N-REAR-GATE-E` | 5.5 | 356.25 | 356.32 | 1959.38 | 0.76% | 6.00% | 0 / 0 | `granite-flagstone` |
| 29 | `VR15N` | `fire-lane` | `V92-Z08` | `N-REAR-GATE-W` -> `N-REAR-GATE-E` | 5.5 | 50.83 | 50.84 | 279.58 | 0.00% | 2.77% | 0 / 0 | `granite-flagstone` |
| 30 | `VR18-POND` | `garden-waterfront` | `V92-Z06` | `N-TRIPLE-E` -> `N-LOTUS-NW` | 2.8 | 116.25 | 116.25 | 325.50 | 0.00% | 0.00% | 0 / 0 | `bluestone` |
| 31 | `VR18-TEA` | `garden-waterfront` | `V92-Z06` | `N-LOTUS-NW` -> `N-GARDEN-SE` | 2.6 | 129.30 | 129.30 | 336.18 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 32 | `VR18-LINK` | `garden-waterfront` | `V92-Z06` | `N-LOTUS-NW` -> `N-REAR-GATE-E` | 2.6 | 53.66 | 53.96 | 139.53 | 5.05% | 25.00% | 16 / 1 | `mountain-granite` |
| 33 | `VR16-MAIN` | `meditation-link` | `V92-Z07` | `N-WING-E` -> `N-ZEN-GATE` | 3.4 | 34.75 | 34.75 | 118.15 | 0.00% | 0.00% | 0 / 0 | `granite-flagstone` |
| 34 | `VR16-COURTYARD` | `meditation-link` | `V92-Z07` | `N-ZEN-NE` -> `N-ZEN-SE` | 2.4 | 52.00 | 52.00 | 124.80 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 35 | `VR16-B15` | `meditation-link` | `V92-Z07` | `N-ZEN-GATE` -> `N-ZEN-NE` | 1.8 | 66.97 | 66.97 | 120.54 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 36 | `VR16-B16` | `meditation-link` | `V92-Z07` | `N-ZEN-GATE` -> `N-ZEN-SE` | 1.8 | 62.99 | 62.99 | 113.38 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 37 | `VR16-B17` | `meditation-link` | `V92-Z07` | `N-ZEN-NE` -> `N-S03` | 1.8 | 21.70 | 21.70 | 39.06 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 38 | `VR17-B31` | `meditation-link` | `V92-Z07` | `N-ZEN-NE` -> `N-S04` | 1.8 | 15.70 | 15.70 | 28.26 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 39 | `VR17-B34` | `meditation-link` | `V92-Z07` | `N-ZEN-SE` -> `N-S05` | 1.8 | 21.70 | 21.70 | 39.06 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 40 | `VR17-B35` | `meditation-link` | `V92-Z07` | `N-ZEN-SE` -> `N-S06` | 1.8 | 17.70 | 17.70 | 31.86 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 41 | `VR17-B36` | `meditation-link` | `V92-Z07` | `N-ZEN-NE` -> `N-S07` | 1.8 | 51.70 | 51.70 | 93.06 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 42 | `VR17-B37` | `meditation-link` | `V92-Z07` | `N-ZEN-NE` -> `N-S08` | 1.8 | 45.70 | 45.70 | 82.26 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 43 | `VR17-B38` | `meditation-link` | `V92-Z07` | `N-ZEN-SE` -> `N-S09` | 1.8 | 51.70 | 51.70 | 93.06 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 44 | `VR17-B39` | `meditation-link` | `V92-Z07` | `N-ZEN-SE` -> `N-S10` | 1.8 | 47.70 | 47.70 | 85.86 | 0.00% | 0.00% | 0 / 0 | `bamboo-moss-stone` |
| 45 | `VR19-GATE` | `rear-mountain-trail` | `V92-Z08` | `N-DHARMA-N` -> `N-PAGODA-S` | 3.8 | 15.20 | 15.23 | 57.76 | 6.53% | 7.38% | 6 / 1 | `mountain-granite` |
| 46 | `VR19-LOOPW` | `rear-mountain-trail` | `V92-Z08` | `N-PAGODA-S` -> `N-PAGODA-N` | 2.6 | 53.00 | 53.06 | 137.80 | 3.63% | 6.20% | 12 / 2 | `mountain-granite` |
| 47 | `VR19-LOOPE` | `rear-mountain-trail` | `V92-Z08` | `N-PAGODA-S` -> `N-PAGODA-N` | 2.6 | 53.00 | 53.06 | 137.80 | 3.63% | 6.20% | 12 / 2 | `mountain-granite` |
| 48 | `VR19` | `rear-mountain-trail` | `V92-Z08` | `N-PAGODA-N` -> `N-EAST-INFLECT` | 2.2 | 95.32 | 95.43 | 209.70 | 0.36% | 11.41% | 18 / 2 | `bamboo-moss-stone` |
| 49 | `VR19W` | `rear-mountain-trail` | `V92-Z08` | `N-PAGODA-N` -> `N-WEST-INFLECT` | 2.2 | 92.64 | 92.74 | 203.80 | 0.40% | 11.41% | 18 / 2 | `mountain-granite` |
| 50 | `VR20R1-S1` | `rear-mountain-trail` | `V92-Z10` | `N-EAST-TRAIL-0` -> `N-EAST-TRAIL-1` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 51 | `VR20R1-S2` | `rear-mountain-trail` | `V92-Z10` | `N-EAST-TRAIL-1` -> `N-EAST-TRAIL-2` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 52 | `VR20R1-S3` | `rear-mountain-trail` | `V92-Z10` | `N-EAST-TRAIL-2` -> `N-EAST-TRAIL-3` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 53 | `VR20R1-S4` | `rear-mountain-trail` | `V92-Z10` | `N-EAST-TRAIL-3` -> `N-EAST-TRAIL-4` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 54 | `VR20R1-S5` | `rear-mountain-trail` | `V92-Z10` | `N-EAST-TRAIL-4` -> `N-EAST-INFLECT` | 2.2 | 12.50 | 12.52 | 27.50 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 55 | `VR20M` | `rear-mountain-trail` | `V92-Z10` | `N-EAST-INFLECT` -> `N-SUMMIT-BASE` | 2.2 | 85.53 | 85.55 | 188.16 | 0.17% | 11.40% | 4 / 0 | `mountain-granite` |
| 56 | `VR20R2-S6` | `rear-mountain-trail` | `V92-Z10` | `N-WEST-TRAIL-0` -> `N-WEST-TRAIL-1` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 57 | `VR20R2-S7` | `rear-mountain-trail` | `V92-Z10` | `N-WEST-TRAIL-1` -> `N-WEST-TRAIL-2` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 58 | `VR20R2-S8` | `rear-mountain-trail` | `V92-Z10` | `N-WEST-TRAIL-2` -> `N-WEST-TRAIL-3` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 59 | `VR20R2-S9` | `rear-mountain-trail` | `V92-Z10` | `N-WEST-TRAIL-3` -> `N-WEST-TRAIL-4` | 2.2 | 10.00 | 10.02 | 22.00 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 60 | `VR20R2-S10` | `rear-mountain-trail` | `V92-Z10` | `N-WEST-TRAIL-4` -> `N-WEST-INFLECT` | 2.2 | 13.00 | 13.02 | 28.60 | 6.20% | 6.20% | 0 / 0 | `mountain-granite` |
| 61 | `VR21` | `cloud-summit-stair` | `V92-Z09` | `N-SUMMIT-BASE` -> `N-SUMMIT-TOP` | 2.6 | 107.99 | 110.83 | 280.78 | 20.74% | 25.80% | 160 / 6 | `mountain-granite` |

---

## 三、关键路网工程构造规范

1. **三段式 5.5m 消防车应急通道（`VR16W / VR17E / VR15N`）**：
   - 全宽 `5.5 m`，最小转弯半径处须配置平顺倒角，纵坡上限严格锁定 **`<= 6.00%`**（`VR16W`/`VR17E` 实算最大 `6.00%`，`VR15N` `2.77%`），表面与建筑台基退距安全，**严禁设置任何台阶或路桩阻车**（可设电动可降防火石墩，碰撞逻辑仅作低矮提示或不阻碍应急巡检）。
2. **`VR21` 通天云径纯步行登山石阶（严禁加装电梯/缆车）**：
   - 按传统山林寺院步行仪轨建造，**严格禁止任何机械电梯、自动扶梯或索道缆车**；
   - 构造规范：自 `N-SUMMIT-BASE`（`Y = +5.80 m`）折返升至 `N-SUMMIT-TOP`（`PLAT01` 顶面 `Y = +28.20 m`），总爬升 **`22.40 m`**，拆分为 **`7` 个连续梯段（总计 `160` 级台阶，单级踏步高 `0.140 m`，踏步深 `>= 0.54 m`）+ `6` 座 `0.00%` 纯水平歇脚平台**；
   - 最大分段坡度精确锁在 **`25.80%`**（满足登山步梯 `<= 28%` 安全红线，`0.14m` 远低于 `V74_WALKER_SPEC.stepOffset = 0.28m` 跨步上限），两侧加装 **`1.20 m` 高条石望柱护栏**与防滑剁斧面；
   - 碰撞代理按“平滑斜坡斜面走坡层 + 视觉真踏步网格”双层构建，保证第一人称步行上山无抖动卡脚。
3. **转折线与接驳阶梯构造（`VR13 / VR18-LINK / VR19 / VR19W / VR20M`）**：
   - `VR13`（`5.2m` 宽，连接 `Z=-42` 与 `Z=-49` 北上院台地，高差 `+2.40m`）：`16` 级御道丹陛石阶（单级 `0.15m`）+ 中间雕龙御路石（不可踩滑面设防滑侧阶）；
   - `VR20M` 跨 `Z=-145` 转折处准确实现 `11.40%` 坡率转折；`VR19/VR19W` 各设 `18` 级防滑石阶与 `2` 处休息平台（最大段坡 `11.41%`）；
   - 所有路面统一执行 `terrainY(x,z) + 0.02m` 微抬防 Z-fighting，并于路缘两侧设 `0.18m` 宽青石路牙与排水边沟。
