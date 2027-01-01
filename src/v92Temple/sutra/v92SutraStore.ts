import { inferTaxonomyForLegacyRecord } from "./v92SutraTaxonomy";
import {
  getSutraCategoryMeta,
  normalizeSutraCategory,
  type DigitalSutraRecord,
  type SutraReadingProgress,
  type SutraUserPrefs,
} from "./v92SutraTypes";

const SUTRAS_STORAGE_KEY = "v92_digital_sutras_v1";
const PREFS_STORAGE_KEY = "v92_sutra_user_prefs_v1";
const IDB_NAME = "yunshang_sutra_library_db";
const IDB_STORE = "files";
const IDB_VERSION = 1;

export const DEFAULT_SUTRA_PREFS: SutraUserPrefs = {
  favorites: [],
  progressById: {},
  defaultFontFamily: "serif",
  defaultFontSize: 19,
  defaultLineHeight: 1.95,
  readerTheme: "paper",
};

const HEART_SUTRA_TEXT = `观自在菩萨，行深般若波罗蜜多时，照见五蕴皆空，度一切苦厄。

舍利子，色不异空，空不异色，色即是空，空即是色，受想行识，亦复如是。

舍利子，是诸法空相，不生不灭，不垢不净，不增不减。是故空中无色，无受想行识，无眼耳鼻舌身意，无色声香味触法，无眼界，乃至无意识界。无无明，亦无无明尽，乃至无老死，亦无老死尽。无苦集灭道，无智亦无得。

以无所得故，菩提萨埵，依般若波罗蜜多故，心无挂碍，无挂碍故，无有恐怖，远离颠倒梦想，究竟涅槃。三世诸佛，依般若波罗蜜多故，得阿耨多罗三藐三菩提。

故知般若波罗蜜多，是大神咒，是大明咒，是无上咒，是无等等咒，能除一切苦，真实不虚。故说般若波罗蜜多咒，即说咒曰：

揭谛揭谛，波罗揭谛，波罗僧揭谛，菩提萨婆诃。`;

const DIAMOND_SUTRA_TEXT = `第一品 法会因由分
如是我闻。一时佛在舍卫国祇树给孤独园，与大比丘众千二百五十人俱。尔时世尊食时，著衣持钵，入舍卫大城乞食。于其城中，次第乞已，还至本处。饭食讫，收衣钵，洗足已，敷座而坐。

第二品 善现启请分
时长老须菩提在大众中即从座起，偏袒右肩，右膝着地，合掌恭敬而白佛言：“希有世尊！如来善护念诸菩萨，善付嘱诸菩萨。世尊！善男子、善女人，发阿耨多罗三藐三菩提心，应云何住？云何降伏其心？”

第三品 大乘正宗分
佛告须菩提：“诸菩萨摩诃萨应如是降伏其心：所有一切众生之类，若卵生、若胎生、若湿生、若化生，若有色、若无色，若有想、若无想，若非有想非无想，我皆令入无余涅槃而灭度之。如是灭度无量无数无边众生，实无众生得灭度者。”

第三十二品 应化非真分
一切有为法，如梦幻泡影，
如露亦如电，应作如是观。`;

const PUMEN_SUTRA_TEXT = `观世音菩萨普门品（节录）
尔时无尽意菩萨即从座起，偏袒右肩，合掌向佛而作是言：“世尊！观世音菩萨以何因缘，名观世音？”

佛告无尽意菩萨：“善男子！若有无量百千万亿众生受诸苦恼，闻是观世音菩萨，一心称名，观世音菩萨即时观其音声，皆得解脱。”

偈颂（节录）
妙音观世音，梵音海潮音，
胜彼世间音，是故须常念。
念念勿生疑，观世音净圣，
于苦恼死厄，能为作依怙。
具一切功德，慈眼视众生，
福聚海无量，是故应顶礼。`;

const PUXIAN_VOW_TEXT = `普贤菩萨十大愿王（节录）
善男子！若欲成就此功德门，应修十种广大行愿：
一者、礼敬诸佛；
二者、称赞如来；
三者、广修供养；
四者、忏悔业障；
五者、随喜功德；
六者、请转法轮；
七者、请佛住世；
八者、常随佛学；
九者、恒顺众生；
十者、普皆回向。

回向偈
愿以此功德，普及于一切，
我等与众生，皆共成佛道。`;

