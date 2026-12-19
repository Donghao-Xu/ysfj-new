import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
import { V80_AUDIO_SLOT_REGISTRY } from "./src/v80Audio/v80AudioRegistry.ts";
import {
  V80_ALL_SEASONS,
  V80_ALL_WEATHERS,
  createDefaultV80EnvironmentState,
  mapWmoWeatherCodeToV80,
  type V80EnvironmentState,
  type V80SeasonKind,
  type V80WeatherKind,
} from "./src/v80Environment/v80EnvironmentTypes.ts";

export type ServerPosture =
  | "idle"
  | "walk"
  | "bow"
  | "lamp"
  | "incense"
  | "flowers"
  | "sitting_down"
  | "meditate"
  | "standing_up";
export type ServerAvatarPreset =
  | "lay-robe"
  | "monastic-amber"
  | "monastic-grey"
  | "mountain-pilgrim";

export interface ServerVisitorState {
  id: string;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  posture: ServerPosture;
  zoneId: string;
  roomId: string | null;
  speed: number;
  avatarPreset: ServerAvatarPreset;
  updatedAt: number;
}

interface ActiveVisitorSession {
  socket: WebSocket;
  state: ServerVisitorState;
}

const VALID_POSTURES = new Set<string>([
  "idle",
  "walk",
  "bow",
  "lamp",
  "incense",
  "flowers",
  "sitting_down",
  "meditate",
  "standing_up",
]);
const VALID_AVATAR_PRESETS = new Set<string>([
  "lay-robe",
  "monastic-amber",
  "monastic-grey",
  "mountain-pilgrim",
]);
const FORBIDDEN_MESSAGE_TYPES = new Set<string>([
  "chat",
  "message",
  "dm",
  "whisper",
  "voice",
  "emoji",
  "reaction",
  "friend",
  "social",
]);

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function sanitizeIdToken(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.trim().slice(0, 48).replace(/[^a-zA-Z0-9#_-]/g, "");
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeOptionalRoomId(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return null;
  const cleaned = value.trim().slice(0, 48).replace(/[^a-zA-Z0-9#_-]/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

export interface V80ServerOptions {
  port?: number;
  host?: string;
  useViteDev?: boolean;
  wishStorePath?: string;
  envStorePath?: string;
}

interface StoredWishRecord {
  id: string;
  category: "安康" | "静心" | "祈福" | "学业" | "合家";
  text: string;
  authorLabel: string;
  createdAt: number;
  slotIndex: number;
  authorTokenHash: string;
}

const VALID_WISH_CATEGORIES = new Set<string>(["安康", "静心", "祈福", "学业", "合家"]);
const WISH_FORBIDDEN_WORDS = [
  "操你",
  "傻逼",
  "妈逼",
  "去死",
  "自杀",
  "法轮",
  "赌博",
  "博彩",
  "代孕",
  "色情",
  "fuck",
  "shit",
  "bitch",
];

function hashWishOwnerToken(rawToken: unknown): string {
  if (typeof rawToken !== "string") return "";
  const cleaned = rawToken.trim();
  if (cleaned.length < 12 || cleaned.length > 96 || !/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return "";
  }
  return crypto.createHash("sha256").update(cleaned).digest("hex");
}

function validateWishText(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "祈愿内容格式无效" };
  }
  const normalized = raw.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  const len = Array.from(normalized).length;
  if (len < 2 || len > 40) {
    return { ok: false, error: "祈愿内容须在 2 至 40 字之间" };
  }
  if (/<[^>]*>/.test(normalized)) {
    return { ok: false, error: "祈愿内容不可包含 HTML 标签" };
  }
  if (/(https?:\/\/|www\.|\.(com|cn|net|org|io|vip|xyz)\b)/i.test(normalized)) {
    return { ok: false, error: "祈愿内容不可包含网址链接" };
  }
  if (/(\d{7,}|@[a-zA-Z0-9.-]+)/.test(normalized)) {
    return { ok: false, error: "为护持清净与隐私，不可填入电话、邮箱或社交账号" };
  }
  const lower = normalized.toLowerCase();
  for (const kw of WISH_FORBIDDEN_WORDS) {
    if (lower.includes(kw)) {
      return { ok: false, error: "祈愿内容包含不当词汇，请以清净善意书写" };
    }
  }
  return { ok: true, text: normalized };
}

function sanitizeWishAuthorLabel(raw: unknown): string {
  if (typeof raw !== "string") return "匿名善信";
  const cleaned = raw
    .replace(/[<>&"'/\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "匿名善信";
  const chars = Array.from(cleaned);
  return chars.slice(0, 10).join("");
}

export async function createV80PresenceServer(options: V80ServerOptions = {}): Promise<{
  app: express.Express;
  httpServer: http.Server;
  wss: WebSocketServer;
  close: () => Promise<void>;
}> {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const isProd = process.env.NODE_ENV === "production";
  const enableVite = options.useViteDev ?? !isProd;

  const app = express();
  app.disable("x-powered-by");
  app.use("/api/v80", express.json({ limit: "16kb" }));

  const visitors = new Map<string, ActiveVisitorSession>();

  const wishStoreFile = options.wishStorePath
    ? path.resolve(options.wishStorePath)
    : path.resolve(__dirname, ".v80-data", "wishes.json");

  const loadWishesFromDisk = (): StoredWishRecord[] => {
    try {
      if (!fs.existsSync(wishStoreFile)) return [];
      const raw = fs.readFileSync(wishStoreFile, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is StoredWishRecord => {
          return (
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as StoredWishRecord).id === "string" &&
            VALID_WISH_CATEGORIES.has(String((item as StoredWishRecord).category)) &&
            typeof (item as StoredWishRecord).text === "string" &&
            typeof (item as StoredWishRecord).createdAt === "number"
          );
        })
        .slice(0, 120);
    } catch {
      return [];
    }
  };

  let storedWishes: StoredWishRecord[] = loadWishesFromDisk();
  const persistWishesToDisk = () => {
    try {
      fs.mkdirSync(path.dirname(wishStoreFile), { recursive: true });
      const tmp = `${wishStoreFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(storedWishes, null, 2), "utf8");
      fs.renameSync(tmp, wishStoreFile);
    } catch {
      // Ignore disk write failure in read-only edge envs while keeping memory list intact
    }
  };

  const SOLO_ROOM_IDS = new Set<string>(
    Array.from({ length: 10 }, (_, idx) => `#28-solo-${String(idx + 1).padStart(2, "0")}`),
  );
  const SOLO_LOCK_TTL_MS = 22_000;
  const soloLocks = new Map<
    string,
    { holderId: string; claimedAt: number; expiresAt: number }
  >();

  const pruneSoloLocks = (): boolean => {
    const now = Date.now();
    let changed = false;
    for (const [roomId, lock] of soloLocks.entries()) {
      if (now > lock.expiresAt || !visitors.has(lock.holderId)) {
        soloLocks.delete(roomId);
        changed = true;
      }
    }
    return changed;
  };

  const getOccupiedSoloRoomIds = (): string[] => {
    pruneSoloLocks();
    return Array.from(soloLocks.keys()).sort();
  };

  const releaseAllSoloLocksByHolder = (holderId: string): boolean => {
    let released = false;
    for (const [roomId, lock] of soloLocks.entries()) {
      if (lock.holderId === holderId) {
        soloLocks.delete(roomId);
        released = true;
      }
    }
    return released;
  };

  const AUDIO_EXTS = [".mp3", ".ogg", ".wav", ".m4a"] as const;

  const inspectAudioManifest = () => {
    const audioDir = path.resolve(__dirname, "public", "audio", "v80");
    let availableCount = 0;
    const tracks = V80_AUDIO_SLOT_REGISTRY.map((slot) => {
      let resolvedFile: string | null = null;
      if (fs.existsSync(audioDir)) {
        for (const base of slot.baseNames) {
          for (const ext of AUDIO_EXTS) {
            const candidate = `${base}${ext}`;
            if (fs.existsSync(path.join(audioDir, candidate))) {
              resolvedFile = candidate;
              break;
            }
          }
          if (resolvedFile) break;
        }
      }
      if (resolvedFile) availableCount += 1;
      return {
        id: slot.id,
        category: slot.category,
        label: slot.label,
        expectedFiles: slot.baseNames.map((b) => `${b}.mp3/.ogg/.wav`),
        resolvedUrl: resolvedFile ? `/audio/v80/${resolvedFile}` : null,
        available: resolvedFile !== null,
        loop: slot.loop,
        spec: slot.spec,
        licenseRequirement: slot.licenseRequirement,
        statusLabel: resolvedFile ? ("已接入真实录音" as const) : ("需要用户提供录音" as const),
      };
    });
    return {
      ok: true,
      directory: "public/audio/v80",
      availableCount,
      totalSlots: V80_AUDIO_SLOT_REGISTRY.length,
      tracks,
      timestamp: Date.now(),
    };
  };

  let broadcastAllRef: (payload: unknown) => void = () => {};

  const envStoreFile = options.envStorePath
    ? path.resolve(options.envStorePath)
    : path.resolve(__dirname, ".v80-data", "environment.json");

  const loadEnvironmentFromDisk = (): V80EnvironmentState => {
    const fallback = createDefaultV80EnvironmentState();
    try {
      if (!fs.existsSync(envStoreFile)) return fallback;
      const raw = fs.readFileSync(envStoreFile, "utf8");
      const parsed = JSON.parse(raw) as Partial<V80EnvironmentState>;
      if (!parsed || typeof parsed !== "object") return fallback;
      const loc = parsed.location;
      return {
        ...fallback,
        location:
          loc && typeof loc === "object"
            ? {
                configured: Boolean(loc.configured),
                locationName:
                  typeof loc.locationName === "string" && loc.locationName.trim()
                    ? loc.locationName.trim().slice(0, 80)
                    : fallback.location.locationName,
                latitude: clampFinite(loc.latitude, -66, 66, fallback.location.latitude),
                longitude: clampFinite(loc.longitude, -180, 180, fallback.location.longitude),
                timezone:
                  typeof loc.timezone === "string" && loc.timezone.trim()
                    ? loc.timezone.trim().slice(0, 64)
                    : fallback.location.timezone,
                weatherProvider:
                  loc.weatherProvider === "open-meteo" ? "open-meteo" : "unconfigured",
              }
            : fallback.location,
      };
    } catch {
      return fallback;
    }
  };

  let envState: V80EnvironmentState = loadEnvironmentFromDisk();

  const persistEnvironmentLocation = () => {
    try {
      fs.mkdirSync(path.dirname(envStoreFile), { recursive: true });
      const tmp = `${envStoreFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ location: envState.location }, null, 2), "utf8");
      fs.renameSync(tmp, envStoreFile);
    } catch {
      // ignore read-only disk failure
    }
  };

  const getPublicEnvSnapshot = (): V80EnvironmentState => ({
    ...envState,
    serverNowMs: Date.now(),
    location: { ...envState.location },
  });

  const syncWeatherFromProvider = async (): Promise<void> => {
    if (!envState.location.configured || envState.location.weatherProvider !== "open-meteo") {
      return;
    }
    try {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.searchParams.set("latitude", String(envState.location.latitude));
      url.searchParams.set("longitude", String(envState.location.longitude));
      url.searchParams.set("current", "weather_code,temperature_2m");
      url.searchParams.set("timezone", envState.location.timezone || "Asia/Shanghai");
      const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(5000) });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        current?: { weather_code?: number; temperature_2m?: number };
      };
      const code = data?.current?.weather_code;
      const temp = data?.current?.temperature_2m;
      if (typeof code !== "number" || !Number.isFinite(code)) {
        throw new Error("missing weather_code");
      }
      const now = Date.now();
      envState = {
        ...envState,
        weatherMode:
          envState.weatherSyncStatus === "manual-preview"
            ? envState.weatherMode
            : mapWmoWeatherCodeToV80(code),
        weatherSyncStatus:
          envState.weatherSyncStatus === "manual-preview" ? "manual-preview" : "live",
        lastWeatherSyncAt: now,
        cachedTemperatureC: typeof temp === "number" && Number.isFinite(temp) ? temp : envState.cachedTemperatureC,
        weatherError: null,
        updatedAt: now,
      };
      broadcastAllRef({ type: "env:state", environment: getPublicEnvSnapshot() });
    } catch {
      const now = Date.now();
      envState = {
        ...envState,
        weatherSyncStatus:
          envState.weatherSyncStatus === "manual-preview"
            ? "manual-preview"
            : envState.lastWeatherSyncAt !== null
              ? "cached"
              : "unconfigured",
        weatherError:
          envState.lastWeatherSyncAt !== null
            ? "实况气象请求失败，已回退至上次缓存实况"
            : "实况气象请求失败，当前无缓存实况",
        updatedAt: now,
      };
    }
  };

  if (envState.location.configured && envState.location.weatherProvider === "open-meteo") {
    void syncWeatherFromProvider();
  }

  const weatherSyncTimer = setInterval(() => {
    if (
      envState.location.configured &&
      envState.location.weatherProvider === "open-meteo" &&
      envState.weatherSyncStatus !== "manual-preview"
    ) {
      void syncWeatherFromProvider();
    }
  }, 10 * 60_000);
  weatherSyncTimer.unref();

  app.get("/api/v80/health", (_req, res) => {
    res.json({
      ok: true,
      mode: "silent-co-presence",
      socialInteractionDisabled: true,
      activeVisitors: visitors.size,
      occupiedSoloRooms: getOccupiedSoloRoomIds().length,
      wishCount: storedWishes.length,
      weatherSyncStatus: envState.weatherSyncStatus,
      timestamp: Date.now(),
    });
  });

  app.get("/api/v80/environment", (_req, res) => {
    res.json({
      ok: true,
      environment: getPublicEnvSnapshot(),
    });
  });

  app.post("/api/v80/environment", async (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      res.status(400).json({ ok: false, error: "请求体无效" });
      return;
    }

    const now = Date.now();
    if (body.resetRealtime === true) {
      envState = {
        ...envState,
        timeMode: "realtime",
        seasonMode: "auto",
        weatherMode: "clear",
        weatherSyncStatus: envState.location.configured ? "cached" : "unconfigured",
        weatherError: null,
        updatedAt: now,
      };
      if (envState.location.configured && envState.location.weatherProvider === "open-meteo") {
        await syncWeatherFromProvider();
      }
      const snap = getPublicEnvSnapshot();
      broadcastAllRef({ type: "env:state", environment: snap });
      res.json({ ok: true, environment: snap });
      return;
    }

    let nextLocation = { ...envState.location };
    let locationUpdated = false;
    if (body.location && typeof body.location === "object") {
      const locRaw = body.location as Record<string, unknown>;
      const tzCandidate =
        typeof locRaw.timezone === "string" && locRaw.timezone.trim()
          ? locRaw.timezone.trim().slice(0, 64)
          : nextLocation.timezone;
      let validTz = nextLocation.timezone;
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tzCandidate });
        validTz = tzCandidate;
      } catch {
        res.status(400).json({ ok: false, error: "时区格式无效，例如 Asia/Shanghai" });
        return;
      }
      const nameClean =
        typeof locRaw.locationName === "string"
          ? locRaw.locationName.replace(/[<>&"'/\\]/g, "").trim().slice(0, 60)
          : "";
      const configured = Boolean(locRaw.configured);
      nextLocation = {
        configured,
        locationName:
          nameClean ||
          (configured ? "自定义寺院参考地点" : createDefaultV80EnvironmentState().location.locationName),
        latitude: clampFinite(locRaw.latitude, -66, 66, nextLocation.latitude),
        longitude: clampFinite(locRaw.longitude, -180, 180, nextLocation.longitude),
        timezone: validTz,
        weatherProvider:
          configured && locRaw.weatherProvider === "open-meteo" ? "open-meteo" : "unconfigured",
      };
      locationUpdated = true;
    }

    let timeMode = envState.timeMode;
    if (body.timeMode === "realtime" || body.timeMode === "manual") {
      timeMode = body.timeMode;
    }

    const manualMinutesOfDay =
      typeof body.manualMinutesOfDay === "number"
        ? Math.round(clampFinite(body.manualMinutesOfDay, 0, 1439, envState.manualMinutesOfDay))
        : envState.manualMinutesOfDay;

    let seasonMode = envState.seasonMode;
    if (body.seasonMode === "auto") {
      seasonMode = "auto";
    } else if (
      typeof body.seasonMode === "string" &&
      (V80_ALL_SEASONS as readonly string[]).includes(body.seasonMode)
    ) {
      seasonMode = body.seasonMode as V80SeasonKind;
    }

    let weatherMode = envState.weatherMode;
    let weatherSyncStatus = envState.weatherSyncStatus;
    if (
      typeof body.weatherMode === "string" &&
      (V80_ALL_WEATHERS as readonly string[]).includes(body.weatherMode)
    ) {
      weatherMode = body.weatherMode as V80WeatherKind;
      weatherSyncStatus = "manual-preview";
    } else if (locationUpdated && !nextLocation.configured) {
      weatherSyncStatus = "unconfigured";
    }

    envState = {
      ...envState,
      location: nextLocation,
      timeMode,
      manualMinutesOfDay,
      seasonMode,
      weatherMode,
      weatherSyncStatus,
      updatedAt: now,
    };

    if (locationUpdated) {
      persistEnvironmentLocation();
      if (
        envState.location.configured &&
        envState.location.weatherProvider === "open-meteo" &&
        envState.weatherSyncStatus !== "manual-preview"
      ) {
        await syncWeatherFromProvider();
      }
    }

    const snap = getPublicEnvSnapshot();
    broadcastAllRef({ type: "env:state", environment: snap });
    res.json({ ok: true, environment: snap });
  });

  app.get("/api/v80/solo-rooms", (_req, res) => {
    res.json({
      ok: true,
      totalSoloRooms: SOLO_ROOM_IDS.size,
      occupiedRoomIds: getOccupiedSoloRoomIds(),
      timestamp: Date.now(),
    });
  });

  app.get("/api/v80/audio-manifest", (_req, res) => {
    res.json(inspectAudioManifest());
  });

  app.get("/api/v80/wishes", (req, res) => {
    const tokenHash = hashWishOwnerToken(req.header("x-wish-token"));
    const wishes = storedWishes.slice(0, 60).map((w) => ({
      id: w.id,
      category: w.category,
      text: w.text,
      authorLabel: w.authorLabel,
      createdAt: w.createdAt,
      slotIndex: w.slotIndex,
      canDelete: tokenHash.length > 0 && w.authorTokenHash === tokenHash,
    }));
    res.json({
      ok: true,
      maxRackSlots: 24,
      wishes,
      timestamp: Date.now(),
    });
  });

  app.post("/api/v80/wishes", (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      res.status(400).json({ ok: false, error: "请求体无效" });
      return;
    }
    const category = String(body.category ?? "").trim();
    if (!VALID_WISH_CATEGORIES.has(category)) {
      res.status(400).json({ ok: false, error: "祈愿分类无效" });
      return;
    }
    const textCheck = validateWishText(body.text);
    if (!textCheck.ok) {
      res.status(400).json({ ok: false, error: textCheck.error });
      return;
    }
    const tokenHash = hashWishOwnerToken(body.authorToken ?? req.header("x-wish-token"));
    if (!tokenHash) {
      res.status(400).json({ ok: false, error: "缺少有效祈愿凭证" });
      return;
    }

    const usedSlots = new Set(storedWishes.slice(0, 24).map((w) => w.slotIndex));
    let slotIndex = 0;
    while (slotIndex < 24 && usedSlots.has(slotIndex)) {
      slotIndex += 1;
    }
    if (slotIndex >= 24) {
      slotIndex = storedWishes.length % 24;
    }

    const record: StoredWishRecord = {
      id: `wish-${crypto.randomUUID().slice(0, 12)}`,
      category: category as StoredWishRecord["category"],
      text: textCheck.text,
      authorLabel: sanitizeWishAuthorLabel(body.authorLabel),
      createdAt: Date.now(),
      slotIndex,
      authorTokenHash: tokenHash,
    };
    storedWishes = [record, ...storedWishes].slice(0, 80);
    persistWishesToDisk();
    broadcastAllRef({ type: "wish:sync", timestamp: Date.now() });

    res.status(201).json({
      ok: true,
      wish: {
        id: record.id,
        category: record.category,
        text: record.text,
        authorLabel: record.authorLabel,
        createdAt: record.createdAt,
        slotIndex: record.slotIndex,
        canDelete: true,
      },
    });
  });

  app.delete("/api/v80/wishes/:id", (req, res) => {
    const wishId = sanitizeIdToken(req.params.id, "");
    const tokenHash = hashWishOwnerToken(req.header("x-wish-token"));
    if (!wishId || !tokenHash) {
      res.status(400).json({ ok: false, error: "缺少有效的祈愿编号或凭证" });
      return;
    }
    const target = storedWishes.find((w) => w.id === wishId);
    if (!target) {
      res.status(404).json({ ok: false, error: "祈愿牌不存在或已被取下" });
      return;
    }
    if (target.authorTokenHash !== tokenHash) {
      res.status(403).json({ ok: false, error: "仅本人可取下自己悬挂的祈愿牌" });
      return;
    }
    storedWishes = storedWishes.filter((w) => w.id !== wishId);
    persistWishesToDisk();
    broadcastAllRef({ type: "wish:sync", timestamp: Date.now() });
    res.json({ ok: true, id: wishId });
  });

  let viteMiddlewareClose: (() => Promise<void>) | null = null;
  if (enableVite) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
    viteMiddlewareClose = () => vite.close();
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get(/.*/, (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  const broadcastAll = (payload: unknown) => {
    const encoded = JSON.stringify(payload);
    for (const session of visitors.values()) {
      if (session.socket.readyState === WebSocket.OPEN) {
        session.socket.send(encoded);
      }
    }
  };
  broadcastAllRef = broadcastAll;

  const broadcastSoloState = () => {
    broadcastAll({
      type: "solo:state",
      occupiedRoomIds: getOccupiedSoloRoomIds(),
    });
  };

  const broadcastExcept = (senderId: string, payload: unknown) => {
    const encoded = JSON.stringify(payload);
    for (const [id, session] of visitors.entries()) {
      if (id !== senderId && session.socket.readyState === WebSocket.OPEN) {
        session.socket.send(encoded);
      }
    }
  };

  const removeVisitor = (id: string) => {
    const existed = visitors.delete(id);
    const releasedSolo = releaseAllSoloLocksByHolder(id);
    if (existed) {
      broadcastExcept(id, { type: "leave", id });
    }
    if (releasedSolo) {
      broadcastSoloState();
    }
  };

  const staleSweepTimer = setInterval(() => {
    const cutoff = Date.now() - 18_000;
    for (const [id, session] of visitors.entries()) {
      if (
        session.socket.readyState !== WebSocket.OPEN ||
        session.state.updatedAt < cutoff
      ) {
        try {
          session.socket.terminate();
        } catch {
          // ignore terminated socket
        }
        removeVisitor(id);
      }
    }
    if (pruneSoloLocks()) {
      broadcastSoloState();
    }
  }, 5_000);
  staleSweepTimer.unref();

  wss.on("connection", (ws: WebSocket) => {
    const id = `v80-${crypto.randomUUID().slice(0, 8)}`;
    const now = Date.now();
    const initialState: ServerVisitorState = {
      id,
      x: 0,
      y: 0,
      z: 76,
      yawDeg: 0,
      posture: "idle",
      zoneId: "Z01-ENTRY-APPROACH",
      roomId: null,
      speed: 0,
      avatarPreset: "lay-robe",
      updatedAt: now,
    };

    const existingVisitors: ServerVisitorState[] = [];
    for (const session of visitors.values()) {
      existingVisitors.push(session.state);
    }

    visitors.set(id, { socket: ws, state: initialState });

    ws.send(
      JSON.stringify({
        type: "welcome",
        selfId: id,
        visitors: existingVisitors,
        occupiedRoomIds: getOccupiedSoloRoomIds(),
        environment: getPublicEnvSnapshot(),
      }),
    );
    broadcastExcept(id, { type: "join", visitor: initialState });

    ws.on("message", (raw) => {
      let parsed: Record<string, unknown>;
      try {
        const text = typeof raw === "string" ? raw : raw.toString("utf8");
        const data = JSON.parse(text) as unknown;
        if (!data || typeof data !== "object" || Array.isArray(data)) return;
        parsed = data as Record<string, unknown>;
      } catch {
        return;
      }

      const msgType = typeof parsed.type === "string" ? parsed.type : "";
      if (FORBIDDEN_MESSAGE_TYPES.has(msgType)) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "rejected",
              reason: "silent-temple-policy",
            }),
          );
        }
        return;
      }

      if (msgType === "ping") {
        const cur = visitors.get(id);
        if (cur) cur.state.updatedAt = Date.now();
        return;
      }

      if (msgType === "bell:strike") {
        const tNow = Date.now();
        const elapsed = tNow - envState.bellLastStruckAt;
        if (elapsed < envState.bellCooldownMs) {
          ws.send(
            JSON.stringify({
              type: "bell:rejected",
              waitMs: envState.bellCooldownMs - elapsed,
              message: "钟声余韵未歇，请稍候再撞",
            }),
          );
          return;
        }
        envState = {
          ...envState,
          bellLastStruckAt: tNow,
          updatedAt: tNow,
        };
        broadcastAll({
          type: "bell:struck",
          actorId: id,
          bellPos: [9.2, 0.36, 36.5],
          struckAt: tNow,
        });
        return;
      }

      if (msgType === "solo:claim") {
        const roomId = sanitizeOptionalRoomId(parsed.roomId);
        if (!roomId || !SOLO_ROOM_IDS.has(roomId)) {
          ws.send(JSON.stringify({ type: "solo:claim-result", roomId: roomId ?? "", granted: false, reason: "invalid-room" }));
          return;
        }
        pruneSoloLocks();
        const existing = soloLocks.get(roomId);
        if (!existing || existing.holderId === id) {
          // One visitor holds at most one solo room at a time
          for (const [rId, lk] of soloLocks.entries()) {
            if (lk.holderId === id && rId !== roomId) {
              soloLocks.delete(rId);
            }
          }
          const tNow = Date.now();
          soloLocks.set(roomId, {
            holderId: id,
            claimedAt: existing?.claimedAt ?? tNow,
            expiresAt: tNow + SOLO_LOCK_TTL_MS,
          });
          ws.send(JSON.stringify({ type: "solo:claim-result", roomId, granted: true }));
          broadcastSoloState();
        } else {
          ws.send(JSON.stringify({ type: "solo:claim-result", roomId, granted: false, reason: "occupied" }));
        }
        return;
      }

      if (msgType === "solo:release") {
        const roomId = sanitizeOptionalRoomId(parsed.roomId);
        let changed = false;
        if (roomId) {
          const existing = soloLocks.get(roomId);
          if (existing && existing.holderId === id) {
            soloLocks.delete(roomId);
            changed = true;
          }
        } else {
          changed = releaseAllSoloLocksByHolder(id);
        }
        if (changed) broadcastSoloState();
        return;
      }

      if (msgType === "solo:renew") {
        const tNow = Date.now();
        for (const lock of soloLocks.values()) {
          if (lock.holderId === id) {
            lock.expiresAt = tNow + SOLO_LOCK_TTL_MS;
          }
        }
        return;
      }

      if (msgType !== "pose") return;

      const session = visitors.get(id);
      if (!session) return;
      const prev = session.state;

      const posture = VALID_POSTURES.has(String(parsed.posture))
        ? (String(parsed.posture) as ServerPosture)
        : prev.posture;
      const avatarPreset = VALID_AVATAR_PRESETS.has(String(parsed.avatarPreset))
        ? (String(parsed.avatarPreset) as ServerAvatarPreset)
        : prev.avatarPreset;

      let requestedRoomId = sanitizeOptionalRoomId(parsed.roomId);
      let soloChanged = false;
      const tNow = Date.now();

      if (requestedRoomId && SOLO_ROOM_IDS.has(requestedRoomId)) {
        pruneSoloLocks();
        const lock = soloLocks.get(requestedRoomId);
        if (!lock) {
          for (const [rId, lk] of soloLocks.entries()) {
            if (lk.holderId === id && rId !== requestedRoomId) {
              soloLocks.delete(rId);
            }
          }
          soloLocks.set(requestedRoomId, {
            holderId: id,
            claimedAt: tNow,
            expiresAt: tNow + SOLO_LOCK_TTL_MS,
          });
          soloChanged = true;
          ws.send(JSON.stringify({ type: "solo:claim-result", roomId: requestedRoomId, granted: true }));
        } else if (lock.holderId === id) {
          lock.expiresAt = tNow + SOLO_LOCK_TTL_MS;
        } else {
          // Server-authoritative refusal: another visitor occupies this solo room
          ws.send(
            JSON.stringify({
              type: "solo:denied",
              roomId: requestedRoomId,
              message: "静修中，暂不可进入",
            }),
          );
          requestedRoomId = "#28-courtyard";
        }
      } else if (prev.roomId && SOLO_ROOM_IDS.has(prev.roomId)) {
        const prevLock = soloLocks.get(prev.roomId);
        if (prevLock && prevLock.holderId === id) {
          soloLocks.delete(prev.roomId);
          soloChanged = true;
        }
      }

      if (soloChanged) {
        broadcastSoloState();
      }

      // Whitelist spatial pose fields strictly; any extra social/text fields are never retained
      const next: ServerVisitorState = {
        id,
        x: clampFinite(parsed.x, -95, 140, prev.x),
        y: clampFinite(parsed.y, -4, 64, prev.y),
        z: clampFinite(parsed.z, -245, 96, prev.z),
        yawDeg: clampFinite(parsed.yawDeg, -3600, 3600, prev.yawDeg),
        posture,
        zoneId: sanitizeIdToken(parsed.zoneId, prev.zoneId),
        roomId: requestedRoomId,
        speed: clampFinite(parsed.speed, 0, 12, 0),
        avatarPreset,
        updatedAt: tNow,
      };
      session.state = next;
      broadcastExcept(id, { type: "state", visitor: next });
    });

    ws.on("close", () => {
      removeVisitor(id);
    });
    ws.on("error", () => {
      removeVisitor(id);
    });
  });

  httpServer.on("upgrade", (req, socket, head) => {
    const reqUrl = req.url ?? "/";
    const pathname = reqUrl.split("?")[0];
    if (pathname === "/ws/v80-presence") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  const close = async () => {
    clearInterval(staleSweepTimer);
    clearInterval(weatherSyncTimer);
    for (const client of wss.clients) {
      try {
        client.terminate();
      } catch {
        // ignore
      }
    }
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    if (viteMiddlewareClose) {
      await viteMiddlewareClose();
    }
  };

  return { app, httpServer, wss, close };
}

const isEntryMain =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntryMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "0.0.0.0";
  const server = await createV80PresenceServer();
  server.httpServer.listen(port, host, () => {
    console.log(
      `[V8.1.1] 云上梵境静默同游服务已启动: http://${host}:${port} (WS /ws/v80-presence)`,
    );
  });
}
