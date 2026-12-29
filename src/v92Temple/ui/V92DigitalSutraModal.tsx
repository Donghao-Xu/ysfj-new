import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Lock,
  Pause,
  Play,
  Repeat,
  Search,
  Settings2,
  ShieldCheck,
  AlertTriangle,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  List,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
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
  getSutraCategoryMeta,
  SUTRA_CATEGORY_GROUPS,
  SUTRA_CATEGORY_META,
  SUTRA_COVER_PALETTES,
  SUTRA_SHELVES,
  type DigitalSutraRecord,
  type SutraCategory,
  type SutraReaderFont,
  type SutraShelfId,
  type SutraUserPrefs,
} from "../sutra/v92SutraTypes";

interface V92DigitalSutraModalProps {
  open: boolean;
  onClose: () => void;
  initialShelfId?: SutraShelfId | "all";
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

type ModalMode = "browse" | "detail" | "read";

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
  const [shelfFilter, setShelfFilter] = useState<"all" | "favorites" | SutraShelfId>(initialShelfId);
  const [mediaFilter, setMediaFilter] = useState<"all" | "text" | "audio">("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | SutraCategory>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
      setMediaFilter("all");
      setCategoryFilter("all");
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

  const filteredHits = useMemo(() => {
    let base = visibleSutras;
    if (shelfFilter === "favorites") {
      base = base.filter((s) => prefs.favorites.includes(s.id));
    } else if (shelfFilter !== "all") {
      base = base.filter((s) => s.shelfId === shelfFilter);
    }
    if (mediaFilter === "audio") {
      base = base.filter((s) => s.fileKind === "audio");
    } else if (mediaFilter === "text") {
      base = base.filter((s) => s.fileKind !== "audio");
    }
    if (categoryFilter !== "all") {
      base = base.filter((s) => s.category === categoryFilter);
    }
    return searchSutras(base, query);
  }, [visibleSutras, shelfFilter, mediaFilter, categoryFilter, prefs.favorites, query]);

  // Load audio sutra source (IndexedDB blob or safe URL) when entering reader mode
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

  // Render active PDF page onto <canvas> safely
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

  // Persist PDF reading progress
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

  // Restore TXT scroll progress when opening reader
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

  // Reset PDF doc on close
  if (!open) return null;

  const openDetail = (sutra: DigitalSutraRecord) => {
    setSelectedId(sutra.id);
    setMode("detail");
    setShowToc(false);
    setReaderSearch("");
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#e0b25c]/40 bg-[#171f1a] text-[#f2e6ce] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0b25c]/22 bg-[#1c2620] px-4 py-3">
          <div className="flex items-center gap-2.5">
            {mode !== "browse" && (
              <button
                type="button"
                onClick={() => setMode(mode === "read" ? "detail" : "browse")}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#28352c] px-2 py-1 text-[11px] text-[#e8d9be] hover:bg-[#34453a]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                返回
              </button>
            )}
            <BookOpen className="h-4.5 w-4.5 text-[#e0b25c]" />
            <div>
              <h2 className="text-[14px] font-bold tracking-[0.06em] text-[#f9edd4]">
                {mode === "read" && selected
                  ? selected.fileKind === "audio"
                    ? `正在收听 · ${selected.title}`
                    : `正在阅读 · ${selected.title}`
                  : "数字藏经阁"}
              </h2>
              <p className="text-[10px] text-[#b5a78b]">
                {mode === "read" && selected
                  ? `${selected.authorOrTranslator}${selected.narrator ? ` · 诵读：${selected.narrator}` : ""} · ${shelfLabelOf(selected.shelfId)} · ${selected.shelfSlotLabel}`
                  : "支持文字经书（PDF / TXT）与音频经书收听 · 正文检索 · 收藏与续读续听"}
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
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Search & Shelf Tabs */}
            <div className="space-y-2.5 border-b border-[#e0b25c]/16 px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a89b80]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索经书名称、译者、分类或正文内容（含 OCR 识别文本）…"
                  className="w-full rounded-lg border border-[#e0b25c]/28 bg-[#121814] py-2 pl-9 pr-3 text-[12px] text-[#f5e8cc] placeholder:text-[#7f7460]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all" as const, label: `全部藏经 (${visibleSutras.length})` },
                  { id: "favorites" as const, label: `我的收藏 (${prefs.favorites.length})` },
                  ...SUTRA_SHELVES.map((s) => ({
                    id: s.id,
                    label: `${s.label} · ${s.subtitle}`,
                  })),
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setShelfFilter(tab.id)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] transition ${
                      shelfFilter === tab.id
                        ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                        : "bg-[#243028] text-[#d6c8ac] hover:bg-[#304035]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <div className="flex items-center gap-1 rounded-lg bg-[#141c17] p-0.5 border border-[#e0b25c]/20">
                  {[
                    { id: "all" as const, label: "全部" },
                    { id: "text" as const, label: "文字" },
                    { id: "audio" as const, label: `音频(${visibleSutras.filter((s) => s.fileKind === "audio").length})` },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMediaFilter(m.id)}
                      className={`cursor-pointer rounded px-2 py-0.5 text-[10px] transition ${
                        mediaFilter === m.id
                          ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                          : "text-[#cbbca0] hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as "all" | SutraCategory)}
                  aria-label="按大藏经部类筛选"
                  className="ml-auto cursor-pointer rounded-lg border border-[#e0b25c]/30 bg-[#18201b] px-2.5 py-1 text-[11px] text-[#f2e2bf] outline-none focus:border-[#e6be6a]"
                >
                  <option value="all">全部部类（16 类）</option>
                  {SUTRA_CATEGORY_GROUPS.map((group) => (
                    <optgroup key={group} label={`── ${group} ──`}>
                      {SUTRA_CATEGORY_META.filter((m) => m.group === group).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              {categoryFilter !== "all" && (
                <div className="rounded-lg bg-[#1d2721] px-3 py-1.5 text-[10px] text-[#d5c6a6]">
                  当前部类：{getSutraCategoryMeta(categoryFilter).group} · {categoryFilter} —{" "}
                  {getSutraCategoryMeta(categoryFilter).examples}
                </div>
              )}
            </div>

            {/* Sutra Cards Grid */}
            <div className="flex-1 overflow-y-auto p-4">
              {filteredHits.length === 0 ? (
                <div className="rounded-xl border border-[#e0b25c]/18 bg-[#1d2721] p-10 text-center text-[12px] text-[#b4a68b]">
                  未找到匹配的经书，请更换关键词或切换书架查看。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredHits.map(({ sutra, matchedIn, snippet, matchedPage }) => {
                    const pal = paletteOf(sutra.coverPaletteId);
                    const isFav = prefs.favorites.includes(sutra.id);
                    const prog = progressOf(sutra.id);
                    const progLabel =
                      sutra.fileKind === "audio" && prog?.audioTimeSec && prog.audioTimeSec > 3
                        ? `上次听至 ${formatSutraDuration(prog.audioTimeSec)}`
                        : sutra.fileKind === "pdf" && prog?.page
                          ? `上次读至第 ${prog.page} 页`
                          : prog?.scrollRatio && prog.scrollRatio > 0.02
                            ? `已读 ${Math.round(prog.scrollRatio * 100)}%`
                            : null;

                    return (
                      <div
                        key={sutra.id}
                        className="flex flex-col justify-between rounded-xl border border-[#e0b25c]/22 bg-[#1e2822] p-3.5 transition hover:border-[#e0b25c]/55"
                      >
                        <div className="flex gap-3">
                          {/* Cover */}
                          <button
                            type="button"
                            onClick={() => openDetail(sutra)}
                            className="relative h-28 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#e0b25c]/40 shadow-md"
                            style={{ backgroundColor: pal.bg }}
                          >
                            {sutra.coverImageDataUrl ? (
                              <img
                                src={sutra.coverImageDataUrl}
                                alt={sutra.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center p-1.5 text-center">
                                <span
                                  className="text-[11px] font-bold leading-4 tracking-[0.06em]"
                                  style={{ color: pal.accent }}
                                >
                                  {sutra.title.slice(0, 8)}
                                </span>
                                <span className="mt-1 inline-flex items-center gap-0.5 text-[9px] text-white/80">
                                  {sutra.fileKind === "audio" && <Headphones className="h-2.5 w-2.5" />}
                                  {sutra.fileKind === "audio" ? "音频" : sutra.fileKind.toUpperCase()}
                                </span>
                              </div>
                            )}
                          </button>

                          {/* Meta */}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => openDetail(sutra)}
                                className="cursor-pointer truncate text-left text-[13px] font-bold text-[#f8ecd2] hover:text-[#e8be68]"
                              >
                                {renderHighlightedText(sutra.title, query)}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSutraFavorite(sutra.id)}
                                className="cursor-pointer p-0.5"
                                title={isFav ? "取消收藏" : "收藏经书"}
                              >
                                <Bookmark
                                  className={`h-3.5 w-3.5 ${
                                    isFav ? "fill-[#e8be68] text-[#e8be68]" : "text-[#9f937b]"
                                  }`}
                                />
                              </button>
                            </div>
                            <p className="truncate text-[10px] text-[#c7b898]">
                              {sutra.authorOrTranslator} · {sutra.edition}
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {sutra.fileKind === "audio" && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#2e4b37] px-1.5 py-0.5 text-[9px] text-[#dff7e4]">
                                  <Headphones className="h-2.5 w-2.5" />
                                  音频{sutra.audioDurationSec ? ` · ${formatSutraDuration(sutra.audioDurationSec)}` : ""}
                                </span>
                              )}
                              <span className="rounded bg-[#29362e] px-1.5 py-0.5 text-[9px] text-[#e8be68]">
                                {sutra.category}
                              </span>
                              <span className="rounded bg-[#26312a] px-1.5 py-0.5 text-[9px] text-[#cbbca0]">
                                {shelfLabelOf(sutra.shelfId)} · {sutra.shelfSlotLabel}
                              </span>
                              {sutra.visibility === "admin-only" && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#5b241f] px-1.5 py-0.5 text-[9px] text-[#ffdcd6]">
                                  <Lock className="h-2.5 w-2.5" />
                                  仅管理员
                                </span>
                              )}
                              {sutra.ocrStatus === "needed" && (
                                <span className="rounded bg-[#6b4f1d] px-1.5 py-0.5 text-[9px] text-[#fce7b2]">
                                  扫描版·待OCR
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 text-[10px] leading-4 text-[#afa186]">
                              {matchedIn === "body" && matchedPage ? `[第 ${matchedPage} 页] ` : ""}
                              {renderHighlightedText(snippet, query)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-[#e0b25c]/14 pt-2.5">
                          <span className="text-[10px] text-[#a99b82]">
                            {progLabel ?? `v${sutra.activeVersion} · ${sutra.fileKind.toUpperCase()}`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDetail(sutra)}
                              className="cursor-pointer rounded bg-[#28352d] px-2.5 py-1 text-[11px] text-[#e6d7b9] hover:bg-[#35463b]"
                            >
                              详情
                            </button>
                            <button
                              type="button"
                              onClick={() => startReading(sutra, matchedPage)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#c9953c] px-2.5 py-1 text-[11px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
                            >
                              {sutra.fileKind === "audio" && <Headphones className="h-3 w-3" />}
                              {sutra.fileKind === "audio"
                                ? progLabel
                                  ? "继续收听"
                                  : "收听"
                                : progLabel
                                  ? "继续阅读"
                                  : "阅读"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* DETAIL VIEW */}
        {mode === "detail" && selected && (() => {
          const pal = paletteOf(selected.coverPaletteId);
          const isFav = prefs.favorites.includes(selected.id);
          const prog = progressOf(selected.id);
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
                      <span className="rounded bg-[#2d3d33] px-2 py-0.5 text-[10px] text-[#e8be68]">
                        {selected.category}
                      </span>
                      <span className="rounded bg-[#253129] px-2 py-0.5 text-[10px] text-[#d5c7ab]">
                        {selected.fileKind.toUpperCase()} · v{selected.activeVersion}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#d1c3a5]">
                      作者 / 译者：{selected.authorOrTranslator} ｜ 译本：{selected.edition}
                    </p>
                    <p className="text-[12px] text-[#c0b193]">
                      藏经阁位置：{shelfLabelOf(selected.shelfId)} · {selected.shelfSlotLabel}
                      <span className="ml-2 text-[11px] text-[#a99a7e]">
                        （{getSutraCategoryMeta(selected.category).group} · {getSutraCategoryMeta(selected.category).examples}）
                      </span>
                    </p>
                    <p className="text-[12px] leading-6 text-[#e5d9bf]">{selected.summary}</p>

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

                {/* TOC */}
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

                {/* Version History */}
                <div className="rounded-xl border border-[#e0b25c]/20 bg-[#1e2822] p-4">
                  <h4 className="mb-2 text-[13px] font-semibold text-[#f3e4c3]">
                    版本记录（共 {selected.versions.length} 版）
                  </h4>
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
                  <div className="rounded-2xl border border-[#e0b25c]/30 bg-[#1e2822] p-5 sm:p-6 shadow-xl space-y-4">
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
                      <div className="min-w-0 flex-1 text-center sm:text-left space-y-1">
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
                        {/* Seek bar */}
                        <div className="space-y-1">
                          <input
                            type="range"
                            min={0}
                            max={Math.max(1, audioDuration || selected.audioDurationSec || 1)}
                            step={0.1}
                            value={Math.min(audioTime, Math.max(1, audioDuration || selected.audioDurationSec || 1))}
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

                        {/* Playback controls */}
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
                              title="单曲循环"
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
                    <div className="rounded-2xl border border-[#e0b25c]/20 bg-[#1b241f] p-5 space-y-3">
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
            {/* Reader Toolbar */}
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

              {/* In-book search */}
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

            {/* Body with optional TOC sidebar */}
            <div className="relative flex flex-1 overflow-hidden">
              {showToc && (
                <div className="w-56 shrink-0 overflow-y-auto border-r border-[#e0b25c]/20 bg-[#1a241e] p-3 space-y-1">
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