const AMITABHA_SUTRA_TEXT = `佛说阿弥陀经（节录）
如是我闻。一时佛在舍卫国祇树给孤独园，与大比丘僧千二百五十人俱，皆是大阿罗汉，众所知识。

尔时佛告长老舍利弗：“从是西方，过十万亿佛土，有世界名曰极乐，其土有佛，号阿弥陀，今现在说法。”

“舍利弗！彼土何故名为极乐？其国众生，无有众苦，但受诸乐，故名极乐。”

“又舍利弗！极乐国土，七重栏楯，七重罗网，七重行树，皆是四宝周匝围绕，是故彼国名为极乐。”

“舍利弗！不可以少善根福德因缘，得生彼国。若有一日、若二日……若七日，一心不乱，其人临命终时，阿弥陀佛与诸圣众现在其前。”`;

const PLATFORM_SUTRA_TEXT = `六祖法宝坛经 · 菩提偈（节录）
时惠能闻偈，知未见本性，因请童子引至廊下，遂请人书偈曰：

菩提本无树，明镜亦非台。
本来无一物，何处惹尘埃。

善知识！一切万法，不离自性。若识自本心，见自本性，即名丈夫、天人师、佛。

自性常清净，日月常明，只为云覆盖，上明下暗，不能了见日月星辰。忽遇惠风，吹散卷尽云雾，万象森罗，一时皆现。`;

