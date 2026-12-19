# 13_PROTECTED_FILES_AND_CHANGE_BOUNDARIES：受保护文件清单、冻结红线与未来施工隔离边界

本文件明确规定当前只读阶段与未来 `Phase 3A–3G` 施工期间 **严禁修改的受保护边界** 与 **唯一允许修改/新建的隔离工作区**，确保历史成果 `V7.2 / V7.3 / V7.4 / V8.0 / V8.2` 与 `V9.2-Freeze-Baseline-r1` 永不被破坏。

---

## 一、绝对禁止修改的受保护文件与目录（跨全周期永久受保护）

| 保护等级 | 文件 / 目录路径 | 保护依据与历史责任 | 违禁后果与自动化防护 |
| :---: | :--- | :--- | :--- |
| **L0 永久冻结** | `src/aiTempleLab/**`<br>`src/components/AiTempleSceneRenderer.tsx`<br>`src/pages/AiTempleLabPage.tsx`<br>`docs/V7_3_ACCEPTANCE_AND_CODE_FREEZE.md` | `V7.2 #03 大雄宝殿` & `V7.3 #04 观音殿` 双殿正式验收代码冻结区。 | **任何增删改均视为严重破坏冻结线**；CI 配置独立只读路径白名单检测。 |
| **L0 历史冻结** | `src/v74Temple/**`（全部 18 个源文件）<br>`src/components/V74TempleRenderer.tsx`<br>`src/pages/V74TemplePage.tsx`<br>`docs/v80-construction/**`<br>`docs/v82-construction/**` | 线上既有 `V7.4 / V8.0 / V8.2` 正式版本场景（`/v74-temple` 与 `/v80-temple`）。 | V9.2 全新寺院禁止接管、覆盖或删改上述文件；`/v74-temple` 与 `/v80-temple` 保持原样可访问。 |
| **L0 规划锁死** | `docs/v9.2-new-masterplan/review-round-02-20261217-0709/01..06`（6 个 SHA-256 锁定数据文件）<br>`docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/**` | 项目负责人签批的 `V9.2-Freeze-Baseline-r1` 唯一权威规划基准。 | 任何后续施工禁止篡改红线、分区、54 实体尺寸（含 `#28M` 方案 A）或 61 道路坐标；每次构建前核验 6 份 SHA-256。 |
| **L1 旧资产隔离** | `public/models/ai-temple-lab/**`<br>`public/splats/**`<br>`.v80-data/**` | 既有实验室 GLB、小西天 3DGS 分块及 V8.0 运营持久化数据。 | V9.2 新增资产须存放在独立目录 `public/models/v92/`、`public/audio/v92/` 与 `.v92-data/`，禁止覆盖旧数据。 |

---

## 二、共享基础模块的严格“零破坏扩展”白名单

未来在获得 `Phase 3A` 施工授权后，以下公共基础库允许在**100% 保持既有 API 默认行为向后兼容**的前提下进行增量扩展：

1. `src/spatial/spatialGroundDetector.ts`：新增可选多块网格 `MultiChunkGroundSampler` 接口，**不得更改现有单 `terrainGrid` 构造函数与方法签名**。
2. `src/spatial/spatialCollisionConfig.ts` & `spatialNavigation.ts`：新增可选 `SpatialHashGrid` 索引加速器与 OBB 代理类型，保留原有 `box/cylinder` 逻辑兼容 V7.4。
3. `src/v80Environment/v80SolarAstronomy.ts`：仅作为纯数学算法库由 V9.2 复用调用（只读引用，无需修改）。
4. `src/v80Audio/v80SpatialAudioEngine.ts`：允许通过独立传入 `V92AudioRegistry` 实例化，严禁改写内置 V7.4 默认声源常量。
5. `src/App.tsx`：未来唯一允许的路由新增为追加独立只读路由条目 `<Route path="/v92-temple" component={V92TemplePage} />`。
6. `server.ts`：保持旧 `/ws/v80-presence` 与 `.v80-data/` 原样运行；仅通过挂载独立模块 `server/v92PresenceGateway.ts`（监听 `/ws/v92-presence` 与 `/api/v92/capacity`）实现扩容隔离。

---

## 三、未来 V9.2 施工唯一授权新建命名空间

| 目标域 | 未来施工允许新建路径（当前 `Phase 3` 仅归档不创建代码） |
| :--- | :--- |
| **V9.2 3D 世界与建造器** | `src/v92Temple/**`（地形、61 道路、54 建筑、2048/1024 遮蔽雪图、BVH 碰撞、相机与交互） |
| **V9.2 多人化身与交互** | `src/v92Presence/**`、`src/v92Interior/**`（藏经阅读、供奉、#11 撞钟、#28 静修控制） |
| **V9.2 独立页面** | `src/pages/V92TemplePage.tsx`（路由 `/v92-temple`） |
| **V9.2 服务端网关** | `server/v92/**`（Redis/Lua 原子容量锁、20m AOI 空间网格、二进制增量包） |
| **V9.2 正式资产目录** | `public/models/v92/**`、`public/textures/v92/**`、`public/audio/v92/**` |

---

## 四、本轮 Phase 3（100% READ-ONLY）只读合规守则

在本轮工程方案编制与准入审查中：
- 仅限在 `docs/v9.2-new-masterplan/phase3-engineering-masterplan-20261217/` 内编写报告、辅助校验脚本与核对日志；
- 未改动仓库内任何 `.ts` / `.tsx` / `.json` / `.html` / `.glb` / 冻结文档，未执行 `npm run build`、`compile_applet`、`lint_applet`、Deploy 或服务重启。
