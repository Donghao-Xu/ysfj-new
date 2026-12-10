import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildMainHallArchitectureShell, buildMainHallSanctuaryEnsemble } from "@/aiTempleLab/aiTemplePropModels";
import { buildMainHallStandaloneV72Spec } from "@/aiTempleLab/architecture/templeArchitectureRules";
import { buildTempleBuildingFromSpec } from "@/aiTempleLab/architecture/templeBuildingAssembler";
import {
  createEntasisColumnGeometry,
  createStoneZhuchuPlinthGeometry,
  createWangzhuNewelPostGeometry,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import {
  buildGuanyinHallSanctuaryEnsemble,
  GUANYIN_HALL_V73_PLACEMENT,
} from "@/aiTempleLab/v73DualHallLayout";
import {
  V74_BUILDINGS,
  V74_CLOUD_PLATFORM,
  findV74BuildingById,
  type V74BuildingId,
} from "@/v74Temple/v74BaselineData";
import {
  buildV74DizangHallSpec,
  buildV74ShanmenSpec,
  buildV74TianwangBodySpec,
  buildV74UpperLibrarySpec,
  buildV74WingHallSpec,
} from "@/v74Temple/v74BuildingSpecs";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import {
  createCurvedCuanshanRoof,
  createCurvedDoubleEaveSkirt,
  createCurvedXieshanRoof,
  createOctagonalPagodaEaveTier,
  enhanceV74GroupRoof,
  sanitizeV74TimberAndWallJoints,
} from "@/v74Temple/v74RoofEnhancer";
import { buildV74HallSanctuaryProps } from "@/v74Temple/v74SanctuaryProps";
import {
  upgradeFrozenGuanyinSanctuary,
  upgradeFrozenMainHallSanctuary,
} from "@/v74Temple/v74SculptedStatues";
import { buildV80OpenEntranceGroup } from "@/v80Entrance/v80EntranceRedesign";
import { buildV80MeditationCompound } from "@/v80Meditation/v80MeditationCompound";
import { buildV80PrayerPavilion } from "@/v80Wishes/v80PrayerPavilion";
import type { V80PrayerWishItem } from "@/v80Wishes/v80WishTypes";
import {
  buildUnifiedStairFlight,
  type XYZPoint,
} from "@/v74Temple/v74StairBuilder";

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * 0.7;
      uv[i * 2 + 1] = pos.getZ(i) * 0.7;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * 0.7;
      uv[i * 2 + 1] = pos.getY(i) * 0.7;
    } else {
      uv[i * 2] = pos.getX(i) * 0.7;
      uv[i * 2 + 1] = pos.getY(i) * 0.7;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    const count = c.attributes.position.count;
    if (!c.attributes.uv) {
      c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!c.attributes.uv1) {
      const uvArr = c.attributes.uv.array as Float32Array;
      c.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    }
    for (const attrName of Object.keys(c.attributes)) {
      if (
        attrName !== "position" &&
        attrName !== "normal" &&
        attrName !== "uv" &&
        attrName !== "uv1"
      ) {
        c.deleteAttribute(attrName);
      }
    }
    return c;
  });
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) {
    throw new Error("mergeSafe failed to merge geometries");
  }
  return m;
}

function createPlaqueBoard(
  title: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotYRad: number,
  materials: V74MaterialPool,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotYRad;

  const frameGeo = box(w + 0.14, h + 0.12, 0.08, 0, 0, 0);
  const faceGeo = new THREE.BoxGeometry(w, h, 0.036).toNonIndexed();
  faceGeo.translate(0, 0, 0.04);
  disposables.push(frameGeo, faceGeo);

  const frameMesh = new THREE.Mesh(frameGeo, materials.base.gildedGold);
  const faceMesh = new THREE.Mesh(faceGeo, materials.getPlaqueMaterial(title));
  g.add(frameMesh, faceMesh);
  return g;
}

/**
 * 构建雕刻雀替斜撑与斗拱支座（用于后山门与亭台梁柱下）
 */
function createBracketSet(x: number, y: number, z: number, scale = 1): THREE.BufferGeometry {
  return mergeSafe([
    box(0.46 * scale, 0.12 * scale, 0.36 * scale, x, y, z),
    box(0.66 * scale, 0.11 * scale, 0.46 * scale, x, y + 0.11 * scale, z),
    box(0.84 * scale, 0.11 * scale, 0.54 * scale, x, y + 0.22 * scale, z),
  ]);
}

export type V74WorldLightAnchor = {
  pos: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
  decay: number;
};

export type BuiltV74Buildings = {
  group: THREE.Group;
  walkableFloorMeshes: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  buildingGroups: Map<string, THREE.Group>;
  lightAnchors: V74WorldLightAnchor[];
  builtBuildingCount: number;
  cloudPlatformY: number;
  refreshPrayerPlaques: (wishes: readonly V80PrayerWishItem[]) => void;
  updatePrayerPavilion: (elapsedSec: number) => void;
  triggerBellStrike: (struckAtMs: number) => void;
  updateBellAndLanterns: (nowMs: number, lanternGlow: number) => void;
  dispose: () => void;
};

export const V74_COURTYARD_LANTERN_POSITIONS: ReadonlyArray<readonly [number, number, number]> = [
  [-2.4, 0, 71.0],
  [2.4, 0, 71.0],
  [-3.8, 0, 39.2],
  [3.8, 0, 39.2],
  [-2.8, 0, 12.0],
  [2.8, 0, 12.0],
  [-2.8, 0, -9.5],
  [2.8, 0, -9.5],
  [-2.8, 1.2, -39.0],
  [2.8, 1.2, -39.0],
  [-1.9, 4.2, -70.0],
  [1.9, 4.2, -70.0],
];

/**
 * 构建 V7.4 全寺 27 栋独立殿堂楼阁及山顶云海静修台：
 * - #03 大雄宝殿（V7.2 冻结资产）与 #04 观音殿（V7.3 冻结资产）以严格只读适配器挂载并在内存中升级屋面瓦椽、风铃及多部件雕刻圣像
 * - #09 牌坊按方案9A全面重建四柱三间石雕结构与三座曲面歇山屋顶；#10, #11, #12, #18, #19, #24, #25, #26, #27 全部升级为真实双曲反宇飞檐屋面；PLAT-CLOUD-01 增设望柱莲花石栏与观海静修亭
 */
