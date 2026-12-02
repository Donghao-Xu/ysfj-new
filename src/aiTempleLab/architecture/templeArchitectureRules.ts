import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";
import type {
  DerivedDoorwayClearance,
  ParametricDimensionBreakdown,
  SpecValidationCheck,
  SpecValidationSummary,
  TempleBuildingSpec,
} from "@/aiTempleLab/architecture/templeArchitectureTypes";

/**
 * Qing-dynasty Juzhe (举折) sag curve function.
 * t ∈ [0, 1] where t = 0 is the main ridge and t = 1 is the eave tip.
 * Returns normalized vertical drop yDrop ∈ [0, 1] with steep upper pitch and gentle upward-flaring lower eave.
 */
export function evaluateJuzheDrop(t: number, sagFactor: number): number {
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
  const sag = Math.max(0.05, Math.min(0.45, sagFactor));
  // Smooth multi-purlin Qing slope: steeper near ridge, flatter near eave
  const linear = clamped;
  const curved = Math.pow(clamped, 1 + sag * 2.15);
  return linear * (1 - sag * 0.65) + curved * (sag * 0.65);
}

/**
 * Qing-dynasty corner Feiyan (飞檐起翘) upward sweep.
 * uNorm, vNorm ∈ [-1, 1] across roof footprint.
 * Returns extra Y lift near corners (strongest at roof corners, smooth 0 along centerline).
 */
export function evaluateFeiyanLift(
  xAbsNorm: number,
  zAbsNorm: number,
  liftMeters: number,
): number {
  if (liftMeters <= 0) return 0;
  const cx = Math.max(0, Math.min(1, xAbsNorm));
  const cz = Math.max(0, Math.min(1, zAbsNorm));
  // Corner sweep rises quadratically as both X and Z approach outer eave edges
  const radialCorner = Math.max(0, cx - 0.35) / 0.65;
  const zCorner = Math.max(0, cz - 0.32) / 0.68;
  const cornerProduct = Math.pow(radialCorner, 1.85) * Math.pow(zCorner, 1.35);
  // Also add gentle global eave tip flare along Z edges
  const eaveFlare = Math.pow(cz, 2.8) * 0.14;
  return liftMeters * (cornerProduct + eaveFlare);
}

export function deriveColumnAxes(span: number, bays: number[]): number[] {
  const half = span * 0.5;
  if (bays.length === 0) return [-half, half];
  const axes: number[] = [-half];
  let cur = -half;
  for (const b of bays) {
    cur += b;
    axes.push(Number(cur.toFixed(4)));
  }
  return axes;
}

/**
 * Derives full coordinated architectural dimension breakdown from a TempleBuildingSpec.
 */
export function deriveTempleParametricDimensions(
  spec: TempleBuildingSpec,
): ParametricDimensionBreakdown {
  const wallThickness = spec.wallThickness ?? 0.36;
  const floorThickness = spec.floorThickness ?? 0.08;
  const porchDepth = spec.porchDepth ?? 0;
  const roofHalfDepth =
    spec.doubleEave && spec.role === "main-hall"
      ? (spec.spanDepth + porchDepth) * 0.5 - spec.doubleEave.waistInset * 0.45 + spec.eaveOverhang * 0.85
      : (spec.spanDepth + porchDepth) * 0.5 + spec.eaveOverhang;
  const roofRise = Math.max(
    0.1,
    spec.ridgeHeight -
      (spec.doubleEave && spec.role === "main-hall"
        ? spec.doubleEave.lowerEaveHeight +
          spec.doubleEave.lowerDropHeight +
          spec.doubleEave.waistHeight
        : spec.eaveHeight),
  );
  const roofSlopeDeg = Number(
    ((Math.atan2(roofRise, Math.max(0.5, roofHalfDepth)) * 180) / Math.PI).toFixed(1),
  );
  const primaryDoor = spec.doorways[0];
  const primaryStair = spec.stairs[0];
  const stairCount = primaryStair?.stepCount ?? 0;
  const stairStepRise =
    primaryStair && stairCount > 0
      ? Number((primaryStair.totalRise / stairCount).toFixed(3))
      : 0;
  const stairStepRun =
    primaryStair && stairCount > 0
      ? Number((primaryStair.totalRun / stairCount).toFixed(3))
      : 0;

  return {
    spanWidth: spec.spanWidth,
    spanDepth: spec.spanDepth,
    porchDepth,
    stylobateHeight: spec.stylobateHeight,
    eaveHeight: spec.eaveHeight,
    ridgeHeight: spec.ridgeHeight,
    totalHeight: Number((spec.ridgeHeight + spec.stylobateHeight).toFixed(3)),
    wallThickness,
    floorThickness,
    columnDiameterBase: Number((spec.columnRadiusBase * 2).toFixed(3)),
    columnHeight: Number((spec.eaveHeight - spec.columnPlinthHeight - 0.16).toFixed(3)),
    eaveOverhang: spec.eaveOverhang,
    roofSlopeDeg,
    interiorClearWidth: spec.interior.clearWidth,
    interiorClearDepth: spec.interior.clearDepth,
    interiorClearHeight:
      spec.interior.clearHeight ?? Number((spec.eaveHeight - 0.16).toFixed(2)),
    doorwayWidth: primaryDoor?.clearWidth ?? 0,
    doorwayHeight: primaryDoor?.clearHeight ?? 0,
    stairCount,
    stairStepRise,
    stairStepRun,
  };
}