export function createBuiltinSutras(): DigitalSutraRecord[] {
  const now = Date.now();
  const makeBuiltin = (
    id: string,
    title: string,
    authorOrTranslator: string,
    edition: string,
    category: DigitalSutraRecord["category"],
    summary: string,
    coverPaletteId: string,
    shelfId: DigitalSutraRecord["shelfId"],
    shelfSlotLabel: string,
    fullText: string,
    toc: DigitalSutraRecord["toc"],
    meta?: Partial<
      Pick<
        DigitalSutraRecord,
        | "tradition"
        | "topCategoryId"
        | "subCategoryId"
        | "subSubCategoryId"
        | "contentType"
        | "dynasty"
        | "sourceNote"
        | "parentCatalogId"
        | "isExcerpt"
        | "sectTags"
        | "deityTags"
        | "practiceTags"
        | "catalogId"
      >
    >,
  ): DigitalSutraRecord => ({
    id,
    title,
    authorOrTranslator,
    edition,
    category,
    summary,
    coverPaletteId,
    shelfId,
    shelfSlotLabel,
    visibility: "public",
    fileKind: "txt",
    activeVersion: 1,
    versions: [
      {
        version: 1,
        blobKey: "",
        fileName: `${title}.txt`,
        fileKind: "txt",
        mimeType: "text/plain; charset=utf-8",
        fileSizeBytes: fullText.length * 3,
        sha256Hex: "builtin-verified",
        integrityStatus: "ok",
        integrityNote: "系统内置典籍文本（完整校验）",
        hasTextLayer: true,
        ocrStatus: "not-needed",
        uploadedAt: now,
        uploadedBy: "云上梵境藏经阁",
        note: "初始内置典藏版本",
      },
    ],
    toc,
    pageTexts: [{ page: 1, text: fullText, source: "text-layer" }],
    fullText,
    ocrStatus: "not-needed",
    integrityStatus: "ok",
    integrityNote: "系统内置典籍文本（完整校验）",
    isBuiltin: true,
    createdAt: now,
    updatedAt: now,
    tradition: "汉传佛教",
    sourceNote: "汉传公版经典内置文本 · 仅供参考读诵",
    ...meta,
  });

  return [
    makeBuiltin(
      "sutra-heart",
      "般若波罗蜜多心经",
      "唐 · 玄奘法师 译",
      "唐译通行本",
      "般若部",
      "大乘佛教般若部核心短经，二百六十字总摄《大般若经》空性妙理。",
      "imperial-gold",
      "shelf-nw",
      "1层甲格",
      HEART_SUTRA_TEXT,
      [{ id: "h1", title: "全文诵读", charOffset: 0 }],
      {
        catalogId: "cat-heart-sutra",
        topCategoryId: "01_经藏",
        subCategoryId: "般若部",
        subSubCategoryId: "心经类",
        contentType: "经典",
        dynasty: "唐代",
        sectTags: ["般若"],
        deityTags: ["观音菩萨", "文殊菩萨"],
        practiceTags: ["阅读", "诵经", "禅修"],
      },
    ),
    makeBuiltin(
      "sutra-diamond",
      "金刚般若波罗蜜经",
      "后秦 · 鸠摩罗什 译",
      "姚秦译本（精选）",
      "般若部",
      "阐述无住生心、离相度生之深义，历代丛林日课与参禅必修之典。",
      "sandalwood",
      "shelf-nw",
      "2层乙格",
      DIAMOND_SUTRA_TEXT,
      [
        { id: "d1", title: "第一品 法会因由分", charOffset: 0 },
        { id: "d2", title: "第二品 善现启请分", charOffset: DIAMOND_SUTRA_TEXT.indexOf("第二品") },
        { id: "d3", title: "第三品 大乘正宗分", charOffset: DIAMOND_SUTRA_TEXT.indexOf("第三品") },
        { id: "d4", title: "第三十二品 应化非真分", charOffset: DIAMOND_SUTRA_TEXT.indexOf("第三十二品") },
      ],
      {
        catalogId: "cat-diamond-sutra",
        topCategoryId: "01_经藏",
        subCategoryId: "般若部",
        subSubCategoryId: "金刚经类",
        contentType: "经典",
        dynasty: "后秦",
        sectTags: ["般若", "禅宗"],
        deityTags: ["释迦牟尼佛", "文殊菩萨"],
        practiceTags: ["阅读", "诵经", "禅修"],
      },
    ),
    makeBuiltin(
      "sutra-pumen",
      "观世音菩萨普门品",
      "后秦 · 鸠摩罗什 译",
      "妙法莲华经卷七（节录）",
      "法华部",
      "宣说观世音菩萨寻声救苦、随类现身之大悲愿力与普门功德。",
      "cinnabar-red",
      "shelf-ne",
      "1层甲格",
      PUMEN_SUTRA_TEXT,
      [
        { id: "pm1", title: "长行（节录）", charOffset: 0 },
        { id: "pm2", title: "偈颂（节录）", charOffset: PUMEN_SUTRA_TEXT.indexOf("偈颂") },
      ],
      {
        catalogId: "cat-pumen-pin",
        topCategoryId: "01_经藏",
        subCategoryId: "法华部",
        contentType: "经典",
        dynasty: "后秦",
        parentCatalogId: "cat-lotus-sutra",
        isExcerpt: true,
        sectTags: ["法华", "天台宗"],
        deityTags: ["观音菩萨"],
        practiceTags: ["阅读", "诵经", "礼忏"],
      },
    ),
    makeBuiltin(
      "sutra-puxian",
      "普贤菩萨行愿品",
      "唐 · 般若法师 译",
      "四十华严末卷（节录）",
      "华严部",
      "普贤菩萨十大愿王，摄尽礼敬、赞叹、供养、忏悔、回向之广大菩萨行。",
      "lapis-blue",
      "shelf-ne",
      "2层乙格",
      PUXIAN_VOW_TEXT,
      [
        { id: "px1", title: "十大愿王", charOffset: 0 },
        { id: "px2", title: "回向偈", charOffset: PUXIAN_VOW_TEXT.indexOf("回向偈") },
      ],
      {
        catalogId: "cat-puxian-vow",
        topCategoryId: "01_经藏",
        subCategoryId: "华严部",
        contentType: "经典",
        dynasty: "唐代",
        parentCatalogId: "cat-huayan-40",
        isExcerpt: true,
        sectTags: ["华严", "华严宗", "净土宗"],
        deityTags: ["普贤菩萨", "阿弥陀佛"],
        practiceTags: ["阅读", "诵经", "念佛", "回向"],
      },
    ),
    makeBuiltin(
      "sutra-amitabha",
      "佛说阿弥陀经",
      "后秦 · 鸠摩罗什 译",
      "净土五经通行本（节录）",
      "净土部",
      "佛于祇园无问自说西方极乐世界庄严胜景与执持名号之法门。",
      "imperial-gold",
      "shelf-west",
      "1层甲格",
      AMITABHA_SUTRA_TEXT,
      [{ id: "am1", title: "极乐庄严（节录）", charOffset: 0 }],
      {
        catalogId: "cat-amitabha",
        topCategoryId: "01_经藏",
        subCategoryId: "其他大乘经典",
        contentType: "经典",
        dynasty: "后秦",
        sectTags: ["净土宗"],
        deityTags: ["阿弥陀佛"],
        practiceTags: ["阅读", "诵经", "念佛", "回向"],
      },
    ),
    makeBuiltin(
      "sutra-platform",
      "六祖法宝坛经",
      "唐 · 法海 集记",
      "敦煌本/宗宝本节录",
      "禅宗语录",
      "禅宗六祖惠能大师弘法开示，直指人心、见性成佛之不朽典籍。",
      "pine-green",
      "shelf-east",
      "1层甲格",
      PLATFORM_SUTRA_TEXT,
      [{ id: "pl1", title: "菩提偈与自性开示", charOffset: 0 }],
      {
        catalogId: "cat-platform-sutra",
        topCategoryId: "05_禅宗典籍",
        subCategoryId: "禅宗根本典籍",
        contentType: "注疏",
        dynasty: "唐代",
        sectTags: ["禅宗"],
        deityTags: ["释迦牟尼佛"],
        practiceTags: ["阅读", "禅修"],
      },
    ),
  ];
}

