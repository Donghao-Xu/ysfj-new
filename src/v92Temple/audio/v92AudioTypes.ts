export type AudioCategory = "chanting" | "nature" | "meditation" | "ritual";

export type AudioSceneRule =
  | "temple-daily"
  | "courtyard"
  | "hall-interior"
  | "retreat-group"
  | "retreat-solo";

export type BuiltinAudioKey =
  | "chant-soft"
  | "woodfish-bell"
  | "courtyard-ambience"
  | "rain-eaves"
  | "mountain-wind"
  | "birds-stream"
  | "ethereal-meditation";

export interface BackgroundAudioTrack {
  id: string;
  name: string;
  category: AudioCategory;
  description: string;
  copyright: string;
  sourceType: "builtin" | "uploaded";
  builtinKey?: BuiltinAudioKey;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  durationSec?: number;
  defaultVolume: number; // 0..1
  loop: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  enabled: boolean;
  sortOrder: number;
  targetBuildings: string[]; // building ids e.g. "#03", "#28M", "#28S*"
  sceneRules: AudioSceneRule[];
  updatedAt: number;
}

export interface BackgroundAudioPrefs {
  enabled: boolean;
  autoSwitch: boolean;
  selectedTrackId: string | null; // null = follow scene; "mute" = completely silent
  masterVolume: number; // 0..1
  fadeEnabled: boolean;
  muted: boolean;
  consentGranted: boolean;
  promptDismissed: boolean;
}

export interface AudioUsageRef {
  kind: "building" | "scene" | "preference";
  label: string;
}

export interface AudioCategoryMeta {
  id: AudioCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export const AUDIO_CATEGORIES: AudioCategoryMeta[] = [
  {
    id: "chanting",
    label: "诵经声",
    shortLabel: "诵经",
    description: "空灵、悠远、轻柔的寺院日常诵经音频",
  },
  {
    id: "nature",
    label: "自然声",
    shortLabel: "自然",
    description: "雨声、屋檐滴水、风声松涛、鸟鸣虫鸣与溪流",
  },
  {
    id: "meditation",
    label: "冥想音乐",
    shortLabel: "冥想",
    description: "空灵泛音、钵音与舒缓静修背景音乐",
  },
  {
    id: "ritual",
    label: "法器氛围",
    shortLabel: "法器",
    description: "木鱼、钟声、磬声与寺院环境氛围",
  },
];

export const AUDIO_SCENE_RULES: Array<{ id: AudioSceneRule; label: string }> = [
  { id: "temple-daily", label: "寺院日常" },
  { id: "courtyard", label: "室外庭院" },
  { id: "hall-interior", label: "殿堂内院" },
  { id: "retreat-group", label: "静修禅堂" },
  { id: "retreat-solo", label: "静修精舍" },
];

export const AUDIO_BUILDING_OPTIONS: Array<{ id: string; label: string }> = [
  { id: "#01", label: "山门殿" },
  { id: "#02", label: "天王殿" },
  { id: "#03", label: "大雄宝殿" },
  { id: "#04", label: "观音殿" },
  { id: "#05W", label: "文殊殿" },
  { id: "#05", label: "地藏殿" },
  { id: "#09", label: "普贤殿" },
  { id: "#13", label: "延寿客堂" },
  { id: "#15", label: "祖堂" },
  { id: "#16", label: "五观堂" },
  { id: "#17", label: "云水僧寮" },
  { id: "#19", label: "藏经阁" },
  { id: "#20", label: "方丈禅院" },
  { id: "#21", label: "戒堂" },
  { id: "#23", label: "莲池水榭" },
  { id: "#28M", label: "静修禅堂" },
  { id: "#28S*", label: "静修精舍（全部）" },
  { id: "#35", label: "莲苑茶寮" },
];

export const ACCEPTED_AUDIO_EXTENSIONS = [".mp3", ".wav", ".aac", ".ogg", ".m4a"];
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
