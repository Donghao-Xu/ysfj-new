export type LayTitleId =
  | "none"
  | "jingzuo_jushi"
  | "qingxiu_jushi"
  | "yunshui_jushi"
  | "guipu_jushi"
  | "kongshan_daoren";

export type NameplateTitleMode = "lay" | "tier" | "special" | "hidden";

export type MeritActionKind =
  | "meditation"
  | "chanting"
  | "offering"
  | "morning"
  | "dedication"
  | "share_like"
  | "streak_bonus"
  | "good_deed"
  | "fraud_penalty";

export interface LadderTierSpec {
  level: number;
  name: string;
  minMerit: number;
  minSitDays: number;
  minAccountAgeDays: number;
  requiresFirstTree?: boolean;
  layTitleGrant?: LayTitleId;
  layTitleLabel?: string;
  quote: string;
  quoteSource: string;
  milestoneNote?: string;
}

export interface SpecialTitleSpec {
  id: string;
  name: string;
  condition: string;
  category: "habit" | "merit" | "festival";
  yearTag?: string;
}

export interface HonorDecorSpec {
  id: string;
  name: string;
  description: string;
  requiredTier: number;
  category: "calligraphy" | "window" | "lantern";
}

export interface PaidDecorPackSpec {
  id: string;
  name: string;
  description: string;
  priceUsd: number;
  category: "template" | "decor_pack" | "music_slot";
}

export interface MeritConfig {
  version: number;
  dailyCap: number; // default 60
  meditationPtsPerMin: number; // default 1
  meditationDailyCap: number; // default 30
  meditationMinMinutes: number; // default 3
  chantingPtsPerComplete: number; // default 5
  chantingDailyCap: number; // default 15
  offeringDailyPts: number; // default 5 (combined incense/flower/lamp)
  morningDailyPts: number; // default 5
  dedicationPts: number; // default 2
  shareLikePts: number; // default 1
  socialCombinedDailyCap: number; // default 5 (dedication + share_like)
  streak7Bonus: number; // default 3
  streak21Bonus: number; // default 5
  streak49Bonus: number; // default 8
  goodDeedPts: number; // default 10 (outside daily cap, max 2/week)
  goodDeedWeeklyMax: number; // default 2
  fraudPenaltyPts: number; // default -50
  roomFeeUsd: number; // default 6 (admin adjustable!)
  firstTreeMerit: number; // default 7200 (Tier 12)
  nextTreeIntervalMerit: number; // default 5000
  annualRingMinSitDays: number; // default 200
  charityEnabled: boolean; // strictly false per user instruction
  updatedAt: number;
  updatedBy: string;
}

export interface DailyMeritBucket {
  meditation: number;
  chanting: number;
  offering: number;
  morning: number;
  social: number; // dedication + share_like
  streakBonus: number;
  totalCounted: number;
  morningCheckInDone: boolean;
  morningPracticeDone: boolean;
  completedSessionToday: boolean;
  offeringDoneToday: boolean;
}

export interface MeritProfile {
  uid: string;
  displayName: string;
  registeredAtMs: number;
  totalMerit: number;
  sitDaysCount: number;
  recentSitDates: string[]; // capped <= 60 most recent YYYY-MM-DD keys
  streakDays: number;
  morningStreak: number;
  eveningStreak: number;
  lastSitDate: string;
  totalMeditationMinutes: number;
  weeklyMinutes: number;
  weekKey: string;
  tierLevel: number;
  layTitle: LayTitleId;
  specialTitles: string[];
  festivalTitles: string[];
  activeTitleMode: NameplateTitleMode;
  activeSpecialTitle: string;
  treesCount: number;
  dedicationCount: number;
  sutraCopyCount: number;
  lectureListenCount: number;
  goodDeedCount: number;
  annualRings: number;
  sitDaysThisYear: number;
  currentYear: number;
  lastLocalDate: string;
  dailyBucket: DailyMeritBucket;
  updatedAt: number;
}

export interface MeritLedgerEntry {
  id: string;
  uid: string;
  action: MeritActionKind;
  delta: number;
  label: string;
  note: string;
  localDate: string;
  countsTowardDailyCap: boolean;
  operatorEmail?: string;
  createdAt: number;
}