/**
 * Validates that a unified TempleBuildingSpec maintains strict spatial & structural coordination:
 * - Unobstructed doorways and stair-to-doorway alignment
 * - Climbable stair rises/treads and low thresholds
 * - Non-overlapping columns, windows, and doors
 * - Grounded plinths/stylobate and sufficient interior headroom
 */
export function validateTempleBuildingSpec(
  spec: TempleBuildingSpec,
): SpecValidationSummary {
  const warnings: string[] = [];
  const checks: SpecValidationCheck[] = [];
  const doorways: DerivedDoorwayClearance[] = [];
  const dimensions = deriveTempleParametricDimensions(spec);

  const baySumX = spec.bayWidths.reduce((s, v) => s + v, 0);
  const baySumZ = spec.bayDepths.reduce((s, v) => s + v, 0);
  const bayAligned =
    Math.abs(baySumX - spec.spanWidth) < 0.02 &&
    Math.abs(baySumZ - spec.spanDepth) < 0.02;
  if (!bayAligned) {
    warnings.push(
      `开间/进深模数之和与外框总跨度不一致 (${baySumX.toFixed(2)}/${spec.spanWidth}, ${baySumZ.toFixed(2)}/${spec.spanDepth})`,
    );
  }
  checks.push({
    id: "bay-grid-alignment",
    label: "柱网开间与进深模数对齐",
    passed: bayAligned,
    detail: `面阔 ${spec.spanWidth}m (${spec.bayWidths.join("+")}) · 进深 ${spec.spanDepth}m (${spec.bayDepths.join("+")})`,
  });

  const ratioValid = spec.columnTopRatio >= 0.78 && spec.columnTopRatio <= 0.98;
  if (!ratioValid) {
    warnings.push(
      `柱身收分比 ${spec.columnTopRatio} 超出清代常制区间 [0.78, 0.98]`,
    );
  }
  const roofValid = spec.eaveHeight < spec.ridgeHeight && dimensions.roofSlopeDeg >= 16 && dimensions.roofSlopeDeg <= 50;
  if (spec.eaveHeight >= spec.ridgeHeight) {
    warnings.push("屋脊高度必须高于檐口高度");
  } else if (dimensions.roofSlopeDeg < 16 || dimensions.roofSlopeDeg > 50) {
    warnings.push(`屋顶坡度 ${dimensions.roofSlopeDeg}° 偏离常规汉式建筑坡度区间 [16°, 50°]`);
  }
  checks.push({
    id: "proportion-and-roof",
    label: "柱身收分与举折坡度比例",
    passed: ratioValid && roofValid,
    detail: `檐高 ${spec.eaveHeight}m · 脊高 ${spec.ridgeHeight}m · 坡度 ${dimensions.roofSlopeDeg}° · 收分 ${spec.columnTopRatio}`,
  });

  const wallThickOk = dimensions.wallThickness >= 0.18 && dimensions.wallThickness <= 0.8;
  const floorThickOk = dimensions.floorThickness >= 0.04 && dimensions.floorThickness <= 0.5;
  const interiorHeightOk = dimensions.interiorClearHeight >= 2.6;
  if (!wallThickOk) warnings.push(`墙体厚度 ${dimensions.wallThickness}m 超出合理范围 [0.18, 0.80]`);
  if (!floorThickOk) warnings.push(`室内地面厚度 ${dimensions.floorThickness}m 超出合理范围 [0.04, 0.50]`);
  if (!interiorHeightOk) warnings.push(`室内净高 ${dimensions.interiorClearHeight}m 过低（建议 >= 2.6m）`);
  checks.push({
    id: "wall-floor-headroom",
    label: "墙厚、地台厚度与室内净高",
    passed: wallThickOk && floorThickOk && interiorHeightOk,
    detail: `墙厚 ${dimensions.wallThickness}m · 地厚 ${dimensions.floorThickness}m · 室内净高 ${dimensions.interiorClearHeight}m`,
  });

  const bayXs = deriveColumnAxes(spec.spanWidth, spec.bayWidths);
  const halfW = spec.spanWidth * 0.5;
  const halfD = spec.spanDepth * 0.5;
  const porchZ = spec.porchDepth ?? 0;

  let doorColClear = true;
  let doorHeadroomOk = true;

  for (const d of spec.doorways) {
    if (d.clearWidth < 1.35) {
      warnings.push(`门洞「${d.id}」净宽 ${d.clearWidth}m 偏窄（建议 >= 1.35m）`);
    }
    if (d.clearHeight > spec.eaveHeight - 0.16) {
      doorHeadroomOk = false;
      warnings.push(`门洞「${d.id}」净高 ${d.clearHeight}m 与檐枋冲突`);
    }
    if (d.thresholdHeight > 0.14) {
      warnings.push(`门洞「${d.id}」门槛高度 ${d.thresholdHeight}m 过高，可能影响连续跨步通行`);
    }

    // Check against columns on same wall plane
    const dMin = d.offsetAlongWall - d.clearWidth * 0.5;
    const dMax = d.offsetAlongWall + d.clearWidth * 0.5;
    if (d.face === "+Z" || d.face === "-Z") {
      const checkXs =
        spec.role === "main-hall" && d.face === "+Z"
          ? bayXs.filter((cx) => Math.abs(cx) > 0.01)
          : bayXs;
      for (const cx of checkXs) {
        if (cx + spec.columnRadiusBase > dMin + 0.02 && cx - spec.columnRadiusBase < dMax - 0.02) {
          doorColClear = false;
          warnings.push(`门洞「${d.id}」与柱轴 x=${cx}m 发生碰撞`);
        }
      }
    } else {
      const bayZs = deriveColumnAxes(spec.spanDepth, spec.bayDepths);
      for (const cz of bayZs) {
        if (cz + spec.columnRadiusBase > dMin + 0.02 && cz - spec.columnRadiusBase < dMax - 0.02) {
          doorColClear = false;
          warnings.push(`门洞「${d.id}」与柱轴 z=${cz}m 发生碰撞`);
        }
      }
    }

    const [ax, ay, az] = spec.anchorPosition;
    const lx =
      d.face === "+X" ? halfW : d.face === "-X" ? -halfW : d.offsetAlongWall;
    const lz =
      d.face === "+Z" ? halfD : d.face === "-Z" ? -halfD : d.offsetAlongWall;
    const yawRad = (spec.anchorRotationYDeg * Math.PI) / 180;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const wx = ax + lx * cosY + lz * sinY;
    const wz = az - lx * sinY + lz * cosY;

    doorways.push({
      id: d.id,
      worldCenter: [
        Number(wx.toFixed(3)),
        Number((ay + spec.stylobateHeight).toFixed(3)),
        Number(wz.toFixed(3)),
      ],
      clearWidth: d.clearWidth,
      clearHeight: d.clearHeight,
      passable: d.clearWidth >= 1.35 && d.thresholdHeight <= 0.14 && doorColClear && doorHeadroomOk,
    });
  }

  checks.push({
    id: "doorway-clearance",
    label: "门洞净宽净高与柱列无阻挡校验",
    passed: doorColClear && doorHeadroomOk && doorways.every((d) => d.passable),
    detail:
      doorways.length > 0
        ? doorways.map((d) => `${d.id}: ${d.clearWidth}×${d.clearHeight}m`).join("; ")
        : "无封闭门洞（开放亭阁）",
  });

  // Check window vs column / doorway overlap (covering both ±Z facades and ±X gable corner columns)
  let windowsClean = true;
  for (const w of spec.windows) {
    const wMin = w.offsetAlongWall - w.width * 0.5;
    const wMax = w.offsetAlongWall + w.width * 0.5;
    const wallCols = w.face === "+Z" || w.face === "-Z" ? bayXs : [-halfD, halfD];
    for (const cAxis of wallCols) {
      if (
        cAxis + spec.columnRadiusBase > wMin + 0.01 &&
        cAxis - spec.columnRadiusBase < wMax - 0.01
      ) {
        windowsClean = false;
        warnings.push(`窗棂「${w.id}」与立柱 ${cAxis}m 重叠`);
      }
    }
    for (const d of spec.doorways.filter((dr) => dr.face === w.face)) {
      const dMin = d.offsetAlongWall - d.clearWidth * 0.5 - 0.18;
      const dMax = d.offsetAlongWall + d.clearWidth * 0.5 + 0.18;
      if (wMax > dMin && wMin < dMax) {
        windowsClean = false;
        warnings.push(`窗棂「${w.id}」与门框「${d.id}」发生重叠`);
      }
    }
  }
  checks.push({
    id: "window-column-clearance",
    label: "窗洞与柱网/门框位置互不干涉",
    passed: windowsClean,
    detail: `${spec.windows.length} 扇雕花格窗位置校验`,
  });

  // Check stairs vs stylobate & doorways
  let stairsOk = true;
  for (const st of spec.stairs) {
    const risePerStep = st.totalRise / Math.max(1, st.stepCount);
    const runPerStep = st.totalRun / Math.max(1, st.stepCount);
    if (risePerStep > 0.22) {
      stairsOk = false;
      warnings.push(`台阶「${st.id}」单级步高 ${risePerStep.toFixed(2)}m 超出通行上限 0.22m`);
    }
    if (runPerStep < 0.28) {
      stairsOk = false;
      warnings.push(`台阶「${st.id}」单级踏面深 ${runPerStep.toFixed(2)}m 过窄（建议 >= 0.28m）`);
    }
    if (spec.stylobateHeight > 0 && Math.abs(st.totalRise - spec.stylobateHeight) > 0.04) {
      stairsOk = false;
      warnings.push(`台阶「${st.id}」总升程 ${st.totalRise}m 与台基高 ${spec.stylobateHeight}m 不一致`);
    }
    const matchingDoor = spec.doorways.find((d) => d.face === st.face);
    if (matchingDoor && st.width < matchingDoor.clearWidth) {
      stairsOk = false;
      warnings.push(`台阶「${st.id}」宽度 ${st.width}m 小于门洞净宽 ${matchingDoor.clearWidth}m`);
    }
  }
  checks.push({
    id: "stair-stylobate-alignment",
    label: "台阶踏步尺寸与台基/门洞对齐",
    passed: stairsOk,
    detail:
      spec.stairs.length > 0
        ? spec.stairs
            .map(
              (s) =>
                `${s.stepCount}级 · 高${(s.totalRise / s.stepCount).toFixed(2)}m · 深${(s.totalRun / s.stepCount).toFixed(2)}m`,
            )
            .join("; ")
        : "台基由外部地面衔接（无内建踏步）",
  });

  const groundedOk = spec.stylobateHeight >= 0 && spec.columnPlinthHeight >= 0 && porchZ >= 0;
  checks.push({
    id: "grounded-anchoring",
    label: "地基/柱础/墙脚接地无浮空检查",
    passed: groundedOk,
    detail: `台基 ${spec.stylobateHeight}m · 柱础 ${spec.columnPlinthHeight}m · 锚点 Y=${spec.anchorPosition[1]}m`,
  });

  return {
    valid: warnings.length === 0,
    warnings,
    checks,
    dimensions,
    doorways,
    footprintBounds: {
      width: Number((spec.spanWidth + spec.eaveOverhang * 2).toFixed(3)),
      depth: Number(
        (spec.spanDepth + (spec.porchDepth ?? 0) + spec.eaveOverhang * 2).toFixed(3),
      ),
      totalHeight: Number((spec.ridgeHeight + spec.stylobateHeight).toFixed(3)),
    },
  };
}

