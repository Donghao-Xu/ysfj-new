# V9.3 全寺建筑新旧模型重复清理与主体统一重建报告

**任务编号：** `V9.3-GLOBAL-ARCHITECTURE-DUPLICATION-ELIMINATION-AND-RECONSTRUCTION`  
**日期：** 2026-12-22  
**范围：** 全寺 62 个构建实体（54 个总规实体 + 8 座扩展塔林）  
**状态说明：** 代码修复、62 实体几何/碰撞扫描、TypeScript 编译与 Lint、8/8 自动化测试（含 154/154 冻结 SHA-256 保护）、开发服 HTTP 200 均已通过；**无头容器无 Chromium/Playwright/xvfb 环境，真实浏览器截图验收仍标记为 `PENDING`**。本文不对用户提及的附件截图内容作任何虚构描述。

---

## 一、根因定位与新旧来源追踪

经完整审查 `V92TempleScenePage.tsx`、`v92StaticBatcher.ts`、`v92BuildingBuilder.ts`、`v93HanArchitectureParts.ts` 与 `v92RoofStructure.ts`，确认场景重复与构件穿插**不是** React StrictMode 双挂载，也**不是**静态合批残留，而是程序化装配层中多处新旧构件并存与垂直/水平标高冲突所致：

1. **挂载与合批链路（已排除双挂载）**：`V92TempleScenePage.tsx` 对地形、道路、建筑均为单次挂载，并在 `useEffect` 返回函数中完整 `dispose`；`v92StaticBatcher.ts` 合批后会移除被合并的原始网格。
2. **`#01` 山门殿异常三层屋顶叠加**：原有 2 层重檐歇山顶（`ROOF[0] 8.85..11.10`、`ROOF[1] 11.53..14.84`）之上叠加了第 3 层 `山门中阁` 屋顶（`16.35..19.60`），直接与正脊及宝顶冲突；同时 `#01` 室内屋架 `脊檩`（`innerW = 39.45m`）高出且宽于重檐上腰 `waistW = 35.2m`，穿插上腰 `xuanziFrieze`（`10.54..11.03` vs `darkTimber 10.73..10.97`）。
3. **旋子彩绘额枋（`xuanziFrieze`）与木额枋/压枋叠层 Z-fighting（共 254 处）**：`addLegacyCurvedHallRoof(doubleEave)`、`addExteriorStoneDadoAndFrieze` 与 `buildFourSidedDougongRing` 重复生成同高水平枋板，导致几乎所有大殿檐口出现 2–3 层重合横带。
4. **`#03` 大雄宝殿重复南栏杆与重复碰撞盒**：旧版南向直栏杆及 `COL_#03_RAIL_W/E` + 8 根多余望柱，与新版环绕式石栏杆 `buildCarvedStoneBalustradeRun` + `COL_#03_BAL_*` 100% 重叠（`ratio = 1.00`）。
5. **局部附加屋顶/天窗与主屋面及斗拱穿插**：
   - `#02` 天王殿 `抱厦` 侵入南墙与主屋面，并压住斗拱 `DG1`（`oy = 0.84m`）；
   - `#08` 药师殿气楼、`#14` 罗汉堂天窗亭下檐插入主屋脊（`oy = 0.88m` / `1.21m`）；
   - `#18` 法堂 `抱厦` 插入南墙（`z = 7.36..11.54` vs `8.25`）；
   - `#10` 鼓楼与 `#19` 藏经阁平座斗拱埋入下层裙檐内部。
6. **门框与石拱重复、`#19` 书架穿柱、缓冲泄漏**：
   - `#01`、`#10`、`#11` 石拱门洞内重复生成红木门套；
   - `#19` 藏经阁书架 `shelfXs = [6.5, 10.5, 14.0]` 与内柱碰撞（`ratio = 0.62`）；
   - `addEaveDougong` 调用 `buildFourSidedDougongRing(parent, [], ...)` 传入空数组，造成几何体未纳入 `dispose` 跟踪；
   - `v92BuildingBuilder.ts` 存在未使用的 `buildDougongSystem` / `DougongPlacement` 导入。

---

## 二、已清除的重复构件清单

