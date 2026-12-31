import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Heart,
  Home,
  Lock,
  Play,
  ShieldAlert,
  Sparkles,
  Square,
  Trees,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  applyForCliffRoom,
  canUserEnterCliffRoom,
  claimFestivalTitle,
  computeMeritCalibrationTable,
  estimateDaysToNextTier,
  getIncomingCliffInvitesForUser,
  getNextTreeMeritTarget,
  getSentCliffInvitesForRoom,
  getStreakBonusPoints,
  inviteGuestToCliffRoom,
  isVerifiedMember,
  likeDedicationPost,
  loadLocalCliffRooms,
  loadLocalDedicationWall,
  loadLocalGoodDeeds,
  loadLocalLedger,
  loadLocalMeritForest,
  loadLocalMeritProfile,
  loadLocalWeeklyRanks,
  loadMeritConfig,
  postDedicationWish,
  recordPracticeEvent,
  resolveNameplateBottomLine,
  respondToCliffRoomInvite,
  revokeCliffRoomInvite,
  submitGoodDeed,
  subscribeMeritStore,
  syncCliffRoomsFromCloud,
  syncDedicationWallFromCloud,
  syncGoodDeedsFromCloud,
  syncMeritConfigFromCloud,
  syncMeritForestFromCloud,
  syncMyIncomingCliffInvites,
  syncMyLedgerFromCloud,
  syncMyMeritProfileFromCloud,
  syncRoomInvitesForOwner,
  updateCliffRoomDecor,
  updateProfileTitlePreference,
} from "../merit/v92MeritStore";
import {
  CLIFF_ROOM_MIN_TIER,
  FESTIVAL_TITLES,
  HONOR_DECORS,
  LADDER_TIERS,
  LAY_TITLE_LABELS,
  MERIT_COMPLIANCE_LINES,
  PAID_DECOR_PACKS,
  SPECIAL_TITLES,
  type NameplateTitleMode,
} from "../merit/v92MeritTypes";
import { auth } from "@/lib/firebase";

type MeritTab = "overview" | "titles" | "cliff" | "forest" | "wall" | "deeds";

interface V92MeritCenterModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  onJumpToCliffDoor: (doorNumber: number) => void;
  onJumpToForest: () => void;
  onNotify: (msg: string) => void;
}

