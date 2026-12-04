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
 * 构建石牌坊抱鼓石夹柱石座（前后滚鼓+须弥座底座）
 */
function createBaogushiPlinth(px: number, isInner: boolean): THREE.BufferGeometry {
  const s = isInner ? 1.0 : 0.88;
  const parts: THREE.BufferGeometry[] = [
    box(0.84 * s, 0.2, 1.38 * s, px, 0.1, 0),
    box(0.68 * s, 0.34, 0.72 * s, px, 0.37, 0),
  ];
  for (const zSign of [-1, 1] as const) {
    // Sculpted scroll drum stones front & back clamping the granite shaft
    const drum = new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.28 * s, 14).toNonIndexed();
    drum.rotateZ(Math.PI * 0.5);
    drum.translate(px, 0.44 * s, zSign * 0.44 * s);
    parts.push(drum);
    parts.push(box(0.32 * s, 0.24 * s, 0.32 * s, px, 0.28 * s, zSign * 0.42 * s));
  }
  return mergeSafe(parts);
}

/**
 * 构建雕刻雀替斜撑与斗拱支座（用于牌坊与后山门过梁下）
 */
function createBracketSet(x: number, y: number, z: number, scale = 1): THREE.BufferGeometry {
  return mergeSafe([
    box(0.46 * scale, 0.12 * scale, 0.36 * scale, x, y, z),
    box(0.66 * scale, 0.11 * scale, 0.46 * scale, x, y + 0.11 * scale, z),
    box(0.84 * scale, 0.11 * scale, 0.54 * scale, x, y + 0.22 * scale, z),
  ]);
}

