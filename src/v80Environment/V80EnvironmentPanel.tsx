import { CloudRain, Compass, RotateCcw, Sun, X } from "lucide-react";
import { useState } from "react";
import {
  V80_ALL_SEASONS,
  V80_ALL_WEATHERS,
  V80_SEASON_LABELS,
  V80_TIME_PHASE_LABELS,
  V80_WEATHER_LABELS,
  type V80EnvironmentState,
  type V80SeasonKind,
  type V80WeatherKind,
} from "@/v80Environment/v80EnvironmentTypes";
import type { V80SolarSnapshot } from "@/v80Environment/v80SolarAstronomy";

type Props = {
  environment: V80EnvironmentState;
  solar: V80SolarSnapshot;
  onUpdateEnvironment: (payload: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
};

const SYNC_BADGES: Record<
  V80EnvironmentState["weatherSyncStatus"],
  { text: string; cls: string }
> = {
  unconfigured: {
    text: "未配置地点（待配置实况源）",
    cls: "border-[#c9a86a]/30 bg-[#251f17] text-[#dfbe86]",
  },
  live: {
    text: "实况气象已同步",
    cls: "border-[#6fa86d]/40 bg-[#18261a] text-[#bfe0ab]",
  },
  cached: {
    text: "缓存实况回退",
    cls: "border-[#d49e52]/40 bg-[#2a2013] text-[#f0ca8a]",
  },
  "manual-preview": {
    text: "人工 QA 预览",
    cls: "border-[#84a6d0]/40 bg-[#18212e] text-[#bdd6f5]",
  },
};

export function V80EnvironmentPanel({
  environment,
  solar,
  onUpdateEnvironment,
  onClose,
}: Props) {
  const [locName, setLocName] = useState(
    environment.location.configured ? environment.location.locationName : "",
  );
  const [latStr, setLatStr] = useState(String(environment.location.latitude));
  const [lonStr, setLonStr] = useState(String(environment.location.longitude));
  const [tzStr, setTzStr] = useState(environment.location.timezone);
  const [provider, setProvider] = useState<"unconfigured" | "open-meteo">(
    environment.location.weatherProvider,
  );
  const [saving, setSaving] = useState(false);

  const badge = SYNC_BADGES[environment.weatherSyncStatus];

  const handleSaveLocation = async () => {
    setSaving(true);
    try {
      await onUpdateEnvironment({
        location: {
          configured: true,
          locationName: locName.trim() || "寺院参考观测点",
          latitude: Number(latStr),
          longitude: Number(lonStr),
          timezone: tzStr.trim() || "Asia/Shanghai",
          weatherProvider: provider,
        },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pointer-events-auto flex max-h-[78vh] w-[368px] max-w-[92vw] flex-col border border-[#d5b372]/40 bg-[#15110d]/96 text-xs text-[#efe3cd] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#c9a86a]/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sun className="h-4 w-4 text-[#e2be76]" />
          <span className="font-medium text-[#f5e7cb]">时间 · 昼夜 · 四季 · 气象实景</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[#a8997f] hover:text-[#f2e6cf]"
          aria-label="关闭环境面板"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* Live astronomical summary */}
        <div className="border border-[#c9a86a]/20 bg-[#1b1611] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#f4e5c8]">
              {solar.localDateText} {solar.localTimeText}
            </span>
            <span className={`border px-1.5 py-0.5 text-[10px] ${badge.cls}`}>
              {badge.text}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[11px] text-[#cbbd9f]">
            <div>时段：{V80_TIME_PHASE_LABELS[solar.timePhase]}</div>
            <div>季节：{V80_SEASON_LABELS[solar.season]}</div>
            <div>日出：{solar.sunriseText} · 日落：{solar.sunsetText}</div>
            <div>太阳高度角：{solar.solarElevationDeg.toFixed(1)}°</div>
          </div>
          <div className="flex items-center justify-between border-t border-[#c9a86a]/15 pt-1 text-[11px] text-[#ded0b4]">
            <span>
              当前天气：{V80_WEATHER_LABELS[environment.weatherMode]}
              {environment.cachedTemperatureC !== null
                ? ` · ${environment.cachedTemperatureC.toFixed(1)}°C`
                : ""}
            </span>
            <span className="text-[10px] text-[#9b8d72]">
              {environment.timeMode === "realtime" ? "现实同步" : "手动预览时段"}
            </span>
          </div>
          {environment.weatherError && (
            <div className="text-[10px] text-[#e1a186]">{environment.weatherError}</div>
          )}
        </div>

        {/* Manual QA Time / Season / Weather Preview */}
        <div className="space-y-2 border border-[#c9a86a]/20 bg-[#1a1510] p-2.5">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#e9d7b5]">昼夜时段与天气校准预览</span>
            <button
              type="button"
              onClick={() => void onUpdateEnvironment({ resetRealtime: true })}
              className="flex items-center gap-1 border border-[#c9a86a]/30 px-2 py-0.5 text-[10px] text-[#dfd0b3] hover:bg-[#282018]"
            >
              <RotateCcw className="h-3 w-3" />
              恢复现实同步
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-[#b4a284]">
              <span>时刻微调（影响太阳高度与星夜灯火）</span>
              <span>{solar.localTimeText}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1439}
              step={5}
              value={Math.round(solar.minutesOfDay)}
              onChange={(e) =>
                void onUpdateEnvironment({
                  timeMode: "manual",
                  manualMinutesOfDay: Number(e.target.value),
                })
              }
              className="mt-1 w-full accent-[#c9a86a]"
            />
            <div className="mt-1 grid grid-cols-5 gap-1 text-[10px]">
              {[
                { label: "黎明", min: 5 * 60 + 45 },
                { label: "上午", min: 9 * 60 + 30 },
                { label: "正午", min: 12 * 60 + 15 },
                { label: "傍晚", min: 18 * 60 + 5 },
                { label: "夜色", min: 22 * 60 + 30 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    void onUpdateEnvironment({
                      timeMode: "manual",
                      manualMinutesOfDay: preset.min,
                    })
                  }
                  className="border border-[#c9a86a]/25 bg-[#221c15] py-1 text-[#dfd0b3] hover:bg-[#2f261d]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 text-[10px] text-[#b4a284]">四季景观切换</div>
            <div className="grid grid-cols-5 gap-1 text-[10px]">
              <button
                type="button"
                onClick={() => void onUpdateEnvironment({ seasonMode: "auto" })}
                className={`py-1 ${
                  environment.seasonMode === "auto"
                    ? "bg-[#b8924f] font-medium text-[#17120c]"
                    : "border border-[#c9a86a]/25 text-[#d6cab2]"
                }`}
              >
                现实
              </button>
              {V80_ALL_SEASONS.map((s: V80SeasonKind) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void onUpdateEnvironment({ seasonMode: s })}
                  className={`py-1 ${
                    environment.seasonMode === s
                      ? "bg-[#b8924f] font-medium text-[#17120c]"
                      : "border border-[#c9a86a]/25 text-[#d6cab2]"
                  }`}
                >
                  {s === "spring" ? "春" : s === "summer" ? "夏" : s === "autumn" ? "秋" : "冬"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center gap-1 text-[10px] text-[#b4a284]">
              <CloudRain className="h-3 w-3 text-[#d5b372]" />
              <span>十三种实景气象状态</span>
            </div>
            <div className="grid grid-cols-4 gap-1 text-[10px]">
              {V80_ALL_WEATHERS.map((w: V80WeatherKind) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => void onUpdateEnvironment({ weatherMode: w })}
                  className={`px-1 py-1 ${
                    environment.weatherMode === w
                      ? "bg-[#b8924f] font-medium text-[#17120c]"
                      : "border border-[#c9a86a]/25 text-[#d6cab2] hover:bg-[#241d16]"
                  }`}
                >
                  {V80_WEATHER_LABELS[w]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Reference location & live weather provider configuration */}
        <div className="space-y-2 border border-[#c9a86a]/20 bg-[#1a1510] p-2.5">
          <div className="flex items-center gap-1.5 font-medium text-[#e9d7b5]">
            <Compass className="h-3.5 w-3.5 text-[#d5b372]" />
            <span>寺院现实参考地点与气象源配置</span>
          </div>
          <p className="text-[10px] leading-relaxed text-[#9d8f75]">
            {environment.location.configured
              ? `当前参考：${environment.location.locationName}（${environment.location.latitude}°, ${environment.location.longitude}°, ${environment.location.timezone}）`
              : "当前尚未配置实际地理坐标与气象源；系统绝不伪造实时天气，暂以模板天文坐标计算昼夜。"}
          </p>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <input
              type="text"
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="地点名称（如 杭州灵隐）"
              className="col-span-2 border border-[#c9a86a]/25 bg-[#15110d] px-2 py-1 text-[#efe3cc] placeholder:text-[#7c6e58] outline-none"
            />
            <input
              type="number"
              step="0.01"
              value={latStr}
              onChange={(e) => setLatStr(e.target.value)}
              placeholder="纬度 (-66~66)"
              className="border border-[#c9a86a]/25 bg-[#15110d] px-2 py-1 text-[#efe3cc] outline-none"
            />
            <input
              type="number"
              step="0.01"
              value={lonStr}
              onChange={(e) => setLonStr(e.target.value)}
              placeholder="经度 (-180~180)"
              className="border border-[#c9a86a]/25 bg-[#15110d] px-2 py-1 text-[#efe3cc] outline-none"
            />
            <input
              type="text"
              value={tzStr}
              onChange={(e) => setTzStr(e.target.value)}
              placeholder="时区 如 Asia/Shanghai"
              className="border border-[#c9a86a]/25 bg-[#15110d] px-2 py-1 text-[#efe3cc] outline-none"
            />
            <select
              value={provider}
              onChange={(e) =>
                setProvider(e.target.value as "unconfigured" | "open-meteo")
              }
              className="border border-[#c9a86a]/25 bg-[#15110d] px-2 py-1 text-[#efe3cc] outline-none"
            >
              <option value="unconfigured">暂不连网天气</option>
              <option value="open-meteo">Open-Meteo 实况</option>
            </select>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveLocation()}
            className="w-full border border-[#c9a86a]/40 bg-[#261f17] py-1.5 text-[11px] font-medium text-[#f2e2c2] hover:bg-[#32281d] disabled:opacity-60"
          >
            {saving ? "正在同步…" : "应用寺院参考坐标与实况源"}
          </button>
        </div>
      </div>
    </div>
  );
}
