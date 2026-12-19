# 01_EXISTING_ARCHITECTURE_AUDIT：现有代码库架构深度审计与迁移策略

本报告基于 `100% READ-ONLY` 源码逐行核查，评估当前仓库在 **V9.2 全新大型汉传佛教山林寺院（140,000㎡、54 实体、61 道路、3,000 常态 / 5,000 峰值同时在线）** 工程实施中的可复用度、硬编码冲突点、性能瓶颈及模块冻结隔离边界。

---

## 一、核心子系统逐项审计与工程处置结论

| 序号 | 子系统 / 源文件 | 现行实现与关键事实（实读源码证据） | V9.2 冲突与瓶颈诊断 | 处置策略 |
| :-: | :--- | :--- | :--- | :---: |
| 1 | **路由与页面外壳**<br>`src/App.tsx` (168L)<br>`src/pages/V74TemplePage.tsx` (1,223L)<br>`src/pages/AiTempleLabPage.tsx` (1,991L) | `/ai-temple-lab` 挂载冻结态 `AiTempleLabPage`；`/v74-temple` 与 `/v80-temple` 共用 `V74TemplePage`；UI 含 V7.4 地标跳转、天气/节气设置、佛事弹窗与统计面板；**尚无 `/v92-temple` 路由**。 | `V74TemplePage` 地标预设、`teleport` 坐标及建筑卡片硬编码 V7.4 ID 与锚点，且直接修改将污染已验收 V7.4/V8.0/V8.2 正式体验。 | **`KEEP_FROZEN` + `NEW_ISOLATED`**<br>保留现有路由不变，新建 `/v92-temple` 与 `src/pages/V92TemplePage.tsx`。 |
| 2 | **服务端联机与存储**<br>`server.ts` (1,065L) | 单进程内存 `Map` 管理在线访客（`visitors`），`SOLO_ROOM_IDS` 硬编码 10 间单人静修房 `#28-solo-01..10`（`22_000 ms` TTL）；`bellPos=[9.2, 0.36, 36.5]`；`pose` 坐标硬限 `x∈[-95,140], y∈[-4,64], z∈[-245,96]`；默认出生点 `[0,0,76]`；文件落盘 `.v80-data/`；**`broadcastExcept` 为全量 `O(N²)` 广播**；**无全局 3,000/5,000 准入闸门及分殿锁**。 | 1) V9.2 东西向达 `x∈[-235, 186.87]`、南北向 `z∈[-290, 214]`，现行 `pose` 限幅直接截断玩家合法移动；<br>2) `5,000` CCU 下以 `10Hz` 全量 `broadcastExcept` 产生 `2.5×10^8` 消息/秒，单进程即时崩溃；<br>3) 单进程内存状态无法跨 Worker/实例扩展。 | **`REFACTOR_INTO_V92_GATEWAY`**<br>V8.0 原 WS 端点保留不动；新建 `/ws/v92-presence` + 分殿/分区原子限流器 + 网格 AOI 增量兴趣裁剪 + Redis/Worker 分片。 |
| 3 | **V7.4 场景总控与渲染器**<br>`src/v74Temple/v74TempleScene.ts` (1,008L)<br>`src/components/V74TempleRenderer.tsx` (1,600L+) | `v74TempleScene.ts` 装配 28 座程序化建筑、16 段地形坡度、道路、松竹林、雪景着色器、26 类雕像、莲池、云海台及 V8.0 系统；`V74TempleRenderer` 管理 WebGLRenderer、Orbit/FirstPerson、性能采样与热键。 | V7.4 场景组装器为单体全量同步加载设计，无分区/视距流式卸载；硬绑定 `V74_WORLD_BOUNDS` 与 `V74_LANDMARKS`。 | **`REUSE_ENGINE_SHELL` / `NEW_V92_SCENE`**<br>复用渲染器通用循环模式，新建 `src/v92Temple/v92TempleScene.ts` 与 `V92TempleRenderer.tsx`。 |
| 4 | **V7.4 基线数据与建筑规制**<br>`src/v74Temple/v74BaselineData.ts`<br>`v74BuildingSpecs.ts` (761L)<br>`v74BuildingBuilder.ts` (1,481L) | 定义 `V74_WALKER_SPEC`（`r=0.30, h=1.72, eye=1.62, stepOffset=0.28, normalY>=0.38`）及程序化殿堂构造（如 `#01` 26×7.6m、`#02` 18.8×11.2m、`#05` 12.6×9.6m、11 座配殿）；`#03/#04` 另有冻结模块引用。 | 实体数量（28 vs 54）、尺寸（如 `#03` 由旧版扩至 38×24m）、编号（`#10/#11`、`#38` 照壁、`#24/#25` 等）与 V9.2 全面不同；纯程序化粗盒拼接精度不足以支撑 54 栋高清体验。 | **`REUSE_WALKER_SPEC_AND_PARAM_HELPERS`**<br>严格继承 `V74_WALKER_SPEC`；数据驱动改为直接消费冻结 `03_ENTITIES.json`；建筑网格升级为程序化高模+外部 GLB 混合管线。 |
| 5 | **V8.2 山门与增强结构**<br>`src/v82Architecture/v82ShanmenBuilder.ts` (449L)<br>`src/v80Entrance/v80EntranceRedesign.ts` (258L)<br>`src/v80CloudRetreat/v80CloudRetreatEnhancer.ts` (148L) | `v82ShanmenBuilder` 用合并 `BoxGeometry`+`CylinderGeometry`+曲线屋檐构建程序化三门（仍非外部 GLB）；`v80EntranceRedesign` 硬编码旧 `#10` 照壁 7.0m 尺度；`v80CloudRetreatEnhancer` 硬编码旧平台 `Y=+38m`。 | 尺度、位置、ID 均停留在 V7.4/V8.2（V9.2 `#01` 为 32×14×16.5m，照壁为 `#38` `[0,0,110]` 宽 26m，云海台 `PLAT01` 为 `Y=+28.20m` + `#29`）。 | **`EXTEND_PATTERN`（按 V9.2 参数重写）**<br>复用古建斗拱/飞檐/柱网曲线算法思想，按 V9.2 尺寸重写并过渡到 LOD GLB。 |
| 6 | **地形、道路与碰撞配置**<br>`src/v74Temple/v74TerrainBuilder.ts`<br>`v74RoadBuilder.ts` (735L)<br>`v74CollisionConfig.ts` (802L) | 地形用单片 `PlaneGeometry(440,520,200,240)`；道路与楼梯由 V7.4 线段数组生成；碰撞由 `v74CollisionConfig` 组装盒子/圆柱代理，并硬嵌入冻结 V7.2 `#03` / V7.3 `#04` 代理坐标。 | 单片网格分辨率（约 2.2m/格）在 140,000㎡ 且含 `Z=-145` 转折线及 `VR21` 160 级台阶时精度严重不足；V7.4 代理硬绑定旧坐标。 | **`REPLACE_FOR_V92`**<br>V9.2 必须实现红线裁切分段地形网格、基于 `04_ROADS.json` 的 61 条道路与 `VR21` 7 段/6 平台/160 级台阶生成器，以及数据驱动 54 实体碰撞代理。 |
| 7 | **林木、雪景与阴影着色器**<br>`src/v74Temple/v74ForestBuilder.ts` (905L)<br>`v74SnowBuilder.ts` (1,213L)<br>`v74SnowShader.ts` (266L) | 实例化松竹林与雪景材质注入；**`v74SnowShader.ts` 硬编码 `SNOW_SHELTER_MAX = 40` uniform 数组**，且雪图作用域锁死在 `x∈[-36,108], z∈[-224,54]`。 | **重大隐患**：V9.2 有 54 个实体，远超 `40` 上限，直接套用将导致 `14` 栋建筑屋檐/殿内“穿模下雪”且东麓/南麓红线外雪景截断！ | **`REFACTOR_SHADER_FOR_V92`**<br>废除 `40` 长度 uniform 数组，改用覆盖 `X∈[-240,195], Z∈[-295,220]` 的 2D 遮蔽深度/掩码纹理（Shelter Mask Texture）或分块列表。 |
| 8 | **空间地面检测、导航与性能**<br>`src/spatial/spatialGroundDetector.ts` (326L)<br>`spatialNavigation.ts` (242L)<br>`spatialCollisionConfig.ts` (164L)<br>`spatialPerformance.ts` (427L) | `SpatialGroundDetector` 支持单 `HeightfieldGrid` 双线性插值 + 射线 `normalY >= 0.38`；`spatialNavigation` 实现帧率无关指数阻尼与子步滑移；`spatialPerformance` 为 3DGS 窗口统计提供 `computeFrameWindowStats` 与分级调优。 | **关键短板**：`sampleTerrainGridExact()` **仅支持单个 `terrainGrid`**！若 V9.2 采用分块 LOD 地形，现行单网格接口将无法跨块采样，且缺少空间 Hash 加速海量碰撞代理筛选。 | **`REUSE_WITH_EXTENSION`**<br>扩展 `SpatialGroundDetector` 支持分块地形矩阵与解析 `terrainY(x,z)` 回退；为 `CollisionProxy` 列表加入 2D 网格空间索引。 |
| 9 | **V8.0 多人化身与交互系统**<br>`src/v80Presence/*` (`v80PresenceClient.ts` 455L, `v80VisitorAvatars.ts` 1,159L)<br>`src/v80Offering/v80OfferingSystem.ts` (1,043L)<br>`src/v80Sutras/*` (`v80SutraCatalog.ts` 193L, `V80SutraReaderModal.tsx` 318L)<br>`src/v80Meditation/v80MeditationCompound.ts` (1,847L)<br>`src/v80Wishes/v80PrayerPavilion.ts` (463L) | 1) `V80VisitorAvatarManager.update()` 对全量 `rigList` 执行 **`O(N²)` 两两避让循环**，每角色均为多关节独立 Mesh；<br>2) `v80OfferingSystem` 硬编码 V7.4 8 处供奉点；<br>3) `v80SutraCatalog` 含 6 部公版经典/节选（明确标注缺全本授权数字藏经）；<br>4) `v80MeditationCompound` 为 V8.0 `#28` 旧尺度（144㎡ 主堂 + 4×45.5㎡ + 14m 间距林舍）。 | 1) **`5,000` CCU 下 `O(N²)` 两两避让及非实例化关节网格将彻底卡死浏览器**；<br>2) 供奉点、祈福亭与静修院坐标及 `#28M` 房间分布与 V9.2（`807.04㎡`、128+10=138 席、最小 26m 林舍距）不匹配；<br>3) `#19 藏经阁`（1,100㎡ 双层）需要书架 3D 交互与合法典籍扩展，不能只靠 6 条硬编码摘要。 | **`REFACTOR_SCALABILITY` + `REMAP_DATA`**<br>化身系统必须重构为“AOI 近景全骨骼(<=64人)+中景 InstancedMesh+远景裁剪”；`#28M` 按冻结方案 A（40×22m）重建。 |
| 10 | **V8.0 天文、天气、音频与雕塑**<br>`src/v80Environment/*` (`v80SolarAstronomy.ts` 424L, `v80WeatherFX.ts` 568L)<br>`src/v80Audio/*` (`v80AudioRegistry.ts` 210L, `v80SpatialAudioEngine.ts` 503L, `v80MeditationAudio.ts` 542L)<br>`src/v80Statues/v80TempleStatues.ts` (785L) | 天文算法计算真实太阳赤纬/时差/方位角；音频引擎严格**零振荡器合成**，依赖 `public/audio/v80/` 真实录音清单（当前磁盘目录不存在，`0/18` 缺口）；雕像系统含 26 类 `V80StatueArchetypeId`（`48m` LOD）。 | 空间音源坐标硬编码旧竹林 `[8..38,-92..-22]` 与旧钟楼 `[9.2, 36.5]`；`public/audio/v80/` 真实录音尚未到位；V9.2 新增 `#09/#15/#18/#26/#37/#29` 等殿阁需要补充佛像原型与室内朝拜布局。 | **`REUSE_CORE_ALGO` + `ASSET_PENDING`**<br>保留零合成真实录音原则与太阳天文/WMO 天气耦合器，将声源锚点迁移至 V9.2 坐标并补齐实录音频与雕像配置。 |
| 11 | **V7.2 / V7.3 / AI 实验室**<br>`src/aiTempleLab/**`<br>`src/components/AiTempleSceneRenderer.tsx`<br>`src/temple/*` (`templeAssetManager.ts`, `templeManifest.ts`) | 受 `docs/V7_3_ACCEPTANCE_AND_CODE_FREEZE.md` 严格冻结；加载 `public/models/ai-temple-lab/` 中 `8` 个占位 `.glb`。 | 仅用于 `/ai-temple-lab` 历史展示，严禁解锁、修改或混入 V9.2 生产建筑逻辑。 | **`STRICTLY_FROZEN`（零触碰）** |

