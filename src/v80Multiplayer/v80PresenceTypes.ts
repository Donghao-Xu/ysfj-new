import type { V80EnvironmentState } from "@/v80Environment/v80EnvironmentTypes";

export type V80Posture =
  | "idle"
  | "walk"
  | "bow"
  | "lamp"
  | "incense"
  | "flowers"
  | "sitting_down"
  | "meditate"
  | "standing_up";

export type V80AvatarPreset =
  | "lay-robe"
  | "monastic-amber"
  | "monastic-grey"
  | "mountain-pilgrim";

export type V80VisitorState = {
  id: string;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  posture: V80Posture;
  zoneId: string;
  roomId: string | null;
  speed: number;
  avatarPreset: V80AvatarPreset;
  updatedAt: number;
};

export type V80PosePayload = {
  type: "pose";
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  posture: V80Posture;
  zoneId: string;
  roomId: string | null;
  speed: number;
  avatarPreset: V80AvatarPreset;
};

export type V80PresenceSnapshot = {
  connected: boolean;
  selfId: string | null;
  remoteVisitors: V80VisitorState[];
  occupiedSoloRooms: string[];
  selfHeldSoloRoomId: string | null;
};

export type V80BellStruckEvent = {
  actorId: string;
  bellPos: [number, number, number];
  struckAt: number;
};

export type V80BellRejectedEvent = {
  waitMs: number;
  message: string;
};

export type V80ServerMessage =
  | {
      type: "welcome";
      selfId: string;
      visitors: V80VisitorState[];
      occupiedRoomIds?: string[];
      environment?: V80EnvironmentState;
    }
  | { type: "join"; visitor: V80VisitorState }
  | { type: "state"; visitor: V80VisitorState }
  | { type: "leave"; id: string }
  | { type: "rejected"; reason: string }
  | { type: "solo:state"; occupiedRoomIds: string[] }
  | { type: "solo:claim-result"; roomId: string; granted: boolean; reason?: string }
  | { type: "solo:denied"; roomId: string; message: string }
  | { type: "wish:sync" }
  | { type: "env:state"; environment: V80EnvironmentState }
  | {
      type: "bell:struck";
      actorId: string;
      bellPos: [number, number, number];
      struckAt: number;
    }
  | { type: "bell:rejected"; waitMs: number; message: string };