/**
 * 1. 大雄宝殿 V7.0 统一参数预设（重檐歇山 · 5开间前廊 · 敞开中门与真实内殿梁架）
 * 严格对齐主殿锚点 [0, 0.60, -23.6] 与既有通道 X∈[-2.1, +2.1]
 */
export const MAIN_HALL_V7_SPEC: TempleBuildingSpec = {
  id: "main-hall-v7",
  name: "大雄宝殿 · 重檐歇山",
  role: "main-hall",
  anchorPosition: [...AI_TEMPLE_COORDS.mainHallAnchor],
  anchorRotationYDeg: 0,
  spanWidth: 12.6,
  spanDepth: 6.76,
  bayWidths: [1.9, 1.9, 5.0, 1.9, 1.9],
  bayDepths: [3.38, 3.38],
  porchDepth: 0.57, // 檐柱线位于 Z_local = +3.95 (+3.38 墙线 + 0.57 廊深)
  porchFace: "+Z",
  stylobateHeight: 0, // 全寺模式下外部已有 0.60m 须弥月台
  wallThickness: 0.36,
  floorThickness: 0.08,
  columnRadiusBase: 0.215,
  columnTopRatio: 0.89,
  columnPlinthHeight: 0.24,
  eaveHeight: 4.18,
  ridgeHeight: 7.75,
  roofStyle: "xieshan",
  eaveOverhang: 1.48,
  juzheSag: 0.29,
  feiyanLift: 0.44,
  tilePitchMeters: 0.34,
  doubleEave: {
    lowerEaveHeight: 4.18,
    lowerOverhang: 1.52,
    lowerDropHeight: 0.72,
    lowerFeiyanLift: 0.34,
    waistHeight: 1.18,
    waistInset: 1.08,
  },
  dougong: {
    enabled: true,
    style: "double-ang",
    tierHeight: 0.44,
    interColumnSpacing: 1.4,
    includeCornerSets: true,
    scale: 1.0,
  },
  doorways: [
    {
      id: "main-hall-center-door",
      face: "+Z",
      offsetAlongWall: 0,
      clearWidth: 4.2,
      clearHeight: 3.35,
      thresholdHeight: 0.035,
      hasOpenLeaves: true,
      hasGiltStuds: true,
      hasStonePillows: true,
      hasPlaque: true,
    },
  ],
  windows: [
    {
      id: "main-hall-win-w",
      face: "+Z",
      offsetAlongWall: -3.45,
      sillElevation: 1.38,
      width: 1.32,
      height: 1.66,
      cols: 4,
      rows: 4,
    },
    {
      id: "main-hall-win-e",
      face: "+Z",
      offsetAlongWall: 3.45,
      sillElevation: 1.38,
      width: 1.32,
      height: 1.66,
      cols: 4,
      rows: 4,
    },
    {
      id: "main-hall-side-win-w",
      face: "-X",
      offsetAlongWall: 0.15,
      sillElevation: 1.42,
      width: 1.42,
      height: 1.55,
      cols: 4,
      rows: 4,
    },
    {
      id: "main-hall-side-win-e",
      face: "+X",
      offsetAlongWall: 0.15,
      sillElevation: 1.42,
      width: 1.42,
      height: 1.55,
      cols: 4,
      rows: 4,
    },
  ],
  stairs: [],
  interior: {
    clearWidth: 12.24,
    clearDepth: 6.58,
    clearHeight: 4.16,
    floorTopOffsetY: 0.02,
    exposedTrusses: true,
    trussBayCount: 4,
  },
};