| 位置 | 清理前问题 | 本轮修复措施 | 清理后结果 |
|---|---|---|---|
| `v93HanArchitectureParts.ts` | `buildFourSidedDougongRing` 与外部额枋/压枋高度重叠 | 新增 `architraveMat`、`includeGiltTrim`，按 `鎏金珠边 -> 旋子彩绘额枋 -> 深色普拍枋 -> 斗拱 -> 挑檐桁` 零重叠顺接；`雀替` 紧贴额枋底面 | 上层檐口单一装配，0.00m Y 重叠 |
| `#01` 山门殿 | 3 层异常叠顶 + 内脊檩穿插重檐腰枋（2 处）+ 重复石拱木门框 + 重复 `addExteriorStoneDadoAndFrieze` 额枋 + 斗拱几何未跟踪 | 删除冲突第 3 层 `山门中阁` 屋顶，保留 2 层重檐歇山顶；`addInteriorRoofStructure` 增加 `doubleEave` 收窄并限高（`maxRise = 1.42m`）；石拱门 `skipDoorFrame: true`；`skipFrieze: true`；传入 `geometries` | `roofs = 2`（`8.85..11.10`, `11.53..14.84`），`FRZ_OV = 0` |
| `#02` 天王殿 | `抱厦` 侵入南墙/主屋面/斗拱 + 调整后檐口遮挡匾额 | `抱厦` 外移至南墙外且低于主斗拱与主檐（`R0 7.06..7.89`）；匾额微调至 `stH + 4.68`（高 `0.88m`）置于 `抱厦` 檐下前口 | `ROOF_OV = 0`，`PLAQUE:天王殿 = CLEAR` |
| `#03` 大雄宝殿 | 重复南栏杆 + `COL_#03_RAIL_W/E`（`ratio = 1.00`）+ 8 根冗余望柱 + 重复额枋 | 移除旧版南栏杆与 `COL_#03_RAIL_W/E`、多余望柱，仅保留统一环绕式石栏杆 `COL_#03_BAL_*`；移除冗余额枋调用；斗拱传入 `geometries` | `BAL_OV = 0`，`buildingColliders = 749`（减少 2） |
| `#04` / `#09` / `#18` 重檐殿 | 室内脊檩宽度/高度可能突破重檐上腰 | 统一传入 `doubleEave` 给 `addInteriorRoofStructure` | 全部重檐殿 `FRZ_OV = 0` |
| `#08` 药师殿 / `#14` 罗汉堂 | 气楼 / 采光天窗下檐插入主屋面 | 抬升气楼/天窗檐口至主屋脊之上并补齐基座颈墙（`#08: 12.30..14.07 > 12.00`；`#14: 11.88..15.08 > 11.60`） | `ROOF_OV = 0` |
| `#10` 鼓楼 / `#11` 钟楼 | 石拱门重复红木门框；`#10` 平座斗拱埋入下裙檐 | `skipDoorFrame: true`；地面吊顶内缩；`#10` 抬升 `upperY` 并补齐红墙颈圈使平座斗拱脱离裙檐 | `DG` 与裙檐清晰分离，`FRZ_OV = 0` |
| `#18` 法堂 | `抱厦` 切入南墙；调整后檐口遮挡匾额 | `ftPortico` 外移至南墙外（`z > 8.25`）且低于下檐；匾额微调至 `stH + 4.25`（高 `0.88m`） | `ROOF_OV = 0`，`PLAQUE:法堂 = CLEAR` |
| `#19` 藏经阁 | 书架与内柱重叠（`ratio = 0.62`）+ 平座斗拱埋入裙檐 + 重复二层额枋 | 书架 `shelfXs` 调整为 `[6.4, 13.0, 15.8]`；抬升 `floor2Y` 并补颈圈；删除二层上方重复 `xuanziFrieze`；`skipFrieze: bw >= 18` | `PROP_PILLAR_OV = 0` |
| 次级殿堂（`#13..#42`） | 顶枋与 `xuanziFrieze` 大面积重叠 | 顶枋高度 `0.32 -> 0.24` 且 `friezeTopDrop: 0.26` | 全寺 `FRZ_OV = 0` |
| `v92BuildingBuilder.ts` | 无用导入与空数组泄漏 | 移除 `buildDougongSystem` / `DougongPlacement` 导入；`addEaveDougong` 显式追踪 `geometries` | 零无用导入与几何泄漏 |

---

## 三、统一单一装配层级结构

每座殿堂现遵循唯一的垂直装配顺序（自下而上无重叠）：

