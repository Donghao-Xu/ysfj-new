# 云上梵境 V7.4：运行时实景漫游验收与视觉检验报告

## 1. 测试环境与执行方法

- **运行路由**：`http://127.0.0.1:3000/v74-temple`（Vite 开发服务器，端口 3000）。
- **自动化运行环境**：无头 Chromium（SwiftShader WebGL，`1280×720`），通过 `window.__V74_TEMPLE_DEBUG__` 真实步进接口 `walkSteps` 驱动胶囊体物理与地面射线检测（`dtSec = 0.05s`），并覆盖 7 项端到端运行测试与全视角实拍截屏核验。

## 2. 控制台与编译基线核验

- `npm run lint`（`tsc --noEmit`）：通过（退出码 `0`）。
- `vite build`：编译成功。
- 冻结模块校验：`sha256sum -c` 对全部 18 个 V7.2/V7.3 冻结文件核验通过（`18/18 OK`）。
- 浏览器运行时日志：`consoleErrors: []`、`consoleWarnings: []`、`pageErrors: []`（零报错、零警告）。

## 3. 七项专项测试实测结果（Tests 1–7）

| 测试编号 | 测试内容 | 实测关键指标与行为验证 | 结果 |
| :--- | :--- | :--- | :--- |
| **Test 1** | `#09` 入口石牌坊三门穿越 | 明间 `65` 步、西次间 `40` 步、东次间 `40` 步平稳通过；`hitWalkableBoundary: false`、`isColliding: false` | **PASS** |
| **Test 2** | `#03`、钟鼓楼、七层宝塔屋檐近景核查 | `t2_main_hall_roof.png`、`t2_main_hall_eave_closeup.png`、`t2_shanmen_bell_drum.png`、`t2_pagoda_rear_vista.png` 确认无悬垂杂刺、筒瓦对齐、八角飞檐连续 | **PASS** |
| **Test 3** | `#03` 拜垫礼敬与四大主殿造像检查 | 门前至拜垫 `[0, 0.62, -21.23]` 步行 `21` 步无碰撞；`t3_main_hall_buddha.png` / `#04` / `#05` / `#02` 造像雕刻与镂空背光清晰完整 | **PASS** |
| **Test 4** | 核心三殿庭院及莲池拱桥 `R12-LP` 跨池步行 | 由 `[16.0, -29.5]` 沿拱桥步行 `81` 步稳步抵达 `#23` 台基 `[26.53, 0.90, -29.5]`；`hitWalkableBoundary: false`、`isColliding: false` | **PASS** |
| **Test 5** | 全域道路防闪烁与 `J-PLAZA-S` 节点核查 | 静态与微移两帧截图 `t5_road_j_plaza_1.png` / `t5_road_j_plaza_2.png` / `t5_road_core_junction.png` 零闪烁、零对角切痕 | **PASS** |
| **Test 6** | `#27` → `SL-04` → `92` 级 `R21` → 山顶与 `#25` 支道全线攀登 | `SL-04` (`96` 步) + `R21` 4 折返（`117+142+131+43+27` 步）登上 `cloud-plat-deck` (`+18.00m`)；`R21-SPUR-25`（`83+54` 步）抵达 `[-22.17, 5.92, -90.62]`；全线 `hitWalkableBoundary: false`、`isColliding: false` | **PASS** |
| **Test 7** | `PLAT-CLOUD-01` 观海静修亭、晴日/日出云海全景 | `t7_summit_daylight.png`、`t7_summit_sunrise_clouds.png`、`t7_summit_southward_panorama.png` 确认北谷视野通透、动态云海清晰、亭台香鼎比例协调 | **PASS** |

## 4. 场景统计实测快照

- 建筑数量：`27` 栋；道路数量：`40` 条；树木：`901` 棵；翠竹：`60` 丛；山石：`28` 组。
- `R21` 实体石阶数：`92` 级；`SL-04` 实体石阶数：`20` 级。
- 场景渲染面数：`2,893,232` 三角形；Draw Calls：`1,430`。