/**
 * V7.2 单体大雄宝殿空间验证专用参数预设：
 * 建筑锚点位于基准地面 Y=0.00m，由参数化建筑系统原生生成 0.60m 须弥台基（月台顶面 Y=0.60m）、
 * 4 级花岗岩御阶（单级高 0.15m × 踏面深 0.45m）、望柱栏杆及 0.62m 室内金砖地面，
 * 保证与供案/佛像/长明灯台世界坐标毫厘一致。
 */
export function buildMainHallStandaloneV72Spec(): TempleBuildingSpec {
  return {
    ...MAIN_HALL_V7_SPEC,
    id: "main-hall-v72-standalone",
    name: "大雄宝殿 V7.2 · 单体完整空间验证",
    anchorPosition: [0, 0, AI_TEMPLE_COORDS.mainHallAnchor[2]],
    stylobateHeight: AI_TEMPLE_COORDS.mainTerraceElevationY,
    stylobateApronFront: 2.82, // +3.38 + 2.82 = +6.20m -> 世界 Z = -17.40m
    stylobateApronSide: 2.5, // ±6.30 ± 2.50 = ±8.80m (总宽 17.6m)
    stylobateApronBack: 0.62, // -3.38 - 0.62 = -4.00m -> 世界 Z = -27.60m
    stairs: [
      {
        id: "main-hall-front-danbi-stairs",
        face: "+Z",
        offsetAlongWall: 0,
        width: 4.8,
        stepCount: 4,
        totalRise: AI_TEMPLE_COORDS.mainTerraceElevationY,
        totalRun: 1.8, // 4 级 × 0.45m = 1.80m (Z_local: +6.20 -> +8.00，即世界 Z: -17.40 -> -15.60)
        hasCheekWalls: true,
      },
    ],
  };
}

