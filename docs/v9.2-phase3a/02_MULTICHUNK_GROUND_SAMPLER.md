# 02_MULTICHUNK_GROUND_SAMPLER：多地形块地面采样器原型设计说明

- **实现文件**：`src/v92Temple/terrain/MultiChunkGroundSampler.ts`
- **隔离声明**：本原型**完全独立于 `src/spatial/spatialGroundDetector.ts`**，零引用、零修改既有 V7.4/V8.0/V8.2 地面检测器。

---

## 一、数据结构与网格注册校验

每个注册地形块 `GroundChunkDefinition` 包含：
- `chunkId`：唯一块标识；
- `bounds`：世界米制坐标 `[minX, maxX] × [minZ, maxZ]`（要求有限值且 `maxX > minX`、`maxZ > minZ`）；
- `gridSize`：`{ cols, rows }`（要求整数且 `cols >= 2, rows >= 2`）；
- `heights`：`Float32Array | number[]`，行优先排列（`row * cols + col`），长度严格等于 `cols * rows`，且每个高度值必须为有限实数；
- `priority`（默认 `0`）与 `walkable`（默认 `true`）。

任何空 `chunkId`、非法边界、维度不足 `2×2`、数组长度不匹配或含 `NaN`/`Infinity` 的块，在 `registerChunk()` 阶段即被拒绝（`accepted: false`）。

---

## 二、核心采样算法与边界/重叠裁决规则

### 1. 边界包含口径
采用闭区间包围判断：`x ∈ [minX, maxX]` 且 `z ∈ [minZ, maxZ]`，并在 `uRaw, vRaw` 映射时钳位到 `[0, cols - 1] × [0, rows - 1]`，确保四个角点（`(minX, minZ)` 等）与四条边缘精确命中而不越界读取 `NaN`。当采样点落在任意块边缘 `1e-6m` 容差内时，`isBoundaryEdge = true`。

### 2. 双线性插值与法线计算
对所在单元 `(c0, r0) .. (c1, r1)` 执行双线性高程插值 `elevationY`，同时按单元真实米制间距 `cellDx, cellDz` 计算偏导 `dydx, dydz`，输出单位朝上法向量 `normal = normalize(-dydx, 1, -dydz)`、`slopeDeg` 与 `slopePct`。

### 3. 多块接缝与重叠处理策略
- **多块接缝（Seam）**：当点位于两块共享边（如 `Z = -42` 或 `Z = -92` 接缝）时，同时采样两个命中块并计算高程差 `seamDeltaM = maxY - minY`，记录 `matchedChunkIds` 与 `overlapDetected = true`。
- **仲裁模式**：
  - 默认模式 `highest-priority-then-elevation`：先按 `priority` 降序、再按 `elevationY` 降序、最后按 `chunkId` 字典序确定唯一返回，同时保留 `seamDeltaM` 供接缝验收（连续块间应 `<= 1e-4m`）。
  - 严格模式 `strict-reject-overlap`：若多块重叠且高程差超过 `seamToleranceM`，直接返回 `{ valid: false, reason: "INVALID_CHUNK_DATA" }`。

---

## 三、严禁静默返回伪造 `y = 0` 的失败语义

以下情形一律返回 `{ valid: false, reason, detail }`，绝不返回 `elevationY = 0`：
1. `x` 或 `z` 为 `NaN` / `Infinity` / `-Infinity` -> `NON_FINITE_COORDINATES`
2. 尚未注册任何地形块 -> `NO_CHUNKS_REGISTERED`
3. 坐标超出所有已注册块范围或处于空洞缺失区 -> `MISSING_CHUNK_AT_COORDINATE`
4. 命中块均标记 `walkable === false` -> `NON_WALKABLE_CHUNK`
5. 网格含非有限数或严格模式下重叠冲突 -> `INVALID_CHUNK_DATA`