// --- Subscribers ---
const listeners = new Set<() => void>();
function emitChange() {
  listeners.forEach((fn) => fn());
}

export function subscribeSutraStore(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SUTRAS_STORAGE_KEY || e.key === PREFS_STORAGE_KEY) fn();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

// --- Metadata Persistence ---
export function loadSutras(): DigitalSutraRecord[] {
  if (typeof window === "undefined") return createBuiltinSutras();
  try {
    const raw = window.localStorage.getItem(SUTRAS_STORAGE_KEY);
    if (!raw) return createBuiltinSutras();
    const parsed = JSON.parse(raw) as DigitalSutraRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) return createBuiltinSutras();
    return parsed.map((item) => {
      const normalizedCat = normalizeSutraCategory(item.category);
      const inferred = inferTaxonomyForLegacyRecord({ category: normalizedCat, title: item.title });
      return {
        ...item,
        category: normalizedCat,
        tradition: item.tradition ?? "汉传佛教",
        topCategoryId: item.topCategoryId ?? inferred.topCategoryId,
        subCategoryId: item.subCategoryId ?? inferred.subCategoryId,
        contentType: item.contentType ?? inferred.contentType,
        deityTags: item.deityTags ?? inferred.deityTags,
        practiceTags: item.practiceTags ?? inferred.practiceTags,
        sectTags: item.sectTags ?? inferred.sectTags,
      };
    });
  } catch {
    return createBuiltinSutras();
  }
}

export function saveSutras(items: DigitalSutraRecord[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SUTRAS_STORAGE_KEY, JSON.stringify(items));
  emitChange();
}

// --- User Favorites & Reading Position Persistence ---
export function loadSutraPrefs(): SutraUserPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_SUTRA_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SUTRA_PREFS };
    const parsed = JSON.parse(raw) as Partial<SutraUserPrefs>;
    return {
      ...DEFAULT_SUTRA_PREFS,
      ...parsed,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      progressById:
        parsed.progressById && typeof parsed.progressById === "object"
          ? parsed.progressById
          : {},
    };
  } catch {
    return { ...DEFAULT_SUTRA_PREFS };
  }
}

export function saveSutraPrefs(patch: Partial<SutraUserPrefs>): SutraUserPrefs {
  const next: SutraUserPrefs = { ...loadSutraPrefs(), ...patch };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  }
  emitChange();
  return next;
}

