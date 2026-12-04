# 云上梵境 V7.4：全寺阶梯系统几何结构、石材收口、平台衔接与行走碰撞一体化专项整改报告

## 一、整改范围与核心原则

本轮专项整改针对 `/v74-temple` 独立场景中的全寺阶梯、垂带石收口、转角/歇脚平台、路阶与台地衔接、路面法线及人物胶囊行走碰撞系统进行底层根因定位与重构。

- **冻结模块零修改验证**：通过 `sha256sum` 校验 `src/aiTempleLab/**`、`src/components/AiTempleSceneRenderer.tsx`、`src/pages/AiTempleLabPage.tsx` 共 18 个冻结文件，**18/18 全部 `OK`**（`#03 大雄宝殿` 与 `#04 观音殿` 原生几何、丹陛与材质零修改）。
- **规划基准保留**：27 栋建筑坐标与朝向、40 条道路网络、`R21` 通天云径 **92 级**、`SL-04` 后山门石阶 **20 级**、人物胶囊半径 `0.30m` 与抬脚高度 `stepOffset = 0.28m` 均严格保留。
- **单一数据源（SSOT）**：所有道路阶梯、平台多边形、坡面衔接带、护栏与碰撞体积均由 `V74_ROAD_STAIR_MASTER`（`src/v74Temple/v74StairBuilder.ts`）统一生成，渲染、地形削坡与碰撞共用同一组三维坐标。

---

## 二、问题根因与底层修复方案

### 1. 阶面条纹异常与摩尔纹闪烁
- **根因**：原建筑与道路台阶复用高频周期正弦条纹石材贴图，近景/斜视角下触发各向异性滤波干涉与斑马条纹，且缺少分离的踏面/踢面/垂带石 PBR 通道。
- **修复**（`src/v74Temple/v74Materials.ts`）：
  - 新建各向同性 512×512 手工锤面花岗岩 PBR 贴图组（`stairTread`、`stairRiser`、`stairCheek`），采用多倍频各向同性值噪声与微倒角块石缝隙，彻底消除周期正弦条纹。
  - 为 `R20` 后山林道重建暖灰褐山岩碎石路面贴图（`earthTrailMap`），避免颜色乘算暗色 `outerGround.map` 导致 `R20` 路面发黑。

### 2. 台阶垂带石（Cheek Walls）斜向穿插、尖角与悬空
- **根因**：旧版 `BoxGeometry` 旋转盒子垂带石绕斜率中心旋转，造成上下端产生不规则三角形尖角穿出踏步前沿或悬空。
- **修复**（`src/v74Temple/v74StairBuilder.ts`、`src/v74Temple/v74BuildingBuilder.ts`）：
  - 新增 `buildUnifiedStairFlight` 与垂直裁剪斜棱柱 `buildSlopedPrismCheek`：沿踏步倾角斜切顶面、水平截齐底端收口、竖直截齐起止端面，并与底层高程向下延伸形成实心护坡裙边。
  - 统一升级 `#01、#02、#05–#08、#13–#26` 阶梯与垂带石，同时为 `#02`、`#24` 补齐望柱，确保 `#03、#04` 冻结逻辑零触碰。

### 3. 道路带状几何顶面法线反转（导致路面隐形与射线失落）
- **根因**：`src/v74Temple/v74RoadBuilder.ts` 中 `buildContinuousRibbonGeometry` 顶点绕序错误，顶面三角形实际朝向 `-Y`（向下），导致正面剔除后顶面不可见，且向下垂直射线穿漏至地形。
- **修复**：引入 `pushOrientedQuad` 显式校验顶面 `(0, +1, 0)` 向上法线与侧裙向外法线，彻底恢复 `R01`、`R14`、`R18`、`SL-04-south-apron` 及 `R20` 顶面渲染与物理支撑。

### 4. 转角平台、分叉节点与护栏穿插（Sutherland-Hodgman 斜接收敛）
- **修复**（`src/v74Temple/v74StairBuilder.ts`、`src/v74Temple/v74RoadBuilder.ts`）：
  - 新增 `buildMiteredLandingPolygon` 与半平面裁剪，确保折返观云坪（`R21-turn-1/2/3`）与入/出/支线梯段边缘严格共面、零三角形重叠。
  - 将 `R21-L1-mid` 升级为 `2.5m` 四向全通交叉坪（`openAllEdges: true`），将 `R20` 北山脊步道 cleanly 拆分为 `r20WestJoin`（`[-4.06, 5.7374, -90.682]`）与 `r20EastJoin`（`[-2.038, 5.7374, -91.548]`），并将 `R20-WN` 绕行至 `R21-SPUR-25` 南侧（`[-19.8, 6.02, -87.5] -> r20WestJoin`），彻底杜绝步道穿刺阶梯垂带石与木护栏。
  - 调整 `SL-04-north-flight-2` 顶端（`Z=-66.80`）严格齐平 `R18` 南沿（`-68.0 + 1.2`），对齐 `SL-04` 石灯至 `Z=-64.05`，并锚固山道石灯底座入坡 `-0.95m` 消除悬空。
  - 调整 `R15-W` / `R15-E` 至 `Z=-38.36`（宽 `2.08m`），使南沿 `-37.32m` 严格落于 `z07-upper-dharma-terrace-deck` 台面与挡土墙内侧、北沿 `-39.40m` 对齐 `#20` 藏经阁台基外缘，消除悬挑。
  - 将 `R21-SPUR-25` 止于 `[-24.0, 6.0, -90.6]`（避开 `#25` 旋转柱础），将 `R19-EB` 止于 `[25.5, 0.62, -33.6]`（直落加宽后的 `z06-waterside-stone-deck`）。

