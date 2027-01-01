import {
  AlertTriangle,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Headphones,
  Layers,
  Link2,
  List,
  Lock,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  entryMatchesTopCategory,
  getCatalogCounts,
  SUTRA_CATALOG,
  type SutraCatalogEntry,
} from "../sutra/v92SutraCatalog";
import {
  formatSutraDuration,
  formatSutraSize,
  getSutraBlob,
  isSafeSutraAudioUrl,
  loadSutraPrefs,
  loadSutras,
  saveSutraPrefs,
  saveSutraReadingProgress,
  searchSutras,
  subscribeSutraStore,
  toggleSutraFavorite,
} from "../sutra/v92SutraStore";
import {
  getSubCategoryLabel,
  getTopCategoryMeta,
  inferTaxonomyForLegacyRecord,
  SUTRA_CONTENT_TYPE_META,
  SUTRA_CONTENT_TYPES,
  SUTRA_DEITY_LIST,
  SUTRA_PRACTICE_LIST,
  SUTRA_TAXONOMY,
  SUTRA_TRADITION_LABEL,
  type SutraLookupMode,
} from "../sutra/v92SutraTaxonomy";
import {
  SUTRA_COVER_PALETTES,
  SUTRA_SHELVES,
  type DigitalSutraRecord,
  type SutraContentType,
  type SutraDeityTag,
  type SutraPracticeTag,
  type SutraReaderFont,
  type SutraSectTag,
  type SutraShelfId,
  type SutraTopCategoryId,
  type SutraUserPrefs,
} from "../sutra/v92SutraTypes";

interface V92DigitalSutraModalProps {
  open: boolean;
  onClose: () => void;
  initialShelfId?: SutraShelfId | "all";
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

type ModalMode = "browse" | "detail" | "catalog-detail" | "read";

interface UnifiedDisplayItem {
  key: string;
  title: string;
  authorOrTranslator: string;
  dynasty: string;
  edition: string;
  sourceNote: string;
  summary: string;
  contentType: SutraContentType;
  topCategoryId: SutraTopCategoryId;
  subCategoryId: string;
  subSubCategoryId?: string;
  shelfId: SutraShelfId;
  shelfSlotLabel: string;
  sectTags: SutraSectTag[];
  deityTags: SutraDeityTag[];
  practiceTags: SutraPracticeTag[];
  isExcerpt?: boolean;
  parentCatalogId?: string;
  record?: DigitalSutraRecord;
  catalogEntry?: SutraCatalogEntry;
  matchedIn?: "title" | "body" | "meta";
  snippet: string;
  matchedPage?: number;
}

const FONT_CSS_MAP: Record<SutraReaderFont, { label: string; family: string }> = {
  serif: { label: "宋体", family: '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif' },
  kai: { label: "楷体", family: '"Kaiti SC", "STKaiti", "KaiTi", serif' },
  song: { label: "明体", family: '"Noto Serif SC", "PingFang SC", serif' },
  sans: { label: "黑体", family: '"PingFang SC", "Microsoft YaHei", sans-serif' },
};

/** Safe React text highlighter (zero dangerouslySetInnerHTML / XSS risk). */
function renderHighlightedText(text: string, keyword: string) {
  const q = keyword.trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: Array<{ t: string; hit: boolean }> = [];
  let cursor = 0;
  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQ, cursor);
    if (idx < 0) {
      parts.push({ t: text.slice(cursor), hit: false });
      break;
    }
    if (idx > cursor) parts.push({ t: text.slice(cursor, idx), hit: false });
    parts.push({ t: text.slice(idx, idx + q.length), hit: true });
    cursor = idx + q.length;
    if (parts.length > 200) {
      parts.push({ t: text.slice(cursor), hit: false });
      break;
    }
  }
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded bg-[#e8be68]/55 px-0.5 text-[#171f1a]">
            {p.t}
          </mark>
        ) : (
          <span key={i}>{p.t}</span>
        ),
      )}
    </>
  );
}

