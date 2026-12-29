import {
  mapWmoWeatherCodeToV80,
  type V80EnvironmentState,
  type V80WeatherKind,
} from "@/v80Environment/v80EnvironmentTypes";

const LOCAL_ENV_STORAGE_KEY = "v92_user_local_env_v1";
const LOCATION_CACHE_TTL_MS = 6 * 60 * 60_000; // 6h before re-checking IP city
const WEATHER_REFRESH_MS = 10 * 60_000; // 10m live weather refresh

export interface DetectedUserLocation {
  city: string;
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: "ipwho" | "geojs" | "gps" | "timezone";
  detectedAt: number;
}

export interface SyncedLocalWeather {
  weatherMode: V80WeatherKind;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  weatherCode: number;
  fetchedAt: number;
}

export interface StoredLocalEnvState {
  autoSyncEnabled: boolean;
  location: DetectedUserLocation | null;
  weather: SyncedLocalWeather | null;
}

export const CITY_ZH_LABELS: Record<string, string> = {
  edmonton: "埃德蒙顿",
  calgary: "卡尔加里",
  vancouver: "温哥华",
  toronto: "多伦多",
  montreal: "蒙特利尔",
  ottawa: "渥太华",
  winnipeg: "温尼伯",
  quebec: "魁北克",
  "quebec city": "魁北克市",
  halifax: "哈利法克斯",
  saskatoon: "萨斯卡通",
  regina: "里贾纳",
  victoria: "维多利亚",
  beijing: "北京",
  shanghai: "上海",
  guangzhou: "广州",
  shenzhen: "深圳",
  hangzhou: "杭州",
  chengdu: "成都",
  chongqing: "重庆",
  nanjing: "南京",
  wuhan: "武汉",
  xian: "西安",
  "xi'an": "西安",
  suzhou: "苏州",
  tianjin: "天津",
  changsha: "长沙",
  qingdao: "青岛",
  xiamen: "厦门",
  harbin: "哈尔滨",
  shenyang: "沈阳",
  dalian: "大连",
  zhengzhou: "郑州",
  kunming: "昆明",
  "hong kong": "香港",
  taipei: "台北",
  macau: "澳门",
  singapore: "新加坡",
  tokyo: "东京",
  osaka: "大阪",
  seoul: "首尔",
  london: "伦敦",
  paris: "巴黎",
  berlin: "柏林",
  munich: "慕尼黑",
  amsterdam: "阿姆斯特丹",
  zurich: "苏黎世",
  sydney: "悉尼",
  melbourne: "墨尔本",
  auckland: "奥克兰",
  "new york": "纽约",
  "los angeles": "洛杉矶",
  "san francisco": "旧金山",
  seattle: "西雅图",
  chicago: "芝加哥",
  boston: "波士顿",
  houston: "休斯顿",
  dallas: "达拉斯",
  miami: "迈阿密",
  denver: "丹佛",
  phoenix: "凤凰城",
  washington: "华盛顿",
};

const TIMEZONE_FALLBACK_COORDS: Record<
  string,
  { city: string; lat: number; lon: number }
> = {
  "America/Edmonton": { city: "埃德蒙顿", lat: 53.5461, lon: -113.4938 },
  "America/Calgary": { city: "卡尔加里", lat: 51.0447, lon: -114.0719 },
  "America/Vancouver": { city: "温哥华", lat: 49.2827, lon: -123.1207 },
  "America/Toronto": { city: "多伦多", lat: 43.6532, lon: -79.3832 },
  "America/Montreal": { city: "蒙特利尔", lat: 45.5017, lon: -73.5673 },
  "America/Winnipeg": { city: "温尼伯", lat: 49.8951, lon: -97.1384 },
  "America/Regina": { city: "里贾纳", lat: 50.4452, lon: -104.6189 },
  "America/Halifax": { city: "哈利法克斯", lat: 44.6488, lon: -63.5752 },
  "America/St_Johns": { city: "圣约翰斯", lat: 47.5615, lon: -52.7126 },
  "America/Whitehorse": { city: "白马市", lat: 60.7212, lon: -135.0568 },
  "America/Yellowknife": { city: "黄刀镇", lat: 62.454, lon: -114.3718 },
  "America/New_York": { city: "纽约", lat: 40.7128, lon: -74.006 },
  "America/Chicago": { city: "芝加哥", lat: 41.8781, lon: -87.6298 },
  "America/Denver": { city: "丹佛", lat: 39.7392, lon: -104.9903 },
  "America/Los_Angeles": { city: "洛杉矶", lat: 34.0522, lon: -118.2437 },
  "America/Phoenix": { city: "凤凰城", lat: 33.4484, lon: -112.074 },
  "America/Anchorage": { city: "安克雷奇", lat: 61.2181, lon: -149.9003 },
  "Asia/Shanghai": { city: "上海", lat: 31.2304, lon: 121.4737 },
  "Asia/Chongqing": { city: "重庆", lat: 29.4316, lon: 106.9123 },
  "Asia/Harbin": { city: "哈尔滨", lat: 45.8038, lon: 126.534 },
  "Asia/Urumqi": { city: "乌鲁木齐", lat: 43.8256, lon: 87.6168 },
  "Asia/Hong_Kong": { city: "香港", lat: 22.3193, lon: 114.1694 },
  "Asia/Macau": { city: "澳门", lat: 22.1987, lon: 113.5439 },
  "Asia/Taipei": { city: "台北", lat: 25.033, lon: 121.5654 },
  "Asia/Tokyo": { city: "东京", lat: 35.6762, lon: 139.6503 },
  "Asia/Seoul": { city: "首尔", lat: 37.5665, lon: 126.978 },
  "Asia/Singapore": { city: "新加坡", lat: 1.3521, lon: 103.8198 },
  "Asia/Bangkok": { city: "曼谷", lat: 13.7563, lon: 100.5018 },
  "Europe/London": { city: "伦敦", lat: 51.5072, lon: -0.1276 },
  "Europe/Paris": { city: "巴黎", lat: 48.8566, lon: 2.3522 },
  "Europe/Berlin": { city: "柏林", lat: 52.52, lon: 13.405 },
  "Europe/Zurich": { city: "苏黎世", lat: 47.3769, lon: 8.5417 },
  "Europe/Amsterdam": { city: "阿姆斯特丹", lat: 52.3676, lon: 4.9041 },
  "Australia/Sydney": { city: "悉尼", lat: -33.8688, lon: 151.2093 },
  "Australia/Melbourne": { city: "墨尔本", lat: -37.8136, lon: 144.9631 },
  "Pacific/Auckland": { city: "奥克兰", lat: -36.8485, lon: 174.7633 },
};

