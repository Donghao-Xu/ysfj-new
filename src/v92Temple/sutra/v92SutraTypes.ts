export type SutraShelfId = "shelf-nw" | "shelf-ne" | "shelf-west" | "shelf-east";

export type SutraCategoryGroup = "经藏" | "律论" | "宗派仪轨" | "其它";

export type SutraCategory =
  // 经藏（依《大正新修大藏经》部类及丛林常用体系）
  | "阿含部"
  | "本缘部"
  | "般若部"
  | "法华部"
  | "华严部"
  | "宝积部"
  | "涅槃部"
  | "大集部"
  | "经集部"
  | "净土部"
  | "密教陀罗尼"
  // 律藏与论藏
  | "律部"
  | "论藏"
  // 宗派、语录与法会仪轨
  | "禅宗语录"
  | "忏仪课诵"
  // 兜底
  | "其它典籍";

export interface SutraCategoryMeta {
  id: SutraCategory;
  group: SutraCategoryGroup;
  label: string;
  examples: string;
  defaultShelfId: SutraShelfId;
}

export type SutraVisibility = "public" | "admin-only";

export type SutraFileKind = "pdf" | "txt" | "audio";

export type SutraIntegrityStatus = "ok" | "warning" | "corrupted";

export type SutraOcrStatus = "not-needed" | "needed" | "partial" | "completed";

export type SutraReaderFont = "serif" | "kai" | "sans" | "song";

export interface SutraShelfMeta {
  id: SutraShelfId;
  label: string;
  subtitle: string;
  /** Local coordinates inside #19 藏经阁 where visitors stand in front of the shelf */
  localX: number;
  localZ: number;
  radiusM: number;
}

export const SUTRA_SHELVES: SutraShelfMeta[] = [
  {
    id: "shelf-nw",
    label: "北壁西柜",
    subtitle: "阿含 · 本缘 · 般若 · 宝积",
    localX: -6.8,
    localZ: -6.4,
    radiusM: 5.8,
  },
  {
    id: "shelf-ne",
    label: "北壁东柜",
    subtitle: "法华 · 华严 · 涅槃 · 大集",
    localX: 6.8,
    localZ: -6.4,
    radiusM: 5.8,
  },
  {
    id: "shelf-west",
    label: "西壁经橱",
    subtitle: "经集(地藏) · 净土 · 密教",
    localX: -12.6,
    localZ: 0.4,
    radiusM: 6.2,
  },
  {
    id: "shelf-east",
    label: "东壁经橱",
    subtitle: "律部 · 论藏 · 禅宗 · 忏仪",
    localX: 12.6,
    localZ: 0.4,
    radiusM: 6.2,
  },
];

export const SUTRA_CATEGORY_GROUPS: SutraCategoryGroup[] = [
  "经藏",
  "律论",
  "宗派仪轨",
  "其它",
];

export const SUTRA_CATEGORY_META: SutraCategoryMeta[] = [
  // 经藏
  {
    id: "阿含部",
    group: "经藏",
    label: "阿含部",
    examples: "四阿含、《法句经》等根本圣典",
    defaultShelfId: "shelf-nw",
  },
  {
    id: "本缘部",
    group: "经藏",
    label: "本缘部",
    examples: "佛本行、本生、譬喻因缘经典",
    defaultShelfId: "shelf-nw",
  },
  {
    id: "般若部",
    group: "经藏",
    label: "般若部",
    examples: "《心经》《金刚经》《大般若经》",
    defaultShelfId: "shelf-nw",
  },
  {
    id: "法华部",
    group: "经藏",
    label: "法华部",
    examples: "《妙法莲华经》《普门品》《无量义经》",
    defaultShelfId: "shelf-ne",
  },
  {
    id: "华严部",
    group: "经藏",
    label: "华严部",
    examples: "《华严经》《普贤菩萨行愿品》",
    defaultShelfId: "shelf-ne",
  },
  {
    id: "宝积部",
    group: "经藏",
    label: "宝积部",
    examples: "《大宝积经》《维摩诘经》《胜鬘经》",
    defaultShelfId: "shelf-nw",
  },
  {
    id: "涅槃部",
    group: "经藏",
    label: "涅槃部",
    examples: "《大般涅槃经》《佛遗教经》",
    defaultShelfId: "shelf-ne",
  },
  {
    id: "大集部",
    group: "经藏",
    label: "大集部",
    examples: "《大集经》《大乘大集地藏十轮经》",
    defaultShelfId: "shelf-ne",
  },
  {
    id: "经集部",
    group: "经藏",
    label: "经集部",
    examples: "《地藏菩萨本愿经》《药师经》《圆觉经》《楞严经》《盂兰盆经》",
    defaultShelfId: "shelf-west",
  },
  {
    id: "净土部",
    group: "经藏",
    label: "净土部",
    examples: "《阿弥陀经》《无量寿经》《观无量寿经》",
    defaultShelfId: "shelf-west",
  },
  {
    id: "密教陀罗尼",
    group: "经藏",
    label: "密教陀罗尼",
    examples: "《大悲咒》《楞严咒》《药师咒》及真言仪轨",
    defaultShelfId: "shelf-west",
  },
  // 律论
  {
    id: "律部",
    group: "律论",
    label: "律部",
    examples: "《四分律》《梵网经菩萨戒》《沙弥律仪》",
    defaultShelfId: "shelf-east",
  },
  {
    id: "论藏",
    group: "律论",
    label: "论藏",
    examples: "《大智度论》《中论》《瑜伽师地论》《大乘起信论》",
    defaultShelfId: "shelf-east",
  },
  // 宗派仪轨
  {
    id: "禅宗语录",
    group: "宗派仪轨",
    label: "禅宗语录",
    examples: "《六祖法宝坛经》《临济录》《五灯会元》《高僧传》",
    defaultShelfId: "shelf-east",
  },
  {
    id: "忏仪课诵",
    group: "宗派仪轨",
    label: "忏仪课诵",
    examples: "早晚课诵、《梁皇宝忏》《地藏忏》《大悲忏》及法会仪轨",
    defaultShelfId: "shelf-east",
  },
  // 其它
  {
    id: "其它典籍",
    group: "其它",
    label: "其它典籍",
    examples: "入门导读、居士文集、注疏参考等",
    defaultShelfId: "shelf-east",
  },
];

