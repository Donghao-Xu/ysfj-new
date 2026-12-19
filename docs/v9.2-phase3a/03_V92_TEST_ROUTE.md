# 03_V92_TEST_ROUTE：`/v92-temple` 隔离测试路由说明

- **新增页面组件**：`src/v92Temple/ui/V92TempleTestPage.tsx`
- **路由挂载点**：`src/App.tsx` 中追加懒加载路由 `<Route path="/v92-temple" ... />`
- **隔离原则**：
  - 既有首页 `/`（`<HomePage />`）及 `/worlds`、`/worlds/buddhist`、`/worlds/daoist`、`/spatial-lab`、`/temple-spatial`、`/temple-lab`、`/ai-temple-lab`、`/v74-temple`、`/v80-temple` 保持 100% 原样不变；
  - 严禁在 `/v92-temple` 中伪造 V9.2 正式全寺三维场景、54 栋建筑模型或 61 条正式道路网格（相关 3D 施工明确标为 `PENDING`）；
  - 严禁引用 `src/spatial/spatialGroundDetector.ts`、`src/aiTempleLab/**`、`src/v74Temple/**`、`src/v80*/**` 或 `server.ts`。

---

## 页面核心诊断能力

1. **顶部隔离身份横幅**：清晰标识 `V9.2-Phase3A-r1`、`V9.2-Freeze-Baseline-r1` 与 `3D 正式施工 PENDING`，并提供返回正式首页 `/` 及既有 `/v74-temple` 入口的导航链接。
2. **冻结规划数据校验看板**：实时调用 `loadFrozenBundleIsomorphic()` 与 `validateFrozenBundle()`，展示 20 顶点/140,000㎡ 红线、9+1 分区、54 实体/61 道路、`#28M` 方案 A（`40×22m / 807.04㎡ / 128+10=138席`）、`Part A/B/C/Excluded` 容量口径及 `V92-Z09`（`258` 预警 / `287` 硬上限）校验状态表。
3. **`MultiChunkGroundSampler` 交互探针**：预加载基于 `01_MASTER_BOUNDARY.json` 分段函数生成的 4 个测试块（含 `PLAT01` `28.2m` 高优先级覆写块），支持任意 `(X, Z)` 输入与接缝/缺块/`NaN` 快捷探针，验证不伪造 `y=0`。
4. **容量治理与 `/ws/v92-presence` 探测卡**：支持内存原子存储 `#28S01` 排他锁演示，并展示独立端口 `/ws/v92-presence` 握手探测与 `server.ts` 3000 端口冻结限制的真实说明。