### 5. 山地路廊削坡与人物胶囊碰撞闭环
- **修复**（`src/v74Temple/v74TerrainBuilder.ts`、`src/v74Temple/v74CollisionConfig.ts`）：
  - 在 `sampleV74TerrainHeight` 中通过 `sampleV74SteppedCorridorY` 将全山道走廊路基统一削低至踏面/平台下方 `-0.26m`，彻底杜绝山地三角面盖住 `SL-04`、`R19`、`R20`、`R21` 阶面。
  - 扩展 `z07-upper-dharma-terrace-deck`（南沿 `-37.2`）、`z06-waterside-stone-deck`（`z=-29.8, d=9.4`）并收窄莲池东西石栏 `pond-lotus-rim-n/s`（`sizeX=5.9`），打开 `#23 莲池水榭` 北侧净通廊。
  - `v74CollisionConfig.ts` 接入 `buildV74RoadStairCollisionData()`，为全寺山道垂带石护栏、折返台沿及阶侧生成紧贴实体碰撞盒（无任何斜坡假碰撞面覆盖台阶）。

---

## 三、修改文件清单

| 文件路径 | 核心改动摘要 |
|---|---|
| `src/v74Temple/v74Materials.ts` | 新增 `stairTread / stairRiser / stairCheek` 无条纹花岗岩 PBR 贴图组与 `earthTrailMap` 山道碎石贴图 |
| `src/v74Temple/v74BuildingBuilder.ts` | 非冻结建筑（`#01、#02、#05–#08、#13–#26`）统一接入 `buildUnifiedStairFlight` 与斜棱柱垂带石；`#02/#24` 补齐望柱 |
| `src/v74Temple/v74StairBuilder.ts` | 新增统一阶梯/平台/护栏几何生成器与 `V74_ROAD_STAIR_MASTER` SSOT 数据表；重构 `R01/R14/SL-04/R19/R20/R21` 阶台衔接 |
| `src/v74Temple/v74RoadBuilder.ts` | 修复 `buildContinuousRibbonGeometry` 顶面法线反转；接入 `R15-W/E` 贴台路线、`R18-E` 完整折点、灯座入坡锚固与四通平台渲染 |
| `src/v74Temple/v74TerrainBuilder.ts` | 接入 `sampleV74SteppedCorridorY` 路基削坡及 `z07`、`z06` 平台挡土墙尺寸对齐 |
| `src/v74Temple/v74CollisionConfig.ts` | 接入 SSOT 垂带石/平台边界碰撞盒，调整 `pond-lotus-rim-n/s` 与 `fb-waterside-deck` 净空 |

---

## 四、编译、静态检查与全寺实机验证结果

### 1. 构建与静态检查
- `npm run build`（`compile_applet`）：通过，0 错误。
- `npm run lint`（`tsc --noEmit`）：通过，0 类型与语法错误。

### 2. Playwright 实时运行巡检与 Before / After 视觉对比
- **运行环境错误**：`ConsoleErrors = 0`，`PageErrors = 0`。
- **场景核心统计**：建筑 `27` 栋、道路 `40` 条、`R21` 阶数 `92` 级、`SL-04` 阶数 `20` 级、可走射线面片 `86` 组、高程回归与射线落点一致。
- **全寺 23 条双向行走路径 + 垂带石侧滑测试实测结果**：
  - 全程 23 条路径 `missHits = 0`（无悬空丢射线）、`heightfieldHits = 0`（无穿透路阶落入原始山地高度场）、`boundaryHits = 0`。
  - 主要路线双向验证：`R01_up/down`（`-1.358 <-> 0.042m`）、`01_shanmen_N/S`、`02_tianwang_through`、`03_mainhall_frozen_up`（`0.052 -> 0.600m`）、`05_dizang_up`（`0.042 -> 0.440m`）、`R14_and_20_up`（`0.052 -> 1.670m`）、`SL04_27_full_up/down`（`1.224 <-> 4.210m`）、`24_pagoda_up/down`（`4.200 <-> 4.800m`）、`R19W_up/down`（`4.391 <-> 6.000m`）、`R19E_up`（`4.391 -> 5.400m`）、`R19EB_down`（`5.400 -> 0.600m`）、`R21_92steps_FULL_UP/DOWN`（`4.242 <-> 18.000m`，92 级全程上下 `anom=0`）、`R21_SPUR25_up`（`6.155 -> 7.233m`）、`R12LP_bridge_east`（`0.032 -> 0.863m`）、`R20_west_slope_up`（`0.016 -> 6.020m`）、`R20_north_ridge_cross`（`6.020 -> 5.420m`）。
  - 垂带石碰撞滑移测试（`CheekSlide`）：`col = true`，稳定触发 `["通天云径第1段下段垂带护栏"]` 实心侧滑阻挡，人物无法穿出阶梯边缘。
- **Before / After 视觉复核结论**：对比整改前后实机截图，`R01`、`#01`、`#02`、`R14`/`#20`、`#27`/`SL-04`、`R19-W/E/EB`、`R20` 与 `R21` 全 92 级阶面均已消除斑马条纹、斜向三角形尖角、浮空挡墙、`R15` 悬挑与黑面反法线问题，`#03` 与 `#04` 保持原样未动。