export function V92MeritCenterModal({
  open,
  onClose,
  onOpenAuth,
  onJumpToCliffDoor,
  onJumpToForest,
  onNotify,
}: V92MeritCenterModalProps) {
  const [tab, setTab] = useState<MeritTab>("overview");
  const [tick, setTick] = useState(0);
  const verified = isVerifiedMember();
  const uid = auth.currentUser?.uid || "";

  // Meditation live timer state
  const [medRunning, setMedRunning] = useState(false);
  const [medSeconds, setMedSeconds] = useState(0);

  // Dedication wall state
  const [wishText, setWishText] = useState("");
  const [wishAnon, setWishAnon] = useState(false);

  // Good deed form state
  const [deedDesc, setDeedDesc] = useState("");
  const [deedEvidence, setDeedEvidence] = useState("");

  // Cliffside room checkout, search & invitation state
  const [roomSearch, setRoomSearch] = useState("");
  const [selectedMaterial, setSelectedMaterial] = useState<"wood" | "bronze">("wood");
  const [feeConfirmChecked, setFeeConfirmChecked] = useState(false);
  const [groupFilter, setGroupFilter] = useState("all");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const userEmail = auth.currentUser?.email || "";

  useEffect(() => {
    const unsub = subscribeMeritStore(() => setTick((n) => n + 1));
    return unsub;
  }, []);

  useEffect(() => {
    if (!open) return;
    void syncMeritConfigFromCloud();
    void syncCliffRoomsFromCloud().then((rooms) => {
      if (verified && uid) {
        void syncMyIncomingCliffInvites(uid, userEmail);
        const mine = rooms.find((r) => r.ownerUid === uid);
        if (mine) {
          void syncRoomInvitesForOwner(mine.doorId);
        }
      }
    });
    void syncMeritForestFromCloud();
    void syncDedicationWallFromCloud();
    if (verified) {
      void syncMyMeritProfileFromCloud();
      void syncMyLedgerFromCloud();
      void syncGoodDeedsFromCloud(false);
    }
  }, [open, verified]);

  useEffect(() => {
    if (!medRunning) return;
    const id = window.setInterval(() => setMedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [medRunning]);

  const config = useMemo(() => loadMeritConfig(), [tick]);
  const profile = useMemo(
    () => (verified && uid ? loadLocalMeritProfile(uid, auth.currentUser?.displayName || "云上行者") : null),
    [verified, uid, tick],
  );
  const ledger = useMemo(() => (verified && uid ? loadLocalLedger(uid) : []), [verified, uid, tick]);
  const cliffRooms = useMemo(() => loadLocalCliffRooms(), [tick]);
  const forestTrees = useMemo(() => loadLocalMeritForest(), [tick]);
  const wallPosts = useMemo(() => loadLocalDedicationWall(), [tick]);
  const myDeeds = useMemo(() => (verified ? loadLocalGoodDeeds().filter((d) => d.uid === uid) : []), [verified, uid, tick]);
  const weeklyRanks = useMemo(() => loadLocalWeeklyRanks(), [tick]);
  const calibration = useMemo(() => computeMeritCalibrationTable(), []);

  if (!open) return null;

  const ownRoom = profile ? cliffRooms.find((r) => r.ownerUid === profile.uid) ?? null : null;
  const currentTierSpec = profile ? LADDER_TIERS[Math.min(20, Math.max(0, profile.tierLevel - 1))] : LADDER_TIERS[0];
  const etaInfo = profile ? estimateDaysToNextTier(profile, ledger, config) : null;
  const streakBonus = profile ? getStreakBonusPoints(profile.streakDays, config) : 0;
  const nextTreeTarget = profile ? getNextTreeMeritTarget(profile.treesCount, config) : config.firstTreeMerit;
  const filteredRooms = cliffRooms.filter((r) => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.doorNumber).includes(q) ||
      `#${String(r.doorNumber).padStart(3, "0")}`.includes(q) ||
      r.ownerName.toLowerCase().includes(q) ||
      r.titleDisplay.toLowerCase().includes(q)
    );
  });

  const handleStopMeditation = () => {
    setMedRunning(false);
    const wholeMins = Math.floor(medSeconds / 60);
    setMedSeconds(0);
    const res = recordPracticeEvent({ action: "meditation", minutes: wholeMins, note: "功德中心打坐计时" });
    onNotify(res.message);
  };

  const handlePostWish = async (e: FormEvent) => {
    e.preventDefault();
    const res = await postDedicationWish({ wishText, anonymous: wishAnon });
    onNotify(res.message);
    if (res.ok) setWishText("");
  };

  const handleSubmitDeed = async (e: FormEvent) => {
    e.preventDefault();
    const res = await submitGoodDeed({ description: deedDesc, evidenceNote: deedEvidence });
    onNotify(res.message);
    if (res.ok) {
      setDeedDesc("");
      setDeedEvidence("");
    }
  };

  const handleApplyRoom = async () => {
    if (!profile) {
      onOpenAuth();
      return;
    }
    if (!feeConfirmChecked) {
      onNotify("请先勾选确认知悉：付费不加速功德，且仅在满 9 阶后可申请。");
      return;
    }
    const res = await applyForCliffRoom({
      displayName: profile.displayName,
      material: selectedMaterial,
      confirmedFeeUsd: config.roomFeeUsd,
    });
    onNotify(res.message);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090d0b]/75 p-3 sm:p-5">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#dfb45c]/45 bg-[#151d18] text-[#f5e8cc] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d9ae5a]/25 bg-[#121914] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2 text-[#e6be6a]">
              <Award className="h-4 w-4" />
              <h2 className="text-base font-semibold tracking-[0.08em]">云上梵境 · 功德与静修成长中心</h2>
              {profile && (
                <>
                  <span className="rounded bg-[#3a2d18] px-2 py-0.5 text-[11px] font-semibold text-[#f8d784] ring-1 ring-[#e6be6a]/40 tabular-nums">
                    总功德：{profile.totalMerit} 分
                  </span>
                  <span className="rounded bg-[#2a382e] px-2 py-0.5 text-[11px] text-[#f4dfb0]">
                    第 {profile.tierLevel} 阶 · {currentTierSpec.name}
                  </span>
                </>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[#b4a78d]">
              功德不能买，只能修；称号表彰坚持，不评判境界；成长拼的是久，不是快。
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭成长中心"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1.5 text-[#c8b99a] hover:bg-[#26332a] hover:text-[#f8ebd0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Guest warning banner */}
        {!verified && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c9953c]/35 bg-[#332618] px-5 py-2.5 text-xs text-[#f6dfb3]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[#e8be68]" />
              <span>当前为游客身份：可自由游览寺院并了解体系规则，但无法累积功德点、静修时间或申请崖壁僧房。</span>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="cursor-pointer rounded-md bg-[#c9953c] px-3 py-1 text-[11px] font-semibold text-[#161e19] hover:bg-[#d8a64c]"
            >
              注册 / 登录累计功德
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#d9ae5a]/20 bg-[#121814] px-4 py-2 text-xs">
          {([
            { id: "overview", label: "修行总览", icon: Flame },
            { id: "titles", label: "称号与门牌", icon: Award },
            { id: "cliff", label: "崖壁僧房", icon: Home },
            { id: "forest", label: "功德林", icon: Trees },
            { id: "wall", label: "回向墙 & 周榜", icon: Users },
            { id: "deeds", label: "善行打卡", icon: Heart },
          ] as const).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                  active ? "bg-[#c9953c] text-[#151d17]" : "text-[#d5c8ad] hover:bg-[#232f27]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {tab === "overview" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#e6be6a]/45 bg-[#241f15] p-4">
                  <div className="text-[11px] text-[#e6c982]">总功德分（累计）</div>
                  <div className="mt-1 text-3xl font-bold text-[#ffd97d] tabular-nums">
                    {profile ? profile.totalMerit : 0}
                    <span className="ml-1 text-xs font-normal text-[#c8b282]">分</span>
                  </div>
                  <div className="mt-2 text-[11px] text-[#c7b99d]">
                    累计静修 {profile?.totalMeditationMinutes || 0} 分钟 · {profile?.sitDaysCount || 0} 天
                  </div>
                </div>
                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#1b251f] p-4">
                  <div className="text-[11px] text-[#b4a78d]">当前阶梯（只升不降）</div>
                  <div className="mt-1 font-serif text-xl font-semibold text-[#f8e7c2]">
                    {profile ? `第 ${profile.tierLevel} 阶 · ${currentTierSpec.name}` : "未登录（游客）"}
                  </div>
                  <div className="mt-1 text-[11px] text-[#d6b97c]">
                    居士称号：{profile ? LAY_TITLE_LABELS[profile.layTitle] : "登录后开启"}
                  </div>
                  <div className="mt-2 text-[10px] italic text-[#bfb39a]">
                    「{currentTierSpec.quote}」—— {currentTierSpec.quoteSource}
                  </div>
                </div>
                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#1b251f] p-4">
                  <div className="text-[11px] text-[#b4a78d]">今日功德（每日上限 {config.dailyCap} 点）</div>
                  <div className="mt-1 text-2xl font-semibold text-[#f4d181] tabular-nums">
                    {profile ? profile.dailyBucket.totalCounted : 0}
                    <span className="ml-1 text-sm text-[#a69a82]">/ {config.dailyCap}</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#0f1411]">
                    <div
                      className="h-full bg-[#c9953c] transition-all"
                      style={{ width: `${Math.min(100, ((profile?.dailyBucket.totalCounted || 0) / config.dailyCap) * 100)}%` }}
                    />
                  </div>
                  <div className="mt-2 text-[11px] text-[#c7b99d]">
                    连续静修 {profile?.streakDays || 0} 天 · 当前连修加成 +{streakBonus}/日
                  </div>
                </div>
                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#1b251f] p-4">
                  <div className="text-[11px] text-[#b4a78d]">下一阶预估（默认隐藏总榜）</div>
                  <div className="mt-1 text-base font-semibold text-[#f5e7c9]">
                    {etaInfo ? (etaInfo.maxed ? "已达满阶 · 空山道人" : etaInfo.nextTierName) : "第 2 阶 · 闻钟客"}
                  </div>
                  <div className="mt-1 text-[11px] text-[#c8bba0]">
                    {etaInfo
                      ? etaInfo.maxed
                        ? `当前累计年轮：${profile?.annualRings || 0} 圈`
                        : `尚差 ${etaInfo.remainingMerit} 点 · 预计约 ${etaInfo.etaDays} 天`
                      : "登录后按近 7 日均值动态估算"}
                  </div>
                  <div className="mt-2 text-[11px] text-[#9eb5a0]">
                    累计静修：{profile?.totalMeditationMinutes || 0} 分钟（{profile?.sitDaysCount || 0} 天）
                  </div>
                </div>
              </div>

              {/* Daily Category Breakdown */}
              <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                <div className="font-semibold text-[#f2dfb5]">今日分项封顶进度（本地 0 点重置）</div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {[
                    { label: "打坐冥想", val: profile?.dailyBucket.meditation || 0, cap: config.meditationDailyCap, hint: "1点/分，≥3分" },
                    { label: "诵经/听经", val: profile?.dailyBucket.chanting || 0, cap: config.chantingDailyCap, hint: "5点/遍，≥95%" },
                    { label: "上香供花点灯", val: profile?.dailyBucket.offering || 0, cap: config.offeringDailyPts, hint: "合计首次5点" },
                    { label: "签到/晨课", val: profile?.dailyBucket.morning || 0, cap: config.morningDailyPts, hint: "签到+短坐" },
                    { label: "回向与分享", val: profile?.dailyBucket.social || 0, cap: config.socialCombinedDailyCap, hint: "合计封顶5点" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-[#d9ae5a]/15 bg-[#121814] p-2.5">
                      <div className="text-[11px] text-[#d6c9ae]">{item.label}</div>
                      <div className="mt-1 text-base font-semibold text-[#f4d48a]">
                        {item.val} <span className="text-[11px] text-[#9a8e76]">/ {item.cap}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#8d826c]">{item.hint}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Practice Actions */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                  <div className="flex items-center gap-1.5 font-semibold text-[#f2dfb5]">
                    <Clock className="h-4 w-4 text-[#e6be6a]" /> 打坐冥想计时（满 {config.meditationMinMinutes} 分钟计入）
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-mono text-2xl font-semibold text-[#f8e6be]">
                      {String(Math.floor(medSeconds / 60)).padStart(2, "0")}:{String(medSeconds % 60).padStart(2, "0")}
                    </span>
                    {!medRunning ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!verified) {
                            onOpenAuth();
                            return;
                          }
                          setMedRunning(true);
                          onNotify("已开始静修计时，中途结束按整分钟结算（不足3分钟不计）。");
                        }}
                        className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#c9953c] px-3.5 py-2 text-xs font-semibold text-[#161e19] hover:bg-[#d8a64c]"
                      >
                        <Play className="h-3.5 w-3.5" /> 开始打坐
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopMeditation}
                        className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#8f2e22] px-3.5 py-2 text-xs font-semibold text-[#f8ead0] hover:bg-[#a6392b]"
                      >
                        <Square className="h-3.5 w-3.5" /> 结束并结算
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                  <div className="font-semibold text-[#f2dfb5]">日常修行快捷打卡</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const r = recordPracticeEvent({ action: "morning", morningStep: "checkIn" });
                        onNotify(r.profile && r.awarded > 0 ? `${r.message}（总功德 ${r.profile.totalMerit}）` : r.message);
                      }}
                      className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#27342b] px-3 py-1.5 text-[11px] font-medium text-[#f1e4c6] ring-1 ring-[#d9ae5a]/30 hover:bg-[#334438]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#8ec198]" /> 晨课签到
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const r = recordPracticeEvent({ action: "chanting", note: "完成一遍经典听诵" });
                        onNotify(r.profile && r.awarded > 0 ? `${r.message}（总功德 ${r.profile.totalMerit}）` : r.message);
                      }}
                      className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#27342b] px-3 py-1.5 text-[11px] font-medium text-[#f1e4c6] ring-1 ring-[#d9ae5a]/30 hover:bg-[#334438]"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#e6be6a]" /> 诵经完成 +5
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const r = recordPracticeEvent({ action: "offering", note: "殿前敬香供花" });
                        onNotify(r.profile && r.awarded > 0 ? `${r.message}（总功德 ${r.profile.totalMerit}）` : r.message);
                      }}
                      className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#27342b] px-3 py-1.5 text-[11px] font-medium text-[#f1e4c6] ring-1 ring-[#d9ae5a]/30 hover:bg-[#334438]"
                    >
                      <Flame className="h-3.5 w-3.5 text-[#e6986a]" /> 上香礼敬 +5
                    </button>
                  </div>
                </div>
              </div>

              {/* Calibration reference + Compliance lines */}
              <div className="rounded-xl border border-[#d9ae5a]/20 bg-[#111713] p-4">
                <div className="font-semibold text-[#d9c7a4]">成长节奏测算（日上限 {config.dailyCap} 点 · 典型活跃 35 点/日）</div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  {calibration.map((row) => (
                    <div key={row.dailyPts} className="rounded-lg bg-[#1a221d] p-2.5">
                      <div className="font-semibold text-[#e6be6a]">日均 {row.dailyPts} 点</div>
                      <div className="mt-1 text-[#c9bc9f]">第 9 阶僧房：{row.daysToTier9} 天</div>
                      <div className="text-[#c9bc9f]">第 12 阶种树：{row.daysToTier12FirstTree} 天</div>
                      <div className="text-[#9cb5a0]">第 21 阶满阶：{row.yearsToTier21WithAgeGate} 年（含账龄门槛）</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1 border-t border-[#d9ae5a]/15 pt-3 text-[10px] text-[#9e927a]">
                  {MERIT_COMPLIANCE_LINES.map((line, idx) => (
                    <div key={idx}>• {line}</div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "titles" && (
            <div className="space-y-4">
              {/* Nameplate bottom line preference */}
              <div className="rounded-xl border border-[#d9ae5a]/30 bg-[#1b251f] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#f4e0b3]">静修区门牌底行展示</div>
                    <div className="text-[11px] text-[#bfb297]">
                      当前预览：{profile ? `${profile.displayName} / ${resolveNameplateBottomLine(profile) || "（隐藏底行）"}` : "登录后可自定义"}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { id: "lay", label: "居士称号" },
                      { id: "tier", label: "阶梯名称" },
                      { id: "special", label: "专项/节气" },
                      { id: "hidden", label: "隐藏" },
                    ] as Array<{ id: NameplateTitleMode; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!profile}
                        onClick={() => {
                          updateProfileTitlePreference(opt.id, profile?.activeSpecialTitle || "");
                          onNotify(`已切换门牌底行显示为：${opt.label}`);
                        }}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium ${
                          profile?.activeTitleMode === opt.id
                            ? "bg-[#c9953c] text-[#151d17]"
                            : "bg-[#26332a] text-[#e0d4ba] hover:bg-[#334438]"
                        } disabled:opacity-40`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 21-Tier Ladder */}
              <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                <div className="mb-3 font-semibold text-[#f4e0b3]">静修阶梯二十一阶（功德 + 修行天数 + 账号年龄三重门槛）</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {LADDER_TIERS.map((t) => {
                    const reached = Boolean(profile && profile.tierLevel >= t.level);
                    return (
                      <div
                        key={t.level}
                        className={`rounded-lg border p-3 ${
                          reached
                            ? "border-[#e0b25c]/55 bg-[#243127]"
                            : "border-[#d9ae5a]/15 bg-[#121814] opacity-85"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#f6e4bc]">
                            {t.level}. {t.name}
                          </span>
                          <span className={`text-[10px] ${reached ? "text-[#9be0ad]" : "text-[#9c9077]"}`}>
                            {reached ? "已达成" : `${t.minMerit} 点`}
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-[#b4a78d]">
                          {t.minSitDays > 0 ? `打坐 ${t.minSitDays} 天 ` : ""}
                          {t.minAccountAgeDays > 0 ? `账龄 ${Math.round(t.minAccountAgeDays / 365)} 年 ` : ""}
                          {t.layTitleLabel ? `· 授「${t.layTitleLabel}」` : ""}
                        </div>
                        {t.milestoneNote && <div className="mt-1 text-[10px] text-[#e6be6a]">{t.milestoneNote}</div>}
                        <div className="mt-1.5 text-[10px] italic text-[#9c9078]">
                          「{t.quote}」{t.quoteSource}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Special & Festival Titles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                  <div className="mb-2 font-semibold text-[#f4e0b3]">专项荣誉称号（8 项）</div>
                  <div className="space-y-1.5">
                    {SPECIAL_TITLES.map((st) => {
                      const owned = Boolean(profile?.specialTitles.includes(st.id));
                      return (
                        <div key={st.id} className="flex items-center justify-between rounded bg-[#121814] px-3 py-2 text-[11px]">
                          <div>
                            <div className="font-medium text-[#f1e4c6]">{st.name}</div>
                            <div className="text-[10px] text-[#9b8f77]">{st.condition}</div>
                          </div>
                          {owned ? (
                            <button
                              type="button"
                              onClick={() => updateProfileTitlePreference("special", st.id)}
                              className="cursor-pointer rounded bg-[#2d4838] px-2 py-0.5 text-[10px] text-[#c7f0cf]"
                            >
                              佩戴
                            </button>
                          ) : (
                            <span className="text-[10px] text-[#837862]">未解锁</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                  <div className="mb-2 font-semibold text-[#f4e0b3]">节气与法会纪念称号（带年份，永久保留）</div>
                  <div className="space-y-1.5">
                    {FESTIVAL_TITLES.map((ft) => {
                      const owned = Boolean(profile?.festivalTitles.includes(ft.id));
                      return (
                        <div key={ft.id} className="flex items-center justify-between rounded bg-[#121814] px-3 py-2 text-[11px]">
                          <div>
                            <div className="font-medium text-[#f1e4c6]">{ft.name}</div>
                            <div className="text-[10px] text-[#9b8f77]">{ft.condition}</div>
                          </div>
                          {owned ? (
                            <button
                              type="button"
                              onClick={() => updateProfileTitlePreference("special", ft.id)}
                              className="cursor-pointer rounded bg-[#2d4838] px-2 py-0.5 text-[10px] text-[#c7f0cf]"
                            >
                              佩戴
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNotify(claimFestivalTitle(ft.id).message)}
                              className="cursor-pointer rounded bg-[#3a3121] px-2 py-0.5 text-[10px] text-[#f0d08a]"
                            >
                              打卡纪念
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "cliff" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#dfb45c]/40 bg-[#1c2620] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#f8e7c2]">后山崖壁僧房（真实 3D 栈道石窟 · 永久不回收）</h3>
                    <p className="mt-1 text-[11px] text-[#c2b59b]">
                      硬性门槛：须达到第 {CLIFF_ROOM_MIN_TIER} 阶「清修客 / 清修居士」方可申请。付费前门禁拦截，绝不允许花钱提前开房。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onJumpToCliffDoor(ownRoom?.doorNumber || 1);
                    }}
                    className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#2f4437] px-3 py-1.5 text-[11px] font-medium text-[#e9f5ec] ring-1 ring-[#8ec198]/40 hover:bg-[#3a5544]"
                  >
                    <Compass className="h-3.5 w-3.5" /> 前往后山崖壁栈道
                  </button>
                </div>

                {(() => {
                  const incomingInvites = verified ? getIncomingCliffInvitesForUser(uid, userEmail) : [];
                  if (incomingInvites.length === 0) return null;
                  return (
                    <div className="mt-3 space-y-2 rounded-lg border border-[#e0b25c]/45 bg-[#201c13] p-3">
                      <div className="text-[11px] font-semibold text-[#f5d896]">
                        我收到的私有僧房邀请（{incomingInvites.length}）
                      </div>
                      {incomingInvites.map((inv) => (
                        <div
                          key={`${inv.doorId}_${inv.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#141712] px-3 py-2 text-[11px]"
                        >
                          <div>
                            <div className="font-medium text-[#f5e7c4]">
                              #{String(inv.doorNumber).padStart(3, "0")} · {inv.ownerName} 的崖壁僧房
                            </div>
                            <div className="text-[10px] text-[#b4a78d]">
                              {inv.note ? `留言：${inv.note} · ` : ""}
                              状态：{inv.status === "pending" ? "待接受" : inv.status === "accepted" ? "已接受（可入室）" : "已婉拒"}
                            </div>
                          </div>
                          {inv.status === "pending" ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={inviteBusy}
                                onClick={async () => {
                                  setInviteBusy(true);
                                  const res = await respondToCliffRoomInvite({
                                    doorId: inv.doorId,
                                    inviteId: inv.id,
                                    accept: true,
                                    displayName: profile?.displayName,
                                  });
                                  setInviteBusy(false);
                                  onNotify(res.message);
                                }}
                                className="cursor-pointer rounded bg-[#3a6b48] px-2.5 py-1 text-[10px] font-semibold text-[#f1faf3] hover:bg-[#478258] disabled:opacity-50"
                              >
                                接受邀请
                              </button>
                              <button
                                type="button"
                                disabled={inviteBusy}
                                onClick={async () => {
                                  setInviteBusy(true);
                                  const res = await respondToCliffRoomInvite({
                                    doorId: inv.doorId,
                                    inviteId: inv.id,
                                    accept: false,
                                    displayName: profile?.displayName,
                                  });
                                  setInviteBusy(false);
                                  onNotify(res.message);
                                }}
                                className="cursor-pointer rounded bg-[#3d2522] px-2.5 py-1 text-[10px] text-[#f0cfc7] hover:bg-[#52302c] disabled:opacity-50"
                              >
                                婉拒
                              </button>
                            </div>
                          ) : inv.status === "accepted" ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onJumpToCliffDoor(inv.doorNumber);
                              }}
                              className="cursor-pointer rounded bg-[#c9953c] px-2.5 py-1 text-[10px] font-semibold text-[#151d17]"
                            >
                              前往推门
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {ownRoom ? (
                  <div className="mt-3 space-y-3 rounded-lg border border-[#8ec198]/35 bg-[#121a15] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#a8e6b7]">
                          已落成：第 #{String(ownRoom.doorNumber).padStart(3, "0")} 号崖壁僧房（第 {ownRoom.floor} 层）
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#c7b99e]">
                          门牌：{ownRoom.ownerName} · {ownRoom.titleDisplay || "（隐藏底行）"} · 材质：{ownRoom.material === "bronze" ? "青铜" : "原木"} · 私有领地（仅本人与已接受邀请者可进）
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onJumpToCliffDoor(ownRoom.doorNumber);
                        }}
                        className="cursor-pointer rounded bg-[#c9953c] px-3 py-1.5 text-[11px] font-semibold text-[#151d17]"
                      >
                        推门入室
                      </button>
                    </div>

                    {/* Owner private invitation manager */}
                    <div className="border-t border-[#d9ae5a]/20 pt-3">
                      <div className="mb-2 text-[11px] font-semibold text-[#f3dfb2]">
                        私有领地访客邀请（未受邀或未接受者无法开门/入室）
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setInviteBusy(true);
                          const res = await inviteGuestToCliffRoom({
                            doorId: ownRoom.doorId,
                            inviteeEmail: inviteEmail,
                            note: inviteNote,
                          });
                          setInviteBusy(false);
                          onNotify(res.message);
                          if (res.ok) {
                            setInviteEmail("");
                            setInviteNote("");
                          }
                        }}
                        className="flex flex-wrap gap-2"
                      >
                        <input
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="输入受邀人邮箱"
                          className="min-w-[160px] flex-1 rounded-md border border-[#d9ae5a]/30 bg-[#0d120f] px-2.5 py-1.5 text-[11px] text-[#f5e8cc] outline-none"
                        />
                        <input
                          type="text"
                          maxLength={60}
                          value={inviteNote}
                          onChange={(e) => setInviteNote(e.target.value)}
                          placeholder="邀请留言（可选）"
                          className="min-w-[120px] flex-1 rounded-md border border-[#d9ae5a]/30 bg-[#0d120f] px-2.5 py-1.5 text-[11px] text-[#f5e8cc] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={inviteBusy || !inviteEmail.trim()}
                          className="cursor-pointer rounded-md bg-[#3c6348] px-3 py-1.5 text-[11px] font-semibold text-[#f1faf3] hover:bg-[#497857] disabled:opacity-50"
                        >
                          发送邀请
                        </button>
                      </form>
                      {(() => {
                        const sent = getSentCliffInvitesForRoom(ownRoom.doorId);
                        if (sent.length === 0) {
                          return (
                            <div className="mt-2 text-[10px] text-[#8d846f]">
                              当前尚未邀请其他访客；目前仅您本人可开启并进入该僧房。
                            </div>
                          );
                        }
                        return (
                          <div className="mt-2 space-y-1.5">
                            {sent.map((inv) => (
                              <div
                                key={inv.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#0e1410] px-2.5 py-1.5 text-[10px]"
                              >
                                <span className="text-[#e7dab9]">
                                  {inv.inviteeEmail}
                                  <span className="ml-2 text-[#a89e85]">
                                    {inv.status === "accepted"
                                      ? "已接受"
                                      : inv.status === "pending"
                                        ? "待接受"
                                        : inv.status === "declined"
                                          ? "已婉拒"
                                          : "已撤回"}
                                  </span>
                                </span>
                                {(inv.status === "pending" || inv.status === "accepted") && (
                                  <button
                                    type="button"
                                    disabled={inviteBusy}
                                    onClick={async () => {
                                      setInviteBusy(true);
                                      const res = await revokeCliffRoomInvite({
                                        doorId: ownRoom.doorId,
                                        inviteId: inv.id,
                                      });
                                      setInviteBusy(false);
                                      onNotify(res.message);
                                    }}
                                    className="cursor-pointer rounded bg-[#3d2522] px-2 py-0.5 text-[#f0cfc7] hover:bg-[#52302c] disabled:opacity-50"
                                  >
                                    撤回
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ) : profile && profile.tierLevel >= CLIFF_ROOM_MIN_TIER ? (
                  <div className="mt-3 space-y-3 rounded-lg border border-[#e0b25c]/35 bg-[#121814] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#f3dfb2]">您已达标，可依序开凿专属崖壁僧房</span>
                      <span className="rounded bg-[#6f231b] px-2.5 py-0.5 text-xs font-semibold text-[#fae7bd]">
                        当前开凿确认费：${config.roomFeeUsd.toFixed(2)} USD
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {(["wood", "bronze"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSelectedMaterial(m)}
                          className={`cursor-pointer rounded-md px-3 py-1.5 text-[11px] ${
                            selectedMaterial === m ? "bg-[#c9953c] text-[#151d17] font-semibold" : "bg-[#222d26] text-[#d6c8ad]"
                          }`}
                        >
                          {m === "wood" ? "原木门牌" : "青铜门牌"}
                        </button>
                      ))}
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#cbbda2]">
                      <input
                        type="checkbox"
                        checked={feeConfirmChecked}
                        onChange={(e) => setFeeConfirmChecked(e.target.checked)}
                      />
                      知悉：本确认单当前为测试沙盒流程，收费仅覆盖永久空间与门牌定制，不加速功德获取。
                    </label>
                    <button
                      type="button"
                      onClick={handleApplyRoom}
                      className="cursor-pointer rounded-lg bg-[#c9953c] px-4 py-2 text-xs font-semibold text-[#151d17] hover:bg-[#d8a64c]"
                    >
                      确认开凿（$${config.roomFeeUsd.toFixed(2)} USD）
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#a85f52]/40 bg-[#2c1f1c] p-3 text-[11px] text-[#f0cfc7]">
                    <Lock className="h-4 w-4 shrink-0 text-[#e89c8a]" />
                    <span>
                      尚未达到第 {CLIFF_ROOM_MIN_TIER} 阶「清修客」（当前：第 {profile?.tierLevel || 0} 阶）。付款通道已严格锁定，请先持续修行。
                    </span>
                  </div>
                )}
              </div>

              {/* Honor Decors vs Paid Packs */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                  <div className="mb-2 font-semibold text-[#f4e0b3]">荣誉陈设（仅限修行解锁 · 不可购买）</div>
                  <div className="space-y-2">
                    {HONOR_DECORS.map((hd) => {
                      const unlocked = Boolean(profile && profile.tierLevel >= hd.requiredTier);
                      return (
                        <div key={hd.id} className="rounded bg-[#121814] p-2.5 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#f4e3bd]">{hd.name}</span>
                            <span className={unlocked ? "text-[#9be0ad]" : "text-[#9e9278]"}>
                              {unlocked ? "已解锁" : `需第 ${hd.requiredTier} 阶`}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-[#9b8f77]">{hd.description}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                  <div className="mb-2 font-semibold text-[#f4e0b3]">定制美学包（零功德加成）</div>
                  <div className="space-y-2">
                    {PAID_DECOR_PACKS.map((pk) => {
                      const owned = Boolean(ownRoom?.purchasedPackIds.includes(pk.id));
                      return (
                        <div key={pk.id} className="flex items-center justify-between rounded bg-[#121814] p-2.5 text-[11px]">
                          <div>
                            <div className="font-medium text-[#f4e3bd]">{pk.name}</div>
                            <div className="mt-0.5 text-[10px] text-[#9b8f77]">{pk.description}</div>
                          </div>
                          <button
                            type="button"
                            disabled={!ownRoom || owned}
                            onClick={async () => {
                              if (!ownRoom) return;
                              const res = await updateCliffRoomDecor(ownRoom.doorId, {
                                purchasedPackIds: [...ownRoom.purchasedPackIds, pk.id],
                              });
                              onNotify(res.message);
                            }}
                            className="shrink-0 cursor-pointer rounded bg-[#364438] px-2.5 py-1 text-[10px] text-[#f4e3bd] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {owned ? "已配置" : `$${pk.priceUsd}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Searchable Sequential Doors Directory */}
              <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#f4e0b3]">已落成崖壁僧房名录（{cliffRooms.length} 间 · 永不销毁）</span>
                  <input
                    type="text"
                    value={roomSearch}
                    onChange={(e) => setRoomSearch(e.target.value)}
                    placeholder="搜索门牌号 / 昵称 / 称号"
                    className="rounded-md border border-[#d9ae5a]/30 bg-[#101713] px-2.5 py-1 text-[11px] text-[#f5e8cc] outline-none"
                  />
                </div>
                {filteredRooms.length === 0 ? (
                  <div className="py-6 text-center text-[11px] text-[#9a8e76]">暂无已开凿僧房记录，达到第 9 阶后将从 #001 起依序开凿。</div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredRooms.map((r) => {
                      const isMine = Boolean(uid && r.ownerUid === uid);
                      const canEnter = canUserEnterCliffRoom(r, uid, userEmail);
                      return (
                        <div key={r.doorId} className="flex items-center justify-between rounded bg-[#121814] px-3 py-2 text-[11px]">
                          <div>
                            <div className="font-semibold text-[#f5e5c1]">
                              #{String(r.doorNumber).padStart(3, "0")} · {r.ownerName}
                            </div>
                            <div className="text-[10px] text-[#b4a78d]">
                              第 {r.floor} 层 · {r.titleDisplay || "隐名"} · {isMine ? "我的私有房间" : canEnter ? "已受邀可入室" : "私有锁定（需邀请）"}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onJumpToCliffDoor(r.doorNumber);
                            }}
                            className={`cursor-pointer rounded px-2 py-1 text-[10px] ${
                              canEnter ? "bg-[#2c3b31] text-[#e6be6a]" : "bg-[#2c211e] text-[#e8b4a6]"
                            }`}
                          >
                            {canEnter ? "前往推门" : "拜访门前"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "forest" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8ec198]/35 bg-[#1b271f] p-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#d9f2df]">功德林（第 12 阶种下第 1 棵树 · 之后每 +5,000 点再种 1 棵）</h3>
                  <p className="mt-1 text-[11px] text-[#b7ccbc]">
                    当前已种：{profile?.treesCount || 0} 棵 · 下棵树门槛：{nextTreeTarget} 点 · 空山道人每年静修满 {config.annualRingMinSitDays} 天增一圈年轮。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToForest();
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#3c6348] px-3 py-1.5 text-[11px] font-medium text-[#f1faf3]"
                >
                  <Trees className="h-3.5 w-3.5" /> 前往 3D 功德林
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {forestTrees.length === 0 ? (
                  <div className="col-span-full rounded-xl border border-[#d9ae5a]/20 bg-[#121814] p-6 text-center text-[11px] text-[#9b8f77]">
                    功德林内已有六株常青迎客松；首位修行者达到第 12 阶（7,200 点）后将自动挂牌落户首棵个人功德树。
                  </div>
                ) : (
                  forestTrees.map((tr) => (
                    <div key={tr.treeId} className="rounded-lg border border-[#8ec198]/25 bg-[#121814] p-3 text-[11px]">
                      <div className="font-semibold text-[#dff5e4]">
                        {tr.ownerName} · 第 {tr.treeIndex} 株
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#b4c7b8]">
                        植树日：{tr.plantedDate} · 植树称号：{tr.titleAtPlanting} · 年轮：{tr.annualRings} 圈
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "wall" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Dedication Wall */}
              <div className="space-y-3 rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                <div className="font-semibold text-[#f4e0b3]">回向墙（须绑定今日已完成的打坐/诵经）</div>
                <form onSubmit={handlePostWish} className="space-y-2">
                  <textarea
                    rows={2}
                    maxLength={160}
                    value={wishText}
                    onChange={(e) => setWishText(e.target.value)}
                    placeholder="写下一句清净回向（请勿承诺消灾、转运、治病等功效）"
                    className="w-full rounded-lg border border-[#d9ae5a]/30 bg-[#101713] p-2.5 text-xs text-[#f5e8cc] outline-none"
                  />
                  <div className="flex items-center justify-between">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#c7b99e]">
                      <input type="checkbox" checked={wishAnon} onChange={(e) => setWishAnon(e.target.checked)} />
                      匿名发布
                    </label>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-md bg-[#c9953c] px-3 py-1.5 text-[11px] font-semibold text-[#151d17]"
                    >
                      发布回向 (+2 点)
                    </button>
                  </div>
                </form>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {wallPosts.length === 0 ? (
                    <div className="py-6 text-center text-[11px] text-[#9a8e76]">今日暂无回向留言，愿此静坐清净自在。</div>
                  ) : (
                    wallPosts.map((p) => (
                      <div key={p.id} className="rounded-lg bg-[#121814] p-3 text-[11px]">
                        <div className="flex items-center justify-between text-[#c8b99b]">
                          <span>{p.authorName} · {p.localDate}</span>
                          <button
                            type="button"
                            onClick={() => onNotify(likeDedicationPost(p.id).message)}
                            className="flex cursor-pointer items-center gap-1 text-[#e6be6a] hover:underline"
                          >
                            <Sparkles className="h-3 w-3" /> 随喜 {p.likesCount}
                          </button>
                        </div>
                        <p className="mt-1.5 leading-5 text-[#f3e6cb]">{p.wishText}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Restrained Weekly Leaderboard ONLY */}
              <div className="space-y-3 rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-[#f4e0b3]">本周精进榜（仅统计周静修时长）</div>
                  <select
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                    className="rounded border border-[#d9ae5a]/30 bg-[#101713] px-2 py-1 text-[10px] text-[#e7d9bc]"
                  >
                    <option value="all">本周精进榜</option>
                    <option value="circle">共修小组榜</option>
                  </select>
                </div>
                <p className="text-[10px] text-[#a79b82]">
                  克制榜单原则：全平台绝不设立总功德排行榜；个人累计功德默认隐藏，仅按周展示静修分钟数并于每周一归零。
                </p>
                <div className="space-y-2">
                  {weeklyRanks.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-[#9a8e76]">本周尚无有效静修记录（单次须满 3 分钟）。</div>
                  ) : (
                    weeklyRanks.map((r, i) => (
                      <div key={r.uid} className="flex items-center justify-between rounded-lg bg-[#121814] px-3 py-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="w-5 text-center font-semibold text-[#e6be6a]">#{i + 1}</span>
                          <div>
                            <div className="font-medium text-[#f5e7c9]">{r.displayName}</div>
                            <div className="text-[10px] text-[#9b8f77]">第 {r.tierLevel} 阶 · {r.layTitleLabel}</div>
                          </div>
                        </div>
                        <span className="font-semibold text-[#a5dfb2]">{r.weeklyMinutes} 分钟</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "deeds" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#d9ae5a]/25 bg-[#19221c] p-4">
                <div className="flex items-center gap-2 font-semibold text-[#f4e0b3]">
                  <Heart className="h-4 w-4 text-[#e89f8f]" /> 线下善行打卡（管理员审核通过 +{config.goodDeedPts} 点 · 每周限 {config.goodDeedWeeklyMax} 次）
                </div>
                <p className="mt-1 text-[11px] text-[#b9ab92]">
                  审核通过的线下善行不占用每日 {config.dailyCap} 点上限；若查实伪造证据，将记入 <span className="text-[#f09b8b]">{config.fraudPenaltyPts} 点</span> 负数冲销流水。
                </p>
                <form onSubmit={handleSubmitDeed} className="mt-3 space-y-2.5">
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={deedDesc}
                    onChange={(e) => setDeedDesc(e.target.value)}
                    placeholder="请简要记录善行时间、地点与经过（至少 8 字）"
                    className="w-full rounded-lg border border-[#d9ae5a]/30 bg-[#101713] p-2.5 text-xs text-[#f5e8cc] outline-none"
                  />
                  <input
                    type="text"
                    maxLength={200}
                    value={deedEvidence}
                    onChange={(e) => setDeedEvidence(e.target.value)}
                    placeholder="佐证说明（如志愿服务记录编号或同行人描述，可选）"
                    className="w-full rounded-lg border border-[#d9ae5a]/30 bg-[#101713] px-3 py-2 text-xs text-[#f5e8cc] outline-none"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-lg bg-[#c9953c] px-4 py-2 text-xs font-semibold text-[#151d17]"
                  >
                    提交善行审核申请
                  </button>
                </form>
              </div>

              {/* Charity explicitly disabled notice */}
              <div className="flex items-start gap-2 rounded-xl border border-[#d9ae5a]/20 bg-[#121814] p-3.5 text-[11px] text-[#b8aa91]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#d4a852]" />
                <span>公益捐赠功能：按当前阶段方案规定暂不接入。</span>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-[#f4e0b3]">我的善行提交记录（{myDeeds.length}）</div>
                {myDeeds.map((d) => (
                  <div key={d.id} className="rounded-lg border border-[#d9ae5a]/20 bg-[#121814] p-3 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#f4e3bd]">{d.description}</span>
                      <span className={
                        d.status === "approved" ? "text-[#9be0ad]" :
                        d.status === "fraud" ? "text-[#f09b8b]" :
                        d.status === "rejected" ? "text-[#d0a095]" : "text-[#e6be6a]"
                      }>
                        {d.status === "approved" ? `已通过 +${d.pointsAwarded}` :
                         d.status === "fraud" ? `造假处罚 ${d.pointsAwarded}` :
                         d.status === "rejected" ? "已驳回" : "待审核"}
                      </span>
                    </div>
                    {d.reviewNote && <div className="mt-1 text-[10px] text-[#a59880]">审核备注：{d.reviewNote}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
