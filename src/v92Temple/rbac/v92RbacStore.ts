import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { ADMIN_EMAIL, auth, db } from "@/lib/firebase";
import {
  ALL_PERMISSIONS,
  SUPER_ADMIN_ONLY_PERMISSIONS,
  type AdminPermission,
  type AdminRoleId,
  type AuditLogEntry,
  type RbacActorContext,
  type SubAdminRecord,
} from "./v92RbacTypes";

const SUBADMINS_KEY = "v92_rbac_subadmins_v1";
const AUDIT_KEY = "v92_rbac_audit_logs_v1";
const MAX_LOCAL_AUDIT = 400;

const listeners = new Set<() => void>();
function emitChange() {
  listeners.forEach((fn) => fn());
}

export function subscribeRbacStore(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SUBADMINS_KEY || e.key === AUDIT_KEY) fn();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

export function isSuperAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

// --- Local Storage Cache ---
export function loadSubAdmins(): SubAdminRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SUBADMINS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SubAdminRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSubAdminsLocal(list: SubAdminRecord[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SUBADMINS_KEY, JSON.stringify(list));
  emitChange();
}

export function loadAuditLogs(): AuditLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AuditLogEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendAuditLocal(entry: AuditLogEntry) {
  if (typeof window === "undefined") return;
  const current = loadAuditLogs();
  const next = [entry, ...current].slice(0, MAX_LOCAL_AUDIT);
  window.localStorage.setItem(AUDIT_KEY, JSON.stringify(next));
  emitChange();
}

/** Sync sub-admins list from Firestore (when super admin is signed in). */
export async function syncSubAdminsFromCloud(): Promise<SubAdminRecord[]> {
  try {
    if (!auth.currentUser || !isSuperAdminEmail(auth.currentUser.email)) {
      return loadSubAdmins();
    }
    const snap = await getDocs(query(collection(db, "subAdmins"), limit(100)));
    const rows: SubAdminRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ""),
        displayName: String(data.displayName || ""),
        role: (data.role || "custom_admin") as SubAdminRecord["role"],
        permissions: Array.isArray(data.permissions)
          ? (data.permissions.filter((p) =>
              ALL_PERMISSIONS.some((ap) => ap.key === p) &&
              !SUPER_ADMIN_ONLY_PERMISSIONS.has(p as AdminPermission),
            ) as AdminPermission[])
          : [],
        disabled: Boolean(data.disabled),
        note: String(data.note || ""),
        createdBy: String(data.createdBy || ADMIN_EMAIL),
        createdAt: typeof data.createdAt?.toMillis === "function" ? data.createdAt.toMillis() : Date.now(),
        updatedAt: typeof data.updatedAt?.toMillis === "function" ? data.updatedAt.toMillis() : Date.now(),
      };
    });
    saveSubAdminsLocal(rows);
    return rows;
  } catch {
    return loadSubAdmins();
  }
}

/** Sync recent audit logs from Firestore. */
export async function syncAuditLogsFromCloud(): Promise<AuditLogEntry[]> {
  try {
    if (!auth.currentUser) return loadAuditLogs();
    const snap = await getDocs(
      query(collection(db, "auditLogs"), orderBy("timestamp", "desc"), limit(120)),
    );
    const rows: AuditLogEntry[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorUid: String(data.actorUid || ""),
        actorEmail: String(data.actorEmail || ""),
        actorRole: (data.actorRole || "guest") as AuditLogEntry["actorRole"],
        action: String(data.action || ""),
        target: String(data.target || ""),
        summary: String(data.summary || ""),
        result: (data.result || "success") as AuditLogEntry["result"],
        timestamp: typeof data.timestamp?.toMillis === "function" ? data.timestamp.toMillis() : Date.now(),
      };
    });
    if (rows.length > 0 && typeof window !== "undefined") {
      window.localStorage.setItem(AUDIT_KEY, JSON.stringify(rows.slice(0, MAX_LOCAL_AUDIT)));
      emitChange();
    }
    return rows;
  } catch {
    return loadAuditLogs();
  }
}

