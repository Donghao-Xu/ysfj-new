import type { TempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureTypes";
import { SHANMEN_V7_SPEC } from "@/aiTempleLab/architecture/templeArchitectureRules";
import { findV74BuildingById } from "@/v74Temple/v74BaselineData";

/**
 * #01 恢弘重檐歇山大山门（三开间三门并立，面宽 26.0m × 进深 7.6m × 通高 14.56m）
 * 由 v82ShanmenBuilder 构建细部三门腰阁重檐建筑群。
 */
export function buildV74ShanmenSpec(): TempleBuildingSpec {
  const rec = findV74BuildingById("#01");
  return {
    id: "v74-01-shanmen",
    name: "山门 · 云上梵境",
    role: "side-hall",
    plaqueInscription: "shanmen",
    anchorPosition: [rec.anchor[0], rec.stylobate.height, rec.anchor[2]],
    anchorRotationYDeg: rec.rotYDeg,
    spanWidth: 26.0,
    spanDepth: 7.6,
    bayWidths: [7.6, 10.8, 7.6],
    bayDepths: [3.8, 3.8],
    porchDepth: 0,
    stylobateHeight: 0,
    wallThickness: 0.48,
    floorThickness: 0.08,
    columnRadiusBase: 0.26,
    columnTopRatio: 0.89,
    columnPlinthHeight: 0.24,
    eaveHeight: 5.55,
    ridgeHeight: 8.6,
    roofStyle: "xieshan",
    eaveOverhang: 1.75,
    juzheSag: 0.32,
    feiyanLift: 0.48,
    tilePitchMeters: 0.34,
    dougong: {
      enabled: true,
      style: "double-ang",
      tierHeight: 0.48,
      interColumnSpacing: 1.5,
      includeCornerSets: true,
      scale: 1.08,
    },
    doorways: [
      {
        id: "sm-south-center",
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: 4.8,
        clearHeight: 4.6,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "sm-south-west",
        face: "+Z",
        offsetAlongWall: -7.9,
        clearWidth: 3.0,
        clearHeight: 3.85,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "sm-south-east",
        face: "+Z",
        offsetAlongWall: 7.9,
        clearWidth: 3.0,
        clearHeight: 3.85,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "sm-north-center",
        face: "-Z",
        offsetAlongWall: 0,
        clearWidth: 4.8,
        clearHeight: 4.6,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "sm-north-west",
        face: "-Z",
        offsetAlongWall: -7.9,
        clearWidth: 3.0,
        clearHeight: 3.85,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "sm-north-east",
        face: "-Z",
        offsetAlongWall: 7.9,
        clearWidth: 3.0,
        clearHeight: 3.85,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: false,
        hasPlaque: false,
      },
    ],
    windows: [],
    stairs: [],
    interior: {
      clearWidth: 25.0,
      clearDepth: 6.7,
      clearHeight: 5.3,
      floorTopOffsetY: 0.02,
      exposedTrusses: true,
      trussBayCount: 3,
    },
    interiorColumns: [
      [-4.8, 0],
      [4.8, 0],
    ],
  };
}

/**
 * #02 天王殿主体建筑参数（V8.2：16.4m×10.2m，bayWidths=[4.20, 8.00, 4.20]，金柱 X=±4.00m）
 * 台基与南北双向台阶由 v74BuildingBuilder 独立构建以避免单向背栏遮挡北门出口。
 */
export function buildV74TianwangBodySpec(): TempleBuildingSpec {
  const rec = findV74BuildingById("#02");
  return {
    id: "v74-02-tianwang",
    name: "天王殿 · 弥勒韦驮正殿",
    role: "side-hall",
    plaqueInscription: "shanmen",
    anchorPosition: [rec.anchor[0], rec.stylobate.height, rec.anchor[2]],
    anchorRotationYDeg: rec.rotYDeg,
    spanWidth: 18.8,
    spanDepth: 11.2,
    bayWidths: [5.4, 8.0, 5.4],
    bayDepths: [5.6, 5.6],
    porchDepth: 0,
    stylobateHeight: 0,
    wallThickness: 0.38,
    floorThickness: 0.08,
    columnRadiusBase: 0.19,
    columnTopRatio: 0.89,
    columnPlinthHeight: 0.22,
    eaveHeight: 5.05,
    ridgeHeight: 8.6,
    roofStyle: "xieshan",
    eaveOverhang: 1.4,
    juzheSag: 0.3,
    feiyanLift: 0.42,
    tilePitchMeters: 0.33,
    dougong: {
      enabled: true,
      style: "single-tie",
      tierHeight: 0.4,
      interColumnSpacing: 1.45,
      includeCornerSets: true,
      scale: 0.96,
    },
    doorways: [
      {
        id: "tw-south-center",
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: 3.8,
        clearHeight: 3.55,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: true,
        hasPlaque: true,
      },
      {
        id: "tw-south-west",
        face: "+Z",
        offsetAlongWall: -6.8,
        clearWidth: 1.9,
        clearHeight: 3.0,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: false,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "tw-south-east",
        face: "+Z",
        offsetAlongWall: 6.8,
        clearWidth: 1.9,
        clearHeight: 3.0,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: false,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "tw-north-center",
        face: "-Z",
        offsetAlongWall: 0,
        clearWidth: 3.8,
        clearHeight: 3.55,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: true,
        hasPlaque: false,
      },
      {
        id: "tw-north-west",
        face: "-Z",
        offsetAlongWall: -6.8,
        clearWidth: 1.9,
        clearHeight: 3.0,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: false,
        hasStonePillows: false,
        hasPlaque: false,
      },
      {
        id: "tw-north-east",
        face: "-Z",
        offsetAlongWall: 6.8,
        clearWidth: 1.9,
        clearHeight: 3.0,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: false,
        hasStonePillows: false,
        hasPlaque: false,
      },
    ],
    windows: [
      {
        id: "tw-win-w1",
        face: "-X",
        offsetAlongWall: -2.8,
        sillElevation: 1.35,
        width: 1.56,
        height: 1.65,
        cols: 4,
        rows: 4,
      },
      {
        id: "tw-win-w2",
        face: "-X",
        offsetAlongWall: 2.8,
        sillElevation: 1.35,
        width: 1.56,
        height: 1.65,
        cols: 4,
        rows: 4,
      },
      {
        id: "tw-win-e1",
        face: "+X",
        offsetAlongWall: -2.8,
        sillElevation: 1.35,
        width: 1.56,
        height: 1.65,
        cols: 4,
        rows: 4,
      },
      {
        id: "tw-win-e2",
        face: "+X",
        offsetAlongWall: 2.8,
        sillElevation: 1.35,
        width: 1.56,
        height: 1.65,
        cols: 4,
        rows: 4,
      },
    ],
    stairs: [],
    interior: {
      clearWidth: 18.4,
      clearDepth: 10.8,
      clearHeight: 4.85,
      floorTopOffsetY: 0.02,
      exposedTrusses: true,
      trussBayCount: 3,
    },
    interiorColumns: [
      [-4.0, 0],
      [4.0, 0],
    ],
  };
}

/**
 * #05 地藏殿独立参数预设（[-22.8, 0, -14.5], rotY=+90°，11.8m×8.2m 阔朗三开间）
 */
export function buildV74DizangHallSpec(): TempleBuildingSpec {
  const rec = findV74BuildingById("#05");
  return {
    id: "v74-05-dizang-hall",
    name: "地藏殿 · 单檐歇山三开间",
    role: "guanyin-hall",
    plaqueInscription: "shanmen",
    stylobateLabel: "地藏殿花岗岩台基",
    interiorFloorLabel: "地藏殿内殿金砖地面",
    anchorPosition: [...rec.anchor],
    anchorRotationYDeg: rec.rotYDeg,
    spanWidth: 12.6,
    spanDepth: 9.6,
    bayWidths: [3.7, 5.2, 3.7],
    bayDepths: [4.8, 4.8],
    porchDepth: 1.4,
    porchFace: "+Z",
    stylobateHeight: 0.42,
    stylobateApronFront: 2.3,
    stylobateApronSide: 1.3,
    stylobateApronBack: 0.7,
    wallThickness: 0.36,
    floorThickness: 0.08,
    columnRadiusBase: 0.185,
    columnTopRatio: 0.9,
    columnPlinthHeight: 0.22,
    eaveHeight: 4.45,
    ridgeHeight: 7.45,
    roofStyle: "xieshan",
    eaveOverhang: 1.3,
    juzheSag: 0.28,
    feiyanLift: 0.38,
    tilePitchMeters: 0.32,
    dougong: {
      enabled: true,
      style: "single-tie",
      tierHeight: 0.38,
      interColumnSpacing: 1.4,
      includeCornerSets: true,
      scale: 0.92,
    },
    doorways: [
      {
        id: "dizang-hall-center-door",
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: 3.0,
        clearHeight: 3.2,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: true,
        hasPlaque: true,
      },
    ],
    windows: [
      {
        id: "dizang-win-left",
        face: "+Z",
        offsetAlongWall: -4.45,
        sillElevation: 1.28,
        width: 1.56,
        height: 1.68,
        cols: 4,
        rows: 4,
      },
      {
        id: "dizang-win-right",
        face: "+Z",
        offsetAlongWall: 4.45,
        sillElevation: 1.28,
        width: 1.56,
        height: 1.68,
        cols: 4,
        rows: 4,
      },
      {
        id: "dizang-side-w1",
        face: "-X",
        offsetAlongWall: -2.4,
        sillElevation: 1.28,
        width: 1.4,
        height: 1.55,
        cols: 3,
        rows: 4,
      },
      {
        id: "dizang-side-w2",
        face: "-X",
        offsetAlongWall: 2.4,
        sillElevation: 1.28,
        width: 1.4,
        height: 1.55,
        cols: 3,
        rows: 4,
      },
      {
        id: "dizang-side-e1",
        face: "+X",
        offsetAlongWall: -2.4,
        sillElevation: 1.28,
        width: 1.4,
        height: 1.55,
        cols: 3,
        rows: 4,
      },
      {
        id: "dizang-side-e2",
        face: "+X",
        offsetAlongWall: 2.4,
        sillElevation: 1.28,
        width: 1.4,
        height: 1.55,
        cols: 3,
        rows: 4,
      },
    ],
    stairs: [
      {
        id: "dizang-front-stairs",
        face: "+Z",
        offsetAlongWall: 0,
        width: 3.8,
        stepCount: 3,
        totalRise: 0.42,
        totalRun: 1.26,
        hasCheekWalls: true,
      },
    ],
    interior: {
      clearWidth: 12.2,
      clearDepth: 9.2,
      clearHeight: 4.35,
      floorTopOffsetY: 0.02,
      exposedTrusses: true,
      trussBayCount: 3,
    },
    interiorColumns: [
      [-3.2, 0],
      [3.2, 0],
    ],
  };
}

export type V74WingHallId =
  | "#06"
  | "#07"
  | "#08"
  | "#13"
  | "#14"
  | "#15"
  | "#16"
  | "#17"
  | "#21"
  | "#22"
  | "#23";

export type V74WingHallOptions = {
  roofStyle: "xieshan" | "xuanshan" | "yingshan";
  doorClearWidth: number;
  doorClearHeight: number;
  porchDepth: number;
  stairWidth: number;
  stairSteps: number;
  stairRun: number;
  eaveHeight: number;
};

export const V74_WING_HALL_OPTIONS: Record<V74WingHallId, V74WingHallOptions> = {
  "#06": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 2.9, porchDepth: 1.2, stairWidth: 3.0, stairSteps: 3, stairRun: 1.05, eaveHeight: 4.0 },
  "#07": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 2.9, porchDepth: 1.2, stairWidth: 3.0, stairSteps: 3, stairRun: 1.05, eaveHeight: 4.0 },
  "#08": { roofStyle: "xieshan", doorClearWidth: 2.8, doorClearHeight: 3.1, porchDepth: 1.35, stairWidth: 3.2, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.25 },
  "#13": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 3.0, porchDepth: 1.35, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.1 },
  "#14": { roofStyle: "yingshan", doorClearWidth: 2.8, doorClearHeight: 3.0, porchDepth: 1.35, stairWidth: 3.2, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.15 },
  "#15": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 3.0, porchDepth: 1.35, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.1 },
  "#16": { roofStyle: "xieshan", doorClearWidth: 2.8, doorClearHeight: 3.1, porchDepth: 1.35, stairWidth: 3.2, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.25 },
  "#17": { roofStyle: "yingshan", doorClearWidth: 2.6, doorClearHeight: 2.95, porchDepth: 1.25, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.05 },
  "#21": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 3.05, porchDepth: 1.35, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.2 },
  "#22": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 3.05, porchDepth: 1.35, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 4.2 },
  "#23": { roofStyle: "xuanshan", doorClearWidth: 2.6, doorClearHeight: 2.85, porchDepth: 1.0, stairWidth: 2.8, stairSteps: 2, stairRun: 0.8, eaveHeight: 3.6 },
};

