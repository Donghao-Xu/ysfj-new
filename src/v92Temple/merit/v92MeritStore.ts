import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "@/lib/firebase";
import type { RbacActorContext } from "../rbac/v92RbacTypes";
import { recordAuditLog } from "../rbac/v92RbacStore";
import {
  CLIFF_ROOM_MIN_TIER,
  DEFAULT_MERIT_CONFIG,
  FESTIVAL_TITLES,
  HONOR_DECORS,
  LADDER_TIERS,
  LAY_TITLE_LABELS,
  SPECIAL_TITLES,
  type CliffRoomInviteRecord,
  type CliffRoomInviteStatus,
  type CliffRoomRecord,
  type DailyMeritBucket,
  type DedicationPost,
  type GoodDeedSubmission,
  type LayTitleId,
  type MeritActionKind,
  type MeritConfig,
  type MeritLedgerEntry,
  type MeritProfile,
  type MeritTreeRecord,
  type NameplateTitleMode,
  type WeeklyRankEntry,
} from "./v92MeritTypes";

const CONFIG_LS_KEY = "v93_merit_config_v1";
const PROFILE_LS_PREFIX = "v93_merit_profile_";
const LEDGER_LS_PREFIX = "v93_merit_ledger_";
const CLIFF_ROOMS_LS_KEY = "v93_cliff_rooms_v1";
const CLIFF_INVITES_LS_KEY = "v93_cliff_invites_v1";
const FOREST_LS_KEY = "v93_merit_forest_v1";
const WALL_LS_KEY = "v93_dedication_wall_v1";
const DEEDS_LS_KEY = "v93_good_deeds_v1";
const RANK_LS_KEY = "v93_weekly_rank_v1";

type Listener = () => void;
const listeners = new Set<Listener>();
function notify() {
  listeners.forEach((fn) => fn());
}

