import { BookOpen, CheckCircle2, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  V80_SUTRA_CATALOG,
  V80_SUTRA_CATEGORIES,
  V80_SUTRA_COLLECTION_NOTICE,
  type V80SutraCategory,
} from "@/v80Sutra/v80SutraCatalog";

const PROGRESS_STORAGE_KEY = "v80_sutra_progress_v1";

type SavedSutraProgress = {
  sutraId: string;
  chapterId: string;
  readChapterIds: string[];
  fontSize: "sm" | "md" | "lg";
};

function loadProgress(): SavedSutraProgress {
  if (typeof window === "undefined") {
    return {
      sutraId: V80_SUTRA_CATALOG[0].id,
      chapterId: V80_SUTRA_CATALOG[0].chapters[0].id,
      readChapterIds: [],
      fontSize: "md",
    };
  }
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) throw new Error("empty");
    const parsed = JSON.parse(raw) as Partial<SavedSutraProgress>;
    return {
      sutraId: parsed.sutraId ?? V80_SUTRA_CATALOG[0].id,
      chapterId: parsed.chapterId ?? V80_SUTRA_CATALOG[0].chapters[0].id,
      readChapterIds: Array.isArray(parsed.readChapterIds) ? parsed.readChapterIds : [],
      fontSize: parsed.fontSize === "sm" || parsed.fontSize === "lg" ? parsed.fontSize : "md",
    };
  } catch {
    return {
      sutraId: V80_SUTRA_CATALOG[0].id,
      chapterId: V80_SUTRA_CATALOG[0].chapters[0].id,
      readChapterIds: [],
      fontSize: "md",
    };
  }
}

type Props = {
  open: boolean;
  onClose: () => void;
};