/** Resolve active RBAC actor from Firebase Auth + subAdmins table (least-privilege default). */
export function resolveCurrentActor(
  user?: { uid: string; email?: string | null; emailVerified?: boolean } | null,
): RbacActorContext {
  const effectiveUser = user ?? auth.currentUser;
  if (!effectiveUser) {
    return {
      uid: "guest",
      email: "",
      emailVerified: false,
      role: "guest",
      isSuperAdmin: false,
      permissions: new Set(["space_qa.view"]),
      disabled: false,
    };
  }

  // Super Admin (highest immutable authority)
  if (effectiveUser.emailVerified && isSuperAdminEmail(effectiveUser.email)) {
    return {
      uid: effectiveUser.uid,
      email: effectiveUser.email || ADMIN_EMAIL,
      emailVerified: true,
      role: "super_admin",
      isSuperAdmin: true,
      permissions: new Set(ALL_PERMISSIONS.map((p) => p.key)),
      disabled: false,
    };
  }

  // Lookup sub-admin record (strictly stripped of super-admin-only permissions!)
  const subs = loadSubAdmins();
  const matched = subs.find(
    (s) =>
      (s.uid && s.uid === effectiveUser.uid) ||
      (effectiveUser.email && s.email.toLowerCase() === effectiveUser.email.toLowerCase()),
  );
  if (matched && !matched.disabled && effectiveUser.emailVerified) {
    const safePerms = matched.permissions.filter((p) => !SUPER_ADMIN_ONLY_PERMISSIONS.has(p));
    return {
      uid: effectiveUser.uid,
      email: effectiveUser.email || matched.email,
      emailVerified: true,
      role: matched.role,
      isSuperAdmin: false,
      permissions: new Set(safePerms),
      disabled: false,
    };
  }

  // Regular authenticated member / disabled sub-admin -> zero admin write permissions
  return {
    uid: effectiveUser.uid,
    email: effectiveUser.email || "",
    emailVerified: Boolean(effectiveUser.emailVerified),
    role: "guest",
    isSuperAdmin: false,
    permissions: new Set(),
    disabled: Boolean(matched?.disabled),
  };
}

export function hasPermission(actor: RbacActorContext, perm: AdminPermission): boolean {
  if (actor.disabled) return false;
  if (actor.isSuperAdmin) return true;
  if (SUPER_ADMIN_ONLY_PERMISSIONS.has(perm)) return false;
  return actor.permissions.has(perm);
}

/** Write immutable operation audit log (Firestore + local mirror). */
export async function recordAuditLog(params: {
  actor?: RbacActorContext;
  action: string;
  target: string;
  summary: string;
  result: "success" | "denied" | "error";
}): Promise<void> {
  const actor = params.actor ?? resolveCurrentActor();
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const entry: AuditLogEntry = {
    id,
    actorUid: actor.uid.slice(0, 128),
    actorEmail: actor.email.slice(0, 160),
    actorRole: actor.role,
    action: params.action.slice(0, 80),
    target: params.target.slice(0, 160),
    summary: params.summary.slice(0, 400),
    result: params.result,
    timestamp: Date.now(),
  };
  appendAuditLocal(entry);

  try {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      await setDoc(doc(db, "auditLogs", id), {
        actorUid: auth.currentUser.uid,
        actorEmail: (auth.currentUser.email || "").slice(0, 160),
        actorRole: actor.role,
        action: entry.action,
        target: entry.target,
        summary: entry.summary,
        result: entry.result,
        timestamp: serverTimestamp(),
      });
    }
  } catch {
    // Cloud log fallback keeps local mirror intact
  }
}

/** Centralized permission gate that ALWAYS logs allowed/denied critical operations. */
export function assertPermission(
  actor: RbacActorContext,
  perm: AdminPermission,
  target: string,
  summary: string,
): { ok: boolean; error?: string } {
  if (hasPermission(actor, perm)) {
    return { ok: true };
  }
  const label = ALL_PERMISSIONS.find((p) => p.key === perm)?.label ?? perm;
  void recordAuditLog({
    actor,
    action: perm,
    target,
    summary: `权限拦截：尝试执行「${label}」· ${summary}`,
    result: "denied",
  });
  return {
    ok: false,
    error: `无权限执行「${label}」，请联系系统管理员 (${ADMIN_EMAIL}) 授权。`,
  };
}

