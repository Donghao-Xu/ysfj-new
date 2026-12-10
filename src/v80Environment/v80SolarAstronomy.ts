import {
  getWeatherRainIntensity,
  getWeatherSnowIntensity,
  type V80EnvironmentState,
  type V80SeasonKind,
  type V80TimePhase,
  type V80WeatherKind,
} from "@/v80Environment/v80EnvironmentTypes";

export type V80SolarSnapshot = {
  localTimeText: string;
  localDateText: string;
  minutesOfDay: number;
  dayOfYear: number;
  sunriseMinutes: number;
  sunsetMinutes: number;
  sunriseText: string;
  sunsetText: string;
  solarElevationDeg: number;
  solarAzimuthDeg: number;
  sunDirection: [number, number, number];
  moonDirection: [number, number, number];
  timePhase: V80TimePhase;
  season: V80SeasonKind;
  nightFactor: number; // 0 = bright day, 1 = deep night
  twilightFactor: number; // 0..1 peak at dawn/dusk
};

export type V80AtmosphereVisualParams = {
  zenithHex: number;
  midSkyHex: number;
  horizonHex: number;
  groundHex: number;
  sunGlowHex: number;
  fogHex: number;
  fogDensity: number;
  sunColorHex: number;
  sunIntensity: number;
  moonColorHex: number;
  moonIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  cloudTintHex: number;
  exposure: number;
  envIntensity: number;
  wetnessFactor: number; // 0..1
  snowCoverFactor: number; // 0..1
  lanternGlowIntensity: number; // 0..1
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const k = clamp01(t);
  const ar = (hexA >> 16) & 0xff;
  const ag = (hexA >> 8) & 0xff;
  const ab = hexA & 0xff;
  const br = (hexB >> 16) & 0xff;
  const bg = (hexB >> 8) & 0xff;
  const bb = hexB & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const b = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | b;
}

function formatHm(minutes: number): string {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function extractLocalCalendarParts(
  utcMs: number,
  timezone: string,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  tzOffsetMinutes: number;
} {
  let dtf: Intl.DateTimeFormat;
  try {
    dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  }

  const parts = dtf.formatToParts(new Date(utcMs));
  const map = new Map<string, number>();
  for (const p of parts) {
    if (p.type !== "literal") {
      map.set(p.type, Number(p.value));
    }
  }
  const year = map.get("year") ?? 2026;
  const month = map.get("month") ?? 4;
  const day = map.get("day") ?? 1;
  const rawHour = map.get("hour") ?? 12;
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = map.get("minute") ?? 0;
  const second = map.get("second") ?? 0;

  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const tzOffsetMinutes = Math.round((asUtc - utcMs) / 60000);
  return { year, month, day, hour, minute, second, tzOffsetMinutes };
}

function getDayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 0);
  const target = Date.UTC(year, month - 1, day);
  return Math.max(1, Math.min(366, Math.round((target - start) / 86_400_000)));
}