export function localizeCityName(rawCity: string, fallbackTimezone?: string): string {
  const trimmed = rawCity.trim();
  if (trimmed) {
    const mapped = CITY_ZH_LABELS[trimmed.toLowerCase()];
    if (mapped) return mapped;
    return trimmed;
  }
  if (fallbackTimezone) {
    const tzCity = TIMEZONE_FALLBACK_COORDS[fallbackTimezone]?.city;
    if (tzCity) return tzCity;
    const part = fallbackTimezone.split("/").pop()?.replace(/_/g, " ") ?? "";
    if (part) {
      return CITY_ZH_LABELS[part.toLowerCase()] ?? part;
    }
  }
  return "当前所在地";
}

export function isValidTimezone(tz: string): boolean {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function loadStoredLocalEnv(): StoredLocalEnvState {
  if (typeof window === "undefined") {
    return { autoSyncEnabled: true, location: null, weather: null };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_ENV_STORAGE_KEY);
    if (!raw) return { autoSyncEnabled: true, location: null, weather: null };
    const parsed = JSON.parse(raw) as Partial<StoredLocalEnvState>;
    return {
      autoSyncEnabled:
        typeof parsed.autoSyncEnabled === "boolean" ? parsed.autoSyncEnabled : true,
      location: parsed.location ?? null,
      weather: parsed.weather ?? null,
    };
  } catch {
    return { autoSyncEnabled: true, location: null, weather: null };
  }
}

export function saveStoredLocalEnv(next: StoredLocalEnvState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_ENV_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

export function getBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && isValidTimezone(tz)) return tz;
  } catch {
    // ignore
  }
  return "Asia/Shanghai";
}