/**
 * 2. 山门 V7.0 统一参数预设（单檐歇山 · 三开间中门贯通 · 兼容 V5.2 AI 皮肤与 GLB 插槽回退）
 */
export const SHANMEN_V7_SPEC: TempleBuildingSpec = {
  id: "shanmen-v7",
  name: "山门 · 单檐歇山三开间",
  role: "shanmen",
  anchorPosition: [...AI_TEMPLE_COORDS.shanmenAnchor],
  anchorRotationYDeg: 0,
  spanWidth: 9.6,
  spanDepth: 2.5,
  bayWidths: [3.25, 3.1, 3.25],
  bayDepths: [2.5],
  stylobateHeight: 0.24,
  columnRadiusBase: 0.165,
  columnTopRatio: 0.89,
  columnPlinthHeight: 0.18,
  eaveHeight: 3.22,
  ridgeHeight: 5.72,
  roofStyle: "xieshan",
  eaveOverhang: 1.18,
  juzheSag: 0.28,
  feiyanLift: 0.36,
  tilePitchMeters: 0.32,
  dougong: {
    enabled: true,
    style: "single-tie",
    tierHeight: 0.34,
    interColumnSpacing: 1.45,
    includeCornerSets: true,
    scale: 0.85,
  },
  doorways: [
    {
      id: "shanmen-center-passage",
      face: "+Z",
      offsetAlongWall: 0,
      clearWidth: 2.76,
      clearHeight: 3.05,
      thresholdHeight: 0.0,
      hasOpenLeaves: true,
      hasGiltStuds: true,
      hasStonePillows: true,
      hasPlaque: true,
    },
  ],
  windows: [
    {
      id: "shanmen-win-w",
      face: "+Z",
      offsetAlongWall: -3.18,
      sillElevation: 1.24,
      width: 1.38,
      height: 1.06,
      cols: 4,
      rows: 3,
    },
    {
      id: "shanmen-win-e",
      face: "+Z",
      offsetAlongWall: 3.18,
      sillElevation: 1.24,
      width: 1.38,
      height: 1.06,
      cols: 4,
      rows: 3,
    },
  ],
  stairs: [],
  interior: {
    clearWidth: 2.76,
    clearDepth: 2.5,
    floorTopOffsetY: 0,
    exposedTrusses: true,
    trussBayCount: 2,
  },
  shanmenNodeNames: true,
};

