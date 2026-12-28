import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, isQuotaExceededError, OperationType } from "@/lib/firebase";

export type RetreatDurationMinutes = 10 | 30 | 60;
export type RetreatSpaceMode = "solo" | "group";

export interface SoloRetreatRoomDef {
  roomId: string;
  buildingId: string;
  doorId: string;
  name: string;
}

export const SOLO_RETREAT_ROOMS: readonly SoloRetreatRoomDef[] = [
  { roomId: "retreat_28s01", buildingId: "#28S01", doorId: "DOOR_#28S01_S", name: "松韵居" },
  { roomId: "retreat_28s02", buildingId: "#28S02", doorId: "DOOR_#28S02_S", name: "清风居" },
  { roomId: "retreat_28s03", buildingId: "#28S03", doorId: "DOOR_#28S03_S", name: "翠微居" },
  { roomId: "retreat_28s04", buildingId: "#28S04", doorId: "DOOR_#28S04_S", name: "竹露居" },
  { roomId: "retreat_28s05", buildingId: "#28S05", doorId: "DOOR_#28S05_S", name: "云栖居" },
  { roomId: "retreat_28s06", buildingId: "#28S06", doorId: "DOOR_#28S06_S", name: "月印居" },
  { roomId: "retreat_28s07", buildingId: "#28S07", doorId: "DOOR_#28S07_S", name: "听雪居" },
  { roomId: "retreat_28s08", buildingId: "#28S08", doorId: "DOOR_#28S08_S", name: "止观居" },
  { roomId: "retreat_28s09", buildingId: "#28S09", doorId: "DOOR_#28S09_S", name: "空翠居" },
  { roomId: "retreat_28s10", buildingId: "#28S10", doorId: "DOOR_#28S10_S", name: "寂照居" },
] as const;

export const RETREAT_DURATION_OPTIONS: readonly RetreatDurationMinutes[] = [10, 30, 60] as const;

const BY_BUILDING_ID = new Map<string, SoloRetreatRoomDef>();
const BY_DOOR_ID = new Map<string, SoloRetreatRoomDef>();
const BY_ROOM_ID = new Map<string, SoloRetreatRoomDef>();

for (const room of SOLO_RETREAT_ROOMS) {
  BY_BUILDING_ID.set(room.buildingId, room);
  BY_DOOR_ID.set(room.doorId, room);
  BY_ROOM_ID.set(room.roomId, room);
}

/** Resolves a building ID (`#28S05` or `ENTITY_#28S05`) to its solo retreat room metadata, or null if shared/group. */
export function getSoloRoomByBuilding(hallOrBuildingId: string): SoloRetreatRoomDef | null {
  const clean = hallOrBuildingId.replace(/^ENTITY_/, "");
  return BY_BUILDING_ID.get(clean) ?? null;
}

/** Resolves a door ID (`DOOR_#28S05_S`) to its solo retreat room metadata, or null if shared/group. */
export function getSoloRoomByDoor(doorId: string): SoloRetreatRoomDef | null {
  return BY_DOOR_ID.get(doorId) ?? null;
}

export function getSoloRoomById(roomId: string): SoloRetreatRoomDef | null {
  return BY_ROOM_ID.get(roomId) ?? null;
}

export function getMeditationModeLabel(hallOrBuildingId: string): RetreatSpaceMode {
  return getSoloRoomByBuilding(hallOrBuildingId) ? "solo" : "group";
}

export interface RetreatRoomLiveState {
  roomId: string;
  status: "available" | "occupied";
  occupantUid: string;
  durationMinutes: number;
  endsAtMs: number;
}

export function isRoomEffectivelyOccupied(
  state: RetreatRoomLiveState | undefined,
  nowMs: number,
): boolean {
  if (!state) return false;
  return state.status === "occupied" && state.endsAtMs > nowMs;
}