/**
 * 通用V7.4可进殿堂参数化构造器（用于 #06,#07,#08,#13,#14,#15,#16,#17,#21,#22,#23）
 */
export function buildV74WingHallSpec(
  buildingId: V74WingHallId,
  options: V74WingHallOptions = V74_WING_HALL_OPTIONS[buildingId],
): TempleBuildingSpec {
  const rec = findV74BuildingById(buildingId);
  const w = rec.bodySize.width;
  const d = rec.bodySize.depth;
  const sideBay = Number(((w - (options.doorClearWidth + 1.0)) * 0.5).toFixed(3));
  const centerBay = Number((w - sideBay * 2).toFixed(3));
  const winOffset = Number((sideBay * 0.5 + centerBay * 0.5).toFixed(3));
  const winW = Math.max(0.85, Math.min(1.42, sideBay - 0.65));

  const jinzhuX = Number(Math.min(w * 0.5 - 2.2, Math.max(3.0, centerBay * 0.5 + 0.95)).toFixed(2));
  const useJinzhu = w >= 11.2 && buildingId !== "#13" && buildingId !== "#14";

  return {
    id: `v74-${buildingId.replace("#", "")}`,
    name: rec.name,
    role: "guanyin-hall",
    plaqueInscription: "shanmen",
    stylobateLabel: `${rec.name}台基`,
    interiorFloorLabel: `${rec.name}内殿地面`,
    anchorPosition: [...rec.anchor],
    anchorRotationYDeg: rec.rotYDeg,
    spanWidth: w,
    spanDepth: d,
    bayWidths: [sideBay, centerBay, sideBay],
    bayDepths: [Number((d * 0.5).toFixed(3)), Number((d * 0.5).toFixed(3))],
    porchDepth: options.porchDepth,
    porchFace: "+Z",
    stylobateHeight: rec.stylobate.height,
    stylobateApronFront: rec.stylobate.apronFront,
    stylobateApronSide: rec.stylobate.apronSide,
    stylobateApronBack: rec.stylobate.apronBack,
    wallThickness: 0.34,
    floorThickness: 0.08,
    columnRadiusBase: 0.17,
    columnTopRatio: 0.9,
    columnPlinthHeight: 0.2,
    eaveHeight: options.eaveHeight,
    ridgeHeight: rec.bodySize.height,
    roofStyle: options.roofStyle,
    eaveOverhang: w > 9.5 ? 1.1 : 0.9,
    juzheSag: 0.26,
    feiyanLift: options.roofStyle === "xieshan" ? 0.36 : 0.24,
    tilePitchMeters: 0.32,
    dougong: {
      enabled: true,
      style: "single-tie",
      tierHeight: 0.34,
      interColumnSpacing: 1.45,
      includeCornerSets: options.roofStyle === "xieshan",
      scale: 0.86,
    },
    doorways: [
      {
        id: `${buildingId}-front-door`,
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: options.doorClearWidth,
        clearHeight: options.doorClearHeight,
        thresholdHeight: buildingId === "#23" ? 0.0 : 0.02,
        hasOpenLeaves: buildingId !== "#23",
        hasGiltStuds: buildingId === "#08" || buildingId === "#16",
        hasStonePillows: true,
        hasPlaque: true,
      },
    ],
    windows:
      w >= 8.5
        ? [
            {
              id: `${buildingId}-win-l`,
              face: "+Z",
              offsetAlongWall: -winOffset,
              sillElevation: 1.18,
              width: winW,
              height: 1.48,
              cols: 4,
              rows: 4,
            },
            {
              id: `${buildingId}-win-r`,
              face: "+Z",
              offsetAlongWall: winOffset,
              sillElevation: 1.18,
              width: winW,
              height: 1.48,
              cols: 4,
              rows: 4,
            },
          ]
        : [],
    stairs: [
      {
        id: `${buildingId}-stairs`,
        face: "+Z",
        offsetAlongWall: 0,
        width: options.stairWidth,
        stepCount: options.stairSteps,
        totalRise: rec.stylobate.height,
        totalRun: options.stairRun,
        hasCheekWalls: true,
      },
    ],
    interior: {
      clearWidth: Number((w - 0.38).toFixed(2)),
      clearDepth: Number((d - 0.38).toFixed(2)),
      clearHeight: Number((options.eaveHeight - 0.1).toFixed(2)),
      floorTopOffsetY: 0.02,
      exposedTrusses: true,
      trussBayCount: 3,
    },
    interiorColumns: useJinzhu ? [[-jinzhuX, 0], [jinzhuX, 0]] : [],
  };
}

