import { Volume2, VolumeX, X } from "lucide-react";
import {
  V80_AUDIO_CATEGORY_LABELS,
  type V80AudioManifestResponse,
  type V80AudioSlotCategory,
} from "@/v80Audio/v80AudioRegistry";
import type {
  V80AudioMixerState,
  V80SpatialAcousticWeights,
} from "@/v80Audio/v80SpatialAudioEngine";

type Props = {
  mixer: V80AudioMixerState;
  manifest: V80AudioManifestResponse | null;
  acousticWeights: V80SpatialAcousticWeights;
  isInsideBuilding: boolean;
  isUnderRoof: boolean;
  onUpdateMixer: (patch: Partial<V80AudioMixerState>) => void;
  onClose: () => void;
};

const CHANNEL_SLIDERS: ReadonlyArray<{
  key: Exclude<keyof V80AudioMixerState, "muted">;
  label: string;
}> = [
  { key: "master", label: "主音量总控" },
  { key: "weather", label: "气象声场总控" },
  { key: "rain", label: "雨声与古檐滴水" },
  { key: "wind", label: "山风与云巅风声" },
  { key: "thunder", label: "远山自然雷鸣" },
  { key: "nature", label: "鸟鸣虫声松竹水音" },
  { key: "bell", label: "东钟楼梵钟钟声" },
  { key: "meditationMusic", label: "静室禅修音" },
  { key: "woodfish", label: "木鱼伴修节律" },
];

const CATEGORIES: readonly V80AudioSlotCategory[] = [
  "weather",
  "nature",
  "ritual",
  "meditation",
];

export function V80AudioMixerPanel({
  mixer,
  manifest,
  acousticWeights,
  isInsideBuilding,
  isUnderRoof,
  onUpdateMixer,
  onClose,
}: Props) {
  const availableCount = manifest?.availableCount ?? 0;
  const totalSlots = manifest?.totalSlots ?? 18;

  const zoneAcousticLabel = isInsideBuilding
    ? "殿堂室内（户外风雨声已柔和低通衰减）"
    : isUnderRoof
      ? "古建屋檐下（近檐滴水与半遮蔽声场）"
      : "山林户外全向声场";

  return (
    <div className="pointer-events-auto flex max-h-[78vh] w-[372px] max-w-[92vw] flex-col border border-[#d5b372]/40 bg-[#15110d]/96 text-xs text-[#efe3cd] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#c9a86a]/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-[#e2be76]" />
          <span className="font-medium text-[#f5e7cb]">实录空间声场与混音台</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateMixer({ muted: !mixer.muted })}
            className="flex items-center gap-1 border border-[#c9a86a]/30 bg-[#1e1812] px-2 py-0.5 text-[10px] text-[#e5d6b8] hover:bg-[#2a221a]"
          >
            {mixer.muted ? (
              <>
                <VolumeX className="h-3 w-3 text-[#d97d6c]" />
                已全静音
              </>
            ) : (
              <>
                <Volume2 className="h-3 w-3 text-[#d7b471]" />
                静音
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-[#a8997f] hover:text-[#f2e6cf]"
            aria-label="关闭混音台"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* Honest recording availability banner */}
        <div className="border border-[#c9a86a]/20 bg-[#1b1611] p-2.5 text-[10px] leading-relaxed">
          <div className="flex items-center justify-between font-medium">
            <span className={availableCount > 0 ? "text-[#bfe0ab]" : "text-[#dfbe86]"}>
              实录资源清单：{availableCount}/{totalSlots} 槽位已接入真实录音
            </span>
          </div>
          <p className="mt-1 text-[#a8997f]">
            全工程严格禁止以合成振荡器或白噪声冒充实录环境声；未放入实录音频文件的槽位将保持静默并如实标注。实录目录：
            <span className="text-[#d6c29d]"> {manifest?.directory ?? "public/audio/v80"}</span>
          </p>
        </div>

        {/* Spatial acoustic telemetry */}
        <div className="border border-[#c9a86a]/15 bg-[#191510] px-2.5 py-2 text-[10px] text-[#bfb195]">
          <div>声学定位：{zoneAcousticLabel}</div>
          <div className="mt-0.5">
            距东钟楼 {acousticWeights.bellDistanceMeters.toFixed(1)}m · 室内外衰减系数{" "}
            {Math.round(acousticWeights.indoorAttenuation * 100)}%
          </div>
        </div>

        {/* 9 channel sliders + mute = 10-channel mixer */}
        <div className="space-y-2 border border-[#c9a86a]/20 bg-[#1a1510] p-2.5">
          {CHANNEL_SLIDERS.map((ch) => (
            <div key={ch.key}>
              <div className="flex justify-between text-[10px] text-[#cbbd9f]">
                <span>{ch.label}</span>
                <span>{Math.round(mixer[ch.key] * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={mixer[ch.key]}
                onChange={(e) =>
                  onUpdateMixer({ [ch.key]: Number(e.target.value) })
                }
                className="mt-0.5 w-full accent-[#c9a86a]"
              />
            </div>
          ))}
        </div>

        {/* Per-slot recording inventory */}
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-[#e9d7b5]">
            各音轨实录接入状态明细
          </div>
          {CATEGORIES.map((cat) => {
            const items = (manifest?.tracks ?? []).filter((t) => t.category === cat);
            if (items.length === 0) return null;
            return (
              <div
                key={cat}
                className="border border-[#c9a86a]/15 bg-[#191510] p-2 space-y-1.5"
              >
                <div className="text-[10px] font-medium text-[#c9a86a]">
                  {V80_AUDIO_CATEGORY_LABELS[cat]}
                </div>
                {items.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-start justify-between gap-2 border-t border-[#c9a86a]/10 pt-1 text-[10px]"
                  >
                    <div>
                      <div className="text-[#ebe0c8]">{slot.label}</div>
                      <div className="text-[#8f816a]">
                        文件：{slot.expectedFiles.join(" 或 ")}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 border px-1.5 py-0.5 ${
                        slot.available
                          ? "border-[#6fa86d]/40 bg-[#18261a] text-[#bfe0ab]"
                          : "border-[#c9a86a]/25 bg-[#231c14] text-[#d6b37d]"
                      }`}
                    >
                      {slot.statusLabel}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
