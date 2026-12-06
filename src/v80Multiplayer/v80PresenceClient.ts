import type {
  V80AvatarPreset,
  V80PosePayload,
  V80PresenceSnapshot,
  V80ServerMessage,
  V80VisitorState,
} from "@/v80Multiplayer/v80PresenceTypes";

const AVATAR_PRESETS: readonly V80AvatarPreset[] = [
  "lay-robe",
  "monastic-amber",
  "monastic-grey",
  "mountain-pilgrim",
];

function pickSessionAvatarPreset(): V80AvatarPreset {
  const idx = Math.floor(Math.random() * AVATAR_PRESETS.length);
  return AVATAR_PRESETS[idx] ?? "lay-robe";
}

export class V80PresenceClient {
  private ws: WebSocket | null = null;
  private disposed = false;
  private connected = false;
  private selfId: string | null = null;
  private visitors = new Map<string, V80VisitorState>();
  private occupiedSoloRooms = new Set<string>();
  private selfHeldSoloRoomId: string | null = null;
  private pendingSoloDenied: { roomId: string; message: string } | null = null;
  private wishSyncCallbacks = new Set<() => void>();
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastSendMs = 0;
  private lastSentSig = "";
  private avatarPreset: V80AvatarPreset = pickSessionAvatarPreset();
  private latestPose: Omit<V80PosePayload, "type" | "avatarPreset"> | null = null;