/**
 * 3. 东西配殿 V7.0 参数预设（单檐悬山 · 开放前廊 · 贯通殿内禅堂/客堂）
 */
export function buildSideHallV7Spec(side: "west" | "east"): TempleBuildingSpec {
  const isWest = side === "west";
  const sign = isWest ? -1 : 1;
  return {
    id: isWest ? "west-side-hall-v7" : "east-side-hall-v7",
    name: isWest ? "西配殿 · 祖师禅堂" : "东配殿 · 观音客堂",
    role: "side-hall",
    anchorPosition: [sign * 11.05, 0, AI_TEMPLE_COORDS.sideHallZCenter],
    anchorRotationYDeg: isWest ? 90 : -90,
    // In local coords (after ±90 deg Y rotation): local +Z faces courtyard!
    // local spanWidth along Z_world = 6.7m, local spanDepth along X_world = 2.5m
    spanWidth: 6.66,
    spanDepth: 2.5,
    bayWidths: [2.22, 2.22, 2.22],
    bayDepths: [2.5],
    porchDepth: 1.75, // porch column line at |X_world| = 8.05 (11.05 - 1.25 - 1.75 = 8.05)
    porchFace: "+Z",
    stylobateHeight: AI_TEMPLE_COORDS.sideHallFloorY,
    columnRadiusBase: 0.16,
    columnTopRatio: 0.89,
    columnPlinthHeight: 0.16,
    eaveHeight: 2.98,
    ridgeHeight: 4.46,
    roofStyle: "xuanshan",
    eaveOverhang: 0.86,
    juzheSag: 0.25,
    feiyanLift: 0.22,
    tilePitchMeters: 0.32,
    dougong: {
      enabled: true,
      style: "single-tie",
      tierHeight: 0.28,
      interColumnSpacing: 1.35,
      includeCornerSets: false,
      scale: 0.72,
    },
    doorways: [
      {
        id: `${side}-sidehall-door`,
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: 1.9,
        clearHeight: 2.24,
        thresholdHeight: 0.02,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: true,
        hasPlaque: false,
      },
    ],
    windows: [
      {
        id: `${side}-sidehall-win-1`,
        face: "+Z",
        offsetAlongWall: -2.15,
        sillElevation: 1.06,
        width: 1.28,
        height: 1.38,
        cols: 4,
        rows: 4,
      },
      {
        id: `${side}-sidehall-win-2`,
        face: "+Z",
        offsetAlongWall: 2.15,
        sillElevation: 1.06,
        width: 1.28,
        height: 1.38,
        cols: 4,
        rows: 4,
      },
    ],
    stairs: [],
    interior: {
      clearWidth: 6.1,
      clearDepth: 2.48,
      floorTopOffsetY: 0,
      exposedTrusses: true,
      trussBayCount: 3,
    },
  };
}

