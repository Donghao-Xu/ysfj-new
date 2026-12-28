export type SpaceQaCategory =
  | "floor-zfight"
  | "corner-seam"
  | "window-translucency"
  | "plaque-clearance"
  | "door-match"
  | "interior-decor";

export type SpaceQaStatus = "pending" | "fixing" | "verified";
export type SpaceQaSeverity = "high" | "medium" | "low";

export interface SpaceQaRecord {
  id: string;
  hallId: string;
  hallName: string;
  category: SpaceQaCategory;
  severity: SpaceQaSeverity;
  status: SpaceQaStatus;
  title: string;
  detail: string;
  updatedAt: number;
  updatedBy: string;
}

const QA_STORAGE_KEY = "v92_space_qa_records_v1";

export const SPACE_QA_CATEGORY_LABELS: Record<SpaceQaCategory, string> = {
  "floor-zfight": "地面防闪烁",
  "corner-seam": "墙角接缝",
  "window-translucency": "窗户透光",
  "plaque-clearance": "字画无遮挡",
  "door-match": "门窗配套",
  "interior-decor": "室内装饰",
};

export const SPACE_QA_STATUS_LABELS: Record<SpaceQaStatus, string> = {
  pending: "待排查",
  fixing: "修复中",
  verified: "已验收",
};

export function createInitialSpaceQaRecords(): SpaceQaRecord[] {
  const now = Date.now();
  const item = (
    id: string,
    hallId: string,
    hallName: string,
    category: SpaceQaCategory,
    severity: SpaceQaSeverity,
    status: SpaceQaStatus,
    title: string,
    detail: string,
  ): SpaceQaRecord => ({
    id,
    hallId,
    hallName,
    category,
    severity,
    status,
    title,
    detail,
    updatedAt: now,
    updatedBy: "全寺巡检基线",
  });

  return [
    item("qa-13-floor", "#13", "延寿客堂", "floor-zfight", "high", "verified", "中央地毯与地面闪烁修复", "已将织锦地毯与金边层抬高至金砖地面上方 34–51mm，彻底消除斜纹闪烁。"),
    item("qa-13-corner", "#13", "延寿客堂", "corner-seam", "medium", "verified", "北壁转角白缝封堵", "已扩展侧墙护墙板跨度并在北角增设实木收口立柱，消除透光白缝。"),
    item("qa-13-decor", "#13", "延寿客堂", "interior-decor", "medium", "verified", "室内陈设升级", "升级明式茶案、玫瑰木扶手椅、水墨屏风及镂空书架。"),
    item("qa-04-win", "#04", "观音殿", "window-translucency", "high", "verified", "窗格闪烁与透光性修复", "消除共面重影，升级内外双向透光桑皮窗纸与背光窗棂。"),
    item("qa-04-door", "#04", "观音殿", "door-match", "high", "verified", "六联格扇门配套修正", "重构真正六联对称格扇门，与两侧窗扇形制一致。"),
    item("qa-04-floor", "#04", "观音殿", "floor-zfight", "medium", "verified", "红毯与铜边分层抬升", "红毯、金边与暗木压条均保持 26mm 以上垂直间距。"),
    item("qa-05-door", "#05", "地藏殿", "door-match", "high", "verified", "六联门与侧窗配套修正", "统一六联格扇门比例与窗棂细节，消除拼凑感。"),
    item("qa-09-overflow", "#09", "普贤殿", "interior-decor", "high", "verified", "两侧建筑外溢修复", "内壁、窗棂、梁柱及法座全部按真实殿体尺寸等比自适应。"),
    item("qa-03-photo", "#03", "大雄宝殿", "door-match", "high", "verified", "依实景照重塑形制", "按实景比例重塑重檐黄瓦、明黄翼墙、朱红额枋斗拱与圆形石雕花窗。"),
    item("qa-28m-decor", "#28M", "静修禅堂", "interior-decor", "medium", "verified", "参照文殊殿优化禅堂陈设", "增设黑胡桃木护墙板、禅意匾额、圆光背屏与蒲团竹席。"),
    item("qa-28m-floor", "#28M", "静修禅堂", "floor-zfight", "medium", "verified", "竹席地毯与蒲团分层", "地毯抬升至地面上方 32mm，24 只蒲团齐平落座于席面之上。"),
    item("qa-28s-floor", "#28S*", "静修精舍（全部）", "floor-zfight", "medium", "verified", "室内织席闪烁消除", "精舍地席抬高至地面上方 42mm，蒲团同步上抬贴合。"),
    item("qa-16-floor", "#16", "五观堂", "floor-zfight", "medium", "verified", "堂内地席分层抬升", "地席与基石地面保持 42mm 净距，消除远视斜纹闪烁。"),
    item("qa-20-floor", "#20", "方丈禅院", "floor-zfight", "medium", "verified", "主堂红木地坪分层抬升", "内嵌木地坪抬高 42mm，与金砖地面完全分离。"),
    item("qa-plaque-all", "#ALL", "全寺所有殿堂", "plaque-clearance", "high", "verified", "47 处匾额与字画无遮挡核验", "壁灯与书架自动避让墙面书法匾额，自动化巡检 47/47 CLEAR。"),
    item("qa-19-sutra", "#19", "藏经阁", "interior-decor", "medium", "verified", "数字藏经阁书架标识", "四壁经柜增设鎏金书架名牌并接入数字经典浏览、检索与阅读。"),
  ];
}

const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeSpaceQa(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function loadSpaceQaRecords(): SpaceQaRecord[] {
  if (typeof window === "undefined") return createInitialSpaceQaRecords();
  try {
    const raw = window.localStorage.getItem(QA_STORAGE_KEY);
    if (!raw) return createInitialSpaceQaRecords();
    const parsed = JSON.parse(raw) as SpaceQaRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) return createInitialSpaceQaRecords();
    return parsed;
  } catch {
    return createInitialSpaceQaRecords();
  }
}

export function saveSpaceQaRecords(records: SpaceQaRecord[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(QA_STORAGE_KEY, JSON.stringify(records));
  emit();
}