1. **台基与踏步**：`whiteMarble` 须弥座台基 + 统一外挑踏步 + 单一环绕式石栏杆（如 `#03` 仅 `COL_#03_BAL_*`）。
2. **墙体与门窗**：石质台基裙墙（`dado`）+ 唯一门框（石拱门洞 `skipDoorFrame: true`）+ 柱网（外廊柱与内柱避让通道与书架）。
3. **室内屋架**：`addInteriorRoofStructure`（重檐殿开启 `doubleEave` 收窄限高），望板/檩/抬梁架/藻井严格收于腰墙以内且低于上腰额枋。
4. **唯一檐部额枋与斗拱圈**：`buildFourSidedDougongRing` 统一负责 `鎏金边 -> 旋子彩绘额枋 -> 普拍枋 -> 斗拱 -> 挑檐桁`；避免重复调用 `addExteriorStoneDadoAndFrieze` 额枋。
5. **屋面层**：单檐或正规 2 层重檐；`抱厦` 严格位于主墙外侧且低于主檐/斗拱；气楼/天窗严格高于主屋脊并设基座颈墙。
6. **匾额、楹联与室内礼佛**：全部 32 块匾额、26 幅楹联、佛像/供桌/经架/钟鼓/可交互门（53 扇默认开启，11 座佛塔 0 门）均完整保留。

---

## 四、整改前后 62 实体自动化扫描对比

| 指标 | 整改前 | 整改后 | 状态 |
|---|---:|---:|---|
| 构建实体总数（54 总规 + 8 扩建塔） | 62 | 62 | `PASS` |
| 重复实体 ID 数 | 0 | 0 | `PASS` |
| 建筑碰撞盒总数 | 751 | 749（仅移除 `#03` 2 个重复栏杆） | `PASS` |
| 重复碰撞盒 ID 数 | 0 | 0 | `PASS` |
| 屋顶间异常相交（`totalRoofOv`） | 3 | 0 | `PASS` |
| 额枋与木枋叠层 Z-fighting（`totalFrzArchOv`） | 254 | 0 | `PASS` |
| 栏杆间重复重叠（`totalBalOv`） | 2 | 0 | `PASS` |
| 道具与柱网穿插（`totalColPropPillarOv`） | 2 | 0 | `PASS` |
| 斗拱埋入裙檐/抱厦（原 `#02`/`#10`/`#19`） | 有（含 `#02` `DG1` `oy=0.84m`） | 0 异常（仅 `#01/#03/#19` 挑檐桁自然托承 `0.25–0.35m`） | `PASS` |
| 道路 / `#05` 地藏殿 / 台阶树木侵入（2276 棵） | 0 | 0 | `PASS` |
| 匾额正视射线检测（32 块） | 全部 `CLEAR` | 全部 `CLEAR`（含修复后 `#02`、`#18`） | `PASS` |
| 静态合批后网格总数（门+建筑+道路） | <=920 | 533（门 386 / 建筑 145 / 道路 2） | `PASS` |

---

## 五、全寺 62 实体完整清单与建筑形制

> 说明：`#38 南山大照壁` 按既有要求保持隐藏（不生成碰撞盒、中轴 `(0,110)` 可通行）；总规数据中不存在“文殊殿”，未作虚构添加。