export function V80SutraReaderModal({ open, onClose }: Props) {
  const [progress, setProgress] = useState<SavedSutraProgress>(loadProgress);
  const [activeCategory, setActiveCategory] = useState<"全部" | V80SutraCategory>("全部");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    try {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota errors
    }
  }, [progress]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return V80_SUTRA_CATALOG.filter((s) => {
      if (activeCategory !== "全部" && s.category !== activeCategory) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.chapters.some(
          (ch) =>
            ch.title.toLowerCase().includes(q) ||
            ch.paragraphs.some((p) => p.toLowerCase().includes(q)),
        )
      );
    });
  }, [activeCategory, searchQuery]);

  const activeSutra =
    V80_SUTRA_CATALOG.find((s) => s.id === progress.sutraId) ?? V80_SUTRA_CATALOG[0];
  const activeChapter =
    activeSutra.chapters.find((c) => c.id === progress.chapterId) ??
    activeSutra.chapters[0];

  if (!open) return null;

  const isRead = progress.readChapterIds.includes(activeChapter.id);
  const textSizeClass =
    progress.fontSize === "sm"
      ? "text-xs leading-7"
      : progress.fontSize === "lg"
        ? "text-base leading-9"
        : "text-sm leading-8";

  const selectSutra = (sutraId: string) => {
    const target = V80_SUTRA_CATALOG.find((s) => s.id === sutraId);
    if (!target) return;
    setProgress((prev) => ({
      ...prev,
      sutraId: target.id,
      chapterId: target.chapters[0].id,
    }));
  };

  const toggleChapterRead = () => {
    setProgress((prev) => {
      const exists = prev.readChapterIds.includes(activeChapter.id);
      return {
        ...prev,
        readChapterIds: exists
          ? prev.readChapterIds.filter((id) => id !== activeChapter.id)
          : [...prev.readChapterIds, activeChapter.id],
      };
    });
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex h-[86vh] w-full max-w-5xl flex-col border border-[#d5b372]/50 bg-[#15110d] text-[#efe2c9] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#c9a86a]/25 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#dfc07b]" />
            <div>
              <h2 className="text-sm font-medium tracking-wide text-[#f6e8cb]">
                #20 重楼藏经阁 · 经藏阅览室
              </h2>
              <p className="text-[11px] text-[#aa9a7f]">
                {V80_SUTRA_COLLECTION_NOTICE}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#c9a86a]/25 p-1 text-[#b8a789] hover:bg-[#241d16] hover:text-[#f5e7cb]"
            aria-label="关闭藏经阁阅览室"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
          {/* Left catalog */}
          <div className="flex min-h-0 flex-col border-b border-[#c9a86a]/20 bg-[#19140f] p-3.5 md:col-span-4 md:border-b-0 md:border-r">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#93846b]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="检索经名或经文关键词…"
                className="w-full border border-[#c9a86a]/30 bg-[#120e0b] py-1.5 pl-8 pr-2.5 text-xs text-[#efe3cc] placeholder:text-[#786b56] outline-none"
              />
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1">
              {(["全部", ...V80_SUTRA_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2 py-0.5 text-[10px] ${
                    activeCategory === cat
                      ? "bg-[#b8924f] font-medium text-[#17120c]"
                      : "border border-[#c9a86a]/25 text-[#cbbd9f] hover:bg-[#241d16]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredCatalog.map((sutra) => {
                const selected = sutra.id === activeSutra.id;
                return (
                  <div
                    key={sutra.id}
                    className={`border p-2.5 transition-colors ${
                      selected
                        ? "border-[#d5b372]/60 bg-[#251e16]"
                        : "border-[#c9a86a]/18 bg-[#1d1812] hover:border-[#c9a86a]/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectSutra(sutra.id)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#f3e5c7]">
                          {sutra.title}
                        </span>
                        <span className="shrink-0 bg-[#2d2419] px-1.5 py-0.5 text-[10px] text-[#cfb176]">
                          {sutra.category}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#a6967a]">
                        {sutra.translatorOrAuthor} · {sutra.editionScope}
                      </div>
                    </button>

                    {selected && sutra.chapters.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-[#c9a86a]/15 pt-2">
                        {sutra.chapters.map((ch) => {
                          const chActive = ch.id === activeChapter.id;
                          const chDone = progress.readChapterIds.includes(ch.id);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() =>
                                setProgress((prev) => ({
                                  ...prev,
                                  sutraId: sutra.id,
                                  chapterId: ch.id,
                                }))
                              }
                              className={`flex w-full items-center justify-between px-2 py-1 text-left text-[11px] ${
                                chActive
                                  ? "bg-[#b8924f] font-medium text-[#17120c]"
                                  : "text-[#d5c6ab] hover:bg-[#2c241b]"
                              }`}
                            >
                              <span className="truncate">{ch.title}</span>
                              {chDone && (
                                <CheckCircle2
                                  className={`h-3 w-3 shrink-0 ${
                                    chActive ? "text-[#17120c]" : "text-[#9ec488]"
                                  }`}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right reading pane */}
          <div className="flex min-h-0 flex-col bg-[#1b1611] md:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c9a86a]/20 px-5 py-3">
              <div>
                <h3 className="text-sm font-medium text-[#f4e6ca]">
                  {activeSutra.title} · {activeChapter.title}
                </h3>
                <p className="text-[11px] text-[#ab9b80]">{activeSutra.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex border border-[#c9a86a]/30 text-[10px]">
                  {(
                    [
                      { id: "sm", label: "小" },
                      { id: "md", label: "中" },
                      { id: "lg", label: "大" },
                    ] as const
                  ).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() =>
                        setProgress((prev) => ({ ...prev, fontSize: sz.id }))
                      }
                      className={`px-2 py-1 ${
                        progress.fontSize === sz.id
                          ? "bg-[#b8924f] font-medium text-[#17120c]"
                          : "text-[#d5c6ab] hover:bg-[#262018]"
                      }`}
                    >
                      字{sz.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={toggleChapterRead}
                  className={`flex items-center gap-1 border px-2.5 py-1 text-[11px] ${
                    isRead
                      ? "border-[#7ca36b]/60 bg-[#1f2a1a] text-[#bfe0ac]"
                      : "border-[#c9a86a]/35 text-[#dfd0b3] hover:bg-[#262018]"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isRead ? "已标为诵读" : "标记已读"}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className={`space-y-4 font-serif text-[#efe2c7] ${textSizeClass}`}>
                {activeChapter.paragraphs.map((p, idx) => (
                  <p key={idx} className="indent-7">
                    {p}
                  </p>
                ))}
              </div>
              {activeChapter.note && (
                <div className="mt-6 border-l-2 border-[#c9a86a]/60 bg-[#221c15] px-4 py-2.5 text-xs leading-relaxed text-[#cab897]">
                  按语：{activeChapter.note}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
