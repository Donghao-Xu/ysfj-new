export type V80AudioSlotCategory = "weather" | "nature" | "ritual" | "meditation";

export type V80AudioSlotSpec = {
  id: string;
  category: V80AudioSlotCategory;
  label: string;
  baseNames: readonly string[];
  loop: boolean;
  spec: string;
  licenseRequirement: string;
};

export type V80AudioManifestSlot = {
  id: string;
  category: V80AudioSlotCategory;
  label: string;
  expectedFiles: string[];
  resolvedUrl: string | null;
  available: boolean;
  loop: boolean;
  spec: string;
  licenseRequirement: string;
  statusLabel: "已接入真实录音" | "需要用户提供录音";
};

export type V80AudioManifestResponse = {
  ok: boolean;
  directory: string;
  availableCount: number;
  totalSlots: number;
  tracks: V80AudioManifestSlot[];
  timestamp: number;
};

export const V80_AUDIO_CATEGORY_LABELS: Record<V80AudioSlotCategory, string> = {
  weather: "气象环境声",
  nature: "山林自然声",
  ritual: "法器与钟声",
  meditation: "静修禅乐",
};

export const V80_AUDIO_SLOT_REGISTRY: readonly V80AudioSlotSpec[] = [
  // Weather
  {
    id: "rain-light",
    category: "weather",
    label: "细雨沥林（轻雨循环）",
    baseNames: ["rain-light", "light-rain"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 无缝循环实录",
    licenseRequirement: "需真实户外雨声录音（CC0 / 自录）",
  },
  {
    id: "rain-heavy",
    category: "weather",
    label: "山寺暴雨（中/大雨循环）",
    baseNames: ["rain-heavy", "heavy-rain"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 无缝循环实录",
    licenseRequirement: "需真实户外大雨录音（CC0 / 自录）",
  },
  {
    id: "rain-eaves",
    category: "weather",
    label: "古建檐下滴水",
    baseNames: ["rain-eaves", "eaves-drip"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 瓦檐滴水实录",
    licenseRequirement: "需真实屋檐滴水录音（CC0 / 自录）",
  },
  {
    id: "thunder-roll",
    category: "weather",
    label: "远山自然雷鸣（按距延迟）",
    baseNames: ["thunder-roll", "thunder"],
    loop: false,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 单次雷声实录",
    licenseRequirement: "需真实雷声录音（CC0 / 自录）",
  },
  {
    id: "wind-mountain",
    category: "weather",
    label: "山谷林风",
    baseNames: ["wind-mountain", "mountain-wind"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 谷风循环实录",
    licenseRequirement: "需真实山风录音（CC0 / 自录）",
  },
  {
    id: "wind-summit",
    category: "weather",
    label: "云海绝顶高空风声",
    baseNames: ["wind-summit", "summit-wind"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 高山风声实录",
    licenseRequirement: "需真实高山风声录音（CC0 / 自录）",
  },
  // Nature
  {
    id: "nature-birds-day",
    category: "nature",
    label: "山寺晨鸟清啼",
    baseNames: ["nature-birds-day", "forest-birds"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 林间鸟鸣实录",
    licenseRequirement: "需真实林鸟录音（CC0 / 自录）",
  },
  {
    id: "nature-insects-night",
    category: "nature",
    label: "夏秋夜林虫鸣",
    baseNames: ["nature-insects-night", "night-cicada"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 夜虫蝉鸣实录",
    licenseRequirement: "需真实夜虫鸣录音（CC0 / 自录）",
  },
  {
    id: "nature-pine",
    category: "nature",
    label: "苍松林涛",
    baseNames: ["nature-pine", "pine-wind"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 松涛实录",
    licenseRequirement: "需真实松风录音（CC0 / 自录）",
  },
  {
    id: "nature-bamboo",
    category: "nature",
    label: "东林竹叶沙沙",
    baseNames: ["nature-bamboo", "bamboo-rustle"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 竹风叶声实录",
    licenseRequirement: "需真实竹林风声录音（CC0 / 自录）",
  },
  {
    id: "nature-water-stream",
    category: "nature",
    label: "莲池流水清音",
    baseNames: ["nature-water-stream", "lotus-stream"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 溪水池水实录",
    licenseRequirement: "需真实水声录音（CC0 / 自录）",
  },
  // Ritual
  {
    id: "bell-near",
    category: "ritual",
    label: "东钟楼近距大钟",
    baseNames: ["bell-near", "temple-bell-near"],
    loop: false,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 近距梵钟撞击实录",
    licenseRequirement: "需真实青铜寺院大钟近距录音",
  },
  {
    id: "bell-mid",
    category: "ritual",
    label: "寺院中距钟声回响",
    baseNames: ["bell-mid", "temple-bell-mid"],
    loop: false,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 中距梵钟余韵实录",
    licenseRequirement: "需真实寺院钟声中距录音",
  },
  {
    id: "bell-far",
    category: "ritual",
    label: "远山悠远暮钟",
    baseNames: ["bell-far", "temple-bell-far"],
    loop: false,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 远距山谷钟声实录",
    licenseRequirement: "需真实远距离钟声回响录音",
  },
  {
    id: "woodfish-hit",
    category: "ritual",
    label: "实木木鱼 · 真实敲击单音",
    baseNames: ["woodfish-strike", "woodfish"],
    loop: false,
    spec: "44.1/48kHz Mono/Stereo MP3/OGG/WAV 短促敲击实录",
    licenseRequirement: "需真实木鱼单音敲击录音",
  },
  // Meditation music
  {
    id: "singing-bowl",
    category: "meditation",
    label: "云山颂钵 · 古寺禅音",
    baseNames: ["singing-bowl", "meditation-bowl"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 循环淡入淡出实录",
    licenseRequirement: "需真实铜钵/古琴禅修录音",
  },
  {
    id: "mountain-breeze",
    category: "meditation",
    label: "松风山泉 · 止观自然",
    baseNames: ["mountain-breeze", "forest-stream"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 自然声景循环实录",
    licenseRequirement: "需真实自然声景录音",
  },
  {
    id: "night-chant-drone",
    category: "meditation",
    label: "暮钟梵唱 · 沉心禅韵",
    baseNames: ["night-chant", "evening-bell"],
    loop: true,
    spec: "44.1/48kHz Stereo MP3/OGG/WAV 梵呗禅韵实录",
    licenseRequirement: "需真实寺院梵呗录音",
  },
];