/**
 * 4. 钟楼 / 鼓楼 V7.0 参数预设（重檐四角攒尖 · 2层木构楼亭 + 金顶宝瓶）
 */
export function buildPavilionV7Spec(kind: "drum" | "bell"): TempleBuildingSpec {
  const pos =
    kind === "drum"
      ? AI_TEMPLE_COORDS.drumPavilionPos
      : AI_TEMPLE_COORDS.bellPavilionPos;
  return {
    id: kind === "drum" ? "drum-pavilion-v7" : "bell-pavilion-v7",
    name: kind === "drum" ? "西侧鼓楼 · 重檐攒尖" : "东侧钟楼 · 重檐攒尖",
    role: "pavilion",
    anchorPosition: [...pos],
    anchorRotationYDeg: 0,
    spanWidth: 1.66,
    spanDepth: 1.66,
    bayWidths: [1.66],
    bayDepths: [1.66],
    stylobateHeight: 0.32,
    columnRadiusBase: 0.125,
    columnTopRatio: 0.9,
    columnPlinthHeight: 0.14,
    eaveHeight: 3.32,
    ridgeHeight: 5.05,
    roofStyle: "cuanshan",
    eaveOverhang: 0.68,
    juzheSag: 0.31,
    feiyanLift: 0.32,
    tilePitchMeters: 0.26,
    doubleEave: {
      lowerEaveHeight: 1.88,
      lowerOverhang: 0.64,
      lowerDropHeight: 0.42,
      lowerFeiyanLift: 0.24,
      waistHeight: 0.72,
      waistInset: 0.08,
    },
    dougong: {
      enabled: true,
      style: "single-tie",
      tierHeight: 0.24,
      interColumnSpacing: 1.66,
      includeCornerSets: true,
      scale: 0.62,
    },
    doorways: [],
    windows: [],
    stairs: [],
      interior: {
      clearWidth: 1.4,
      clearDepth: 1.4,
      floorTopOffsetY: 1.72,
      exposedTrusses: false,
      trussBayCount: 1,
    },
  };
}

/**
 * 5. 观音殿 V7.3 独立参数预设（单檐歇山 · 3开间深前廊 · 9.8×6.4m 独立殿宇结构）
 * 通过独立开间、台基标高(0.42m)、三级台阶(0.14m×0.42m)、单檐歇山屋顶与室内金柱构造生成，
 * 并由 MultiBuildingPlacement 配置接入统一世界坐标，而非复制大雄宝殿模板。
 */
