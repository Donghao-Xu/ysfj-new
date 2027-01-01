import type {
  DigitalSutraRecord,
  SutraCategory,
  SutraContentType,
  SutraDeityTag,
  SutraPracticeTag,
  SutraSectTag,
  SutraShelfId,
  SutraTopCategoryId,
} from "./v92SutraTypes";

export type SutraLookupMode = "system" | "deity" | "practice" | "shelf";

export interface SutraSubSubCategoryMeta {
  id: string;
  label: string;
  description?: string;
}

export interface SutraSubCategoryMeta {
  id: string;
  label: string;
  description?: string;
  children?: SutraSubSubCategoryMeta[];
}

export interface SutraTopCategoryMeta {
  id: SutraTopCategoryId;
  code: string;
  label: string;
  subtitle: string;
  description: string;
  defaultShelfId: SutraShelfId;
  defaultLegacyCategory: SutraCategory;
  subcategories: SutraSubCategoryMeta[];
}

export const SUTRA_TRADITION_LABEL = "汉传佛教" as const;

export const SUTRA_CONTENT_TYPES: SutraContentType[] = [
  "经典",
  "赞偈",
  "圣号",
  "陀罗尼",
  "仪轨",
  "注疏",
  "白话译解",
  "史传",
  "文化资料",
];

export const SUTRA_CONTENT_TYPE_META: Record<
  SutraContentType,
  { label: string; shortNote: string; badgeCls: string }
> = {
  经典: {
    label: "经典",
    shortNote: "佛说及根本圣典原文",
    badgeCls: "bg-[#6b4f1d]/80 text-[#fce6a6] border border-[#e0b25c]/40",
  },
  赞偈: {
    label: "赞偈",
    shortNote: "佛菩萨赞颂与偈文",
    badgeCls: "bg-[#4f324a]/80 text-[#f3d4ee] border border-[#c98dc0]/35",
  },
  圣号: {
    label: "圣号",
    shortNote: "佛菩萨名号称念",
    badgeCls: "bg-[#7a3a22]/80 text-[#ffdecb] border border-[#e29169]/35",
  },
  陀罗尼: {
    label: "陀罗尼",
    shortNote: "真言与总持咒语",
    badgeCls: "bg-[#2c3f63]/80 text-[#d3e5ff] border border-[#7ea8e6]/35",
  },
  仪轨: {
    label: "仪轨",
    shortNote: "课诵、礼忏与法会程序",
    badgeCls: "bg-[#264b3a]/80 text-[#d4f5e2] border border-[#6ec297]/35",
  },
  注疏: {
    label: "注疏",
    shortNote: "祖师论著、注疏与讲记",
    badgeCls: "bg-[#3d382c]/90 text-[#e8dcc2] border border-[#b9ab8c]/35",
  },
  白话译解: {
    label: "白话译解",
    shortNote: "现代译文、逐句与术语讲解",
    badgeCls: "bg-[#2f454a]/85 text-[#d1edf2] border border-[#7cb8c4]/35",
  },
  史传: {
    label: "史传",
    shortNote: "佛教史志与高僧传记",
    badgeCls: "bg-[#463628]/85 text-[#f0dec4] border border-[#c9a374]/35",
  },
  文化资料: {
    label: "文化资料",
    shortNote: "故事公案、词典与艺术",
    badgeCls: "bg-[#36393b]/85 text-[#dde3e6] border border-[#9aa7ad]/35",
  },
};

export const SUTRA_DEITY_LIST: Array<{
  id: SutraDeityTag;
  label: string;
  hallNote: string;
}> = [
  { id: "释迦牟尼佛", label: "释迦牟尼佛", hallNote: "大雄宝殿 · 根本经典" },
  { id: "弥勒菩萨", label: "弥勒菩萨", hallNote: "天王殿 · 唯识与兜率" },
  { id: "观音菩萨", label: "观音菩萨", hallNote: "观音殿 · 大悲普门" },
  { id: "文殊菩萨", label: "文殊菩萨", hallNote: "大文殊殿 · 般若智慧" },
  { id: "普贤菩萨", label: "普贤菩萨", hallNote: "大普贤殿 · 十大愿王" },
  { id: "地藏菩萨", label: "地藏菩萨", hallNote: "地藏殿 · 大愿孝亲" },
  { id: "药师佛", label: "药师佛", hallNote: "药师殿 · 消灾延寿" },
  { id: "阿弥陀佛", label: "阿弥陀佛", hallNote: "净土宗 · 西方极乐" },
  { id: "虚空藏菩萨", label: "虚空藏菩萨", hallNote: "大集部 · 智慧福德" },
  { id: "大势至菩萨", label: "大势至菩萨", hallNote: "净土五经 · 念佛圆通" },
  { id: "其他菩萨", label: "其他菩萨", hallNote: "维摩诘、药王等" },
];