/**
 * #20 藏经阁（法堂重楼 · Y=+1.20m 台地重檐歇山两层法堂经阁 · V8.2 扩建至 16.2m×9.6m）
 */
export function buildV74UpperLibrarySpec(): TempleBuildingSpec {
  const rec = findV74BuildingById("#20");
  return {
    id: "v74-20-sutra-library",
    name: "藏经阁 · 法堂重楼",
    role: "main-hall",
    plaqueInscription: "main-hall",
    stylobateLabel: "藏经阁花岗岩台基",
    interiorFloorLabel: "藏经阁一层法堂金砖地面",
    anchorPosition: [...rec.anchor],
    anchorRotationYDeg: rec.rotYDeg,
    spanWidth: 17.0,
    spanDepth: 11.0,
    bayWidths: [2.5, 3.1, 5.8, 3.1, 2.5],
    bayDepths: [5.5, 5.5],
    porchDepth: 1.2,
    porchFace: "+Z",
    stylobateHeight: 0.45,
    stylobateApronFront: 1.5,
    stylobateApronSide: 0.9,
    stylobateApronBack: 0.8,
    wallThickness: 0.38,
    floorThickness: 0.08,
    columnRadiusBase: 0.22,
    columnTopRatio: 0.89,
    columnPlinthHeight: 0.22,
    eaveHeight: 5.1,
    ridgeHeight: 12.0,
    roofStyle: "xieshan",
    eaveOverhang: 1.5,
    juzheSag: 0.3,
    feiyanLift: 0.48,
    tilePitchMeters: 0.34,
    doubleEave: {
      lowerEaveHeight: 5.0,
      lowerOverhang: 1.5,
      lowerDropHeight: 0.95,
      lowerFeiyanLift: 0.38,
      waistHeight: 2.25,
      waistInset: 1.2,
    },
    dougong: {
      enabled: true,
      style: "double-ang",
      tierHeight: 0.44,
      interColumnSpacing: 1.45,
      includeCornerSets: true,
      scale: 0.98,
    },
    doorways: [
      {
        id: "library-south-door",
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: 3.6,
        clearHeight: 3.5,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: true,
        hasPlaque: true,
      },
    ],
    windows: [
      {
        id: "library-win-w",
        face: "+Z",
        offsetAlongWall: -4.25,
        sillElevation: 1.38,
        width: 1.55,
        height: 1.72,
        cols: 4,
        rows: 4,
      },
      {
        id: "library-win-e",
        face: "+Z",
        offsetAlongWall: 4.25,
        sillElevation: 1.38,
        width: 1.55,
        height: 1.72,
        cols: 4,
        rows: 4,
      },
      {
        id: "library-side-w1",
        face: "-X",
        offsetAlongWall: -2.4,
        sillElevation: 1.38,
        width: 1.25,
        height: 1.7,
        cols: 3,
        rows: 4,
      },
      {
        id: "library-side-w2",
        face: "-X",
        offsetAlongWall: 2.4,
        sillElevation: 1.38,
        width: 1.25,
        height: 1.7,
        cols: 3,
        rows: 4,
      },
      {
        id: "library-side-e1",
        face: "+X",
        offsetAlongWall: -2.4,
        sillElevation: 1.38,
        width: 1.25,
        height: 1.7,
        cols: 3,
        rows: 4,
      },
      {
        id: "library-side-e2",
        face: "+X",
        offsetAlongWall: 2.4,
        sillElevation: 1.38,
        width: 1.25,
        height: 1.7,
        cols: 3,
        rows: 4,
      },
    ],
    stairs: [
      {
        id: "library-front-stairs",
        face: "+Z",
        offsetAlongWall: 0,
        width: 4.2,
        stepCount: 3,
        totalRise: 0.45,
        totalRun: 1.26,
        hasCheekWalls: true,
      },
    ],
    interior: {
      clearWidth: 16.6,
      clearDepth: 10.6,
      clearHeight: 4.95,
      floorTopOffsetY: 0.02,
      exposedTrusses: true,
      trussBayCount: 4,
    },
  };
}