export function buildGuanyinHallV73Spec(placement?: {
  anchorPosition?: [number, number, number];
  anchorRotationYDeg?: number;
}): TempleBuildingSpec {
  return {
    id: "guanyin-hall-v73",
    name: "观音殿 · 单檐歇山三开间",
    role: "guanyin-hall",
    plaqueInscription: "guanyin-hall",
    stylobateLabel: "观音殿花岗岩台基",
    interiorFloorLabel: "观音殿内殿金砖地面",
    anchorPosition: placement?.anchorPosition
      ? [...placement.anchorPosition]
      : [19.5, 0, -14.5],
    anchorRotationYDeg: placement?.anchorRotationYDeg ?? -90,
    spanWidth: 9.8,
    spanDepth: 6.4,
    bayWidths: [2.8, 4.2, 2.8],
    bayDepths: [3.2, 3.2],
    porchDepth: 1.4,
    porchFace: "+Z",
    stylobateHeight: 0.42,
    stylobateApronFront: 2.8,
    stylobateApronSide: 1.3,
    stylobateApronBack: 0.7,
    wallThickness: 0.34,
    floorThickness: 0.08,
    columnRadiusBase: 0.175,
    columnTopRatio: 0.9,
    columnPlinthHeight: 0.2,
    eaveHeight: 3.56,
    ridgeHeight: 6.18,
    roofStyle: "xieshan",
    eaveOverhang: 1.18,
    juzheSag: 0.28,
    feiyanLift: 0.36,
    tilePitchMeters: 0.32,
    dougong: {
      enabled: true,
      style: "single-tie",
      tierHeight: 0.34,
      interColumnSpacing: 1.35,
      includeCornerSets: true,
      scale: 0.88,
    },
    doorways: [
      {
        id: "guanyin-hall-center-door",
        face: "+Z",
        offsetAlongWall: 0,
        clearWidth: 2.6,
        clearHeight: 2.85,
        thresholdHeight: 0.03,
        hasOpenLeaves: true,
        hasGiltStuds: true,
        hasStonePillows: true,
        hasPlaque: true,
      },
    ],
    windows: [
      {
        id: "guanyin-hall-win-left",
        face: "+Z",
        offsetAlongWall: -3.5,
        sillElevation: 1.18,
        width: 1.36,
        height: 1.48,
        cols: 4,
        rows: 4,
      },
      {
        id: "guanyin-hall-win-right",
        face: "+Z",
        offsetAlongWall: 3.5,
        sillElevation: 1.18,
        width: 1.36,
        height: 1.48,
        cols: 4,
        rows: 4,
      },
      {
        id: "guanyin-hall-side-win-w1",
        face: "-X",
        offsetAlongWall: -1.6,
        sillElevation: 1.22,
        width: 1.15,
        height: 1.4,
        cols: 3,
        rows: 4,
      },
      {
        id: "guanyin-hall-side-win-w2",
        face: "-X",
        offsetAlongWall: 1.6,
        sillElevation: 1.22,
        width: 1.15,
        height: 1.4,
        cols: 3,
        rows: 4,
      },
      {
        id: "guanyin-hall-side-win-e1",
        face: "+X",
        offsetAlongWall: -1.6,
        sillElevation: 1.22,
        width: 1.15,
        height: 1.4,
        cols: 3,
        rows: 4,
      },
      {
        id: "guanyin-hall-side-win-e2",
        face: "+X",
        offsetAlongWall: 1.6,
        sillElevation: 1.22,
        width: 1.15,
        height: 1.4,
        cols: 3,
        rows: 4,
      },
    ],
    stairs: [
      {
        id: "guanyin-hall-front-stairs",
        face: "+Z",
        offsetAlongWall: 0,
        width: 3.4,
        stepCount: 3,
        totalRise: 0.42,
        totalRun: 1.26,
        hasCheekWalls: true,
      },
    ],
    interior: {
      clearWidth: 9.44,
      clearDepth: 6.04,
      clearHeight: 3.54,
      floorTopOffsetY: 0.02,
      exposedTrusses: true,
      trussBayCount: 3,
    },
    interiorColumns: [
      [-2.1, 0],
      [2.1, 0],
    ],
  };
}
