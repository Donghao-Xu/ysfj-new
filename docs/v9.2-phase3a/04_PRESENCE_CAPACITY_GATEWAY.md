# 04_PRESENCE_CAPACITY_GATEWAY：多人状态与容量控制原型说明

- **实现文件**：
  - `src/v92Temple/capacity/CapacityStore.ts`（统一原子存储抽象接口）
  - `src/v92Temple/capacity/InMemoryAtomicCapacityStore.ts`（单进程异步串行队列原子实现）
  - `src/v92Temple/capacity/RedisCapacityStoreDesign.ts`（Redis Lua 脚本规范 + 诚实 `PENDING` 占位桩）
  - `src/v92Temple/capacity/CapacityGovernanceService.ts`（从冻结数据派生全寺与分殿阈值）
  - `src/v92Temple/presence/v92PresenceProtocol.ts`
  - `src/v92Temple/network/v92PresenceGateway.ts`（独立 Express 路由 + `ws` `/ws/v92-presence` 网关适配器）

---

## 一、限流空间配置与 `258 / 287` 双阈值区分

由 `buildFrozenSpaceConfigs(bundle)` 直接从 `05_CAPACITY_INPUTS.json` 与 `00_FREEZE_BASELINE_MANIFEST.json` 派生：

| 空间 ID | 类型 | 预警熔断阈值 (`warnThreshold`) | 硬上限 (`hardCap`) | 说明 |
| :--- | :--- | :---: | :---: | :--- |
| `V92-TEMPLE-GLOBAL` | 全寺总限流 | `3,000`（日常基准） | `5,000`（法会峰值） | 支持 `daily-3000` / `peak-5000` 模式配置 |
| `V92-Z09` | 圣巅分区 | **`258`** | **`287`** | `#29` 云巅佛阁 `43` + `PLAT01` (`V92-P09`) `244` = `287`；`floor(287×0.9)=258` 预警 |
| `#03` | 大雄宝殿 | `558` | `620` | 大型法会核心殿 |
| `#28M-MainHall` | 大禅堂 | `79` | `88` | 方案 A 440㎡ 蒲团区 |
| `#28M-Group1..4` | 4 间共修室 | `9` / 室 | `10` / 室 | 4×64㎡，共 40 席 |
| `#28S01..#28S10` | 10 座林间精舍 | `1` / 座 | `1` / 座 | `exclusiveSolo=true`，`22s` 默认租约 TTL，与既有 `SOLO_ROOM_IDS` 语义对齐 |

> 严禁混入非访客后勤空间（`#17`、`#22`、`#32`、`#33`、`#34`、`#42` 共 `154` 个服务位）。

---

## 二、身份隔离与幂等语义

- **四层身份严格区分**：`userId`（用户身份）、`sessionId`（业务会话）、`connectionId`（单条 WS 连接）、`spaceSeats`（区域占座索引）。
- **重复进入/离开幂等**：同一 `sessionId` 重复 `enterSpace` 仅刷新 `connectionId` 与 TTL，不重复累加占用数；对未占位区域重复 `leaveSpace` 不扣减至负数。
- **并发序列化**：`InMemoryAtomicCapacityStore` 内部通过异步互斥队列（`runSerialized`）消除并行 `Promise.all` 下的 check-then-act 超卖竞态。
- **断线与心跳超时释放**：`ws` 断开或超过 `heartbeatTimeoutMs` 时自动触发 `releaseConnection(connectionId)` 释放其占用的全部空间。
- **同 `sessionId` 重复连接接管**：新连接 `hello` 若携带已在线 `sessionId`，服务端向旧连接发送 `session:superseded` 并以关闭码 `4001` 关闭旧连接，同时原子清理旧连接绑定，不重复计人头。

---

## 三、`server.ts` 3000 端口阻塞边界与 Redis `PENDING` 诚实声明

1. **主端口 `3000` WebSocket 挂载状态：`BLOCKED`**
   - 经只读核查 `server.ts` 第 `1013–1023` 行，`httpServer.on("upgrade")` 明确对所有 `pathname !== "/ws/v80-presence"` 的握手执行 `socket.destroy()`。
   - Phase 3A 严格遵守“禁止修改旧版 `server.ts`”限制，因此未向主端口 `3000` 注入任何修改。
   - `v92PresenceGateway.ts` 已完整实现 `router`（`/api/v92/health`、`/api/v92/baseline`、`/api/v92/capacity`）、`attachToHttpServer()` 及 `startStandalone()`，并在独立测试端口上完成了全套真实 WebSocket 自动化集成测试。后续若需在 `3000` 端口共用，须待项目负责人书面批准 `server.ts` 3 行钩子接入或配置反向代理分流。
2. **真实 Redis 持久化状态：`PENDING`**
   - 当前环境未安装 Redis 客户端库亦无 Redis 实例，真实 Redis 运行时集成维持 `PENDING`，仅保留 `CapacityStore` 抽象与 `RedisCapacityStoreDesign.ts` 中的原子 Lua 脚本规范。
