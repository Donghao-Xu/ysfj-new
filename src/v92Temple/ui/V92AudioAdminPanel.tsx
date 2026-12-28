import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  FileAudio,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  deleteAudioBlob,
  formatDuration,
  formatFileSize,
  getTrackUsages,
  loadAudioPrefs,
  loadAudioTracks,
  probeAudioDuration,
  saveAudioBlob,
  saveAudioTracks,
  subscribeAudioStore,
} from "../audio/v92AudioStore";
import { V92TempleAudioEngine } from "../audio/v92AudioEngine";
import {
  ACCEPTED_AUDIO_EXTENSIONS,
  AUDIO_BUILDING_OPTIONS,
  AUDIO_CATEGORIES,
  AUDIO_SCENE_RULES,
  MAX_UPLOAD_BYTES,
  type AudioCategory,
  type AudioSceneRule,
  type BackgroundAudioPrefs,
  type BackgroundAudioTrack,
} from "../audio/v92AudioTypes";

import {
  assertPermission,
  hasPermission,
  recordAuditLog,
  resolveCurrentActor,
} from "../rbac/v92RbacStore";
import type { RbacActorContext } from "../rbac/v92RbacTypes";

interface V92AudioAdminPanelProps {
  theme?: "light" | "dark";
  externalEngine?: V92TempleAudioEngine | null;
  actor?: RbacActorContext;
  onClose?: () => void;
}

type FilterCategory = "all" | AudioCategory;

function isAcceptedAudioFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    file.type.startsWith("audio/") ||
    ACCEPTED_AUDIO_EXTENSIONS.some((ext) => name.endsWith(ext))
  );
}

