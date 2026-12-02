import * as THREE from "three";
import { validateTempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureRules";
import { buildParametricTempleRoof } from "@/aiTempleLab/architecture/templeRoofGenerator";
import {
  buildDoorwayComponentGeos,
  buildDougongSystem,
  buildLatticeWindowGeos,
  buildTailiangBeamFrameGeos,
  createEntasisColumnGeometry,
  createQuecheGeometry,
  createStoneZhuchuPlinthGeometry,
  createWangzhuNewelPostGeometry,
  makeOrientedBox,
  mergeArchitectGeos,
  prepareArchitecturalGeometry,
  type DougongPlacement,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import type {
  BuiltTempleArchitectureStats,
  BuiltTempleAssembly,
  TempleBuildingSpec,
  TempleDoorwaySpec,
} from "@/aiTempleLab/architecture/templeArchitectureTypes";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";

type Interval1D = [number, number];

function subtractIntervals(
  start: number,
  end: number,
  cuts: Interval1D[],
): Interval1D[] {
  let spans: Interval1D[] = [[start, end]];
  for (const [c0, c1] of cuts) {
    const next: Interval1D[] = [];
    for (const [s0, s1] of spans) {
      if (c1 <= s0 + 0.01 || c0 >= s1 - 0.01) {
        next.push([s0, s1]);
      } else {
        if (c0 - s0 > 0.04) next.push([s0, c0]);
        if (s1 - c1 > 0.04) next.push([c1, s1]);
      }
    }
    spans = next;
  }
  return spans;
}

function deriveBayAxes(span: number, bays: number[]): number[] {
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
 * 统一清代汉式寺院建筑生成器（Building Spec -> 柱础/收分柱/雀替 + 抬梁构架 + 斗拱 + 举折飞檐屋顶 + 门窗 + 台基）：
 * 自动保证视觉与碰撞边界（门洞净宽、台基标高、前廊柱线）毫米级对齐，并通过 InstancedMesh + LOD 控制性能。
 */
export function buildTempleBuildingFromSpec(
  spec: TempleBuildingSpec,
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltTempleAssembly {
  const validation = validateTempleBuildingSpec(spec);
  if (!validation.valid && validation.warnings.length > 0) {
    console.warn(`[TempleSpec:${spec.id}]`, validation.warnings.join("; "));
  }

  const sn = Boolean(spec.shanmenNodeNames);
  const group = new THREE.Group();
  group.name = sn ? "shanmen-v7-procedural" : `${spec.id}-assembly`;
  if (sn) {
    group.userData.isProceduralFallback = true;
  }

  const disposables: THREE.BufferGeometry[] = [];
  const subDisposers: Array<() => void> = [];
  const walkableFloors: THREE.Object3D[] = [];
  const lodNodes: THREE.LOD[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const registerMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    cast = castShadow,
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    if (sn) mesh.userData.isProceduralFallback = true;
    group.add(mesh);
    if (cast) shadowCasters.push(mesh);
    disposables.push(geo);
    return mesh;
  };

  const baseY = spec.stylobateHeight;
  const halfW = spec.spanWidth * 0.5;
  const halfD = spec.spanDepth * 0.5;
  const porchZ = spec.porchDepth ?? 0;
  const wallT = spec.wallThickness ?? 0.36;
  const floorT = spec.floorThickness ?? 0.08;
  const wallH = spec.eaveHeight - 0.14;
  const wainscotH = spec.role === "shanmen" ? 0.9 : 0.72;

  const graniteGeos: THREE.BufferGeometry[] = [];
  const brickGeos: THREE.BufferGeometry[] = [];
  const plasterGeos: THREE.BufferGeometry[] = [];
  const crimsonGeos: THREE.BufferGeometry[] = [];
  const darkWoodGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const paperGeos: THREE.BufferGeometry[] = [];
  const plaqueGeos: THREE.BufferGeometry[] = [];

  // 1. Role-specific stylobate / walkable floor / lower podium / stairs
  if (spec.role === "shanmen") {
    // Walkable central threshold bluestone stylobate (exact |X|<=1.87m, y_top=0.240m)
    const centerStylobate = makeOrientedBox(
      3.74,
      baseY,
      3.6,
      0,
      baseY * 0.5,
      0,
      "planar",
      0,
      0,
      0,
      1.8,
      0.98,
    );
    const styloMesh = registerMesh(
      centerStylobate,
      materials.bluestone,
      sn ? "shanmen_stylobate" : `${spec.id}-stylobate`,
      false,
    );
    styloMesh.userData.isWalkableFloor = true;
    walkableFloors.push(styloMesh);

    for (const side of [-1, 1] as const) {
      graniteGeos.push(
        makeOrientedBox(3.48, baseY, 3.68, side * 3.61, baseY * 0.5, 0, "planar", 0, 0, 0, 1.4),
        makeOrientedBox(2.96, 0.08, 0.44, side * 3.18, baseY + wainscotH + 0.04, 0, "planar", 0, 0, 0, 1.2),
      );
    }
  } else if (spec.role === "main-hall" || spec.role === "guanyin-hall") {
    const frontApron = spec.stylobateApronFront ?? porchZ + 2.25;
    const sideApron = spec.stylobateApronSide ?? 2.5;
    const backApron = spec.stylobateApronBack ?? 0.62;
    const styloW = spec.spanWidth + sideApron * 2;
    const styloD = spec.spanDepth + frontApron + backApron;
    const styloCenterZ = (frontApron - backApron) * 0.5;
    const styloFrontEdgeZ = halfD + frontApron;
    const styloBackEdgeZ = -halfD - backApron;
    const styloHalfW = styloW * 0.5;

    // 1A. Standalone Xumi Stylobate Terrace (when stylobateHeight > 0)
    if (baseY > 0.01) {
      const styloGeo = makeOrientedBox(
        styloW,
        baseY,
        styloD,
        0,
        baseY * 0.5,
        styloCenterZ,
        "planar",
        0,
        0,
        0,
        1.8,
        0.96,
      );
      const styloMesh = registerMesh(
        styloGeo,
        materials.granite,
        spec.stylobateLabel ??
          (spec.role === "main-hall" ? "大雄宝殿须弥月台" : `${spec.name}台基`),
        castShadow,
      );
      styloMesh.userData.isWalkableFloor = true;
      walkableFloors.push(styloMesh);

      // Xumi plinth decorative base & upper moulding band (recessed/proud around outer rim)
      graniteGeos.push(
        makeOrientedBox(styloW + 0.18, 0.14, styloD + 0.18, 0, 0.07, styloCenterZ, "planar", 0, 0, 0, 1.4, 0.94),
        makeOrientedBox(styloW + 0.12, 0.1, styloD + 0.12, 0, baseY - 0.05, styloCenterZ, "planar", 0, 0, 0, 1.4, 0.98),
      );

      // Balustrade rails & Wangzhu newel posts leaving front stair opening clear
      const primaryStair = spec.stairs.find((s) => s.face === "+Z");
      const openingHalfW = primaryStair ? primaryStair.width * 0.5 + 0.3 : 2.7;
      const frontRailSegW = Math.max(0.4, styloHalfW - openingHalfW - 0.18);
      const frontRailCx = openingHalfW + frontRailSegW * 0.5;
      for (const side of [-1, 1] as const) {
        graniteGeos.push(
          makeOrientedBox(frontRailSegW, 0.56, 0.22, side * frontRailCx, baseY + 0.28, styloFrontEdgeZ - 0.12, "planar", 0, 0, 0, 0.9),
          makeOrientedBox(0.22, 0.56, styloD - 0.16, side * (styloHalfW - 0.11), baseY + 0.28, styloCenterZ, "planar", 0, 0, 0, 0.9),
        );
      }
      // Back terrace rail so walker stays safely on terrace
      graniteGeos.push(
        makeOrientedBox(styloW - 0.22, 0.56, 0.22, 0, baseY + 0.28, styloBackEdgeZ + 0.11, "planar", 0, 0, 0, 0.9),
      );

      const wangzhuUnit = createWangzhuNewelPostGeometry(0.15, 0.72);
      if (spec.role === "main-hall") {
        for (const wx of [-8.68, -6.5, -4.6, -2.7, 2.7, 4.6, 6.5, 8.68]) {
          const post = wangzhuUnit.clone();
          post.translate(wx, baseY, styloFrontEdgeZ - 0.12);
          graniteGeos.push(post);
        }
        for (const wz of [-3.9, -1.0, 2.0, 4.5]) {
          for (const sx of [-1, 1] as const) {
            const post = wangzhuUnit.clone();
            post.translate(sx * (styloHalfW - 0.11), baseY, wz);
            graniteGeos.push(post);
          }
        }
      } else {
        const edgeX = styloHalfW - 0.12;
        const midFrontX = (openingHalfW + edgeX) * 0.5;
        for (const side of [-1, 1] as const) {
          for (const px of [openingHalfW, midFrontX, edgeX]) {
            const post = wangzhuUnit.clone();
            post.translate(side * px, baseY, styloFrontEdgeZ - 0.12);
            graniteGeos.push(post);
          }
        }
        const sidePostCount = 3;
        for (let i = 0; i < sidePostCount; i++) {
          const tz = THREE.MathUtils.lerp(
            styloBackEdgeZ + 0.14,
            styloFrontEdgeZ - 1.4,
            i / Math.max(1, sidePostCount - 1),
          );
          for (const sx of [-1, 1] as const) {
            const post = wangzhuUnit.clone();
            post.translate(sx * (styloHalfW - 0.11), baseY, tz);
            graniteGeos.push(post);
          }
        }
      }
      wangzhuUnit.dispose();
    }

    // 1B. Full-span interior gold-brick walkable floor (Y_top = baseY + floorTopOffsetY)
    const intW = Math.max(2.0, spec.interior.clearWidth);
    const intD = Math.max(2.0, spec.interior.clearDepth);
    const intTopY = baseY + spec.interior.floorTopOffsetY;
    const interiorFloorGeo = makeOrientedBox(
      intW,
      floorT,
      intD,
      0,
      intTopY - floorT * 0.5,
      -0.02,
      "planar",
      0,
      0,
      0,
      1.6,
      0.98,
    );
    const interiorFloorMesh = registerMesh(
      interiorFloorGeo,
      materials.interiorFloor,
      spec.interiorFloorLabel ??
        (spec.role === "main-hall" ? "大雄宝殿内殿金砖地面" : `${spec.name}内殿地面`),
      false,
    );
    interiorFloorMesh.userData.isWalkableFloor = true;
    walkableFloors.push(interiorFloorMesh);
  } else if (spec.role === "side-hall") {
    // Walkable interior stone deck (+0.15m in local +Z puts it at |X|∈[9.66, 12.14] cleanly flush with veranda)
    const floorGeo = makeOrientedBox(
      spec.interior.clearWidth,
      baseY,
      spec.interior.clearDepth,
      0,
      baseY * 0.5,
      0.15,
      "planar",
      0,
      0,
      0,
      1.5,
      0.98,
    );
    const floorMesh = registerMesh(
      floorGeo,
      materials.walkwayStone,
      `${spec.id}-interior-floor`,
      false,
    );
    floorMesh.userData.isWalkableFloor = true;
    walkableFloors.push(floorMesh);
  } else if (spec.role === "pavilion") {
    graniteGeos.push(
      makeOrientedBox(
        spec.spanWidth + 0.62,
        baseY,
        spec.spanDepth + 0.62,
        0,
        baseY * 0.5,
        0,
        "planar",
        0,
        0,
        0,
        1.2,
      ),
    );
    const lowerChamberH = (spec.doubleEave?.lowerEaveHeight ?? 1.88) - 0.14;
    brickGeos.push(
      makeOrientedBox(
        spec.spanWidth + 0.28,
        lowerChamberH,
        spec.spanDepth + 0.28,
        0,
        baseY + lowerChamberH * 0.5,
        0,
        "planar",
        0,
        0,
        0,
        1.4,
      ),
    );
    // Upper 2nd-story timber deck + balustrade + lotus-bud Wangzhu newel posts
    const galleryY = baseY + (spec.doubleEave?.lowerEaveHeight ?? 1.88) + 0.12;
    crimsonGeos.push(
      makeOrientedBox(spec.spanWidth + 0.24, 0.18, spec.spanDepth + 0.24, 0, galleryY - 0.08, 0, "alongX", 0, 0, 0, 1.1),
      makeOrientedBox(spec.spanWidth + 0.08, 0.14, 0.08, 0, galleryY + 0.42, halfD, "alongX", 0, 0, 0, 0.8),
      makeOrientedBox(spec.spanWidth + 0.08, 0.14, 0.08, 0, galleryY + 0.42, -halfD, "alongX", 0, 0, 0, 0.8),
      makeOrientedBox(0.08, 0.14, spec.spanDepth + 0.08, -halfW, galleryY + 0.42, 0, "alongZ", 0, 0, 0, 0.8),
      makeOrientedBox(0.08, 0.14, spec.spanDepth + 0.08, halfW, galleryY + 0.42, 0, "alongZ", 0, 0, 0, 0.8),
    );
    const wangzhuUnit = createWangzhuNewelPostGeometry(0.11, 0.36);
    for (const wx of [-halfW, 0, halfW]) {
      for (const wz of [-halfD, 0, halfD]) {
        if (wx === 0 && wz === 0) continue;
        const post = wangzhuUnit.clone();
        post.translate(wx, galleryY + 0.01, wz);
        crimsonGeos.push(post);
      }
    }
    wangzhuUnit.dispose();
  }

  // 1C. Parametric 3D Climbable Stone Stairs (each step registered as walkableFloor)
  for (const st of spec.stairs) {
    const count = Math.max(1, st.stepCount);
    const stepRise = st.totalRise / count;
    const stepRun = st.totalRun / count;
    const frontApron = spec.stylobateApronFront ?? porchZ + 0.8;
    const attachCoord =
      st.face === "+Z"
        ? halfD + frontApron
        : st.face === "-Z"
          ? -halfD - (spec.stylobateApronBack ?? 0.6)
          : st.face === "+X"
            ? halfW + (spec.stylobateApronSide ?? 0.8)
            : -halfW - (spec.stylobateApronSide ?? 0.8);

    for (let si = 0; si < count; si++) {
      // si = 0 is lowest outermost step (top = stepRise), si = count-1 meets stylobate edge (top = totalRise)
      const stepTopY = (si + 1) * stepRise;
      const distFromEdge = (count - 1 - si + 0.5) * stepRun;
      const isAlongZ = st.face === "+Z" || st.face === "-Z";
      const sign = st.face === "+Z" || st.face === "+X" ? 1 : -1;
      const sx = isAlongZ ? st.offsetAlongWall : attachCoord + sign * distFromEdge;
      const sz = isAlongZ ? attachCoord + sign * distFromEdge : st.offsetAlongWall;
      const sw = isAlongZ ? st.width : stepRun;
      const sd = isAlongZ ? stepRun : st.width;

      const stepGeo = makeOrientedBox(
        sw,
        stepTopY,
        sd,
        sx,
        stepTopY * 0.5,
        sz,
        "planar",
        0,
        0,
        0,
        1.1,
        0.96,
      );
      const stepPrefix = spec.role === "main-hall" ? "大雄宝殿" : spec.role === "guanyin-hall" ? "观音殿" : spec.name;
      const stepMesh = registerMesh(
        stepGeo,
        materials.stairStone,
        `${stepPrefix}石阶第${si + 1}级`,
        castShadow,
      );
      stepMesh.userData.isWalkableFloor = true;
      walkableFloors.push(stepMesh);
    }

    if (st.hasCheekWalls) {
      const cheekLen = st.totalRun + 0.06;
      const cheekMid = attachCoord + (st.face === "+Z" || st.face === "+X" ? 1 : -1) * (st.totalRun * 0.5);
      const cheekH = st.totalRise + 0.25;
      const isAlongZ = st.face === "+Z" || st.face === "-Z";
      for (const side of [-1, 1] as const) {
        const cx = isAlongZ ? st.offsetAlongWall + side * (st.width * 0.5 + 0.15) : cheekMid;
        const cz = isAlongZ ? cheekMid : st.offsetAlongWall + side * (st.width * 0.5 + 0.15);
        graniteGeos.push(
          makeOrientedBox(
            isAlongZ ? 0.3 : cheekLen,
            cheekH,
            isAlongZ ? cheekLen : 0.3,
            cx,
            cheekH * 0.5,
            cz,
            "planar",
            0,
            0,
            0,
            1.0,
          ),
        );
      }
    }
  }

  // 2. Perimeter Enclosure Walls (cleanly segmented around Doorway openings)
  if (spec.role === "shanmen") {
    // Wing spine walls at z = 0 outside doorway clear span [-1.38, +1.38] + side end walls
    const centerDoor = spec.doorways[0];
    const clearHalf = (centerDoor?.clearWidth ?? 2.76) * 0.5 + 0.18;
    for (const side of [-1, 1] as const) {
      const wingLen = halfW - clearHalf;
      const wingCx = side * (clearHalf + wingLen * 0.5);
      brickGeos.push(
        makeOrientedBox(wingLen, wainscotH, 0.36, wingCx, baseY + wainscotH * 0.5, 0, "planar", 0, 0, 0, 1.4),
        makeOrientedBox(0.34, wainscotH, spec.spanDepth, side * halfW, baseY + wainscotH * 0.5, 0, "planar", 0, 0, 0, 1.4),
      );
      const upperH = wallH - wainscotH;
      plasterGeos.push(
        makeOrientedBox(wingLen - 0.08, upperH, 0.28, wingCx, baseY + wainscotH + upperH * 0.5, 0, "planar", 0, 0, 0, 1.9),
        makeOrientedBox(0.28, upperH, spec.spanDepth - 0.06, side * halfW, baseY + wainscotH + upperH * 0.5, 0, "planar", 0, 0, 0, 1.9),
      );
    }
    if (centerDoor) {
      const lintelH = Math.max(0.24, wallH - centerDoor.clearHeight + 0.14);
      plasterGeos.push(
        makeOrientedBox(
          centerDoor.clearWidth + 0.32,
          lintelH,
          0.3,
          0,
          baseY + centerDoor.clearHeight + lintelH * 0.5 - 0.1,
          0,
          "planar",
          0,
          0,
          0,
          1.7,
        ),
      );
    }
  } else if (spec.role !== "pavilion") {
    const faceConfigs: Array<{
      face: "+Z" | "-Z" | "+X" | "-X";
      planeCoord: number;
      span: number;
    }> = [
      { face: "+Z", planeCoord: halfD, span: spec.spanWidth },
      { face: "-Z", planeCoord: -halfD, span: spec.spanWidth },
      { face: "+X", planeCoord: halfW, span: spec.spanDepth },
      { face: "-X", planeCoord: -halfW, span: spec.spanDepth },
    ];

    for (const fc of faceConfigs) {
      const doors = spec.doorways.filter((d) => d.face === fc.face);
      const cuts: Interval1D[] = doors.map((d) => [
        d.offsetAlongWall - d.clearWidth * 0.5,
        d.offsetAlongWall + d.clearWidth * 0.5,
      ]);
      const segs = subtractIntervals(-fc.span * 0.5, fc.span * 0.5, cuts);
      const isAlongX = fc.face === "+Z" || fc.face === "-Z";

      for (const [s0, s1] of segs) {
        const len = s1 - s0;
        const mid = (s0 + s1) * 0.5;
        const bw = isAlongX ? len : wallT;
        const bd = isAlongX ? wallT : len;
        const pw = isAlongX ? Math.max(0.08, len - 0.04) : Math.max(0.16, wallT - 0.08);
        const pd = isAlongX ? Math.max(0.16, wallT - 0.08) : Math.max(0.08, len - 0.04);
        const cx = isAlongX ? mid : fc.planeCoord;
        const cz = isAlongX ? fc.planeCoord : mid;

        brickGeos.push(
          makeOrientedBox(bw, wainscotH, bd, cx, baseY + wainscotH * 0.5, cz, "planar", 0, 0, 0, 1.35),
        );
        const upperH = Math.max(0.4, wallH - wainscotH);
        plasterGeos.push(
          makeOrientedBox(pw, upperH, pd, cx, baseY + wainscotH + upperH * 0.5, cz, "planar", 0, 0, 0, 1.9),
        );
      }

      // Header lintel above open doorways
      for (const d of doors) {
        const headH = Math.max(0.28, wallH - d.clearHeight + 0.06);
        const cx = isAlongX ? d.offsetAlongWall : fc.planeCoord;
        const cz = isAlongX ? fc.planeCoord : d.offsetAlongWall;
        plasterGeos.push(
          makeOrientedBox(
            isAlongX ? d.clearWidth + 0.24 : Math.max(0.18, wallT - 0.06),
            headH,
            isAlongX ? Math.max(0.18, wallT - 0.06) : d.clearWidth + 0.24,
            cx,
            baseY + d.clearHeight + headH * 0.5 - 0.04,
            cz,
            "planar",
            0,
            0,
            0,
            1.7,
          ),
        );
      }
    }
  }

  // 3. Doorways (frames, thresholds, stone pillows, folded open doors, gilt studs, hanging plaques)
  for (const door of spec.doorways) {
    const wallPlaneCoord =
      spec.role === "shanmen"
        ? 0
        : door.face === "+Z"
          ? halfD
          : door.face === "-Z"
            ? -halfD
            : door.face === "+X"
              ? halfW
              : -halfW;

    const dParts = buildDoorwayComponentGeos({
      door,
      wallPlaneCoord,
      wallThickness: wallT,
      baseY,
    });
    crimsonGeos.push(...dParts.crimsonWood);
    darkWoodGeos.push(...dParts.darkWood);
    graniteGeos.push(...dParts.granite);
    goldGeos.push(...dParts.gildedGold);

    if (door.hasPlaque) {
      const pz =
        spec.role === "shanmen"
          ? 1.36
          : halfD + porchZ + 0.22;
      const py = baseY + spec.eaveHeight + (spec.role === "main-hall" ? -0.34 : -0.2);
      const pW = spec.role === "main-hall" ? 2.18 : 1.96;
      const pH = spec.role === "main-hall" ? 0.56 : 0.52;
      goldGeos.push(
        makeOrientedBox(pW + 0.16, pH + 0.14, 0.09, door.offsetAlongWall, py, pz, "planar", -0.1, 0, 0, 0.9),
      );
      // Preserve BoxGeometry's native [0..1] face UVs so plaque calligraphy renders centered without planar tiling
      const rawPlaque = new THREE.BoxGeometry(pW, pH, 0.036);
      const plaqueGeo = rawPlaque.toNonIndexed();
      rawPlaque.dispose();
      plaqueGeo.translate(0, 0, 0.052);
      plaqueGeo.rotateX(-0.1);
      plaqueGeo.translate(door.offsetAlongWall, py, pz);
      plaqueGeos.push(plaqueGeo);
    }
  }

  // 4. Hollowed Lattice Windows
  for (const win of spec.windows) {
    const wallOuterCoord =
      spec.role === "shanmen"
        ? 0.14
        : win.face === "+Z"
          ? halfD + 0.14
          : win.face === "-Z"
            ? -halfD - 0.14
            : win.face === "+X"
              ? halfW + 0.14
              : -halfW - 0.14;
    const wParts = buildLatticeWindowGeos({
      win,
      wallOuterCoord,
      baseY,
    });
    darkWoodGeos.push(...wParts.darkWood);
    paperGeos.push(...wParts.windowPaper);
  }

  // 5. Exposed Tailiang Timber Beam Frames & Purlins
  const frames = buildTailiangBeamFrameGeos(spec);
  crimsonGeos.push(...frames.crimsonBeams);
  darkWoodGeos.push(...frames.darkTrusses);

  // 6. Entasis Lathe Columns + Stone Zhuchu Plinths (InstancedMesh) + Carved Queche Brackets
  const bayXs = deriveBayAxes(spec.spanWidth, spec.bayWidths);
  const colPositions: Array<[number, number]> = [];
  const addUniqueCol = (x: number, z: number) => {
    if (!colPositions.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < 0.08)) {
      colPositions.push([x, z]);
    }
  };

  if (spec.role === "pavilion") {
    for (const sx of [-halfW, halfW]) {
      for (const sz of [-halfD, halfD]) {
        addUniqueCol(sx, sz);
      }
    }
  } else {
    // Front veranda columns (for Main Hall keep wide 5.0m center span [-6.3, -2.5, +2.5, +6.3])
    const frontZ = halfD + porchZ;
    const frontColXs =
      spec.role === "main-hall"
        ? [-halfW, -2.5, 2.5, halfW]
        : bayXs;
    for (const cx of frontColXs) {
      addUniqueCol(cx, frontZ);
    }

    // Rear wall columns
    for (const cx of bayXs) {
      addUniqueCol(cx, -halfD);
    }

    // Side perimeter columns (including inner front wall bay columns & interior Jinzhu)
    if (porchZ > 0.08) {
      addUniqueCol(-halfW, halfD);
      addUniqueCol(halfW, halfD);
      if (spec.role === "main-hall") {
        // Front wall bay columns along Z = +halfD (outside doorway clearWidth [-2.1, +2.1])
        for (const fwx of bayXs) {
          addUniqueCol(fwx, halfD);
        }
        // Interior supporting Jinzhu columns (金柱) at side aisles Z = 0, X = ±4.4
        addUniqueCol(-4.4, 0);
        addUniqueCol(4.4, 0);
      } else if (spec.role === "guanyin-hall") {
        for (const fwx of bayXs) {
          addUniqueCol(fwx, halfD);
        }
        for (const [ix, iz] of spec.interiorColumns ?? [
          [-2.1, 0],
          [2.1, 0],
        ]) {
          addUniqueCol(ix, iz);
        }
      }
    }
    if (spec.bayDepths.length > 1) {
      const bayZs = deriveBayAxes(spec.spanDepth, spec.bayDepths);
      for (const cz of bayZs) {
        addUniqueCol(-halfW, cz);
        addUniqueCol(halfW, cz);
      }
    }
  }

  const colPlinthH = spec.columnPlinthHeight;
  const shaftH = Math.max(0.8, spec.eaveHeight - colPlinthH - 0.16);
  const plinthGeo = createStoneZhuchuPlinthGeometry(spec.columnRadiusBase, colPlinthH);
  const shaftGeo = createEntasisColumnGeometry(
    spec.columnRadiusBase,
    shaftH,
    spec.columnTopRatio,
    16,
  );
  disposables.push(plinthGeo, shaftGeo);

  const plinthInst = new THREE.InstancedMesh(plinthGeo, materials.granite, colPositions.length);
  const shaftInst = new THREE.InstancedMesh(shaftGeo, materials.timberCrimson, colPositions.length);
  plinthInst.name = sn ? "shanmen_graniteTrim" : `${spec.id}-zhuchu-plinths`;
  shaftInst.name = sn ? "shanmen_timberCrimson" : `${spec.id}-entasis-columns`;

  const dummy = new THREE.Object3D();
  colPositions.forEach(([cx, cz], idx) => {
    dummy.position.set(cx, baseY, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    plinthInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(cx, baseY + colPlinthH, cz);
    dummy.updateMatrix();
    shaftInst.setMatrixAt(idx, dummy.matrix);
  });
  plinthInst.instanceMatrix.needsUpdate = true;
  shaftInst.instanceMatrix.needsUpdate = true;
  plinthInst.computeBoundingSphere();
  shaftInst.computeBoundingSphere();
  plinthInst.castShadow = castShadow;
  plinthInst.receiveShadow = true;
  shaftInst.castShadow = castShadow;
  shaftInst.receiveShadow = true;
  if (sn) {
    plinthInst.userData.isProceduralFallback = true;
    shaftInst.userData.isProceduralFallback = true;
  }
  group.add(plinthInst, shaftInst);
  shadowCasters.push(plinthInst, shaftInst);

  // Carved Queche brackets under front eave tie beam
  const frontZ = halfD + porchZ;
  const quecheProto = createQuecheGeometry(
    spec.role === "pavilion" ? 0.3 : 0.44,
    spec.role === "pavilion" ? 0.2 : 0.26,
    0.13,
  );
  for (const [cx, cz] of colPositions) {
    if (Math.abs(cz - frontZ) > 0.08) continue;
    if (cx < halfW - 0.1) {
      const qR = quecheProto.clone();
      qR.translate(cx + spec.columnRadiusBase * 0.72, baseY + spec.eaveHeight - 0.26, cz);
      crimsonGeos.push(qR);
    }
    if (cx > -halfW + 0.1) {
      const qL = quecheProto.clone();
      qL.rotateY(Math.PI);
      qL.translate(cx - spec.columnRadiusBase * 0.72, baseY + spec.eaveHeight - 0.26, cz);
      crimsonGeos.push(qL);
    }
  }
  quecheProto.dispose();

  // 7. Parametric Dougong Bracket Clusters (InstancedMesh + LOD)
  let dougongCount = 0;
  if (spec.dougong.enabled) {
    const placements: DougongPlacement[] = [];
    const dgY = baseY + spec.eaveHeight + 0.11;
    const step = Math.max(0.85, spec.dougong.interColumnSpacing);
    const totalDepth = spec.spanDepth + porchZ;

    // Front (+Z) & Rear (-Z) eave rows
    const xCount = Math.max(2, Math.round(spec.spanWidth / step));
    for (let i = 0; i <= xCount; i++) {
      const dx = THREE.MathUtils.lerp(-halfW, halfW, i / xCount);
      const isCorner = i === 0 || i === xCount;
      if (isCorner && !spec.dougong.includeCornerSets) continue;
      placements.push({
        position: [dx, dgY, frontZ],
        yawRad: isCorner ? (dx < 0 ? -Math.PI * 0.5 : 0) : 0,
        isCorner,
      });
      placements.push({
        position: [dx, dgY, -halfD],
        yawRad: isCorner ? (dx < 0 ? Math.PI : Math.PI * 0.5) : Math.PI,
        isCorner,
      });
    }

    // Side (+X & -X) intermediate brackets
    const zCount = Math.max(2, Math.round(totalDepth / step));
    for (let i = 1; i < zCount; i++) {
      const dz = THREE.MathUtils.lerp(-halfD, frontZ, i / zCount);
      placements.push({ position: [-halfW, dgY, dz], yawRad: -Math.PI * 0.5, isCorner: false });
      placements.push({ position: [halfW, dgY, dz], yawRad: Math.PI * 0.5, isCorner: false });
    }

    // Optional upper tier dougong on double-eave buildings (resting atop waist band)
    if (spec.doubleEave && spec.role === "main-hall") {
      const de = spec.doubleEave;
      const upInset = de.waistInset;
      const inRx = Math.max(0.8, halfW - upInset);
      const inFrontZ = frontZ - upInset * 0.45;
      const inBackZ = -halfD + upInset * 0.45;
      const upDgY = dgY + de.lowerDropHeight + de.waistHeight * 0.55;
      const uxCount = Math.max(2, Math.round((inRx * 2) / step));
      for (let i = 0; i <= uxCount; i++) {
        const dx = THREE.MathUtils.lerp(-inRx, inRx, i / uxCount);
        const isCorner = i === 0 || i === uxCount;
        placements.push({
          position: [dx, upDgY, inFrontZ],
          yawRad: isCorner ? (dx < 0 ? -Math.PI * 0.5 : 0) : 0,
          isCorner,
        });
        placements.push({
          position: [dx, upDgY, inBackZ],
          yawRad: isCorner ? (dx < 0 ? Math.PI : Math.PI * 0.5) : Math.PI,
          isCorner,
        });
      }
    }

    dougongCount = placements.length;
    const dgSys = buildDougongSystem({
      placements,
      style: spec.dougong.style,
      scale: spec.dougong.scale,
      material: materials.timberDark,
      castShadow,
      nodeName: sn ? "shanmen_timberDark" : undefined,
    });
    group.add(dgSys.group);
    lodNodes.push(...dgSys.lodNodes);
    shadowCasters.push(...dgSys.shadowCasters);
    subDisposers.push(dgSys.dispose);
  }

  // Merge and register static part meshes
  if (graniteGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(graniteGeos),
      materials.granite,
      sn ? "shanmen_granite" : `${spec.id}-stone-base`,
    );
  }
  if (brickGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(brickGeos),
      materials.brickBase,
      sn ? "shanmen_brickBase" : `${spec.id}-brick-wainscot`,
    );
  }
  if (plasterGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(plasterGeos),
      materials.plasterOchre,
      sn ? "shanmen_plasterOchre" : `${spec.id}-plaster-walls`,
    );
  }
  if (crimsonGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(crimsonGeos),
      materials.timberCrimson,
      sn ? "shanmen_timberCrimson" : `${spec.id}-timber-crimson`,
    );
  }
  if (darkWoodGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(darkWoodGeos),
      materials.timberDark,
      sn ? "shanmen_timberDark" : `${spec.id}-timber-dark`,
    );
  }
  if (goldGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(goldGeos),
      materials.gildedGold,
      sn ? "shanmen_gildedGold" : `${spec.id}-gilded-gold`,
    );
  }
  if (paperGeos.length > 0) {
    registerMesh(
      mergeArchitectGeos(paperGeos),
      materials.windowPaper,
      sn ? "shanmen_windowPaper" : `${spec.id}-window-paper`,
      false,
    );
  }
  if (plaqueGeos.length > 0) {
    const plaqueKind =
      spec.plaqueInscription ??
      (spec.role === "main-hall"
        ? "main-hall"
        : spec.role === "guanyin-hall"
          ? "guanyin-hall"
          : "shanmen");
    const plaqueMat =
      plaqueKind === "main-hall"
        ? materials.mainHallPlaqueFace
        : plaqueKind === "guanyin-hall"
          ? materials.guanyinPlaqueFace
          : materials.plaqueFace;
    registerMesh(
      mergeArchitectGeos(plaqueGeos),
      plaqueMat,
      sn ? "shanmen_plaqueFace" : `${spec.id}-plaque-face`,
      false,
    );
  }

  // 8. Curved Mathematical Roof + Instanced Tiles + Rafters + Ridges + Chiwen/Baoding
  const roof = buildParametricTempleRoof({
    spec,
    materials: {
      roofTile: materials.roofTileGrey,
      ridgeTrim: materials.ridgeTrim,
      darkWood: materials.timberDark,
      plaster: materials.plasterOchre,
      gildedGold: materials.gildedGold,
      crimsonWood: materials.timberCrimson,
    },
    castShadow,
  });
  group.add(roof.group);
  lodNodes.push(...roof.lodNodes);
  shadowCasters.push(...roof.shadowCasters);
  subDisposers.push(roof.dispose);

  // Estimate total triangles including instanced geometry
  let triEst = 0;
  group.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh;
    const mesh = obj as THREE.Mesh;
    if (inst.isInstancedMesh && inst.geometry) {
      const baseTris = inst.geometry.index
        ? inst.geometry.index.count / 3
        : (inst.geometry.attributes.position?.count ?? 0) / 3;
      triEst += baseTris * inst.count;
    } else if (mesh.isMesh && mesh.geometry) {
      const baseTris = mesh.geometry.index
        ? mesh.geometry.index.count / 3
        : (mesh.geometry.attributes.position?.count ?? 0) / 3;
      triEst += baseTris;
    }
  });

  const stats: BuiltTempleArchitectureStats = {
    buildingId: spec.id,
    roofStyle: spec.roofStyle,
    isDoubleEave: Boolean(spec.doubleEave),
    columnCount: colPositions.length,
    dougongCount,
    rafterCount: roof.rafterCount,
    tileInstanceCount: roof.tileInstanceCount,
    lodCount: lodNodes.length,
    totalTrianglesEstimate: Math.round(triEst),
  };

  return {
    group,
    walkableFloors,
    lodNodes,
    shadowCasters,
    stats,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const fn of subDisposers) fn();
    },
  };
}