export function toggleSutraFavorite(sutraId: string): boolean {
  const prefs = loadSutraPrefs();
  const exists = prefs.favorites.includes(sutraId);
  const favorites = exists
    ? prefs.favorites.filter((id) => id !== sutraId)
    : [...prefs.favorites, sutraId];
  saveSutraPrefs({ favorites });
  return !exists;
}

export function saveSutraReadingProgress(progress: SutraReadingProgress): void {
  const prefs = loadSutraPrefs();
  saveSutraPrefs({
    progressById: {
      ...prefs.progressById,
      [progress.sutraId]: { ...progress, updatedAt: Date.now() },
    },
  });
}

// --- Full-text & Title Search with Highlight Snippet ---
export interface SutraSearchHit {
  sutra: DigitalSutraRecord;
  matchedIn: "title" | "body" | "meta";
  snippet: string;
  matchedPage?: number;
}

export function searchSutras(
  items: DigitalSutraRecord[],
  query: string,
): SutraSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return items.map((sutra) => ({
      sutra,
      matchedIn: "title",
      snippet: sutra.summary,
    }));
  }

  const hits: SutraSearchHit[] = [];
  for (const s of items) {
    if (s.title.toLowerCase().includes(q)) {
      hits.push({ sutra: s, matchedIn: "title", snippet: s.summary });
      continue;
    }
    const catMeta = getSutraCategoryMeta(s.category);
    if (
      s.authorOrTranslator.toLowerCase().includes(q) ||
      (s.narrator ?? "").toLowerCase().includes(q) ||
      (s.dynasty ?? "").toLowerCase().includes(q) ||
      (s.contentType ?? "").toLowerCase().includes(q) ||
      (s.sourceNote ?? "").toLowerCase().includes(q) ||
      (s.deityTags ?? []).some((t) => t.toLowerCase().includes(q)) ||
      (s.practiceTags ?? []).some((t) => t.toLowerCase().includes(q)) ||
      (s.sectTags ?? []).some((t) => t.toLowerCase().includes(q)) ||
      s.edition.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      catMeta.group.toLowerCase().includes(q) ||
      catMeta.examples.toLowerCase().includes(q) ||
      s.summary.toLowerCase().includes(q)
    ) {
      hits.push({ sutra: s, matchedIn: "meta", snippet: s.summary });
      continue;
    }
    // Search per-page texts (includes OCR text!)
    let foundPage: number | undefined;
    let snippet = "";
    for (const pt of s.pageTexts) {
      const idx = pt.text.toLowerCase().indexOf(q);
      if (idx >= 0) {
        foundPage = pt.page;
        const start = Math.max(0, idx - 20);
        const end = Math.min(pt.text.length, idx + q.length + 34);
        snippet = `${start > 0 ? "…" : ""}${pt.text.slice(start, end).replace(/\s+/g, " ")}${end < pt.text.length ? "…" : ""}`;
        break;
      }
    }
    if (!snippet && s.fullText) {
      const idx = s.fullText.toLowerCase().indexOf(q);
      if (idx >= 0) {
        const start = Math.max(0, idx - 20);
        const end = Math.min(s.fullText.length, idx + q.length + 34);
        snippet = `${start > 0 ? "…" : ""}${s.fullText.slice(start, end).replace(/\s+/g, " ")}${end < s.fullText.length ? "…" : ""}`;
      }
    }
    if (snippet) {
      hits.push({ sutra: s, matchedIn: "body", snippet, matchedPage: foundPage });
    }
  }
  return hits;
}

// --- IndexedDB Binary Blob Store (versioned PDF/TXT files) ---
function openSutraDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open error"));
  });
}

export async function saveSutraBlob(blobKey: string, blob: Blob): Promise<void> {
  const db = await openSutraDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(blob, blobKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write error"));
  });
}

export async function getSutraBlob(blobKey: string): Promise<Blob | null> {
  if (!blobKey) return null;
  try {
    const db = await openSutraDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(blobKey);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB read error"));
    });
  } catch {
    return null;
  }
}

export async function deleteSutraBlob(blobKey: string): Promise<void> {
  if (!blobKey) return;
  try {
    const db = await openSutraDb();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(blobKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup error
  }
}

export function formatSutraSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatSutraDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "--:--";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function isSafeSutraAudioUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

