export type V80WeatherKind =
  | "clear"
  | "cloudy"
  | "windy"
  | "overcast"
  | "light-rain"
  | "moderate-rain"
  | "heavy-rain"
  | "thunderstorm"
  | "post-rain-clear"
  | "light-snow"
  | "moderate-snow"
  | "heavy-snow"
  | "fog";

export type V80SeasonKind = "spring" | "summer" | "autumn" | "winter";

export type V80TimePhase =
  | "dawn"
  | "morning"
  | "noon"
  | "afternoon"
  | "dusk"
  | "night";

export type V80WeatherSyncStatus =
  | "unconfigured"
  | "live"
  | "cached"
  | "manual-preview";

export type V80TempleLocationConfig = {
  configured: boolean;
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  weatherProvider: "unconfigured" | "open-meteo";
};

export type V80EnvironmentState = {
  serverNowMs: number;
  location: V80TempleLocationConfig;
  timeMode: "realtime" | "manual";
  manualMinutesOfDay: number;
  seasonMode: "auto" | V80SeasonKind;
  weatherMode: V80WeatherKind;
  weatherSyncStatus: V80WeatherSyncStatus;
  lastWeatherSyncAt: number | null;
  weatherError: string | null;
  cachedTemperatureC: number | null;
  bellLastStruckAt: number;
  bellCooldownMs: number;
  updatedAt: number;
};

export const DEFAULT_V80_LOCATION_CONFIG: V80TempleLocationConfig = {
  configured: false,
  locationName: "待配置寺院参考地点（暂按模板坐标 30.25°N, 120.15°E 计算日出日落）",
  latitude: 30.25,
  longitude: 120.15,
  timezone: "Asia/Shanghai",
  weatherProvider: "unconfigured",
};

export function createDefaultV80EnvironmentState(nowMs = Date.now()): V80EnvironmentState {
  return {
    serverNowMs: nowMs,
    location: { ...DEFAULT_V80_LOCATION_CONFIG },
    timeMode: "realtime",
    manualMinutesOfDay: 10 * 60 + 30,
    seasonMode: "auto",
    weatherMode: "clear",
    weatherSyncStatus: "unconfigured",
    lastWeatherSyncAt: null,
    weatherError: null,
    cachedTemperatureC: null,
    bellLastStruckAt: 0,
    bellCooldownMs: 4000,
    updatedAt: nowMs,
  };
}

export const V80_WEATHER_LABELS: Record<V80WeatherKind, string> = {
  clear: "晴朗",
  cloudy: "少云",
  windy: "风天",
  overcast: "阴天",
  "light-rain": "小雨",
  "moderate-rain": "中雨",
  "heavy-rain": "大雨",
  thunderstorm: "雷雨",
  "post-rain-clear": "雨后初晴",
  "light-snow": "小雪",
  "moderate-snow": "中雪",
  "heavy-snow": "大雪",
  fog: "山雾",
};

export const V80_SEASON_LABELS: Record<V80SeasonKind, string> = {
  spring: "春 · 山樱新翠",
  summer: "夏 · 浓荫苍翠",
  autumn: "秋 · 银杏金染",
  winter: "冬 · 寒松凝霜",
};

export const V80_TIME_PHASE_LABELS: Record<V80TimePhase, string> = {
  dawn: "清晨微曦",
  morning: "上午清朗",
  noon: "正午朗照",
  afternoon: "午后温润",
  dusk: "傍晚暮霞",
  night: "山寺清夜",
};

export const V80_ALL_WEATHERS: readonly V80WeatherKind[] = [
  "clear",
  "cloudy",
  "windy",
  "overcast",
  "light-rain",
  "moderate-rain",
  "heavy-rain",
  "thunderstorm",
  "post-rain-clear",
  "light-snow",
  "moderate-snow",
  "heavy-snow",
  "fog",
];

export const V80_ALL_SEASONS: readonly V80SeasonKind[] = [
  "spring",
  "summer",
  "autumn",
  "winter",
];

export function isRainWeather(weather: V80WeatherKind): boolean {
  return (
    weather === "light-rain" ||
    weather === "moderate-rain" ||
    weather === "heavy-rain" ||
    weather === "thunderstorm"
  );
}

export function isSnowWeather(weather: V80WeatherKind): boolean {
  return (
    weather === "light-snow" ||
    weather === "moderate-snow" ||
    weather === "heavy-snow"
  );
}

export function getWeatherRainIntensity(weather: V80WeatherKind): number {
  switch (weather) {
    case "light-rain":
      return 0.35;
    case "moderate-rain":
      return 0.65;
    case "heavy-rain":
      return 0.92;
    case "thunderstorm":
      return 1.0;
    default:
      return 0;
  }
}

export function getWeatherSnowIntensity(weather: V80WeatherKind): number {
  switch (weather) {
    case "light-snow":
      return 0.36;
    case "moderate-snow":
      return 0.68;
    case "heavy-snow":
      return 1.0;
    default:
      return 0;
  }
}

export function getWeatherWindStrength(weather: V80WeatherKind): number {
  switch (weather) {
    case "thunderstorm":
    case "heavy-snow":
      return 0.95;
    case "windy":
      return 0.88;
    case "heavy-rain":
    case "moderate-snow":
      return 0.72;
    case "moderate-rain":
    case "light-snow":
    case "overcast":
      return 0.45;
    case "light-rain":
    case "cloudy":
      return 0.28;
    case "fog":
      return 0.12;
    default:
      return 0.16;
  }
}

export function mapWmoWeatherCodeToV80(code: number): V80WeatherKind {
  if (code === 0) return "clear";
  if (code === 1 || code === 2) return "cloudy";
  if (code === 3) return "overcast";
  if (code === 45 || code === 48) return "fog";
  if (code === 51 || code === 53 || code === 61 || code === 80) return "light-rain";
  if (code === 55 || code === 63 || code === 81) return "moderate-rain";
  if (code === 65 || code === 82 || code === 66 || code === 67) return "heavy-rain";
  if (code === 71 || code === 77 || code === 85) return "light-snow";
  if (code === 73) return "moderate-snow";
  if (code === 75 || code === 86) return "heavy-snow";
  if (code >= 95) return "thunderstorm";
  return "cloudy";
}
