import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Crown,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  UserX,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ADMIN_EMAIL } from "@/lib/firebase";
import {
  hasPermission,
  listManagedUsersFromCloud,
  loadAuditLogs,
  loadSubAdmins,
  removeSubAdmin,
  resolveCurrentActor,
  setUserAdminRole,
  subscribeRbacStore,
  syncAuditLogsFromCloud,
  syncSubAdminsFromCloud,
  upsertSubAdmin,
  type ManagedUserRecord,
} from "../rbac/v92RbacStore";
import {
  ALL_PERMISSIONS,
  ROLE_PRESETS,
  SUPER_ADMIN_ONLY_PERMISSIONS,
  type AdminPermission,
  type AuditLogEntry,
  type RbacActorContext,
  type SubAdminRecord,
} from "../rbac/v92RbacTypes";

interface V92RbacAdminPanelProps {
  theme?: "light" | "dark";
  actor?: RbacActorContext;
}

type SubTab = "users" | "admins" | "matrix" | "audit";

export function V92RbacAdminPanel({ theme = "light", actor }: V92RbacAdminPanelProps) {
  const effectiveActor = actor ?? resolveCurrentActor();
  const isSuperAdmin = effectiveActor.isSuperAdmin;
  const canViewUsers = isSuperAdmin || hasPermission(effectiveActor, "users.manage");
  const canViewAudit = isSuperAdmin || effectiveActor.permissions.has("audit.view");

  const [subTab, setSubTab] = useState<SubTab>(canViewUsers ? "users" : "matrix");
  const [subAdmins, setSubAdmins] = useState<SubAdminRecord[]>(() => loadSubAdmins());
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => loadAuditLogs());
  const [managedUsers, setManagedUsers] = useState<ManagedUserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "admin" | "subadmin" | "member">("all");
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Sub-admin editor state (strictly super_admin only)
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [formUid, setFormUid] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formName, setFormName] = useState("");
  const [formRole, setFormRole] = useState<SubAdminRecord["role"]>("content_admin");
  const [formPerms, setFormPerms] = useState<AdminPermission[]>(() => {
    return ROLE_PRESETS.find((r) => r.id === "content_admin")?.defaultPermissions ?? [];
  });
  const [formDisabled, setFormDisabled] = useState(false);
  const [formNote, setFormNote] = useState("");

  // Audit filters
  const [auditFilter, setAuditFilter] = useState<"all" | "success" | "denied" | "error">("all");
  const [auditSearch, setAuditSearch] = useState("");

  const flash = (kind: "ok" | "err", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4500);
  };

  const refreshManagedUsers = useCallback(async () => {
    if (!canViewUsers) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await listManagedUsersFromCloud(effectiveActor);
      if (res.ok) {
        setManagedUsers(res.users);
      } else {
        setUsersError(res.error || "加载用户列表失败。");
      }
    } finally {
      setUsersLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewUsers, effectiveActor.uid, effectiveActor.isSuperAdmin, effectiveActor.role]);

  useEffect(() => {
    const unsub = subscribeRbacStore(() => {
      setSubAdmins(loadSubAdmins());
      setAuditLogs(loadAuditLogs());
    });
    if (isSuperAdmin) {
      void syncSubAdminsFromCloud().then(setSubAdmins);
    }
    if (canViewUsers) {
      void refreshManagedUsers();
    }
    if (canViewAudit) {
      void syncAuditLogsFromCloud().then(setAuditLogs);
    }
    return unsub;
  }, [isSuperAdmin, canViewUsers, canViewAudit, refreshManagedUsers]);

  const handleRefreshCloud = async () => {
    setSyncing(true);
    try {
      if (isSuperAdmin) setSubAdmins(await syncSubAdminsFromCloud());
      if (canViewUsers) await refreshManagedUsers();
      if (canViewAudit) setAuditLogs(await syncAuditLogsFromCloud());
      flash("ok", "已同步云端用户列表、权限名单与操作日志。");
    } finally {
      setSyncing(false);
    }
  };

  const resetForm = () => {
    setEditingUid(null);
    setFormUid("");
    setFormEmail("");
    setFormName("");
    setFormRole("content_admin");
    setFormPerms(ROLE_PRESETS.find((r) => r.id === "content_admin")?.defaultPermissions ?? []);
    setFormDisabled(false);
    setFormNote("");
  };

  const startEdit = (record: SubAdminRecord) => {
    setEditingUid(record.uid);
    setFormUid(record.uid);
    setFormEmail(record.email);
    setFormName(record.displayName);
    setFormRole(record.role);
    setFormPerms(record.permissions.filter((p) => !SUPER_ADMIN_ONLY_PERMISSIONS.has(p)));
    setFormDisabled(record.disabled);
    setFormNote(record.note);
    setSubTab("admins");
  };

  const handleRoleChange = (role: SubAdminRecord["role"]) => {
    setFormRole(role);
    const preset = ROLE_PRESETS.find((r) => r.id === role);
    if (preset && role !== "custom_admin") {
      setFormPerms(preset.defaultPermissions.filter((p) => !SUPER_ADMIN_ONLY_PERMISSIONS.has(p)));
    }
  };

  const togglePerm = (perm: AdminPermission) => {
    if (SUPER_ADMIN_ONLY_PERMISSIONS.has(perm)) return;
    setFormPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleSaveSubAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await upsertSubAdmin(effectiveActor, {
      uid: formUid,
      email: formEmail,
      displayName: formName,
      role: formRole,
      permissions: formPerms,
      disabled: formDisabled,
      note: formNote,
    });
    if (!res.ok) {
      flash("err", res.error || "保存失败。");
      return;
    }
    resetForm();
    flash("ok", editingUid ? "已更新分管理员授权并写入审计日志。" : "已创建分管理员账号并同步云端规则。");
  };

  const handleToggleDisable = async (record: SubAdminRecord) => {
    const res = await upsertSubAdmin(effectiveActor, {
      uid: record.uid,
      email: record.email,
      displayName: record.displayName,
      role: record.role,
      permissions: record.permissions,
      disabled: !record.disabled,
      note: record.note,
    });
    if (!res.ok) {
      flash("err", res.error || "操作失败。");
      return;
    }
    flash("ok", `已${record.disabled ? "启用" : "停用"}分管理员「${record.displayName}」。`);
  };

  const handleDelete = async (record: SubAdminRecord) => {
    const res = await removeSubAdmin(effectiveActor, record.uid);
    if (!res.ok) {
      flash("err", res.error || "删除失败。");
      return;
    }
    flash("ok", `已移除分管理员「${record.displayName}」并回收全部权限。`);
  };

  const handleToggleAdminRole = async (user: ManagedUserRecord, makeAdmin: boolean) => {
    setBusyUid(user.uid);
    try {
      const res = await setUserAdminRole(effectiveActor, user, makeAdmin);
      if (!res.ok) {
        flash("err", res.error || "更新管理员身份失败。");
        return;
      }
      await refreshManagedUsers();
      flash(
        "ok",
        makeAdmin
          ? `已将「${user.displayName}」设为管理员！对方刷新页面或重新登录后即可进入后台。`
          : `已取消「${user.displayName}」的管理员身份，恢复为普通用户。`,
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handlePrefillSubAdmin = (user: ManagedUserRecord) => {
    const existingSub = subAdmins.find((s) => s.uid === user.uid);
    if (existingSub) {
      startEdit(existingSub);
      return;
    }
    setEditingUid(null);
    setFormUid(user.uid);
    setFormEmail(user.email);
    setFormName(user.displayName);
    setFormRole("content_admin");
    setFormPerms(ROLE_PRESETS.find((r) => r.id === "content_admin")?.defaultPermissions ?? []);
    setFormDisabled(false);
    setFormNote("");
    setSubTab("admins");
  };

  const handleCopyUid = (uid: string) => {
    try {
      void navigator.clipboard?.writeText(uid);
      flash("ok", `已复制 UID：${uid}`);
    } catch {
      flash("err", "当前环境不支持自动复制，请手动选择复制。");
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return managedUsers.filter((u) => {
      if (userRoleFilter === "admin" && !u.isCloudAdmin) return false;
      if (userRoleFilter === "subadmin" && !u.isSubAdmin) return false;
      if (userRoleFilter === "member" && (u.isCloudAdmin || u.isSubAdmin)) return false;
      if (q && !`${u.displayName} ${u.email} ${u.uid}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [managedUsers, userSearch, userRoleFilter]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditFilter !== "all" && l.result !== auditFilter) return false;
      if (
        q &&
        !`${l.actorEmail} ${l.action} ${l.target} ${l.summary}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [auditLogs, auditFilter, auditSearch]);

  const roleLabelOf = (id: string) =>
    ROLE_PRESETS.find((r) => r.id === id)?.label ?? id;

  const isDark = theme === "dark";
  const cardCls = isDark
    ? "border-[#e0b25c]/25 bg-[#1b241e] text-[#f2e6ce]"
    : "border-[#dfd2be] bg-white text-[#2f2318]";
  const subText = isDark ? "text-[#b6a88c]" : "text-[#7a6450]";
  const inputCls = isDark
    ? "border-[#e0b25c]/28 bg-[#121814] text-[#f5e8cc]"
    : "border-[#d8cbb7] bg-white text-[#2f2318]";
  const btnGhost = isDark
    ? "border-[#e0b25c]/30 bg-[#253129] text-[#f0dfb8] hover:bg-[#314136]"
    : "border-[#d8cbb7] bg-[#f8f3ea] text-[#4b3827] hover:bg-[#efe6d6]";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${cardCls}`}>
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-bold">
            <Shield className="h-4.5 w-4.5 text-[#9a4a24]" />
            系统权限管理（RBAC 与审计日志）
          </h3>
          <p className={`mt-0.5 text-[12px] ${subText}`}>
            采用最小权限原则：上传 / 编辑 / 发布 / 删除独立授权，并由服务端 Firestore 安全规则逐次强制校验。
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefreshCloud()}
          disabled={syncing}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] disabled:opacity-50 ${btnGhost}`}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          同步云端
        </button>
      </div>

      {/* Super Admin Immutable Identity Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c9953c]/50 bg-[#fdf8ed] px-4 py-3 text-[#3a2818]">
        <div className="flex items-center gap-2.5">
          <Lock className="h-4.5 w-4.5 shrink-0 text-[#9a4a24]" />
          <div className="text-[12px]">
            <span className="font-bold">永久系统管理员（最高权限）：</span>
            <span>{ADMIN_EMAIL}</span>
            <span className="ml-2 text-[#7a6450]">
              · 永久保留最高权限，不可被任何分管理员修改、停用、删除或重置权限
            </span>
          </div>
        </div>
        <span className="rounded bg-[#9a4a24] px-2 py-0.5 text-[11px] font-medium text-white">
          当前身份：{roleLabelOf(effectiveActor.role)}
        </span>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-3 py-2 text-[12px] ${
            notice.kind === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-red-300 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "users" as const, label: `用户管理 (${managedUsers.length})` },
          { id: "admins" as const, label: `分管理员授权 (${subAdmins.length})` },
          { id: "matrix" as const, label: "权限矩阵与安全规则" },
          { id: "audit" as const, label: `操作审计日志 (${auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-[12px] font-medium transition ${
              subTab === t.id
                ? "bg-[#9a4a24] text-white"
                : `border ${btnGhost}`
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* USERS MANAGEMENT TAB */}
      {subTab === "users" && (
        <div className="space-y-4">
          {!canViewUsers ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[12px] text-amber-800">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              当前账号暂无查看注册用户列表（users.manage）权限。
            </div>
          ) : (
            <>
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${cardCls}`}>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="搜索用户昵称、邮箱或 UID…"
                    className={`min-w-[200px] flex-1 rounded-lg border px-3 py-1.5 text-[12px] ${inputCls}`}
                  />
                  <select
                    value={userRoleFilter}
                    onChange={(e) =>
                      setUserRoleFilter(e.target.value as typeof userRoleFilter)
                    }
                    className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
                  >
                    <option value="all">全部用户</option>
                    <option value="admin">管理员</option>
                    <option value="subadmin">分管理员</option>
                    <option value="member">普通用户</option>
                  </select>
                </div>
                <div className={`flex flex-wrap items-center gap-3 text-[11px] ${subText}`}>
                  <span>共 {managedUsers.length} 人</span>
                  <span>管理员 {managedUsers.filter((u) => u.isCloudAdmin).length}</span>
                  <span>分管理员 {managedUsers.filter((u) => u.isSubAdmin).length}</span>
                  <span>
                    普通用户 {managedUsers.filter((u) => !u.isCloudAdmin && !u.isSubAdmin).length}
                  </span>
                </div>
              </div>

              {!isSuperAdmin && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[12px] text-amber-800">
                  <Lock className="h-4 w-4 shrink-0" />
                  当前为只读查看模式：只有永久系统管理员（{ADMIN_EMAIL}）可以将用户设为管理员、取消管理员或授权分管理员。
                </div>
              )}

              {usersError && (
                <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-[12px] text-red-700">
                  {usersError}
                </div>
              )}

              <div className={`overflow-hidden rounded-xl border ${cardCls}`}>
                <div className="flex items-center justify-between border-b border-black/10 px-4 py-2.5 text-[13px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-[#9a4a24]" />
                    注册用户列表（匹配 {filteredUsers.length} 人）
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshManagedUsers()}
                    disabled={usersLoading}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-normal disabled:opacity-50 ${btnGhost}`}
                  >
                    <RefreshCw className={`h-3 w-3 ${usersLoading ? "animate-spin" : ""}`} />
                    刷新列表
                  </button>
                </div>

                {usersLoading && managedUsers.length === 0 ? (
                  <div className={`p-8 text-center text-[12px] ${subText}`}>
                    正在从云端读取注册用户…
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className={`p-8 text-center text-[12px] ${subText}`}>
                    {managedUsers.length === 0
                      ? "暂无已验证并创建资料的云端用户。"
                      : "没有找到符合筛选条件的用户。"}
                  </div>
                ) : (
                  <div className="divide-y divide-black/8">
                    {filteredUsers.map((u) => {
                      const isBusy = busyUid === u.uid;
                      return (
                        <div
                          key={u.uid}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#9a4a24]/15 text-[13px] font-bold text-[#9a4a24]">
                              {(u.displayName || u.email || "?").slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[13px] font-bold">
                                  {u.displayName}
                                </span>
                                {u.isSuperAdmin ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#9a4a24] px-1.5 py-0.5 text-[10px] font-medium text-white">
                                    <Crown className="h-3 w-3" />
                                    永久系统管理员
                                  </span>
                                ) : u.isCloudAdmin ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                    <Shield className="h-3 w-3" />
                                    管理员
                                  </span>
                                ) : u.isSubAdmin ? (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                      u.subAdminDisabled
                                        ? "bg-rose-100 text-rose-800"
                                        : "bg-sky-100 text-sky-800"
                                    }`}
                                  >
                                    {roleLabelOf(u.subAdminRole || "custom_admin")}
                                    {u.subAdminDisabled ? "（已停用）" : ""}
                                  </span>
                                ) : (
                                  <span className="rounded bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-medium">
                                    普通用户
                                  </span>
                                )}
                              </div>
                              <div className={`text-[11px] ${subText}`}>
                                邮箱：{u.email || "未记录"}
                                {u.createdAt > 0
                                  ? ` · 注册：${new Date(u.createdAt).toLocaleDateString()}`
                                  : ""}
                              </div>
                              <div className={`flex flex-wrap items-center gap-2 text-[10px] ${subText}`}>
                                <button
                                  type="button"
                                  onClick={() => handleCopyUid(u.uid)}
                                  className="inline-flex cursor-pointer items-center gap-1 hover:text-[#9a4a24]"
                                  title="点击复制 UID"
                                >
                                  <Copy className="h-2.5 w-2.5" />
                                  UID：{u.uid}
                                </button>
                                <span>
                                  · 诵经 {u.totalChantingMinutes} 分钟（{u.chantingSessionsCount} 次）
                                </span>
                              </div>
                            </div>
                          </div>

                          {isSuperAdmin && !u.isSuperAdmin && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {u.isCloudAdmin ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleAdminRole(u, false)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  {isBusy ? "处理中…" : "取消管理员"}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleAdminRole(u, true)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#9a4a24] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#823c1b] disabled:opacity-50"
                                >
                                  <Crown className="h-3.5 w-3.5" />
                                  {isBusy ? "处理中…" : "设为管理员"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePrefillSubAdmin(u)}
                                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] ${btnGhost}`}
                              >
                                <Shield className="h-3.5 w-3.5" />
                                {u.isSubAdmin ? "编辑分管理员" : "授权分管理员"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* MATRIX TAB */}
      {subTab === "matrix" && (
        <div className="space-y-4">
          {/* Role Presets Overview */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROLE_PRESETS.map((r) => (
              <div key={r.id} className={`rounded-xl border p-3.5 ${cardCls}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold">{r.label}</span>
                  <span className="rounded bg-[#9a4a24]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#9a4a24]">
                    {r.defaultPermissions.length} 项默认权限
                  </span>
                </div>
                <p className={`mt-1 text-[11px] leading-5 ${subText}`}>{r.description}</p>
              </div>
            ))}
          </div>

          {/* Permission Matrix Table (aligned with user specification) */}
          <div className={`overflow-hidden rounded-xl border ${cardCls}`}>
            <div className="border-b border-black/10 px-4 py-2.5 text-[13px] font-semibold">
              细粒度功能权限矩阵（全部 22 项独立开关）
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-[12px]">
                <thead>
                  <tr className="border-b border-black/10 bg-black/[0.03]">
                    <th className="px-4 py-2.5 font-semibold">管理功能</th>
                    <th className="px-4 py-2.5 font-semibold">所属模块</th>
                    <th className="px-4 py-2.5 font-semibold">系统管理员</th>
                    <th className="px-4 py-2.5 font-semibold">分管理员</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/8">
                  {ALL_PERMISSIONS.map((p) => (
                    <tr key={p.key} className="hover:bg-black/[0.02]">
                      <td className="px-4 py-2 font-medium">
                        {p.label}
                        <span className={`ml-2 text-[10px] ${subText}`}>{p.key}</span>
                      </td>
                      <td className={`px-4 py-2 ${subText}`}>{p.group}</td>
                      <td className="px-4 py-2 font-semibold text-emerald-700">全部</td>
                      <td className="px-4 py-2">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                            p.superAdminOnly
                              ? "bg-rose-100 text-rose-800"
                              : p.policyNote === "可单独授权"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {p.policyNote}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 8 Mandatory Security Rules */}
          <div className={`rounded-xl border p-4 ${cardCls}`}>
            <h4 className="mb-2 text-[13px] font-bold">已生效的 8 条安全铁律（前后端双重强制）</h4>
            <ol className={`grid grid-cols-1 gap-1.5 text-[12px] leading-5 sm:grid-cols-2 ${subText}`}>
              <li>1. 只有系统管理员可以创建、删除和授权分管理员。</li>
              <li>2. 分管理员不能提升自己权限，也不能转授未获授权的权限。</li>
              <li>3. 分管理员不能删除、禁用或修改系统管理员账号。</li>
              <li>4. 系统管理员账号不可被重置密码、覆写或接管。</li>
              <li>5. 每一项功能权限独立控制，无笼统总开关。</li>
              <li>6. 上传、编辑、发布、删除均已拆分为独立权限位。</li>
              <li>7. 关键操作与越权拦截均写入不可篡改的审计日志。</li>
              <li>8. 全部核心写操作均由服务端 Firestore 安全规则逐次校验。</li>
            </ol>
          </div>
        </div>
      )}

      {/* SUB-ADMINS TAB */}
      {subTab === "admins" && (
        <div className="space-y-4">
          {!isSuperAdmin ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[12px] text-amber-800">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              仅系统管理员主账号（{ADMIN_EMAIL}）可以创建、修改、停用或删除分管理员账号。
            </div>
          ) : (
            <form onSubmit={(e) => void handleSaveSubAdmin(e)} className={`space-y-4 rounded-xl border p-4 ${cardCls}`}>
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-[13px] font-bold">
                  <Plus className="h-4 w-4 text-[#9a4a24]" />
                  {editingUid ? `编辑分管理员授权：${formName}` : "新增分管理员账号"}
                </h4>
                {editingUid && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className={`cursor-pointer rounded border px-2.5 py-1 text-[11px] ${btnGhost}`}
                  >
                    切换为新增
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1 text-[11px]">
                  <span className={subText}>Firebase UID（精确匹配账号）</span>
                  <input
                    value={formUid}
                    onChange={(e) => setFormUid(e.target.value)}
                    disabled={Boolean(editingUid)}
                    required
                    placeholder="字母 / 数字 / _ / -"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] disabled:opacity-60 ${inputCls}`}
                  />
                </label>
                <label className="block space-y-1 text-[11px]">
                  <span className={subText}>绑定邮箱</span>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    required
                    placeholder="admin@example.com"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
                  />
                </label>
                <label className="block space-y-1 text-[11px]">
                  <span className={subText}>显示名称</span>
                  <input
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    required
                    placeholder="如：藏经阁执事"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
                  />
                </label>
                <label className="block space-y-1 text-[11px]">
                  <span className={subText}>角色模板</span>
                  <select
                    value={formRole}
                    onChange={(e) => handleRoleChange(e.target.value as SubAdminRecord["role"])}
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
                  >
                    {ROLE_PRESETS.filter((r) => r.id !== "super_admin").map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <div className={`mb-2 text-[11px] font-medium ${subText}`}>
                  独立授权项（系统核心 5 项默认锁定，不可下放给分管理员）
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {ALL_PERMISSIONS.map((p) => {
                    const locked = Boolean(p.superAdminOnly);
                    const checked = !locked && formPerms.includes(p.key);
                    return (
                      <label
                        key={p.key}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          locked
                            ? "cursor-not-allowed border-black/8 bg-black/[0.04] opacity-55"
                            : checked
                              ? "cursor-pointer border-[#9a4a24]/60 bg-[#9a4a24]/8"
                              : "cursor-pointer border-black/10 hover:bg-black/[0.02]"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={locked}
                            checked={checked}
                            onChange={() => togglePerm(p.key)}
                          />
                          <span>{p.label}</span>
                        </span>
                        <span className={`text-[10px] ${locked ? "text-rose-700" : subText}`}>
                          {locked ? "仅主管理员" : p.policyNote}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={formDisabled}
                      onChange={(e) => setFormDisabled(e.target.checked)}
                    />
                    停用此账号
                  </label>
                  <input
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder="备注（如职责范围）…"
                    className={`w-64 rounded-lg border px-2.5 py-1 text-[12px] ${inputCls}`}
                  />
                </div>
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg bg-[#9a4a24] px-5 py-2 text-[12px] font-medium text-white hover:bg-[#823c1b]"
                >
                  {editingUid ? "保存权限变更" : "创建并授权"}
                </button>
              </div>
            </form>
          )}

          {/* Existing sub-admins list */}
          <div className={`overflow-hidden rounded-xl border ${cardCls}`}>
            <div className="border-b border-black/10 px-4 py-2.5 text-[13px] font-semibold">
              已配置的分管理员列表（{subAdmins.length}）
            </div>
            {subAdmins.length === 0 ? (
              <div className={`p-8 text-center text-[12px] ${subText}`}>
                暂未添加分管理员。当前仅系统管理员主账号（{ADMIN_EMAIL}）拥有管理权限。
              </div>
            ) : (
              <div className="divide-y divide-black/8">
                {subAdmins.map((sa) => (
                  <div
                    key={sa.uid}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-bold">{sa.displayName}</span>
                        <span className="rounded bg-[#9a4a24]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#9a4a24]">
                          {roleLabelOf(sa.role)}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            sa.disabled
                              ? "bg-rose-100 text-rose-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {sa.disabled ? "已停用" : "启用中"}
                        </span>
                      </div>
                      <div className={`text-[11px] ${subText}`}>
                        邮箱：{sa.email} · UID：{sa.uid}
                      </div>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {sa.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded bg-black/[0.06] px-1.5 py-0.5 text-[10px]"
                          >
                            {ALL_PERMISSIONS.find((ap) => ap.key === perm)?.label ?? perm}
                          </span>
                        ))}
                        {sa.permissions.length === 0 && (
                          <span className={`text-[10px] ${subText}`}>暂无功能授权</span>
                        )}
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(sa)}
                          className={`cursor-pointer rounded border px-2.5 py-1 text-[11px] ${btnGhost}`}
                        >
                          编辑授权
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleDisable(sa)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2.5 py-1 text-[11px] ${btnGhost}`}
                        >
                          {sa.disabled ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                              启用
                            </>
                          ) : (
                            <>
                              <UserX className="h-3.5 w-3.5 text-amber-600" />
                              停用
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(sa)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          删除
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {subTab === "audit" && (
        <div className="space-y-3">
          {!canViewAudit ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[12px] text-amber-800">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              当前账号暂无「操作日志查看（audit.view）」权限。
            </div>
          ) : (
            <>
              <div className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${cardCls}`}>
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="搜索操作人、对象、动作或结果说明…"
                  className={`min-w-[200px] flex-1 rounded-lg border px-3 py-1.5 text-[12px] ${inputCls}`}
                />
                <select
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value as typeof auditFilter)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
                >
                  <option value="all">全部结果</option>
                  <option value="success">成功</option>
                  <option value="denied">越权拦截</option>
                  <option value="error">错误</option>
                </select>
              </div>

              <div className={`overflow-hidden rounded-xl border ${cardCls}`}>
                <div className="flex items-center justify-between border-b border-black/10 px-4 py-2.5 text-[13px] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <ClipboardList className="h-4 w-4 text-[#9a4a24]" />
                    操作审计日志（只追加、不可修改或删除）
                  </span>
                  <span className={`text-[11px] font-normal ${subText}`}>
                    共 {filteredLogs.length} 条
                  </span>
                </div>
                {filteredLogs.length === 0 ? (
                  <div className={`p-8 text-center text-[12px] ${subText}`}>
                    暂无匹配的操作审计记录。
                  </div>
                ) : (
                  <div className="max-h-[460px] divide-y divide-black/8 overflow-y-auto">
                    {filteredLogs.map((log) => (
                      <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5 text-[12px]">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {log.result === "success" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                            )}
                            <span className="font-semibold">{log.action}</span>
                            <span className={subText}>· {log.target}</span>
                          </div>
                          <div className={`text-[11px] ${subText}`}>{log.summary}</div>
                          <div className={`text-[10px] ${subText}`}>
                            操作人：{log.actorEmail || log.actorUid}（{roleLabelOf(log.actorRole)}）
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              log.result === "success"
                                ? "bg-emerald-100 text-emerald-800"
                                : log.result === "denied"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {log.result === "success"
                              ? "成功"
                              : log.result === "denied"
                                ? "已拦截"
                                : "异常"}
                          </span>
                          <div className={`mt-1 text-[10px] ${subText}`}>
                            {new Date(log.timestamp).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
