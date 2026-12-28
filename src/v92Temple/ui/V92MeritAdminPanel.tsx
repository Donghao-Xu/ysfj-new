import { AlertTriangle, Check, Home, Settings, ShieldCheck, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  loadLocalCliffRooms,
  loadLocalGoodDeeds,
  loadMeritConfig,
  reviewGoodDeed,
  saveMeritConfig,
  subscribeMeritStore,
  syncCliffRoomsFromCloud,
  syncGoodDeedsFromCloud,
  syncMeritConfigFromCloud,
} from "../merit/v92MeritStore";
import type { CliffRoomRecord, GoodDeedSubmission, MeritConfig } from "../merit/v92MeritTypes";
import type { RbacActorContext } from "../rbac/v92RbacTypes";

interface V92MeritAdminPanelProps {
  actor: RbacActorContext;
}

export function V92MeritAdminPanel({ actor }: V92MeritAdminPanelProps) {
  const [config, setConfig] = useState<MeritConfig>(() => loadMeritConfig());
  const [roomFeeInput, setRoomFeeInput] = useState(() => String(loadMeritConfig().roomFeeUsd));
  const [dailyCapInput, setDailyCapInput] = useState(() => String(loadMeritConfig().dailyCap));
  const [firstTreeInput, setFirstTreeInput] = useState(() => String(loadMeritConfig().firstTreeMerit));
  const [nextTreeInput, setNextTreeInput] = useState(() => String(loadMeritConfig().nextTreeIntervalMerit));
  const [streak7Input, setStreak7Input] = useState(() => String(loadMeritConfig().streak7Bonus));
  const [streak21Input, setStreak21Input] = useState(() => String(loadMeritConfig().streak21Bonus));
  const [streak49Input, setStreak49Input] = useState(() => String(loadMeritConfig().streak49Bonus));

  const [deeds, setDeeds] = useState<GoodDeedSubmission[]>(() => loadLocalGoodDeeds());
  const [rooms, setRooms] = useState<CliffRoomRecord[]>(() => loadLocalCliffRooms());
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const canEditConfig = actor.isSuperAdmin;
  const canReviewDeeds =
    actor.isSuperAdmin ||
    actor.permissions.has("service.handle") ||
    actor.permissions.has("operations.manage");

  useEffect(() => {
    const sync = () => {
      const c = loadMeritConfig();
      setConfig(c);
      setRoomFeeInput(String(c.roomFeeUsd));
      setDailyCapInput(String(c.dailyCap));
      setFirstTreeInput(String(c.firstTreeMerit));
      setNextTreeInput(String(c.nextTreeIntervalMerit));
      setStreak7Input(String(c.streak7Bonus));
      setStreak21Input(String(c.streak21Bonus));
      setStreak49Input(String(c.streak49Bonus));
      setDeeds(loadLocalGoodDeeds());
      setRooms(loadLocalCliffRooms());
    };
    const unsub = subscribeMeritStore(sync);
    void syncMeritConfigFromCloud().then(sync);
    void syncCliffRoomsFromCloud().then(sync);
    void syncGoodDeedsFromCloud(true).then(sync);
    return unsub;
  }, []);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditConfig) {
      setNotice("仅系统管理员可修改功德与崖壁僧房收费参数。");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const res = await saveMeritConfig(actor, {
        roomFeeUsd: Number(roomFeeInput),
        dailyCap: Number(dailyCapInput),
        firstTreeMerit: Number(firstTreeInput),
        nextTreeIntervalMerit: Number(nextTreeInput),
        streak7Bonus: Number(streak7Input),
        streak21Bonus: Number(streak21Input),
        streak49Bonus: Number(streak49Input),
      });
      setNotice(res.message);
    } catch {
      setNotice("保存云端配置失败，请检查网络连接或管理员权限。");
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (deedId: string, decision: "approved" | "rejected" | "fraud") => {
    setBusy(true);
    setNotice("");
    try {
      const res = await reviewGoodDeed(actor, deedId, decision, reviewNoteMap[deedId] || "");
      setNotice(res.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="rounded-[12px] border border-[#c59a53]/50 bg-[#eadfc9] px-4 py-2.5 text-[12px] font-medium text-[#39251d]">
          {notice}
        </div>
      )}

      {/* Config Section */}
      <form
        onSubmit={handleSaveConfig}
        className="space-y-3 rounded-[16px] border border-[#e4d8c3] bg-[#fffaf1] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-[#922e25]" />
            <h2 className="text-[14px] font-bold text-[#39251d]">
              功德数值与崖壁僧房收费配置（v{config.version}）
            </h2>
          </div>
          <span className="rounded-[10px] bg-[#eadfc9] px-2.5 py-0.5 text-[11px] font-semibold text-[#563b2c]">
            {canEditConfig ? "系统管理员可调" : "只读（仅系统管理员可改）"}
          </span>
        </div>

        <p className="text-[11px] leading-5 text-[#857362]">
          变更仅对保存后的新行为生效，绝不回溯撤销既有称号。崖壁僧房须满第 9 阶「清修客」方可申请付费；公益捐赠当前已固定关闭。
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-[11px] font-medium text-[#563b2c]">
            崖壁僧房确认费 (USD)
            <input
              type="number"
              min={0}
              max={999}
              step={0.5}
              disabled={!canEditConfig}
              value={roomFeeInput}
              onChange={(e) => setRoomFeeInput(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px] font-bold text-[#922e25]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#563b2c]">
            每日功德总上限
            <input
              type="number"
              min={10}
              max={200}
              disabled={!canEditConfig}
              value={dailyCapInput}
              onChange={(e) => setDailyCapInput(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#563b2c]">
            功德林首树门槛 (第12阶)
            <input
              type="number"
              min={1000}
              max={50000}
              step={100}
              disabled={!canEditConfig}
              value={firstTreeInput}
              onChange={(e) => setFirstTreeInput(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#563b2c]">
            后续每树间隔功德
            <input
              type="number"
              min={1000}
              max={30000}
              step={100}
              disabled={!canEditConfig}
              value={nextTreeInput}
              onChange={(e) => setNextTreeInput(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#563b2c]">
            连续 7 天奖励
            <input
              type="number"
              min={0}
              max={20}
              disabled={!canEditConfig}
              value={streak7Input}
              onChange={(e) => setStreak7Input(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#563b2c]">
            连续 21 天奖励
            <input
              type="number"
              min={0}
              max={20}
              disabled={!canEditConfig}
              value={streak21Input}
              onChange={(e) => setStreak21Input(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#563b2c]">
            连续 49 天奖励
            <input
              type="number"
              min={0}
              max={20}
              disabled={!canEditConfig}
              value={streak49Input}
              onChange={(e) => setStreak49Input(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#e4d8c3] bg-[#f6f0e5] px-3 py-2 text-[12px]"
            />
          </label>
          <div className="flex items-end">
            <div className="w-full rounded-[10px] border border-[#e4d8c3] bg-[#f0e9da] px-3 py-2 text-[11px] text-[#7a6958]">
              公益捐赠：已固定关闭
            </div>
          </div>
        </div>

        {canEditConfig && (
          <button
            type="submit"
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[18px] bg-[#922e25] px-4 py-2 text-[12px] font-bold text-[#fff8eb] disabled:opacity-50"
          >
            <ShieldCheck size={14} />
            保存并记录审计日志
          </button>
        )}
      </form>

      {/* Good Deeds Review Queue */}
      <section className="space-y-3 rounded-[16px] border border-[#e4d8c3] bg-[#fffaf1] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-bold text-[#39251d]">
            线下善行审核队列（{deeds.length}）
          </h3>
          <span className="text-[11px] text-[#857362]">
            通过 +{config.goodDeedPts} · 造假处罚 {config.fraudPenaltyPts}（写入不可篡改流水）
          </span>
        </div>

        {deeds.length === 0 ? (
          <p className="rounded-[12px] bg-[#f6f0e5] p-4 text-center text-[11px] text-[#857362]">
            当前暂无待审核的线下善行打卡。
          </p>
        ) : (
          <div className="space-y-2.5">
            {deeds.map((d) => (
              <div
                key={d.id}
                className="rounded-[12px] border border-[#e4d8c3] bg-[#f6f0e5] p-3 text-[12px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#39251d]">
                    {d.authorName} · {d.weekKey}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      d.status === "approved"
                        ? "bg-[#d6eedb] text-[#225c30]"
                        : d.status === "fraud"
                          ? "bg-[#f8d7d2] text-[#8a2319]"
                          : d.status === "rejected"
                            ? "bg-[#e8e1d5] text-[#6a5b4c]"
                            : "bg-[#f4e4bf] text-[#7a5214]"
                    }`}
                  >
                    {d.status === "approved"
                      ? `已通过 +${d.pointsAwarded}`
                      : d.status === "fraud"
                        ? `造假处罚 ${d.pointsAwarded}`
                        : d.status === "rejected"
                          ? "已驳回"
                          : "待审核"}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] text-[#4c3426]">{d.description}</p>
                {d.evidenceNote && (
                  <p className="mt-1 text-[11px] text-[#7d6c5b]">佐证：{d.evidenceNote}</p>
                )}

                {d.status === "pending" && canReviewDeeds && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="审核备注（可选）"
                      value={reviewNoteMap[d.id] || ""}
                      onChange={(e) =>
                        setReviewNoteMap((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      className="min-w-[160px] flex-1 rounded-[8px] border border-[#e4d8c3] bg-[#fffaf1] px-2.5 py-1.5 text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview(d.id, "approved")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] bg-[#2e6b3e] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      <Check size={12} /> 通过 +{config.goodDeedPts}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview(d.id, "rejected")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] bg-[#8f8272] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      <X size={12} /> 驳回
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview(d.id, "fraud")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] bg-[#922e25] px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      <AlertTriangle size={12} /> 造假 {config.fraudPenaltyPts}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Sequential Cliff Rooms Registry */}
      <section className="space-y-2.5 rounded-[16px] border border-[#e4d8c3] bg-[#fffaf1] p-4">
        <div className="flex items-center gap-2">
          <Home size={16} className="text-[#922e25]" />
          <h3 className="text-[14px] font-bold text-[#39251d]">
            崖壁僧房永久门牌总册（只读，{rooms.length} 间 · 永不回收销毁）
          </h3>
        </div>
        {rooms.length === 0 ? (
          <p className="rounded-[12px] bg-[#f6f0e5] p-4 text-center text-[11px] text-[#857362]">
            暂无已开凿崖壁僧房记录。
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-[#e4d8c3] text-[#7a6958]">
                <tr>
                  <th className="py-2 pr-3">门牌</th>
                  <th className="py-2 pr-3">楼层</th>
                  <th className="py-2 pr-3">户主昵称</th>
                  <th className="py-2 pr-3">展示称号</th>
                  <th className="py-2 pr-3">材质</th>
                  <th className="py-2 pr-3">实付确认费</th>
                  <th className="py-2">确认单号</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((r) => (
                  <tr key={r.doorId} className="border-b border-[#ede4d4] text-[#39251d]">
                    <td className="py-2 pr-3 font-bold">#{String(r.doorNumber).padStart(3, "0")}</td>
                    <td className="py-2 pr-3">第 {r.floor} 层</td>
                    <td className="py-2 pr-3">{r.ownerName}</td>
                    <td className="py-2 pr-3">{r.titleDisplay || "隐名"}</td>
                    <td className="py-2 pr-3">{r.material === "bronze" ? "青铜" : "原木"}</td>
                    <td className="py-2 pr-3">${r.feePaidUsd.toFixed(2)} USD</td>
                    <td className="py-2 font-mono text-[10px] text-[#857362]">{r.paymentOrderId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
