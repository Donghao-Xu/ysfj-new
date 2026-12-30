import {
  Bell,
  Check,
  Lock,
  Music,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import {
  AUDIO_CATEGORIES,
  AUDIO_SCENE_RULES,
  type AudioSceneRule,
  type BackgroundAudioPrefs,
  type BackgroundAudioTrack,
} from "../audio/v92AudioTypes";

interface V92AudioControlPanelProps {
  open: boolean;
  onClose: () => void;
  prefs: BackgroundAudioPrefs;
  tracks: BackgroundAudioTrack[];
  currentPlace: string;
  currentSceneRule: AudioSceneRule;
  majorSceneLabel: string;
  activeTrack: BackgroundAudioTrack | null;
  audioSourceReason?: "custom" | "weather" | "time" | "scene";
  timeSlotLabel?: string;
  weatherStatusText?: string;
  audioUnlocked: boolean;
  canChooseCustomTrack: boolean;
  isMeditatingInRetreatRoom?: boolean;
  isAdminUser: boolean;
  onUnlockAndEnable: () => void;
  onUpdatePrefs: (patch: Partial<BackgroundAudioPrefs>) => void;
  onResetPrefs: () => void;
  onOpenAdmin: () => void;
}

export function V92AudioControlPanel({
  open,
  onClose,
  prefs,
  tracks,
  currentPlace,
  currentSceneRule,
  majorSceneLabel,
  activeTrack,
  audioSourceReason = "scene",
  timeSlotLabel,
  weatherStatusText,
  audioUnlocked,
  canChooseCustomTrack,
  isMeditatingInRetreatRoom = false,
  isAdminUser,
  onUnlockAndEnable,
  onUpdatePrefs,
  onResetPrefs,
  onOpenAdmin,
}: V92AudioControlPanelProps) {
  if (!open) return null;

  const sceneLabel =
    majorSceneLabel ||
    AUDIO_SCENE_RULES.find((r) => r.id === currentSceneRule)?.label ||
    "寺庙入口及整个大院";
  const enabledTracks = [...tracks]
    .filter((t) => t.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="fixed right-5 top-16 z-30 w-[340px] max-w-[92vw] max-h-[82vh] flex flex-col overflow-hidden rounded-xl border border-[#e0b25c]/40 bg-[#171f1a]/95 text-[#f2e6ce] shadow-[0_18px_48px_rgba(0,0,0,0.6)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#e0b25c]/20 px-4 py-3">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-[#e0b25c]" />
          <div>
            <h3 className="text-[13px] font-semibold tracking-[0.06em] text-[#f8ecd2]">
              寺院背景音控制
            </h3>
            <p className="text-[10px] text-[#b9ab8f]">
              {currentPlace} · {sceneLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded p-1 text-[#c5b698] hover:bg-[#27332b] hover:text-[#f8ecd2]"
          aria-label="关闭声音面板"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-[12px]">
        {!audioUnlocked && (
          <button
            type="button"
            onClick={onUnlockAndEnable}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#c9953c] px-3 py-2 text-[12px] font-semibold text-[#171f1a] hover:bg-[#d7a44d]"
          >
            <Bell className="h-3.5 w-3.5" />
            点击启用声音（浏览器自动播放保护）
          </button>
        )}

        {/* Row 1: 背景音开关 */}
        <div className="flex items-center justify-between rounded-lg border border-[#e0b25c]/18 bg-[#1e2822] px-3 py-2">
          <div>
            <div className="font-medium text-[#f5e7ca]">背景音开关</div>
            <div className="text-[10px] text-[#a99c82]">开启或关闭寺院背景音</div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!prefs.enabled && !audioUnlocked) {
                onUnlockAndEnable();
              } else {
                onUpdatePrefs({ enabled: !prefs.enabled });
              }
            }}
            className={`cursor-pointer rounded-md px-3 py-1 text-[11px] font-semibold transition ${
              prefs.enabled
                ? "bg-[#c9953c] text-[#171f1a]"
                : "bg-[#2e3a32] text-[#b9ab8f]"
            }`}
          >
            {prefs.enabled ? "已开启" : "已关闭"}
          </button>
        </div>

        {/* Row 2: 当前地点、时段与气候背景音乐状态 */}
        <div className="rounded-lg border border-[#e0b25c]/18 bg-[#1e2822] px-3 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-medium text-[#f5e7ca]">
                {audioSourceReason === "weather"
                  ? "当前气候背景音乐"
                  : audioSourceReason === "time"
                    ? "当前时段背景音乐"
                    : "当前地点背景音乐"}
              </div>
              <div className="text-[10px] text-[#e8be68]">
                {[
                  sceneLabel,
                  timeSlotLabel ? `时段：${timeSlotLabel}` : null,
                  weatherStatusText ? `气候：${weatherStatusText}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-medium shrink-0 ${
                audioSourceReason === "weather"
                  ? "bg-[#234552] text-[#c7f0ff]"
                  : audioSourceReason === "time"
                    ? "bg-[#352f59] text-[#e6dcff]"
                    : audioSourceReason === "custom"
                      ? "bg-[#5b4720] text-[#f8e1a6]"
                      : "bg-[#2d4034] text-[#d8f3dd]"
              }`}
            >
              {audioSourceReason === "custom"
                ? "自主选定"
                : audioSourceReason === "weather"
                  ? "随气候切换"
                  : audioSourceReason === "time"
                    ? "随时段切换"
                    : "随地点切换"}
            </span>
          </div>
          <div className="text-[11px] text-[#d9ccb2]">
            {prefs.muted || !prefs.enabled || (canChooseCustomTrack && prefs.selectedTrackId === "mute")
              ? "当前状态：已静音"
              : activeTrack
                ? `正在播放：${activeTrack.name}`
                : audioSourceReason === "weather"
                  ? "当前气候：静音"
                  : audioSourceReason === "time"
                    ? "当前时段：静音"
                    : "当前地点：静音"}
          </div>
        </div>

        {/* Row 3: 音量控制（独立调整背景音量） */}
        <div className="rounded-lg border border-[#e0b25c]/18 bg-[#1e2822] px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-medium text-[#f5e7ca]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#e0b25c]" />
              音量控制
            </div>
            <span className="text-[11px] font-semibold text-[#e8be68]">
              {prefs.muted ? "静音" : `${Math.round(prefs.masterVolume * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(prefs.masterVolume * 100)}
            onChange={(e) => {
              const v = Number(e.target.value) / 100;
              onUpdatePrefs({ masterVolume: v, muted: v === 0 ? true : false });
            }}
            className="w-full accent-[#c9953c] cursor-pointer"
            aria-label="背景音量"
          />
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ fadeEnabled: !prefs.fadeEnabled })}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] transition ${
                prefs.fadeEnabled
                  ? "border-[#e0b25c]/45 bg-[#2a382e] text-[#f4e4c1]"
                  : "border-[#3a453e] bg-[#212b25] text-[#9b8f77]"
              }`}
            >
              <Wind className="h-3 w-3" />
              淡入淡出：{prefs.fadeEnabled ? "开" : "关"}
            </button>
            <button
              type="button"
              onClick={() => onUpdatePrefs({ muted: !prefs.muted })}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] transition ${
                prefs.muted
                  ? "border-[#c95b4e]/60 bg-[#5b241f] text-[#ffdcd6]"
                  : "border-[#3a453e] bg-[#212b25] text-[#e5d7bb]"
              }`}
            >
              {prefs.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
              {prefs.muted ? "已静音" : "一键静音"}
            </button>
          </div>
        </div>

        {/* Row 4: 自主选择音效（仅管理员或静修区房间静修时开放） */}
        {canChooseCustomTrack ? (
          <div className="rounded-lg border border-[#e0b25c]/18 bg-[#1e2822] px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 font-medium text-[#f5e7ca]">
                <Music className="h-3.5 w-3.5 text-[#e0b25c]" />
                自主选择背景音
              </div>
              {isMeditatingInRetreatRoom && !isAdminUser ? (
                <span className="rounded bg-[#3f6a4d] px-1.5 py-0.5 text-[9px] text-[#eef7ef]">
                  静修中可自选
                </span>
              ) : isAdminUser ? (
                <span className="rounded bg-[#5b4720] px-1.5 py-0.5 text-[9px] text-[#f8e1a6]">
                  管理员试听
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                onUpdatePrefs({ selectedTrackId: null, autoSwitch: true, muted: false });
                if (!audioUnlocked) onUnlockAndEnable();
              }}
              className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] transition ${
                prefs.selectedTrackId === null && prefs.autoSwitch
                  ? "bg-[#3f6a4d] text-[#f2fbf3] font-medium"
                  : "bg-[#26312a] text-[#ded0b4] hover:bg-[#2f3d34]"
              }`}
            >
              <span>跟随地点、时段与气候自动切换</span>
              {prefs.selectedTrackId === null && prefs.autoSwitch && (
                <Check className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="space-y-2 pt-1">
              {AUDIO_CATEGORIES.map((cat) => {
                const catTracks = enabledTracks.filter((t) => t.category === cat.id);
                if (catTracks.length === 0) return null;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="text-[10px] font-medium tracking-[0.06em] text-[#c7b387]">
                      {cat.label}
                    </div>
                    <div className="flex flex-col gap-1">
                      {catTracks.map((tr) => {
                        const isSelected = prefs.selectedTrackId === tr.id;
                        const isPlayingAuto =
                          prefs.selectedTrackId === null && activeTrack?.id === tr.id;
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => {
                              if (!audioUnlocked) onUnlockAndEnable();
                              onUpdatePrefs({
                                selectedTrackId: tr.id,
                                enabled: true,
                                muted: false,
                              });
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[11px] transition ${
                              isSelected
                                ? "bg-[#c9953c] text-[#171f1a] font-semibold"
                                : isPlayingAuto
                                  ? "bg-[#2d4034] text-[#f4e4c1] border border-[#e0b25c]/35"
                                  : "bg-[#26312a] text-[#ded0b4] hover:bg-[#2f3d34]"
                            }`}
                          >
                            <span className="truncate">{tr.name}</span>
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5 shrink-0" />
                            ) : isPlayingAuto ? (
                              <span className="shrink-0 text-[9px] text-[#e8be68]">当前播放</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() =>
                  onUpdatePrefs({ selectedTrackId: "mute", muted: true })
                }
                className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] transition ${
                  prefs.selectedTrackId === "mute"
                    ? "bg-[#5b241f] text-[#ffe1dc] font-semibold"
                    : "bg-[#26312a] text-[#c7b99e] hover:bg-[#332726]"
                }`}
              >
                <span>完全静音</span>
                {prefs.selectedTrackId === "mute" && <VolumeX className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#e0b25c]/18 bg-[#1b241f] px-3 py-2.5 text-[11px] leading-5 text-[#bfb195]">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-[#e8d5ae]">
              <Lock className="h-3.5 w-3.5 text-[#e0b25c]" />
              背景音乐随地点、时段与气候自动切换
            </div>
            背景音乐会随所在地点、当前时段（清晨/白天/黄昏/夜晚，夜间绝无鸟鸣）及实时气候自动切换；在
            <span className="font-medium text-[#e8be68]">静修区房间内静修</span>
            时，可自主选择背景音乐。
          </div>
        )}

        {/* Row 5: 个人偏好（自动保存） */}
        <div className="flex items-center justify-between rounded-lg border border-[#e0b25c]/18 bg-[#1e2822] px-3 py-2">
          <div>
            <div className="font-medium text-[#f5e7ca]">音量偏好</div>
            <div className="text-[10px] text-[#a99c82]">
              已自动保存当前音量与淡入淡出设置
            </div>
          </div>
          <button
            type="button"
            onClick={onResetPrefs}
            className="flex cursor-pointer items-center gap-1 rounded-md border border-[#e0b25c]/25 bg-[#26312a] px-2 py-1 text-[10px] text-[#dfd1b5] hover:bg-[#324037]"
          >
            <RotateCcw className="h-3 w-3" />
            恢复默认
          </button>
        </div>
      </div>

      {/* Admin shortcut only visible to admins */}
      {isAdminUser && (
        <div className="border-t border-[#e0b25c]/20 px-4 py-2.5">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#e0b25c]/35 bg-[#232f28] py-1.5 text-[11px] font-medium text-[#f1e1bc] hover:bg-[#2d3c33]"
          >
            <Settings2 className="h-3.5 w-3.5 text-[#e0b25c]" />
            打开音效管理（曲库 · 地点 · 时段 · 气候 · 法器）
          </button>
        </div>
      )}
    </div>
  );
}