| ID | 名称 | 类别 | 尺寸 (W×D×H m) | 区域 | 形制/屋顶摘要 |
|---|---|---|---|---|---|
| `#01` | 山门殿（三门正殿） | solid-building | 40×16×14.8 | V92-Z02 | 2 层重檐歇山顶（已移除异常第 3 层 `山门中阁`），三石拱门 |
| `#02` | 天王殿 | solid-building | 34×19×14.2 | V92-Z03 | 单檐歇山顶 + 前出卷棚 `抱厦` |
| `#03` | 大雄宝殿 | solid-building | 52×30×24.2 | V92-Z04 | 重檐大殿（单套统一环绕石栏杆），金色琉璃瓦 |
| `#04` | 观音殿（东配主殿） | solid-building | 32×18×14.4 | V92-Z04 | 重檐主配殿（`doubleEave` 收窄内屋架） |
| `#05` | 地藏殿（西配主殿） | solid-building | 32×18×14.4 | V92-Z04 | 单檐大配殿（门前道路 0 树木） |
| `#06` | 祖师殿（西中庭配殿） | solid-building | 23×14.5×12.6 | V92-Z03 | 配殿单檐屋面 |
| `#07` | 伽蓝殿（东中庭配殿） | solid-building | 23×14.5×12.6 | V92-Z03 | 配殿 + 朱红牌楼式门框 |
| `#08` | 药师殿（西厢北主殿） | solid-building | 21×13.5×12 | V92-Z03 | 单檐主殿 + 抬升绿色采光气楼 |
| `#09` | 普贤殿（东厢北主殿） | solid-building | 21×13.5×12 | V92-Z03 | 重檐配殿（`doubleEave` 收窄内屋架） |
| `#10` | 鼓楼（西前院） | solid-building | 12×12×16 | V92-Z02 | 双层重楼（抬升上层，平座斗拱与裙檐分离） |
| `#11` | 钟楼（东前院） | solid-building | 12×12×16 | V92-Z02 | 下方上八角重楼钟亭 |
| `#12` | 禅修堂（西厢中堂） | solid-building | 19×12.5×11 | V92-Z03 | 厢房堂殿（单层屋面） |
| `#13` | 延寿客堂（东厢中堂） | solid-building | 19×12.5×11 | V92-Z03 | 厢房堂殿（单层屋面） |
| `#14` | 罗汉堂（西内厢） | solid-building | 20×13×11.6 | V92-Z03 | 主屋面 + 抬升中央攒尖采光天窗阁 |
| `#15` | 祖堂（东内厢） | solid-building | 20×13×11.6 | V92-Z03 | 内厢堂殿（单层屋面） |
| `#16` | 五观堂（大型素斋堂） | solid-building | 25×16.5×12.4 | V92-Z05 | 西院大斋堂（单层屋面） |
| `#17` | 云水僧寮 | solid-building | 20×12.5×11 | V92-Z05 | 僧寮建筑（单层屋面） |
| `#18` | 法堂（演法大讲堂） | solid-building | 36×16.5×15.2 | V92-Z05 | 重檐大讲堂 + 前出三开间卷棚 `抱厦` |
| `#19` | 藏经阁（重楼万卷经阁） | solid-building | 38×15.6×17 | V92-Z05 | 真两层重楼藏经阁（书架避让内柱，平座斗拱分离） |
| `#20` | 方丈禅院 | solid-building | 20×13.5×11.2 | V92-Z05 | 北苑院落主堂 |
| `#21` | 戒堂（清净律院） | solid-building | 17×12.5×10.6 | V92-Z05 | 律院堂殿 |
| `#22` | 大寮（香积后厨） | solid-building | 17×12.5×9.8 | V92-Z05 | 西院后勤建筑 |
| `#23` | 莲池水榭 | solid-building | 15×9×9 | V92-Z06 | 临水敞轩卷棚水榭（绿琉璃瓦） |
| `#24` | 后山门（慈云北门） | solid-building | 12×4×7.8 | V92-Z08 | 北轴门楼 |
| `#25` | 祖师主塔（七层八角） | solid-building | 10×10×32 | V92-Z08 | 七层八角密檐主塔（0 门，实心基座） |
| `#26` | 东山舍利塔 | solid-building | 6×6×18 | V92-Z08 | 东山主塔（0 门，实心基座） |
| `#27` | 东山竹影亭 | solid-building | 5×5×5.8 | V92-Z08 | 攒尖园林亭 |
| `#28M` | 静修院主禅堂 | solid-building | 40×22×13.2 | V92-Z07 | 静修大禅堂 |
| `#28S01..#28S10` | 林间独栋静修精舍 01–10（共 10 座） | solid-building | 8×6.6×6.8 | V92-Z07 | 独栋青灰瓦精舍（松韵居..寂照居） |
| `#29` | 云巅佛阁 | solid-building | 12×9×10.5 | V92-Z09 | 云海台主亭阁 |
| `#30` | 东碑亭（御碑亭） | solid-building | 4.8×4.8×6.2 | V92-Z01 | 单层方亭 |
| `#31` | 西碑亭（功德接引亭） | solid-building | 4.8×4.8×6.2 | V92-Z01 | 单层方亭 |
| `#32` | 南麓东净房 | solid-building | 8×6×5.4 | V92-Z01 | 配套设施（内凹踏步） |
| `#33` | 中庭西净房 | solid-building | 8×6×5.4 | V92-Z03 | 配套设施 |
| `#34` | 北苑东净房 | solid-building | 8×6×5.4 | V92-Z06 | 配套设施 |
| `#35` | 莲苑茶寮 | solid-building | 15×10.5×8.6 | V92-Z06 | 松竹茶室 |
| `#36` | 西山松风亭 | solid-building | 5×5×5.8 | V92-Z08 | 攒尖园林亭 |
| `#37` | 西山高僧塔 | solid-building | 6×6×18 | V92-Z08 | 西山主塔（0 门，实心基座） |
| `#38` | 南山大照壁（保持隐藏） | solid-building | 26×1.6×6.8 | V92-Z02 | 隐藏，中轴通畅 |
| `#39` | 南麓迎宾牌坊 | solid-building | 16×2.4×11.2 | V92-Z01 | 迎宾石木牌坊 |
| `#40` | 东经幢 | solid-building | 2.2×2.2×9.6 | V92-Z02 | 石雕经幢 |
| `#41` | 西经幢 | solid-building | 2.2×2.2×9.6 | V92-Z02 | 石雕经幢 |
| `#42` | 后山塔林巡护驿站 | solid-building | 7×5.5×6.2 | V92-Z08 | 巡护配套建筑 |
| `POND01` | 东北放生大莲池 | water-basin | 40×68×1.2 | V92-Z06 | 水体与荷叶莲池 |
| `PLAT01` | 云海静修台 | terrace-platform | 36×28×2.4 | V92-Z09 | 高台石基观景台 |
| `PG_E1` | 灵岩砖塔 | pagoda | 五层方形唐塔 | 塔林 | 0 门，实心基座 |
| `PG_W1` | 静月石塔 | pagoda | 五层八角石塔 | 塔林 | 0 门，实心基座 |
| `PG_E2` | 慈云覆钵塔 | pagoda | 三层覆钵塔 | 塔林 | 0 门，实心基座 |
| `PG_W2` | 妙法覆钵塔 | pagoda | 三层覆钵塔 | 塔林 | 0 门，实心基座 |
| `PG_NE` | 普慧七级塔 | pagoda | 七层八角塔 | 塔林 | 0 门，实心基座 |
| `PG_NW` | 清凉五级塔 | pagoda | 五层方形塔 | 塔林 | 0 门，实心基座 |
| `PG_E3` | 松涛小塔 | pagoda | 三层八角塔 | 塔林 | 0 门，实心基座 |
| `PG_W3` | 竹韵小塔 | pagoda | 三层方形塔 | 塔林 | 0 门，实心基座 |

