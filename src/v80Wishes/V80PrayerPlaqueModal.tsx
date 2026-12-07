import { RotateCcw, Search, Sparkles, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  V80_WISH_CATEGORIES,
  type V80PrayerWishItem,
  type V80WishCategory,
} from "@/v80Wishes/v80WishTypes";

const OWNER_TOKEN_STORAGE_KEY = "v80_wish_owner_token_v1";

function getOrCreateWishOwnerToken(): string {
  if (typeof window === "undefined") return "server-fallback-token";
  try {
    const existing = window.localStorage.getItem(OWNER_TOKEN_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,64}$/.test(existing)) {
      return existing;
    }
    const raw =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, "")
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
    const next = `w80_${raw}`.slice(0, 40);
    window.localStorage.setItem(OWNER_TOKEN_STORAGE_KEY, next);
    return next;
  } catch {
    return "ephemeral_wish_token_v80";
  }
}

type Props = {
  open: boolean;
  syncTick: number;
  onClose: () => void;
  onWishesChanged: (wishes: V80PrayerWishItem[]) => void;
  onNotify: (msg: string) => void;
};

export function V80PrayerPlaqueModal({
  open,
  syncTick,
  onClose,
  onWishesChanged,
  onNotify,
}: Props) {
  const onWishesChangedRef = useRef(onWishesChanged);
  onWishesChangedRef.current = onWishesChanged;

  const [wishes, setWishes] = useState<V80PrayerWishItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [filterCat, setFilterCat] = useState<"全部" | V80WishCategory>("全部");

  // Manual search state: draft only updates input; appliedQuery only updates on Search click / Enter / Clear
  const [searchDraft, setSearchDraft] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");

  const [category, setCategory] = useState<V80WishCategory>("祈福");
  const [text, setText] = useState("");
  const [authorLabel, setAuthorLabel] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadWishes = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const token = getOrCreateWishOwnerToken();
      const resp = await fetch("/api/v80/wishes", {
        cache: "no-store",
        headers: { "x-wish-token": token },
      });
      if (!resp.ok) {
        setLoadError(`读取祈愿木牌失败（状态码 ${resp.status}）`);
        return;
      }
      const data = (await resp.json()) as {
        ok?: boolean;
        wishes?: V80PrayerWishItem[];
        error?: string;
      };
      if (data.ok && Array.isArray(data.wishes)) {
        setWishes(data.wishes);
        onWishesChangedRef.current(data.wishes);
      } else {
        setLoadError(data.error ?? "读取祈愿木牌数据异常");
      }
    } catch {
      setLoadError("网络连接异常，暂时无法读取祈愿木牌");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadWishes();
  }, [open, syncTick, loadWishes]);

  const visibleWishes = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    return wishes.filter((w) => {
      if (filterCat !== "全部" && w.category !== filterCat) return false;
      if (!q) return true;
      return (
        w.text.toLowerCase().includes(q) ||
        w.authorLabel.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q)
      );
    });
  }, [wishes, filterCat, appliedQuery]);

  if (!open) return null;

  const charCount = Array.from(text.trim()).length;

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(searchDraft.trim());
  };

  const handleClearFilters = () => {
    setSearchDraft("");
    setAppliedQuery("");
    setFilterCat("全部");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (charCount < 2 || charCount > 40) {
      setErrorMsg("祈愿内容请控制在 2 至 40 字以内");
      return;
    }
    setSubmitting(true);
    try {
      const token = getOrCreateWishOwnerToken();
      const resp = await fetch("/api/v80/wishes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-wish-token": token,
        },
        body: JSON.stringify({
          category,
          text: text.trim(),
          authorLabel: anonymous ? "匿名善信" : authorLabel.trim() || "匿名善信",
          authorToken: token,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        wish?: V80PrayerWishItem;
      };
      if (!resp.ok || !data.ok || !data.wish) {
        setErrorMsg(data.error ?? "悬挂祈愿牌失败，请检查内容");
        return;
      }
      setText("");
      await loadWishes();
      onNotify(`已将「${data.wish.category}」祈愿牌敬悬于祈愿长廊木架`);
    } catch {
      setErrorMsg("网络异常，未能悬挂祈愿牌");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (wishId: string) => {
    setErrorMsg(null);
    try {
      const token = getOrCreateWishOwnerToken();
      const resp = await fetch(`/api/v80/wishes/${encodeURIComponent(wishId)}`, {
        method: "DELETE",
        headers: { "x-wish-token": token },
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setErrorMsg(data.error ?? "未能取下祈愿牌");
        return;
      }
      await loadWishes();
      onNotify("已取下本人悬挂的祈愿牌");
    } catch {
      setErrorMsg("网络异常，操作未完成");
    }
  };

  const hasActiveFilter = filterCat !== "全部" || appliedQuery.trim().length > 0;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col border border-[#d5b372]/50 bg-[#16120e] text-[#f0e3ca] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#c9a86a]/25 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#e0bc73]" />
            <div>
              <h2 className="text-sm font-medium tracking-wide text-[#f5e7cb]">
                云上梵境 · 祈愿长廊木牌壁
              </h2>
              <p className="text-[11px] text-[#aa9a7e]">
                清净祈愿，敬悬木牌；无社交评论与点赞，保持山林静默庄严
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#c9a86a]/25 p-1 text-[#b8a789] hover:bg-[#241d16] hover:text-[#f5e7cb]"
            aria-label="关闭祈愿牌窗口"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="space-y-3 border border-[#c9a86a]/25 bg-[#1b1611] p-4 md:col-span-5"
          >
            <div className="text-xs font-medium text-[#e7d4b1]">敬写祈愿木牌</div>

            <div>
              <label className="block text-[11px] text-[#b4a385]">祈愿分类</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {V80_WISH_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 text-[11px] ${
                      category === cat
                        ? "bg-[#c9a86a] font-medium text-[#17120c]"
                        : "border border-[#c9a86a]/30 bg-[#231d16] text-[#ddd0b7] hover:bg-[#2c241b]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-[#b4a385]">
                <label htmlFor="v80-wish-text">祈愿祝祷（2~40 字）</label>
                <span className={charCount > 40 ? "text-[#e08b7b]" : "text-[#9f8f74]"}>
                  {charCount}/40
                </span>
              </div>
              <textarea
                id="v80-wish-text"
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={50}
                placeholder="例：愿父母身体安康，内心常怀平和清净。"
                className="mt-1 w-full resize-none border border-[#c9a86a]/30 bg-[#14100c] px-2.5 py-2 text-xs text-[#f3e6cc] placeholder:text-[#786b56] outline-none focus:border-[#d5b372]"
              />
            </div>

            <div className="space-y-2 border-t border-[#c9a86a]/15 pt-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#d9ccb2]">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className="accent-[#c9a86a]"
                />
                <span>匿名敬悬（署“匿名善信”）</span>
              </label>

              {!anonymous && (
                <input
                  type="text"
                  value={authorLabel}
                  onChange={(e) => setAuthorLabel(e.target.value)}
                  maxLength={10}
                  placeholder="可选短署名（限 10 字以内）"
                  className="w-full border border-[#c9a86a]/30 bg-[#14100c] px-2.5 py-1.5 text-xs text-[#f3e6cc] placeholder:text-[#786b56] outline-none"
                />
              )}
            </div>

            {errorMsg && (
              <div className="border border-[#c76455]/45 bg-[#2a1714] px-2.5 py-1.5 text-[11px] text-[#f0b4a9]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full border border-[#d5b372]/60 bg-[#b8924f] py-2 text-xs font-medium text-[#17120c] hover:bg-[#cca55f] disabled:opacity-60"
            >
              {submitting ? "敬悬中…" : "敬悬祈愿牌"}
            </button>

            <p className="text-[10px] leading-relaxed text-[#8f816a]">
              为护持寺院清净，系统自动过滤联系方式、网址与不当用语；仅本人浏览器可取下自己所悬之牌。
            </p>
          </form>

          <div className="flex flex-col border border-[#c9a86a]/20 bg-[#191510] p-4 md:col-span-7">
            <div className="space-y-2.5 border-b border-[#c9a86a]/20 pb-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#e7d4b1]">
                  廊架已悬祈愿牌（{visibleWishes.length}/{wishes.length}）
                </span>
                <div className="flex flex-wrap gap-1">
                  {(["全部", ...V80_WISH_CATEGORIES] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFilterCat(cat)}
                      className={`px-2 py-0.5 text-[10px] ${
                        filterCat === cat
                          ? "bg-[#b8924f] font-medium text-[#17120c]"
                          : "border border-[#c9a86a]/25 text-[#cbbd9f] hover:bg-[#241e17]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Manual search bar (only triggers on Search click or Enter) */}
              <form onSubmit={handleApplySearch} className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8d7d63]" />
                  <input
                    type="text"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    maxLength={32}
                    placeholder="输入关键词，按回车或点击搜索"
                    className="w-full border border-[#c9a86a]/25 bg-[#130f0b] py-1 pl-6 pr-2 text-[11px] text-[#f0e3ca] placeholder:text-[#786b56] outline-none focus:border-[#d5b372]"
                  />
                </div>
                <button
                  type="submit"
                  className="border border-[#c9a86a]/40 bg-[#2a2219] px-2.5 py-1 text-[11px] text-[#ebd8b5] hover:bg-[#362c20]"
                >
                  搜索
                </button>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="border border-[#c9a86a]/25 px-2 py-1 text-[11px] text-[#bcae92] hover:bg-[#241e17]"
                  >
                    清空
                  </button>
                )}
              </form>
            </div>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1 max-h-[44vh]">
              {loading && (
                <div className="py-10 text-center text-xs text-[#a8987b]">
                  正在读取祈愿木牌…
                </div>
              )}

              {!loading && loadError && (
                <div className="flex flex-col items-center justify-center gap-2 border border-[#b95b4e]/40 bg-[#281815] px-4 py-6 text-center">
                  <p className="text-xs text-[#f0b4a9]">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void loadWishes()}
                    className="flex items-center gap-1 border border-[#c9a86a]/40 bg-[#261f18] px-3 py-1 text-[11px] text-[#ebd8b5] hover:bg-[#32291f]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    重试
                  </button>
                </div>
              )}

              {!loading && !loadError && wishes.length === 0 && (
                <div className="py-10 text-center text-xs text-[#9c8d73]">
                  廊架尚无祈愿牌，可在左侧敬写第一枚祈愿木牌。
                </div>
              )}

              {!loading && !loadError && wishes.length > 0 && visibleWishes.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <p className="text-xs text-[#9c8d73]">
                    {appliedQuery
                      ? `未找到匹配「${appliedQuery}」的祈愿牌`
                      : "当前分类暂无祈愿牌"}
                  </p>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="border border-[#c9a86a]/30 bg-[#221c15] px-3 py-1 text-[11px] text-[#decba7] hover:bg-[#2d251b]"
                  >
                    清空筛选
                  </button>
                </div>
              )}

              {!loading &&
                !loadError &&
                visibleWishes.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-start justify-between gap-3 border border-[#c9a86a]/20 bg-[#211b15] px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[10px] text-[#cba96b]">
                        <span className="border border-[#c9a86a]/35 px-1.5 py-0.5">
                          {w.category}
                        </span>
                        <span className="text-[#a5957a]">{w.authorLabel}</span>
                        <span className="text-[#7c705b]">
                          {new Date(w.createdAt).toLocaleDateString("zh-CN")}
                        </span>
                      </div>
                      <p className="mt-1.5 break-words text-xs leading-relaxed text-[#f2e6cf]">
                        {w.text}
                      </p>
                    </div>
                    {w.canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(w.id)}
                        className="shrink-0 border border-[#b95b4e]/40 p-1 text-[#d98c7f] hover:bg-[#2e1b18]"
                        title="取下本人祈愿牌"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
