# 云上梵境 V7.3：双建筑系统验收确认与代码冻结记录

- **冻结生效时间**：2026-12-02T09:41 PST（`17:41 UTC`）
- **版本状态**：**V7.3 已验收并正式冻结**（`v73-dual-halls` / `v72-single-hall` / `v70-temple-complex` 三模式均保留并可稳定切换）
- **正式佛道世界及历史冻结基线**：保持原样，未受影响

---

## 一、已完成验收结果汇总

| 验收阶段 | 实际运行记录 ID | 验收结论 | 关键实证摘要 |
|---|---|---|---|
| **Phase 1**（场景加载、规格、坐标系、重叠加距、移动端） | `v73-phase1-1796229119136` | **11 / 11 PASS**（`50,678 ms`，`0` 错误） | 报告 `.tmp_report_v73_phase1.json` 与截图 `01_v73_plaza_overview.png`、`08_v73_mobile_viewport.png` 均在磁盘 |
| **Phase 2**（A–L 双建筑连续漫游、台阶、门槛、内殿、退出） | `v73-phase2-1796230246072` | **12 / 12 PASS**（`393,939 ms`，`0` 错误、`0` 穿墙、`0` 重试） | 实机运行完成大雄宝殿与观音殿室外—台阶—正门—内殿—回望—退出完整往返（见第四节留档说明） |
| **Phase 3**（V7.3→V7.2→V7.0→V7.3 三模式切换与 V7.2 回归） | `v73-phase3-1796232023481` | **10 / 10 PASS**（`277,165 ms`，`0` 错误、`0` 白屏、`0` 残留） | 报告 `.tmp_report_v73_phase3.json` 与 5 张截图 `07a_p3_v73_initial.png` ~ `07e_p3_v73_restored.png` 均在磁盘 |

---

## 二、代码冻结范围

未经用户明确批准，严禁修改以下已冻结模块及其建筑参数、几何生成、布局坐标、碰撞代理、高度检测、模式切换及渲染性能逻辑：

1. **建筑规则与结构装配引擎（`src/aiTempleLab/architecture/`）**
   - `templeArchitectureTypes.ts`
   - `templeArchitectureRules.ts`（含 `MAIN_HALL_V7_SPEC`、`buildMainHallStandaloneV72Spec()`、`buildGuanyinHallV73Spec()` 及协同校验规则）
   - `templeStructuralParts.ts`
   - `templeRoofGenerator.ts`
   - `templeBuildingAssembler.ts`
2. **双建筑空间布局与场景配置**
   - `src/aiTempleLab/v73DualHallLayout.ts`（大雄宝殿与观音殿坐标定位、`4.32m` 间距净空、双殿连通青石广场、台阶/月台/内殿地面与碰撞代理）
   - `src/aiTempleLab/aiTempleSpatialConfig.ts`（`AI_TEMPLE_DUAL_V73_SCENE_SPEC`、`AI_TEMPLE_STANDALONE_V72_SCENE_SPEC`、`AI_TEMPLE_LAB_SCENE_SPEC`）
   - `src/aiTempleLab/aiTempleSpatialZones.ts`
   - `src/aiTempleLab/assets/aiTempleAssetRegistry.ts`
3. **场景建造、交互、渲染器与实验页面入口**
   - `src/aiTempleLab/aiTempleArchitecture.ts`（含 `buildMainHallStandaloneV72Spec()` 对 V7.2 与 V7.3 的同源调用、模式环境构建与销毁清理）
   - `src/aiTempleLab/aiTemplePropModels.ts`
   - `src/aiTempleLab/aiTempleBuildingSlotManager.ts`
   - `src/aiTempleLab/aiTempleExternalSlotAdapter.ts`
   - `src/aiTempleLab/aiTempleInteractions.ts`
   - `src/aiTempleLab/aiTempleMaterials.ts`
   - `src/aiTempleLab/aiTempleEnvironmentEnrichments.ts`
   - `src/aiTempleLab/aiTempleShanmenSkin.ts`
   - `src/components/AiTempleSceneRenderer.tsx`（含 WebGL2 渲染管线、性能画质/LOD/按需渲染调优、第一人称漫游与台阶高度插值检测）
   - `src/pages/AiTempleLabPage.tsx`（含 V7.3 / V7.2 / V7.0 三模式切换入口与检验面板）

---

## 三、V7.2 基准一致性确认

- V7.2 单体模式与 V7.3 双建筑模式均直接调用同一函数 `buildMainHallStandaloneV72Spec()`（基于 `MAIN_HALL_V7_SPEC`：`spanWidth: 12.60m`、`spanDepth: 6.76m`、`porchDepth: 0.57m`、四级踏步 `0 -> 0.60m`、内殿金砖地面 `0.62m`、`12.24 × 6.58m` 可行走净空间）。
- 只读源码审计确认：V7.3 开发期间未修改或覆盖 V7.2 大雄宝殿的尺寸、柱网、屋顶、台阶、内部法器、碰撞代理或连续通行逻辑；Phase 3 实测 V7.2 回归全部通过。

---

## 四、Phase 2 留档限制说明

- **实际测试事实**：Phase 2 实际执行 `v73-phase2-1796230246072`（`2026-12-02T16:57:20.011Z`）曾完整通过 A–L 全部 12 段漫游验收（`12 / 12 PASS`、`393,939 ms`、`0` 错误）。
- **磁盘留档现状**：因 `2026-12-02 17:12 UTC` 容器重置恢复了早期快照，`v73-phase2-1796230246072` 的原始 JSON、运行日志与 6 张截图（`02`, `03`, `03b`, `04`, `06`, `06b`）未保留在当前容器磁盘中；当前磁盘上的 `.tmp_report_v73_phase2.json` 为更早的 `16:46:59Z` 校准快照（`v73-phase2-1796229581484`，`FAIL` + 2 个 `NOT RUN`），仅 `05_v73_guanyin_interior.png` 保留在 `.tmp_shots/`。
- **冻结处理原则**：
  - 严格保留上述客观事实，**不**把旧校准快照冒充最终运行报告，**不**把留档缺失描述为功能失败；
  - 严格遵守不伪造、不手工篡改 PASS 记录原则，也不删除现存任何报告、截图与审计文件；
  - 未经用户明确批准，不重新执行 Phase 2。

---

## 五、后续开发约束

1. 严禁修改上述冻结列表中的任何业务代码、建筑规格、布局间距、碰撞代理或三模式切换逻辑。
2. 后续如启动 V7.4 或新功能，必须采用**独立模块、独立路由、独立场景配置**的增量方式接入，确保 V7.0、V7.2、V7.3 既有功能零回归。
3. 未经用户明确指令，不得擅自启动下一版本开发。
