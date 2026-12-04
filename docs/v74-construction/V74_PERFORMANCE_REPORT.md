# 云上梵境 V7.4 性能与渲染优化报告（V74_PERFORMANCE_REPORT）

**状态标注**：`[已测量（SwiftShader 软件渲染）]` `[硬件 GPU 帧率尚未实测]`

---

## 一、实测渲染指标（无头 SwiftShader `1024×576`）

| 指标 | 实测数值 | 备注与优化措施 |
|---|---|---|
| Draw Calls（单帧） | `1,259` | 全寺 40 条道路已按 6 类材质合批；720 棵松树、50 竿翠竹、20 处山石、莲池荷叶/荷花、12 座石灯笼均已采用 `InstancedMesh`；建筑主体约占多数 draw calls（受限只读复用 `buildTempleBuildingFromSpec` 每栋约 40 个子部件） |
| Triangles（单帧） | `781,578` | 含 27 栋古建斗拱屋瓦、7 层灵云宝塔与连续山体地形 |
| `THREE.LOD` 节点数 | `35` | 覆盖宝塔及远距离细节切换 |
| 软件渲染器适配 | 已启用 (`isSoftwareGl = true`) | 自动关闭软件 MSAA 与动态阴影图，限制 `pixelRatio = 1` 并采用 `gl.fenceSync` + 160ms 调度冷却防止主线程阻塞 |
| 软件光栅化实测帧率 | `1 FPS` | 纯 CPU 光栅化约 78 万三角面（含 Vite dev 冷加载 `36,286ms`） |
| 硬件 GPU 实测帧率 | `尚未在实体 GPU 机器测试` | 桌面/移动端真实 GPU 表现需在带物理硬件加速的浏览器下实测 |

---

## 二、HUD 与交互性能优化

- 全页 UI 遵循零 `backdrop-filter` 原则，避免与 WebGL2 画布产生合成层高额回读开销。
- 全寺共享唯一 `createV74MaterialPool` 与 `RoomEnvironment` PMREM，退出页面时完整触发所有几何体、材质、贴图与 `ResizeObserver` 释放（`dispose()`）。