export const SUTRA_CATEGORIES: SutraCategory[] = SUTRA_CATEGORY_META.map((m) => m.id);

const LEGACY_CATEGORY_MAP: Record<string, SutraCategory> = {
  般若: "般若部",
  法华: "法华部",
  华严: "华严部",
  净土: "净土部",
  禅宗: "禅宗语录",
  律藏: "律部",
  论藏: "论藏",
  陀罗尼: "密教陀罗尼",
  其它: "其它典籍",
  其他: "其它典籍",
};

export function normalizeSutraCategory(raw: string | undefined | null): SutraCategory {
  if (!raw) return "其它典籍";
  const trimmed = raw.trim();
  if ((SUTRA_CATEGORIES as string[]).includes(trimmed)) {
    return trimmed as SutraCategory;
  }
  return LEGACY_CATEGORY_MAP[trimmed] ?? "其它典籍";
}

export function getSutraCategoryMeta(raw: string | undefined | null): SutraCategoryMeta {
  const normalized = normalizeSutraCategory(raw);
  return SUTRA_CATEGORY_META.find((m) => m.id === normalized) ?? SUTRA_CATEGORY_META[SUTRA_CATEGORY_META.length - 1];
}

export const SUTRA_COVER_PALETTES: Array<{ id: string; label: string; bg: string; accent: string }> = [
  { id: "imperial-gold", label: "明黄锦缎", bg: "#8f651d", accent: "#f5dc8e" },
  { id: "cinnabar-red", label: "朱砂藏红", bg: "#7d221c", accent: "#f0c975" },
  { id: "lapis-blue", label: "青金蓝绢", bg: "#1d3557", accent: "#e9c46a" },
  { id: "pine-green", label: "松烟墨绿", bg: "#234232", accent: "#e2cf9f" },
  { id: "sandalwood", label: "紫檀沉褐", bg: "#4a2c20", accent: "#ecc87d" },
];

export interface SutraVersionRecord {
  version: number;
  blobKey: string; // IndexedDB key, empty for builtin text-only seed or external audio URL
  fileName: string;
  fileKind: SutraFileKind;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hex: string;
  integrityStatus: SutraIntegrityStatus;
  integrityNote: string;
  pageCount?: number;
  hasTextLayer?: boolean;
  audioUrl?: string;
  audioDurationSec?: number;
  ocrStatus: SutraOcrStatus;
  uploadedAt: number;
  uploadedBy: string;
  note?: string;
}

export interface SutraTocItem {
  id: string;
  title: string;
  targetPage?: number;
  charOffset?: number;
}

export interface SutraPageText {
  page: number;
  text: string;
  source: "text-layer" | "ocr";
}

export interface DigitalSutraRecord {
  id: string;
  title: string;
  authorOrTranslator: string;
  edition: string;
  category: SutraCategory;
  summary: string;
  coverPaletteId: string;
  coverImageDataUrl?: string;
  shelfId: SutraShelfId;
  shelfSlotLabel: string;
  visibility: SutraVisibility;
  fileKind: SutraFileKind;
  narrator?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  activeVersion: number;
  versions: SutraVersionRecord[];
  toc: SutraTocItem[];
  pageTexts: SutraPageText[];
  fullText: string;
  ocrStatus: SutraOcrStatus;
  integrityStatus: SutraIntegrityStatus;
  integrityNote: string;
  isBuiltin: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SutraReadingProgress {
  sutraId: string;
  page?: number;
  pdfZoom?: number;
  scrollRatio?: number;
  audioTimeSec?: number;
  charOffset?: number;
  fontFamily?: SutraReaderFont;
  fontSize?: number;
  lineHeight?: number;
  updatedAt: number;
}

export interface SutraUserPrefs {
  favorites: string[];
  progressById: Record<string, SutraReadingProgress>;
  defaultFontFamily: SutraReaderFont;
  defaultFontSize: number;
  defaultLineHeight: number;
  readerTheme: "paper" | "warm" | "night";
}

export const SUTRA_MAX_PDF_BYTES = 50 * 1024 * 1024;
export const SUTRA_MAX_TXT_BYTES = 10 * 1024 * 1024;
export const SUTRA_MAX_AUDIO_BYTES = 100 * 1024 * 1024;
export const SUTRA_AUDIO_EXTENSIONS = [".mp3", ".wav", ".aac", ".ogg", ".m4a"];
export const SUTRA_MAX_COVER_BYTES = 3 * 1024 * 1024;