export function V92DigitalSutraModal({
  open,
  onClose,
  initialShelfId = "all",
  isAdmin,
  onOpenAdmin,
}: V92DigitalSutraModalProps) {
  const [sutras, setSutras] = useState<DigitalSutraRecord[]>(() => loadSutras());
  const [prefs, setPrefs] = useState<SutraUserPrefs>(() => loadSutraPrefs());
  const [mode, setMode] = useState<ModalMode>("browse");

  // 4 parallel lookup modes
  const [lookupMode, setLookupMode] = useState<SutraLookupMode>(
    initialShelfId === "all" ? "system" : "shelf",
  );
  const [selectedTopCat, setSelectedTopCat] = useState<SutraTopCategoryId | "all">("all");
  const [selectedSubCat, setSelectedSubCat] = useState<string>("all");
  const [selectedSubSubCat, setSelectedSubSubCat] = useState<string>("all");
  const [expandedTopCats, setExpandedTopCats] = useState<Record<string, boolean>>({
    "01_经藏": true,
  });
  const [selectedDeity, setSelectedDeity] = useState<SutraDeityTag | "all">("all");
  const [selectedPractice, setSelectedPractice] = useState<SutraPracticeTag | "all">("all");
  const [shelfFilter, setShelfFilter] = useState<"all" | "favorites" | SutraShelfId>(initialShelfId);
  const [contentTypeFilter, setContentTypeFilter] = useState<SutraContentType | "all">("all");
  const [onlyReadable, setOnlyReadable] = useState(false);
  const [query, setQuery] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedCatalogId, setSelectedCatalogId] = useState<string | null>(null);
  const [showToc, setShowToc] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0.85);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioRate, setAudioRate] = useState(1);
  const [audioLoop, setAudioLoop] = useState(false);
  const audioLastSavedRef = useRef(0);

  // Reader state
  const [readerSearch, setReaderSearch] = useState("");
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfJumpInput, setPdfJumpInput] = useState("1");
  const [pdfZoom, setPdfZoom] = useState(1.15);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const txtScrollRef = useRef<HTMLDivElement | null>(null);
  const txtContentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setShelfFilter(initialShelfId);
      setLookupMode(initialShelfId === "all" ? "system" : "shelf");
      setSelectedTopCat("all");
      setSelectedSubCat("all");
      setSelectedSubSubCat("all");
      setSelectedDeity("all");
      setSelectedPractice("all");
      setContentTypeFilter("all");
      setOnlyReadable(false);
      setMode("browse");
      setSutras(loadSutras());
      setPrefs(loadSutraPrefs());
    }
  }, [open, initialShelfId]);

  useEffect(() => {
    return subscribeSutraStore(() => {
      setSutras(loadSutras());
      setPrefs(loadSutraPrefs());
    });
  }, []);

  const visibleSutras = useMemo(
    () => (isAdmin ? sutras : sutras.filter((s) => s.visibility === "public")),
    [sutras, isAdmin],
  );

  const selected = useMemo(
    () => visibleSutras.find((s) => s.id === selectedId) ?? null,
    [visibleSutras, selectedId],
  );

  const selectedCatalog = useMemo(
    () => SUTRA_CATALOG.find((c) => c.id === selectedCatalogId) ?? null,
    [selectedCatalogId],
  );

  const catalogById = useMemo(() => {
    const map = new Map<string, SutraCatalogEntry>();
    for (const c of SUTRA_CATALOG) map.set(c.id, c);
    return map;
  }, []);

  const recordById = useMemo(() => {
    const map = new Map<string, DigitalSutraRecord>();
    for (const r of visibleSutras) map.set(r.id, r);
    return map;
  }, [visibleSutras]);

  const recordByCatalogId = useMemo(() => {
    const map = new Map<string, DigitalSutraRecord>();
    for (const r of visibleSutras) {
      if (r.catalogId) map.set(r.catalogId, r);
    }
    return map;
  }, [visibleSutras]);

  // Build unified catalog + uploaded records list without duplicating linked built-ins
  const unifiedItems = useMemo<UnifiedDisplayItem[]>(() => {
    const list: UnifiedDisplayItem[] = [];
    const consumedRecordIds = new Set<string>();

    const bodyHitMap = new Map<
      string,
      { matchedIn: "title" | "body" | "meta"; snippet: string; matchedPage?: number }
    >();
    if (query.trim()) {
      for (const hit of searchSutras(visibleSutras, query)) {
        bodyHitMap.set(hit.sutra.id, {
          matchedIn: hit.matchedIn,
          snippet: hit.snippet,
          matchedPage: hit.matchedPage,
        });
      }
    }

    const q = query.trim().toLowerCase();

    for (const c of SUTRA_CATALOG) {
      const linkedRec =
        recordByCatalogId.get(c.id) ??
        (c.linkedBuiltinId ? recordById.get(c.linkedBuiltinId) : undefined);
      if (linkedRec) consumedRecordIds.add(linkedRec.id);

      const recHit = linkedRec ? bodyHitMap.get(linkedRec.id) : undefined;
      if (q) {
        const metaMatch =
          c.title.toLowerCase().includes(q) ||
          c.authorOrTranslator.toLowerCase().includes(q) ||
          c.dynasty.toLowerCase().includes(q) ||
          c.edition.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          c.contentType.toLowerCase().includes(q) ||
          c.subCategoryId.toLowerCase().includes(q) ||
          (c.subSubCategoryId ?? "").toLowerCase().includes(q) ||
          c.sectTags.some((t) => t.toLowerCase().includes(q)) ||
          c.deityTags.some((t) => t.toLowerCase().includes(q)) ||
          c.practiceTags.some((t) => t.toLowerCase().includes(q));
        if (!metaMatch && !recHit) continue;
      }

      list.push({
        key: `cat:${c.id}`,
        title: c.title,
        authorOrTranslator: linkedRec?.authorOrTranslator ?? c.authorOrTranslator,
        dynasty: linkedRec?.dynasty ?? c.dynasty,
        edition: linkedRec?.edition ?? c.edition,
        sourceNote: linkedRec?.sourceNote ?? c.sourceNote,
        summary: linkedRec?.summary ?? c.summary,
        contentType: linkedRec?.contentType ?? c.contentType,
        topCategoryId: c.topCategoryId,
        subCategoryId: c.subCategoryId,
        subSubCategoryId: c.subSubCategoryId,
        shelfId: linkedRec?.shelfId ?? c.shelfId,
        shelfSlotLabel: linkedRec?.shelfSlotLabel ?? c.shelfSlotLabel,
        sectTags: c.sectTags,
        deityTags: c.deityTags,
        practiceTags: c.practiceTags,
        isExcerpt: c.isExcerpt,
        parentCatalogId: c.parentCatalogId,
        record: linkedRec,
        catalogEntry: c,
        matchedIn: recHit?.matchedIn,
        snippet: recHit?.snippet ?? c.summary,
        matchedPage: recHit?.matchedPage,
      });
    }

    // Append any custom admin-uploaded records that aren't tied to a catalog entry
    for (const r of visibleSutras) {
      if (consumedRecordIds.has(r.id)) continue;
      const recHit = q ? bodyHitMap.get(r.id) : undefined;
      if (q && !recHit) continue;
      const inf = inferTaxonomyForLegacyRecord(r);
      list.push({
        key: `rec:${r.id}`,
        title: r.title,
        authorOrTranslator: r.authorOrTranslator,
        dynasty: r.dynasty ?? "馆藏",
        edition: r.edition,
        sourceNote: r.sourceNote ?? "馆藏上传典籍",
        summary: r.summary,
        contentType: r.contentType ?? inf.contentType,
        topCategoryId: r.topCategoryId ?? inf.topCategoryId,
        subCategoryId: r.subCategoryId ?? inf.subCategoryId,
        subSubCategoryId: r.subSubCategoryId,
        shelfId: r.shelfId,
        shelfSlotLabel: r.shelfSlotLabel,
        sectTags: r.sectTags ?? inf.sectTags,
        deityTags: r.deityTags ?? inf.deityTags,
        practiceTags: r.practiceTags ?? inf.practiceTags,
        isExcerpt: r.isExcerpt,
        parentCatalogId: r.parentCatalogId,
        record: r,
        matchedIn: recHit?.matchedIn,
        snippet: recHit?.snippet ?? r.summary,
        matchedPage: recHit?.matchedPage,
      });
    }

    return list;
  }, [visibleSutras, query, recordById, recordByCatalogId]);

  const filteredItems = useMemo(() => {
    return unifiedItems.filter((item) => {
      if (onlyReadable && !item.record) return false;
      if (contentTypeFilter !== "all" && item.contentType !== contentTypeFilter) return false;

      if (lookupMode === "system" && selectedTopCat !== "all") {
        if (item.catalogEntry) {
          if (
            !entryMatchesTopCategory(
              item.catalogEntry,
              selectedTopCat,
              selectedSubCat === "all" ? undefined : selectedSubCat,
              selectedSubSubCat === "all" ? undefined : selectedSubSubCat,
            )
          ) {
            return false;
          }
        } else {
          if (item.topCategoryId !== selectedTopCat) return false;
          if (selectedSubCat !== "all" && item.subCategoryId !== selectedSubCat) return false;
          if (selectedSubSubCat !== "all" && item.subSubCategoryId !== selectedSubSubCat) return false;
        }
      } else if (lookupMode === "deity" && selectedDeity !== "all") {
        if (!item.deityTags.includes(selectedDeity)) return false;
      } else if (lookupMode === "practice" && selectedPractice !== "all") {
        if (!item.practiceTags.includes(selectedPractice)) return false;
      } else if (lookupMode === "shelf") {
        if (shelfFilter === "favorites") {
          if (!item.record || !prefs.favorites.includes(item.record.id)) return false;
        } else if (shelfFilter !== "all" && item.shelfId !== shelfFilter) {
          return false;
        }
      }

      return true;
    });
  }, [
    unifiedItems,
    onlyReadable,
    contentTypeFilter,
    lookupMode,
    selectedTopCat,
    selectedSubCat,
    selectedSubSubCat,
    selectedDeity,
    selectedPractice,
    shelfFilter,
    prefs.favorites,
  ]);

  // Unique sutra count (never double-count excerpt entries like 《普门品》!)
  const catalogStats = useMemo(() => getCatalogCounts(SUTRA_CATALOG), []);
  const filteredUniqueCount = useMemo(
    () => filteredItems.filter((i) => !i.isExcerpt).length,
    [filteredItems],
  );

  // Load audio sutra source when entering reader mode
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    const loadAudio = async () => {
      setAudioPlaying(false);
      setAudioTime(0);
      setAudioDuration(0);
      setAudioError(null);
      if (!open || mode !== "read" || !selected || selected.fileKind !== "audio") {
        setAudioSrc(null);
        return;
      }
      setAudioLoading(true);
      try {
        const ver =
          selected.versions.find((v) => v.version === selected.activeVersion) ??
          selected.versions[selected.versions.length - 1];
        if (ver?.blobKey) {
          const blob = await getSutraBlob(ver.blobKey);
          if (!blob) throw new Error("未在本地藏经库找到该音频文件，请重新上传。");
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) setAudioSrc(objectUrl);
        } else if (isSafeSutraAudioUrl(selected.audioUrl || ver?.audioUrl)) {
          if (!cancelled) setAudioSrc((selected.audioUrl || ver?.audioUrl || "").trim());
        } else {
          throw new Error("该音频经书缺少有效的音频文件或链接。");
        }
      } catch (err) {
        if (!cancelled) {
          setAudioError(err instanceof Error ? err.message : "音频加载失败");
          setAudioSrc(null);
        }
      } finally {
        if (!cancelled) setAudioLoading(false);
      }
    };
    void loadAudio();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, mode, selected?.id, selected?.activeVersion, selected?.fileKind, selected?.audioUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = audioMuted ? 0 : audioVolume;
    el.playbackRate = audioRate;
    el.loop = audioLoop;
  }, [audioVolume, audioMuted, audioRate, audioLoop, audioSrc]);

  // Load PDF document from IndexedDB when entering PDF reader mode
  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    const loadPdf = async () => {
      if (!open || mode !== "read" || !selected || selected.fileKind !== "pdf") {
        setPdfDoc(null);
        setPdfPageCount(0);
        setPdfError(null);
        return;
      }
      setPdfLoading(true);
      setPdfError(null);
      try {
        const ver =
          selected.versions.find((v) => v.version === selected.activeVersion) ??
          selected.versions[selected.versions.length - 1];
        const blob = await getSutraBlob(ver?.blobKey || "");
        if (!blob) throw new Error("未在本地藏经库找到该 PDF 文件，请重新上传。");
        const buf = await blob.arrayBuffer();
        const [pdfjsLib, workerMod] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
        const task = pdfjsLib.getDocument({
          data: new Uint8Array(buf),
          useSystemFonts: true,
        });
        loadingTask = task;
        const doc = await task.promise;
        if (cancelled) {
          await task.destroy().catch(() => {});
          return;
        }
        setPdfDoc(doc);
        setPdfPageCount(doc.numPages);
        const saved = prefs.progressById[selected.id];
        const startPage = Math.max(1, Math.min(doc.numPages, saved?.page ?? 1));
        setPdfPage(startPage);
        setPdfJumpInput(String(startPage));
        if (saved?.pdfZoom) setPdfZoom(Math.max(0.5, Math.min(2.5, saved.pdfZoom)));
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : "PDF 打开失败");
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };
    void loadPdf();
    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, selected?.id, selected?.activeVersion, selected?.fileKind]);

  // Render active PDF page onto <canvas>
  useEffect(() => {
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    const render = async () => {
      if (!pdfDoc || !canvasRef.current || mode !== "read") return;
      try {
        const page = await pdfDoc.getPage(pdfPage);
        const viewport = page.getViewport({ scale: pdfZoom });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTask = task;
        await task.promise;
      } catch {
        // cancelled render
      }
    };
    void render();
    return () => {
      renderTask?.cancel();
    };
  }, [pdfDoc, pdfPage, pdfZoom, mode]);

  useEffect(() => {
    if (open && mode === "read" && selected && selected.fileKind === "pdf" && pdfPageCount > 0) {
      setPdfJumpInput(String(pdfPage));
      saveSutraReadingProgress({
        sutraId: selected.id,
        page: pdfPage,
        pdfZoom,
        updatedAt: Date.now(),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfPage, pdfZoom, mode, selected?.id, pdfPageCount]);

  useEffect(() => {
    if (open && mode === "read" && selected && selected.fileKind === "txt") {
      const saved = prefs.progressById[selected.id];
      const timer = window.setTimeout(() => {
        const el = txtScrollRef.current;
        if (!el || !saved?.scrollRatio) return;
        el.scrollTop = Math.max(0, (el.scrollHeight - el.clientHeight) * saved.scrollRatio);
      }, 60);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, selected?.id]);

  const pdfSearchMatches = useMemo(() => {
    if (!selected || selected.fileKind !== "pdf" || !readerSearch.trim()) return [];
    const q = readerSearch.trim().toLowerCase();
    return selected.pageTexts
      .filter((pt) => pt.text.toLowerCase().includes(q))
      .map((pt) => pt.page);
  }, [selected, readerSearch]);

  if (!open) return null;

  const openItemDetail = (item: UnifiedDisplayItem) => {
    setShowToc(false);
    setReaderSearch("");
    if (item.record) {
      setSelectedId(item.record.id);
      setSelectedCatalogId(item.catalogEntry?.id ?? item.record.catalogId ?? null);
      setMode("detail");
    } else if (item.catalogEntry) {
      setSelectedId(null);
      setSelectedCatalogId(item.catalogEntry.id);
      setMode("catalog-detail");
    }
  };

  const openCatalogById = (catalogId: string) => {
    const c = catalogById.get(catalogId);
    if (!c) return;
    const rec =
      recordByCatalogId.get(c.id) ??
      (c.linkedBuiltinId ? recordById.get(c.linkedBuiltinId) : undefined);
    if (rec) {
      setSelectedId(rec.id);
      setSelectedCatalogId(c.id);
      setMode("detail");
    } else {
      setSelectedId(null);
      setSelectedCatalogId(c.id);
      setMode("catalog-detail");
    }
  };

  const startReading = (sutra: DigitalSutraRecord, jumpPage?: number) => {
    setSelectedId(sutra.id);
    setMode("read");
    setShowToc(false);
    if (jumpPage && sutra.fileKind === "pdf") {
      setPdfPage(jumpPage);
      setPdfJumpInput(String(jumpPage));
    }
  };

  const handleTxtScroll = () => {
    if (!selected || !txtScrollRef.current) return;
    const el = txtScrollRef.current;
    const max = el.scrollHeight - el.clientHeight;
    const ratio = max > 0 ? Math.max(0, Math.min(1, el.scrollTop / max)) : 0;
    saveSutraReadingProgress({
      sutraId: selected.id,
      scrollRatio: ratio,
      fontFamily: prefs.defaultFontFamily,
      fontSize: prefs.defaultFontSize,
      lineHeight: prefs.defaultLineHeight,
      updatedAt: Date.now(),
    });
  };

  const paletteOf = (id: string) =>
    SUTRA_COVER_PALETTES.find((p) => p.id === id) ?? SUTRA_COVER_PALETTES[0];

  const shelfLabelOf = (id: SutraShelfId) =>
    SUTRA_SHELVES.find((s) => s.id === id)?.label ?? id;

  const readerThemeCls =
    prefs.readerTheme === "night"
      ? "bg-[#1a1f1c] text-[#e5dcc9]"
      : prefs.readerTheme === "warm"
        ? "bg-[#efe3cd] text-[#3a281d]"
        : "bg-[#faf5ea] text-[#2b1f17]";

  const progressOf = (sutraId: string) => prefs.progressById[sutraId];

  const activeCategoryHeading =
    lookupMode === "system"
      ? selectedTopCat === "all"
        ? "汉传佛教大藏经总库 · 全部15大类"
        : getSubCategoryLabel(
            selectedTopCat,
            selectedSubCat === "all" ? undefined : selectedSubCat,
            selectedSubSubCat === "all" ? undefined : selectedSubSubCat,
          )
      : lookupMode === "deity"
        ? selectedDeity === "all"
          ? "按菩萨及佛殿查找"
          : `${selectedDeity} · 相关典籍`
        : lookupMode === "practice"
          ? selectedPractice === "all"
            ? "按修学用途查找"
            : `${selectedPractice} · 相关典籍`
          : shelfFilter === "all"
            ? "藏经阁一楼与二楼全部书架"
            : shelfFilter === "favorites"
              ? "我的收藏"
              : shelfLabelOf(shelfFilter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-2.5 sm:p-4">
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#e0b25c]/40 bg-[#171f1a] text-[#f2e6ce] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0b25c]/22 bg-[#1c2620] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            {mode !== "browse" && (
              <button
                type="button"
                onClick={() =>
                  setMode(mode === "read" ? "detail" : "browse")
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#28352c] px-2 py-1 text-[11px] text-[#e8d9be] hover:bg-[#34453a]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                返回
              </button>
            )}
            <BookOpen className="h-4.5 w-4.5 text-[#e0b25c]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-bold tracking-[0.05em] text-[#f9edd4]">
                  {mode === "read" && selected
                    ? selected.fileKind === "audio"
                      ? `正在收听 · ${selected.title}`
                      : `正在阅读 · ${selected.title}`
                    : "藏经阁 · 汉传佛教大藏经总库"}
                </h2>
                <span className="rounded border border-[#e0b25c]/35 bg-[#2a372e] px-1.5 py-0.5 text-[9px] text-[#f3dca0]">
                  {SUTRA_TRADITION_LABEL}主库
                </span>
              </div>
              <p className="text-[10px] text-[#b5a78b]">
                {mode === "read" && selected
                  ? `${selected.authorOrTranslator}${selected.narrator ? ` · 诵读：${selected.narrator}` : ""} · ${shelfLabelOf(selected.shelfId)} · ${selected.shelfSlotLabel}`
                  : `15大类规范索引 · 独立典籍 ${catalogStats.uniqueCount} 部（含 ${catalogStats.excerptCount} 个单品独立入口，不重复计数） · 严分经典/赞偈/圣号/陀罗尼/仪轨/注疏`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#e0b25c]/35 bg-[#253129] px-2.5 py-1 text-[11px] text-[#f0dfb8] hover:bg-[#314136]"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#e0b25c]" />
              经书管理
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md p-1.5 text-[#c7b99d] hover:bg-[#2a362e] hover:text-white"
              aria-label="关闭藏经阁"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* BROWSE VIEW */}
        {mode === "browse" && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Search & 3 Parallel Lookup Entrances + Shelf Tabs */}
            <div className="space-y-2 border-b border-[#e0b25c]/16 bg-[#19221d] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#a89b80]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="检索经名、译者、朝代、菩萨、宗派、修学用途或已录正文（含 OCR）…"
                    className="w-full rounded-lg border border-[#e0b25c]/28 bg-[#121814] py-1.5 pl-8 pr-3 text-[12px] text-[#f5e8cc] placeholder:text-[#7f7460] outline-none focus:border-[#e6be6a]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyReadable((v) => !v)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                    onlyReadable
                      ? "border-[#e0b25c] bg-[#c9953c] font-semibold text-[#171f1a]"
                      : "border-[#e0b25c]/25 bg-[#222d26] text-[#e0d2b5] hover:bg-[#2c3a31]"
                  }`}
                >
                  仅看可阅读全文 ({visibleSutras.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: "system", label: "按经典体系查找", icon: Layers },
                      { id: "deity", label: "按菩萨佛殿查找", icon: Sparkles },
                      { id: "practice", label: "按修学用途查找", icon: Compass },
                      { id: "shelf", label: "藏经阁一/二楼书架", icon: BookMarked },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setLookupMode(t.id)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] transition ${
                          lookupMode === t.id
                            ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                            : "bg-[#243028] text-[#d6c8ac] hover:bg-[#304035]"
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {/* Strict Content Type Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-[#9f927a]">文献类型</span>
                  <select
                    value={contentTypeFilter}
                    onChange={(e) => setContentTypeFilter(e.target.value as SutraContentType | "all")}
                    aria-label="文献类型筛选"
                    className="cursor-pointer rounded-lg border border-[#e0b25c]/28 bg-[#121814] px-2 py-1 text-[11px] text-[#f2e2bf] outline-none focus:border-[#e6be6a]"
                  >
                    <option value="all">全部类型（严分经典与赞偈/咒语）</option>
                    {SUTRA_CONTENT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct} — {SUTRA_CONTENT_TYPE_META[ct].shortNote}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Main Split Body: Left Index Tree + Right Scripture Catalog */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {/* Left Index Navigation */}
              <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-[#e0b25c]/18 bg-[#141c17] p-2.5 md:block">
                {lookupMode === "system" && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTopCat("all");
                        setSelectedSubCat("all");
                        setSelectedSubSubCat("all");
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${
                        selectedTopCat === "all"
                          ? "bg-[#c9953c]/22 font-semibold text-[#f8e1a2] border border-[#e0b25c]/40"
                          : "text-[#d2c4a6] hover:bg-[#1f2a23]"
                      }`}
                    >
                      <span>全部 15 大类总览</span>
                      <span className="text-[10px] opacity-80">{catalogStats.uniqueCount} 部</span>
                    </button>

                    {SUTRA_TAXONOMY.map((cat) => {
                      const isExpanded = Boolean(expandedTopCats[cat.id]);
                      const isActive = selectedTopCat === cat.id;
                      const catCount = SUTRA_CATALOG.filter(
                        (e) => !e.isExcerpt && entryMatchesTopCategory(e, cat.id),
                      ).length;

                      return (
                        <div key={cat.id} className="space-y-0.5">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTopCats((prev) => ({
                                  ...prev,
                                  [cat.id]: !prev[cat.id],
                                }))
                              }
                              className="cursor-pointer rounded p-1 text-[#9f9177] hover:bg-[#222f27] hover:text-[#f2e2bf]"
                              aria-label={`展开 ${cat.label}`}
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTopCat(cat.id);
                                setSelectedSubCat("all");
                                setSelectedSubSubCat("all");
                                setExpandedTopCats((prev) => ({ ...prev, [cat.id]: true }));
                              }}
                              className={`flex min-w-0 flex-1 cursor-pointer items-center justify-between rounded-md px-2 py-1 text-left text-[11px] transition ${
                                isActive && selectedSubCat === "all"
                                  ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                                  : isActive
                                    ? "bg-[#2a382f] text-[#f5df9f]"
                                    : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                              }`}
                            >
                              <span className="truncate">
                                <span className="mr-1 font-mono text-[9px] opacity-70">
                                  {cat.code}
                                </span>
                                {cat.label}
                              </span>
                              <span className="ml-1 shrink-0 text-[9px] opacity-75">{catCount}</span>
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="ml-5 space-y-0.5 border-l border-[#e0b25c]/16 pl-2">
                              {cat.subcategories.map((sub) => {
                                const subActive =
                                  isActive && selectedSubCat === sub.id && selectedSubSubCat === "all";
                                const subCount = SUTRA_CATALOG.filter(
                                  (e) => !e.isExcerpt && entryMatchesTopCategory(e, cat.id, sub.id),
                                ).length;
                                return (
                                  <div key={sub.id} className="space-y-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedTopCat(cat.id);
                                        setSelectedSubCat(sub.id);
                                        setSelectedSubSubCat("all");
                                      }}
                                      className={`flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 text-left text-[10.5px] transition ${
                                        subActive
                                          ? "bg-[#c9953c]/90 font-semibold text-[#171f1a]"
                                          : "text-[#c3b599] hover:bg-[#1e2922] hover:text-[#f5e7c8]"
                                      }`}
                                    >
                                      <span className="truncate">{sub.label}</span>
                                      {subCount > 0 && (
                                        <span className="ml-1 text-[9px] opacity-75">{subCount}</span>
                                      )}
                                    </button>
                                    {sub.children && isActive && selectedSubCat === sub.id && (
                                      <div className="ml-2.5 flex flex-wrap gap-1 py-0.5">
                                        {sub.children.map((ch) => (
                                          <button
                                            key={ch.id}
                                            type="button"
                                            onClick={() =>
                                              setSelectedSubSubCat(
                                                selectedSubSubCat === ch.id ? "all" : ch.id,
                                              )
                                            }
                                            className={`cursor-pointer rounded px-1.5 py-0.5 text-[9.5px] transition ${
                                              selectedSubSubCat === ch.id
                                                ? "bg-[#e0b25c] font-semibold text-[#171f1a]"
                                                : "bg-[#243129] text-[#d5c6a7] hover:bg-[#314237]"
                                            }`}
                                          >
                                            {ch.label}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {lookupMode === "deity" && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedDeity("all")}
                      className={`w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                        selectedDeity === "all"
                          ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                          : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                      }`}
                    >
                      全部佛菩萨
                    </button>
                    {SUTRA_DEITY_LIST.map((d) => {
                      const cnt = SUTRA_CATALOG.filter((e) => e.deityTags.includes(d.id)).length;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedDeity(d.id)}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                            selectedDeity === d.id
                              ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                              : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{d.label}</div>
                            <div className="truncate text-[9px] opacity-75">{d.hallNote}</div>
                          </div>
                          <span className="ml-1 shrink-0 text-[10px] opacity-75">{cnt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {lookupMode === "practice" && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPractice("all")}
                      className={`w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                        selectedPractice === "all"
                          ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                          : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                      }`}
                    >
                      全部修学用途
                    </button>
                    {SUTRA_PRACTICE_LIST.map((p) => {
                      const cnt = SUTRA_CATALOG.filter((e) => e.practiceTags.includes(p.id)).length;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPractice(p.id)}
                          className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                            selectedPractice === p.id
                              ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                              : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{p.label}</div>
                            <div className="truncate text-[9px] opacity-75">{p.note}</div>
                          </div>
                          <span className="ml-1 shrink-0 text-[10px] opacity-75">{cnt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {lookupMode === "shelf" && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setShelfFilter("all")}
                      className={`w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                        shelfFilter === "all"
                          ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                          : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                      }`}
                    >
                      全部楼层与书架
                    </button>
                    <button
                      type="button"
                      onClick={() => setShelfFilter("favorites")}
                      className={`w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                        shelfFilter === "favorites"
                          ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                          : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                      }`}
                    >
                      我的收藏 ({prefs.favorites.length})
                    </button>
                    {[1, 2].map((fl) => (
                      <div key={fl} className="pt-2">
                        <div className="mb-1 px-2 text-[9.5px] font-semibold tracking-wider text-[#e0b25c]">
                          藏经阁{fl === 1 ? "一楼（根本经律论）" : "二楼（宗派祖师注疏）"}
                        </div>
                        {SUTRA_SHELVES.filter((s) => s.floor === fl).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setShelfFilter(s.id)}
                            className={`mb-0.5 w-full cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-[11px] ${
                              shelfFilter === s.id
                                ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                                : "text-[#dfd2b6] hover:bg-[#1f2a23]"
                            }`}
                          >
                            <div className="truncate font-medium">{s.label}</div>
                            <div className="truncate text-[9px] opacity-75">{s.subtitle}</div>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </aside>

              {/* Right Content Area */}
              <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                {/* Mobile quick selector */}
                <div className="flex items-center gap-2 overflow-x-auto border-b border-[#e0b25c]/14 bg-[#161e19] px-3 py-1.5 md:hidden">
                  {lookupMode === "system" && (
                    <select
                      value={selectedTopCat}
                      onChange={(e) => {
                        setSelectedTopCat(e.target.value as SutraTopCategoryId | "all");
                        setSelectedSubCat("all");
                        setSelectedSubSubCat("all");
                      }}
                      className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px] text-[#f2e2bf]"
                    >
                      <option value="all">全部15大类</option>
                      {SUTRA_TAXONOMY.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} {c.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {lookupMode === "deity" && (
                    <select
                      value={selectedDeity}
                      onChange={(e) => setSelectedDeity(e.target.value as SutraDeityTag | "all")}
                      className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px] text-[#f2e2bf]"
                    >
                      <option value="all">全部佛菩萨</option>
                      {SUTRA_DEITY_LIST.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {lookupMode === "practice" && (
                    <select
                      value={selectedPractice}
                      onChange={(e) => setSelectedPractice(e.target.value as SutraPracticeTag | "all")}
                      className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px] text-[#f2e2bf]"
                    >
                      <option value="all">全部修学用途</option>
                      {SUTRA_PRACTICE_LIST.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {lookupMode === "shelf" && (
                    <select
                      value={shelfFilter}
                      onChange={(e) => setShelfFilter(e.target.value as "all" | "favorites" | SutraShelfId)}
                      className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px] text-[#f2e2bf]"
                    >
                      <option value="all">全部书架</option>
                      <option value="favorites">我的收藏</option>
                      {SUTRA_SHELVES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Section status bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0b25c]/14 bg-[#1a241e] px-4 py-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#f5df9f]">{activeCategoryHeading}</span>
                    {lookupMode === "system" && selectedTopCat !== "all" && (
                      <span className="hidden text-[10px] text-[#aa9b7f] sm:inline">
                        {getTopCategoryMeta(selectedTopCat).description}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#bfb195]">
                    独立典籍 <strong className="text-[#f5df9f]">{filteredUniqueCount}</strong> 部 · 列表入口 {filteredItems.length} 项
                  </span>
                </div>

                {/* Cards Grid */}
                <div className="flex-1 overflow-y-auto p-3.5">
                  {/* Show compact 15-category overview cards when viewing "all" in system mode with no query */}
                  {lookupMode === "system" &&
                    selectedTopCat === "all" &&
                    contentTypeFilter === "all" &&
                    !onlyReadable &&
                    !query.trim() && (
                      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                        {SUTRA_TAXONOMY.map((cat) => {
                          const cnt = SUTRA_CATALOG.filter(
                            (e) => !e.isExcerpt && entryMatchesTopCategory(e, cat.id),
                          ).length;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setSelectedTopCat(cat.id);
                                setSelectedSubCat("all");
                                setSelectedSubSubCat("all");
                                setExpandedTopCats((prev) => ({ ...prev, [cat.id]: true }));
                              }}
                              className="cursor-pointer rounded-xl border border-[#e0b25c]/22 bg-[#1c2620] p-2.5 text-left transition hover:border-[#e0b25c]/60 hover:bg-[#233028]"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[10px] text-[#e0b25c]">{cat.code}</span>
                                <span className="text-[9px] text-[#9e9178]">{cnt} 部</span>
                              </div>
                              <div className="mt-1 truncate text-[12px] font-bold text-[#f7ebd0]">
                                {cat.label}
                              </div>
                              <div className="truncate text-[9.5px] text-[#b4a68b]">
                                {cat.subtitle}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                  {filteredItems.length === 0 ? (
                    <div className="rounded-xl border border-[#e0b25c]/18 bg-[#1d2721] p-10 text-center text-[12px] text-[#b4a68b]">
                      当前筛选条件下未找到匹配条目，请尝试切换分类或清空检索词。
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredItems.map((item) => {
                        const rec = item.record;
                        const ctMeta = SUTRA_CONTENT_TYPE_META[item.contentType];
                        const isFav = rec ? prefs.favorites.includes(rec.id) : false;
                        const prog = rec ? progressOf(rec.id) : undefined;
                        const parentTitle = item.parentCatalogId
                          ? catalogById.get(item.parentCatalogId)?.title
                          : undefined;
                        const progLabel =
                          rec?.fileKind === "audio" && prog?.audioTimeSec && prog.audioTimeSec > 3
                            ? `听至 ${formatSutraDuration(prog.audioTimeSec)}`
                            : rec?.fileKind === "pdf" && prog?.page
                              ? `第 ${prog.page} 页`
                              : prog?.scrollRatio && prog.scrollRatio > 0.02
                                ? `已读 ${Math.round(prog.scrollRatio * 100)}%`
                                : null;

                        return (
                          <div
                            key={item.key}
                            className="flex flex-col justify-between rounded-xl border border-[#e0b25c]/20 bg-[#1e2822] p-3 transition hover:border-[#e0b25c]/55"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => openItemDetail(item)}
                                  className="cursor-pointer text-left text-[12.5px] font-bold leading-5 text-[#f8ecd2] hover:text-[#e8be68]"
                                >
                                  {renderHighlightedText(item.title, query)}
                                </button>
                                {rec && (
                                  <button
                                    type="button"
                                    onClick={() => toggleSutraFavorite(rec.id)}
                                    className="shrink-0 cursor-pointer p-0.5"
                                    title={isFav ? "取消收藏" : "收藏"}
                                  >
                                    <Bookmark
                                      className={`h-3.5 w-3.5 ${
                                        isFav ? "fill-[#e8be68] text-[#e8be68]" : "text-[#9f937b]"
                                      }`}
                                    />
                                  </button>
                                )}
                              </div>

                              <p className="truncate text-[10px] text-[#c7b898]">
                                {item.dynasty} · {item.authorOrTranslator}
                              </p>

                              <div className="flex flex-wrap gap-1">
                                <span className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${ctMeta.badgeCls}`}>
                                  {ctMeta.label}
                                </span>
                                <span className="rounded bg-[#29362e] px-1.5 py-0.5 text-[9px] text-[#e8be68]">
                                  {item.subSubCategoryId || item.subCategoryId}
                                </span>
                                {item.isExcerpt && (
                                  <span className="rounded bg-[#3c2f1f] px-1.5 py-0.5 text-[9px] text-[#f5d08a]">
                                    单品入口
                                  </span>
                                )}
                                {rec?.fileKind === "audio" && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[#2e4b37] px-1.5 py-0.5 text-[9px] text-[#dff7e4]">
                                    <Headphones className="h-2.5 w-2.5" />
                                    音频
                                  </span>
                                )}
                                {rec?.visibility === "admin-only" && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[#5b241f] px-1.5 py-0.5 text-[9px] text-[#ffdcd6]">
                                    <Lock className="h-2.5 w-2.5" />
                                    内部
                                  </span>
                                )}
                              </div>

                              {parentTitle && (
                                <button
                                  type="button"
                                  onClick={() => openCatalogById(item.parentCatalogId!)}
                                  className="inline-flex cursor-pointer items-center gap-1 text-[9.5px] text-[#dfc078] hover:underline"
                                >
                                  <Link2 className="h-2.5 w-2.5" />
                                  关联原经：{parentTitle}
                                </button>
                              )}

                              <p className="line-clamp-2 text-[10px] leading-4 text-[#b2a489]">
                                {item.matchedIn === "body" && item.matchedPage
                                  ? `[第 ${item.matchedPage} 页] `
                                  : ""}
                                {renderHighlightedText(item.snippet, query)}
                              </p>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between border-t border-[#e0b25c]/12 pt-2">
                              <span className="truncate text-[9.5px] text-[#9f9177]">
                                {progLabel ?? `${shelfLabelOf(item.shelfId)} · ${item.shelfSlotLabel}`}
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openItemDetail(item)}
                                  className="cursor-pointer rounded bg-[#28352d] px-2 py-0.5 text-[10.5px] text-[#e6d7b9] hover:bg-[#35463b]"
                                >
                                  {rec ? "详情" : "档案"}
                                </button>
                                {rec && (
                                  <button
                                    type="button"
                                    onClick={() => startReading(rec, item.matchedPage)}
                                    className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-[#c9953c] px-2 py-0.5 text-[10.5px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
                                  >
                                    {rec.fileKind === "audio" ? "收听" : progLabel ? "续读" : "阅读"}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CATALOG-ONLY DETAIL VIEW (indexed classic pending full-text upload) */}
        {mode === "catalog-detail" && selectedCatalog && (() => {
          const ctMeta = SUTRA_CONTENT_TYPE_META[selectedCatalog.contentType];
          const parentEntry = selectedCatalog.parentCatalogId
            ? catalogById.get(selectedCatalog.parentCatalogId)
            : undefined;
          return (
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mx-auto max-w-3xl space-y-4">
                <div className="rounded-2xl border border-[#e0b25c]/28 bg-[#1e2822] p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[20px] font-bold text-[#f9edd4]">{selectedCatalog.title}</h3>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-medium ${ctMeta.badgeCls}`}>
                      {ctMeta.label}
                    </span>
                    <span className="rounded border border-[#e0b25c]/28 bg-[#28362d] px-2 py-0.5 text-[10px] text-[#e8d5a8]">
                      {selectedCatalog.tradition}
                    </span>
                    {selectedCatalog.isExcerpt && (
                      <span className="rounded bg-[#3c2f1f] px-2 py-0.5 text-[10px] text-[#f5d08a]">
                        单品阅读入口（不重复计为独立经典）
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#d6c8ac]">
                    朝代：{selectedCatalog.dynasty} ｜ 译者 / 著者：{selectedCatalog.authorOrTranslator} ｜ 版本：{selectedCatalog.edition}
                  </p>
                  <p className="text-[12px] text-[#c3b599]">
                    规范分类：{getSubCategoryLabel(selectedCatalog.topCategoryId, selectedCatalog.subCategoryId, selectedCatalog.subSubCategoryId)}
                    <span className="mx-2 opacity-50">|</span>
                    藏经阁位置：{shelfLabelOf(selectedCatalog.shelfId)} · {selectedCatalog.shelfSlotLabel}
                  </p>
                  <p className="text-[12.5px] leading-6 text-[#eee2c8]">{selectedCatalog.summary}</p>

                  {parentEntry && (
                    <button
                      type="button"
                      onClick={() => openCatalogById(parentEntry.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e0b25c]/35 bg-[#253129] px-3 py-1.5 text-[11px] text-[#f2db9f] hover:bg-[#314136]"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      查看关联原经：{parentEntry.title}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
                    {selectedCatalog.sectTags.map((st) => (
                      <span key={st} className="rounded bg-[#26352b] px-2 py-0.5 text-[#d7eadc]">
                        宗派：{st}
                      </span>
                    ))}
                    {selectedCatalog.deityTags.map((dt) => (
                      <span key={dt} className="rounded bg-[#342a20] px-2 py-0.5 text-[#f2d6a0]">
                        圣尊：{dt}
                      </span>
                    ))}
                    {selectedCatalog.practiceTags.map((pt) => (
                      <span key={pt} className="rounded bg-[#262f3b] px-2 py-0.5 text-[#cde2f7]">
                        修学：{pt}
                      </span>
                    ))}
                  </div>

                  <div className="rounded-lg border border-[#e0b25c]/18 bg-[#151c18] p-3 text-[11px] text-[#b8aa8f]">
                    <div>来源与版权标注：{selectedCatalog.sourceNote}</div>
                    <div className="mt-1">
                      当前状态：已纳入规范目录索引，暂未上传全文 PDF / TXT 或诵读音频。
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#c9953c] px-4 py-2 text-[12px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      前往「经书管理」上传此典籍全文或音频
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* FULL RECORD DETAIL VIEW */}
        {mode === "detail" && selected && (() => {
          const pal = paletteOf(selected.coverPaletteId);
          const isFav = prefs.favorites.includes(selected.id);
          const prog = progressOf(selected.id);
          const ct = selected.contentType ?? "经典";
          const ctMeta = SUTRA_CONTENT_TYPE_META[ct];
          const parentEntry = selected.parentCatalogId
            ? catalogById.get(selected.parentCatalogId)
            : undefined;
          return (
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mx-auto max-w-3xl space-y-5">
                <div className="flex flex-col gap-5 sm:flex-row">
                  <div
                    className="h-52 w-36 shrink-0 overflow-hidden rounded-xl border border-[#e0b25c]/45 shadow-lg"
                    style={{ backgroundColor: pal.bg }}
                  >
                    {selected.coverImageDataUrl ? (
                      <img
                        src={selected.coverImageDataUrl}
                        alt={selected.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                        <span
                          className="text-[16px] font-bold leading-6 tracking-[0.08em]"
                          style={{ color: pal.accent }}
                        >
                          {selected.title}
                        </span>
                        <span className="mt-2 text-[10px] text-white/75">{selected.edition}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[20px] font-bold text-[#f9edd4]">{selected.title}</h3>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-medium ${ctMeta.badgeCls}`}>
                        {ctMeta.label}
                      </span>
                      <span className="rounded bg-[#253129] px-2 py-0.5 text-[10px] text-[#d5c7ab]">
                        {selected.fileKind.toUpperCase()} · v{selected.activeVersion}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#d1c3a5]">
                      {selected.dynasty ? `${selected.dynasty} · ` : ""}作者 / 译者：{selected.authorOrTranslator} ｜ 译本：{selected.edition}
                    </p>
                    <p className="text-[12px] text-[#c0b193]">
                      藏经阁位置：{shelfLabelOf(selected.shelfId)} · {selected.shelfSlotLabel}
                      {selected.topCategoryId && (
                        <span className="ml-2 text-[11px] text-[#a99a7e]">
                          （{getSubCategoryLabel(selected.topCategoryId, selected.subCategoryId, selected.subSubCategoryId)}）
                        </span>
                      )}
                    </p>
                    <p className="text-[12px] leading-6 text-[#e5d9bf]">{selected.summary}</p>

                    {parentEntry && (
                      <button
                        type="button"
                        onClick={() => openCatalogById(parentEntry.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e0b25c]/30 bg-[#243028] px-2.5 py-1 text-[11px] text-[#f2db9f] hover:bg-[#314136]"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        关联原经：{parentEntry.title}（独立阅读入口，不重复计数）
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${
                          selected.integrityStatus === "ok"
                            ? "bg-[#264230] text-[#d8f3dd]"
                            : "bg-[#6b4f1d] text-[#fce7b2]"
                        }`}
                      >
                        {selected.integrityStatus === "ok" ? (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {selected.integrityNote}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3">
                      <button
                        type="button"
                        onClick={() => startReading(selected)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#c9953c] px-5 py-2 text-[13px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
                      >
                        {selected.fileKind === "audio" ? (
                          <Headphones className="h-4 w-4" />
                        ) : (
                          <BookOpen className="h-4 w-4" />
                        )}
                        {selected.fileKind === "audio"
                          ? prog?.audioTimeSec && prog.audioTimeSec > 3
                            ? `继续收听（${formatSutraDuration(prog.audioTimeSec)}）`
                            : "开始收听"
                          : selected.fileKind === "pdf" && prog?.page
                            ? `继续阅读（第 ${prog.page} 页）`
                            : prog?.scrollRatio && prog.scrollRatio > 0.02
                              ? `继续阅读（${Math.round(prog.scrollRatio * 100)}%）`
                              : "开始阅读"}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSutraFavorite(selected.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e0b25c]/35 bg-[#243028] px-3.5 py-2 text-[12px] text-[#f0e0be] hover:bg-[#314036]"
                      >
                        <Bookmark
                          className={`h-4 w-4 ${isFav ? "fill-[#e8be68] text-[#e8be68]" : ""}`}
                        />
                        {isFav ? "已收藏" : "收藏经书"}
                      </button>
                    </div>
                  </div>
                </div>

                {selected.toc.length > 0 && (
                  <div className="rounded-xl border border-[#e0b25c]/20 bg-[#1e2822] p-4">
                    <h4 className="mb-2 text-[13px] font-semibold text-[#f3e4c3]">经书目录</h4>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {selected.toc.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => startReading(selected, item.targetPage)}
                          className="flex cursor-pointer items-center justify-between rounded-md bg-[#26322b] px-3 py-1.5 text-left text-[11px] text-[#dfd1b5] hover:bg-[#324138]"
                        >
                          <span className="truncate">{item.title}</span>
                          {item.targetPage && (
                            <span className="ml-2 shrink-0 text-[10px] text-[#e8be68]">
                              P{item.targetPage}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[#e0b25c]/20 bg-[#1e2822] p-4">
                  <h4 className="mb-2 text-[13px] font-semibold text-[#f3e4c3]">
                    版本与来源（共 {selected.versions.length} 版）
                  </h4>
                  {selected.sourceNote && (
                    <p className="mb-2 text-[10.5px] text-[#b8aa8f]">来源说明：{selected.sourceNote}</p>
                  )}
                  <div className="space-y-1.5">
                    {[...selected.versions].reverse().map((v) => (
                      <div
                        key={v.version}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#26322b] px-3 py-2 text-[11px]"
                      >
                        <div className="space-y-0.5">
                          <span className="font-semibold text-[#e8be68]">v{v.version}</span>{" "}
                          <span>{v.fileName}</span>
                          {v.version === selected.activeVersion && (
                            <span className="ml-1.5 rounded bg-[#3f6a4d] px-1.5 py-0.5 text-[9px] text-white">
                              当前版本
                            </span>
                          )}
                          <div className="text-[10px] text-[#a99b82]">
                            {formatSutraSize(v.fileSizeBytes)} · SHA-256: {v.sha256Hex.slice(0, 14)}…
                          </div>
                        </div>
                        <span className="text-[10px] text-[#a99b82]">
                          {new Date(v.uploadedAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* READER VIEW */}
        {mode === "read" && selected && (
          <div className="flex flex-1 flex-col overflow-hidden">
            {selected.fileKind === "audio" ? (
              <div className="flex flex-1 flex-col overflow-y-auto bg-[#151c18] p-5 sm:p-8">
                <audio
                  ref={audioRef}
                  src={audioSrc ?? undefined}
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    if (Number.isFinite(el.duration)) setAudioDuration(el.duration);
                    const saved = prefs.progressById[selected.id]?.audioTimeSec;
                    if (saved && saved > 3 && el.duration > saved + 2) {
                      el.currentTime = saved;
                      setAudioTime(saved);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    setAudioTime(t);
                    const now = Date.now();
                    if (now - audioLastSavedRef.current > 4000) {
                      audioLastSavedRef.current = now;
                      saveSutraReadingProgress({
                        sutraId: selected.id,
                        audioTimeSec: t,
                        updatedAt: now,
                      });
                    }
                  }}
                  onPlay={() => setAudioPlaying(true)}
                  onPause={() => {
                    setAudioPlaying(false);
                    if (audioRef.current) {
                      saveSutraReadingProgress({
                        sutraId: selected.id,
                        audioTimeSec: audioRef.current.currentTime,
                        updatedAt: Date.now(),
                      });
                    }
                  }}
                  onEnded={() => {
                    setAudioPlaying(false);
                    if (!audioLoop) {
                      saveSutraReadingProgress({
                        sutraId: selected.id,
                        audioTimeSec: 0,
                        updatedAt: Date.now(),
                      });
                    }
                  }}
                  onError={() => {
                    setAudioPlaying(false);
                    setAudioError("音频无法播放，请确认文件完整或链接可访问。");
                  }}
                />

                <div className="mx-auto w-full max-w-2xl space-y-5">
                  <div className="space-y-4 rounded-2xl border border-[#e0b25c]/30 bg-[#1e2822] p-5 shadow-xl sm:p-6">
                    <div className="flex flex-col items-center gap-4 sm:flex-row">
                      <div
                        className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#e0b25c]/45 shadow-lg"
                        style={{ backgroundColor: paletteOf(selected.coverPaletteId).bg }}
                      >
                        {selected.coverImageDataUrl ? (
                          <img
                            src={selected.coverImageDataUrl}
                            alt={selected.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Headphones
                            className="h-12 w-12"
                            style={{ color: paletteOf(selected.coverPaletteId).accent }}
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1 text-center sm:text-left">
                        <span className="inline-flex items-center gap-1 rounded bg-[#2e4b37] px-2 py-0.5 text-[10px] text-[#e0f8e5]">
                          <Headphones className="h-3 w-3" />
                          音频经书
                        </span>
                        <h3 className="text-[18px] font-bold text-[#f9edd4]">{selected.title}</h3>
                        <p className="text-[12px] text-[#cbbca0]">
                          {selected.authorOrTranslator}
                          {selected.narrator ? ` · 诵读：${selected.narrator}` : ""}
                        </p>
                        <p className="text-[11px] text-[#a99b82]">{selected.summary}</p>
                      </div>
                    </div>

                    {audioLoading ? (
                      <div className="rounded-lg bg-[#141c17] px-4 py-3 text-center text-[12px] text-[#cbbca0]">
                        正在载入音频经书…
                      </div>
                    ) : audioError ? (
                      <div className="rounded-lg border border-[#ef4444]/40 bg-[#4b1f1c] px-4 py-3 text-center text-[12px] text-[#ffdcd6]">
                        {audioError}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <input
                            type="range"
                            min={0}
                            max={Math.max(1, audioDuration || selected.audioDurationSec || 1)}
                            step={0.1}
                            value={Math.min(
                              audioTime,
                              Math.max(1, audioDuration || selected.audioDurationSec || 1),
                            )}
                            onChange={(e) => {
                              const nextT = Number(e.target.value);
                              setAudioTime(nextT);
                              if (audioRef.current) audioRef.current.currentTime = nextT;
                            }}
                            className="w-full cursor-pointer accent-[#c9953c]"
                            aria-label="播放进度"
                          />
                          <div className="flex justify-between text-[11px] text-[#c7b898]">
                            <span>{formatSutraDuration(audioTime)}</span>
                            <span>{formatSutraDuration(audioDuration || selected.audioDurationSec)}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const el = audioRef.current;
                                if (!el || !audioSrc) return;
                                if (el.paused) {
                                  void el.play().catch(() => {
                                    setAudioError("浏览器阻止了自动播放，请再次点击播放。");
                                  });
                                } else {
                                  el.pause();
                                }
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#c9953c] px-5 py-2 text-[13px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
                            >
                              {audioPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                              {audioPlaying ? "暂停" : "播放"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setAudioLoop((v) => !v)}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] ${
                                audioLoop
                                  ? "bg-[#3f6a4d] text-[#eef7ef]"
                                  : "bg-[#26312a] text-[#d6c8ac] hover:bg-[#314036]"
                              }`}
                            >
                              <Repeat className="h-3.5 w-3.5" />
                              {audioLoop ? "循环中" : "循环"}
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={audioRate}
                              onChange={(e) => setAudioRate(Number(e.target.value))}
                              className="rounded-lg border border-[#e0b25c]/30 bg-[#121814] px-2 py-1.5 text-[11px] text-[#f2e2bf]"
                              aria-label="倍速"
                            >
                              {[0.75, 1, 1.25, 1.5].map((r) => (
                                <option key={r} value={r}>
                                  {r}x 倍速
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setAudioMuted((v) => !v)}
                              className="cursor-pointer rounded-lg bg-[#26312a] p-1.5 text-[#e5d7bb] hover:bg-[#324037]"
                              aria-label={audioMuted ? "取消静音" : "静音"}
                            >
                              {audioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                            </button>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={audioMuted ? 0 : Math.round(audioVolume * 100)}
                              onChange={(e) => {
                                const v = Number(e.target.value) / 100;
                                setAudioVolume(v);
                                if (v > 0 && audioMuted) setAudioMuted(false);
                              }}
                              className="w-20 cursor-pointer accent-[#c9953c]"
                              aria-label="音量"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {selected.fullText.trim() && (
                    <div className="space-y-3 rounded-2xl border border-[#e0b25c]/20 bg-[#1b241f] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-[13px] font-semibold text-[#f3e4c3]">经文对照</h4>
                        <input
                          value={readerSearch}
                          onChange={(e) => setReaderSearch(e.target.value)}
                          placeholder="在经文中检索…"
                          className="w-40 rounded border border-[#e0b25c]/25 bg-[#121814] px-2.5 py-1 text-[11px] text-[#f5e8cc]"
                        />
                      </div>
                      <div
                        className="whitespace-pre-wrap text-[15px] leading-8 tracking-[0.03em] text-[#e7dbc2]"
                        style={{ fontFamily: FONT_CSS_MAP[prefs.defaultFontFamily].family }}
                      >
                        {renderHighlightedText(selected.fullText, readerSearch)}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0b25c]/20 bg-[#1c2620] px-4 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selected.toc.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowToc((v) => !v)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#27342b] px-2 py-1 text-[#eadbc0] hover:bg-[#334438]"
                      >
                        <List className="h-3.5 w-3.5" />
                        目录
                      </button>
                    )}

                    {selected.fileKind === "pdf" ? (
                      <>
                        <button
                          type="button"
                          disabled={pdfPage <= 1}
                          onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                          className="cursor-pointer rounded bg-[#27342b] px-2 py-1 disabled:opacity-40"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const n = parseInt(pdfJumpInput, 10);
                            if (!Number.isNaN(n)) {
                              setPdfPage(Math.max(1, Math.min(pdfPageCount || 1, n)));
                            }
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            value={pdfJumpInput}
                            onChange={(e) => setPdfJumpInput(e.target.value)}
                            className="w-12 rounded border border-[#e0b25c]/30 bg-[#121814] px-1.5 py-0.5 text-center text-[11px]"
                            aria-label="跳转页码"
                          />
                          <span className="text-[#bfb195]">/ {pdfPageCount || "-"} 页</span>
                        </form>
                        <button
                          type="button"
                          disabled={pdfPage >= pdfPageCount}
                          onClick={() => setPdfPage((p) => Math.min(pdfPageCount, p + 1))}
                          className="cursor-pointer rounded bg-[#27342b] px-2 py-1 disabled:opacity-40"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdfZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                          className="cursor-pointer rounded bg-[#27342b] p-1"
                          title="缩小"
                        >
                          <ZoomOut className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-11 text-center text-[#e8be68]">
                          {Math.round(pdfZoom * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => setPdfZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                          className="cursor-pointer rounded bg-[#27342b] p-1"
                          title="放大"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdfZoom(1.15)}
                          className="cursor-pointer rounded bg-[#27342b] p-1"
                          title="重置缩放"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <select
                          value={prefs.defaultFontFamily}
                          onChange={(e) =>
                            saveSutraPrefs({ defaultFontFamily: e.target.value as SutraReaderFont })
                          }
                          className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px]"
                          aria-label="字体"
                        >
                          {Object.entries(FONT_CSS_MAP).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            saveSutraPrefs({ defaultFontSize: Math.max(14, prefs.defaultFontSize - 1) })
                          }
                          className="cursor-pointer rounded bg-[#27342b] px-2 py-1"
                        >
                          A-
                        </button>
                        <span className="text-[#e8be68]">{prefs.defaultFontSize}px</span>
                        <button
                          type="button"
                          onClick={() =>
                            saveSutraPrefs({ defaultFontSize: Math.min(30, prefs.defaultFontSize + 1) })
                          }
                          className="cursor-pointer rounded bg-[#27342b] px-2 py-1"
                        >
                          A+
                        </button>
                        <select
                          value={prefs.defaultLineHeight}
                          onChange={(e) =>
                            saveSutraPrefs({ defaultLineHeight: Number(e.target.value) })
                          }
                          className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px]"
                          aria-label="行距"
                        >
                          {[1.5, 1.75, 1.95, 2.2, 2.5].map((lh) => (
                            <option key={lh} value={lh}>
                              行距 {lh}
                            </option>
                          ))}
                        </select>
                        <select
                          value={prefs.readerTheme}
                          onChange={(e) =>
                            saveSutraPrefs({
                              readerTheme: e.target.value as SutraUserPrefs["readerTheme"],
                            })
                          }
                          className="rounded border border-[#e0b25c]/30 bg-[#121814] px-2 py-1 text-[11px]"
                          aria-label="纸张底色"
                        >
                          <option value="paper">宣纸</option>
                          <option value="warm">暖褐</option>
                          <option value="night">夜读</option>
                        </select>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#a89b80]" />
                      <input
                        value={readerSearch}
                        onChange={(e) => setReaderSearch(e.target.value)}
                        placeholder="书内搜索…"
                        className="w-36 rounded border border-[#e0b25c]/28 bg-[#121814] py-1 pl-6 pr-2 text-[11px]"
                      />
                    </div>
                    {selected.fileKind === "pdf" && pdfSearchMatches.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#e8be68]">
                          命中 {pdfSearchMatches.length} 页：
                        </span>
                        {pdfSearchMatches.slice(0, 4).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPdfPage(p)}
                            className="cursor-pointer rounded bg-[#c9953c] px-1.5 py-0.5 text-[10px] font-semibold text-[#171f1a]"
                          >
                            P{p}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="relative flex flex-1 overflow-hidden">
                  {showToc && (
                    <div className="w-56 shrink-0 space-y-1 overflow-y-auto border-r border-[#e0b25c]/20 bg-[#1a241e] p-3">
                      <div className="mb-1.5 text-[11px] font-semibold text-[#e8be68]">目录导航</div>
                      {selected.toc.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (selected.fileKind === "pdf" && item.targetPage) {
                              setPdfPage(item.targetPage);
                            } else if (selected.fileKind === "txt" && txtScrollRef.current) {
                              const total = Math.max(1, selected.fullText.length);
                              const ratio = (item.charOffset ?? 0) / total;
                              txtScrollRef.current.scrollTop =
                                txtScrollRef.current.scrollHeight * ratio;
                            }
                            setShowToc(false);
                          }}
                          className="block w-full cursor-pointer truncate rounded px-2 py-1.5 text-left text-[11px] text-[#dfd1b5] hover:bg-[#2a382f]"
                        >
                          {item.title}
                        </button>
                      ))}
                    </div>
                  )}

                  {selected.fileKind === "pdf" ? (
                    <div className="flex-1 overflow-auto bg-[#2a2f2c] p-4 text-center">
                      {selected.ocrStatus === "needed" && (
                        <div className="mx-auto mb-3 max-w-2xl rounded-lg border border-[#e0b25c]/45 bg-[#3c2f17] px-3 py-2 text-[11px] text-[#fce7b2]">
                          检测到此 PDF 为扫描版且暂无文字层。如需正文搜索，请在「经书管理 → OCR 校录」中补充文字识别内容。
                        </div>
                      )}
                      {pdfLoading ? (
                        <div className="py-20 text-[13px] text-[#d6c9ae]">正在安全解析 PDF 页面…</div>
                      ) : pdfError ? (
                        <div className="mx-auto mt-10 max-w-md rounded-xl border border-[#ef4444]/40 bg-[#4b1f1c] p-4 text-[12px] text-[#ffdcd6]">
                          {pdfError}
                        </div>
                      ) : (
                        <canvas
                          ref={canvasRef}
                          className="mx-auto rounded bg-white shadow-2xl"
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      ref={txtScrollRef}
                      onScroll={handleTxtScroll}
                      className={`flex-1 overflow-y-auto px-6 py-8 sm:px-14 ${readerThemeCls}`}
                    >
                      <div
                        ref={txtContentRef}
                        className="mx-auto max-w-3xl whitespace-pre-wrap tracking-[0.03em]"
                        style={{
                          fontFamily: FONT_CSS_MAP[prefs.defaultFontFamily].family,
                          fontSize: `${prefs.defaultFontSize}px`,
                          lineHeight: prefs.defaultLineHeight,
                        }}
                      >
                        {renderHighlightedText(selected.fullText, readerSearch)}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
