import { Clock, Music, Pause, Play, Volume2, VolumeX } from "lucide-react";
import {
  V80_AUDIO_TRACK_LABELS,
  type V80AudioManifest,
  type V80AudioTrackId,
  type V80RoomAudioState,
} from "@/v80Meditation/v80MeditationAudio";
import type { V80MeditationRoomSpec } from "@/v80Meditation/v80MeditationCompound";

type Props = {
  room: V80MeditationRoomSpec;
  audioState: V80RoomAudioState;
  manifest: V80AudioManifest | null;
  occupiedSoloRoomsCount: number;
  seatedMeditation: boolean;
  meditationPhase?: "none" | "sitting_down" | "meditating" | "standing_up";
  onToggleSeated: () => void;
  onUpdateAudio: (patch: Partial<Omit<V80RoomAudioState, "roomId">>) => void;
};

function formatTimer(sec: number | null): string {
  if (sec === null) return "不限";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function V80MeditationControlPanel({
  room,
  audioState,
  manifest,
  occupiedSoloRoomsCount,
  seatedMeditation,
  meditationPhase = "none",
  onToggleSeated,
  onUpdateAudio,
}: Props) {
  const isCollective = room.audioMode === "collective";
  const availableCount = manifest?.availableCount ?? 0;
  const totalSlots = manifest?.totalSlots ?? 18;
  const meditationReady =
    manifest?.tracks.filter((t) => t.category === "meditation" && t.available).length ?? 0;
  const freeSoloRooms = Math.max(0, 10 - occupiedSoloRoomsCount);
  const sitBtnLabel =
    meditationPhase === "sitting_down"
      ? "正在安坐…"
      : meditationPhase === "standing_up"
        ? "正在起身…"
        : seatedMeditation
          ? "起身站立"
          : "蒲团静坐";

  return (
    <div className="pointer-events-auto w-[348px] max-w-[92vw] border border-[#d5b372]/45 bg-[#15110d]/95 p-3.5 text-xs text-[#efe3cd] shadow-2xl">
      <div className="flex items-start justify-between gap-2 border-b border-[#c9a86a]/20 pb-2">
        <div>
          <div className="flex items-center gap-1.5 font-medium text-[#f4e6cb]">
            <Music className="h-3.5 w-3.5 text-[#d7b471]" />
            <span>{room.name}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#b4a284]">
            {room.capacityLabel} ·{" "}
            {isCollective ? "大禅堂联动声场" : "本室独立可控声场（离院自动停止）"}
          </div>
          <div className="mt-0.5 text-[10px] text-[#9b8d72]">
            单人静室空闲 {freeSoloRooms}/10 间（服务端独占互斥）
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleSeated}
          className={`shrink-0 px-2 py-1 text-[11px] ${
            seatedMeditation || meditationPhase !== "none"
              ? "bg-[#c9a86a] font-medium text-[#17120c]"
              : "border border-[#c9a86a]/35 text-[#dfd0b3] hover:bg-[#231c15]"
          }`}
        >
          {sitBtnLabel}
        </button>
      </div>

      {/* Honest audio asset manifest status */}
      <div className="mt-2 border border-[#c9a86a]/20 bg-[#1b1611] px-2 py-1.5 text-[10px]">
        {meditationReady > 0 ? (
          <div className="text-[#bfe0ab]">
            实录禅音就绪（全寺 {availableCount}/{totalSlots} 槽位 · 目录：{manifest?.directory}）
          </div>
        ) : (
          <div className="text-[#dfbe86]">
            未接入真实录音（{manifest?.directory ?? "public/audio/v80"} 暂无实录文件），已保持静默；可先接入外部实录 URL。
          </div>
        )}
      </div>

      <div className="mt-2.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateAudio({ playing: !audioState.playing })}
            className="flex flex-1 items-center justify-center gap-1.5 border border-[#c9a86a]/40 bg-[#231c15] py-1.5 text-xs font-medium text-[#f3e4c6] hover:bg-[#2f251b]"
          >
            {audioState.playing ? (
              <>
                <Pause className="h-3.5 w-3.5 text-[#e2be76]" />
                暂停静修音
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[#e2be76]" />
                开启静修音
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onUpdateAudio({ muted: !audioState.muted })}
            className="flex items-center gap-1 border border-[#c9a86a]/30 bg-[#1d1712] px-2.5 py-1.5 text-[11px] text-[#ded0b6] hover:bg-[#282018]"
            title="静音切换"
          >
            {audioState.muted ? (
              <VolumeX className="h-3.5 w-3.5 text-[#d97d6c]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#d7b471]" />
            )}
            {audioState.muted ? "已静音" : "静音"}
          </button>
        </div>

        <div>
          <label className="block text-[10px] text-[#b4a284]">禅音曲目</label>
          <select
            value={audioState.trackId}
            onChange={(e) =>
              onUpdateAudio({ trackId: e.target.value as V80AudioTrackId })
            }
            className="mt-1 w-full border border-[#c9a86a]/30 bg-[#1e1812] px-2 py-1 text-[11px] text-[#efe3cc] outline-none"
          >
            {(Object.keys(V80_AUDIO_TRACK_LABELS) as V80AudioTrackId[]).map(
              (id) => {
                const slot = manifest?.tracks.find((t) => t.id === id);
                const suffix =
                  id === "silent"
                    ? ""
                    : slot?.available
                      ? "（已接入真实录音）"
                      : "（需要用户提供录音 · 静默）";
                return (
                  <option key={id} value={id}>
                    {V80_AUDIO_TRACK_LABELS[id]}
                    {suffix}
                  </option>
                );
              },
            )}
          </select>
        </div>

        <div>
          <div className="flex justify-between text-[10px] text-[#cbbd9f]">
            <span>背景禅音音量</span>
            <span>{Math.round(audioState.bgmVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={audioState.bgmVolume}
            onChange={(e) =>
              onUpdateAudio({ bgmVolume: Number(e.target.value) })
            }
            className="mt-0.5 w-full accent-[#c9a86a]"
          />
        </div>

        <div className="border border-[#c9a86a]/20 bg-[#1b1611] p-2">
          <div className="flex items-center justify-between">
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#e7d8ba]">
              <input
                type="checkbox"
                checked={audioState.woodfishEnabled}
                onChange={(e) =>
                  onUpdateAudio({ woodfishEnabled: e.target.checked })
                }
                className="accent-[#c9a86a]"
              />
              <span>木鱼伴修节律</span>
            </label>
            <span className="text-[10px] text-[#bfa982]">
              {audioState.woodfishBpm} 次/分
            </span>
          </div>
          {audioState.woodfishEnabled && (
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] text-[#a9987b]">木鱼速度 (40~120)</div>
                <input
                  type="range"
                  min={40}
                  max={120}
                  step={2}
                  value={audioState.woodfishBpm}
                  onChange={(e) =>
                    onUpdateAudio({ woodfishBpm: Number(e.target.value) })
                  }
                  className="w-full accent-[#c9a86a]"
                />
              </div>
              <div>
                <div className="text-[10px] text-[#a9987b]">
                  木鱼音量 {Math.round(audioState.woodfishVolume * 100)}%
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioState.woodfishVolume}
                  onChange={(e) =>
                    onUpdateAudio({ woodfishVolume: Number(e.target.value) })
                  }
                  className="w-full accent-[#c9a86a]"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[10px] text-[#cbbd9f]">
            <Clock className="h-3 w-3 text-[#d5b372]" />
            <span>定时：{formatTimer(audioState.remainingSeconds)}</span>
          </div>
          <div className="flex gap-1">
            {[0, 15, 30, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdateAudio({ timerMinutes: m })}
                className={`px-1.5 py-0.5 text-[10px] ${
                  audioState.timerMinutes === m
                    ? "bg-[#b8924f] font-medium text-[#17120c]"
                    : "border border-[#c9a86a]/25 text-[#d0c1a6]"
                }`}
              >
                {m === 0 ? "不限" : `${m}m`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <input
            type="url"
            value={audioState.externalAudioUrl}
            onChange={(e) =>
              onUpdateAudio({ externalAudioUrl: e.target.value })
            }
            placeholder="可选：填入外部实录音轨 URL (.mp3/.ogg/.wav)"
            className="w-full border border-[#c9a86a]/25 bg-[#19140f] px-2 py-1 text-[10px] text-[#dfd1b5] placeholder:text-[#7f715a] outline-none"
          />
          {audioState.audioError && (
            <p className="mt-1 text-[10px] text-[#e18f7d]">{audioState.audioError}</p>
          )}
          {!audioState.audioError && (
            <p className="mt-1 text-[10px] text-[#96876d]">
              {audioState.activeSourceMode === "external-url"
                ? "已挂载外部实录音轨地址，按房间独立音量播控。"
                : audioState.activeSourceMode === "recorded"
                  ? "已解码本地实录音频文件（public/audio/v80）。"
                  : audioState.activeSourceMode === "silent"
                    ? "当前设为静默调息模式。"
                    : "当前未挂载对应真实录音文件，已保持静默（严格不使用合成音）。"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