export function V92AudioAdminPanel({
  theme = "light",
  externalEngine = null,
  actor,
  onClose,
}: V92AudioAdminPanelProps) {
  const effectiveActor = actor ?? resolveCurrentActor();
  const canUpload = hasPermission(effectiveActor, "audio.upload");
  const canEdit = hasPermission(effectiveActor, "audio.edit");
  const canPublish = hasPermission(effectiveActor, "audio.publish");
  const canRules = hasPermission(effectiveActor, "audio.rules");
  const canDelete = hasPermission(effectiveActor, "audio.delete");

  const isDark = theme === "dark";
  const [tracks, setTracks] = useState<BackgroundAudioTrack[]>(() => loadAudioTracks());
  const [prefs, setPrefs] = useState<BackgroundAudioPrefs>(() => loadAudioPrefs());
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("all");
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [usageTrackId, setUsageTrackId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editing, setEditing] = useState<BackgroundAudioTrack | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create/Upload form fields
  const [newName, setNewName] = useState("");
  const [newCat, setNewCat] = useState<AudioCategory>("nature");
  const [newDesc, setNewDesc] = useState("");
  const [newCopyright, setNewCopyright] = useState("");
  const [newFile, setNewFile] = useState<File | null>(null);
  const [newVolume, setNewVolume] = useState(0.6);
  const [newLoop, setNewLoop] = useState(true);
  const [newFadeIn, setNewFadeIn] = useState(2.0);
  const [newFadeOut, setNewFadeOut] = useState(1.8);
  const [newBuildings, setNewBuildings] = useState<string[]>([]);
  const [newScenes, setNewScenes] = useState<AudioSceneRule[]>([]);
  const [busy, setBusy] = useState(false);

  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const ownedEngineRef = useRef<V92TempleAudioEngine | null>(null);

  const getEngine = (): V92TempleAudioEngine => {
    if (externalEngine) return externalEngine;
    if (!ownedEngineRef.current) {
      ownedEngineRef.current = new V92TempleAudioEngine();
    }
    return ownedEngineRef.current;
  };

  useEffect(() => {
    const unsub = subscribeAudioStore(() => {
      setTracks(loadAudioTracks());
      setPrefs(loadAudioPrefs());
    });
    const eng = getEngine();
    eng.setOnPreviewEnded(() => setPreviewTrackId(null));
    return () => {
      unsub();
      if (ownedEngineRef.current) {
        ownedEngineRef.current.dispose();
        ownedEngineRef.current = null;
      } else {
        externalEngine?.stopPreview();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalEngine]);

  const showNotice = (text: string, tone: "ok" | "warn" = "ok") => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const filteredTracks = useMemo(() => {
    const sorted = [...tracks].sort((a, b) => a.sortOrder - b.sortOrder);
    if (categoryFilter === "all") return sorted;
    return sorted.filter((t) => t.category === categoryFilter);
  }, [tracks, categoryFilter]);

  const categoryCounts = useMemo(() => {
    const map: Record<FilterCategory, number> = {
      all: tracks.length,
      chanting: 0,
      nature: 0,
      meditation: 0,
      ritual: 0,
    };
    tracks.forEach((t) => {
      map[t.category] += 1;
    });
    return map;
  }, [tracks]);

  const handleTogglePreview = async (track: BackgroundAudioTrack) => {
    const eng = getEngine();
    if (previewTrackId === track.id) {
      eng.stopPreview();
      setPreviewTrackId(null);
      return;
    }
    const ok = await eng.previewTrack(track);
    if (ok) {
      setPreviewTrackId(track.id);
    } else {
      showNotice("未能播放该音频，请确认音频文件存在或浏览器允许播放。", "warn");
    }
  };

  const handleUploadCreate = async () => {
    const permCheck = assertPermission(
      effectiveActor,
      "audio.upload",
      newName.trim() || newFile?.name || "新音效",
      "上传新背景音效",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无上传音效权限。", "warn");
      return;
    }
    if (!newFile) {
      showNotice("请先选择 MP3 / WAV / AAC / OGG 音频文件。", "warn");
      return;
    }
    if (!isAcceptedAudioFile(newFile)) {
      showNotice("仅支持 MP3、WAV、AAC、OGG、M4A 格式音频。", "warn");
      return;
    }
    if (newFile.size > MAX_UPLOAD_BYTES) {
      showNotice("单个音频文件大小不能超过 50MB。", "warn");
      return;
    }
    const cleanName = newName.trim() || newFile.name.replace(/\.[^.]+$/, "");
    setBusy(true);
    try {
      const id = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await saveAudioBlob(id, newFile);
      const durationSec = await probeAudioDuration(newFile);
      const newTrack: BackgroundAudioTrack = {
        id,
        name: cleanName,
        category: newCat,
        description: newDesc.trim(),
        copyright: newCopyright.trim() || "自有上传音频（请确认已获授权）",
        sourceType: "uploaded",
        fileName: newFile.name,
        mimeType: newFile.type || "audio/mpeg",
        fileSizeBytes: newFile.size,
        durationSec,
        defaultVolume: newVolume,
        loop: newLoop,
        fadeInSec: newFadeIn,
        fadeOutSec: newFadeOut,
        enabled: true,
        sortOrder: tracks.length + 1,
        targetBuildings: newBuildings,
        sceneRules: newScenes,
        updatedAt: Date.now(),
      };
      saveAudioTracks([...tracks, newTrack]);
      void recordAuditLog({
        actor: effectiveActor,
        action: "audio.upload",
        target: cleanName,
        summary: `上传音频「${newFile.name}」（分类：${newCat}，${formatFileSize(newFile.size)}）`,
        result: "success",
      });
      setNewName("");
      setNewDesc("");
      setNewCopyright("");
      setNewFile(null);
      setNewBuildings([]);
      setNewScenes([]);
      setShowCreateForm(false);
      showNotice(`已上传并添加音效「${cleanName}」。`);
    } catch {
      showNotice("保存音频失败，请检查浏览器存储空间。", "warn");
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const targetId = replacingId;
    setReplacingId(null);
    if (!file || !targetId) return;
    const permCheck = assertPermission(
      effectiveActor,
      "audio.upload",
      targetId,
      `替换背景音效文件为「${file.name}」`,
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无替换音效权限。", "warn");
      return;
    }
    if (!isAcceptedAudioFile(file)) {
      showNotice("仅支持 MP3、WAV、AAC、OGG、M4A 格式音频。", "warn");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showNotice("音频文件大小不能超过 50MB。", "warn");
      return;
    }
    setBusy(true);
    try {
      await saveAudioBlob(targetId, file);
      const durationSec = await probeAudioDuration(file);
      const updated = tracks.map((t) =>
        t.id === targetId
          ? {
              ...t,
              sourceType: "uploaded" as const,
              fileName: file.name,
              mimeType: file.type || "audio/mpeg",
              fileSizeBytes: file.size,
              durationSec,
              updatedAt: Date.now(),
            }
          : t,
      );
      saveAudioTracks(updated);
      if (previewTrackId === targetId) {
        getEngine().stopPreview();
        setPreviewTrackId(null);
      }
      showNotice(`已成功替换音频文件为「${file.name}」。`);
      void recordAuditLog({
        actor: effectiveActor,
        action: "audio.upload",
        target: targetId,
        summary: `替换音效文件为「${file.name}」`,
        result: "success",
      });
    } catch {
      showNotice("替换音频失败，请稍后重试。", "warn");
    } finally {
      setBusy(false);
    }
  };

  const handleMove = (trackId: string, dir: -1 | 1) => {
    const permCheck = assertPermission(effectiveActor, "audio.edit", trackId, "调整音效排序");
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无编辑音效权限。", "warn");
      return;
    }
    const sorted = [...tracks].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((t) => t.id === trackId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const copy = [...sorted];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;
    saveAudioTracks(copy.map((t, i) => ({ ...t, sortOrder: i + 1 })));
  };

  const handleToggleEnabled = (trackId: string) => {
    const target = tracks.find((t) => t.id === trackId);
    const permCheck = assertPermission(
      effectiveActor,
      "audio.publish",
      target?.name || trackId,
      target?.enabled ? "停用音效" : "启用音效",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无启用/停用音效权限。", "warn");
      return;
    }
    const updated = tracks.map((t) =>
      t.id === trackId ? { ...t, enabled: !t.enabled, updatedAt: Date.now() } : t,
    );
    saveAudioTracks(updated);
    void recordAuditLog({
      actor: effectiveActor,
      action: "audio.publish",
      target: target?.name || trackId,
      summary: target?.enabled ? "停用音效" : "启用音效",
      result: "success",
    });
  };

  const handleSaveEdit = () => {
    if (!editing) return;
    const original = tracks.find((t) => t.id === editing.id);
    const rulesChanged =
      original &&
      (JSON.stringify(original.sceneRules) !== JSON.stringify(editing.sceneRules) ||
        JSON.stringify(original.targetBuildings) !== JSON.stringify(editing.targetBuildings));
    const permCheck = assertPermission(
      effectiveActor,
      rulesChanged && !canEdit ? "audio.rules" : "audio.edit",
      editing.name,
      "保存音效元数据与播放规则",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无编辑音效权限。", "warn");
      return;
    }
    if (rulesChanged && !canRules) {
      const ruleCheck = assertPermission(
        effectiveActor,
        "audio.rules",
        editing.name,
        "修改音效播放规则与建筑绑定",
      );
      if (!ruleCheck.ok) {
        showNotice(ruleCheck.error || "无修改播放规则权限。", "warn");
        return;
      }
    }
    if (!editing.name.trim()) {
      showNotice("音效名称不能为空。", "warn");
      return;
    }
    const updated = tracks.map((t) =>
      t.id === editing.id
        ? { ...editing, name: editing.name.trim(), updatedAt: Date.now() }
        : t,
    );
    saveAudioTracks(updated);
    void recordAuditLog({
      actor: effectiveActor,
      action: rulesChanged ? "audio.rules" : "audio.edit",
      target: editing.name.trim(),
      summary: `更新音效配置${rulesChanged ? "（含场景/建筑播放规则）" : ""}`,
      result: "success",
    });
    setEditing(null);
    showNotice(`已保存「${editing.name.trim()}」的配置。`);
  };

  const handleConfirmDelete = async (track: BackgroundAudioTrack) => {
    const permCheck = assertPermission(
      effectiveActor,
      "audio.delete",
      track.name,
      "删除背景音效",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无删除音效权限。", "warn");
      return;
    }
    const usages = getTrackUsages(track, prefs);
    if (usages.length > 0 && deleteConfirmId !== track.id) {
      setDeleteConfirmId(track.id);
      return;
    }
    if (previewTrackId === track.id) {
      getEngine().stopPreview();
      setPreviewTrackId(null);
    }
    if (track.sourceType === "uploaded") {
      await deleteAudioBlob(track.id);
    }
    saveAudioTracks(tracks.filter((t) => t.id !== track.id));
    setDeleteConfirmId(null);
    void recordAuditLog({
      actor: effectiveActor,
      action: "audio.delete",
      target: track.name,
      summary: `删除背景音效（原使用位置数：${usages.length}）`,
      result: "success",
    });
    showNotice(`已删除音效「${track.name}」。`);
  };

  const toggleChip = <T extends string>(arr: T[], val: T): T[] =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  // Theme class helpers
  const cardCls = isDark
    ? "border-[#e0b25c]/22 bg-[#1c2620] text-[#f2e6ce]"
    : "border-[#e4d8c3] bg-[#fffaf1] text-[#39251d]";
  const subTextCls = isDark ? "text-[#b6a88c]" : "text-[#857362]";
  const inputCls = isDark
    ? "w-full rounded-lg border border-[#e0b25c]/25 bg-[#131a16] px-2.5 py-1.5 text-[12px] text-[#f4e7cb] placeholder:text-[#7f7561]"
    : "w-full rounded-lg border border-[#e4d8c3] bg-[#f6f0e5] px-2.5 py-1.5 text-[12px] text-[#39251d]";
  const tabIdleCls = isDark
    ? "bg-[#222d26] text-[#c8b99a] hover:bg-[#2c3a31]"
    : "bg-[#eadfc9] text-[#563b2c] hover:bg-[#dfd1b5]";
  const tabActiveCls = isDark
    ? "bg-[#c9953c] text-[#171f1a] font-semibold"
    : "bg-[#922e25] text-[#fff8eb] font-semibold";

  return (
    <div className={`space-y-3 ${isDark ? "text-[#f2e6ce]" : "text-[#39251d]"}`}>
      {/* Hidden replace file input */}
      <input
        ref={replaceInputRef}
        type="file"
        accept={ACCEPTED_AUDIO_EXTENSIONS.join(",")}
        className="hidden"
        onChange={handleReplaceFile}
      />

      {/* Header bar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 ${cardCls}`}>
        <div>
          <h2 className="text-[15px] font-bold tracking-[0.04em]">
            背景音效管理
          </h2>
          <p className={`mt-0.5 text-[11px] ${subTextCls}`}>
            诵经声、自然声、冥想音乐与法器氛围独立分类管理；支持上传 MP3/WAV/AAC/OGG、试听、替换、排序及防误删保护。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canUpload}
            onClick={() => setShowCreateForm((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${
              isDark
                ? "bg-[#c9953c] text-[#171f1a] hover:bg-[#d7a44d]"
                : "bg-[#922e25] text-[#fff8eb] hover:bg-[#a8362b]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            上传新音效
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`cursor-pointer rounded-lg p-1.5 ${subTextCls} hover:opacity-80`}
              aria-label="关闭音效管理"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg px-3.5 py-2 text-[12px] font-medium ${
            notice.tone === "warn"
              ? isDark
                ? "bg-[#5b241f] text-[#ffdcd6]"
                : "bg-[#fee2e2] text-[#991b1b]"
              : isDark
                ? "bg-[#264230] text-[#daf5df]"
                : "bg-[#eadfc9] text-[#39251d]"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Separated Category Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: "all" as const, label: `全部 (${categoryCounts.all})` },
          ...AUDIO_CATEGORIES.map((c) => ({
            id: c.id,
            label: `${c.label} (${categoryCounts[c.id]})`,
          })),
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategoryFilter(tab.id)}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11px] transition ${
              categoryFilter === tab.id ? tabActiveCls : tabIdleCls
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Upload New Audio Form */}
      {showCreateForm && (
        <div className={`space-y-3 rounded-xl border p-4 ${cardCls}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-bold">上传新背景音效</h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className={`cursor-pointer text-[11px] ${subTextCls}`}
            >
              收起
            </button>
          </div>
          <label
            className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-4 text-center ${
              isDark
                ? "border-[#e0b25c]/40 bg-[#141c17] hover:bg-[#19231d]"
                : "border-[#c59a53] bg-[#f6f0e5] hover:bg-[#efe6d5]"
            }`}
          >
            <Upload className="h-5 w-5 text-[#c9953c]" />
            <span className="text-[12px] font-medium">
              {newFile ? newFile.name : "点击选择音频文件（MP3 / WAV / AAC / OGG / M4A）"}
            </span>
            <span className={`text-[10px] ${subTextCls}`}>
              {newFile ? formatFileSize(newFile.size) : "单文件最大 50MB，将安全保存在本地媒体库"}
            </span>
            <input
              type="file"
              accept={ACCEPTED_AUDIO_EXTENSIONS.join(",")}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setNewFile(f);
                if (f && !newName.trim()) {
                  setNewName(f.name.replace(/\.[^.]+$/, ""));
                }
              }}
            />
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>音效名称</label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：晨间大雄宝殿诵经"
                className={inputCls}
              />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>音效分类</label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as AudioCategory)}
                className={inputCls}
              >
                {AUDIO_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>描述说明</label>
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="简述音效氛围与适用场景"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>版权信息</label>
              <input
                value={newCopyright}
                onChange={(e) => setNewCopyright(e.target.value)}
                placeholder="来源 / 作者 / 授权说明"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>
                默认音量 {Math.round(newVolume * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(newVolume * 100)}
                onChange={(e) => setNewVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#c9953c]"
              />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>淡入 (秒)</label>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={newFadeIn}
                onChange={(e) => setNewFadeIn(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subTextCls}`}>淡出 (秒)</label>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={newFadeOut}
                onChange={(e) => setNewFadeOut(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 pt-4 text-[11px]">
              <input
                type="checkbox"
                checked={newLoop}
                onChange={(e) => setNewLoop(e.target.checked)}
                className="accent-[#c9953c]"
              />
              循环播放
            </label>
          </div>

          <div>
            <div className={`mb-1 text-[10px] ${subTextCls}`}>场景播放规则</div>
            <div className="flex flex-wrap gap-1.5">
              {AUDIO_SCENE_RULES.map((rule) => (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => setNewScenes(toggleChip(newScenes, rule.id))}
                  className={`cursor-pointer rounded px-2 py-1 text-[10px] ${
                    newScenes.includes(rule.id) ? tabActiveCls : tabIdleCls
                  }`}
                >
                  {rule.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={`mb-1 text-[10px] ${subTextCls}`}>对应建筑绑定（可选）</div>
            <div className="flex flex-wrap gap-1">
              {AUDIO_BUILDING_OPTIONS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setNewBuildings(toggleChip(newBuildings, b.id))}
                  className={`cursor-pointer rounded px-2 py-0.5 text-[10px] ${
                    newBuildings.includes(b.id) ? tabActiveCls : tabIdleCls
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleUploadCreate}
            className={`w-full cursor-pointer rounded-lg py-2 text-[12px] font-semibold disabled:opacity-50 ${
              isDark
                ? "bg-[#c9953c] text-[#171f1a]"
                : "bg-[#922e25] text-[#fff8eb]"
            }`}
          >
            {busy ? "正在保存音频…" : "确认上传并添加到音效库"}
          </button>
        </div>
      )}

      {/* Track List */}
      <div className="space-y-2">
        {filteredTracks.length === 0 && (
          <div className={`rounded-xl border p-6 text-center text-[12px] ${cardCls} ${subTextCls}`}>
            当前分类暂无音效，点击上方「上传新音效」添加。
          </div>
        )}
        {filteredTracks.map((tr) => {
          const usages = getTrackUsages(tr, prefs);
          const isPreviewing = previewTrackId === tr.id;
          const catLabel =
            AUDIO_CATEGORIES.find((c) => c.id === tr.category)?.label ?? tr.category;
          const globalIndex = [...tracks]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .findIndex((t) => t.id === tr.id);

          return (
            <div key={tr.id} className={`rounded-xl border p-3 ${cardCls} ${!tr.enabled ? "opacity-65" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FileAudio className="h-3.5 w-3.5 shrink-0 text-[#c9953c]" />
                    <span className="text-[13px] font-semibold">{tr.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        isDark ? "bg-[#2a382e] text-[#e8be68]" : "bg-[#eadfc9] text-[#563b2c]"
                      }`}
                    >
                      {catLabel}
                    </span>
                    <span className={`text-[10px] ${subTextCls}`}>
                      {tr.sourceType === "builtin" ? "内置合成" : formatFileSize(tr.fileSizeBytes)} ·{" "}
                      {formatDuration(tr.durationSec)}
                    </span>
                    {!tr.enabled && (
                      <span className="rounded bg-[#5b241f] px-1.5 py-0.5 text-[10px] text-[#ffdcd6]">
                        已停用
                      </span>
                    )}
                  </div>
                  {tr.description && (
                    <p className={`mt-1 text-[11px] leading-4 ${subTextCls}`}>{tr.description}</p>
                  )}
                  <div className={`mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] ${subTextCls}`}>
                    <span>版权：{tr.copyright || "未填写"}</span>
                    <span>默认音量：{Math.round(tr.defaultVolume * 100)}%</span>
                    <span>淡入/淡出：{tr.fadeInSec}s / {tr.fadeOutSec}s</span>
                    <span>{tr.loop ? "循环播放" : "单次播放"}</span>
                  </div>
                  {usages.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px]">
                      <span className={subTextCls}>使用位置：</span>
                      {usages.slice(0, 5).map((u, i) => (
                        <span
                          key={`${u.kind}-${i}`}
                          className={`rounded px-1.5 py-0.5 ${
                            u.kind === "preference"
                              ? "bg-[#922e25] text-[#fff8eb]"
                              : isDark
                                ? "bg-[#26352b] text-[#d5e7d5]"
                                : "bg-[#e7f0e7] text-[#284b2c]"
                          }`}
                        >
                          {u.label}
                        </span>
                      ))}
                      {usages.length > 5 && (
                        <span className={subTextCls}>+{usages.length - 5} 处</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleTogglePreview(tr)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                      isPreviewing
                        ? "bg-[#c9953c] text-[#171f1a]"
                        : tabIdleCls
                    }`}
                  >
                    {isPreviewing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {isPreviewing ? "暂停" : "试听"}
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit && !canRules}
                    onClick={() => setEditing({ ...tr })}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] disabled:cursor-not-allowed disabled:opacity-40 ${tabIdleCls}`}
                    title="编辑配置"
                  >
                    <Edit3 className="h-3 w-3" />
                    编辑
                  </button>
                  <button
                    type="button"
                    disabled={!canUpload}
                    onClick={() => {
                      setReplacingId(tr.id);
                      replaceInputRef.current?.click();
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] disabled:cursor-not-allowed disabled:opacity-40 ${tabIdleCls}`}
                    title="替换音频文件"
                  >
                    <RefreshCw className="h-3 w-3" />
                    替换
                  </button>
                  <button
                    type="button"
                    disabled={!canPublish}
                    onClick={() => handleToggleEnabled(tr.id)}
                    className={`cursor-pointer rounded px-2 py-1 text-[11px] disabled:cursor-not-allowed disabled:opacity-40 ${
                      tr.enabled
                        ? isDark
                          ? "bg-[#2e4b37] text-[#e6f6e8]"
                          : "bg-[#dcebdc] text-[#264b2c]"
                        : tabIdleCls
                    }`}
                  >
                    {tr.enabled ? "启用中" : "已停用"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUsageTrackId(usageTrackId === tr.id ? null : tr.id)}
                    className={`cursor-pointer rounded p-1 ${tabIdleCls}`}
                    title="查看全部使用位置"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit || globalIndex <= 0}
                    onClick={() => handleMove(tr.id, -1)}
                    className={`cursor-pointer rounded p-1 disabled:opacity-35 ${tabIdleCls}`}
                    title="上移排序"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit || globalIndex >= tracks.length - 1}
                    onClick={() => handleMove(tr.id, 1)}
                    className={`cursor-pointer rounded p-1 disabled:opacity-35 ${tabIdleCls}`}
                    title="下移排序"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canDelete}
                    onClick={() => handleConfirmDelete(tr)}
                    className="cursor-pointer rounded p-1 text-[#ef4444] hover:bg-[#ef4444]/15 disabled:cursor-not-allowed disabled:opacity-35"
                    title={!canDelete ? "需单独授权删除权限" : usages.length > 0 ? "使用中，点击查看防误删提示" : "删除音效"}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Expanded usage list */}
              {usageTrackId === tr.id && (
                <div
                  className={`mt-2.5 rounded-lg border px-3 py-2 text-[11px] ${
                    isDark ? "border-[#e0b25c]/20 bg-[#141c17]" : "border-[#e4d8c3] bg-[#f6f0e5]"
                  }`}
                >
                  <div className="font-semibold">完整使用位置（共 {usages.length} 处）</div>
                  {usages.length === 0 ? (
                    <div className={`mt-1 ${subTextCls}`}>当前未绑定任何建筑或场景，可安全删除。</div>
                  ) : (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {usages.map((u, idx) => (
                        <span key={idx} className={`rounded px-2 py-0.5 ${tabIdleCls}`}>
                          {u.kind === "building" ? "建筑：" : u.kind === "scene" ? "场景：" : "偏好："}
                          {u.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* In-use Delete Protection Confirmation */}
              {deleteConfirmId === tr.id && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#ef4444]/50 bg-[#ef4444]/10 px-3 py-2 text-[11px]">
                  <div className="flex items-center gap-1.5 text-[#ef4444]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      该音频正被 <strong>{usages.length}</strong> 处建筑/场景或用户偏好使用，建议先解除绑定或改用停用。仍要强制删除吗？
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(null)}
                      className={`cursor-pointer rounded px-2 py-1 ${tabIdleCls}`}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(tr)}
                      className="cursor-pointer rounded bg-[#dc2626] px-2.5 py-1 font-semibold text-white"
                    >
                      仍要删除
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className={`w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-xl border p-4 space-y-3 shadow-2xl ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold">编辑音效配置</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className={`cursor-pointer p-1 ${subTextCls}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>音效名称</label>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>音效分类</label>
                <select
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({ ...editing, category: e.target.value as AudioCategory })
                  }
                  className={inputCls}
                >
                  {AUDIO_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>描述</label>
                <textarea
                  rows={2}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>版权信息</label>
                <input
                  value={editing.copyright}
                  onChange={(e) => setEditing({ ...editing, copyright: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div>
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>
                  默认音量 {Math.round(editing.defaultVolume * 100)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(editing.defaultVolume * 100)}
                  onChange={(e) =>
                    setEditing({ ...editing, defaultVolume: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-[#c9953c]"
                />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>淡入 (秒)</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={editing.fadeInSec}
                  onChange={(e) => setEditing({ ...editing, fadeInSec: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subTextCls}`}>淡出 (秒)</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={editing.fadeOutSec}
                  onChange={(e) => setEditing({ ...editing, fadeOutSec: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div className="flex flex-col justify-end gap-1 text-[11px]">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={editing.loop}
                    onChange={(e) => setEditing({ ...editing, loop: e.target.checked })}
                    className="accent-[#c9953c]"
                  />
                  循环播放
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={editing.enabled}
                    onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                    className="accent-[#c9953c]"
                  />
                  启用音效
                </label>
              </div>
            </div>

            <div>
              <div className={`mb-1 text-[10px] ${subTextCls}`}>场景播放规则</div>
              <div className="flex flex-wrap gap-1.5">
                {AUDIO_SCENE_RULES.map((rule) => (
                  <button
                    key={rule.id}
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        sceneRules: toggleChip(editing.sceneRules, rule.id),
                      })
                    }
                    className={`cursor-pointer rounded px-2 py-1 text-[10px] ${
                      editing.sceneRules.includes(rule.id) ? tabActiveCls : tabIdleCls
                    }`}
                  >
                    {rule.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className={`mb-1 text-[10px] ${subTextCls}`}>对应建筑</div>
              <div className="flex flex-wrap gap-1">
                {AUDIO_BUILDING_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        targetBuildings: toggleChip(editing.targetBuildings, b.id),
                      })
                    }
                    className={`cursor-pointer rounded px-2 py-0.5 text-[10px] ${
                      editing.targetBuildings.includes(b.id) ? tabActiveCls : tabIdleCls
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12px] ${tabIdleCls}`}
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-4 py-1.5 text-[12px] font-semibold ${
                  isDark ? "bg-[#c9953c] text-[#171f1a]" : "bg-[#922e25] text-[#fff8eb]"
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                保存配置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