export interface CliffRoomRecord {
  doorId: string; // e.g. "cliff_001"
  doorNumber: number; // sequential 1, 2, 3...
  floor: number; // 1, 2, 3...
  slot: number; // index along floor
  ownerUid: string;
  ownerName: string;
  titleDisplay: string;
  titleMode: NameplateTitleMode;
  material: "wood" | "bronze";
  feePaidUsd: number;
  paymentOrderId: string;
  paymentMode: "sandbox_confirmation";
  templateId: string;
  unlockedHonorDecorIds: string[];
  purchasedPackIds: string[];
  customMusicName: string;
  lastEnteredAtMs: number;
  createdAt: number;
  updatedAt: number;
}

export type CliffRoomInviteStatus = "pending" | "accepted" | "declined" | "revoked";

export interface CliffRoomInviteRecord {
  id: string; // deterministic sanitized invitee email key
  doorId: string; // e.g. "cliff_001"
  doorNumber: number;
  ownerUid: string;
  ownerName: string;
  inviteeEmail: string; // lowercase trimmed
  inviteeUid: string; // empty string until invitee responds
  inviteeName: string;
  status: CliffRoomInviteStatus;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface MeritTreeRecord {
  treeId: string;
  uid: string;
  ownerName: string;
  treeIndex: number; // 1, 2, 3...
  titleAtPlanting: string;
  plantedDate: string; // YYYY-MM-DD
  meritAtPlanting: number;
  annualRings: number;
  slotIndex: number; // deterministic terrace spot in 3D Merit Forest
  createdAt: number;
}

export interface DedicationPost {
  id: string;
  uid: string;
  authorName: string; // "匿名行者" when anonymous
  anonymous: boolean;
  wishText: string;
  meritSnapshot: number;
  localDate: string;
  featured: boolean;
  likesCount: number;
  likedByUids: string[];
  createdAt: number;
}

export interface GoodDeedSubmission {
  id: string;
  uid: string;
  authorName: string;
  description: string;
  evidenceNote: string;
  evidenceImageDataUrl: string; // small sanitized preview or empty
  weekKey: string;
  status: "pending" | "approved" | "rejected" | "fraud";
  pointsAwarded: number;
  reviewNote: string;
  reviewedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface WeeklyRankEntry {
  uid: string;
  displayName: string;
  weeklyMinutes: number;
  tierLevel: number;
  layTitleLabel: string;
  groupCode?: string;
}

export const CLIFF_ROOM_MIN_TIER = 9;
export const MERIT_COMPLIANCE_LINES = [
  "功德不能购买，付费不加速功德获取；定制收费仅限空间布置、模板与音频槽位。",
  "功德不可提现、不可交易、不可转让，不与现金、折扣或抽奖挂钩。",
  "所有称号均为平台荣誉称号，用于表彰坚持，不评判修行境界，不冒充宗教身份。",
  "本系统不承诺消灾、转运、治病等任何现实功效。",
] as const;

export const DEFAULT_MERIT_CONFIG: MeritConfig = {
  version: 1,
  dailyCap: 60,
  meditationPtsPerMin: 1,
  meditationDailyCap: 30,
  meditationMinMinutes: 3,
  chantingPtsPerComplete: 5,
  chantingDailyCap: 15,
  offeringDailyPts: 5,
  morningDailyPts: 5,
  dedicationPts: 2,
  shareLikePts: 1,
  socialCombinedDailyCap: 5,
  streak7Bonus: 3,
  streak21Bonus: 5,
  streak49Bonus: 8,
  goodDeedPts: 10,
  goodDeedWeeklyMax: 2,
  fraudPenaltyPts: -50,
  roomFeeUsd: 6,
  firstTreeMerit: 7200,
  nextTreeIntervalMerit: 5000,
  annualRingMinSitDays: 200,
  charityEnabled: false,
  updatedAt: Date.now(),
  updatedBy: "system",
};

export const LAY_TITLE_LABELS: Record<LayTitleId, string> = {
  none: "初学行者",
  jingzuo_jushi: "静坐居士",
  qingxiu_jushi: "清修居士",
  yunshui_jushi: "云水居士",
  guipu_jushi: "归朴居士",
  kongshan_daoren: "空山道人",
};

export const LADDER_TIERS: readonly LadderTierSpec[] = [
  { level: 1, name: "初入山门", minMerit: 0, minSitDays: 1, minAccountAgeDays: 0, quote: "千里之行，始于足下。", quoteSource: "《道德经》第六十四章", milestoneNote: "完成注册并完成首次打坐" },
  { level: 2, name: "闻钟客", minMerit: 70, minSitDays: 0, minAccountAgeDays: 0, quote: "静听钟磬声，心逐白云飞。", quoteSource: "禅林古句" },
  { level: 3, name: "扫径人", minMerit: 210, minSitDays: 0, minAccountAgeDays: 0, quote: "时时勤拂拭，莫使惹尘埃。", quoteSource: "《坛经》" },
  { level: 4, name: "汲水人", minMerit: 420, minSitDays: 0, minAccountAgeDays: 0, quote: "运水搬柴，无非妙用。", quoteSource: "《庞居士语录》" },
  { level: 5, name: "静坐者", minMerit: 700, minSitDays: 7, minAccountAgeDays: 0, layTitleGrant: "jingzuo_jushi", layTitleLabel: "静坐居士", quote: "静而后能安，安而后能虑。", quoteSource: "《礼记·大学》", milestoneNote: "获授「静坐居士」" },
  { level: 6, name: "听雨客", minMerit: 1050, minSitDays: 0, minAccountAgeDays: 0, quote: "空山新雨后，天气晚来秋。", quoteSource: "王维《山居秋暝》" },
  { level: 7, name: "守心人", minMerit: 1600, minSitDays: 0, minAccountAgeDays: 0, quote: "制心一处，无事不办。", quoteSource: "《佛遗教经》" },
  { level: 8, name: "焚香客", minMerit: 2300, minSitDays: 30, minAccountAgeDays: 0, quote: "一炷心香透碧霄，澄怀静坐忘尘嚣。", quoteSource: "山林诗钞" },
  { level: 9, name: "清修客", minMerit: 3200, minSitDays: 30, minAccountAgeDays: 0, layTitleGrant: "qingxiu_jushi", layTitleLabel: "清修居士", quote: "行到水穷处，坐看云起时。", quoteSource: "王维《终南别业》", milestoneNote: "获授「清修居士」并解锁后山崖壁僧房申请" },
  { level: 10, name: "观云客", minMerit: 4300, minSitDays: 0, minAccountAgeDays: 0, quote: "宠辱不惊，闲看庭前花开花落。", quoteSource: "《菜根谭》" },
  { level: 11, name: "种莲人", minMerit: 5600, minSitDays: 0, minAccountAgeDays: 0, quote: "出淤泥而不染，濯清涟而不妖。", quoteSource: "周敦颐《爱莲说》" },
  { level: 12, name: "林下居士", minMerit: 7200, minSitDays: 0, minAccountAgeDays: 0, requiresFirstTree: true, quote: "独坐幽篁里，弹琴复长啸。", quoteSource: "王维《竹里馆》", milestoneNote: "功德林自动种下第 1 棵树" },
  { level: 13, name: "听泉人", minMerit: 9100, minSitDays: 0, minAccountAgeDays: 0, quote: "泉声咽危石，日色冷青松。", quoteSource: "王维《过香积寺》" },
  { level: 14, name: "云水行者", minMerit: 11500, minSitDays: 180, minAccountAgeDays: 0, layTitleGrant: "yunshui_jushi", layTitleLabel: "云水居士", quote: "云在青天水在瓶。", quoteSource: "《五灯会元》", milestoneNote: "获授「云水居士」并解锁雪山窗景" },
  { level: 15, name: "守拙人", minMerit: 14500, minSitDays: 0, minAccountAgeDays: 0, quote: "开荒南野际，守拙归园田。", quoteSource: "陶渊明《归园田居》" },
  { level: 16, name: "明心客", minMerit: 18500, minSitDays: 0, minAccountAgeDays: 0, quote: "心无挂碍，无挂碍故，无有恐怖。", quoteSource: "《般若波罗蜜多心经》" },
  { level: 17, name: "归朴人", minMerit: 23500, minSitDays: 0, minAccountAgeDays: 0, layTitleGrant: "guipu_jushi", layTitleLabel: "归朴居士", quote: "见素抱朴，少私寡欲。", quoteSource: "《道德经》第十九章", milestoneNote: "获授「归朴居士」" },
  { level: 18, name: "无事客", minMerit: 29500, minSitDays: 365, minAccountAgeDays: 365, quote: "若无闲事挂心头，便是人间好时节。", quoteSource: "无门慧开禅师", milestoneNote: "解锁专属古风灯笼样式" },
  { level: 19, name: "松下居士", minMerit: 37000, minSitDays: 0, minAccountAgeDays: 365, quote: "松下问童子，言师采药去。", quoteSource: "贾岛《寻隐者不遇》" },
  { level: 20, name: "清净行者", minMerit: 46000, minSitDays: 540, minAccountAgeDays: 730, quote: "应无所住而生其心。", quoteSource: "《金刚般若波罗蜜经》" },
  { level: 21, name: "空山道人", minMerit: 58000, minSitDays: 720, minAccountAgeDays: 1095, layTitleGrant: "kongshan_daoren", layTitleLabel: "空山道人", quote: "空山不见人，但闻人语响。", quoteSource: "王维《鹿柴》", milestoneNote: "满阶不再称居士，转入护持、年轮与开山立户" },
];

export const SPECIAL_TITLES: readonly SpecialTitleSpec[] = [
  { id: "chenzhongke", name: "晨钟客", condition: "连续 21 天完成晨课", category: "habit" },
  { id: "yedengr", name: "夜灯人", condition: "连续 21 天晚间静修", category: "habit" },
  { id: "gongdelinzhu", name: "功德林主", condition: "功德林累计种下 10 棵树", category: "merit" },
  { id: "huixiangzhe", name: "回向者", condition: "累计发布 100 次回向", category: "merit" },
  { id: "chaojingren", name: "抄经人", condition: "完成 10 部经典研读/抄录", category: "merit" },
  { id: "tingjingke", name: "听经客", condition: "完整听完 50 遍经文", category: "merit" },
  { id: "xingshanzhe", name: "行善者", condition: "累计 20 次线下善行通过审核", category: "merit" },
  { id: "sijike", name: "四季客", condition: "完成春夏秋冬四节气静修", category: "habit" },
];

export const FESTIVAL_TITLES: readonly SpecialTitleSpec[] = [
  { id: "yufo_bingwu", name: "浴佛行者 · 丙午", condition: "浴佛节共修打卡（永久保留）", category: "festival", yearTag: "丙午" },
  { id: "yulan_bingwu", name: "报恩行者 · 丙午", condition: "盂兰盆节回向（永久保留）", category: "festival", yearTag: "丙午" },
  { id: "laba_bingwu", name: "腊八守心 · 丙午", condition: "腊八节晨课静坐（永久保留）", category: "festival", yearTag: "丙午" },
  { id: "shousui_bingwu", name: "守岁人 · 丙午", condition: "除夕静夜守岁（永久保留）", category: "festival", yearTag: "丙午" },
];

export const HONOR_DECORS: readonly HonorDecorSpec[] = [
  {
    id: "honor_calligraphy_t9",
    name: "「清心」素宣墨宝",
    description: "仅限达到第 9 阶「清修客」解锁，不可购买。",
    requiredTier: 9,
    category: "calligraphy",
  },
  {
    id: "honor_snow_window_t14",
    name: "雪山松影窗景",
    description: "仅限达到第 14 阶「云水行者」解锁，不可购买。",
    requiredTier: 14,
    category: "window",
  },
  {
    id: "honor_lantern_t18",
    name: "竹编长明古灯",
    description: "仅限达到第 18 阶「无事客」解锁，不可购买。",
    requiredTier: 18,
    category: "lantern",
  },
];

export const PAID_DECOR_PACKS: readonly PaidDecorPackSpec[] = [
  {
    id: "tpl_bamboo_zen",
    name: "竹影禅房模板",
    description: "仅含室内美学布置，不附带任何功德加成。",
    priceUsd: 3,
    category: "template",
  },
  {
    id: "pack_tea_set",
    name: "素陶茶席与熏炉包",
    description: "仅含陈设外观与器物细节，不加速功德获取。",
    priceUsd: 4,
    category: "decor_pack",
  },
  {
    id: "pack_music_slot",
    name: "私人背景音槽位扩展",
    description: "允许为崖壁僧房挂载自定义静修音轨。",
    priceUsd: 2,
    category: "music_slot",
  },
];