---

## 二、现有磁盘真实资产盘点（实查结论）

经 `Verify` 脚本与文件系统只读盘点，当前仓库真实资产状态如下（严禁将占位资源标为 V9.2 完成）：

1. **`public/models/ai-temple-lab/`（8 个 `.glb` 原型，不可直接充当 V9.2 54 座定制建筑）**：
   `ancient-tree.glb`、`bronze-censer.glb`、`chinese-paifang-archway-8a9e41.glb`、`chinese-palace-hall.glb`、`palace-hall.glb`、`shanmen-gate.glb`、`side-hall.glb`、`stone-lantern.glb`。
2. **`public/audio/` 与 `public/audio/v80/`（完全缺失：`0 / 18`）**：
   目录不存在，18 个环境与禅修音轨均处于 `PENDING` 真实录音采编状态。
3. **`public/splats/`（21 个 `.bin/.spz/.json` 文件）**：
   含 `fireplace.spz`（测试资产）及 `/temple-lab` 小西天 3DGS 分块数据，与 V9.2 山林寺院新建世界无直接几何复用关系。
4. **`public/images/`（5 张 PNG）**：
   `buddhist-temple.png`、`culture-hall.png`、`daoist-temple.png`、`icon.png`、`temple-hero.png`（仅供页面/入口海报参考）。

---

## 三、V9.2 总体工程接入架构原则（Isolate-First）

1. **命名空间完全隔离**：新建 `src/v92Temple/**` 与 `src/pages/V92TemplePage.tsx`，通过 `/v92-temple` 独立路由挂载，与 `src/aiTempleLab/**`（V7.2/V7.3）及 `src/v74Temple/**`（V7.4/V8.0/V8.2）彻底并行隔离。
2. **单一事实源驱动（Data-Driven）**：建筑、分区、红线、道路与容量配置在运行时或构建期直接校验并读取冻结 JSON（`01..05`），禁止在渲染脚本中散落两套人工抄写坐标。
3. **公共引擎向后兼容**：`src/spatial/*`、`src/v80Environment/v80SolarAstronomy.ts`、`src/v80Audio/v80SpatialAudioEngine.ts` 等共享基础库仅允许以**纯扩展接口（不破坏 V7.4/V8.0 默认参数与签名）**方式复用。
