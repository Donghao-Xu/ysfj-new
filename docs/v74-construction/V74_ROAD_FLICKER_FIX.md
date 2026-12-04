# 云上梵境 V7.4：全域道路零闪烁与节点连续性修复报告

## 1. 闪烁与接缝根因分析

整改前全寺路网在相机移动时出现明显 Z-fighting 闪烁与交叉切痕，主要有三项技术成因：
1. 早期使用逐段独立 `BoxGeometry` 拼接道路并在转折点叠加同高度圆柱圆盘，导致相邻路面在转角与十字交叉口完全共面重合。
2. 渲染器相机近裁剪面 `near = 0.16m` 在高坡与远景下压缩了深度缓冲（Depth Buffer）有效精度。
3. 广场、支路（如 `J-PLAZA-S` 处 `R03-W`/`R03-E`）与基座垫板采用 `0.08m` 厚裙边且顶点直接交汇于轴线中心，产生深色斜切边线。

## 2. 工程级修复措施（`V74TempleRenderer.tsx`、`v74RoadBuilder.ts`、`v74TerrainBuilder.ts`）

1. **深度缓冲精度强化**：`V74TempleRenderer.tsx` 中将透视相机 `near` 从 `0.16` 提升至 `0.32m`，显著提升中远距多边形深度分辨力。
2. **连续斜接带状网格（`buildContinuousRibbonGeometry`）**：每条折线道路生成单一连续斜接顶点带，彻底取消逐段叠盒与转角重叠圆盘，并将平地路径厚度由 `0.08m` 收薄至 `0.018m`。
3. **严格 6 级非共面高程分层**：
   - `Y_TIER_EARTH = +0.016m`（外环土石山径）
   - `Y_TIER_CLOISTER = +0.018m`（东西连廊石径）
   - `Y_TIER_BLUESTONE_NS = +0.024m`（南北青石步道）
   - `Y_TIER_BLUESTONE_EW = +0.032m`（东西横道青石）
   - `Y_TIER_FLAGSTONE = +0.042m`（花岗石阶与山道平台）
   - `Y_TIER_IMPERIAL = +0.052m`（中轴御道）
4. **共享重合段视觉去重与 `polygonOffset`**：对 `R06-LoopW/E`、`R10-MW/ME`、`R10-W/E`、`R15-E`、`R16-E`、`R18-W/E` 及 `R22` 去重裁剪共享重叠几何；为道路克隆材质统一开启 `polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1`；对 `R03-W` 与 `R03-E` 端点精准收边至主轴 `X = ±1.80m`（分别采用 `+0.023m` / `+0.025m` 微差），彻底消除 `J-PLAZA-S` 交叉 X 形切缝。
5. **庭院垫板下方地形下沉**：`v74TerrainBuilder.ts` 对核心庭院区高度场统一微沉 `-0.085m`（北区台地微沉 `-0.06m`），确保任何山地地形三角面均不会刺穿石板路基。

## 3. 运行时检验结果（Playwright Test 5）

- 在 `J-PLAZA-S`（`[0, 2.4, 62.5]` 俯视与偏角 `[0.05, 2.4, 62.35]`）及核心三殿十字路口 `[0, 2.6, -12.0]` 实拍对比 `t5_road_j_plaza_1.png`、`t5_road_j_plaza_2.png` 与 `t5_road_core_junction.png`：
  - 所有接缝平滑整齐，无破面、无斑马条纹、无共面闪烁，X 形对角暗线完全消除。