export type BuiltV74Buildings = {
  group: THREE.Group;
  walkableFloorMeshes: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  buildingGroups: Map<string, THREE.Group>;
  builtBuildingCount: number;
  cloudPlatformY: number;
  dispose: () => void;
};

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
  const subDisposers: Array<() => void> = [];
  const rawDisposables: THREE.BufferGeometry[] = [];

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
    upgradeFrozenMainHallSanctuary(mainSanctuary.group, materials, castShadow, rawDisposables);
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
    upgradeFrozenGuanyinSanctuary(gySanctuary.group, materials, castShadow, rawDisposables);
    root.add(gySanctuary.group);
    buildingGroups.set("#04", gyWrapper);
  }

  // ============================================================================
  // B. #01 山门 + #02 天王殿 + #05 地藏殿 + #20 藏经阁 + 东西各配殿 (#06-#08, #13-#17, #21-#23)
  // ============================================================================
  mountSpecBuilding("#01", buildV74ShanmenSpec(), "云上梵境", false);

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
    for (const dir of [1, -1] as const) {
      for (const sx of [-1, 1] as const) {
        rails.push(box(5.4, 0.54, 0.22, sx * 5.2, 0.69, dir * 4.88));
      }
      rails.push(box(0.22, 0.54, 9.76, dir * 7.88, 0.69, 0));
    }
    const postProto = createWangzhuNewelPostGeometry(0.14, 0.7);
    for (const dir of [1, -1] as const) {
      for (const px of [-7.88, -5.2, -2.5, 2.5, 5.2, 7.88]) {
        rails.push(postProto.clone().translate(px, 0.42, dir * 4.88));
      }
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
    twStylo.add(twSanctuary.group);
    twGroup.parent?.add(twStylo);
  }

  mountSpecBuilding("#05", buildV74DizangHallSpec(), "地藏宝殿", true);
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
  // C. #09 入口四柱三间石牌坊（[0, 0, 66.0] · 方案9A 完整精雕花岗岩牌坊）
  // ============================================================================
  {
    const rec = findV74BuildingById("#09");
    const pfGroup = new THREE.Group();
    pfGroup.name = "building-#09-paifang";
    pfGroup.position.set(...rec.anchor);
    const stoneParts: THREE.BufferGeometry[] = [];
    const goldParts: THREE.BufferGeometry[] = [];

    // 4 Carved granite columns with Baogushi drum-stone clamping plinths, lotus collars & stone capitals
    const pillarXs = [-4.95, -1.9, 1.9, 4.95];
    for (let i = 0; i < pillarXs.length; i++) {
      const px = pillarXs[i];
      const isInner = i === 1 || i === 2;
      const shaftH = isInner ? 6.18 : 4.74;
      const rBot = isInner ? 0.26 : 0.22;
      const rTop = isInner ? 0.225 : 0.19;

      stoneParts.push(createBaogushiPlinth(px, isInner));
      // Lotus necking collar at column base
      stoneParts.push(
        new THREE.CylinderGeometry(rBot * 1.15, rBot * 1.32, 0.16, 12).toNonIndexed().translate(px, 0.62, 0),
      );
      // Tapered octagonal-like stone shaft (12 segs)
      stoneParts.push(
        new THREE.CylinderGeometry(rTop, rBot, shaftH, 12).toNonIndexed().translate(px, 0.7 + shaftH * 0.5, 0),
      );
      // Capital collar + stone Dougong corbel under roof eaves
      const capY = 0.7 + shaftH;
      stoneParts.push(createBracketSet(px, capY - 0.12, 0, isInner ? 1.05 : 0.9));
    }

    // Center bay carved crossbeams (大额枋, 花板, 小额枋, 雀替, 斗拱) leaving clear 3.80m x 4.50m opening!
    stoneParts.push(
      // Lower 大额枋 at Y=4.82 (clear underside Y = 4.56m >= 4.50m!)
      box(3.8, 0.52, 0.42, 0, 4.82, 0),
      // Upper 小额枋 at Y=6.32
      box(3.8, 0.4, 0.36, 0, 6.32, 0),
      // Carved relief Huaban panel & vertical struts flanking central plaque frame
      box(0.56, 1.02, 0.24, -1.48, 5.6, 0),
      box(0.56, 1.02, 0.24, 1.48, 5.6, 0),
      box(2.26, 0.98, 0.26, 0, 5.6, 0),
      // Center bay corner Queti brackets
      box(0.55, 0.34, 0.3, -1.46, 4.44, 0),
      box(0.55, 0.34, 0.3, 1.46, 4.44, 0),
      // Intermediate stone Dougong sets supporting center roof
      createBracketSet(-0.85, 6.52, 0, 0.85),
      createBracketSet(0, 6.52, 0, 0.92),
      createBracketSet(0.85, 6.52, 0, 0.85),
    );

    // Side bay crossbeams & relief panels leaving clear 1.90m x 3.20m openings!
    for (const sx of [-1, 1] as const) {
      const cx = sx * 3.425;
      stoneParts.push(
        box(3.05, 0.44, 0.36, cx, 3.68, 0),
        box(3.05, 0.34, 0.32, cx, 4.92, 0),
        box(2.45, 0.86, 0.2, cx, 4.3, 0),
        box(0.42, 0.28, 0.24, cx - 1.1, 3.36, 0),
        box(0.42, 0.28, 0.24, cx + 1.1, 3.36, 0),
        createBracketSet(cx, 5.1, 0, 0.8),
      );
      // Relief lotus discs on side Huaban panels
      for (const fz of [-0.12, 0.12]) {
        goldParts.push(
          new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12).toNonIndexed().rotateX(Math.PI * 0.5).translate(cx, 4.3, fz),
        );
      }
    }

    // Three authentic curved flying-eave Xieshan roofs (center grand + 2 flanking)
    const centerRoof = createCurvedXieshanRoof({
      style: "xieshan",
      spanWidth: 5.3,
      spanDepth: 2.55,
      eaveY: 6.76,
      ridgeY: 8.22,
      feiyanLift: 0.36,
      juzheSag: 0.26,
      withChiwen: true,
      chiwenScale: 0.85,
    });
    const westRoof = createCurvedXieshanRoof({
      style: "xieshan",
      spanWidth: 3.7,
      spanDepth: 2.05,
      eaveY: 5.26,
      ridgeY: 6.28,
      feiyanLift: 0.28,
      juzheSag: 0.24,
      withChiwen: true,
      chiwenScale: 0.65,
    });
    westRoof.tileGeo.translate(-3.45, 0, 0);
    westRoof.soffitGeo.translate(-3.45, 0, 0);
    westRoof.ridgeGeo.translate(-3.45, 0, 0);
    westRoof.goldGeo.translate(-3.45, 0, 0);
    westRoof.gableGeo?.translate(-3.45, 0, 0);

    const eastRoof = createCurvedXieshanRoof({
      style: "xieshan",
      spanWidth: 3.7,
      spanDepth: 2.05,
      eaveY: 5.26,
      ridgeY: 6.28,
      feiyanLift: 0.28,
      juzheSag: 0.24,
      withChiwen: true,
      chiwenScale: 0.65,
    });
    eastRoof.tileGeo.translate(3.45, 0, 0);
    eastRoof.soffitGeo.translate(3.45, 0, 0);
    eastRoof.ridgeGeo.translate(3.45, 0, 0);
    eastRoof.goldGeo.translate(3.45, 0, 0);
    eastRoof.gableGeo?.translate(3.45, 0, 0);

    registerCustomMesh(pfGroup, mergeSafe(stoneParts), materials.base.granite, "paifang-carved-granite");
    registerCustomMesh(
      pfGroup,
      mergeSafe([centerRoof.tileGeo, westRoof.tileGeo, eastRoof.tileGeo]),
      materials.base.roofTileGrey,
      "paifang-curved-tiles",
    );
    registerCustomMesh(
      pfGroup,
      mergeSafe([centerRoof.soffitGeo, westRoof.soffitGeo, eastRoof.soffitGeo]),
      materials.base.timberDark,
      "paifang-soffit-rafters",
    );
    registerCustomMesh(
      pfGroup,
      mergeSafe([centerRoof.ridgeGeo, westRoof.ridgeGeo, eastRoof.ridgeGeo]),
      materials.base.ridgeTrim,
      "paifang-curved-ridges",
    );
    const gableGeos = [centerRoof.gableGeo, westRoof.gableGeo, eastRoof.gableGeo].filter(
      (g): g is THREE.BufferGeometry => Boolean(g),
    );
    if (gableGeos.length > 0) {
      registerCustomMesh(pfGroup, mergeSafe(gableGeos), materials.base.plasterOchre, "paifang-shanhua-gables");
    }
    registerCustomMesh(
      pfGroup,
      mergeSafe([...goldParts, centerRoof.goldGeo, westRoof.goldGeo, eastRoof.goldGeo]),
      materials.base.gildedGold,
      "paifang-chiwen-gold",
    );

    pfGroup.add(createPlaqueBoard("灵山胜境", 2.05, 0.62, 0, 5.6, 0.18, 0, materials, rawDisposables));
    pfGroup.add(createPlaqueBoard("回头是岸", 2.05, 0.62, 0, 5.6, -0.18, Math.PI, materials, rawDisposables));

    root.add(pfGroup);
    buildingGroups.set("#09", pfGroup);
  }

  // ============================================================================
  // D. #10 万佛照壁（[0, 0, 56.5] · 升级真实曲面悬山琉璃瓦顶 + 浮雕金龛）
  // ============================================================================
  {
    const rec = findV74BuildingById("#10");
    const ssGroup = new THREE.Group();
    ssGroup.name = "building-#10-spirit-screen";
    ssGroup.position.set(...rec.anchor);
    registerCustomMesh(ssGroup, box(6.8, 0.34, 1.1, 0, 0.17, 0), materials.base.granite, "screen-xumi-base");
    registerCustomMesh(ssGroup, box(6.5, 0.62, 0.84, 0, 0.65, 0), materials.base.brickBase, "screen-brick-plinth");
    registerCustomMesh(ssGroup, box(6.3, 2.55, 0.72, 0, 2.23, 0), materials.base.timberCrimson, "screen-wall-core");
    // Decorative stone border molding around relief face
    registerCustomMesh(
      ssGroup,
      mergeSafe([
        box(5.8, 0.1, 0.78, 0, 1.48, 0),
        box(5.8, 0.1, 0.78, 0, 3.28, 0),
        box(0.14, 1.8, 0.78, -2.83, 2.38, 0),
        box(0.14, 1.8, 0.78, 2.83, 2.38, 0),
      ]),
      materials.base.granite,
      "screen-stone-frame",
    );

    const screenRoof = createCurvedXieshanRoof({
      style: "xuanshan",
      spanWidth: 7.45,
      spanDepth: 1.68,
      eaveY: 3.55,
      ridgeY: 4.38,
      feiyanLift: 0.24,
      juzheSag: 0.22,
      withChiwen: true,
      chiwenScale: 0.68,
    });
    registerCustomMesh(ssGroup, screenRoof.tileGeo, materials.base.roofTileGrey, "screen-curved-tiles");
    registerCustomMesh(ssGroup, screenRoof.soffitGeo, materials.base.timberDark, "screen-soffit-rafters");
    registerCustomMesh(ssGroup, screenRoof.ridgeGeo, materials.base.ridgeTrim, "screen-curved-ridges");
    if (screenRoof.gableGeo) {
      registerCustomMesh(ssGroup, screenRoof.gableGeo, materials.base.plasterOchre, "screen-gables");
    }

    const medallions: THREE.BufferGeometry[] = [screenRoof.goldGeo];
    for (const faceZ of [-0.39, 0.39]) {
      for (const mx of [-2.2, -1.1, 0, 1.1, 2.2]) {
        const disc = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16).toNonIndexed();
        disc.rotateX(Math.PI * 0.5);
        disc.translate(mx, 2.35, faceZ);
        medallions.push(disc);
      }
    }
    registerCustomMesh(ssGroup, mergeSafe(medallions), materials.base.gildedGold, "screen-buddha-medallions-gold");
    ssGroup.add(createPlaqueBoard("万佛照壁", 1.9, 0.56, 0, 3.05, 0.44, 0, materials, rawDisposables));

    root.add(ssGroup);
    buildingGroups.set("#10", ssGroup);
  }

  // ============================================================================
  // E. #11 鼓楼 & #12 钟楼（重檐曲面四角攒尖两层木构楼阁）
  // ============================================================================
  for (const kind of ["drum", "bell"] as const) {
    const id: V74BuildingId = kind === "drum" ? "#11" : "#12";
    const rec = findV74BuildingById(id);
    const tGroup = new THREE.Group();
    tGroup.name = `building-${id}-${kind}-tower`;
    tGroup.position.set(...rec.anchor);
    tGroup.rotation.y = THREE.MathUtils.degToRad(rec.rotYDeg);

    registerCustomMesh(tGroup, box(4.2, 0.36, 4.2, 0, 0.18, 0), materials.base.granite, `${kind}-stylobate`);
    registerCustomMesh(tGroup, box(3.2, 2.68, 3.2, 0, 1.7, 0), materials.base.brickBase, `${kind}-1f-base`);
    registerCustomMesh(tGroup, box(3.4, 0.22, 3.4, 0, 3.48, 0), materials.base.timberCrimson, `${kind}-2f-deck`);

    const colGeos: THREE.BufferGeometry[] = [];
    for (const cx of [-1.42, 1.42]) {
      for (const cz of [-1.42, 1.42]) {
        colGeos.push(new THREE.CylinderGeometry(0.13, 0.15, 1.86, 10).toNonIndexed().translate(cx, 4.52, cz));
        colGeos.push(createBracketSet(cx, 5.25, cz, 0.72));
      }
    }
    colGeos.push(
      box(3.16, 0.48, 0.1, 0, 3.83, 1.45),
      box(3.16, 0.48, 0.1, 0, 3.83, -1.45),
      box(0.1, 0.48, 2.8, -1.45, 3.83, 0),
      box(0.1, 0.48, 2.8, 1.45, 3.83, 0),
    );
    registerCustomMesh(tGroup, mergeSafe(colGeos), materials.base.timberCrimson, `${kind}-2f-columns-rails`);

    const lowerRoof = createCurvedCuanshanRoof(1.7, 1.7, 3.04, 0.72, 0.74, 0.28, 0.24);
    const upperRoof = createCurvedCuanshanRoof(1.52, 1.52, 5.54, 1.62, 0.8, 0.38, 0.28);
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
      tGroup.add(createPlaqueBoard("暮鼓楼", 1.35, 0.42, 0, 5.22, 1.58, 0, materials, rawDisposables));
    } else {
      const bellGeo = new THREE.CylinderGeometry(0.32, 0.54, 1.04, 16).toNonIndexed();
      bellGeo.translate(0, 4.56, 0);
      registerCustomMesh(tGroup, bellGeo, materials.bronzeBell, "bell-instrument");
      registerCustomMesh(tGroup, box(2.8, 0.16, 0.16, 0, 5.2, 0), materials.base.timberDark, "bell-beam");
      tGroup.add(createPlaqueBoard("晨钟楼", 1.35, 0.42, 0, 5.22, 1.58, 0, materials, rawDisposables));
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

    const roof = createCurvedCuanshanRoof(cOff + 0.1, cOff + 0.1, beamY + 0.18, 1.62, 0.78, 0.36, 0.28);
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

    pGroup.add(createPlaqueBoard(rec.plaqueTitle, 1.25, 0.38, 0, beamY - 0.04, cOff + 0.155, 0, materials, rawDisposables));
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
    const pagRailGeos: THREE.BufferGeometry[] = [
      box(2.33, 0.52, 0.22, -2.715, 0.86, 3.88),
      box(2.33, 0.52, 0.22, 2.715, 0.86, 3.88),
      box(7.8, 0.52, 0.22, 0, 0.86, -3.88),
      box(0.22, 0.52, 7.8, -3.88, 0.86, 0),
      box(0.22, 0.52, 7.8, 3.88, 0.86, 0),
    ];
    for (const px of [-3.88, -2.72, -1.55, 1.55, 2.72, 3.88]) {
      pagRailGeos.push(pagPost.clone().translate(px, 0.6, 3.88));
    }
    for (const px of [-3.88, -1.94, 0, 1.94, 3.88]) {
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
    pagGroup.add(pagSanctuary.group);
    pagGroup.add(createPlaqueBoard("灵云宝塔", 1.5, 0.44, 0, 3.55, 2.74, 0, materials, rawDisposables));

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
      box(1.94, 2.05, 2.28, -2.4, 2.115, 0),
      box(1.94, 2.05, 2.28, 2.4, 2.115, 0),
      box(2.86, 0.32, 2.22, 0, 2.98, 0),
    ]);
    registerCustomMesh(rgGroup, rgBrick, materials.base.brickBase, "rear-gate-brick");
    registerCustomMesh(rgGroup, rgPlaster, materials.base.plasterOchre, "rear-gate-plaster");

    const rgCols: THREE.BufferGeometry[] = [];
    for (const cx of [-1.46, 1.46]) {
      for (const cz of [-1.15, 1.15]) {
        rgCols.push(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 10).toNonIndexed().translate(cx, 1.64, cz));
      }
      rgCols.push(box(0.45, 0.28, 2.04, cx > 0 ? 1.18 : -1.18, 2.74, 0));
      rgCols.push(box(0.24, 0.24, 2.04, cx, 3.16, 0));
    }
    rgCols.push(
      box(6.9, 0.24, 0.24, 0, 3.16, 1.15),
      box(6.9, 0.24, 0.24, 0, 3.16, -1.15),
    );
    registerCustomMesh(rgGroup, mergeSafe(rgCols), materials.base.timberCrimson, "rear-gate-pillars");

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
  // I. PLAT-CLOUD-01 云海静修台（[-10.0, 24.0, -178.0] · 凌空山崖石基 + 望柱莲花石栏 + 观海静修亭）
  // ============================================================================
  {
    const cp = V74_CLOUD_PLATFORM;
    const cpGroup = new THREE.Group();
    cpGroup.name = "PLAT-CLOUD-01-cloud-sea-meditation-platform";
    cpGroup.position.set(...cp.anchor);

    registerCustomMesh(cpGroup, box(cp.width, 0.72, cp.depth, 0, -0.36, 0), materials.base.bluestone, "cloud-plat-deck", castShadow, true);

    // Sculpted multi-tiered mountain peak cliff crag extending -16m deep into the summit ridge & cloud sea
    const cliffRockParts: THREE.BufferGeometry[] = [
      box(cp.width + 0.65, 1.35, cp.depth + 0.65, 0, -1.35, 0),
      box(cp.width + 1.4, 3.8, cp.depth + 1.4, 0, -3.9, 0),
      box(cp.width + 2.8, 5.2, cp.depth + 2.8, 0, -8.3, 0),
      box(cp.width + 5.2, 6.4, cp.depth + 5.2, 0, -13.9, 0),
    ];
    const rockSpurs: Array<[number, number, number, number, number, number, number]> = [
      [-6.8, -4.6, -5.8, 4.6, 8.8, 4.2, 0.28],
      [6.9, -4.8, -5.6, 4.4, 8.6, 4.4, -0.35],
      [-7.2, -5.2, 4.2, 4.2, 9.2, 4.0, 0.52],
      [7.1, -5.0, 4.4, 4.5, 8.8, 4.1, -0.44],
      [0.0, -5.8, -6.8, 7.6, 9.8, 4.2, 0.14],
      [-3.8, -9.5, -7.2, 6.2, 11.4, 5.4, 0.41],
      [4.2, -9.8, -6.9, 6.0, 11.2, 5.2, -0.26],
      [-8.2, -9.4, -0.6, 5.4, 11.5, 6.4, 0.68],
      [8.2, -9.6, -0.4, 5.4, 11.4, 6.2, -0.58],
    ];
    for (const [rx, ry, rz, sx, sy, sz, rot] of rockSpurs) {
      const crag = new THREE.DodecahedronGeometry(0.5, 1).toNonIndexed();
      crag.scale(sx, sy, sz);
      crag.rotateY(rot);
      crag.translate(rx, ry, rz);
      cliffRockParts.push(crag);
    }
    registerCustomMesh(cpGroup, mergeSafe(cliffRockParts), materials.mountainRock, "cloud-plat-cliff-base");

    // Etched meditation mandala circle centered cleanly in front of overlook pavilion (Z_local = +1.4)
    const circleRingGeo = new THREE.RingGeometry(2.85, 3.0, 40).toNonIndexed();
    circleRingGeo.rotateX(-Math.PI / 2);
    circleRingGeo.translate(0, 0.008, 1.4);
    registerCustomMesh(cpGroup, circleRingGeo, materials.base.granite, "cloud-plat-meditation-circle", false);

    // Sculpted lotus-post granite balustrade around N/W/E & split South entry (leaving X_local in [-1.5, 1.5] open)
    const railParts: THREE.BufferGeometry[] = [
      // Lower plinth curb & top handrail beams
      box(13.8, 0.2, 0.24, 0, 0.1, -5.87),
      box(13.8, 0.12, 0.22, 0, 0.92, -5.87),
      box(0.24, 0.2, 11.8, -6.87, 0.1, 0),
      box(0.22, 0.12, 11.8, -6.87, 0.92, 0),
      box(0.24, 0.2, 11.8, 6.87, 0.1, 0),
      box(0.22, 0.12, 11.8, 6.87, 0.92, 0),
      box(5.3, 0.2, 0.24, -4.25, 0.1, 5.87),
      box(5.3, 0.12, 0.22, -4.25, 0.92, 5.87),
      box(5.3, 0.2, 0.24, 4.25, 0.1, 5.87),
      box(5.3, 0.12, 0.22, 4.25, 0.92, 5.87),
    ];
    // Carved baluster slats & lotus-crowned Wangzhu posts
    const postGeo = createWangzhuNewelPostGeometry(0.14, 1.12);
    for (let px = -6.87; px <= 6.88; px += 2.29) {
      railParts.push(postGeo.clone().translate(px, 0, -5.87));
      if (Math.abs(px) > 1.45) {
        railParts.push(postGeo.clone().translate(px, 0, 5.87));
      }
    }
    for (let pz = -3.91; pz <= 3.92; pz += 1.96) {
      railParts.push(postGeo.clone().translate(-6.87, 0, pz));
      railParts.push(postGeo.clone().translate(6.87, 0, pz));
    }
    postGeo.dispose();
    for (let px = -6.2; px <= 6.2; px += 0.68) {
      railParts.push(box(0.14, 0.66, 0.12, px, 0.52, -5.87));
      if (Math.abs(px) > 1.72) railParts.push(box(0.14, 0.66, 0.12, px, 0.52, 5.87));
    }
    for (let pz = -5.2; pz <= 5.2; pz += 0.68) {
      railParts.push(box(0.12, 0.66, 0.14, -6.87, 0.52, pz));
      railParts.push(box(0.12, 0.66, 0.14, 6.87, 0.52, pz));
    }
    registerCustomMesh(cpGroup, mergeSafe(railParts), materials.stoneParapet, "cloud-plat-lotus-balustrades");

    // Open Timber Zen Overlook Pavilion (观海静修亭) on north overlook (Z_local in [-5.2, -1.6], X_local in [-2.4, +2.4])
    const pavZ = -3.4;
    const pavHalf = 2.25;
    const pavColH = 2.85;
    const pavShaftH = pavColH - 0.11;
    const pavBeamY = 0.14 + pavColH;
    const pavPlinths: THREE.BufferGeometry[] = [];
    const pavCols: THREE.BufferGeometry[] = [];
    for (const cx of [-pavHalf, pavHalf]) {
      for (const cz of [pavZ - pavHalf * 0.72, pavZ + pavHalf * 0.72]) {
        pavPlinths.push(box(0.42, 0.14, 0.42, cx, 0.07, cz));
        pavCols.push(new THREE.CylinderGeometry(0.13, 0.15, pavShaftH, 10).toNonIndexed().translate(cx, 0.14 + pavShaftH * 0.5, cz));
        pavCols.push(createBracketSet(cx, pavBeamY - 0.11 - 0.275 * 0.7, cz, 0.7));
      }
    }
    pavCols.push(
      box(pavHalf * 2 + 0.22, 0.22, 0.22, 0, pavBeamY, pavZ + pavHalf * 0.72),
      box(pavHalf * 2 + 0.22, 0.22, 0.22, 0, pavBeamY, pavZ - pavHalf * 0.72),
      box(0.22, 0.22, pavHalf * 1.44 - 0.23, -pavHalf, pavBeamY, pavZ),
      box(0.22, 0.22, pavHalf * 1.44 - 0.23, pavHalf, pavBeamY, pavZ),
    );
    registerCustomMesh(cpGroup, mergeSafe(pavPlinths), materials.base.granite, "cloud-pav-plinths");
    registerCustomMesh(cpGroup, mergeSafe(pavCols), materials.base.timberCrimson, "cloud-pav-columns-beams");

    const pavRoof = createCurvedCuanshanRoof(pavHalf + 0.1, pavHalf * 0.72 + 0.1, pavBeamY + 0.18, 1.58, 0.75, 0.36, 0.26);
    pavRoof.tileGeo.translate(0, 0, pavZ);
    pavRoof.soffitGeo.translate(0, 0, pavZ);
    pavRoof.ridgeGeo.translate(0, 0, pavZ);
    pavRoof.goldGeo.translate(0, 0, pavZ);
    registerCustomMesh(cpGroup, pavRoof.tileGeo, materials.base.roofTileGrey, "cloud-pav-roof-tiles");
    registerCustomMesh(cpGroup, pavRoof.soffitGeo, materials.base.timberDark, "cloud-pav-soffit-rafters");
    registerCustomMesh(cpGroup, pavRoof.ridgeGeo, materials.base.ridgeTrim, "cloud-pav-ridges");
    registerCustomMesh(cpGroup, pavRoof.goldGeo, materials.base.gildedGold, "cloud-pav-finial-bells");
    cpGroup.add(createPlaqueBoard("观海静修亭", 1.45, 0.42, 0, pavBeamY - 0.04, pavZ + pavHalf * 0.72 + 0.155, 0, materials, rawDisposables));

    // Summit bronze incense cauldron inside overlook pavilion (open, uncluttered stone terrace for 360° cloud contemplation)
    const brazierGeo = mergeSafe([
      new THREE.CylinderGeometry(0.45, 0.56, 0.48, 12).toNonIndexed().translate(0, 0.24, pavZ),
      new THREE.CylinderGeometry(0.38, 0.26, 0.34, 12).toNonIndexed().translate(0, 0.65, pavZ),
    ]);
    registerCustomMesh(cpGroup, brazierGeo, materials.base.bronze, "cloud-plat-summit-censer");

    // Warm summit pavilion lantern light for sunrise/sunset ambiance
    const summitLight = new THREE.PointLight(0xffe1b4, 1.85, 13, 1.4);
    summitLight.position.set(0, 2.85, pavZ);
    cpGroup.add(summitLight);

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

    const lanternPositions: Array<[number, number, number]> = [
      [-2.4, 0, 71.0],
      [2.4, 0, 71.0],
      [-2.4, 0, 41.5],
      [2.4, 0, 41.5],
      [-2.8, 0, 12.0],
      [2.8, 0, 12.0],
      [-2.8, 0, -9.5],
      [2.8, 0, -9.5],
      [-2.8, 1.2, -39.0],
      [2.8, 1.2, -39.0],
      [-1.9, 4.2, -70.0],
      [1.9, 4.2, -70.0],
    ];
    const lanGeo = mergeSafe([
      box(0.46, 0.18, 0.46, 0, 0.09, 0),
      new THREE.CylinderGeometry(0.11, 0.14, 1.1, 8).toNonIndexed().translate(0, 0.72, 0),
      box(0.42, 0.32, 0.42, 0, 1.42, 0),
      new THREE.ConeGeometry(0.46, 0.32, 4).toNonIndexed().rotateY(Math.PI * 0.25).translate(0, 1.74, 0),
    ]);
    rawDisposables.push(lanGeo);
    const lanInst = new THREE.InstancedMesh(lanGeo, materials.base.granite, lanternPositions.length);
    lanInst.name = "v74-stone-lanterns";
    lanInst.castShadow = castShadow;
    const dummy = new THREE.Object3D();
    lanternPositions.forEach(([lx, ly, lz], idx) => {
      dummy.position.set(lx, ly, lz);
      dummy.updateMatrix();
      lanInst.setMatrixAt(idx, dummy.matrix);
    });
    lanInst.instanceMatrix.needsUpdate = true;
    lanInst.computeBoundingSphere();
    decorGroup.add(lanInst);
    root.add(decorGroup);
  }

  return {
    group: root,
    walkableFloorMeshes,
    lodNodes,
    buildingGroups,
    builtBuildingCount: V74_BUILDINGS.length,
    cloudPlatformY: V74_CLOUD_PLATFORM.elevationY,
    dispose: () => {
      for (const fn of subDisposers) fn();
      for (const g of rawDisposables) g.dispose();
    },
  };
}