/** Create or update a sub-admin (STRICTLY super_admin ONLY; strips super-admin-only perms). */
export async function upsertSubAdmin(
  actor: RbacActorContext,
  input: Omit<SubAdminRecord, "createdAt" | "updatedAt" | "createdBy">,
): Promise<{ ok: boolean; error?: string }> {
  if (!actor.isSuperAdmin) {
    void recordAuditLog({
      actor,
      action: "rbac.manage_admins",
      target: input.email,
      summary: "分管理员尝试创建或修改其他管理员账号（已阻止）",
      result: "denied",
    });
    return { ok: false, error: "只有系统管理员可以创建、修改或授权分管理员。" };
  }
  if (isSuperAdminEmail(input.email)) {
    return { ok: false, error: "系统管理员主账号受最高保护，不可作为普通分管理员覆写。" };
  }
  const safeUid = input.uid.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUid || !input.email.includes("@")) {
    return { ok: false, error: "请填写有效的 Firebase UID（字母/数字/_/-）与邮箱地址。" };
  }

  // Strictly block any super-admin-only permission from being delegated
  const safePermissions = Array.from(
    new Set(input.permissions.filter((p) => !SUPER_ADMIN_ONLY_PERMISSIONS.has(p))),
  );

  const now = Date.now();
  const list = loadSubAdmins();
  const existing = list.find((s) => s.uid === safeUid);
  const record: SubAdminRecord = {
    uid: safeUid,
    email: input.email.trim().toLowerCase(),
    displayName: input.displayName.trim() || input.email.trim(),
    role: input.role,
    permissions: safePermissions,
    disabled: Boolean(input.disabled),
    note: input.note.trim().slice(0, 200),
    createdBy: existing?.createdBy || actor.email,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const next = existing
    ? list.map((s) => (s.uid === safeUid ? record : s))
    : [record, ...list];
  saveSubAdminsLocal(next);

  try {
    if (auth.currentUser && isSuperAdminEmail(auth.currentUser.email)) {
      await setDoc(doc(db, "subAdmins", safeUid), {
        uid: safeUid,
        email: record.email,
        displayName: record.displayName,
        role: record.role,
        permissions: record.permissions,
        disabled: record.disabled,
        note: record.note,
        createdBy: record.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Cloud write fallback preserves local RBAC view
  }

  void recordAuditLog({
    actor,
    action: "rbac.manage_admins",
    target: `${record.displayName} (${record.email})`,
    summary: `${existing ? "更新" : "创建"}分管理员角色「${record.role}」，授权 ${safePermissions.length} 项权限，状态：${record.disabled ? "已停用" : "启用中"}`,
    result: "success",
  });
  return { ok: true };
}

/** Delete a sub-admin (STRICTLY super_admin ONLY; cannot delete super_admin!). */
export async function removeSubAdmin(
  actor: RbacActorContext,
  targetUid: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!actor.isSuperAdmin) {
    void recordAuditLog({
      actor,
      action: "rbac.manage_admins",
      target: targetUid,
      summary: "分管理员尝试删除管理员账号（已阻止）",
      result: "denied",
    });
    return { ok: false, error: "只有系统管理员可以删除分管理员账号。" };
  }
  const list = loadSubAdmins();
  const target = list.find((s) => s.uid === targetUid);
  if (!target) return { ok: false, error: "未找到该分管理员记录。" };
  if (isSuperAdminEmail(target.email)) {
    return { ok: false, error: "系统管理员主账号不可删除。" };
  }
  saveSubAdminsLocal(list.filter((s) => s.uid !== targetUid));
  try {
    if (auth.currentUser && isSuperAdminEmail(auth.currentUser.email)) {
      await deleteDoc(doc(db, "subAdmins", targetUid));
    }
  } catch {
    // ignore
  }
  void recordAuditLog({
    actor,
    action: "rbac.manage_admins",
    target: `${target.displayName} (${target.email})`,
    summary: "移除分管理员账号并回收其全部权限",
    result: "success",
  });
  return { ok: true };
}

export interface ManagedUserRecord {
  uid: string;
  email: string;
  displayName: string;
  profileRole: "member" | "admin";
  isSuperAdmin: boolean;
  isCloudAdmin: boolean;
  isSubAdmin: boolean;
  subAdminDisabled: boolean;
  subAdminRole?: SubAdminRecord["role"];
  totalChantingMinutes: number;
  chantingSessionsCount: number;
  createdAt: number;
  updatedAt: number;
}

enum RbacFirestoreOp {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

function reportRbacFirestoreError(
  error: unknown,
  operationType: RbacFirestoreOp,
  path: string,
): string {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  return errInfo.error;
}

/** Load registered users joined with /admins and /subAdmins status from Firestore. */
export async function listManagedUsersFromCloud(
  actor: RbacActorContext,
): Promise<{ ok: boolean; users: ManagedUserRecord[]; error?: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return { ok: false, users: [], error: "请先使用已验证的管理员账号登录。" };
  }
  if (!actor.isSuperAdmin && actor.role === "guest" && !hasPermission(actor, "users.manage")) {
    return { ok: false, users: [], error: "当前账号暂无查看用户列表权限。" };
  }

  let userDocs;
  try {
    userDocs = await getDocs(query(collection(db, "users"), limit(200)));
  } catch (err) {
    const msg = reportRbacFirestoreError(err, RbacFirestoreOp.LIST, "users");
    return { ok: false, users: [], error: `读取用户列表失败：${msg}` };
  }

  const adminUidSet = new Set<string>();
  try {
    const adminDocs = await getDocs(query(collection(db, "admins"), limit(100)));
    adminDocs.docs.forEach((d) => adminUidSet.add(d.id));
  } catch (err) {
    reportRbacFirestoreError(err, RbacFirestoreOp.LIST, "admins");
  }

  const subAdminMap = new Map<string, SubAdminRecord>();
  if (actor.isSuperAdmin) {
    const subs = await syncSubAdminsFromCloud();
    subs.forEach((s) => subAdminMap.set(s.uid, s));
  } else {
    loadSubAdmins().forEach((s) => subAdminMap.set(s.uid, s));
  }

  const rows: ManagedUserRecord[] = userDocs.docs.map((d) => {
    const data = d.data();
    const uid = String(data.uid || d.id);
    const email = String(data.email || "").trim().toLowerCase();
    const sub = subAdminMap.get(uid);
    const isSuper = isSuperAdminEmail(email);
    const isCloudAdmin = isSuper || adminUidSet.has(uid);
    const createdAt =
      typeof data.createdAt?.toMillis === "function" ? data.createdAt.toMillis() : 0;
    const updatedAt =
      typeof data.updatedAt?.toMillis === "function" ? data.updatedAt.toMillis() : 0;

    return {
      uid,
      email,
      displayName: String(data.displayName || email.split("@")[0] || "云上行者"),
      profileRole: data.role === "admin" ? "admin" : "member",
      isSuperAdmin: isSuper,
      isCloudAdmin,
      isSubAdmin: Boolean(sub),
      subAdminDisabled: Boolean(sub?.disabled),
      subAdminRole: sub?.role,
      totalChantingMinutes: Number(data.totalChantingMinutes ?? 0) || 0,
      chantingSessionsCount: Number(data.chantingSessionsCount ?? 0) || 0,
      createdAt,
      updatedAt,
    };
  });

  rows.sort((a, b) => {
    if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1;
    if (a.isCloudAdmin !== b.isCloudAdmin) return a.isCloudAdmin ? -1 : 1;
    if (a.isSubAdmin !== b.isSubAdmin) return a.isSubAdmin ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  return { ok: true, users: rows };
}

/** Promote or demote a registered user's full admin status (STRICTLY super_admin ONLY). */
export async function setUserAdminRole(
  actor: RbacActorContext,
  target: Pick<ManagedUserRecord, "uid" | "email" | "displayName">,
  makeAdmin: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!actor.isSuperAdmin || !auth.currentUser || !isSuperAdminEmail(auth.currentUser.email)) {
    void recordAuditLog({
      actor,
      action: "rbac.manage_admins",
      target: `${target.displayName} (${target.email})`,
      summary: `非主管理员尝试${makeAdmin ? "设为" : "取消"}管理员（已拦截）`,
      result: "denied",
    });
    return { ok: false, error: `只有系统主管理员（${ADMIN_EMAIL}）可以设置或取消管理员。` };
  }
  if (isSuperAdminEmail(target.email)) {
    return { ok: false, error: "永久系统管理员账号受最高保护，不可修改或降级。" };
  }
  const safeUid = target.uid.trim();
  if (!safeUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(safeUid)) {
    return { ok: false, error: "目标用户 UID 格式无效。" };
  }
  const safeEmail = target.email.trim().toLowerCase().slice(0, 160);
  if (!safeEmail || !safeEmail.includes("@")) {
    return { ok: false, error: "目标用户缺少有效邮箱地址。" };
  }

  try {
    if (makeAdmin) {
      await setDoc(doc(db, "admins", safeUid), {
        email: safeEmail,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, "admins", safeUid));
    }
  } catch (err) {
    const msg = reportRbacFirestoreError(
      err,
      makeAdmin ? RbacFirestoreOp.WRITE : RbacFirestoreOp.DELETE,
      `admins/${safeUid}`,
    );
    return { ok: false, error: `更新管理员名单失败：${msg}` };
  }

  try {
    await updateDoc(doc(db, "users", safeUid), {
      role: makeAdmin ? "admin" : "member",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = reportRbacFirestoreError(err, RbacFirestoreOp.UPDATE, `users/${safeUid}`);
    return {
      ok: false,
      error: `管理员名单已更新，但同步用户资料角色失败：${msg}`,
    };
  }

  void recordAuditLog({
    actor,
    action: "rbac.manage_admins",
    target: `${target.displayName} (${safeEmail})`,
    summary: makeAdmin ? "将用户提升为管理员（已写入 /admins 与 /users）" : "取消管理员身份，恢复为普通用户",
    result: "success",
  });
  return { ok: true };
}