export function formatCountdownMMSS(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function subscribeRetreatRooms(
  onChange: (rooms: Record<string, RetreatRoomLiveState>) => void,
  onSyncError?: (msg: string) => void,
): Unsubscribe {
  const path = "retreatRooms";
  const q = query(
    collection(db, path),
    where("mode", "==", "solo"),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const next: Record<string, RetreatRoomLiveState> = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const endsAtRaw = d.endsAt;
        const endsAtMs =
          endsAtRaw instanceof Timestamp
            ? endsAtRaw.toMillis()
            : typeof endsAtRaw === "number"
              ? endsAtRaw
              : 0;
        next[docSnap.id] = {
          roomId: docSnap.id,
          status: d.status === "occupied" ? "occupied" : "available",
          occupantUid: typeof d.occupantUid === "string" ? d.occupantUid : "",
          durationMinutes: typeof d.durationMinutes === "number" ? d.durationMinutes : 0,
          endsAtMs,
        };
      });
      onChange(next);
    },
    (error) => {
      if (isQuotaExceededError(error)) {
        onSyncError?.("实时房态同步配额已满，暂使用本地静修锁");
        return;
      }
      console.warn("retreatRooms subscribe fallback:", error);
      onSyncError?.("无法连接云端房态，当前使用本地静修模式");
    },
  );
}

export interface ClaimResult {
  ok: boolean;
  reason?: "occupied" | "unauthenticated" | "error";
  endsAtMs: number;
  synced: boolean;
}

/**
 * Claims or extends a solo retreat cottage lock in Firestore (atomic transaction).
 * Falls back cleanly to local state when visitor is signed out or offline.
 */
export async function claimSoloRetreatRoom(
  roomId: string,
  durationMinutes: RetreatDurationMinutes,
  localUid: string,
): Promise<ClaimResult> {
  const fallbackEndsAt = Date.now() + durationMinutes * 60_000;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: true, reason: "unauthenticated", endsAtMs: fallbackEndsAt, synced: false };
  }
  const uid = user.uid || localUid;
  const ref = doc(db, "retreatRooms", roomId);
  try {
    const endsAtMs = Date.now() + durationMinutes * 60_000;
    const endsAtTs = Timestamp.fromMillis(endsAtMs);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const now = Date.now();
      if (snap.exists()) {
        const d = snap.data();
        const curEndsMs = d.endsAt instanceof Timestamp ? d.endsAt.toMillis() : 0;
        const lockedByOther =
          d.status === "occupied" && d.occupantUid !== uid && curEndsMs > now;
        if (lockedByOther) {
          throw new Error("ROOM_OCCUPIED");
        }
        tx.update(ref, {
          status: "occupied",
          occupantUid: uid,
          durationMinutes,
          startedAt: serverTimestamp(),
          endsAt: endsAtTs,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          roomId,
          mode: "solo",
          status: "occupied",
          occupantUid: uid,
          durationMinutes,
          startedAt: serverTimestamp(),
          endsAt: endsAtTs,
          updatedAt: serverTimestamp(),
        });
      }
    });
    return { ok: true, endsAtMs, synced: true };
  } catch (error) {
    if (error instanceof Error && error.message === "ROOM_OCCUPIED") {
      return { ok: false, reason: "occupied", endsAtMs: 0, synced: true };
    }
    if (isQuotaExceededError(error)) {
      return { ok: true, reason: "error", endsAtMs: fallbackEndsAt, synced: false };
    }
    try {
      handleFirestoreError(error, OperationType.WRITE, `retreatRooms/${roomId}`);
    } catch {
      // Structured log already emitted; degrade gracefully without trapping the user inside.
    }
    return { ok: true, reason: "error", endsAtMs: fallbackEndsAt, synced: false };
  }
}

/**
 * Releases a solo retreat cottage lock in Firestore so other visitors may enter.
 */
export async function releaseSoloRetreatRoom(roomId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const ref = doc(db, "retreatRooms", roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const d = snap.data();
      const curEndsMs = d.endsAt instanceof Timestamp ? d.endsAt.toMillis() : 0;
      if (d.occupantUid !== user.uid && curEndsMs > Date.now()) return;
      tx.update(ref, {
        status: "available",
        occupantUid: "",
        durationMinutes: 0,
        startedAt: serverTimestamp(),
        endsAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    return true;
  } catch (error) {
    if (!isQuotaExceededError(error)) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `retreatRooms/${roomId}`);
      } catch {
        // Logged via handleFirestoreError.
      }
    }
    return false;
  }
}
