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
  | "winter-howling-wind"
  | "thunder-rain"
  | "birds-stream"
  | "night-quiet"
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

export type AudioMajorSceneId =
  | "entrance-courtyard"
  | "hall-tianwang"
  | "hall-mahavira"
  | "hall-dizang"
  | "hall-guanyin"
  | "hall-wenshu"
  | "hall-puxian"
  | "cloud-path"
  | "summit-deck"
  | "retreat-zone";

export interface AudioMajorSceneMeta {
  id: AudioMajorSceneId;
  label: string;
  description: string;
  defaultTrackId: string;
}

export const AUDIO_MAJOR_SCENES: AudioMajorSceneMeta[] = [
  {
    id: "entrance-courtyard",
    label: "寺庙入口及整个大院",
    description: "含南麓牌坊、山门殿、灵签案、祈愿亭、钟楼、法堂、藏经阁、塔林、莲池水榭、茶寮、五观院、后山门与功德林",
    defaultTrackId: "builtin-courtyard-ambience",
  },
  {
    id: "hall-tianwang",
    label: "天王殿",
    description: "天王殿及殿内区域",
    defaultTrackId: "builtin-woodfish-bell",
  },
  {
    id: "hall-mahavira",
    label: "大雄宝殿",
    description: "大雄宝殿及殿内礼佛区域",
    defaultTrackId: "builtin-chant-soft",
  },
  {
    id: "hall-dizang",
    label: "地藏殿",
    description: "地藏殿及殿内区域",
    defaultTrackId: "builtin-chant-soft",
  },
  {
    id: "hall-guanyin",
    label: "观音殿",
    description: "观音殿及殿内区域",
    defaultTrackId: "builtin-chant-soft",
  },
  {
    id: "hall-wenshu",
    label: "文殊殿",
    description: "文殊殿及殿内区域",
    defaultTrackId: "builtin-ethereal-meditation",
  },
  {
    id: "hall-puxian",
    label: "普贤殿",
    description: "普贤殿及殿内区域",
    defaultTrackId: "builtin-ethereal-meditation",
  },
  {
    id: "cloud-path",
    label: "通天云径",
    description: "通往山顶观景台的云径石阶",
    defaultTrackId: "builtin-birds-stream",
  },
  {
    id: "summit-deck",
    label: "云海观景台",
    description: "山顶云海观景台与祈愿空间",
    defaultTrackId: "builtin-mountain-wind",
  },
  {
    id: "retreat-zone",
    label: "静修区",
    description: "含静修禅堂、静修精舍、崖壁僧房与个人静修房间",
    defaultTrackId: "builtin-rain-eaves",
  },
];

export type SceneTrackBindings = Record<AudioMajorSceneId, string | null>;

export type TempleSfxId = "woodfish" | "bell" | "drum";

export interface TempleSfxConfig {
  id: TempleSfxId;
  label: string;
  description: string;
  sourceType: "builtin" | "uploaded" | "url";
  blobKey?: string;
  audioUrl?: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  volume: number; // 0..1
  updatedAt: number;
}

export type TempleSfxMap = Record<TempleSfxId, TempleSfxConfig>;

export const TEMPLE_SFX_META: Array<{
  id: TempleSfxId;
  label: string;
  description: string;
  defaultVolume: number;
}> = [
  {
    id: "woodfish",
    label: "木鱼声",
    description: "静修与课诵时叩击木鱼的清脆空灵音效",
    defaultVolume: 0.72,
  },
  {
    id: "bell",
    label: "钟声",
    description: "钟楼撞响古铜大钟的浑厚悠远余韵",
    defaultVolume: 0.78,
  },
  {
    id: "drum",
    label: "鼓声",
    description: "鼓楼击响暮鼓的沉稳庄严震响",
    defaultVolume: 0.8,
  },
];

export type WeatherAudioGroupId =
  | "clear"
  | "overcast"
  | "rain"
  | "thunderstorm"
  | "snow"
  | "windy"
  | "fog";

export interface WeatherAudioGroupMeta {
  id: WeatherAudioGroupId;
  label: string;
  description: string;
  defaultTrackId: string | null; // null = follow current time/location
}

export const WEATHER_AUDIO_GROUPS: WeatherAudioGroupMeta[] = [
  {
    id: "clear",
    label: "晴朗 / 少云",
    description: "晴朗、少云、雨后初晴时的背景音乐（默认跟随当前时段/地点）",
    defaultTrackId: null,
  },
  {
    id: "overcast",
    label: "阴天",
    description: "云层厚重阴天时的背景音乐（默认跟随当前时段/地点）",
    defaultTrackId: null,
  },
  {
    id: "rain",
    label: "雨天",
    description: "小雨、中雨、大雨时自动切换为雨声背景音",
    defaultTrackId: "builtin-rain-eaves",
  },
  {
    id: "thunderstorm",
    label: "雷雨天",
    description: "雷雨交加时自动切换为滂沱骤雨与远雷声",
    defaultTrackId: "builtin-thunder-rain",
  },
  {
    id: "snow",
    label: "下雪天",
    description: "小雪、中雪、大雪时自动切换为冬天寒风凛冽声",
    defaultTrackId: "builtin-winter-wind",
  },
  {
    id: "windy",
    label: "大风天",
    description: "山风呼啸时自动切换为山间风声与松涛声",
    defaultTrackId: "builtin-mountain-wind",
  },
  {
    id: "fog",
    label: "山雾天",
    description: "大雾弥漫时的背景音（默认跟随当前时段/地点）",
    defaultTrackId: null,
  },
];

export interface WeatherAudioConfig {
  enabled: boolean;
  bindings: Record<WeatherAudioGroupId, string | null>; // null = follow time/location, "mute" = silent
}

export type TimeAudioSlotId = "dawn" | "day" | "dusk" | "night";

export interface TimeAudioSlotMeta {
  id: TimeAudioSlotId;
  label: string;
  description: string;
  defaultTrackId: string | null; // null = follow current location
}

export const TIME_AUDIO_SLOTS: TimeAudioSlotMeta[] = [
  {
    id: "dawn",
    label: "清晨",
    description: "日出前后与清晨微曦时段，默认播放晨鸟清鸣与溪流声",
    defaultTrackId: "builtin-birds-stream",
  },
  {
    id: "day",
    label: "白天",
    description: "上午、正午与午后朗照时段（默认跟随各处地点背景音乐）",
    defaultTrackId: null,
  },
  {
    id: "dusk",
    label: "黄昏",
    description: "日落前后与傍晚暮霞时段，默认播放暮钟与轻柔木鱼声",
    defaultTrackId: "builtin-woodfish-bell",
  },
  {
    id: "night",
    label: "夜晚",
    description: "入夜至黎明前，默认切换为静夜虫鸣与古刹夜韵（无鸟鸣）",
    defaultTrackId: "builtin-night-quiet",
  },
];

export interface TimeAudioConfig {
  enabled: boolean;
  bindings: Record<TimeAudioSlotId, string | null>; // null = follow location, "mute" = silent
}

export interface AudioUsageRef {
  kind: "building" | "scene" | "major-scene" | "time-slot" | "weather-group" | "preference";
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