  public connect(): void {
    if (this.disposed || typeof window === "undefined") return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/v80-presence`;
    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.disposed) {
          socket.close();
          return;
        }
        this.connected = true;
        this.reconnectAttempt = 0;
        if (this.latestPose) {
          this.sendPose(this.latestPose, true);
        }
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as V80ServerMessage;
          this.handleMessage(msg);
        } catch {
          // ignore invalid frame
        }
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        this.connected = false;
        this.visitors.clear();
        this.occupiedSoloRooms.clear();
        this.selfHeldSoloRoomId = null;
        this.markVisitorsDirty();
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // Error leads cleanly into onclose reconnect schedule without throwing
      };
    } catch {
      this.connected = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delayMs = Math.min(6000, 900 * Math.pow(1.5, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delayMs);
  }

  private cachedVisitorsArr: V80VisitorState[] = [];
  private cachedOccupiedSoloArr: string[] = [];
  private visitorsDirty = true;
  private soloDirty = true;

  private markVisitorsDirty(): void {
    this.visitorsDirty = true;
  }

  private handleMessage(msg: V80ServerMessage): void {
    if (msg.type === "welcome") {
      this.selfId = msg.selfId;
      this.visitors.clear();
      for (const v of msg.visitors) {
        if (v.id !== msg.selfId) {
          this.visitors.set(v.id, v);
        }
      }
      this.occupiedSoloRooms = new Set(msg.occupiedRoomIds ?? []);
      this.selfHeldSoloRoomId = null;
      this.markVisitorsDirty();
      this.soloDirty = true;
      return;
    }

    if (msg.type === "join" || msg.type === "state") {
      if (msg.visitor.id === this.selfId) return;
      this.visitors.set(msg.visitor.id, msg.visitor);
      this.markVisitorsDirty();
      return;
    }

    if (msg.type === "leave") {
      if (this.visitors.delete(msg.id)) {
        this.markVisitorsDirty();
      }
      return;
    }

    if (msg.type === "solo:state") {
      this.occupiedSoloRooms = new Set(msg.occupiedRoomIds);
      if (this.selfHeldSoloRoomId && !this.occupiedSoloRooms.has(this.selfHeldSoloRoomId)) {
        this.selfHeldSoloRoomId = null;
      }
      this.soloDirty = true;
      return;
    }

    if (msg.type === "solo:claim-result") {
      if (msg.granted) {
        this.selfHeldSoloRoomId = msg.roomId;
        this.occupiedSoloRooms.add(msg.roomId);
      } else {
        if (this.selfHeldSoloRoomId === msg.roomId) {
          this.selfHeldSoloRoomId = null;
        }
        if (msg.reason === "occupied") {
          this.occupiedSoloRooms.add(msg.roomId);
        }
      }
      this.soloDirty = true;
      return;
    }

    if (msg.type === "solo:denied") {
      if (this.selfHeldSoloRoomId === msg.roomId) {
        this.selfHeldSoloRoomId = null;
      }
      this.occupiedSoloRooms.add(msg.roomId);
      this.pendingSoloDenied = { roomId: msg.roomId, message: msg.message };
      this.soloDirty = true;
      return;
    }

    if (msg.type === "wish:sync") {
      for (const cb of this.wishSyncCallbacks) {
        cb();
      }
    }
  }

  public subscribeWishSync(cb: () => void): () => void {
    this.wishSyncCallbacks.add(cb);
    return () => {
      this.wishSyncCallbacks.delete(cb);
    };
  }

  public getBlockedSoloRoomIds(): string[] {
    const out: string[] = [];
    for (const rId of this.occupiedSoloRooms) {
      if (rId !== this.selfHeldSoloRoomId) {
        out.push(rId);
      }
    }
    return out.sort();
  }

  public isSoloRoomBlockedForSelf(roomId: string): boolean {
    return this.occupiedSoloRooms.has(roomId) && this.selfHeldSoloRoomId !== roomId;
  }

  public consumeSoloDeniedNotice(): { roomId: string; message: string } | null {
    const cur = this.pendingSoloDenied;
    this.pendingSoloDenied = null;
    return cur;
  }

  public claimSoloRoom(roomId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: "solo:claim", roomId }));
    } catch {
      // ignore
    }
  }

  public releaseSoloRoom(roomId?: string): void {
    if (this.selfHeldSoloRoomId && (!roomId || this.selfHeldSoloRoomId === roomId)) {
      this.selfHeldSoloRoomId = null;
      this.soloDirty = true;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: "solo:release", roomId }));
    } catch {
      // ignore
    }
  }

  public sendPose(
    pose: Omit<V80PosePayload, "type" | "avatarPreset">,
    forceImmediate = false,
  ): void {
    this.latestPose = pose;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const now = performance.now();
    if (!forceImmediate && now - this.lastSendMs < 85) {
      return;
    }

    const sig = `${pose.x.toFixed(2)}|${pose.y.toFixed(2)}|${pose.z.toFixed(2)}|${Math.round(pose.yawDeg)}|${pose.posture}|${pose.zoneId}|${pose.roomId ?? ""}`;
    const changed = sig !== this.lastSentSig;
    if (!forceImmediate && !changed && now - this.lastSendMs < 2200) {
      return;
    }

    const payload: V80PosePayload = {
      type: "pose",
      ...pose,
      x: Number(pose.x.toFixed(3)),
      y: Number(pose.y.toFixed(3)),
      z: Number(pose.z.toFixed(3)),
      yawDeg: Number(pose.yawDeg.toFixed(1)),
      speed: Number(pose.speed.toFixed(2)),
      avatarPreset: this.avatarPreset,
    };

    try {
      this.ws.send(JSON.stringify(payload));
      this.lastSendMs = now;
      this.lastSentSig = sig;
    } catch {
      // ignore transient socket error
    }
  }

  public getSnapshot(): V80PresenceSnapshot {
    if (this.visitorsDirty) {
      this.cachedVisitorsArr = Array.from(this.visitors.values());
      this.visitorsDirty = false;
    }
    if (this.soloDirty) {
      this.cachedOccupiedSoloArr = Array.from(this.occupiedSoloRooms).sort();
      this.soloDirty = false;
    }
    return {
      connected: this.connected,
      selfId: this.selfId,
      remoteVisitors: this.cachedVisitorsArr,
      occupiedSoloRooms: this.cachedOccupiedSoloArr,
      selfHeldSoloRoomId: this.selfHeldSoloRoomId,
    };
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.visitors.clear();
    this.occupiedSoloRooms.clear();
    this.wishSyncCallbacks.clear();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
  }
}
