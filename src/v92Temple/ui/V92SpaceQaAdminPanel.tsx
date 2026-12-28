import { CheckCircle2, Clock, Plus, RefreshCw, ShieldAlert, Wrench } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  SPACE_QA_CATEGORY_LABELS,
  SPACE_QA_STATUS_LABELS,
  createInitialSpaceQaRecords,
  loadSpaceQaRecords,
  saveSpaceQaRecords,
  subscribeSpaceQa,
  type SpaceQaCategory,
  type SpaceQaRecord,
  type SpaceQaSeverity,
  type SpaceQaStatus,
} from "../qa/v92SpaceQaStore";
import { assertPermission, recordAuditLog, resolveCurrentActor } from "../rbac/v92RbacStore";
import type { RbacActorContext } from "../rbac/v92RbacTypes";

interface V92SpaceQaAdminPanelProps {
  theme?: "light" | "dark";
  actor?: RbacActorContext;
}

export function V92SpaceQaAdminPanel({ theme = "light", actor }: V92SpaceQaAdminPanelProps) {
  const effectiveActor = actor ?? resolveCurrentActor();
  const canEdit =
    effectiveActor.isSuperAdmin ||
    (!effectiveActor.disabled && effectiveActor.permissions.has("space_qa.edit"));

  const [records, setRecords] = useState<SpaceQaRecord[]>(() => loadSpaceQaRecords());
  const [statusFilter, setStatusFilter] = useState<"all" | SpaceQaStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | SpaceQaCategory>("all");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [newHallId, setNewHallId] = useState("#");
  const [newHallName, setNewHallName] = useState("");
  const [newCategory, setNewCategory] = useState<SpaceQaCategory>("floor-zfight");
  const [newSeverity, setNewSeverity] = useState<SpaceQaSeverity>("medium");
  const [newTitle, setNewTitle] = useState("");
  const [newDetail, setNewDetail] = useState("");

  useEffect(() => {
    return subscribeSpaceQa(() => setRecords(loadSpaceQaRecords()));
  }, []);

  const flash = (kind: "ok" | "err", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (
        q &&
        !`${r.hallId} ${r.hallName} ${r.title} ${r.detail}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, statusFilter, categoryFilter, search]);

  const counts = useMemo(() => {
    return {
      total: records.length,
      verified: records.filter((r) => r.status === "verified").length,
      fixing: records.filter((r) => r.status === "fixing").length,
      pending: records.filter((r) => r.status === "pending").length,
    };
  }, [records]);

  const updateStatus = (record: SpaceQaRecord, nextStatus: SpaceQaStatus) => {
    const check = assertPermission(
      effectiveActor,
      "space_qa.edit",
      `${record.hallId} ${record.hallName}`,
      `更新巡检状态为「${SPACE_QA_STATUS_LABELS[nextStatus]}」`,
    );
    if (!check.ok) {
      flash("err", check.error || "无权限操作。");
      return;
    }
    const next = records.map((r) =>
      r.id === record.id
        ? {
            ...r,
            status: nextStatus,
            updatedAt: Date.now(),
            updatedBy: effectiveActor.email || "管理员",
          }
        : r,
    );
    saveSpaceQaRecords(next);
    void recordAuditLog({
      actor: effectiveActor,
      action: "space_qa.edit",
      target: `${record.hallId} ${record.hallName} · ${record.title}`,
      summary: `状态变更为「${SPACE_QA_STATUS_LABELS[nextStatus]}」`,
      result: "success",
    });
    flash("ok", `已将「${record.hallName} · ${record.title}」标记为${SPACE_QA_STATUS_LABELS[nextStatus]}。`);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const check = assertPermission(
      effectiveActor,
      "space_qa.edit",
      `${newHallId} ${newHallName}`,
      `新增空间质量巡检记录「${newTitle}」`,
    );
    if (!check.ok) {
      flash("err", check.error || "无权限操作。");
      return;
    }
    if (!newHallName.trim() || !newTitle.trim()) {
      flash("err", "请填写建筑名称与问题标题。");
      return;
    }
    const row: SpaceQaRecord = {
      id: `qa-${Date.now()}`,
      hallId: newHallId.trim() || "#NEW",
      hallName: newHallName.trim(),
      category: newCategory,
      severity: newSeverity,
      status: "pending",
      title: newTitle.trim(),
      detail: newDetail.trim() || "待现场核查与修复验收。",
      updatedAt: Date.now(),
      updatedBy: effectiveActor.email || "管理员",
    };
    saveSpaceQaRecords([row, ...records]);
    void recordAuditLog({
      actor: effectiveActor,
      action: "space_qa.edit",
      target: `${row.hallId} ${row.hallName}`,
      summary: `新增室内空间质量记录：${row.title}`,
      result: "success",
    });
    setNewHallId("#");
    setNewHallName("");
    setNewTitle("");
    setNewDetail("");
    setShowAdd(false);
    flash("ok", "已新增空间质量巡检项。");
  };

  const handleResetBaseline = () => {
    const check = assertPermission(
      effectiveActor,
      "space_qa.edit",
      "全寺巡检基线",
      "重置为全寺核验基线记录",
    );
    if (!check.ok) {
      flash("err", check.error || "无权限操作。");
      return;
    }
    saveSpaceQaRecords(createInitialSpaceQaRecords());
    void recordAuditLog({
      actor: effectiveActor,
      action: "space_qa.edit",
      target: "全寺巡检基线",
      summary: "恢复全寺 16 项空间质量核验基线记录",
      result: "success",
    });
    flash("ok", "已恢复全寺空间质量核验基线。");
  };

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
          <h3 className="text-[15px] font-bold">室内空间质量管理（全寺巡检）</h3>
          <p className={`mt-0.5 text-[12px] ${subText}`}>
            覆盖全寺地面防闪烁、墙角接缝、窗户双向透光、字画匾额避让、门窗配套及室内装饰核验。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#9a4a24] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#823c1b] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            登记问题
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={handleResetBaseline}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-45 ${btnGhost}`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            恢复基线
          </button>
        </div>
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

      {!canEdit && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          当前账号仅具备「查看室内空间质量」只读权限，登记或变更状态需获授「space_qa.edit」权限。
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={`rounded-xl border p-3.5 ${cardCls}`}>
          <div className={`text-[11px] ${subText}`}>核验总项</div>
          <div className="mt-1 text-2xl font-bold">{counts.total}</div>
        </div>
        <div className={`rounded-xl border p-3.5 ${cardCls}`}>
          <div className={`flex items-center gap-1 text-[11px] ${subText}`}>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            已验收
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{counts.verified}</div>
        </div>
        <div className={`rounded-xl border p-3.5 ${cardCls}`}>
          <div className={`flex items-center gap-1 text-[11px] ${subText}`}>
            <Wrench className="h-3.5 w-3.5 text-amber-600" />
            修复中
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-600">{counts.fixing}</div>
        </div>
        <div className={`rounded-xl border p-3.5 ${cardCls}`}>
          <div className={`flex items-center gap-1 text-[11px] ${subText}`}>
            <Clock className="h-3.5 w-3.5 text-rose-600" />
            待排查
          </div>
          <div className="mt-1 text-2xl font-bold text-rose-600">{counts.pending}</div>
        </div>
      </div>

      {/* Add form */}
      {showAdd && (
        <form onSubmit={handleAdd} className={`space-y-3 rounded-xl border p-4 ${cardCls}`}>
          <div className="text-[13px] font-semibold">登记新的室内空间问题</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              value={newHallId}
              onChange={(e) => setNewHallId(e.target.value)}
              placeholder="建筑编号，如 #13"
              className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
            />
            <input
              value={newHallName}
              onChange={(e) => setNewHallName(e.target.value)}
              placeholder="殿堂名称，如 延寿客堂"
              required
              className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as SpaceQaCategory)}
              className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
            >
              {Object.entries(SPACE_QA_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value as SpaceQaSeverity)}
              className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
            >
              <option value="high">优先级：高</option>
              <option value="medium">优先级：中</option>
              <option value="low">优先级：低</option>
            </select>
          </div>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="问题标题，如 东侧窗棂背光闪烁"
            required
            className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
          />
          <textarea
            value={newDetail}
            onChange={(e) => setNewDetail(e.target.value)}
            rows={2}
            placeholder="详细位置与修复验收说明…"
            className={`w-full rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[12px] ${btnGhost}`}
            >
              取消
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-lg bg-[#9a4a24] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#823c1b]"
            >
              保存记录
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${cardCls}`}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="搜索殿堂、编号或问题说明…"
          className={`min-w-[200px] flex-1 rounded-lg border px-3 py-1.5 text-[12px] ${inputCls}`}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | SpaceQaStatus)}
          className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
        >
          <option value="all">全部状态</option>
          <option value="verified">已验收</option>
          <option value="fixing">修复中</option>
          <option value="pending">待排查</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as "all" | SpaceQaCategory)}
          className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${inputCls}`}
        >
          <option value="all">全部类别</option>
          {Object.entries(SPACE_QA_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {/* Records List */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {filtered.map((r) => (
          <div key={r.id} className={`rounded-xl border p-3.5 ${cardCls}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#8c4320]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#8c4320]">
                    {r.hallId}
                  </span>
                  <span className="text-[13px] font-semibold">{r.hallName}</span>
                  <span className={`text-[11px] ${subText}`}>
                    · {SPACE_QA_CATEGORY_LABELS[r.category]}
                  </span>
                </div>
                <div className="mt-1 text-[13px] font-medium">{r.title}</div>
                <p className={`mt-1 text-[12px] leading-5 ${subText}`}>{r.detail}</p>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  r.status === "verified"
                    ? "bg-emerald-100 text-emerald-800"
                    : r.status === "fixing"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                }`}
              >
                {SPACE_QA_STATUS_LABELS[r.status]}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/8 pt-2.5 text-[11px]">
              <span className={subText}>
                {r.updatedBy} · {new Date(r.updatedAt).toLocaleDateString()}
              </span>
              <div className="flex items-center gap-1">
                {(["pending", "fixing", "verified"] as SpaceQaStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={!canEdit || r.status === st}
                    onClick={() => updateStatus(r, st)}
                    className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] disabled:cursor-not-allowed disabled:opacity-45 ${
                      r.status === st
                        ? "border-[#9a4a24] bg-[#9a4a24] text-white"
                        : btnGhost
                    }`}
                  >
                    {SPACE_QA_STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className={`col-span-full rounded-xl border p-8 text-center text-[12px] ${cardCls} ${subText}`}>
            当前筛选条件下暂无空间质量记录。
          </div>
        )}
      </div>
    </div>
  );
}