export function resolveLocationFromTimezone(tz: string): DetectedUserLocation | null {
  const safeTz = isValidTimezone(tz) ? tz : getBrowserTimezone();
  const entry = TIMEZONE_FALLBACK_COORDS[safeTz];
  if (!entry) return null;
  return {
    city: entry.city,
    locationName: entry.city,
    latitude: entry.lat,
    longitude: entry.lon,
    timezone: safeTz,
    source: "timezone",
    detectedAt: Date.now(),
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const resp = await fetch(url, { signal: controller.signal, cache: "no-store" });
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Resolve login location via HTTPS IP geolocation with browser-timezone fallback.
 * No API key required and zero blocking browser permission prompts on login.
 */
export async function detectUserLocationByIp(
  forceRefresh = false,
): Promise<DetectedUserLocation | null> {
  const stored = loadStoredLocalEnv();
  if (
    !forceRefresh &&
    stored.location &&
    stored.location.source !== "timezone" &&
    Date.now() - stored.location.detectedAt < LOCATION_CACHE_TTL_MS
  ) {
    return stored.location;
  }

  // 1. Primary HTTPS CORS IP lookup: ipwho.is
  const ipWho = await fetchJsonWithTimeout<{
    success?: boolean;
    city?: string;
    region?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
    timezone?: { id?: string };
  }>("https://ipwho.is/", 4500);

  if (
    ipWho?.success &&
    typeof ipWho.latitude === "number" &&
    Number.isFinite(ipWho.latitude) &&
    typeof ipWho.longitude === "number" &&
    Number.isFinite(ipWho.longitude)
  ) {
    const rawTz = ipWho.timezone?.id ?? getBrowserTimezone();
    const tz = isValidTimezone(rawTz) ? rawTz : getBrowserTimezone();
    const cityLabel = localizeCityName(ipWho.city ?? "", tz);
    return {
      city: cityLabel,
      locationName: cityLabel,
      latitude: ipWho.latitude,
      longitude: ipWho.longitude,
      timezone: tz,
      source: "ipwho",
      detectedAt: Date.now(),
    };
  }

  // 2. Fallback HTTPS CORS IP lookup: geojs.io
  const geoJs = await fetchJsonWithTimeout<{
    city?: string;
    latitude?: string | number;
    longitude?: string | number;
    timezone?: string;
  }>("https://get.geojs.io/v1/ip/geo.json", 4500);

  if (geoJs) {
    const lat = Number(geoJs.latitude);
    const lon = Number(geoJs.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      const rawTz = geoJs.timezone ?? getBrowserTimezone();
      const tz = isValidTimezone(rawTz) ? rawTz : getBrowserTimezone();
      const cityLabel = localizeCityName(geoJs.city ?? "", tz);
      return {
        city: cityLabel,
        locationName: cityLabel,
        latitude: lat,
        longitude: lon,
        timezone: tz,
        source: "geojs",
        detectedAt: Date.now(),
      };
    }
  }

  // 3. Deterministic browser timezone fallback (e.g. America/Edmonton)
  const browserTz = getBrowserTimezone();
  const tzEntry = resolveLocationFromTimezone(browserTz);
  if (tzEntry) return tzEntry;

  // 4. Open-Meteo geocoding fallback using city token from timezone string
  const cityToken = browserTz.split("/").pop()?.replace(/_/g, " ") ?? "";
  if (cityToken) {
    const geo = await fetchJsonWithTimeout<{
      results?: Array<{
        name?: string;
        latitude?: number;
        longitude?: number;
        timezone?: string;
      }>;
    }>(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityToken)}&count=1&language=zh&format=json`,
      4500,
    );
    const first = geo?.results?.[0];
    if (
      first &&
      typeof first.latitude === "number" &&
      typeof first.longitude === "number"
    ) {
      const tz = first.timezone && isValidTimezone(first.timezone) ? first.timezone : browserTz;
      const cityLabel = localizeCityName(first.name ?? cityToken, tz);
      return {
        city: cityLabel,
        locationName: cityLabel,
        latitude: first.latitude,
        longitude: first.longitude,
        timezone: tz,
        source: "timezone",
        detectedAt: Date.now(),
      };
    }
  }

  return stored.location;
}

/**
 * Fetch real-time weather from Open-Meteo (free, HTTPS, CORS-enabled, no key required).
 */
export async function fetchLiveWeatherForCoords(
  latitude: number,
  longitude: number,
  timezone: string,
): Promise<SyncedLocalWeather | null> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("current", "weather_code,temperature_2m,wind_speed_10m");
  url.searchParams.set("timezone", isValidTimezone(timezone) ? timezone : "auto");

  const data = await fetchJsonWithTimeout<{
    current?: {
      weather_code?: number;
      temperature_2m?: number;
      wind_speed_10m?: number;
    };
  }>(url.toString(), 5000);

  const code = data?.current?.weather_code;
  if (typeof code !== "number" || !Number.isFinite(code)) {
    return null;
  }

  const temp =
    typeof data?.current?.temperature_2m === "number" &&
    Number.isFinite(data.current.temperature_2m)
      ? data.current.temperature_2m
      : null;
  const wind =
    typeof data?.current?.wind_speed_10m === "number" &&
    Number.isFinite(data.current.wind_speed_10m)
      ? data.current.wind_speed_10m
      : null;

  let weatherMode = mapWmoWeatherCodeToV80(code);
  if ((weatherMode === "clear" || weatherMode === "cloudy") && wind !== null && wind >= 28) {
    weatherMode = "windy";
  }

  return {
    weatherMode,
    temperatureC: temp,
    windSpeedKmh: wind,
    weatherCode: code,
    fetchedAt: Date.now(),
  };
}

export function buildLocalEnvironmentState(
  prev: V80EnvironmentState,
  location: DetectedUserLocation,
  weather: SyncedLocalWeather | null,
): V80EnvironmentState {
  const now = Date.now();
  return {
    ...prev,
    location: {
      configured: true,
      locationName: location.locationName,
      latitude: location.latitude,
      longitude: location.longitude,
      timezone: location.timezone,
      weatherProvider: "open-meteo",
    },
    timeMode: "realtime",
    seasonMode: "auto",
    weatherMode: weather ? weather.weatherMode : prev.weatherMode,
    weatherSyncStatus: weather ? "live" : prev.lastWeatherSyncAt ? "cached" : "unconfigured",
    lastWeatherSyncAt: weather ? weather.fetchedAt : prev.lastWeatherSyncAt,
    cachedTemperatureC: weather ? weather.temperatureC : prev.cachedTemperatureC,
    weatherError: null,
    updatedAt: now,
  };
}

export function shouldRefreshWeather(lastFetchedAt: number | null): boolean {
  if (!lastFetchedAt) return true;
  return Date.now() - lastFetchedAt >= WEATHER_REFRESH_MS;
}

export const LOCAL_WEATHER_REFRESH_INTERVAL_MS = WEATHER_REFRESH_MS;