export const SUTRA_PRACTICE_LIST: Array<{
  id: SutraPracticeTag;
  label: string;
  note: string;
}> = [
  { id: "阅读", label: "阅读", note: "经论研读与义理探究" },
  { id: "诵经", label: "诵经", note: "日常读诵根本经典" },
  { id: "念佛", label: "念佛", note: "持名念佛与净土观想" },
  { id: "禅修", label: "禅修", note: "止观坐禅与心性参究" },
  { id: "礼忏", label: "礼忏", note: "礼佛忏悔与消业净心" },
  { id: "法会", label: "法会", note: "丛林共修与法会仪轨" },
  { id: "回向", label: "回向", note: "功德回向与发愿文" },
];

export const SUTRA_SECT_LIST: SutraSectTag[] = [
  "阿含",
  "般若",
  "法华",
  "华严",
  "宝积",
  "大集",
  "涅槃",
  "净土宗",
  "禅宗",
  "天台宗",
  "华严宗",
  "法相宗",
  "三论宗",
  "律宗",
  "密教",
  "史传文化",
];

/**
 * 汉传佛教大藏经总库 · 15 大类后台规范分类体系
 * 严格区分于藏传佛教、南传佛教等其他藏经体系。
 */
export const SUTRA_TAXONOMY: SutraTopCategoryMeta[] = [
  {
    id: "01_经藏",
    code: "01",
    label: "经藏",
    subtitle: "佛教根本经典",
    description: "收录早期阿含圣典、大乘般若法华华严宝积大集涅槃及其他汉译重要经典。",
    defaultShelfId: "shelf-nw",
    defaultLegacyCategory: "般若部",
    subcategories: [
      { id: "阿含部", label: "阿含部", description: "早期佛教经典：戒定慧、因果、缘起、四圣谛、八正道" },
      {
        id: "般若部",
        label: "般若部",
        description: "智慧与空性经典",
        children: [
          { id: "心经类", label: "心经类" },
          { id: "金刚经类", label: "金刚经类" },
          { id: "大品般若类", label: "大品般若类" },
          { id: "小品般若类", label: "小品般若类" },
          { id: "文殊般若类", label: "文殊般若类" },
          { id: "其他般若经典", label: "其他般若经典" },
        ],
      },
      { id: "法华部", label: "法华部", description: "一乘佛法、诸佛智慧与菩萨道（含普门品独立阅读入口）" },
      { id: "华严部", label: "华严部", description: "华严思想、法界缘起与菩萨十地行愿" },
      { id: "宝积部", label: "宝积部", description: "大乘菩萨道、如来藏与在家菩萨修学" },
      { id: "大集部", label: "大集部", description: "大乘综合经典、护法与菩萨修行" },
      { id: "涅槃部", label: "涅槃部", description: "佛性、常乐我净与佛陀临终教诫" },
      { id: "密教相关经典", label: "密教相关经典", description: "经藏中兼涉密法与陀罗尼之经典" },
      { id: "其他大乘经典", label: "其他大乘经典", description: "楞严、楞伽、圆觉、解深密、药师、地藏等要典" },
    ],
  },
  {
    id: "02_律藏",
    code: "02",
    label: "律藏",
    subtitle: "佛教戒律典籍",
    description: "僧团制度、声闻戒律、菩萨戒与在家佛子修学规范。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "律部",
    subcategories: [
      { id: "比丘戒律", label: "比丘戒律", description: "四分律、五分律、十诵律、摩诃僧祇律等" },
      { id: "比丘尼戒律", label: "比丘尼戒律", description: "各部比丘尼戒本" },
      { id: "菩萨戒", label: "菩萨戒", description: "梵网经、璎珞本业经、优婆塞戒经、菩萨戒本" },
      { id: "在家戒律", label: "在家戒律", description: "五戒、八关斋戒、十善戒与优婆塞戒法" },
      { id: "戒律注疏", label: "戒律注疏", description: "南山律三大部及资持记等释疏" },
    ],
  },
  {
    id: "03_论藏",
    code: "03",
    label: "论藏",
    subtitle: "佛教哲学与修学论典",
    description: "中观、唯识、因明与阿毗达磨等系统哲学及修学论典。",
    defaultShelfId: "shelf-nw",
    defaultLegacyCategory: "论藏",
    subcategories: [
      { id: "中观论典", label: "中观论典", description: "龙树、提婆菩萨缘起性空诸论" },
      { id: "唯识论典", label: "唯识论典", description: "瑜伽、成唯识、摄大乘与百法明门等论" },
      { id: "因明论典", label: "因明论典", description: "佛教逻辑与认识论典籍" },
      { id: "阿毗达磨", label: "阿毗达磨", description: "俱舍、顺正理、显宗、大毗婆沙等论" },
      { id: "其他论典", label: "其他论典", description: "成实论、发智论及大乘起信论等" },
    ],
  },
  {
    id: "04_净土经典",
    code: "04",
    label: "净土经典",
    subtitle: "净土五经与祖师典籍",
    description: "净土专区核心书目：五经、重要论著、历代祖师著作与日常修持。",
    defaultShelfId: "shelf-west",
    defaultLegacyCategory: "净土部",
    subcategories: [
      { id: "净土五经", label: "净土五经", description: "无量寿经、阿弥陀经、观经、普贤行愿品、大势至圆通章" },
      { id: "净土论著", label: "净土论著", description: "往生论、往生论注、安乐集、净土十疑论等" },
      { id: "净土祖师著作", label: "净土祖师著作", description: "慧远、善导、永明、莲池、蕅益、印光等著作" },
      { id: "念佛修持", label: "念佛修持", description: "圣号、佛赞、念佛仪轨、往生咒与回向文" },
    ],
  },
  {
    id: "05_禅宗典籍",
    code: "05",
    label: "禅宗典籍",
    subtitle: "禅法传承与语录灯录",
    description: "禅宗根本典籍、历代灯录、宗师语录与止观坐禅要典。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "禅宗语录",
    subcategories: [
      { id: "禅宗根本典籍", label: "禅宗根本典籍", description: "坛经、达摩四行观、信心铭、证道歌等" },
      { id: "禅宗灯录", label: "禅宗灯录", description: "景德传灯录、五灯会元等历代传灯录" },
      { id: "禅宗语录", label: "禅宗语录", description: "临济、赵州、云门、黄檗、大慧与虚云法汇" },
      { id: "禅修典籍", label: "禅修典籍", description: "坐禅仪、小止观、禅关策进与禅门日诵" },
    ],
  },
  {
    id: "06_天台宗典籍",
    code: "06",
    label: "天台宗典籍",
    subtitle: "法华三大部与止观",
    description: "天台宗判教、止观修学与法华观音义疏典籍。",
    defaultShelfId: "shelf-ne",
    defaultLegacyCategory: "法华部",
    subcategories: [
      { id: "天台三大部", label: "天台三大部", description: "法华玄义、法华文句、摩诃止观" },
      { id: "天台教仪与义疏", label: "天台教仪与义疏", description: "四教仪、观音玄义、观音义疏、止观辅行" },
    ],
  },
  {
    id: "07_华严宗典籍",
    code: "07",
    label: "华严宗典籍",
    subtitle: "法界观门与华严疏钞",
    description: "华严宗五教十宗、法界缘起与华严经重要疏钞。",
    defaultShelfId: "shelf-ne",
    defaultLegacyCategory: "华严部",
    subcategories: [
      { id: "华严疏钞", label: "华严疏钞", description: "探玄记、华严经疏、随疏演义钞" },
      { id: "华严教观典籍", label: "华严教观典籍", description: "五教章、妄尽还源观、法界观门" },
    ],
  },
  {
    id: "08_法相宗与三论宗典籍",
    code: "08",
    label: "法相宗与三论宗典籍",
    subtitle: "宗派代表典籍索引",
    description: "支持多宗派交叉关联标签，集中查阅法相、三论、律宗代表典籍。",
    defaultShelfId: "shelf-nw",
    defaultLegacyCategory: "论藏",
    subcategories: [
      { id: "法相宗", label: "法相宗", description: "成唯识论、瑜伽师地论、摄大乘论" },
      { id: "三论宗", label: "三论宗", description: "中论、十二门论、百论" },
      { id: "律宗", label: "律宗", description: "四分律、四分律行事钞" },
    ],
  },
  {
    id: "09_菩萨经典",
    code: "09",
    label: "菩萨经典",
    subtitle: "依佛殿与圣尊索引",
    description: "方便信众依云上梵境各佛殿供奉圣尊查阅相应经典与行愿。",
    defaultShelfId: "shelf-west",
    defaultLegacyCategory: "经集部",
    subcategories: [
      { id: "观音菩萨", label: "观音菩萨", description: "普门品、心经、大悲心陀罗尼经、耳根圆通章" },
      { id: "地藏菩萨", label: "地藏菩萨", description: "地藏本愿经、十轮经、占察善恶业报经" },
      { id: "文殊菩萨", label: "文殊菩萨", description: "文殊般若经、文殊师利问菩提经等" },
      { id: "普贤菩萨", label: "普贤菩萨", description: "普贤行愿品、普贤菩萨劝发品" },
      { id: "弥勒菩萨", label: "弥勒菩萨", description: "弥勒上生经、下生经、大成佛经" },
      { id: "药师佛", label: "药师佛", description: "药师琉璃光如来本愿功德经" },
      { id: "阿弥陀佛", label: "阿弥陀佛", description: "无量寿经、观无量寿佛经、阿弥陀经" },
      { id: "其他菩萨", label: "其他菩萨", description: "维摩诘、虚空藏、大势至等菩萨经典" },
    ],
  },
  {
    id: "10_密教与陀罗尼",
    code: "10",
    label: "密教与陀罗尼",
    subtitle: "真言总持与密部要典",
    description: "汉传密教经典、陀罗尼经与常用真言咒语，严格区分于经藏原经。",
    defaultShelfId: "shelf-west",
    defaultLegacyCategory: "密教陀罗尼",
    subcategories: [
      { id: "密教重要经典", label: "密教重要经典", description: "大日经、金刚顶经、苏悉地经" },
      { id: "陀罗尼经典", label: "陀罗尼经典", description: "大悲心陀罗尼经、佛顶尊胜陀罗尼经、楞严咒" },
      { id: "常用真言及咒语", label: "常用真言及咒语", description: "大悲咒、往生咒、药师灌顶真言、准提咒等" },
    ],
  },
  {
    id: "11_祖师著述",
    code: "11",
    label: "祖师著述",
    subtitle: "按历史时期与高僧索引",
    description: "从东晋至近代历代汉传高僧大德代表著述与开示文钞。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "其它典籍",
    subcategories: [
      {
        id: "东晋",
        label: "东晋",
        children: [{ id: "慧远大师", label: "慧远大师" }],
      },
      {
        id: "隋代",
        label: "隋代",
        children: [{ id: "智顗大师", label: "智顗大师" }],
      },
      {
        id: "唐代",
        label: "唐代",
        children: [
          { id: "玄奘法师", label: "玄奘法师" },
          { id: "义净法师", label: "义净法师" },
          { id: "善导大师", label: "善导大师" },
          { id: "法藏大师", label: "法藏大师" },
          { id: "六祖慧能大师", label: "六祖慧能大师" },
        ],
      },
      {
        id: "宋代",
        label: "宋代",
        children: [{ id: "永明延寿大师", label: "永明延寿大师" }],
      },
      {
        id: "明代",
        label: "明代",
        children: [
          { id: "莲池大师", label: "莲池大师" },
          { id: "蕅益大师", label: "蕅益大师" },
        ],
      },
      {
        id: "清代",
        label: "清代",
        children: [{ id: "彻悟大师", label: "彻悟大师" }],
      },
      {
        id: "近代",
        label: "近代",
        children: [
          { id: "印光大师", label: "印光大师" },
          { id: "虚云和尚", label: "虚云和尚" },
          { id: "弘一法师", label: "弘一法师" },
        ],
      },
    ],
  },
  {
    id: "12_经论注疏与讲记",
    code: "12",
    label: "经论注疏与讲记",
    subtitle: "八层研读辅助体系",
    description: "将原文、古注、讲解、白话译解、逐句与术语考证分层管理，严禁混同原经。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "其它典籍",
    subcategories: [
      { id: "经文原文", label: "经文原文", description: "经藏原典对照基准" },
      { id: "古代祖师注疏", label: "古代祖师注疏", description: "历代祖师经典注疏" },
      { id: "历代高僧讲解", label: "历代高僧讲解", description: "高僧大德讲经记录" },
      { id: "现代白话译解", label: "现代白话译解", description: "通俗白话导读与译文" },
      { id: "经文逐句解释", label: "经文逐句解释", description: "分段逐句研读释义" },
      { id: "名词术语解释", label: "名词术语解释", description: "核心名相与概念辞解" },
      { id: "经文背景与历史考证", label: "经文背景与历史考证", description: "翻译源流与历史考订" },
      { id: "不同译本对照", label: "不同译本对照", description: "多汉译本对勘阅读" },
    ],
  },
  {
    id: "13_佛教史传",
    code: "13",
    label: "佛教史传",
    subtitle: "历史文献与高僧传记",
    description: "中国佛教史、历代高僧传记及寺院文化志略。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "其它典籍",
    subcategories: [
      { id: "佛教历史", label: "佛教历史", description: "中国佛教史志与大藏经编纂史" },
      { id: "高僧传记", label: "高僧传记", description: "高僧传、续高僧传、宋高僧传、比丘尼传" },
      { id: "寺院及佛教文化", label: "寺院及佛教文化", description: "洛阳伽蓝记、名山古刹志略" },
    ],
  },
  {
    id: "14_仪轨与日常课诵",
    code: "14",
    label: "仪轨与日常课诵",
    subtitle: "丛林课诵与法会修持",
    description: "区分早晚课、忏仪、法会、赞偈、真言咒语与回向文。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "忏仪课诵",
    subcategories: [
      { id: "早课", label: "早课", description: "丛林早课楞严咒、大悲咒、十小咒与心经" },
      { id: "晚课", label: "晚课", description: "晚课弥陀经、礼佛大忏悔文与蒙山施食" },
      { id: "礼佛忏悔", label: "礼佛忏悔", description: "八十八佛、梁皇宝忏、大悲忏、水忏、药师忏" },
      { id: "法会仪轨", label: "法会仪轨", description: "放生、祈福、超度、佛七与禅七仪轨" },
      { id: "赞偈", label: "赞偈", description: "炉香赞、戒定真香、阿弥陀佛赞等赞颂" },
      { id: "咒语与陀罗尼", label: "咒语与陀罗尼", description: "日诵真言咒语单行本" },
      { id: "回向文", label: "回向文", description: "普皆回向偈与净土发愿回向文" },
    ],
  },
  {
    id: "15_佛教文化与辅助资料",
    code: "15",
    label: "佛教文化与辅助资料",
    subtitle: "故事公案、词典与艺术",
    description: "佛教文学、典故公案、工具词典、建筑雕塑与梵呗音乐资料。",
    defaultShelfId: "shelf-east",
    defaultLegacyCategory: "其它典籍",
    subcategories: [
      { id: "佛教故事", label: "佛教故事", description: "本生、譬喻与因果故事选辑" },
      { id: "佛教公案", label: "佛教公案", description: "禅门公案与古德机锋" },
      { id: "佛教词典", label: "佛教词典", description: "佛学大辞典、名相检索工具" },
      { id: "佛教历史", label: "佛教历史", description: "汉传佛教传播与译经年表" },
      { id: "佛教建筑艺术", label: "佛教建筑艺术", description: "殿堂形制、造像美学与悬塑壁画" },
      { id: "佛教音乐", label: "佛教音乐", description: "传统梵呗、法器与早晚课唱念" },
    ],
  },
];

