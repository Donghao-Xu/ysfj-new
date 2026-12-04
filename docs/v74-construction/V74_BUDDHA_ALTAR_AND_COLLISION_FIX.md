# 云上梵境 V7.4：佛像雕刻升级、镂空背光与大殿礼敬净空报告

## 1. 整改目标

消除全寺造像由粗放球体/方块拼接及实心厚圆盘背光带来的失真问题，并验证 `#03 大雄宝殿` 内拜垫礼敬路径与碰撞体设置，确保信众可由前门平滑步入拜垫前并清晰仰观主尊金身。

## 2. 多部件鎏金雕刻造像系统（`src/v74Temple/v74SculptedStatues.ts`）

新建独立造像雕刻库，覆盖七类传统汉传佛教尊像：
1. **`createSculptedSeatedBuddha`**：立体双层 16 瓣仰覆莲台、盘膝衣褶与垂落袈裟衣裙、渐收躯干与斜披田相袈裟、球形肩肘关节与宽松袖口（`rCuff`）、贴合雕塑手印（施无畏印含腕/掌/拇指轮廓；禅定/药师捧钵印配药钵）、圆润面相与螺发肉髻。
2. **`createSculptedGuanyin`**：仰覆莲台、飘逸衣裙及垂肩天衣飘带、左手托玉净瓶、右手持杨柳枝、五叶花冠。
3. **`createSculptedDizang`**：地藏菩萨坐像、毗卢宝冠、右手九环锡杖、左手摩尼宝珠。
4. **`createSculptedMaitreya` & `createSculptedSkanda`**：`#02 天王殿` 南向袒腹布袋弥勒（配念珠）与北向金甲韦驮护法（配降魔杵）。
5. **`createSculptedHeavenlyKing`**：四大天王分持琵琶、宝剑、宝珠金环、宝幢慧伞。
6. **`createSculptedDisciple`**：`#03` 胁侍阿难、迦叶及罗汉尊者立像，带肩肘袖管并与胸前精准合掌成 **合十礼敬手势（Anjali Mudra）**。
7. **`createOpenworkMandorla`**：以三层透光圆环（头光环/卷草中环/外廓边环）、12 根放射镂空辐条与环周火焰尖舌取代厚实圆饼遮挡，让殿内暖光与金漆背屏透出层次感。

## 3. `#03`、`#04` 内存升级与全殿净空验证

- **冻结殿堂无侵入升级**：通过 `upgradeFrozenMainHallSanctuary` 与 `upgradeFrozenGuanyinSanctuary` 在内存中替换原始简易造像组件，保留全部原始石座、供案、长明灯、拜垫及世界坐标（`#03` 佛像台座 `[0, 0.62, -25.15]`；阿难迦叶置左右两翼 `X = ±1.62, Z = -25.15`，完全避开礼敬中轴通道），并增设 `PointLight(0xffdfb4, 2.3, 14, 1.35)` 暖光照明。
- **Playwright Test 3 实测验证**：
  - 由 `#03` 殿门 `[0, 2.25, -18.5]` 连续步行 `21` 步到达拜垫核心点 `[0, 2.24, -21.23]`（地面高程 `feetY = 0.62m`，识别为 `大雄宝殿内殿金砖地面`）：`hitWalkableBoundary: false`，`isColliding: false`，`contactLabels: []`。
  - 定点朝向主尊实拍 `t3_main_hall_buddha.png`、`t3_guanyin_hall_statue.png`、`t3_dizang_hall_statue.png` 与 `t3_tianwang_maitreya.png`，画面中拜垫、供案、长明灯与雕刻主尊、镂空背光清晰完整，无任何碰撞阻挡或贴面穿模。