export function buildV74AllBuildings(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV74Buildings {
  const root = new THREE.Group();
  root.name = "v74-all-27-buildings";
  const walkableFloorMeshes: THREE.Object3D[] = [];
  const lodNodes: THREE.LOD[] = [];
  const buildingGroups = new Map<string, THREE.Group>();
  const lightAnchors: V74WorldLightAnchor[] = [];
  const subDisposers: Array<() => void> = [];
  const rawDisposables: THREE.BufferGeometry[] = [];

  const pushLocalLightAnchors = (
    anchor: readonly [number, number, number],
    rotYDeg: number,
    locals: ReadonlyArray<{ localPos: [number, number, number]; color: number; intensity: number; distance: number; decay: number }>,
  ) => {
    const rad = THREE.MathUtils.degToRad(rotYDeg);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (const la of locals) {
      const [lx, ly, lz] = la.localPos;
      lightAnchors.push({
        pos: [
          anchor[0] + lx * cos + lz * sin,
          anchor[1] + ly,
          anchor[2] - lx * sin + lz * cos,
        ],
        color: la.color,
        intensity: la.intensity,
        distance: la.distance,
        decay: la.decay,
      });
    }
  };

  const registerCustomMesh = (
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    shadow = castShadow,
    walkable = false,
  ) => {
    rawDisposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    if (walkable) {
      m.userData.isWalkableFloor = true;
      walkableFloorMeshes.push(m);
    }
    return m;
  };

  const pushUnifiedBuildingStairs = (
    parent: THREE.Group,
    opts: {
      id: string;
      label: string;
      start: XYZPoint;
      end: XYZPoint;
      width: number;
      stepCount: number;
      cheekWidth?: number;
      cheekAboveTread?: number;
      withCheeks?: boolean;
      skirtDepth?: number;
    },
  ) => {
    const built = buildUnifiedStairFlight({
      id: opts.id,
      label: opts.label,
      start: opts.start,
      end: opts.end,
      width: opts.width,
      stepCount: opts.stepCount,
      topBias: 0,
      withCheeks: opts.withCheeks ?? true,
      cheekWidth: opts.cheekWidth ?? 0.24,
      cheekAboveTread: opts.cheekAboveTread ?? 0.14,
      skirtDepth: opts.skirtDepth ?? 0.3,
      withEndPiers: false,
    });
    if (built.treadGeos.length > 0) {
      registerCustomMesh(parent, mergeSafe(built.treadGeos), materials.stairTread, `${opts.id}-treads`, castShadow, true);
    }
    if (built.riserGeos.length > 0) {
      registerCustomMesh(parent, mergeSafe(built.riserGeos), materials.stairRiser, `${opts.id}-risers`, castShadow, false);
    }
    const cheekAll = [...built.cheekGeos, ...built.pierGeos];
    if (cheekAll.length > 0) {
      registerCustomMesh(parent, mergeSafe(cheekAll), materials.stairCheek, `${opts.id}-cheeks`, castShadow, false);
    }
  };

  // Helper to wrap, enhance curved roof & place parametric TempleBuildingSpec cleanly
  const mountSpecBuilding = (
    id: V74BuildingId,
    spec: ReturnType<typeof buildV74ShanmenSpec>,
    plaqueTitle: string,
    withInteriorProps = false,
    useMainHallPlaqueOverride = false,
  ) => {
    const matView = useMainHallPlaqueOverride
      ? {
          ...materials.base,
          stairStone: materials.stairTread,
          mainHallPlaqueFace: materials.getPlaqueMaterial(plaqueTitle),
          dispose: () => {},
        }
      : materials.makeBuildingMaterialView(plaqueTitle);

    const specForAssembler = {
      ...spec,
      stairs: spec.stairs.map((s) => ({ ...s, hasCheekWalls: false })),
    };
    const built = buildTempleBuildingFromSpec(specForAssembler, matView, castShadow);
    subDisposers.push(built.dispose);

    // Replace assembler-generated step blocks with unified beveled granite treads, recessed risers & sloped cheeks
    const legacyStepMeshes: THREE.Mesh[] = [];
    built.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.name.includes("石阶第")) {
        legacyStepMeshes.push(obj as THREE.Mesh);
      }
    });
    for (const m of legacyStepMeshes) {
      m.parent?.remove(m);
      m.geometry.dispose();
    }
    const cleanedWalkable = built.walkableFloors.filter((m) => !m.name.includes("石阶第"));

    const halfW = spec.spanWidth * 0.5;
    const halfD = spec.spanDepth * 0.5;
    const porchZ = spec.porchDepth ? halfD + spec.porchDepth : halfD;
    const frontApron = spec.stylobateApronFront ?? porchZ + 0.8;

    const roadBaseOffsetYMap: Partial<Record<V74BuildingId, number>> = {
      "#01": 0.042,
      "#05": 0.042,
      "#06": 0.018,
      "#07": 0.018,
      "#08": 0.024,
      "#13": 0.024,
      "#14": 0.032,
      "#15": 0.024,
      "#16": 0.024,
      "#17": 0.032,
      "#20": 0.052,
      "#21": 0.032,
      "#22": 0.032,
      "#23": 0.02,
    };
    const stairStartY = roadBaseOffsetYMap[id] ?? 0;

    for (const st of spec.stairs) {
      const attachCoord =
        st.face === "+Z"
          ? halfD + frontApron
          : st.face === "-Z"
            ? -halfD - (spec.stylobateApronBack ?? 0.6)
            : st.face === "+X"
              ? halfW + (spec.stylobateApronSide ?? 0.8)
              : -halfW - (spec.stylobateApronSide ?? 0.8);
      const isAlongZ = st.face === "+Z" || st.face === "-Z";
      const dir = st.face === "+Z" || st.face === "+X" ? 1 : -1;
      const outerCoord = attachCoord + dir * st.totalRun;
      const start: XYZPoint = isAlongZ
        ? [st.offsetAlongWall, stairStartY, outerCoord]
        : [outerCoord, stairStartY, st.offsetAlongWall];
      const end: XYZPoint = isAlongZ
        ? [st.offsetAlongWall, st.totalRise, attachCoord]
        : [attachCoord, st.totalRise, st.offsetAlongWall];

      pushUnifiedBuildingStairs(built.group, {
        id: st.id,
        label: st.id,
        start,
        end,
        width: st.width,
        stepCount: st.stepCount,
        withCheeks: st.hasCheekWalls !== false,
        cheekWidth: st.id.includes("v74-01") ? 0.21 : 0.24,
        cheekAboveTread: st.totalRise <= 0.32 ? 0.11 : 0.14,
        skirtDepth: Math.min(0.3, st.totalRise + 0.08),
      });
    }

    lodNodes.push(...built.lodNodes);
    enhanceV74GroupRoof(built.group, lodNodes, spec, materials, castShadow, rawDisposables);
    sanitizeV74TimberAndWallJoints(built.group, spec, rawDisposables);

    const wrapper = new THREE.Group();
    wrapper.name = `building-${id}-${spec.id}`;
    wrapper.position.set(...spec.anchorPosition);
    wrapper.rotation.y = THREE.MathUtils.degToRad(spec.anchorRotationYDeg);
    wrapper.add(built.group);

    if (withInteriorProps) {
      const floorOffsetY = spec.stylobateHeight + spec.interior.floorTopOffsetY;
      const sanctuary = buildV74HallSanctuaryProps(id, floorOffsetY, materials, castShadow);
      subDisposers.push(sanctuary.dispose);
      lodNodes.push(...sanctuary.lodNodes);
      pushLocalLightAnchors(spec.anchorPosition, spec.anchorRotationYDeg, sanctuary.lightAnchors);
      wrapper.add(sanctuary.group);
    }

    root.add(wrapper);
    buildingGroups.set(id, wrapper);
    walkableFloorMeshes.push(...cleanedWalkable);
    return wrapper;
  };

  // ============================================================================
  // A. FROZEN V7.2 #03 大雄宝殿 & FROZEN V7.3 #04 观音殿（只读源码 + 内存屋面瓦椽与雕刻圣像升级）
  // ============================================================================
  {
    const mainHallSpec = buildMainHallStandaloneV72Spec();
    const mainBuilt = buildMainHallArchitectureShell(materials.base, castShadow, mainHallSpec);
    subDisposers.push(mainBuilt.dispose);

    lodNodes.push(...mainBuilt.lodNodes);
    enhanceV74GroupRoof(mainBuilt.group, lodNodes, mainHallSpec, materials, castShadow, rawDisposables);
    sanitizeV74TimberAndWallJoints(mainBuilt.group, mainHallSpec, rawDisposables);

    const mainWrapper = new THREE.Group();
    mainWrapper.name = "building-#03-frozen-v72-main-hall";
    mainWrapper.position.set(...mainHallSpec.anchorPosition);
    mainWrapper.rotation.y = THREE.MathUtils.degToRad(mainHallSpec.anchorRotationYDeg);
    mainWrapper.add(mainBuilt.group);
    root.add(mainWrapper);
    walkableFloorMeshes.push(...mainBuilt.walkableFloors);

    const mainSanctuary = buildMainHallSanctuaryEnsemble(materials.base, castShadow);
    subDisposers.push(mainSanctuary.dispose);
    upgradeFrozenMainHallSanctuary(mainSanctuary.group, materials, castShadow, rawDisposables, lodNodes);
    root.add(mainSanctuary.group);
    buildingGroups.set("#03", mainWrapper);
  }

  {
    const gyPlacement = GUANYIN_HALL_V73_PLACEMENT;
    const gyBuilt = buildMainHallArchitectureShell(materials.base, castShadow, gyPlacement.spec);
    subDisposers.push(gyBuilt.dispose);

    lodNodes.push(...gyBuilt.lodNodes);
    enhanceV74GroupRoof(gyBuilt.group, lodNodes, gyPlacement.spec, materials, castShadow, rawDisposables);
    sanitizeV74TimberAndWallJoints(gyBuilt.group, gyPlacement.spec, rawDisposables);

    const gyWrapper = new THREE.Group();
    gyWrapper.name = "building-#04-frozen-v73-guanyin-hall";
    gyWrapper.position.set(...gyPlacement.anchorPosition);
    gyWrapper.rotation.y = THREE.MathUtils.degToRad(gyPlacement.anchorRotationYDeg);
    gyWrapper.add(gyBuilt.group);
    root.add(gyWrapper);
    walkableFloorMeshes.push(...gyBuilt.walkableFloors);

    const gySanctuary = buildGuanyinHallSanctuaryEnsemble(gyPlacement, materials.base, castShadow);
    subDisposers.push(gySanctuary.dispose);
    upgradeFrozenGuanyinSanctuary(gySanctuary.group, materials, castShadow, rawDisposables, lodNodes);
    root.add(gySanctuary.group);
    buildingGroups.set("#04", gyWrapper);
  }

  // ============================================================================
  // B. #01 山门 + #02 天王殿 + #05 地藏殿 + #20 藏经阁 + 东西各配殿 (#06-#08, #13-#17, #21-#23)
  // ============================================================================
  // #01 恢弘重檐歇山大山门（21.2m×6.4m×12.05m，0.72m 须弥台基 + 南北三组四级石阶 + 重檐腰阁 + 歇山大顶 + “云上梵境”匾额）
  {
    const rec = findV74BuildingById("#01");
    const smSpec = buildV74ShanmenSpec();
    mountSpecBuilding("#01", smSpec, "云上梵境", false);
    const smGroup = buildingGroups.get("#01")!;

    // Strip the single-eave assembler roof & gables so we can mount a monumental 重檐歇山 double-eave crown cleanly
    for (const stripName of [`${smSpec.id}-curved-roof`, `${smSpec.id}-shanhua-gables`]) {
      const target = smGroup.getObjectByName(stripName);
      if (target) {
        target.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
            obj.geometry.dispose();
          }
        });
        target.parent?.remove(target);
      }
    }
    // Strip old single-eave attic purlins above lower dougong/eave frieze (local Y > 5.56) from timber-dark
    const smDarkMesh = smGroup.getObjectByName(`${smSpec.id}-timber-dark`) as THREE.Mesh | undefined;
    if (smDarkMesh && smDarkMesh.geometry) {
      const src = smDarkMesh.geometry.index ? smDarkMesh.geometry.toNonIndexed() : smDarkMesh.geometry;
      const pos = src.attributes.position as THREE.BufferAttribute;
      const nrm = src.attributes.normal as THREE.BufferAttribute | undefined;
      const uv = src.attributes.uv as THREE.BufferAttribute | undefined;
      const uv1 = src.attributes.uv1 as THREE.BufferAttribute | undefined;
      const col = src.attributes.color as THREE.BufferAttribute | undefined;
      const outPos: number[] = [];
      const outNrm: number[] = [];
      const outUv: number[] = [];
      const outUv1: number[] = [];
      const outCol: number[] = [];
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        if (cy > 5.56) continue;
        for (let k = 0; k < 3; k++) {
          const idx = i + k;
          outPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
          if (nrm) outNrm.push(nrm.getX(idx), nrm.getY(idx), nrm.getZ(idx));
          if (uv) outUv.push(uv.getX(idx), uv.getY(idx));
          if (uv1) outUv1.push(uv1.getX(idx), uv1.getY(idx));
          else if (uv) outUv1.push(uv.getX(idx), uv.getY(idx));
          if (col) outCol.push(col.getX(idx), col.getY(idx), col.getZ(idx));
        }
      }
      const nextDark = new THREE.BufferGeometry();
      nextDark.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
      if (outNrm.length > 0) nextDark.setAttribute("normal", new THREE.Float32BufferAttribute(outNrm, 3));
      else nextDark.computeVertexNormals();
      if (outUv.length > 0) nextDark.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
      if (outUv1.length > 0) nextDark.setAttribute("uv1", new THREE.Float32BufferAttribute(outUv1, 2));
      if (outCol.length > 0) nextDark.setAttribute("color", new THREE.Float32BufferAttribute(outCol, 3));
      rawDisposables.push(nextDark);
      smDarkMesh.geometry.dispose();
      smDarkMesh.geometry = nextDark;
    }

    // Mount Double-Eave Lower Hip-Skirt + Upper Waist Gallery + Monumental Upper Xieshan Roof onto smGroup (local Y=0 => world Y=0.72m)
    const smDoubleEave = new THREE.Group();
    smDoubleEave.name = "v74-01-shanmen-double-eave-crown";

    const lowerSkirt = createCurvedDoubleEaveSkirt({
      inRx: 8.4,
      inRz: 2.4,
      lowRx: 12.35,
      lowRz: 4.95,
      lowEaveY: 5.44,
      waistTopY: 6.34,
      juzheSag: 0.28,
      lowerFeiyanLift: 0.42,
      tilePitchMeters: 0.34,
    });
    registerCustomMesh(smDoubleEave, lowerSkirt.tileGeo, materials.base.roofTileGrey, "sm-lower-eave-tiles");
    registerCustomMesh(smDoubleEave, lowerSkirt.soffitGeo, materials.base.timberDark, "sm-lower-eave-soffit");
    registerCustomMesh(smDoubleEave, lowerSkirt.ridgeGeo, materials.base.ridgeTrim, "sm-lower-eave-ridges");
    registerCustomMesh(smDoubleEave, lowerSkirt.goldGeo, materials.base.gildedGold, "sm-lower-eave-bells", false);

    // Upper Waist Gallery (Y_local 5.56..7.58 -> world 6.28..8.30m)
    registerCustomMesh(smDoubleEave, box(16.6, 2.02, 4.68, 0, 6.57, 0), materials.base.plasterOchre, "sm-waist-gallery-walls");
    const waistTimber: THREE.BufferGeometry[] = [];
    for (const wx of [-8.34, -4.18, 0, 4.18, 8.34]) {
      for (const wz of [-2.36, 2.36]) {
        waistTimber.push(new THREE.CylinderGeometry(0.15, 0.17, 1.96, 10).toNonIndexed().translate(wx, 6.55, wz));
        waistTimber.push(createBracketSet(wx, 7.36, wz, 0.78));
      }
    }
    for (const wx of [-8.34, 8.34]) {
      waistTimber.push(new THREE.CylinderGeometry(0.15, 0.17, 1.96, 10).toNonIndexed().translate(wx, 6.55, 0));
      waistTimber.push(createBracketSet(wx, 7.36, 0, 0.78));
    }
    waistTimber.push(
      box(17.0, 0.24, 0.24, 0, 7.46, 2.36),
      box(17.0, 0.24, 0.24, 0, 7.46, -2.36),
      box(0.24, 0.24, 4.48, -8.34, 7.46, 0),
      box(0.24, 0.24, 4.48, 8.34, 7.46, 0),
    );
    registerCustomMesh(smDoubleEave, mergeSafe(waistTimber), materials.base.timberCrimson, "sm-waist-gallery-timber");
    const waistFrieze = mergeSafe([
      box(17.0, 0.16, 0.22, 0, 7.64, 2.34),
      box(17.0, 0.16, 0.22, 0, 7.64, -2.34),
      box(0.22, 0.16, 4.46, -8.32, 7.64, 0),
      box(0.22, 0.16, 4.46, 8.32, 7.64, 0),
    ]);
    registerCustomMesh(smDoubleEave, waistFrieze, materials.base.timberDark, "sm-waist-frieze");

    // Grand Upper Xieshan Roof (eaveY 7.62 -> world 8.34m, ridgeY 11.30 -> world 12.02m)
    const upperRoof = createCurvedXieshanRoof({
      style: "xieshan",
      spanWidth: 19.8,
      spanDepth: 7.2,
      eaveY: 7.62,
      ridgeY: 11.3,
      feiyanLift: 0.56,
      juzheSag: 0.34,
      tilePitchMeters: 0.34,
      withChiwen: true,
      chiwenScale: 1.28,
    });
    registerCustomMesh(smDoubleEave, upperRoof.tileGeo, materials.base.roofTileGrey, "sm-upper-roof-tiles");
    registerCustomMesh(smDoubleEave, upperRoof.soffitGeo, materials.base.timberDark, "sm-upper-roof-soffit");
    registerCustomMesh(smDoubleEave, upperRoof.ridgeGeo, materials.base.ridgeTrim, "sm-upper-roof-ridges");
    if (upperRoof.gableGeo) {
      registerCustomMesh(smDoubleEave, upperRoof.gableGeo, materials.base.plasterOchre, "sm-upper-roof-gables");
    }
    registerCustomMesh(smDoubleEave, upperRoof.goldGeo, materials.base.gildedGold, "sm-upper-roof-gold", false);

    // Grand entrance signboard "云上梵境" mounted cleanly above central portal
    smDoubleEave.add(createPlaqueBoard("云上梵境", 2.35, 0.68, 0, 4.66, 3.55, 0, materials, rawDisposables));
    smGroup.add(smDoubleEave);

    const smStylo = new THREE.Group();
    smStylo.name = "building-#01-stylobate-and-stairs";
    smStylo.position.set(rec.anchor[0], 0, rec.anchor[2]);
    registerCustomMesh(smStylo, box(23.4, 0.72, 8.0, 0, 0.36, 0), materials.base.granite, "sm-stylobate", castShadow, true);
    registerCustomMesh(smStylo, box(20.8, 0.04, 6.0, 0, 0.72, 0), materials.base.interiorFloor, "sm-interior-floor", false, true);

    const flights: Array<{ tag: string; cx: number; width: number }> = [
      { tag: "center", cx: 0, width: 5.2 },
      { tag: "west", cx: -7.4, width: 3.0 },
      { tag: "east", cx: 7.4, width: 3.0 },
    ];
    for (const dir of [1, -1] as const) {
      for (const fl of flights) {
        pushUnifiedBuildingStairs(smStylo, {
          id: `sm-stair-${dir > 0 ? "south" : "north"}-${fl.tag}`,
          label: `山门${dir > 0 ? "南" : "北"}阶-${fl.tag}`,
          start: [fl.cx, 0.042, dir * 5.5],
          end: [fl.cx, 0.72, dir * 4.0],
          width: fl.width,
          stepCount: 4,
          cheekWidth: 0.24,
          cheekAboveTread: 0.14,
          skirtDepth: 0.36,
        });
      }
    }

    const rails: THREE.BufferGeometry[] = [];
    const frontRailSpans: Array<[number, number]> = [
      [-11.45, -9.29],
      [-5.51, -2.99],
      [2.99, 5.51],
      [9.29, 11.45],
    ];
    const postProto = createWangzhuNewelPostGeometry(0.13, 0.72);
    for (const dir of [1, -1] as const) {
      for (const [x0, x1] of frontRailSpans) {
        const len = x1 - x0;
        const cx = (x0 + x1) * 0.5;
        rails.push(box(len, 0.44, 0.18, cx, 0.99, dir * 3.88));
      }
      for (const px of [-11.58, -9.16, -5.64, -2.86, 2.86, 5.64, 9.16, 11.58]) {
        rails.push(postProto.clone().translate(px, 0.72, dir * 3.88));
      }
      // Side stylobate rails trimmed cleanly around the Z=0 enclosure wall junction (Z in [-0.36, +0.36])
      rails.push(box(0.18, 0.44, 3.17, dir * 11.58, 0.99, -2.165));
      rails.push(box(0.18, 0.44, 3.17, dir * 11.58, 0.99, 2.165));
      rails.push(postProto.clone().translate(dir * 11.58, 0.72, -0.45));
      rails.push(postProto.clone().translate(dir * 11.58, 0.72, 0.45));
    }
    postProto.dispose();
    registerCustomMesh(smStylo, mergeSafe(rails), materials.base.granite, "sm-balustrades");

    const plinth = createStoneZhuchuPlinthGeometry(0.24, 0.22);
    const shaft = createEntasisColumnGeometry(0.24, 4.72, 0.89, 12);
    for (const jx of [-4.2, 4.2]) {
      registerCustomMesh(smStylo, plinth.clone().translate(jx, 0.72, 0), materials.base.granite, `sm-jinzhu-plinth-${jx}`);
      registerCustomMesh(smStylo, shaft.clone().translate(jx, 0.94, 0), materials.base.timberCrimson, `sm-jinzhu-shaft-${jx}`);
    }
    plinth.dispose();
    shaft.dispose();

    smGroup.parent?.add(smStylo);
  }

  // #02 天王殿（独立台基与南北开放阶道，确保北门 R08 无护栏阻挡）
  {
    const rec = findV74BuildingById("#02");
    mountSpecBuilding("#02", buildV74TianwangBodySpec(), "天王宝殿", false);
    const twGroup = buildingGroups.get("#02")!;
    const twStylo = new THREE.Group();
    twStylo.name = "building-#02-stylobate-and-stairs";
    twStylo.position.set(rec.anchor[0], 0, rec.anchor[2]);
    registerCustomMesh(twStylo, box(16.0, 0.42, 10.0, 0, 0.21, 0), materials.base.granite, "tw-stylobate", castShadow, true);
    registerCustomMesh(twStylo, box(13.64, 0.04, 7.64, 0, 0.42, 0), materials.base.interiorFloor, "tw-interior-floor", false, true);

    for (const dir of [1, -1] as const) {
      pushUnifiedBuildingStairs(twStylo, {
        id: `tw-stair-${dir > 0 ? "south" : "north"}`,
        label: dir > 0 ? "天王殿南阶" : "天王殿北阶",
        start: [0, 0.052, dir * 6.26],
        end: [0, 0.42, dir * 5.0],
        width: 4.4,
        stepCount: 3,
        cheekWidth: 0.24,
        cheekAboveTread: 0.14,
        skirtDepth: 0.34,
      });
    }
    const rails: THREE.BufferGeometry[] = [];
    // Front/rear horizontal parapet rails trimmed strictly between adjacent Wangzhu posts (post half-width ~ 0.14)
    const frontRailSpans: Array<[number, number]> = [
      [-7.74, -5.34],
      [-5.06, -2.64],
      [2.64, 5.06],
      [5.34, 7.74],
    ];
    for (const dir of [1, -1] as const) {
      for (const [x0, x1] of frontRailSpans) {
        const len = x1 - x0;
        const cx = (x0 + x1) * 0.5;
        rails.push(box(len, 0.44, 0.18, cx, 0.69, dir * 4.88));
      }
      // Side parapet rails divided cleanly at corner posts [-4.88..0] & [0..4.88] with intermediate post at Z=0
      rails.push(box(0.18, 0.44, 4.6, dir * 7.88, 0.69, -2.44));
      rails.push(box(0.18, 0.44, 4.6, dir * 7.88, 0.69, 2.44));
    }
    const postProto = createWangzhuNewelPostGeometry(0.14, 0.7);
    for (const dir of [1, -1] as const) {
      for (const px of [-7.88, -5.2, -2.5, 2.5, 5.2, 7.88]) {
        rails.push(postProto.clone().translate(px, 0.42, dir * 4.88));
      }
      rails.push(postProto.clone().translate(dir * 7.88, 0.42, 0));
    }
    postProto.dispose();
    registerCustomMesh(twStylo, mergeSafe(rails), materials.base.granite, "tw-balustrades");

    const plinth = createStoneZhuchuPlinthGeometry(0.18, 0.2);
    const shaft = createEntasisColumnGeometry(0.18, 3.65, 0.9, 12);
    for (const jx of [-3.6, 3.6]) {
      registerCustomMesh(twStylo, plinth.clone().translate(jx, 0.42, 0), materials.base.granite, `tw-jinzhu-plinth-${jx}`);
      registerCustomMesh(twStylo, shaft.clone().translate(jx, 0.62, 0), materials.base.timberCrimson, `tw-jinzhu-shaft-${jx}`);
    }
    plinth.dispose();
    shaft.dispose();

    const twSanctuary = buildV74HallSanctuaryProps("#02", 0.44, materials, castShadow);
    subDisposers.push(twSanctuary.dispose);
    lodNodes.push(...twSanctuary.lodNodes);
    pushLocalLightAnchors(rec.anchor, 0, twSanctuary.lightAnchors);
    twStylo.add(twSanctuary.group);
    twGroup.parent?.add(twStylo);
  }

  mountSpecBuilding("#05", buildV74DizangHallSpec(), "地藏殿", true);
  mountSpecBuilding("#06", buildV74WingHallSpec("#06", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.5, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), "祖师殿", true);
  mountSpecBuilding("#07", buildV74WingHallSpec("#07", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.5, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), "伽蓝殿", true);
  mountSpecBuilding("#08", buildV74WingHallSpec("#08", { roofStyle: "xieshan", doorClearWidth: 2.4, doorClearHeight: 2.7, porchDepth: 1.3, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.45 }), "药师宝殿", true);
  mountSpecBuilding("#13", buildV74WingHallSpec("#13", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.55, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.25 }), "禅修堂", true);
  mountSpecBuilding("#14", buildV74WingHallSpec("#14", { roofStyle: "yingshan", doorClearWidth: 2.4, doorClearHeight: 2.6, porchDepth: 1.2, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), "五观堂", true);
  mountSpecBuilding("#15", buildV74WingHallSpec("#15", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.55, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.3 }), "延寿客堂", true);
  mountSpecBuilding("#16", buildV74WingHallSpec("#16", { roofStyle: "xieshan", doorClearWidth: 2.4, doorClearHeight: 2.65, porchDepth: 1.2, stairWidth: 3.0, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.4 }), "罗汉宝殿", true);
  mountSpecBuilding("#17", buildV74WingHallSpec("#17", { roofStyle: "yingshan", doorClearWidth: 2.0, doorClearHeight: 2.45, porchDepth: 1.1, stairWidth: 2.6, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.1 }), "云水客寮", true);
  mountSpecBuilding("#20", buildV74UpperLibrarySpec(), "藏经宝阁", true, true);
  mountSpecBuilding("#21", buildV74WingHallSpec("#21", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.6, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.4 }), "方丈禅院", true);
  mountSpecBuilding("#22", buildV74WingHallSpec("#22", { roofStyle: "xuanshan", doorClearWidth: 2.2, doorClearHeight: 2.6, porchDepth: 1.2, stairWidth: 2.8, stairSteps: 3, stairRun: 1.08, eaveHeight: 3.4 }), "清净戒堂", true);
  mountSpecBuilding("#23", buildV74WingHallSpec("#23", { roofStyle: "xuanshan", doorClearWidth: 2.4, doorClearHeight: 2.5, porchDepth: 0.9, stairWidth: 2.6, stairSteps: 2, stairRun: 0.8, eaveHeight: 2.9 }), "莲池水榭", true);

  // ============================================================================
  // C & D. V8.0 南麓开阔山门重塑（移除 #09 正中牌坊，#10 移离中轴为双翼对称琉璃屏）
  // ============================================================================
  {
    const openEntrance = buildV80OpenEntranceGroup(materials, castShadow);
    subDisposers.push(openEntrance.dispose);
    root.add(openEntrance.group);
    buildingGroups.set("#10", openEntrance.group);
  }

  // ============================================================================
  // E. #11 鼓楼（经典两层重檐） & #12 东钟楼（首层开放大钟厅 + 多部件青铜梵钟 + 撞木）
  // ============================================================================
  let bellPivotGroup: THREE.Group | null = null;
  let logPivotGroup: THREE.Group | null = null;
  let bellLastStruckAtMs = -100_000;

  for (const kind of ["drum", "bell"] as const) {
    const id: V74BuildingId = kind === "drum" ? "#11" : "#12";
    const rec = findV74BuildingById(id);
    const tGroup = new THREE.Group();
    tGroup.name = `building-${id}-${kind}-tower`;
    tGroup.position.set(...rec.anchor);
    tGroup.rotation.y = THREE.MathUtils.degToRad(rec.rotYDeg);

    if (kind === "drum") {
      registerCustomMesh(tGroup, box(4.2, 0.36, 4.2, 0, 0.18, 0), materials.base.granite, `${kind}-stylobate`);
      registerCustomMesh(tGroup, box(3.2, 2.68, 3.2, 0, 1.7, 0), materials.base.brickBase, `${kind}-1f-base`);
      registerCustomMesh(tGroup, box(3.4, 0.22, 3.4, 0, 3.48, 0), materials.base.timberCrimson, `${kind}-2f-deck`);
    } else {
      // Walkable granite stylobate deck + 3-step entrance stair bridging R06-LoopE
      registerCustomMesh(tGroup, box(4.2, 0.36, 4.2, 0, 0.18, 0), materials.base.granite, "bell-stylobate", castShadow, true);
      pushUnifiedBuildingStairs(tGroup, {
        id: "#12-bell-stairs",
        label: "钟楼西向石阶",
        start: [0, 0.0, 2.86],
        end: [0, 0.36, 2.1],
        width: 2.3,
        stepCount: 3,
        cheekWidth: 0.22,
        cheekAboveTread: 0.14,
        skirtDepth: 0.42,
      });

      // 1F open chamber: 4 granite plinths, 4 tall crimson corner columns, overhead beams & open corner balustrades
      const f1StoneGeos: THREE.BufferGeometry[] = [];
      const f1TimberGeos: THREE.BufferGeometry[] = [];
      for (const cx of [-1.62, 1.62]) {
        for (const cz of [-1.62, 1.62]) {
          f1StoneGeos.push(box(0.46, 0.14, 0.46, cx, 0.43, cz));
          f1TimberGeos.push(new THREE.CylinderGeometry(0.14, 0.16, 2.98, 12).toNonIndexed().translate(cx, 1.99, cz));
          f1TimberGeos.push(createBracketSet(cx, 3.36, cz, 0.68));
        }
      }
      // Corner carved granite railings leaving West entrance (Z_local=+1.96, X_local in [-1.15, +1.15]) open
      const bPost = createWangzhuNewelPostGeometry(0.11, 0.56);
      f1StoneGeos.push(
        box(3.9, 0.46, 0.18, 0, 0.61, -1.96),
        box(0.18, 0.46, 3.9, -1.96, 0.61, 0),
        box(0.18, 0.46, 3.9, 1.96, 0.61, 0),
        box(0.68, 0.46, 0.18, -1.62, 0.61, 1.96),
        box(0.68, 0.46, 0.18, 1.62, 0.61, 1.96),
      );
      for (const [px, pz] of [
        [-1.96, -1.96],
        [0, -1.96],
        [1.96, -1.96],
        [-1.96, 0],
        [1.96, 0],
        [-1.96, 1.96],
        [-1.24, 1.96],
        [1.24, 1.96],
        [1.96, 1.96],
      ] as const) {
        f1StoneGeos.push(bPost.clone().translate(px, 0.36, pz));
      }
      bPost.dispose();

      // Overhead tie beams & sturdy dark timber bell yoke frame (mitered cleanly inside column bounds)
      f1TimberGeos.push(
        box(3.36, 0.22, 3.36, 0, 3.48, 0),
        box(3.44, 0.24, 0.24, 0, 3.3, 1.62),
        box(3.44, 0.24, 0.24, 0, 3.3, -1.62),
        box(0.24, 0.24, 3.0, -1.62, 3.3, 0),
        box(0.24, 0.24, 3.0, 1.62, 3.3, 0),
      );
      registerCustomMesh(tGroup, mergeSafe(f1StoneGeos), materials.base.granite, "bell-1f-stone-rails");
      registerCustomMesh(tGroup, mergeSafe(f1TimberGeos), materials.base.timberCrimson, "bell-1f-columns-deck");
      registerCustomMesh(
        tGroup,
        mergeSafe([
          box(3.32, 0.22, 0.24, 0.02, 3.22, -0.1),
          box(0.24, 0.24, 1.2, 1.34, 3.16, -0.1),
        ]),
        materials.base.timberDark,
        "bell-1f-yoke-beams",
      );

      // Sculpted multi-part bronze Great Temple Bell pivoted at [0, 3.16, -0.1]
      const bellPivot = new THREE.Group();
      bellPivot.name = "v74-great-bell-pivot";
      bellPivot.position.set(0, 3.16, -0.1);
      const bellParts: THREE.BufferGeometry[] = [];
      const bellGoldParts: THREE.BufferGeometry[] = [];

      // Lathe shell (total height ~1.58m so flared lip sits cleanly at world Y=1.42m above Y=0.36m deck)
      const bellShell = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.26, -0.02),
          new THREE.Vector2(0.36, -0.12),
          new THREE.Vector2(0.41, -0.45),
          new THREE.Vector2(0.45, -0.95),
          new THREE.Vector2(0.51, -1.36),
          new THREE.Vector2(0.58, -1.56),
          new THREE.Vector2(0.52, -1.56),
          new THREE.Vector2(0.46, -1.32),
          new THREE.Vector2(0.38, -0.45),
          new THREE.Vector2(0.01, -0.12),
        ],
        28,
      ).toNonIndexed();
      bellShell.translate(0, -0.16, 0);
      bellParts.push(bellShell);

      // Twin-dragon suspension crown (钟钮)
      bellParts.push(
        new THREE.TorusGeometry(0.13, 0.036, 8, 16).toNonIndexed().translate(0, -0.04, 0),
        new THREE.TorusGeometry(0.11, 0.03, 8, 14).toNonIndexed().rotateY(Math.PI * 0.5).translate(0, -0.06, 0),
      );

      // Embossed inscription bands & 乳钉纹 studs + lotus strike medallion (撞钟点 facing +X_local striker)
      for (const bandY of [-0.46, -0.78, -1.24, -1.56]) {
        const bandR = bandY < -1.4 ? 0.545 : bandY < -1.0 ? 0.48 : 0.42;
        bellGoldParts.push(
          new THREE.TorusGeometry(bandR, 0.018, 6, 28).toNonIndexed().rotateX(Math.PI * 0.5).translate(0, bandY, 0),
        );
      }
      for (let row = 0; row < 2; row++) {
        const ry = -0.58 - row * 0.12;
        const rr = 0.425 + row * 0.012;
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          bellGoldParts.push(
            new THREE.SphereGeometry(0.022, 6, 5).toNonIndexed().translate(Math.cos(ang) * rr, ry, Math.sin(ang) * rr),
          );
        }
      }
      // Lotus strike medallion facing +X_local battering log and -X_local symmetrical boss
      for (const sx of [-1, 1] as const) {
        bellGoldParts.push(
          new THREE.CylinderGeometry(0.11, 0.13, 0.04, 12)
            .toNonIndexed()
            .rotateZ(Math.PI * 0.5)
            .translate(sx * 0.51, -1.42, 0),
        );
      }

      registerCustomMesh(bellPivot, mergeSafe(bellParts), materials.bronzeBell, "great-bell-body");
      registerCustomMesh(bellPivot, mergeSafe(bellGoldParts), materials.base.gildedGold, "great-bell-reliefs");
      tGroup.add(bellPivot);
      bellPivotGroup = bellPivot;

      // Swinging timber battering log (撞木) suspended on dual bronze chains at X_local = +1.34 (rest θ=+0.03rad => +0.232m gap clear of +0.530m medallion)
      const logPivot = new THREE.Group();
      logPivot.name = "v74-bell-striker-log-pivot";
      logPivot.position.set(1.34, 3.14, -0.1);
      logPivot.rotation.z = 0.03;
      const logWoodGeos: THREE.BufferGeometry[] = [
        new THREE.CylinderGeometry(0.105, 0.118, 1.24, 12)
          .toNonIndexed()
          .rotateZ(Math.PI * 0.5)
          .translate(0, -1.4, 0),
      ];
      const chainGeos: THREE.BufferGeometry[] = [
        new THREE.CylinderGeometry(0.016, 0.016, 1.36, 6).toNonIndexed().translate(-0.34, -0.7, 0),
        new THREE.CylinderGeometry(0.016, 0.016, 1.36, 6).toNonIndexed().translate(0.34, -0.7, 0),
        new THREE.CylinderGeometry(0.125, 0.125, 0.075, 12).toNonIndexed().rotateZ(Math.PI * 0.5).translate(-0.58, -1.4, 0),
        new THREE.CylinderGeometry(0.125, 0.125, 0.075, 12).toNonIndexed().rotateZ(Math.PI * 0.5).translate(0.58, -1.4, 0),
      ];
      registerCustomMesh(logPivot, mergeSafe(logWoodGeos), materials.base.timberDark, "bell-striker-log");
      registerCustomMesh(logPivot, mergeSafe(chainGeos), materials.bronzeBell, "bell-striker-chains");
      tGroup.add(logPivot);
      logPivotGroup = logPivot;

      lightAnchors.push({
        pos: [rec.anchor[0], 3.1, rec.anchor[2]],
        color: 0xffd79c,
        intensity: 2.2,
        distance: 14,
        decay: 1.4,
      });
    }

    const colGeos: THREE.BufferGeometry[] = [];
    for (const cx of [-1.42, 1.42]) {
      for (const cz of [-1.42, 1.42]) {
        colGeos.push(new THREE.CylinderGeometry(0.13, 0.15, 1.86, 10).toNonIndexed().translate(cx, 4.52, cz));
        colGeos.push(createBracketSet(cx, 5.25, cz, 0.72));
      }
    }
    colGeos.push(
      box(3.0, 0.48, 0.1, 0, 3.83, 1.45),
      box(3.0, 0.48, 0.1, 0, 3.83, -1.45),
      box(0.1, 0.48, 2.8, -1.45, 3.83, 0),
      box(0.1, 0.48, 2.8, 1.45, 3.83, 0),
      // Upper eave tie beams spanning corner columns cleanly
      box(3.04, 0.2, 0.2, 0, 5.24, 1.42),
      box(3.04, 0.2, 0.2, 0, 5.24, -1.42),
      box(0.2, 0.2, 2.64, -1.42, 5.24, 0),
      box(0.2, 0.2, 2.64, 1.42, 5.24, 0),
    );
    registerCustomMesh(tGroup, mergeSafe(colGeos), materials.base.timberCrimson, `${kind}-2f-columns-rails`);

    const lowerRoof = createCurvedCuanshanRoof(2.38, 2.38, 3.32, 0.76, 0.74, 0.28, 0.24);
    const upperRoof = createCurvedCuanshanRoof(2.14, 2.14, 5.44, 1.62, 0.8, 0.38, 0.28);
    registerCustomMesh(tGroup, mergeSafe([lowerRoof.tileGeo, upperRoof.tileGeo]), materials.base.roofTileGrey, `${kind}-curved-tiles`);
    registerCustomMesh(tGroup, mergeSafe([lowerRoof.soffitGeo, upperRoof.soffitGeo]), materials.base.timberDark, `${kind}-soffit-rafters`);
    registerCustomMesh(tGroup, mergeSafe([lowerRoof.ridgeGeo, upperRoof.ridgeGeo]), materials.base.ridgeTrim, `${kind}-curved-ridges`);
    registerCustomMesh(tGroup, mergeSafe([lowerRoof.goldGeo, upperRoof.goldGeo]), materials.base.gildedGold, `${kind}-finials-bells`);

    if (kind === "drum") {
      const drumBody = new THREE.CylinderGeometry(0.56, 0.56, 1.05, 16).toNonIndexed();
      drumBody.rotateZ(Math.PI * 0.5);
      drumBody.translate(0, 4.5, 0);
      registerCustomMesh(tGroup, drumBody, materials.lacquerDrum, "drum-instrument");
      const drumFrame = mergeSafe([
        box(0.12, 0.96, 0.12, 0, 4.07, -0.68),
        box(0.12, 0.96, 0.12, 0, 4.07, 0.68),
      ]);
      registerCustomMesh(tGroup, drumFrame, materials.base.timberDark, "drum-rack");
      tGroup.add(createPlaqueBoard("暮鼓楼", 1.35, 0.42, 0, 5.2, 1.565, 0, materials, rawDisposables));
    } else {
      tGroup.add(createPlaqueBoard("晨钟楼", 1.35, 0.42, 0, 5.2, 1.565, 0, materials, rawDisposables));
    }

    root.add(tGroup);
    buildingGroups.set(id, tGroup);
  }

  // ============================================================================
  // F. #18 东碑亭 & #19 西碑亭 + #25 松风亭 & #26 竹影静修亭（真实反宇飞檐四角攒尖亭）
  // ============================================================================
  for (const pavId of ["#18", "#19", "#25", "#26"] as const) {
    const rec = findV74BuildingById(pavId);
    const pGroup = new THREE.Group();
    pGroup.name = `building-${pavId}-pavilion`;
    pGroup.position.set(...rec.anchor);
    pGroup.rotation.y = THREE.MathUtils.degToRad(rec.rotYDeg);

    const isStele = pavId === "#18" || pavId === "#19";
    const styloW = rec.stylobate.width;
    const styloH = rec.stylobate.height;
    registerCustomMesh(pGroup, box(styloW, styloH, styloW, 0, styloH * 0.5, 0), materials.base.granite, `${pavId}-stylobate`, castShadow, true);

    const stepCount = isStele ? 3 : 2;
    const stepRun = isStele ? 0.35 : 0.38;
    const totalRun = stepCount * stepRun;
    pushUnifiedBuildingStairs(pGroup, {
      id: `${pavId}-stairs`,
      label: `${rec.name}石阶`,
      start: [0, isStele ? 0.032 : 0.0, styloW * 0.5 + totalRun],
      end: [0, styloH, styloW * 0.5],
      width: 2.0,
      stepCount,
      cheekWidth: 0.22,
      cheekAboveTread: 0.12,
      skirtDepth: styloH + 0.08,
    });

    const cOff = rec.bodySize.width * 0.5 - 0.16;
    const colH = isStele ? 2.85 : 2.65;
    const shaftH = colH - 0.11;
    const beamY = styloH + 0.14 + colH;
    const colGeos: THREE.BufferGeometry[] = [];
    const plinthGeos: THREE.BufferGeometry[] = [];
    for (const cx of [-cOff, cOff]) {
      for (const cz of [-cOff, cOff]) {
        plinthGeos.push(box(0.42, 0.14, 0.42, cx, styloH + 0.07, cz));
        colGeos.push(new THREE.CylinderGeometry(0.13, 0.15, shaftH, 10).toNonIndexed().translate(cx, styloH + 0.14 + shaftH * 0.5, cz));
        colGeos.push(createBracketSet(cx, beamY - 0.11 - 0.275 * 0.72, cz, 0.72));
      }
    }
    colGeos.push(
      box(cOff * 2 + 0.22, 0.22, 0.22, 0, beamY, cOff),
      box(cOff * 2 + 0.22, 0.22, 0.22, 0, beamY, -cOff),
      box(0.22, 0.22, cOff * 2 - 0.23, -cOff, beamY, 0),
      box(0.22, 0.22, cOff * 2 - 0.23, cOff, beamY, 0),
    );
    registerCustomMesh(pGroup, mergeSafe(plinthGeos), materials.base.granite, `${pavId}-plinths`);
    registerCustomMesh(pGroup, mergeSafe(colGeos), materials.base.timberCrimson, `${pavId}-columns-beams`);

    const roof = createCurvedCuanshanRoof(cOff + 0.72, cOff + 0.72, beamY + 0.1, 1.62, 0.78, 0.36, 0.28);
    registerCustomMesh(pGroup, roof.tileGeo, materials.base.roofTileGrey, `${pavId}-curved-tiles`);
    registerCustomMesh(pGroup, roof.soffitGeo, materials.base.timberDark, `${pavId}-soffit-rafters`);
    registerCustomMesh(pGroup, roof.ridgeGeo, materials.base.ridgeTrim, `${pavId}-curved-ridges`);
    registerCustomMesh(pGroup, roof.goldGeo, materials.base.gildedGold, `${pavId}-finial-bells`);

    if (isStele) {
      const steleGeo = mergeSafe([
        box(1.15, 0.42, 0.72, 0, styloH + 0.21, 0),
        box(0.84, 1.55, 0.24, 0, styloH + 1.18, 0),
        new THREE.CylinderGeometry(0.44, 0.44, 0.26, 12).toNonIndexed().rotateX(Math.PI * 0.5).translate(0, styloH + 2.0, 0),
      ]);
      registerCustomMesh(pGroup, steleGeo, materials.base.granite, `${pavId}-stele`);
    } else {
      const bench = mergeSafe([
        box(cOff * 1.7, 0.1, 0.44, 0, styloH + 0.42, -cOff + 0.12),
        box(0.44, 0.1, cOff * 1.5, -cOff + 0.12, styloH + 0.42, 0),
        box(0.44, 0.1, cOff * 1.5, cOff - 0.12, styloH + 0.42, 0),
      ]);
      registerCustomMesh(pGroup, bench, materials.base.timberDark, `${pavId}-seating`);
    }

    pGroup.add(createPlaqueBoard(rec.plaqueTitle, 1.25, 0.38, 0, beamY - 0.06, cOff + 0.16, 0, materials, rawDisposables));
    root.add(pGroup);
    buildingGroups.set(pavId, pGroup);
  }

  // ============================================================================
  // G. #24 灵云宝塔（7层八角反宇飞檐宝塔 + 相轮塔刹 + 首层雕刻金像佛龛）
  // ============================================================================
  {
    const rec = findV74BuildingById("#24");
    const pagGroup = new THREE.Group();
    pagGroup.name = "building-#24-lingyun-pagoda";
    pagGroup.position.set(...rec.anchor);

    registerCustomMesh(pagGroup, box(8.0, 0.6, 8.0, 0, 0.3, 0), materials.base.granite, "pagoda-xumi-stylobate", castShadow, true);
    pushUnifiedBuildingStairs(pagGroup, {
      id: "pagoda-front-stairs",
      label: "灵云宝塔石阶",
      start: [0, 0, 5.5],
      end: [0, 0.6, 4.0],
      width: 2.6,
      stepCount: 4,
      cheekWidth: 0.24,
      cheekAboveTread: 0.14,
      skirtDepth: 0.45,
    });
    const pagPost = createWangzhuNewelPostGeometry(0.14, 0.68);
    const pagRailGeos: THREE.BufferGeometry[] = [];
    // Bay-by-bay balustrade panels strictly clear of Wangzhu posts (half-width 0.14m)
    const addPagBayX = (xA: number, xB: number, zCoord: number) => {
      const clearW = Math.abs(xB - xA) - 0.28;
      if (clearW > 0.12) {
        pagRailGeos.push(box(clearW, 0.46, 0.18, (xA + xB) * 0.5, 0.85, zCoord));
      }
    };
    const addPagBayZ = (zA: number, zB: number, xCoord: number) => {
      const clearD = Math.abs(zB - zA) - 0.28;
      if (clearD > 0.12) {
        pagRailGeos.push(box(0.18, 0.46, clearD, xCoord, 0.85, (zA + zB) * 0.5));
      }
    };
    const pagFrontXs = [-3.88, -2.72, -1.55];
    for (let i = 0; i < pagFrontXs.length - 1; i++) {
      addPagBayX(pagFrontXs[i], pagFrontXs[i + 1], 3.88);
      addPagBayX(-pagFrontXs[i + 1], -pagFrontXs[i], 3.88);
    }
    const pagBackXs = [-3.88, -1.94, 0, 1.94, 3.88];
    for (let i = 0; i < pagBackXs.length - 1; i++) {
      addPagBayX(pagBackXs[i], pagBackXs[i + 1], -3.88);
    }
    const pagSideZs = [-3.88, -1.94, 0, 1.94, 3.88];
    for (let i = 0; i < pagSideZs.length - 1; i++) {
      addPagBayZ(pagSideZs[i], pagSideZs[i + 1], -3.88);
      addPagBayZ(pagSideZs[i], pagSideZs[i + 1], 3.88);
    }
    for (const px of [-3.88, -2.72, -1.55, 1.55, 2.72, 3.88]) {
      pagRailGeos.push(pagPost.clone().translate(px, 0.6, 3.88));
    }
    for (const px of pagBackXs) {
      pagRailGeos.push(pagPost.clone().translate(px, 0.6, -3.88));
    }
    for (const pz of [-1.94, 0, 1.94]) {
      pagRailGeos.push(pagPost.clone().translate(-3.88, 0.6, pz));
      pagRailGeos.push(pagPost.clone().translate(3.88, 0.6, pz));
    }
    pagPost.dispose();
    registerCustomMesh(pagGroup, mergeSafe(pagRailGeos), materials.base.granite, "pagoda-podium-rails");
    registerCustomMesh(pagGroup, box(3.4, 0.04, 3.4, 0, 0.61, 0), materials.base.interiorFloor, "pagoda-1f-floor", false, true);

    const walls1F = mergeSafe([
      box(5.4, 3.2, 0.45, 0, 2.2, -2.45),
      box(0.45, 3.2, 5.0, -2.45, 2.2, 0),
      box(0.45, 3.2, 5.0, 2.45, 2.2, 0),
      box(1.8, 3.2, 0.45, -1.8, 2.2, 2.45),
      box(1.8, 3.2, 0.45, 1.8, 2.2, 2.45),
      box(2.0, 0.68, 0.45, 0, 3.46, 2.45),
    ]);
    registerCustomMesh(pagGroup, walls1F, materials.base.plasterOchre, "pagoda-1f-walls");

    const pagSanctuary = buildV74HallSanctuaryProps("#24", 0.63, materials, castShadow);
    subDisposers.push(pagSanctuary.dispose);
    lodNodes.push(...pagSanctuary.lodNodes);
    pushLocalLightAnchors(rec.anchor, 0, pagSanctuary.lightAnchors);
    pagGroup.add(pagSanctuary.group);
    pagGroup.add(createPlaqueBoard("灵云宝塔", 1.5, 0.44, 0, 3.46, 2.74, 0, materials, rawDisposables));

    const tiersHigh = new THREE.Group();
    const tiersLow = new THREE.Group();
    const bodyGeosHi: THREE.BufferGeometry[] = [];
    const woodGeosHi: THREE.BufferGeometry[] = [];
    const tileGeosHi: THREE.BufferGeometry[] = [];
    const ridgeGeosHi: THREE.BufferGeometry[] = [];
    const goldGeosHi: THREE.BufferGeometry[] = [];

    let curY = 3.7;
    for (let tier = 0; tier < 7; tier++) {
      const radius = 3.05 - tier * 0.25;
      const tierH = tier === 0 ? 0.45 : Math.max(1.5, 2.25 - tier * 0.13);
      if (tier > 0) {
        const cyl = new THREE.CylinderGeometry(radius * 0.78, radius * 0.84, tierH, 8).toNonIndexed();
        cyl.rotateY(Math.PI / 8);
        cyl.translate(0, curY + tierH * 0.5, 0);
        bodyGeosHi.push(cyl);

        // Arched wooden window frames on N/S/E/W faces of each octagonal tier
        for (let f = 0; f < 4; f++) {
          const ang = (f * Math.PI) / 2;
          const dist = radius * 0.78;
          woodGeosHi.push(
            box(0.55, 0.85, 0.12, Math.sin(ang) * dist, curY + tierH * 0.48, Math.cos(ang) * dist, 0, ang, 0),
          );
        }
      }
      const eaveY = curY + (tier === 0 ? 0 : tierH);
      const octPack = createOctagonalPagodaEaveTier(radius * 0.76, radius * 1.24, eaveY - 0.05, 0.64, 0.24);
      tileGeosHi.push(octPack.tileGeo);
      woodGeosHi.push(octPack.soffitGeo);
      ridgeGeosHi.push(octPack.ridgeGeo);
      goldGeosHi.push(octPack.goldGeo);
      curY = eaveY + 0.52;
    }

    // Authentic 相轮塔刹 (lotus base + 7 bronze rings + flaming jewel tip)
    goldGeosHi.push(
      new THREE.CylinderGeometry(0.56, 0.78, 0.42, 12).toNonIndexed().translate(0, curY + 0.21, 0),
      new THREE.CylinderGeometry(0.1, 0.14, 2.45, 10).toNonIndexed().translate(0, curY + 1.55, 0),
      new THREE.SphereGeometry(0.24, 12, 10).toNonIndexed().translate(0, curY + 2.86, 0),
    );
    for (let r = 0; r < 7; r++) {
      goldGeosHi.push(
        new THREE.TorusGeometry(0.32 - r * 0.025, 0.032, 6, 16).toNonIndexed().rotateX(Math.PI * 0.5).translate(0, curY + 0.78 + r * 0.22, 0),
      );
    }

    const hiBodyMesh = new THREE.Mesh(mergeSafe(bodyGeosHi), materials.base.plasterOchre);
    const hiWoodMesh = new THREE.Mesh(mergeSafe(woodGeosHi), materials.base.timberDark);
    const hiRoofMesh = new THREE.Mesh(mergeSafe(tileGeosHi), materials.base.roofTileGrey);
    const hiRidgeMesh = new THREE.Mesh(mergeSafe(ridgeGeosHi), materials.base.ridgeTrim);
    const hiGoldMesh = new THREE.Mesh(mergeSafe(goldGeosHi), materials.base.gildedGold);
    rawDisposables.push(
      hiBodyMesh.geometry,
      hiWoodMesh.geometry,
      hiRoofMesh.geometry,
      hiRidgeMesh.geometry,
      hiGoldMesh.geometry,
    );
    hiBodyMesh.castShadow = castShadow;
    hiRoofMesh.castShadow = castShadow;
    tiersHigh.add(hiBodyMesh, hiWoodMesh, hiRoofMesh, hiRidgeMesh, hiGoldMesh);

    // Simplified low-detail pagoda silhouette (> 70m)
    const lowSpireGeo = new THREE.ConeGeometry(2.8, 14.5, 8).toNonIndexed().translate(0, 11.2, 0);
    rawDisposables.push(lowSpireGeo);
    tiersLow.add(new THREE.Mesh(lowSpireGeo, materials.base.roofTileGrey));

    const pagLod = new THREE.LOD();
    pagLod.addLevel(tiersHigh, 0);
    pagLod.addLevel(tiersLow, 70);
    pagGroup.add(pagLod);
    lodNodes.push(pagLod);

    root.add(pagGroup);
    buildingGroups.set("#24", pagGroup);
  }

  // ============================================================================
  // H. #27 北侧后山门（[0, 1.8, -59.5] · 真实双曲歇山坡顶 + 雀替门框）
  // ============================================================================
  {
    const rec = findV74BuildingById("#27");
    const rgGroup = new THREE.Group();
    rgGroup.name = "building-#27-rear-mountain-gate";
    rgGroup.position.set(...rec.anchor);

    registerCustomMesh(rgGroup, box(7.6, 0.24, 3.2, 0, 0.12, 0), materials.base.granite, "rear-gate-stylobate", castShadow, true);

    const rgBrick = mergeSafe([
      box(2.0, 0.85, 2.4, -2.4, 0.665, 0),
      box(2.0, 0.85, 2.4, 2.4, 0.665, 0),
    ]);
    const rgPlaster = mergeSafe([
      box(1.94, 1.94, 2.18, -2.4, 2.06, 0),
      box(1.94, 1.94, 2.18, 2.4, 2.06, 0),
      box(2.86, 0.24, 2.14, 0, 2.92, 0),
    ]);
    registerCustomMesh(rgGroup, rgBrick, materials.base.brickBase, "rear-gate-brick");
    registerCustomMesh(rgGroup, rgPlaster, materials.base.plasterOchre, "rear-gate-plaster");

    const rgCols: THREE.BufferGeometry[] = [];
    for (const cx of [-3.3, -1.46, 1.46, 3.3]) {
      for (const cz of [-1.15, 1.15]) {
        rgCols.push(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 10).toNonIndexed().translate(cx, 1.64, cz));
      }
      if (Math.abs(cx) < 2.0) {
        rgCols.push(box(0.45, 0.28, 2.04, cx > 0 ? 1.18 : -1.18, 2.74, 0));
      }
      rgCols.push(box(0.24, 0.24, 2.04, cx, 3.16, 0));
    }
    rgCols.push(
      box(6.88, 0.24, 0.24, 0, 3.16, 1.15),
      box(6.88, 0.24, 0.24, 0, 3.16, -1.15),
    );
    registerCustomMesh(rgGroup, mergeSafe(rgCols), materials.base.timberCrimson, "rear-gate-pillars");

    // Recessed dark-timber Pingbanfang & eave frieze sealing beam top (Y=3.28) cleanly up into curved xieshan soffit
    const rgFrieze = mergeSafe([
      box(6.88, 0.18, 0.22, 0, 3.37, 1.13),
      box(6.88, 0.18, 0.22, 0, 3.37, -1.13),
      box(0.22, 0.18, 2.04, -3.29, 3.37, 0),
      box(0.22, 0.18, 2.04, 3.29, 3.37, 0),
    ]);
    registerCustomMesh(rgGroup, rgFrieze, materials.base.timberDark, "rear-gate-eave-frieze");

    const rgRoof = createCurvedXieshanRoof({
      style: "xieshan",
      spanWidth: 8.6,
      spanDepth: 3.9,
      eaveY: 3.34,
      ridgeY: 4.62,
      feiyanLift: 0.28,
      juzheSag: 0.24,
      withChiwen: true,
      chiwenScale: 0.72,
    });
    registerCustomMesh(rgGroup, rgRoof.tileGeo, materials.base.roofTileGrey, "rear-gate-curved-tiles");
    registerCustomMesh(rgGroup, rgRoof.soffitGeo, materials.base.timberDark, "rear-gate-soffit-rafters");
    registerCustomMesh(rgGroup, rgRoof.ridgeGeo, materials.base.ridgeTrim, "rear-gate-curved-ridges");
    if (rgRoof.gableGeo) {
      registerCustomMesh(rgGroup, rgRoof.gableGeo, materials.base.plasterOchre, "rear-gate-gables");
    }
    registerCustomMesh(rgGroup, rgRoof.goldGeo, materials.base.gildedGold, "rear-gate-chiwen-bells");

    rgGroup.add(createPlaqueBoard("慈云北门", 1.55, 0.44, 0, 3.12, 1.35, 0, materials, rawDisposables));
    rgGroup.add(createPlaqueBoard("通天云径", 1.55, 0.44, 0, 3.12, -1.35, Math.PI, materials, rawDisposables));

    root.add(rgGroup);
    buildingGroups.set("#27", rgGroup);
  }

  // ============================================================================
  // I. PLAT-CLOUD-01 云海静修台（[-8.0, 38.0, -214.0] · 24m×18m 扩建高山之巅广场 + 深山崖石基 + 望柱莲花石栏 + 观海静修亭 + 观云石凳禅垫）
  // ============================================================================
  {
    const cp = V74_CLOUD_PLATFORM;
    const halfW = cp.width * 0.5; // 12.0m
    const halfD = cp.depth * 0.5; // 9.0m
    const cpGroup = new THREE.Group();
    cpGroup.name = "PLAT-CLOUD-01-cloud-sea-meditation-platform";
    cpGroup.position.set(...cp.anchor);

    registerCustomMesh(cpGroup, box(cp.width, 0.85, cp.depth, 0, -0.425, 0), materials.base.bluestone, "cloud-plat-deck", castShadow, true);

    // Granite outer border trim framing the 24m x 18m summit deck
    const borderTrim = mergeSafe([
      box(cp.width, 0.03, 0.65, 0, 0.004, -halfD + 0.325),
      box(9.8, 0.03, 0.65, -7.1, 0.004, halfD - 0.325),
      box(9.8, 0.03, 0.65, 7.1, 0.004, halfD - 0.325),
      box(0.65, 0.03, cp.depth - 1.3, -halfW + 0.325, 0.004, 0),
      box(0.65, 0.03, cp.depth - 1.3, halfW - 0.325, 0.004, 0),
    ]);
    registerCustomMesh(cpGroup, borderTrim, materials.base.granite, "cloud-plat-granite-border", false, true);

    // Sculpted multi-tiered mountain peak granite cliff foundation reaching -24m down into the peak & sea of clouds
    const cliffRockParts: THREE.BufferGeometry[] = [
      box(cp.width + 0.9, 1.5, cp.depth + 0.9, 0, -1.55, 0),
      box(cp.width + 2.2, 4.4, cp.depth + 2.2, 0, -4.4, 0),
      box(cp.width + 4.4, 6.2, cp.depth + 4.4, 0, -9.6, 0),
      box(cp.width + 7.6, 7.2, cp.depth + 7.6, 0, -16.1, 0),
      box(cp.width + 11.4, 7.6, cp.depth + 11.4, 0, -23.2, 0),
    ];
    const rockSpurs: Array<[number, number, number, number, number, number, number]> = [
      [-11.8, -5.2, -8.8, 6.4, 11.2, 5.8, 0.28],
      [11.9, -5.4, -8.6, 6.2, 11.0, 5.8, -0.35],
      [-12.2, -5.8, 7.2, 6.0, 11.4, 5.4, 0.52],
      [12.1, -5.6, 7.4, 6.2, 11.2, 5.5, -0.44],
      [0.0, -6.4, -9.8, 11.4, 12.6, 5.6, 0.14],
      [-6.5, -11.8, -10.4, 8.8, 14.4, 7.4, 0.41],
      [6.8, -12.2, -10.1, 8.6, 14.2, 7.2, -0.26],
      [-13.4, -12.0, -0.8, 7.8, 14.8, 8.8, 0.68],
      [13.4, -12.2, -0.6, 7.8, 14.6, 8.6, -0.58],
      [-9.2, -17.8, 8.6, 8.4, 13.8, 7.2, 0.34],
      [9.4, -18.0, 8.4, 8.4, 13.8, 7.0, -0.48],
      [0.0, -19.2, -11.6, 12.8, 14.5, 7.6, 0.08],
      [-14.8, -18.5, -6.4, 8.2, 14.2, 8.4, 0.72],
      [14.8, -18.6, -6.2, 8.2, 14.2, 8.4, -0.66],
    ];
    for (const [rx, ry, rz, sx, sy, sz, rot] of rockSpurs) {
      const crag = new THREE.DodecahedronGeometry(0.5, 1).toNonIndexed();
      crag.scale(sx, sy, sz);
      crag.rotateY(rot);
      crag.translate(rx, ry, rz);
      cliffRockParts.push(crag);
    }
    registerCustomMesh(cpGroup, mergeSafe(cliffRockParts), materials.mountainRock, "cloud-plat-cliff-base");

    // Etched dual-ring lotus meditation mandala centered in front of 观海静修亭 (Z_local = +1.8)
    const mandalaParts: THREE.BufferGeometry[] = [];
    const outerRing = new THREE.RingGeometry(3.75, 3.98, 48).toNonIndexed();
    outerRing.rotateX(-Math.PI / 2);
    outerRing.translate(0, 0.01, 1.8);
    const innerRing = new THREE.RingGeometry(2.05, 2.22, 40).toNonIndexed();
    innerRing.rotateX(-Math.PI / 2);
    innerRing.translate(0, 0.01, 1.8);
    mandalaParts.push(outerRing, innerRing);
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const spoke = box(0.12, 0.012, 1.56, Math.sin(ang) * 2.98, 0.008, 1.8 + Math.cos(ang) * 2.98, 0, ang, 0);
      mandalaParts.push(spoke);
    }
    registerCustomMesh(cpGroup, mergeSafe(mandalaParts), materials.base.granite, "cloud-plat-meditation-circle", false, true);

    // 6 woven Zen meditation cushions (禅修蒲团) flanking the mandala ring, leaving central X aisle unobstructed
    const cushionParts: THREE.BufferGeometry[] = [];
    const cushionAnglesDeg = [52, 108, 148, -52, -108, -148];
    for (const deg of cushionAnglesDeg) {
      const rad = THREE.MathUtils.degToRad(deg);
      const cx = Math.sin(rad) * 3.05;
      const cz = 1.8 + Math.cos(rad) * 3.05;
      cushionParts.push(
        new THREE.CylinderGeometry(0.36, 0.4, 0.09, 14).toNonIndexed().translate(cx, 0.045, cz),
      );
    }
    registerCustomMesh(cpGroup, mergeSafe(cushionParts), materials.base.plasterOchre, "cloud-plat-meditation-cushions", castShadow, false);

    // 4 carved granite cliff-overlook benches along E & W promenades (X_local = ±10.1, Z_local = ±2.2)
    const benchParts: THREE.BufferGeometry[] = [];
    for (const bx of [-10.1, 10.1] as const) {
      for (const bz of [-2.2, 2.2] as const) {
        benchParts.push(
          box(0.56, 0.09, 2.15, bx, 0.44, bz),
          box(0.42, 0.39, 0.24, bx, 0.195, bz - 0.76),
          box(0.42, 0.39, 0.24, bx, 0.195, bz + 0.76),
        );
      }
    }
    registerCustomMesh(cpGroup, mergeSafe(benchParts), materials.base.granite, "cloud-plat-viewing-benches", castShadow, true);

    // Sculpted lotus-post granite balustrade around 24m x 18m rim, leaving wide 4.4m South entrance (X_local in [-2.2, +2.2]) open
    // Every rail beam & vertical baluster is trimmed strictly inside adjacent Wangzhu post faces (zero Z-fighting or pass-through!)
    const railX = halfW - 0.14; // 11.86
    const railZ = halfD - 0.14; // 8.86
    const postHalf = 0.15;
    const railParts: THREE.BufferGeometry[] = [];
    const postGeo = createWangzhuNewelPostGeometry(postHalf, 1.16);

    const addCloudBayX = (x0: number, x1: number, zPos: number) => {
      const a = x0 + postHalf;
      const b = x1 - postHalf;
      const clearW = b - a;
      if (clearW <= 0.2) return;
      const midX = (a + b) * 0.5;
      railParts.push(
        box(clearW, 0.22, 0.22, midX, 0.11, zPos),
        box(clearW, 0.12, 0.2, midX, 0.96, zPos),
      );
      for (const f of [0.33, 0.67]) {
        railParts.push(box(0.13, 0.68, 0.12, a + clearW * f, 0.56, zPos));
      }
    };
    const addCloudBayZ = (z0: number, z1: number, xPos: number) => {
      const a = z0 + postHalf;
      const b = z1 - postHalf;
      const clearD = b - a;
      if (clearD <= 0.2) return;
      const midZ = (a + b) * 0.5;
      railParts.push(
        box(0.22, 0.22, clearD, xPos, 0.11, midZ),
        box(0.2, 0.12, clearD, xPos, 0.96, midZ),
      );
      for (const f of [0.33, 0.67]) {
        railParts.push(box(0.12, 0.68, 0.13, xPos, 0.56, a + clearD * f));
      }
    };

    const northPostXs = Array.from({ length: 11 }, (_, i) => -railX + (i * (railX * 2)) / 10);
    for (let i = 0; i < northPostXs.length; i++) {
      railParts.push(postGeo.clone().translate(northPostXs[i], 0, -railZ));
      if (i < northPostXs.length - 1) addCloudBayX(northPostXs[i], northPostXs[i + 1], -railZ);
    }

    const southRightXs = [2.26, 4.66, 7.06, 9.46, railX];
    const southLeftXs = [...southRightXs].reverse().map((v) => -v);
    for (let i = 0; i < southLeftXs.length; i++) {
      railParts.push(postGeo.clone().translate(southLeftXs[i], 0, railZ));
      if (i < southLeftXs.length - 1) addCloudBayX(southLeftXs[i], southLeftXs[i + 1], railZ);
    }
    for (let i = 0; i < southRightXs.length; i++) {
      railParts.push(postGeo.clone().translate(southRightXs[i], 0, railZ));
      if (i < southRightXs.length - 1) addCloudBayX(southRightXs[i], southRightXs[i + 1], railZ);
    }

    const sidePostZs = Array.from({ length: 9 }, (_, i) => -railZ + (i * (railZ * 2)) / 8);
    for (let i = 0; i < sidePostZs.length; i++) {
      if (i > 0 && i < sidePostZs.length - 1) {
        railParts.push(postGeo.clone().translate(-railX, 0, sidePostZs[i]));
        railParts.push(postGeo.clone().translate(railX, 0, sidePostZs[i]));
      }
      if (i < sidePostZs.length - 1) {
        addCloudBayZ(sidePostZs[i], sidePostZs[i + 1], -railX);
        addCloudBayZ(sidePostZs[i], sidePostZs[i + 1], railX);
      }
    }
    postGeo.dispose();
    registerCustomMesh(cpGroup, mergeSafe(railParts), materials.stoneParapet, "cloud-plat-lotus-balustrades");

    // Proportionally scaled Timber Zen Overlook Pavilion (观海静修亭) on north overlook (Z_local = -4.2)
    const pavZ = -4.2;
    const pavHalfX = 3.15;
    const pavHalfZ = 2.35;
    const pavColH = 3.45;
    const pavShaftH = pavColH - 0.12;
    const pavBeamY = 0.16 + pavColH;
    const pavPlinths: THREE.BufferGeometry[] = [];
    const pavCols: THREE.BufferGeometry[] = [];
    for (const cx of [-pavHalfX, pavHalfX]) {
      for (const cz of [pavZ - pavHalfZ, pavZ + pavHalfZ]) {
        pavPlinths.push(box(0.5, 0.16, 0.5, cx, 0.08, cz));
        pavCols.push(new THREE.CylinderGeometry(0.155, 0.175, pavShaftH, 10).toNonIndexed().translate(cx, 0.16 + pavShaftH * 0.5, cz));
        pavCols.push(createBracketSet(cx, pavBeamY - 0.12 - 0.275 * 0.85, cz, 0.85));
      }
    }
    pavCols.push(
      box(pavHalfX * 2 + 0.26, 0.26, 0.26, 0, pavBeamY, pavZ + pavHalfZ),
      box(pavHalfX * 2 + 0.26, 0.26, 0.26, 0, pavBeamY, pavZ - pavHalfZ),
      box(0.26, 0.26, pavHalfZ * 2 - 0.27, -pavHalfX, pavBeamY, pavZ),
      box(0.26, 0.26, pavHalfZ * 2 - 0.27, pavHalfX, pavBeamY, pavZ),
    );
    registerCustomMesh(cpGroup, mergeSafe(pavPlinths), materials.base.granite, "cloud-pav-plinths");
    registerCustomMesh(cpGroup, mergeSafe(pavCols), materials.base.timberCrimson, "cloud-pav-columns-beams");

    const pavRoof = createCurvedCuanshanRoof(pavHalfX + 0.85, pavHalfZ + 0.85, pavBeamY + 0.12, 2.05, 0.92, 0.42, 0.3);
    pavRoof.tileGeo.translate(0, 0, pavZ);
    pavRoof.soffitGeo.translate(0, 0, pavZ);
    pavRoof.ridgeGeo.translate(0, 0, pavZ);
    pavRoof.goldGeo.translate(0, 0, pavZ);
    registerCustomMesh(cpGroup, pavRoof.tileGeo, materials.base.roofTileGrey, "cloud-pav-roof-tiles");
    registerCustomMesh(cpGroup, pavRoof.soffitGeo, materials.base.timberDark, "cloud-pav-soffit-rafters");
    registerCustomMesh(cpGroup, pavRoof.ridgeGeo, materials.base.ridgeTrim, "cloud-pav-ridges");
    registerCustomMesh(cpGroup, pavRoof.goldGeo, materials.base.gildedGold, "cloud-pav-finial-bells");
    cpGroup.add(createPlaqueBoard("观海静修亭", 1.85, 0.5, 0, pavBeamY - 0.05, pavZ + pavHalfZ + 0.18, 0, materials, rawDisposables));

    // Summit bronze incense cauldron inside overlook pavilion
    const brazierGeo = mergeSafe([
      new THREE.CylinderGeometry(0.5, 0.62, 0.54, 12).toNonIndexed().translate(0, 0.27, pavZ),
      new THREE.CylinderGeometry(0.42, 0.3, 0.38, 12).toNonIndexed().translate(0, 0.72, pavZ),
    ]);
    registerCustomMesh(cpGroup, brazierGeo, materials.base.bronze, "cloud-plat-summit-censer");

    // Warm summit pavilion lantern anchor for pooled sunrise/sunset ambiance
    lightAnchors.push({
      pos: [cp.anchor[0], cp.anchor[1] + 3.4, cp.anchor[2] + pavZ],
      color: 0xffe1b4,
      intensity: 2.4,
      distance: 18,
      decay: 1.35,
    });

    root.add(cpGroup);
  }

  // ============================================================================
  // J. Twin Courtyard Bronze Censers & Stone Lanterns (flanking axis cleanly outside roadways)
  // ============================================================================
  {
    const decorGroup = new THREE.Group();
    decorGroup.name = "v74-courtyard-censers-and-lanterns";

    for (const cx of [-3.8, 3.8]) {
      const censer = mergeSafe([
        box(1.1, 0.24, 1.1, cx, 0.12, -10.8),
        new THREE.CylinderGeometry(0.48, 0.36, 0.85, 14).toNonIndexed().translate(cx, 0.66, -10.8),
        new THREE.CylinderGeometry(0.56, 0.48, 0.2, 14).toNonIndexed().translate(cx, 1.15, -10.8),
      ]);
      registerCustomMesh(decorGroup, censer, materials.base.bronze, `courtyard-bronze-censer-${cx}`);
    }

    const lanternGlowGeo = new THREE.BoxGeometry(0.24, 0.22, 0.24).toNonIndexed().translate(0, 1.42, 0);
    const lanGeo = mergeSafe([
      box(0.46, 0.18, 0.46, 0, 0.09, 0),
      new THREE.CylinderGeometry(0.11, 0.14, 1.1, 8).toNonIndexed().translate(0, 0.72, 0),
      box(0.42, 0.32, 0.42, 0, 1.42, 0),
      new THREE.ConeGeometry(0.46, 0.32, 4).toNonIndexed().rotateY(Math.PI * 0.25).translate(0, 1.74, 0),
    ]);
    rawDisposables.push(lanGeo);
    const lanInst = new THREE.InstancedMesh(lanGeo, materials.base.granite, V74_COURTYARD_LANTERN_POSITIONS.length);
    lanInst.name = "v74-stone-lanterns";
    lanInst.castShadow = castShadow;

    rawDisposables.push(lanternGlowGeo);
    const lanternFlameMat = new THREE.MeshStandardMaterial({
      color: 0xffd79c,
      emissive: 0xffa640,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const lanFlameInst = new THREE.InstancedMesh(lanternGlowGeo, lanternFlameMat, V74_COURTYARD_LANTERN_POSITIONS.length);
    lanFlameInst.name = "v74-stone-lantern-cores";

    const dummy = new THREE.Object3D();
    V74_COURTYARD_LANTERN_POSITIONS.forEach(([lx, ly, lz], idx) => {
      dummy.position.set(lx, ly, lz);
      dummy.updateMatrix();
      lanInst.setMatrixAt(idx, dummy.matrix);
      lanFlameInst.setMatrixAt(idx, dummy.matrix);
    });
    lanInst.instanceMatrix.needsUpdate = true;
    lanInst.computeBoundingSphere();
    lanFlameInst.instanceMatrix.needsUpdate = true;
    lanFlameInst.computeBoundingSphere();
    decorGroup.add(lanInst, lanFlameInst);
    root.add(decorGroup);

    subDisposers.push(() => {
      lanternFlameMat.dispose();
    });

    // Save reference via closure helper for night lantern modulation
    const updateLanternMaterial = (glowAmt: number) => {
      lanternFlameMat.emissiveIntensity = 0.2 + glowAmt * 2.4;
    };

    // ============================================================================
    // K. #28 静修院（东麓独立木构禅院组团：迎静门厅 + 大禅堂 + 4共修室 + 10个人静修室）
    // ============================================================================
    const med = buildV80MeditationCompound(materials, castShadow);
    subDisposers.push(med.dispose);
    lodNodes.push(...med.lodNodes);
    walkableFloorMeshes.push(...med.walkableFloorMeshes);
    for (const la of med.lightAnchors) {
      lightAnchors.push({
        pos: la.worldPos,
        color: la.color,
        intensity: la.intensity,
        distance: la.distance,
        decay: la.decay,
      });
    }
    root.add(med.group);
    buildingGroups.set("#28", med.group);

    // ============================================================================
    // L. 东中庭祈愿长廊（木构歇山廊亭 + 24 挂钩动态木质祈愿牌架）
    // ============================================================================
    const prayerPavilion = buildV80PrayerPavilion(materials, castShadow);
    subDisposers.push(prayerPavilion.dispose);
    walkableFloorMeshes.push(...prayerPavilion.walkableFloorMeshes);
    root.add(prayerPavilion.group);

    return {
      group: root,
      walkableFloorMeshes,
      lodNodes,
      buildingGroups,
      lightAnchors,
      builtBuildingCount: V74_BUILDINGS.length,
      cloudPlatformY: V74_CLOUD_PLATFORM.elevationY,
      refreshPrayerPlaques: prayerPavilion.refreshPlaques as (wishes: readonly V80PrayerWishItem[]) => void,
      updatePrayerPavilion: prayerPavilion.update,
      triggerBellStrike: (struckAtMs: number) => {
        if (struckAtMs - bellLastStruckAtMs < 450) return;
        bellLastStruckAtMs = struckAtMs;
      },
      updateBellAndLanterns: (nowMs: number, lanternGlow: number) => {
        updateLanternMaterial(lanternGlow);
        const dt = (nowMs - bellLastStruckAtMs) / 1000;
        if (dt >= 0 && dt < 6.5) {
          // rotZ > 0 pulls tip (-0.62,-1.40) toward +X away from bell; rotZ < 0 swings tip toward -X to kiss medallion (+0.530m)
          let logAngle = 0.03;
          let bellAngle = 0;
          if (dt < 0.16) {
            const p = dt / 0.16;
            logAngle = 0.03 + 0.17 * Math.sin(p * Math.PI * 0.5);
          } else if (dt < 0.28) {
            const p = (dt - 0.16) / 0.12;
            logAngle = 0.20 - 0.345 * p;
          } else {
            const post = dt - 0.28;
            logAngle = 0.03 - 0.175 * Math.exp(-post * 2.2) * Math.cos(post * 4.6);
            bellAngle = -0.045 * Math.exp(-post * 0.72) * Math.sin(post * 4.1);
          }
          if (logPivotGroup) logPivotGroup.rotation.z = logAngle;
          if (bellPivotGroup) bellPivotGroup.rotation.z = bellAngle;
        } else {
          if (logPivotGroup) logPivotGroup.rotation.z = 0.03;
          if (bellPivotGroup) bellPivotGroup.rotation.z = 0;
        }
      },
      dispose: () => {
        for (const fn of subDisposers) fn();
        for (const g of rawDisposables) g.dispose();
      },
    };
  }
}