export function getTopCategoryMeta(id: SutraTopCategoryId): SutraTopCategoryMeta {
  return SUTRA_TAXONOMY.find((c) => c.id === id) ?? SUTRA_TAXONOMY[0];
}

export function getSubCategoryLabel(
  topCategoryId: SutraTopCategoryId,
  subCategoryId?: string,
  subSubCategoryId?: string,
): string {
  const top = getTopCategoryMeta(topCategoryId);
  if (!subCategoryId) return top.label;
  const sub = top.subcategories.find((s) => s.id === subCategoryId);
  if (!sub) return `${top.label} · ${subCategoryId}`;
  if (subSubCategoryId && sub.children) {
    const child = sub.children.find((c) => c.id === subSubCategoryId);
    if (child) return `${top.label} · ${sub.label} · ${child.label}`;
  }
  return `${top.label} · ${sub.label}`;
}

/**
 * Fallback mapping for legacy uploaded `DigitalSutraRecord` entries that predate
 * the 15-category Chinese Buddhist canon taxonomy.
 */
export function inferTaxonomyForLegacyRecord(record: Pick<DigitalSutraRecord, "category" | "title">): {
  topCategoryId: SutraTopCategoryId;
  subCategoryId: string;
  contentType: SutraContentType;
  deityTags: SutraDeityTag[];
  practiceTags: SutraPracticeTag[];
  sectTags: SutraSectTag[];
} {
  switch (record.category) {
    case "阿含部":
      return { topCategoryId: "01_经藏", subCategoryId: "阿含部", contentType: "经典", deityTags: ["释迦牟尼佛"], practiceTags: ["阅读", "诵经"], sectTags: ["阿含"] };
    case "般若部":
      return { topCategoryId: "01_经藏", subCategoryId: "般若部", contentType: "经典", deityTags: ["文殊菩萨", "观音菩萨"], practiceTags: ["阅读", "诵经"], sectTags: ["般若"] };
    case "法华部":
      return { topCategoryId: "01_经藏", subCategoryId: "法华部", contentType: "经典", deityTags: ["观音菩萨", "释迦牟尼佛"], practiceTags: ["阅读", "诵经"], sectTags: ["法华", "天台宗"] };
    case "华严部":
      return { topCategoryId: "01_经藏", subCategoryId: "华严部", contentType: "经典", deityTags: ["普贤菩萨", "文殊菩萨"], practiceTags: ["阅读", "诵经", "回向"], sectTags: ["华严", "华严宗"] };
    case "宝积部":
      return { topCategoryId: "01_经藏", subCategoryId: "宝积部", contentType: "经典", deityTags: ["其他菩萨"], practiceTags: ["阅读"], sectTags: ["宝积"] };
    case "大集部":
      return { topCategoryId: "01_经藏", subCategoryId: "大集部", contentType: "经典", deityTags: ["虚空藏菩萨", "地藏菩萨"], practiceTags: ["阅读"], sectTags: ["大集"] };
    case "涅槃部":
      return { topCategoryId: "01_经藏", subCategoryId: "涅槃部", contentType: "经典", deityTags: ["释迦牟尼佛"], practiceTags: ["阅读"], sectTags: ["涅槃"] };
    case "经集部":
      return { topCategoryId: "01_经藏", subCategoryId: "其他大乘经典", contentType: "经典", deityTags: ["地藏菩萨", "药师佛"], practiceTags: ["阅读", "诵经"], sectTags: [] };
    case "净土部":
      return { topCategoryId: "04_净土经典", subCategoryId: "净土五经", contentType: "经典", deityTags: ["阿弥陀佛"], practiceTags: ["念佛", "诵经", "回向"], sectTags: ["净土宗"] };
    case "密教陀罗尼":
      return { topCategoryId: "10_密教与陀罗尼", subCategoryId: "陀罗尼经典", contentType: "陀罗尼", deityTags: ["观音菩萨"], practiceTags: ["诵经", "法会"], sectTags: ["密教"] };
    case "律部":
      return { topCategoryId: "02_律藏", subCategoryId: "比丘戒律", contentType: "经典", deityTags: ["释迦牟尼佛"], practiceTags: ["阅读"], sectTags: ["律宗"] };
    case "论藏":
      return { topCategoryId: "03_论藏", subCategoryId: "其他论典", contentType: "注疏", deityTags: ["弥勒菩萨"], practiceTags: ["阅读"], sectTags: ["法相宗", "三论宗"] };
    case "禅宗语录":
      return { topCategoryId: "05_禅宗典籍", subCategoryId: "禅宗语录", contentType: "注疏", deityTags: ["释迦牟尼佛"], practiceTags: ["阅读", "禅修"], sectTags: ["禅宗"] };
    case "忏仪课诵":
      return { topCategoryId: "14_仪轨与日常课诵", subCategoryId: "礼佛忏悔", contentType: "仪轨", deityTags: ["释迦牟尼佛"], practiceTags: ["礼忏", "法会", "回向"], sectTags: ["史传文化"] };
    default:
      return { topCategoryId: "15_佛教文化与辅助资料", subCategoryId: "佛教词典", contentType: "文化资料", deityTags: [], practiceTags: ["阅读"], sectTags: ["史传文化"] };
  }
}
