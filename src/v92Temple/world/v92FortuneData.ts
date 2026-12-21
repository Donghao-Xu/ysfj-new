export type V92FortuneGrade = "上上签" | "上签" | "中上签" | "中签";

export interface V92FortuneLot {
  lotNumber: number;
  title: string;
  grade: V92FortuneGrade;
  poem: [string, string, string, string];
  interpretation: string;
  advice: string;
}

/**
 * 24 traditional Han-Buddhist temple fortune lots (`灵签`).
 * Written with calm, compassionate, non-superstitious Buddhist wisdom encouraging
 * mindfulness, steadiness, gratitude, and right action.
 */
export const V92_FORTUNE_LOTS: readonly V92FortuneLot[] = [
  {
    lotNumber: 1,
    title: "晨钟初响 · 万象生辉",
    grade: "上上签",
    poem: ["云开古刹日初升", "晓雾消融万壑明", "净意一念生妙果", "前程坦荡自清宁"],
    interpretation: "积久之善念将迎清朗转机，心中疑云渐散，事宜顺势而行。",
    advice: "保持谦和与初心，切莫急于炫耀，稳步推进必得圆满。",
  },
  {
    lotNumber: 2,
    title: "青灯古佛 · 静待花开",
    grade: "上签",
    poem: ["山静松风入禅窗", "不争春色自留香", "培根固本须时日", "静候因缘瓜果芳"],
    interpretation: "当前宜筑基蓄力，急功近利反难成器，沉心耕耘自有收获。",
    advice: "多做实事少生烦忧，耐心照料眼下每一分细节。",
  },
  {
    lotNumber: 3,
    title: "莲出幽塘 · 清净自在",
    grade: "上上签",
    poem: ["十里荷塘映碧天", "尘埃不染玉莲鲜", "心无挂碍身常泰", "贵人相助共结缘"],
    interpretation: "周围环境纵有纷扰，唯持正念便能脱颖而出，亦易逢良师益友。",
    advice: "言行坦荡，广结善缘，自然水到渠成。",
  },
  {
    lotNumber: 4,
    title: "步步生阶 · 厚积薄发",
    grade: "上签",
    poem: ["千级石阶入翠微", "足踏实地莫生疑", "风吹松影心不动", "登顶方知眼界宽"],
    interpretation: "眼前虽有辛劳攀登，但每一步都在积累坚实福慧，后势向好。",
    advice: "拆解远大目标为当下小步，持续精进勿轻言退。",
  },
  {
    lotNumber: 5,
    title: "烟雨微凉 · 暂歇明志",
    grade: "中签",
    poem: ["细雨湿阶鸟暂栖", "云深莫问路高低", "檐前静听滴泉韵", "雨歇山晴各有期"],
    interpretation: "时运处于蓄势与调整之间，强求突破不如暂歇审视方向。",
    advice: "适度放缓脚步，整理思绪、修身养神，静待晴明。",
  },
  {
    lotNumber: 6,
    title: "慈风和露 · 家和万兴",
    grade: "上签",
    poem: ["和风细雨润芳郊", "庭前翠竹渐凌霄", "彼此相扶心相印", "一门欢喜少煎熬"],
    interpretation: "人际与家宅趋于和谐融洽，误解有望冰释，合作顺畅。",
    advice: "多以倾听与感恩回应身边人，柔声善语能化解千结。",
  },
  {
    lotNumber: 7,
    title: "慧镜明心 · 去芜存菁",
    grade: "中上签",
    poem: ["拂拭明镜不见尘", "是非真伪自分明", "舍却执念轻舟远", "一苇渡江月满轮"],
    interpretation: "关键在于舍弃多余负担与旧日成见，认清真正重要之事。",
    advice: "做减法胜过盲目求多，果断放下无益牵挂。",
  },
  {
    lotNumber: 8,
    title: "檀香一炷 · 诚感必应",
    grade: "上签",
    poem: ["清香袅袅达云霄", "心诚志笃路非遥", "纵经小阻终无碍", "明月还照旧山桥"],
    interpretation: "真挚用心之事终将得到回应，纵偶有波折亦很快转安。",
    advice: "守住本心承诺，始终如一便无悔亦无失。",
  },
  {
    lotNumber: 9,
    title: "松间鹤鸣 · 声闻四野",
    grade: "上上签",
    poem: ["古松高立傲云霞", "一鹤清鸣落晚沙", "久藏才德终显露", "名实相副众人嘉"],
    interpretation: "过往默默积累的学识与担当将获得认可，迎来施展舞台。",
    advice: "保持虚怀若谷，以德配位，福泽方能长久。",
  },
  {
    lotNumber: 10,
    title: "平湖秋月 · 朗照乾坤",
    grade: "上签",
    poem: ["秋水澄明镜不开", "一轮孤月入怀来", "收心返观诸事顺", "莫随浮浪起尘埃"],
    interpretation: "局势渐趋明朗平稳，宜借此良机厘清长远规划。",
    advice: "勿被一时喧哗动摇判断，静处自有清慧。",
  },
  {
    lotNumber: 11,
    title: "独木成桥 · 审慎前行",
    grade: "中签",
    poem: ["溪横独木水湍流", "轻举妄动易生忧", "先看落脚稳如石", "徐行安渡彼岸洲"],
    interpretation: "眼前面临关键抉择或风险节点，须步步仔细核算。",
    advice: "宁慢勿躁，重要决定宜征询贤者意见再行落定。",
  },
  {
    lotNumber: 12,
    title: "甘露洒净 · 消融旧愁",
    grade: "上签",
    poem: ["一瓶甘露洒尘间", "宿怨旧愁尽化烟", "转念宽容天地阔", "轻装再赴好山川"],
    interpretation: "困扰良久之事即将松动缓解，身心负担逐渐减轻。",
    advice: "学着原谅过去的不完美，把精力转向崭新开始。",
  },
  {
    lotNumber: 13,
    title: "藏经阁静 · 广学增慧",
    grade: "中上签",
    poem: ["万卷贝叶藏古楼", "灯下研读解百忧", "今日多添一分识", "他年济世免徘徊"],
    interpretation: "最利进修学习、钻研技艺与沉淀内在实力。",
    advice: "抽离琐碎杂务，留出整段清净时光精进学业。",
  },
  {
    lotNumber: 14,
    title: "竹林听风 · 随顺因缘",
    grade: "中上签",
    poem: ["翠竹低昂顺长风", "刚柔并济意从容", "不必事事争高下", "退后一步海天空"],
    interpretation: "遇事若以刚硬对抗易损，灵活变通反能化险为夷。",
    advice: "顺应客观规律调整策略，柔和而坚定。",
  },
  {
    lotNumber: 15,
    title: "暮鼓沉吟 · 警醒初心",
    grade: "中签",
    poem: ["暮鼓声声彻九重", "唤回迷客出烟丛", "检点身心无愧怍", "重整行囊又逢春"],
    interpretation: "提醒当下稍有懈怠或偏离初衷，宜及时自省修正。",
    advice: "诚实面对不足并立即调整，亡羊补牢为时不晚。",
  },
  {
    lotNumber: 16,
    title: "溪源活水 · 生机绵绵",
    grade: "上签",
    poem: ["石缝清泉日夜流", "涓涓汇作碧潭幽", "勤行小善不嫌少", "自有盈盈福泽留"],
    interpretation: "细水长流之运势，虽非骤富骤显，却稳健持久无虞。",
    advice: "重视日常微习惯与点滴信誉，终聚成江河。",
  },
  {
    lotNumber: 17,
    title: "古渡逢舟 · 机缘巧合",
    grade: "上上签",
    poem: ["夕阳渡口久徘徊", "忽见轻舟破浪来", "夙昔所期皆应手", "顺流直上绝尘埃"],
    interpretation: "等待已久的机会或协助即将出现，宜把握时机果断登舟。",
    advice: "事先做好准备，机缘到来时毫不迟疑。",
  },
  {
    lotNumber: 18,
    title: "山花野径 · 意外之喜",
    grade: "中上签",
    poem: ["不经意处觅芳踪", "幽谷斜阳花正红", "放下执着寻妙趣", "无心插柳荫亦浓"],
    interpretation: "执着于单一结果反而束手，放松心境却可能收获惊喜。",
    advice: "保持好奇与开放，接纳生活安排的不同风景。",
  },
  {
    lotNumber: 19,
    title: "石灯长明 · 守望相助",
    grade: "上签",
    poem: ["长夜微光一盏灯", "虽小亦能照行人", "施人方便己得乐", "同舟共济渡寒冬"],
    interpretation: "主动助人不仅温暖他人，也为自己铺就长远福田。",
    advice: "遇同行者困难时伸出援手，团队协同威力倍增。",
  },
  {
    lotNumber: 20,
    title: "秋叶归根 · 收获守成",
    grade: "中上签",
    poem: ["丹枫飘落覆青苔", "历尽荣枯见本来", "收拢散财归稳处", "丰盈积蓄待春开"],
    interpretation: "前期耕耘已见实效，此刻更宜做好成果汇总与守成。",
    advice: "妥善保管既有资源，避免盲目扩张。",
  },
  {
    lotNumber: 21,
    title: "云海观台 · 胸襟开阔",
    grade: "上上签",
    poem: ["万顷云涛脚下生", "群山俯首寂无声", "心包太虚无阻隔", "百事通达自圆成"],
    interpretation: "格局跃升之时，从更高维度俯瞰问题，难题迎刃而解。",
    advice: "跳出局部得失计较，以长远眼光布局未来。",
  },
  {
    lotNumber: 22,
    title: "青石苔痕 · 勿忘旧恩",
    grade: "中签",
    poem: ["古碑新苔记录明", "前人栽树荫后生", "饮水思源常念恩", "心存厚道运自平"],
    interpretation: "运势平稳，若能回望感恩曾提携己身之人，更添助力。",
    advice: "常怀报恩之心，重情重义自得稳固支持。",
  },
  {
    lotNumber: 23,
    title: "寒梅破雪 · 苦尽甘来",
    grade: "上签",
    poem: ["彻骨寒风雪满枝", "暗香先报早春时", "耐得一时寂寞苦", "晴日融冰花更奇"],
    interpretation: "困难已近尾声，坚守住最后一段耐力便见曙光。",
    advice: "切忌黎明前泄气，保持规律作息与坚定信念。",
  },
  {
    lotNumber: 24,
    title: "万缘皆寂 · 安住当下",
    grade: "上签",
    poem: ["一念回光万虑休", "风清月白自在游", "不忧未至不追往", "当下即是最胜秋"],
    interpretation: "最好的顺境源自内心安定，身心安住处即是净土。",
    advice: "深呼吸，珍惜眼前茶饭与同行之人，喜乐自生。",
  },
];