function inferSeasonFromMonth(month: number): V80SeasonKind {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

export function computeV80SolarSnapshot(
  env: V80EnvironmentState,
  effectiveUtcMs = Date.now(),
): V80SolarSnapshot {
  const cal = extractLocalCalendarParts(effectiveUtcMs, env.location.timezone);
  const dayOfYear = getDayOfYear(cal.year, cal.month, cal.day);
  const minutesOfDay =
    env.timeMode === "manual"
      ? ((env.manualMinutesOfDay % 1440) + 1440) % 1440
      : cal.hour * 60 + cal.minute + cal.second / 60;

  // Solar declination & Equation of Time
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = (Math.max(-66, Math.min(66, env.location.latitude)) * Math.PI) / 180;
  const timeOffset = eqTime + 4 * env.location.longitude - cal.tzOffsetMinutes;
  const trueSolarMin = (((minutesOfDay + timeOffset) % 1440) + 1440) % 1440;
  const hourAngleDeg = trueSolarMin / 4 - 180;
  const haRad = (hourAngleDeg * Math.PI) / 180;

  const sinAlt =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const solarElevationDeg = (altRad * 180) / Math.PI;

  const cosAz =
    (Math.sin(declRad) - Math.sin(latRad) * sinAlt) /
    (Math.max(1e-4, Math.cos(latRad) * Math.cos(altRad)));
  let azDeg = (Math.acos(Math.max(-1, Math.min(1, cosAz))) * 180) / Math.PI;
  if (hourAngleDeg > 0) {
    azDeg = 360 - azDeg;
  }

  // Convert azimuth (0=North/-Z, 90=East/+X, 180=South/+Z, 270=West/-X) into Three.js direction vector
  const azRad = (azDeg * Math.PI) / 180;
  const cosAlt = Math.cos(altRad);
  const sunX = cosAlt * Math.sin(azRad);
  const sunY = Math.sin(altRad);
  const sunZ = -cosAlt * Math.cos(azRad);

  // Sunrise / Sunset calculation (at solar zenith 90.833 deg)
  const cosHa0 =
    Math.cos((90.833 * Math.PI) / 180) / (Math.cos(latRad) * Math.cos(declRad)) -
    Math.tan(latRad) * Math.tan(declRad);
  const clampedCosHa0 = Math.max(-0.99, Math.min(0.99, cosHa0));
  const ha0Deg = (Math.acos(clampedCosHa0) * 180) / Math.PI;
  const sunriseMinutes = 720 - 4 * ha0Deg - timeOffset;
  const sunsetMinutes = 720 + 4 * ha0Deg - timeOffset;

  let timePhase: V80TimePhase;
  if (solarElevationDeg < -4.5) {
    timePhase = "night";
  } else if (solarElevationDeg < 13 && minutesOfDay < 12 * 60) {
    timePhase = "dawn";
  } else if (solarElevationDeg < 13 && minutesOfDay >= 12 * 60) {
    timePhase = "dusk";
  } else if (minutesOfDay < 11 * 60) {
    timePhase = "morning";
  } else if (minutesOfDay < 14 * 60) {
    timePhase = "noon";
  } else {
    timePhase = "afternoon";
  }

  const season: V80SeasonKind =
    env.seasonMode === "auto" ? inferSeasonFromMonth(cal.month) : env.seasonMode;

  const nightFactor = clamp01((-solarElevationDeg + 2) / 14);
  const twilightFactor = clamp01(1 - Math.abs(solarElevationDeg - 4) / 13) * (1 - nightFactor * 0.7);

  return {
    localTimeText: formatHm(minutesOfDay),
    localDateText: `${cal.year}-${String(cal.month).padStart(2, "0")}-${String(cal.day).padStart(2, "0")}`,
    minutesOfDay,
    dayOfYear,
    sunriseMinutes,
    sunsetMinutes,
    sunriseText: formatHm(sunriseMinutes),
    sunsetText: formatHm(sunsetMinutes),
    solarElevationDeg: Number(solarElevationDeg.toFixed(1)),
    solarAzimuthDeg: Number(azDeg.toFixed(1)),
    sunDirection: [sunX, sunY, sunZ],
    moonDirection: [-sunX * 0.85, Math.max(0.24, Math.abs(sunY) * 0.8 + 0.25), -sunZ * 0.85],
    timePhase,
    season,
    nightFactor,
    twilightFactor,
  };
}

export function computeAtmosphereVisualParams(
  solar: V80SolarSnapshot,
  weather: V80WeatherKind,
  cloudSeaDense: boolean,
): V80AtmosphereVisualParams {
  const isMorning = solar.minutesOfDay < 12 * 60;
  const tw = solar.twilightFactor;
  const nf = solar.nightFactor;
  const dayWeight = clamp01(1 - nf - tw * 0.65);

  // Base diurnal palette (clear sky)
  let zenith = 0x4d7399;
  let midSky = 0x9bb7cb;
  let horizon = 0xd9ded6;
  let ground = 0x7a766b;
  let sunGlow = 0xffe8bf;
  let fogHex = 0xc9d1d6;
  let sunColorHex = 0xffebd0;
  let sunIntensity = 2.25;
  let hemiSky = 0xd8e8f8;
  let hemiGround = 0x5c5446;
  let hemiIntensity = 0.92;
  let cloudTintHex = 0xf6f8fb;
  let envIntensity = 0.88;

  if (tw > 0.02) {
    const twZenith = isMorning ? 0x486289 : 0x354368;
    const twMid = isMorning ? 0xc89f88 : 0xb36f64;
    const twHorizon = isMorning ? 0xf4cb9e : 0xeb945e;
    const twGlow = isMorning ? 0xffc680 : 0xff8d50;
    const twFog = isMorning ? 0xe4cbb5 : 0xd5a489;
    const twMix = tw / (dayWeight + tw + 1e-4);
    zenith = lerpHex(zenith, twZenith, twMix);
    midSky = lerpHex(midSky, twMid, twMix);
    horizon = lerpHex(horizon, twHorizon, twMix);
    sunGlow = lerpHex(sunGlow, twGlow, twMix);
    fogHex = lerpHex(fogHex, twFog, twMix);
    sunColorHex = lerpHex(sunColorHex, isMorning ? 0xffcd99 : 0xff9e66, twMix);
    sunIntensity = lerp(sunIntensity, 1.85, twMix);
    hemiSky = lerpHex(hemiSky, isMorning ? 0xedd5c4 : 0xd9b0a6, twMix);
    hemiIntensity = lerp(hemiIntensity, 0.78, twMix);
    cloudTintHex = lerpHex(cloudTintHex, isMorning ? 0xffe4c7 : 0xffc7a8, twMix);
    envIntensity = lerp(envIntensity, 0.72, twMix);
  }

  if (nf > 0.01) {
    zenith = lerpHex(zenith, 0x040710, nf);
    midSky = lerpHex(midSky, 0x080f1d, nf);
    horizon = lerpHex(horizon, 0x111a2b, nf);
    ground = lerpHex(ground, 0x070a10, nf);
    sunGlow = lerpHex(sunGlow, 0x3b537a, nf);
    fogHex = lerpHex(fogHex, 0x0a101b, nf);
    sunColorHex = lerpHex(sunColorHex, 0x627da8, nf);
    sunIntensity = lerp(sunIntensity, 0.0, nf);
    hemiSky = lerpHex(hemiSky, 0x1e2c45, nf);
    hemiGround = lerpHex(hemiGround, 0x090b10, nf);
    hemiIntensity = lerp(hemiIntensity, 0.16, nf);
    cloudTintHex = lerpHex(cloudTintHex, 0x1d283b, nf);
    envIntensity = lerp(envIntensity, 0.08, nf);
  }

  // Seasonal color subtleties
  if (solar.season === "autumn") {
    sunGlow = lerpHex(sunGlow, 0xffe0aa, 0.2 * (1 - nf));
  } else if (solar.season === "winter") {
    hemiSky = lerpHex(hemiSky, nf > 0.5 ? 0x1c2c44 : 0xcce0f5, 0.25);
  }

  // Weather modulation
  const rainAmt = getWeatherRainIntensity(weather);
  const snowAmt = getWeatherSnowIntensity(weather);
  let fogDensity = cloudSeaDense ? 0.0036 : 0.0026;
  let wetnessFactor = 0;
  let snowCoverFactor = solar.season === "winter" ? 0.18 : 0;

  if (weather === "cloudy") {
    zenith = lerpHex(zenith, nf > 0.5 ? 0x080e1a : 0x6c8094, 0.3);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x152032 : 0xc8cfd3, 0.25);
    sunIntensity *= 0.84;
    fogDensity += 0.0005;
  } else if (weather === "windy") {
    zenith = lerpHex(zenith, nf > 0.5 ? 0x070d18 : 0x3b6796, 0.28);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x162236 : 0xe4eaed, 0.25);
    sunIntensity *= 0.94;
    fogDensity += 0.0004;
    cloudTintHex = lerpHex(cloudTintHex, nf > 0.5 ? 0x222f46 : 0xf8fafc, 0.3);
  } else if (weather === "overcast") {
    zenith = lerpHex(zenith, nf > 0.5 ? 0x0b101a : 0x76808a, 0.7);
    midSky = lerpHex(midSky, nf > 0.5 ? 0x0e1420 : 0x9aa3ab, 0.72);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x131b2b : 0xb8bfc4, 0.7);
    fogHex = lerpHex(fogHex, nf > 0.5 ? 0x0e1420 : 0xadb5bc, 0.7);
    sunIntensity *= 0.42;
    hemiIntensity *= nf > 0.5 ? 0.78 : 0.86;
    fogDensity += 0.0018;
    cloudTintHex = lerpHex(cloudTintHex, nf > 0.5 ? 0x1a2230 : 0xc0c7cd, 0.65);
  } else if (rainAmt > 0) {
    const stormDark = 0.55 + rainAmt * 0.35;
    zenith = lerpHex(zenith, nf > 0.5 ? 0x070b14 : 0x45515e, stormDark);
    midSky = lerpHex(midSky, nf > 0.5 ? 0x0b111e : 0x6a7682, stormDark);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x101828 : 0x8f9aa3, stormDark);
    fogHex = lerpHex(fogHex, nf > 0.5 ? 0x0c1320 : 0x848f99, stormDark);
    sunIntensity *= Math.max(0.14, 0.48 - rainAmt * 0.32);
    hemiIntensity *= nf > 0.5 ? 0.68 : 0.78;
    fogDensity += 0.0022 + rainAmt * 0.0034;
    wetnessFactor = 0.45 + rainAmt * 0.55;
    cloudTintHex = lerpHex(cloudTintHex, nf > 0.5 ? 0x151d2b : 0x8a95a0, stormDark);
  } else if (weather === "post-rain-clear") {
    zenith = lerpHex(zenith, nf > 0.5 ? 0x050a14 : 0x3a6e9e, 0.35);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x132036 : 0xdfe8e6, 0.3);
    wetnessFactor = 0.68;
    fogDensity = 0.0021;
  } else if (snowAmt > 0) {
    zenith = lerpHex(zenith, nf > 0.5 ? 0x0f1522 : 0x8c9aa8, 0.72);
    midSky = lerpHex(midSky, nf > 0.5 ? 0x151d2d : 0xb4bfc9, 0.72);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x1b2436 : 0xd5dde3, 0.75);
    fogHex = lerpHex(fogHex, nf > 0.5 ? 0x141b29 : 0xcbd4dc, 0.76);
    sunIntensity *= Math.max(0.22, 0.56 - snowAmt * 0.28);
    hemiIntensity = lerp(hemiIntensity, nf > 0.5 ? 0.24 : 0.96, 0.5);
    fogDensity += 0.0025 + snowAmt * 0.0042;
    snowCoverFactor = Math.max(snowCoverFactor, 0.38 + snowAmt * 0.62);
    cloudTintHex = lerpHex(cloudTintHex, nf > 0.5 ? 0x202b3d : 0xe4ebf2, 0.68);
  } else if (weather === "fog") {
    zenith = lerpHex(zenith, nf > 0.5 ? 0x0c121d : 0x9aa6b0, 0.78);
    midSky = lerpHex(midSky, nf > 0.5 ? 0x121926 : 0xbac4cb, 0.85);
    horizon = lerpHex(horizon, nf > 0.5 ? 0x17202f : 0xd2dadf, 0.9);
    fogHex = lerpHex(fogHex, nf > 0.5 ? 0x141c2a : 0xc7d0d6, 0.92);
    sunIntensity *= 0.35;
    fogDensity = 0.0145;
  }

  const moonIntensity =
    nf > 0.12
      ? nf *
        (weather === "clear" ||
        weather === "cloudy" ||
        weather === "windy" ||
        weather === "post-rain-clear"
          ? 0.62
          : 0.18)
      : 0;
  const lanternGlowIntensity = clamp01(nf * 1.15 + tw * 0.55 + (rainAmt > 0.5 ? 0.35 : 0));
  const exposure = lerp(0.98, 0.66, nf);

  return {
    zenithHex: zenith,
    midSkyHex: midSky,
    horizonHex: horizon,
    groundHex: ground,
    sunGlowHex: sunGlow,
    fogHex,
    fogDensity,
    sunColorHex,
    sunIntensity,
    moonColorHex: 0x9fbce8,
    moonIntensity,
    hemiSkyHex: hemiSky,
    hemiGroundHex: hemiGround,
    hemiIntensity,
    cloudTintHex,
    exposure,
    envIntensity,
    wetnessFactor,
    snowCoverFactor,
    lanternGlowIntensity,
  };
}