export function subscribeMeritStore(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isVerifiedMember(): boolean {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
}

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getPrevLocalDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

export function getIsoWeekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function createEmptyDailyBucket(): DailyMeritBucket {
  return {
    meditation: 0,
    chanting: 0,
    offering: 0,
    morning: 0,
    social: 0,
    streakBonus: 0,
    totalCounted: 0,
    morningCheckInDone: false,
    morningPracticeDone: false,
    completedSessionToday: false,
    offeringDoneToday: false,
  };
}

export function createDefaultProfile(uid: string, displayName: string): MeritProfile {
  const now = Date.now();
  return {
    uid,
    displayName: (displayName || "云上行者").trim().slice(0, 32),
    registeredAtMs: now,
    totalMerit: 0,
    sitDaysCount: 0,
    recentSitDates: [],
    streakDays: 0,
    morningStreak: 0,
    eveningStreak: 0,
    lastSitDate: "",
    totalMeditationMinutes: 0,
    weeklyMinutes: 0,
    weekKey: getIsoWeekKey(),
    tierLevel: 1,
    layTitle: "none",
    specialTitles: [],
    festivalTitles: [],
    activeTitleMode: "lay",
    activeSpecialTitle: "",
    treesCount: 0,
    dedicationCount: 0,
    sutraCopyCount: 0,
    lectureListenCount: 0,
    goodDeedCount: 0,
    annualRings: 0,
    sitDaysThisYear: 0,
    currentYear: new Date().getFullYear(),
    lastLocalDate: getLocalDateKey(),
    dailyBucket: createEmptyDailyBucket(),
    updatedAt: now,
  };
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

export function loadMeritConfig(): MeritConfig {
  const cached = readJson<Partial<MeritConfig> | null>(CONFIG_LS_KEY, null);
  return { ...DEFAULT_MERIT_CONFIG, ...(cached || {}) };
}

export function rollProfileDate(profile: MeritProfile, now = new Date()): MeritProfile {
  const today = getLocalDateKey(now);
  const weekKey = getIsoWeekKey(now);
  const year = now.getFullYear();
  let next = profile;
  if (next.lastLocalDate !== today) {
    next = { ...next, lastLocalDate: today, dailyBucket: createEmptyDailyBucket() };
  }
  if (next.weekKey !== weekKey) {
    next = { ...next, weekKey, weeklyMinutes: 0 };
  }
  if (next.currentYear !== year) {
    next = { ...next, currentYear: year, sitDaysThisYear: 0 };
  }
  return next;
}

export function loadLocalMeritProfile(uid: string, displayName = "云上行者"): MeritProfile {
  const cached = readJson<MeritProfile | null>(`${PROFILE_LS_PREFIX}${uid}`, null);
  if (!cached) return createDefaultProfile(uid, displayName);
  return rollProfileDate({
    ...createDefaultProfile(uid, displayName),
    ...cached,
    dailyBucket: { ...createEmptyDailyBucket(), ...(cached.dailyBucket || {}) },
  });
}

export function loadLocalLedger(uid: string): MeritLedgerEntry[] {
  return readJson<MeritLedgerEntry[]>(`${LEDGER_LS_PREFIX}${uid}`, []);
}

export function loadLocalCliffRooms(): CliffRoomRecord[] {
  return readJson<CliffRoomRecord[]>(CLIFF_ROOMS_LS_KEY, []);
}

export function loadLocalMeritForest(): MeritTreeRecord[] {
  return readJson<MeritTreeRecord[]>(FOREST_LS_KEY, []);
}

export function loadLocalDedicationWall(): DedicationPost[] {
  return readJson<DedicationPost[]>(WALL_LS_KEY, []);
}

export function loadLocalGoodDeeds(): GoodDeedSubmission[] {
  return readJson<GoodDeedSubmission[]>(DEEDS_LS_KEY, []);
}

export function loadLocalWeeklyRanks(): WeeklyRankEntry[] {
  return readJson<WeeklyRankEntry[]>(RANK_LS_KEY, []);
}

export function getExpectedTreesCount(totalMerit: number, cfg: MeritConfig = DEFAULT_MERIT_CONFIG): number {
  if (totalMerit < cfg.firstTreeMerit) return 0;
  return 1 + Math.floor((totalMerit - cfg.firstTreeMerit) / Math.max(1000, cfg.nextTreeIntervalMerit));
}

export function getNextTreeMeritTarget(treesCount: number, cfg: MeritConfig = DEFAULT_MERIT_CONFIG): number {
  if (treesCount <= 0) return cfg.firstTreeMerit;
  return cfg.firstTreeMerit + treesCount * cfg.nextTreeIntervalMerit;
}

export function getStreakBonusPoints(streakDays: number, cfg: MeritConfig = DEFAULT_MERIT_CONFIG): number {
  if (streakDays >= 49) return cfg.streak49Bonus;
  if (streakDays >= 21) return cfg.streak21Bonus;
  if (streakDays >= 7) return cfg.streak7Bonus;
  return 0;
}

/** Strictly upward-only evaluation of 21-tier ladder + 5 lay titles + special titles */
export function evaluateTierAndTitles(profile: MeritProfile, cfg: MeritConfig = DEFAULT_MERIT_CONFIG): MeritProfile {
  const accountAgeDays = Math.max(0, Math.floor((Date.now() - profile.registeredAtMs) / 86400000));
  const treesCount = Math.max(profile.treesCount, getExpectedTreesCount(profile.totalMerit, cfg));

  let highestTier = profile.tierLevel;
  for (const t of LADDER_TIERS) {
    const meritOk = profile.totalMerit >= t.minMerit;
    const sitOk = profile.sitDaysCount >= t.minSitDays;
    const ageOk = accountAgeDays >= t.minAccountAgeDays;
    const treeOk = !t.requiresFirstTree || treesCount >= 1;
    if (meritOk && sitOk && ageOk && treeOk && t.level > highestTier) {
      highestTier = t.level;
    }
  }

  let layTitle: LayTitleId = profile.layTitle;
  const layRank: Record<LayTitleId, number> = {
    none: 0,
    jingzuo_jushi: 1,
    qingxiu_jushi: 2,
    yunshui_jushi: 3,
    guipu_jushi: 4,
    kongshan_daoren: 5,
  };
  for (const t of LADDER_TIERS) {
    if (t.level <= highestTier && t.layTitleGrant && layRank[t.layTitleGrant] > layRank[layTitle]) {
      layTitle = t.layTitleGrant;
    }
  }

  const specials = new Set(profile.specialTitles);
  if (profile.morningStreak >= 21) specials.add("chenzhongke");
  if (profile.eveningStreak >= 21) specials.add("yedengr");
  if (treesCount >= 10) specials.add("gongdelinzhu");
  if (profile.dedicationCount >= 100) specials.add("huixiangzhe");
  if (profile.sutraCopyCount >= 10) specials.add("chaojingren");
  if (profile.lectureListenCount >= 50) specials.add("tingjingke");
  if (profile.goodDeedCount >= 20) specials.add("xingshanzhe");

  let annualRings = profile.annualRings;
  if (layTitle === "kongshan_daoren" && profile.sitDaysThisYear >= cfg.annualRingMinSitDays) {
    annualRings = Math.max(annualRings, 1);
  }

  return {
    ...profile,
    tierLevel: highestTier,
    layTitle,
    treesCount,
    specialTitles: Array.from(specials),
    annualRings,
  };
}

export function resolveNameplateBottomLine(profile: MeritProfile): string {
  if (profile.activeTitleMode === "hidden") return "";
  if (profile.activeTitleMode === "tier") {
    return LADDER_TIERS[Math.min(20, Math.max(0, profile.tierLevel - 1))]?.name || "初入山门";
  }
  if (profile.activeTitleMode === "special" && profile.activeSpecialTitle) {
    const found =
      SPECIAL_TITLES.find((t) => t.id === profile.activeSpecialTitle) ||
      FESTIVAL_TITLES.find((t) => t.id === profile.activeSpecialTitle);
    if (found) return found.name;
  }
  return LAY_TITLE_LABELS[profile.layTitle] || "初学行者";
}

export function estimateDaysToNextTier(
  profile: MeritProfile,
  ledger: MeritLedgerEntry[],
  cfg: MeritConfig = DEFAULT_MERIT_CONFIG,
): { nextTierName: string; remainingMerit: number; avgDailyMerit: number; etaDays: number | null; maxed: boolean } {
  if (profile.tierLevel >= 21) {
    return { nextTierName: "空山道人（满阶护持）", remainingMerit: 0, avgDailyMerit: 0, etaDays: null, maxed: true };
  }
  const next = LADDER_TIERS[profile.tierLevel];
  const remaining = Math.max(0, next.minMerit - profile.totalMerit);
  const cutoff = Date.now() - 7 * 86400000;
  const recentGain = ledger
    .filter((e) => e.createdAt >= cutoff && e.delta > 0)
    .reduce((acc, e) => acc + e.delta, 0);
  const avg = Math.max(0, Number((recentGain / 7).toFixed(1)));
  if (remaining === 0) {
    return { nextTierName: next.name, remainingMerit: 0, avgDailyMerit: avg, etaDays: 0, maxed: false };
  }
  const baseline = avg >= 1 ? avg : Math.min(35, cfg.dailyCap);
  return {
    nextTierName: next.name,
    remainingMerit: remaining,
    avgDailyMerit: avg,
    etaDays: Math.ceil(remaining / baseline),
    maxed: false,
  };
}

/** Pure calibration helper for spec verification (15 / 35 / 60 pts/day -> Tier 21 timing) */
export function computeMeritCalibrationTable() {
  const tier9 = LADDER_TIERS[8];
  const tier12 = LADDER_TIERS[11];
  const tier21 = LADDER_TIERS[20];
  return [15, 35, 60].map((dailyPts) => ({
    dailyPts,
    daysToTier9: Math.ceil(tier9.minMerit / dailyPts),
    daysToTier12FirstTree: Math.ceil(tier12.minMerit / dailyPts),
    daysToTier21MeritOnly: Math.ceil(tier21.minMerit / dailyPts),
    yearsToTier21WithAgeGate: Number(Math.max(tier21.minMerit / dailyPts / 365, tier21.minAccountAgeDays / 365).toFixed(2)),
  }));
}

export interface AwardResult {
  ok: boolean;
  guestBlocked?: boolean;
  awarded: number;
  bonusAwarded: number;
  message: string;
  profile: MeritProfile | null;
  newTreesPlanted: MeritTreeRecord[];
}

function makeLedgerEntry(
  uid: string,
  action: MeritActionKind,
  delta: number,
  label: string,
  note: string,
  countsTowardDailyCap: boolean,
  operatorEmail?: string,
): MeritLedgerEntry {
  return {
    id: `led_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uid,
    action,
    delta,
    label: label.slice(0, 80),
    note: note.slice(0, 240),
    localDate: getLocalDateKey(),
    countsTowardDailyCap,
    operatorEmail,
    createdAt: Date.now(),
  };
}

function saveProfileAndLedgerLocal(profile: MeritProfile, ledger: MeritLedgerEntry[]) {
  writeJson(`${PROFILE_LS_PREFIX}${profile.uid}`, profile);
  writeJson(`${LEDGER_LS_PREFIX}${profile.uid}`, ledger.slice(0, 120));
  const ranks = loadLocalWeeklyRanks().filter((r) => r.uid !== profile.uid);
  if (profile.weeklyMinutes > 0) {
    ranks.push({
      uid: profile.uid,
      displayName: profile.displayName,
      weeklyMinutes: profile.weeklyMinutes,
      tierLevel: profile.tierLevel,
      layTitleLabel: LAY_TITLE_LABELS[profile.layTitle],
    });
  }
  ranks.sort((a, b) => b.weeklyMinutes - a.weeklyMinutes);
  writeJson(RANK_LS_KEY, ranks.slice(0, 50));
}

function autoPlantNewTrees(
  beforeCount: number,
  profile: MeritProfile,
  cfg: MeritConfig,
): MeritTreeRecord[] {
  const expected = getExpectedTreesCount(profile.totalMerit, cfg);
  if (expected <= beforeCount) return [];
  const forest = loadLocalMeritForest();
  const planted: MeritTreeRecord[] = [];
  for (let idx = beforeCount + 1; idx <= expected; idx++) {
    const slotIndex = forest.length + planted.length;
    const tree: MeritTreeRecord = {
      treeId: `tree_${profile.uid}_${idx}`,
      uid: profile.uid,
      ownerName: profile.displayName,
      treeIndex: idx,
      titleAtPlanting: LAY_TITLE_LABELS[profile.layTitle],
      plantedDate: getLocalDateKey(),
      meritAtPlanting: profile.totalMerit,
      annualRings: profile.annualRings,
      slotIndex,
      createdAt: Date.now(),
    };
    planted.push(tree);
    if (isVerifiedMember()) {
      void setDoc(doc(db, "meritForest", tree.treeId), {
        treeId: tree.treeId,
        uid: tree.uid,
        ownerName: tree.ownerName,
        treeIndex: tree.treeIndex,
        titleAtPlanting: tree.titleAtPlanting,
        plantedDate: tree.plantedDate,
        meritAtPlanting: tree.meritAtPlanting,
        annualRings: tree.annualRings,
        slotIndex: tree.slotIndex,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  }
  if (planted.length > 0) {
    writeJson(FOREST_LS_KEY, [...forest, ...planted].slice(0, 200));
  }
  return planted;
}

const cloudProfileExistsCache = new Set<string>();

function sanitizeProfileForCloud(profile: MeritProfile) {
  const safeName = (profile.displayName || "云上行者").trim().slice(0, 32) || "云上行者";
  const safeLayTitle = (profile.layTitle || "none").trim().slice(0, 40) || "none";
  const safeRegMs = Math.max(1, Math.round(profile.registeredAtMs || Date.now()));
  const safeTotal = Math.max(0, Math.min(500000, Math.round(profile.totalMerit || 0)));
  const safeTier = Math.max(1, Math.min(21, Math.round(profile.tierLevel || 1)));
  return {
    uid: profile.uid,
    displayName: safeName,
    registeredAtMs: safeRegMs,
    totalMerit: safeTotal,
    sitDaysCount: Math.max(0, Math.round(profile.sitDaysCount || 0)),
    recentSitDates: profile.recentSitDates.slice(-60),
    streakDays: Math.max(0, Math.round(profile.streakDays || 0)),
    morningStreak: Math.max(0, Math.round(profile.morningStreak || 0)),
    eveningStreak: Math.max(0, Math.round(profile.eveningStreak || 0)),
    lastSitDate: profile.lastSitDate || "",
    totalMeditationMinutes: Math.max(0, Math.round(profile.totalMeditationMinutes || 0)),
    weeklyMinutes: Math.max(0, Math.round(profile.weeklyMinutes || 0)),
    weekKey: profile.weekKey || getIsoWeekKey(),
    tierLevel: safeTier,
    layTitle: safeLayTitle,
    specialTitles: profile.specialTitles.slice(0, 30),
    festivalTitles: profile.festivalTitles.slice(0, 30),
    activeTitleMode: profile.activeTitleMode,
    activeSpecialTitle: profile.activeSpecialTitle || "",
    treesCount: Math.max(0, Math.round(profile.treesCount || 0)),
    dedicationCount: Math.max(0, Math.round(profile.dedicationCount || 0)),
    sutraCopyCount: Math.max(0, Math.round(profile.sutraCopyCount || 0)),
    lectureListenCount: Math.max(0, Math.round(profile.lectureListenCount || 0)),
    goodDeedCount: Math.max(0, Math.round(profile.goodDeedCount || 0)),
    annualRings: Math.max(0, Math.round(profile.annualRings || 0)),
    sitDaysThisYear: Math.max(0, Math.round(profile.sitDaysThisYear || 0)),
    currentYear: Math.round(profile.currentYear || new Date().getFullYear()),
    lastLocalDate: profile.lastLocalDate || getLocalDateKey(),
    dailyBucket: profile.dailyBucket,
    updatedAt: serverTimestamp(),
  };
}

async function persistProfileToCloud(profile: MeritProfile, newEntries: MeritLedgerEntry[]) {
  if (!isVerifiedMember() || !auth.currentUser) return;
  const uid = auth.currentUser.uid;
  try {
    const profRef = doc(db, "meritProfiles", uid);
    const payload = sanitizeProfileForCloud(profile);

    // Ensure the doc exists first with totalMerit == 0, tierLevel == 1 (firestore.rules create constraint)
    let cloudTotal = 0;
    let cloudTier = 1;
    let exists = false;
    const existingSnap = await getDoc(profRef);
    const d = existingSnap.exists() ? existingSnap.data() : undefined;
    if (d) {
      cloudTotal = Math.max(0, Math.round(Number(d.totalMerit || 0)));
      cloudTier = Math.max(1, Math.min(21, Math.round(Number(d.tierLevel || 1))));
      cloudProfileExistsCache.add(uid);
      exists = true;
    } else {
      await setDoc(profRef, {
        ...payload,
        totalMerit: 0,
        tierLevel: 1,
        layTitle: "none",
      });
      cloudProfileExistsCache.add(uid);
      exists = true;
    }

    // Step-sync totalMerit in chunks of <= 60 to always honor firestore.rules anti-cheat delta cap
    let currentTarget = Math.max(cloudTotal, payload.totalMerit);
    const stepTier = Math.max(cloudTier, payload.tierLevel);
    if (exists && currentTarget - cloudTotal > 60) {
      let cursor = cloudTotal;
      while (cursor < currentTarget) {
        cursor = Math.min(currentTarget, cursor + 60);
        await updateDoc(profRef, {
          ...payload,
          totalMerit: cursor,
          tierLevel: cursor === currentTarget ? stepTier : cloudTier,
        });
      }
      cloudTotal = currentTarget;
    }

    const batch = writeBatch(db);
    batch.set(
      profRef,
      {
        ...payload,
        totalMerit: currentTarget,
        tierLevel: stepTier,
      },
      { merge: true },
    );
    for (const entry of newEntries) {
      const safeDelta = Math.max(-200, Math.min(60, Math.round(entry.delta || 0)));
      const safeLabel = (entry.label || "修行记录").trim().slice(0, 80) || "修行记录";
      const safeDate = (entry.localDate || getLocalDateKey()).slice(0, 20);
      batch.set(doc(db, "meritLedger", entry.id), {
        id: entry.id,
        uid: entry.uid,
        action: entry.action,
        delta: safeDelta,
        label: safeLabel,
        note: (entry.note || "").slice(0, 120),
        localDate: safeDate,
        countsTowardDailyCap: Boolean(entry.countsTowardDailyCap),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    console.warn("merit profile sync skipped:", err);
  }
}

export async function syncMeritConfigFromCloud(): Promise<MeritConfig> {
  try {
    const snap = await getDoc(doc(db, "meritConfig", "global"));
    if (snap.exists()) {
      const d = snap.data();
      const merged: MeritConfig = {
        ...DEFAULT_MERIT_CONFIG,
        ...d,
        charityEnabled: false,
        updatedAt: Date.now(),
      };
      writeJson(CONFIG_LS_KEY, merged);
      notify();
      return merged;
    }
  } catch {
    // keep cached/default config
  }
  return loadMeritConfig();
}

export async function saveMeritConfig(
  actor: RbacActorContext,
  patch: Partial<MeritConfig>,
): Promise<{ ok: boolean; message: string; config: MeritConfig }> {
  if (!actor.isSuperAdmin) {
    void recordAuditLog({
      actor,
      action: "system.settings",
      target: "功德配置",
      summary: "非系统管理员尝试修改功德与僧房收费参数（已拒绝）",
      result: "denied",
    });
    return { ok: false, message: "仅系统管理员可调整功德规则与崖壁僧房收费。", config: loadMeritConfig() };
  }
  const prev = loadMeritConfig();
  const next: MeritConfig = {
    ...prev,
    ...patch,
    roomFeeUsd: Math.max(0, Math.min(999, Number(patch.roomFeeUsd ?? prev.roomFeeUsd))),
    dailyCap: Math.max(10, Math.min(200, Math.round(Number(patch.dailyCap ?? prev.dailyCap)))),
    version: prev.version + 1,
    charityEnabled: false,
    updatedAt: Date.now(),
    updatedBy: actor.email || actor.uid,
  };
  writeJson(CONFIG_LS_KEY, next);
  try {
    await setDoc(doc(db, "meritConfig", "global"), {
      ...next,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "meritConfig/global");
  }
  void recordAuditLog({
    actor,
    action: "system.settings",
    target: `功德配置 v${next.version}`,
    summary: `更新参数：每日上限 ${next.dailyCap} 点，崖壁僧房确认费 $${next.roomFeeUsd} USD`,
    result: "success",
  });
  notify();
  return { ok: true, message: `已保存功德体系配置 v${next.version}（仅对之后生效，不回溯撤销既有称号）`, config: next };
}

export async function syncMyMeritProfileFromCloud(): Promise<MeritProfile | null> {
  if (!isVerifiedMember() || !auth.currentUser) return null;
  const uid = auth.currentUser.uid;
  const fallbackName = auth.currentUser.displayName || auth.currentUser.email?.split("@")[0] || "云上行者";
  const local = loadLocalMeritProfile(uid, fallbackName);
  try {
    const snap = await getDoc(doc(db, "meritProfiles", uid));
    if (snap.exists()) {
      cloudProfileExistsCache.add(uid);
      const data = snap.data();
      const cloudUpdatedAtMs = data.updatedAt?.toMillis?.() ?? 0;
      const cloudTotal = Math.max(0, Math.round(Number(data.totalMerit || 0)));
      const localTotal = Math.max(0, Math.round(Number(local.totalMerit || 0)));

      // Never allow a stale lower cloud snapshot to silently wipe earned local points
      if (localTotal > cloudTotal && (local.updatedAt > cloudUpdatedAtMs || cloudTotal === 0)) {
        const mergedAhead: MeritProfile = rollProfileDate({
          ...createDefaultProfile(uid, fallbackName),
          ...data,
          ...local,
          uid,
          totalMerit: localTotal,
          tierLevel: Math.max(Number(data.tierLevel || 1), Number(local.tierLevel || 1)),
          dailyBucket:
            local.lastLocalDate === getLocalDateKey()
              ? { ...createEmptyDailyBucket(), ...(data.dailyBucket || {}), ...local.dailyBucket }
              : { ...createEmptyDailyBucket(), ...(data.dailyBucket || {}) },
          updatedAt: Date.now(),
        });
        writeJson(`${PROFILE_LS_PREFIX}${uid}`, mergedAhead);
        void persistProfileToCloud(mergedAhead, []);
        notify();
        return mergedAhead;
      }

      const loaded = rollProfileDate({
        ...createDefaultProfile(uid, fallbackName),
        ...data,
        uid,
        totalMerit: cloudTotal,
        updatedAt: cloudUpdatedAtMs || Date.now(),
        dailyBucket: { ...createEmptyDailyBucket(), ...(data.dailyBucket || {}) },
      });
      writeJson(`${PROFILE_LS_PREFIX}${uid}`, loaded);
      notify();
      return loaded;
    }
    await persistProfileToCloud(local, []);
    notify();
    return local;
  } catch {
    return local;
  }
}

export async function syncMyLedgerFromCloud(): Promise<MeritLedgerEntry[]> {
  if (!isVerifiedMember() || !auth.currentUser) return [];
  const uid = auth.currentUser.uid;
  try {
    const q = query(
      collection(db, "meritLedger"),
      where("uid", "==", uid),
      orderBy("createdAt", "desc"),
      limit(60),
    );
    const snap = await getDocs(q);
    const list: MeritLedgerEntry[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        uid: data.uid,
        action: data.action,
        delta: Number(data.delta || 0),
        label: String(data.label || ""),
        note: String(data.note || ""),
        localDate: String(data.localDate || ""),
        countsTowardDailyCap: Boolean(data.countsTowardDailyCap),
        operatorEmail: data.operatorEmail,
        createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
      };
    });
    writeJson(`${LEDGER_LS_PREFIX}${uid}`, list);
    notify();
    return list;
  } catch {
    return loadLocalLedger(uid);
  }
}

function applyCappedPoints(
  profile: MeritProfile,
  cfg: MeritConfig,
  rawPoints: number,
  bucketKey: "meditation" | "chanting" | "offering" | "morning" | "social",
  subCap: number,
): { awarded: number; nextBucket: DailyMeritBucket; bonusAwarded: number } {
  const b = { ...profile.dailyBucket };
  const subLeft = Math.max(0, subCap - b[bucketKey]);
  const totalLeft = Math.max(0, cfg.dailyCap - b.totalCounted);
  const awarded = Math.max(0, Math.min(rawPoints, subLeft, totalLeft));
  b[bucketKey] += awarded;
  b.totalCounted += awarded;

  let bonusAwarded = 0;
  if (bucketKey === "meditation" && b.streakBonus === 0) {
    const rawBonus = getStreakBonusPoints(profile.streakDays, cfg);
    const remainAfter = Math.max(0, cfg.dailyCap - b.totalCounted);
    bonusAwarded = Math.min(rawBonus, remainAfter);
    if (bonusAwarded > 0) {
      b.streakBonus += bonusAwarded;
      b.totalCounted += bonusAwarded;
    }
  }
  return { awarded, nextBucket: b, bonusAwarded };
}

function updateStreakOnSit(profile: MeritProfile, today: string): MeritProfile {
  if (profile.lastSitDate === today) return profile;
  const prev = getPrevLocalDateKey(today);
  const streakDays = profile.lastSitDate === prev ? profile.streakDays + 1 : 1;
  const recentSet = new Set([...profile.recentSitDates, today]);
  const recentSitDates = Array.from(recentSet).sort().slice(-60);
  const hour = new Date().getHours();
  const morningStreak = hour < 12 ? (profile.lastSitDate === prev ? profile.morningStreak + 1 : 1) : profile.morningStreak;
  const eveningStreak = hour >= 19 ? (profile.lastSitDate === prev ? profile.eveningStreak + 1 : 1) : profile.eveningStreak;
  return {
    ...profile,
    sitDaysCount: profile.sitDaysCount + 1,
    sitDaysThisYear: profile.sitDaysThisYear + 1,
    streakDays,
    morningStreak,
    eveningStreak,
    lastSitDate: today,
    recentSitDates,
  };
}

export function recordPracticeEvent(params: {
  action: "meditation" | "chanting" | "offering" | "morning" | "dedication";
  minutes?: number;
  note?: string;
  morningStep?: "checkIn" | "practice";
}): AwardResult {
  if (!isVerifiedMember() || !auth.currentUser) {
    return {
      ok: false,
      guestBlocked: true,
      awarded: 0,
      bonusAwarded: 0,
      message: "游客身份仅可浏览体验，登录注册后方可累积功德点与静修时间",
      profile: null,
      newTreesPlanted: [],
    };
  }
  const user = auth.currentUser;
  const cfg = loadMeritConfig();
  const today = getLocalDateKey();
  let profile = loadLocalMeritProfile(user.uid, user.displayName || user.email?.split("@")[0] || "云上行者");
  const ledger = loadLocalLedger(user.uid);
  const prevTreesCount = profile.treesCount;
  const newEntries: MeritLedgerEntry[] = [];
  let awarded = 0;
  let bonusAwarded = 0;
  let message = "";

  if (params.action === "meditation") {
    const mins = Math.floor(params.minutes || 0);
    if (mins < cfg.meditationMinMinutes) {
      return {
        ok: false,
        awarded: 0,
        bonusAwarded: 0,
        message: `单次静修不足 ${cfg.meditationMinMinutes} 分钟，不计入功德（可继续体验）`,
        profile,
        newTreesPlanted: [],
      };
    }
    profile = updateStreakOnSit(profile, today);
    profile.totalMeditationMinutes += mins;
    profile.weeklyMinutes += mins;
    const rawPts = mins * cfg.meditationPtsPerMin;
    const res = applyCappedPoints(profile, cfg, rawPts, "meditation", cfg.meditationDailyCap);
    awarded = res.awarded;
    bonusAwarded = res.bonusAwarded;
    profile.dailyBucket = { ...res.nextBucket, completedSessionToday: true, morningPracticeDone: true };
    if (awarded > 0) {
      newEntries.push(makeLedgerEntry(user.uid, "meditation", awarded, `静修打坐 ${mins} 分钟`, params.note || "完整计时整分钟计入", true));
    }
    if (bonusAwarded > 0) {
      newEntries.push(makeLedgerEntry(user.uid, "streak_bonus", bonusAwarded, `连续静修 ${profile.streakDays} 天奖励`, "仍受每日 60 点封顶限制", true));
    }
    message = awarded > 0
      ? `静修 ${mins} 分钟完成，功德 +${awarded}${bonusAwarded > 0 ? `（连修奖励 +${bonusAwarded}）` : ""}`
      : `静修 ${mins} 分钟已记录（今日打坐分项或总上限已达 ${cfg.dailyCap} 点）`;
  } else if (params.action === "chanting") {
    const res = applyCappedPoints(profile, cfg, cfg.chantingPtsPerComplete, "chanting", cfg.chantingDailyCap);
    awarded = res.awarded;
    profile.dailyBucket = { ...res.nextBucket, completedSessionToday: true, morningPracticeDone: true };
    profile.lectureListenCount += 1;
    if (awarded > 0) {
      newEntries.push(makeLedgerEntry(user.uid, "chanting", awarded, "诵经/听经完整 1 遍", params.note || "播放进度 ≥95%", true));
    }
    message = awarded > 0 ? `诵经圆满，功德 +${awarded}` : "诵经已记录（今日诵经分项或总上限已满）";
  } else if (params.action === "offering") {
    if (profile.dailyBucket.offeringDoneToday) {
      return { ok: true, awarded: 0, bonusAwarded: 0, message: "礼敬已完成（上香/供花/点灯每日合计首次 +5 点）", profile, newTreesPlanted: [] };
    }
    const res = applyCappedPoints(profile, cfg, cfg.offeringDailyPts, "offering", cfg.offeringDailyPts);
    awarded = res.awarded;
    profile.dailyBucket = { ...res.nextBucket, offeringDoneToday: true };
    if (awarded > 0) {
      newEntries.push(makeLedgerEntry(user.uid, "offering", awarded, "上香/供花/点灯礼敬", params.note || "三项合计每日首次", true));
    }
    message = awarded > 0 ? `礼敬圆满，功德 +${awarded}` : "礼敬已完成（今日总上限已达 60 点）";
  } else if (params.action === "morning") {
    if (params.morningStep === "checkIn") {
      profile.dailyBucket = { ...profile.dailyBucket, morningCheckInDone: true };
    } else {
      profile.dailyBucket = { ...profile.dailyBucket, morningPracticeDone: true };
    }
    if (!profile.dailyBucket.morningCheckInDone || !profile.dailyBucket.morningPracticeDone) {
      saveProfileAndLedgerLocal(profile, ledger);
      notify();
      return {
        ok: true,
        awarded: 0,
        bonusAwarded: 0,
        message: "晨课进度已记录：还需完成一段短坐或诵读方可领取晨课 +5 点",
        profile,
        newTreesPlanted: [],
      };
    }
    const res = applyCappedPoints(profile, cfg, cfg.morningDailyPts, "morning", cfg.morningDailyPts);
    awarded = res.awarded;
    profile.dailyBucket = res.nextBucket;
    if (awarded > 0) {
      newEntries.push(makeLedgerEntry(user.uid, "morning", awarded, "晨课签到与共修", "完成签到 + 短坐/诵读", true));
      message = `晨课圆满，功德 +${awarded}`;
    } else {
      message = "今日晨课已完成或总上限已满";
    }
  } else if (params.action === "dedication") {
    if (!profile.dailyBucket.completedSessionToday) {
      return {
        ok: false,
        awarded: 0,
        bonusAwarded: 0,
        message: "回向须绑定当日已完成的打坐或诵经记录",
        profile,
        newTreesPlanted: [],
      };
    }
    const res = applyCappedPoints(profile, cfg, cfg.dedicationPts, "social", cfg.socialCombinedDailyCap);
    awarded = res.awarded;
    profile.dailyBucket = res.nextBucket;
    profile.dedicationCount += 1;
    if (awarded > 0) {
      newEntries.push(makeLedgerEntry(user.uid, "dedication", awarded, "完成回向", params.note || "绑定今日修行记录", true));
      message = `回向已发布，功德 +${awarded}`;
    } else {
      message = "回向已发布（今日回向与分享合计已达 5 点上限）";
    }
  }

  profile.totalMerit += awarded + bonusAwarded;
  profile = evaluateTierAndTitles(profile, cfg);
  profile.updatedAt = Date.now();
  const nextLedger = [...newEntries, ...ledger];
  const newTreesPlanted = autoPlantNewTrees(prevTreesCount, profile, cfg);
  saveProfileAndLedgerLocal(profile, nextLedger);
  void persistProfileToCloud(profile, newEntries);
  notify();

  if (newTreesPlanted.length > 0) {
    message += ` · 功德林自动种下第 ${newTreesPlanted[0].treeIndex} 棵树！`;
  }
  return { ok: true, awarded, bonusAwarded, message, profile, newTreesPlanted };
}

export function updateProfileTitlePreference(mode: NameplateTitleMode, specialId = ""): MeritProfile | null {
  if (!isVerifiedMember() || !auth.currentUser) return null;
  const uid = auth.currentUser.uid;
  const cfg = loadMeritConfig();
  let profile = loadLocalMeritProfile(uid, auth.currentUser.displayName || "云上行者");
  profile = evaluateTierAndTitles({ ...profile, activeTitleMode: mode, activeSpecialTitle: specialId }, cfg);
  profile.updatedAt = Date.now();
  writeJson(`${PROFILE_LS_PREFIX}${uid}`, profile);
  void persistProfileToCloud(profile, []);
  // Also reflect on owner's cliffside door nameplate if owned
  const rooms = loadLocalCliffRooms();
  const ownRoom = rooms.find((r) => r.ownerUid === uid);
  if (ownRoom) {
    const titleDisplay = resolveNameplateBottomLine(profile);
    const updatedRooms = rooms.map((r) =>
      r.doorId === ownRoom.doorId ? { ...r, titleMode: mode, titleDisplay, updatedAt: Date.now() } : r,
    );
    writeJson(CLIFF_ROOMS_LS_KEY, updatedRooms);
    void updateDoc(doc(db, "cliffRooms", ownRoom.doorId), {
      titleMode: mode,
      titleDisplay,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
  notify();
  return profile;
}

export function updateMyMeritDisplayName(name: string): MeritProfile | null {
  if (!isVerifiedMember() || !auth.currentUser) return null;
  const cleanName = name.trim().slice(0, 32);
  if (!cleanName) return null;
  const uid = auth.currentUser.uid;
  const profile = loadLocalMeritProfile(uid, cleanName);
  const updated: MeritProfile = {
    ...profile,
    displayName: cleanName,
    updatedAt: Date.now(),
  };
  writeJson(`${PROFILE_LS_PREFIX}${uid}`, updated);
  void persistProfileToCloud(updated, []);

  // Also reflect owner name on owned cliffside retreat door nameplate (max 24 chars per rules)
  const rooms = loadLocalCliffRooms();
  const ownRoom = rooms.find((r) => r.ownerUid === uid);
  if (ownRoom) {
    const safeDoorName = cleanName.slice(0, 24);
    const updatedRooms = rooms.map((r) =>
      r.doorId === ownRoom.doorId ? { ...r, ownerName: safeDoorName, updatedAt: Date.now() } : r,
    );
    writeJson(CLIFF_ROOMS_LS_KEY, updatedRooms);
    void updateDoc(doc(db, "cliffRooms", ownRoom.doorId), {
      ownerName: safeDoorName,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
  notify();
  return updated;
}

export function claimFestivalTitle(titleId: string): { ok: boolean; message: string } {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请先登录注册后再领取节气纪念称号。" };
  }
  const spec = FESTIVAL_TITLES.find((t) => t.id === titleId);
  if (!spec) return { ok: false, message: "未找到该节气称号。" };
  const uid = auth.currentUser.uid;
  const profile = loadLocalMeritProfile(uid, auth.currentUser.displayName || "云上行者");
  if (profile.festivalTitles.includes(titleId)) {
    return { ok: true, message: `您已永久拥有「${spec.name}」` };
  }
  profile.festivalTitles = [...profile.festivalTitles, titleId];
  profile.updatedAt = Date.now();
  writeJson(`${PROFILE_LS_PREFIX}${uid}`, profile);
  void persistProfileToCloud(profile, []);
  notify();
  return { ok: true, message: `已永久获得节气纪念称号「${spec.name}」` };
}

// --- Cliffside Monastic Retreat Rooms (Sequential, Permanent, Tier 9 Gated) ---

export async function syncCliffRoomsFromCloud(): Promise<CliffRoomRecord[]> {
  try {
    const q = query(collection(db, "cliffRooms"), orderBy("doorNumber", "asc"), limit(120));
    const snap = await getDocs(q);
    const list: CliffRoomRecord[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        doorId: d.id,
        doorNumber: Number(x.doorNumber || 1),
        floor: Number(x.floor || 1),
        slot: Number(x.slot || 0),
        ownerUid: String(x.ownerUid || ""),
        ownerName: String(x.ownerName || "云上行者"),
        titleDisplay: String(x.titleDisplay || "清修居士"),
        titleMode: (x.titleMode || "lay") as NameplateTitleMode,
        material: x.material === "bronze" ? "bronze" : "wood",
        feePaidUsd: Number(x.feePaidUsd || 6),
        paymentOrderId: String(x.paymentOrderId || ""),
        paymentMode: "sandbox_confirmation",
        templateId: String(x.templateId || "default_stone"),
        unlockedHonorDecorIds: Array.isArray(x.unlockedHonorDecorIds) ? x.unlockedHonorDecorIds : [],
        purchasedPackIds: Array.isArray(x.purchasedPackIds) ? x.purchasedPackIds : [],
        customMusicName: String(x.customMusicName || ""),
        lastEnteredAtMs: Number(x.lastEnteredAtMs || Date.now()),
        createdAt: x.createdAt?.toMillis?.() ?? Date.now(),
        updatedAt: x.updatedAt?.toMillis?.() ?? Date.now(),
      };
    });
    writeJson(CLIFF_ROOMS_LS_KEY, list);
    notify();
    return list;
  } catch {
    return loadLocalCliffRooms();
  }
}

export async function applyForCliffRoom(params: {
  displayName: string;
  material: "wood" | "bronze";
  confirmedFeeUsd: number;
}): Promise<{ ok: boolean; message: string; room?: CliffRoomRecord }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请先完成注册并验证邮箱，游客不可申请后山崖壁僧房。" };
  }
  const uid = auth.currentUser.uid;
  const cfg = loadMeritConfig();
  const profile = loadLocalMeritProfile(uid, params.displayName || auth.currentUser.displayName || "云上行者");

  // Hard Gate: NEVER allow payment before Tier 9 清修客!
  if (profile.tierLevel < CLIFF_ROOM_MIN_TIER) {
    return {
      ok: false,
      message: `申请被拒绝：当前为第 ${profile.tierLevel} 阶，须达到第 ${CLIFF_ROOM_MIN_TIER} 阶「清修客 / 清修居士」方可申请。付费不可提前跳过门槛。`,
    };
  }

  const rooms = loadLocalCliffRooms();
  const existing = rooms.find((r) => r.ownerUid === uid);
  if (existing) {
    return { ok: false, message: `您已永久拥有第 ${String(existing.doorNumber).padStart(3, "0")} 号崖壁僧房，门牌永不回收。`, room: existing };
  }

  const nextNum = rooms.reduce((m, r) => Math.max(m, r.doorNumber), 0) + 1;
  const slotsPerFloor = 8;
  const floor = Math.floor((nextNum - 1) / slotsPerFloor) + 1;
  const slot = (nextNum - 1) % slotsPerFloor;
  const doorId = `cliff_${String(nextNum).padStart(3, "0")}`;
  const honorIds = HONOR_DECORS.filter((h) => profile.tierLevel >= h.requiredTier).map((h) => h.id);
  const feeToCharge = Number(cfg.roomFeeUsd ?? params.confirmedFeeUsd);

  const record: CliffRoomRecord = {
    doorId,
    doorNumber: nextNum,
    floor,
    slot,
    ownerUid: uid,
    ownerName: (params.displayName || profile.displayName).trim().slice(0, 24),
    titleDisplay: resolveNameplateBottomLine(profile) || "清修居士",
    titleMode: profile.activeTitleMode,
    material: params.material,
    feePaidUsd: feeToCharge,
    paymentOrderId: `ORDER_SANDBOX_${Date.now()}_${nextNum}`,
    paymentMode: "sandbox_confirmation",
    templateId: "default_stone",
    unlockedHonorDecorIds: honorIds,
    purchasedPackIds: [],
    customMusicName: "",
    lastEnteredAtMs: Date.now(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  try {
    await setDoc(doc(db, "cliffRooms", doorId), {
      doorId: record.doorId,
      doorNumber: record.doorNumber,
      floor: record.floor,
      slot: record.slot,
      ownerUid: record.ownerUid,
      ownerName: record.ownerName,
      titleDisplay: record.titleDisplay,
      titleMode: record.titleMode,
      material: record.material,
      feePaidUsd: record.feePaidUsd,
      paymentOrderId: record.paymentOrderId,
      paymentMode: record.paymentMode,
      templateId: record.templateId,
      unlockedHonorDecorIds: record.unlockedHonorDecorIds,
      purchasedPackIds: record.purchasedPackIds,
      customMusicName: record.customMusicName,
      lastEnteredAtMs: record.lastEnteredAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("cliffRoom cloud write failed, keeping local cache:", err);
  }

  writeJson(CLIFF_ROOMS_LS_KEY, [...rooms, record]);
  notify();
  return {
    ok: true,
    message: `恭喜落成！已为您依序开凿第 #${String(nextNum).padStart(3, "0")} 号崖壁僧房（第 ${floor} 层），永久保留不回收。`,
    room: record,
  };
}

export async function updateCliffRoomDecor(
  doorId: string,
  patch: Partial<Pick<CliffRoomRecord, "templateId" | "purchasedPackIds" | "customMusicName" | "material" | "lastEnteredAtMs">>,
): Promise<{ ok: boolean; message: string }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请登录后再布置崖壁僧房。" };
  }
  const rooms = loadLocalCliffRooms();
  const target = rooms.find((r) => r.doorId === doorId);
  if (!target || target.ownerUid !== auth.currentUser.uid) {
    return { ok: false, message: "只能布置您本人名下的崖壁僧房。" };
  }
  const updated: CliffRoomRecord = { ...target, ...patch, updatedAt: Date.now() };
  writeJson(CLIFF_ROOMS_LS_KEY, rooms.map((r) => (r.doorId === doorId ? updated : r)));
  try {
    await updateDoc(doc(db, "cliffRooms", doorId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // keep local update
  }
  notify();
  return { ok: true, message: "崖壁僧房布置已更新（仅改变视觉与氛围，不加速功德获取）" };
}

// --- Cliffside Room Private Invitations & Strict Access Control ---

export function normalizeInviteEmail(email?: string | null): string {
  return String(email || "").trim().toLowerCase();
}

export function makeInviteDocId(email: string): string {
  const norm = normalizeInviteEmail(email);
  const safe = norm.replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  // Keep deterministic, Firestore-safe ID strictly matching ^[a-zA-Z0-9_-]+$ and <= 120 chars
  return `inv_${safe.slice(0, 100) || "guest"}`;
}

export function loadLocalCliffInvites(): CliffRoomInviteRecord[] {
  return readJson<CliffRoomInviteRecord[]>(CLIFF_INVITES_LS_KEY, []);
}

function upsertLocalCliffInvite(inv: CliffRoomInviteRecord) {
  const list = loadLocalCliffInvites();
  const idx = list.findIndex((item) => item.doorId === inv.doorId && item.id === inv.id);
  const next = idx >= 0 ? list.map((item, i) => (i === idx ? inv : item)) : [inv, ...list];
  writeJson(CLIFF_INVITES_LS_KEY, next);
}

function parseCliffInviteDoc(id: string, x: Record<string, unknown>, doorIdFallback = ""): CliffRoomInviteRecord {
  const rawStatus = String(x.status || "pending");
  const status: CliffRoomInviteStatus =
    rawStatus === "accepted" || rawStatus === "declined" || rawStatus === "revoked"
      ? rawStatus
      : "pending";
  const createdTs = x.createdAt as { toMillis?: () => number } | number | undefined;
  const updatedTs = x.updatedAt as { toMillis?: () => number } | number | undefined;
  return {
    id,
    doorId: String(x.doorId || doorIdFallback),
    doorNumber: Number(x.doorNumber || 1),
    ownerUid: String(x.ownerUid || ""),
    ownerName: String(x.ownerName || "云上行者"),
    inviteeEmail: normalizeInviteEmail(String(x.inviteeEmail || "")),
    inviteeUid: String(x.inviteeUid || ""),
    inviteeName: String(x.inviteeName || ""),
    status,
    note: String(x.note || ""),
    createdAt: typeof createdTs === "number" ? createdTs : createdTs?.toMillis?.() ?? Date.now(),
    updatedAt: typeof updatedTs === "number" ? updatedTs : updatedTs?.toMillis?.() ?? Date.now(),
  };
}

export function getAcceptedCliffDoorIdsForUser(
  uid?: string | null,
  email?: string | null,
): Set<string> {
  const accepted = new Set<string>();
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return accepted;
  const normEmail = normalizeInviteEmail(email);
  for (const inv of loadLocalCliffInvites()) {
    if (inv.status !== "accepted") continue;
    if (inv.inviteeUid === cleanUid || (normEmail && inv.inviteeEmail === normEmail)) {
      accepted.add(inv.doorId);
    }
  }
  return accepted;
}

export function canUserEnterCliffRoom(
  room: CliffRoomRecord | null | undefined,
  uid?: string | null,
  email?: string | null,
): boolean {
  if (!room) return false;
  const cleanUid = String(uid || "").trim();
  if (!cleanUid) return false;
  if (room.ownerUid === cleanUid) return true;
  return getAcceptedCliffDoorIdsForUser(cleanUid, email).has(room.doorId);
}

export function getIncomingCliffInvitesForUser(
  uid?: string | null,
  email?: string | null,
): CliffRoomInviteRecord[] {
  const cleanUid = String(uid || "").trim();
  const normEmail = normalizeInviteEmail(email);
  if (!cleanUid && !normEmail) return [];
  return loadLocalCliffInvites().filter((inv) => {
    if (inv.status === "revoked") return false;
    return (
      (normEmail && inv.inviteeEmail === normEmail) ||
      (cleanUid && inv.inviteeUid === cleanUid)
    );
  });
}

export function getSentCliffInvitesForRoom(doorId: string): CliffRoomInviteRecord[] {
  return loadLocalCliffInvites()
    .filter((inv) => inv.doorId === doorId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function syncRoomInvitesForOwner(doorId: string): Promise<CliffRoomInviteRecord[]> {
  if (!isVerifiedMember() || !auth.currentUser) return getSentCliffInvitesForRoom(doorId);
  try {
    const q = query(collection(db, "cliffRooms", doorId, "invites"), limit(50));
    const snap = await getDocs(q);
    const fetched = snap.docs.map((d) =>
      parseCliffInviteDoc(d.id, d.data() as Record<string, unknown>, doorId),
    );
    const others = loadLocalCliffInvites().filter((item) => item.doorId !== doorId);
    writeJson(CLIFF_INVITES_LS_KEY, [...fetched, ...others]);
    notify();
    return fetched;
  } catch {
    return getSentCliffInvitesForRoom(doorId);
  }
}

export async function syncMyIncomingCliffInvites(
  uid?: string | null,
  email?: string | null,
): Promise<CliffRoomInviteRecord[]> {
  const normEmail = normalizeInviteEmail(email || auth.currentUser?.email);
  const cleanUid = String(uid || auth.currentUser?.uid || "").trim();
  if (!isVerifiedMember() || !normEmail || !cleanUid) {
    return getIncomingCliffInvitesForUser(cleanUid, normEmail);
  }
  const inviteId = makeInviteDocId(normEmail);
  const rooms = loadLocalCliffRooms();
  const fetched: CliffRoomInviteRecord[] = [];
  // Deterministic doc lookup avoids composite indexes and scales cheaply per room
  await Promise.all(
    rooms.slice(0, 60).map(async (room) => {
      if (room.ownerUid === cleanUid) return;
      try {
        const snap = await getDoc(doc(db, "cliffRooms", room.doorId, "invites", inviteId));
        if (snap.exists()) {
          fetched.push(
            parseCliffInviteDoc(snap.id, snap.data() as Record<string, unknown>, room.doorId),
          );
        }
      } catch {
        // Permission denied or offline simply means no invite for this room
      }
    }),
  );
  if (fetched.length > 0) {
    const keep = loadLocalCliffInvites().filter(
      (item) =>
        !(
          item.id === inviteId &&
          item.inviteeEmail === normEmail &&
          rooms.some((r) => r.doorId === item.doorId && r.ownerUid !== cleanUid)
        ),
    );
    writeJson(CLIFF_INVITES_LS_KEY, [...fetched, ...keep]);
    notify();
  }
  return getIncomingCliffInvitesForUser(cleanUid, normEmail);
}

export async function inviteGuestToCliffRoom(params: {
  doorId: string;
  inviteeEmail: string;
  note?: string;
}): Promise<{ ok: boolean; message: string; invite?: CliffRoomInviteRecord }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请先完成注册并验证邮箱后再发出邀请。" };
  }
  const normEmail = normalizeInviteEmail(params.inviteeEmail);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normEmail) || normEmail.length > 120) {
    return { ok: false, message: "请输入有效的受邀人电子邮箱地址。" };
  }
  const selfEmail = normalizeInviteEmail(auth.currentUser.email);
  if (selfEmail && normEmail === selfEmail) {
    return { ok: false, message: "您已是房间主人，无需邀请自己。" };
  }
  const room = loadLocalCliffRooms().find((r) => r.doorId === params.doorId);
  if (!room || room.ownerUid !== auth.currentUser.uid) {
    return { ok: false, message: "只有房间主人本人可以发送入室邀请。" };
  }
  const inviteId = makeInviteDocId(normEmail);
  const cleanNote = String(params.note || "").trim().slice(0, 120);
  const record: CliffRoomInviteRecord = {
    id: inviteId,
    doorId: room.doorId,
    doorNumber: room.doorNumber,
    ownerUid: room.ownerUid,
    ownerName: room.ownerName,
    inviteeEmail: normEmail,
    inviteeUid: "",
    inviteeName: "",
    status: "pending",
    note: cleanNote,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  try {
    const ref = doc(db, "cliffRooms", room.doorId, "invites", inviteId);
    const prev = await getDoc(ref);
    if (prev.exists()) {
      await updateDoc(ref, {
        status: "pending",
        note: cleanNote,
        inviteeUid: "",
        inviteeName: "",
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: record.id,
        doorId: record.doorId,
        doorNumber: record.doorNumber,
        ownerUid: record.ownerUid,
        ownerName: record.ownerName,
        inviteeEmail: record.inviteeEmail,
        inviteeUid: "",
        inviteeName: "",
        status: "pending",
        note: cleanNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("cliffRoom invite cloud write failed, keeping local cache:", err);
  }

  upsertLocalCliffInvite(record);
  notify();
  return {
    ok: true,
    message: `已向 ${normEmail} 发送第 #${String(room.doorNumber).padStart(3, "0")} 号僧房的私人邀请，对方接受后方可进入。`,
    invite: record,
  };
}

export async function respondToCliffRoomInvite(params: {
  doorId: string;
  inviteId: string;
  accept: boolean;
  displayName?: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请先登录并验证邮箱后再回应邀请。" };
  }
  const normEmail = normalizeInviteEmail(auth.currentUser.email);
  const list = loadLocalCliffInvites();
  const target = list.find((inv) => inv.doorId === params.doorId && inv.id === params.inviteId);
  if (!target || (normEmail && target.inviteeEmail !== normEmail)) {
    return { ok: false, message: "仅受邀本人可回应此邀请。" };
  }
  if (target.status !== "pending") {
    return { ok: false, message: "该邀请状态已变更，无法重复操作。" };
  }
  const nextStatus: CliffRoomInviteStatus = params.accept ? "accepted" : "declined";
  const inviteeName = (params.displayName || auth.currentUser.displayName || normEmail.split("@")[0] || "云上行者")
    .trim()
    .slice(0, 24);
  const updated: CliffRoomInviteRecord = {
    ...target,
    status: nextStatus,
    inviteeUid: auth.currentUser.uid,
    inviteeName,
    updatedAt: Date.now(),
  };

  try {
    await updateDoc(doc(db, "cliffRooms", target.doorId, "invites", target.id), {
      status: nextStatus,
      inviteeUid: auth.currentUser.uid,
      inviteeName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("cliffRoom invite response cloud write failed, keeping local cache:", err);
  }

  upsertLocalCliffInvite(updated);
  notify();
  return {
    ok: true,
    message: params.accept
      ? `已接受 ${target.ownerName} 的邀请，现在您可以推开 #${String(target.doorNumber).padStart(3, "0")} 号僧房入室参观。`
      : `已婉拒 #${String(target.doorNumber).padStart(3, "0")} 号僧房的邀请。`,
  };
}

export async function revokeCliffRoomInvite(params: {
  doorId: string;
  inviteId: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请先登录。" };
  }
  const room = loadLocalCliffRooms().find((r) => r.doorId === params.doorId);
  if (!room || room.ownerUid !== auth.currentUser.uid) {
    return { ok: false, message: "只有房间主人本人可以撤回邀请。" };
  }
  const list = loadLocalCliffInvites();
  const target = list.find((inv) => inv.doorId === params.doorId && inv.id === params.inviteId);
  if (!target) return { ok: false, message: "未找到对应邀请记录。" };
  const updated: CliffRoomInviteRecord = {
    ...target,
    status: "revoked",
    updatedAt: Date.now(),
  };
  try {
    await updateDoc(doc(db, "cliffRooms", target.doorId, "invites", target.id), {
      status: "revoked",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("cliffRoom invite revoke cloud write failed, keeping local cache:", err);
  }
  upsertLocalCliffInvite(updated);
  notify();
  return { ok: true, message: `已撤回对 ${target.inviteeEmail} 的邀请，对方将无法再进入该僧房。` };
}

// --- Merit Forest ---

export async function syncMeritForestFromCloud(): Promise<MeritTreeRecord[]> {
  try {
    const q = query(collection(db, "meritForest"), orderBy("slotIndex", "asc"), limit(120));
    const snap = await getDocs(q);
    const list: MeritTreeRecord[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        treeId: d.id,
        uid: String(x.uid || ""),
        ownerName: String(x.ownerName || "云上行者"),
        treeIndex: Number(x.treeIndex || 1),
        titleAtPlanting: String(x.titleAtPlanting || "林下居士"),
        plantedDate: String(x.plantedDate || ""),
        meritAtPlanting: Number(x.meritAtPlanting || 7200),
        annualRings: Number(x.annualRings || 0),
        slotIndex: Number(x.slotIndex || 0),
        createdAt: x.createdAt?.toMillis?.() ?? Date.now(),
      };
    });
    writeJson(FOREST_LS_KEY, list);
    notify();
    return list;
  } catch {
    return loadLocalMeritForest();
  }
}

// --- Dedication Wall ---

export async function syncDedicationWallFromCloud(): Promise<DedicationPost[]> {
  try {
    const q = query(collection(db, "dedicationWall"), orderBy("createdAt", "desc"), limit(60));
    const snap = await getDocs(q);
    const list: DedicationPost[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        uid: String(x.uid || ""),
        authorName: String(x.authorName || "匿名行者"),
        anonymous: Boolean(x.anonymous),
        wishText: String(x.wishText || ""),
        meritSnapshot: Number(x.meritSnapshot || 0),
        localDate: String(x.localDate || ""),
        featured: Boolean(x.featured),
        likesCount: Number(x.likesCount || 0),
        likedByUids: Array.isArray(x.likedByUids) ? x.likedByUids : [],
        createdAt: x.createdAt?.toMillis?.() ?? Date.now(),
      };
    });
    writeJson(WALL_LS_KEY, list);
    notify();
    return list;
  } catch {
    return loadLocalDedicationWall();
  }
}

const FORBIDDEN_EFFICACY_WORDS = ["消灾", "转运", "治病", "包发财", "必中", "灵验保佑"];

export async function postDedicationWish(params: {
  wishText: string;
  anonymous: boolean;
}): Promise<{ ok: boolean; message: string }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "游客不可发布回向，请先登录注册。" };
  }
  const clean = params.wishText.trim().slice(0, 160);
  if (clean.length < 4) return { ok: false, message: "请输入至少 4 个字的回向心愿。" };
  if (FORBIDDEN_EFFICACY_WORDS.some((w) => clean.includes(w))) {
    return { ok: false, message: "请避免使用承诺现实功效的词语（如消灾、转运、治病）。" };
  }
  const award = recordPracticeEvent({ action: "dedication", note: clean });
  if (!award.ok) return { ok: false, message: award.message };

  const user = auth.currentUser;
  const authorName = params.anonymous ? "匿名行者" : (user.displayName || user.email?.split("@")[0] || "云上行者").slice(0, 24);
  const post: DedicationPost = {
    id: `ded_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    uid: user.uid,
    authorName,
    anonymous: params.anonymous,
    wishText: clean,
    meritSnapshot: award.profile?.dailyBucket.totalCounted ?? 0,
    localDate: getLocalDateKey(),
    featured: false,
    likesCount: 0,
    likedByUids: [],
    createdAt: Date.now(),
  };

  try {
    await setDoc(doc(db, "dedicationWall", post.id), {
      id: post.id,
      uid: post.uid,
      authorName: post.authorName,
      anonymous: post.anonymous,
      wishText: post.wishText,
      meritSnapshot: post.meritSnapshot,
      localDate: post.localDate,
      featured: false,
      likesCount: 0,
      likedByUids: [],
      createdAt: serverTimestamp(),
    });
  } catch {
    // keep local cache
  }
  const list = loadLocalDedicationWall();
  writeJson(WALL_LS_KEY, [post, ...list].slice(0, 80));
  notify();
  return { ok: true, message: award.message };
}

export function likeDedicationPost(postId: string): { ok: boolean; message: string } {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "请登录后再随喜点赞。" };
  }
  const uid = auth.currentUser.uid;
  const list = loadLocalDedicationWall();
  const target = list.find((p) => p.id === postId);
  if (!target) return { ok: false, message: "未找到该条回向。" };
  if (target.uid === uid) return { ok: false, message: "不能给自己的回向点赞（防刷机制）。" };
  if (target.likedByUids.includes(uid)) return { ok: false, message: "您已随喜过该条回向。" };
  const next = list.map((p) =>
    p.id === postId ? { ...p, likesCount: p.likesCount + 1, likedByUids: [...p.likedByUids, uid].slice(0, 50) } : p,
  );
  writeJson(WALL_LS_KEY, next);
  notify();
  return { ok: true, message: "已随喜赞叹（不计自赞）" };
}

// --- Good Deeds (Offline Review + Anti-Fraud Penalty -50) ---

export async function submitGoodDeed(params: {
  description: string;
  evidenceNote: string;
  evidenceImageDataUrl?: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!isVerifiedMember() || !auth.currentUser) {
    return { ok: false, message: "游客不可提交线下善行打卡，请先登录注册。" };
  }
  const desc = params.description.trim().slice(0, 300);
  if (desc.length < 8) return { ok: false, message: "请填写至少 8 个字的善行经过说明。" };
  const cfg = loadMeritConfig();
  const weekKey = getIsoWeekKey();
  const all = loadLocalGoodDeeds();
  const myThisWeek = all.filter((d) => d.uid === auth.currentUser!.uid && d.weekKey === weekKey && d.status !== "rejected");
  if (myThisWeek.length >= cfg.goodDeedWeeklyMax) {
    return { ok: false, message: `本周已提交 ${cfg.goodDeedWeeklyMax} 次善行打卡，下周一重置。` };
  }
  const deed: GoodDeedSubmission = {
    id: `deed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    uid: auth.currentUser.uid,
    authorName: (auth.currentUser.displayName || auth.currentUser.email?.split("@")[0] || "云上行者").slice(0, 24),
    description: desc,
    evidenceNote: params.evidenceNote.trim().slice(0, 200),
    evidenceImageDataUrl: (params.evidenceImageDataUrl || "").slice(0, 60000),
    weekKey,
    status: "pending",
    pointsAwarded: 0,
    reviewNote: "",
    reviewedBy: "",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  try {
    await setDoc(doc(db, "goodDeeds", deed.id), {
      id: deed.id,
      uid: deed.uid,
      authorName: deed.authorName,
      description: deed.description,
      evidenceNote: deed.evidenceNote,
      weekKey: deed.weekKey,
      status: "pending",
      pointsAwarded: 0,
      reviewNote: "",
      reviewedBy: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // keep local queue
  }
  writeJson(DEEDS_LS_KEY, [deed, ...all].slice(0, 100));
  notify();
  return { ok: true, message: "善行打卡已提交，待管理员审核通过后发放 +10 点（不占每日 60 上限）" };
}

export async function syncGoodDeedsFromCloud(forAdmin: boolean): Promise<GoodDeedSubmission[]> {
  if (!isVerifiedMember() || !auth.currentUser) return [];
  try {
    const q = forAdmin
      ? query(collection(db, "goodDeeds"), orderBy("createdAt", "desc"), limit(80))
      : query(collection(db, "goodDeeds"), where("uid", "==", auth.currentUser.uid), orderBy("createdAt", "desc"), limit(40));
    const snap = await getDocs(q);
    const list: GoodDeedSubmission[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        uid: String(x.uid || ""),
        authorName: String(x.authorName || ""),
        description: String(x.description || ""),
        evidenceNote: String(x.evidenceNote || ""),
        evidenceImageDataUrl: "",
        weekKey: String(x.weekKey || ""),
        status: (x.status || "pending") as GoodDeedSubmission["status"],
        pointsAwarded: Number(x.pointsAwarded || 0),
        reviewNote: String(x.reviewNote || ""),
        reviewedBy: String(x.reviewedBy || ""),
        createdAt: x.createdAt?.toMillis?.() ?? Date.now(),
        updatedAt: x.updatedAt?.toMillis?.() ?? Date.now(),
      };
    });
    writeJson(DEEDS_LS_KEY, list);
    notify();
    return list;
  } catch {
    return loadLocalGoodDeeds();
  }
}

export async function reviewGoodDeed(
  actor: RbacActorContext,
  deedId: string,
  decision: "approved" | "rejected" | "fraud",
  reviewNote: string,
): Promise<{ ok: boolean; message: string }> {
  const canReview = actor.isSuperAdmin || actor.permissions.has("service.handle") || actor.permissions.has("operations.manage");
  if (!canReview) {
    void recordAuditLog({
      actor,
      action: "service.handle",
      target: deedId,
      summary: "无权审核线下善行打卡（已拒绝）",
      result: "denied",
    });
    return { ok: false, message: "当前账号无善行审核权限。" };
  }
  const cfg = loadMeritConfig();
  const list = loadLocalGoodDeeds();
  const target = list.find((d) => d.id === deedId);
  if (!target) return { ok: false, message: "未找到该条善行记录。" };
  if (target.status !== "pending") return { ok: false, message: "该记录已审核完毕。" };

  const delta = decision === "approved" ? cfg.goodDeedPts : decision === "fraud" ? cfg.fraudPenaltyPts : 0;
  const updated: GoodDeedSubmission = {
    ...target,
    status: decision,
    pointsAwarded: delta,
    reviewNote: reviewNote.trim().slice(0, 160),
    reviewedBy: actor.email || actor.uid,
    updatedAt: Date.now(),
  };
  writeJson(DEEDS_LS_KEY, list.map((d) => (d.id === deedId ? updated : d)));

  try {
    await updateDoc(doc(db, "goodDeeds", deedId), {
      status: decision,
      pointsAwarded: delta,
      reviewNote: updated.reviewNote,
      reviewedBy: updated.reviewedBy,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // keep local update
  }

  if (delta !== 0) {
    const entry = makeLedgerEntry(
      target.uid,
      decision === "approved" ? "good_deed" : "fraud_penalty",
      delta,
      decision === "approved" ? "线下善行审核通过" : "善行造假处罚（负数冲销）",
      updated.reviewNote || target.description.slice(0, 60),
      false,
      actor.email,
    );
    try {
      await addDoc(collection(db, "meritLedger"), {
        id: entry.id,
        uid: entry.uid,
        action: entry.action,
        delta: entry.delta,
        label: entry.label,
        note: entry.note,
        localDate: entry.localDate,
        countsTowardDailyCap: false,
        operatorEmail: entry.operatorEmail || "",
        createdAt: serverTimestamp(),
      });
    } catch {
      // ignore offline
    }
    // Update user's local cache if same browser
    const userProf = loadLocalMeritProfile(target.uid, target.authorName);
    userProf.totalMerit = Math.max(0, userProf.totalMerit + delta);
    if (decision === "approved") userProf.goodDeedCount += 1;
    const evaluated = evaluateTierAndTitles(userProf, cfg);
    const prevLedger = loadLocalLedger(target.uid);
    saveProfileAndLedgerLocal(evaluated, [entry, ...prevLedger]);
  }

  void recordAuditLog({
    actor,
    action: "service.handle",
    target: `善行 ${deedId}`,
    summary: `审核结论：${decision}（功德变动 ${delta > 0 ? `+${delta}` : delta}）`,
    result: "success",
  });
  notify();
  return {
    ok: true,
    message:
      decision === "approved"
        ? `已通过审核，发放 +${cfg.goodDeedPts} 功德点`
        : decision === "fraud"
          ? `已标记造假并记入 ${cfg.fraudPenaltyPts} 点负数冲销流水`
          : "已驳回该善行申请",
  };
}