---

## 六、回归测试与最终验收表

已在 `src/v92Temple/tests/07_phase3b_walk_verify.ts` 新增回归测试 `V9.3 global architecture duplication elimination`，锁定：唯一实体 ID（62）、唯一碰撞盒 ID、`COL_#03_RAIL_W/E` 已移除且仅保留 `COL_#03_BAL_*`、`0` 栏杆重叠、`0` 道具穿柱、`#01` 冲突第 3 层屋顶不复发、`doubleEave` 内屋架收窄限高、`addEaveDougong` 显式追踪几何、`skipDoorFrame` 生效。

| 验收项 | 结果 | 证据/说明 |
|---|---|---|
| TypeScript Lint (`tsc --noEmit`) | `PASS` | `lint_applet` 0 错误 |
| 生产构建 (`compile_applet`) | `PASS` | `Build succeeded - the applet is compiled` |
| 冻结基线保护（154/154 SHA-256） | `PASS` | `06_freeze_protection.test.ts` 全部通过（0 违规） |
| 综合回归与去重测试（8/8） | `PASS` | `07_phase3b_walk_verify.ts` 全通（含 32 匾额 `CLEAR`、0 树木侵入、0 重复/穿插） |
| 62 实体几何叠层扫描（合批前） | `PASS` | `totalRoofOv=0`、`totalFrzArchOv=0`、`totalBalOv=0`、`totalColPropPillarOv=0` |
| 开发服健康检查（`127.0.0.1:3000`） | `PASS` | `HTTP 200` |
| 真实浏览器画面/截图复核 | `PENDING` | 容器内无 Chromium/Playwright/xvfb，需在预览界面人工目视复核 |

---

## 七、保护红线核对

- 原始 V9.2 冻结基线（154/154 SHA-256）、`src/App.tsx`、`src/v74Temple/*`、`src/v80*/*`、`src/aiTempleLab/*` 均未改动。
- 未降低视高（1.62m）、行走速度（1.55 / 2.8 m/s）或佛像比例（4.5×）；未恢复 `#38`；未虚构“文殊殿”。
- 未启动 Phase 3C，未执行 Publish 或 Deploy。
