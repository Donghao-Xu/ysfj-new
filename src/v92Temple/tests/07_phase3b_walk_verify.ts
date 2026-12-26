import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import test from "node:test";
import * as THREE from "three";
import {
  getEntityWorldFootprint,
  isPointInPolygonXZ,
  loadV92ConstructionBundle,
} from "../data/errataDataLoader";
import {
  computePolygonAreaSqm,
  V93_EXTRA_PAGODAS,
  V93_MAIN_HALL_03_SPEC,
  V93_SUMMIT_CENTER_X,
  V93_SUMMIT_CENTER_Z,
  V93_SUMMIT_ELEVATION_Y,
  V93_SUMMIT_SOUTH_EDGE_Z,
  V93_SUMMIT_TREELINE_MAX_Y,
  V93_VR17E_EAST_EDGE_X,
  getSmoothedVr21Points,
} from "../data/v93ExpandedMasterplan";
import { buildV92Terrain, distToPolygonEdgeXZ } from "../world/v92TerrainBuilder";
import { buildV92Roads } from "../world/v92RoadBuilder";
import { buildV92Buildings } from "../world/v92BuildingBuilder";
import { createV92DoorSystem } from "../world/v92DoorSystem";
import { createV92WalkSystem } from "../world/v92WalkSystem";
import { createV92InteractionSystem } from "../world/v92Interactions";
import { createSolidCurvedXieshanRoof } from "../world/v92RoofStructure";
import {
  createV92FortuneSystem,
  V93_FORTUNE_STAND_POS,
} from "../world/v92FortuneSystem";
import { buildV92PrayerPlaques } from "../world/v92PrayerPlaques";
import { createV92IncenseRig } from "../world/v92IncenseRig";
import type { V92MaterialLibrary } from "../world/v92Materials";

function createHeadlessMaterials(): V92MaterialLibrary {
  const mat = new THREE.MeshStandardMaterial({
    transparent: false,
    opacity: 1,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
  });
  const makeMat = (color: number) =>
    new THREE.MeshStandardMaterial({
      color,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
  const winBack = makeMat(0x553f29);
  const namedMat = (name: string, color = 0x888888) => {
    const m = makeMat(color);
    m.name = name;
    return m;
  };
  return {
    terrain: mat,
    graniteImperial: mat,
    graniteFlagstone: mat,
    courtyardPlaza: mat,
    bluestone: mat,
    cloisterStone: mat,
    mountainGranite: mat,
    mountainEarth: mat,
    bambooMossStone: mat,
    whiteMarble: mat,
    plasterWall: mat,
    plasterWarm: mat,
    wallImperialRed: namedMat("wallImperialRed", 0x953729),
    wallImperialYellow: namedMat("wallImperialYellow", 0xddb838),
    wallOchreHall: namedMat("wallOchreHall", 0xb99a6d),
    wallGreyBrick: namedMat("wallGreyBrick", 0x80837d),
    darkCharcoalStone: namedMat("darkCharcoalStone", 0x3a3a37),
    wallQuietStucco: namedMat("wallQuietStucco", 0xb8b0a5),
    wallInteriorWarm: namedMat("wallInteriorWarm", 0xe6dfd1),
    windowBacking: winBack,
    darkRecess: namedMat("darkRecess", 0x16110e),
    goldenNicheColumn: namedMat("goldenNicheColumn", 0xc89a32),
    cofferedWoodCeiling: namedMat("cofferedWoodCeiling", 0xa88351),
    maroonPolishedFloor: namedMat("maroonPolishedFloor", 0x52322d),
    saffronAltarDrape: namedMat("saffronAltarDrape", 0xe3a622),
    crystalChandelierGlow: namedMat("crystalChandelierGlow", 0xfff1c9),
    paleStoneFloor: namedMat("paleStoneFloor", 0xb5b7b5),
    redLacquerLion: namedMat("redLacquerLion", 0xb81d22),
    polychromeArchitrave: namedMat("polychromeArchitrave", 0x163d86),
    guanyinCobaltBlue: namedMat("guanyinCobaltBlue", 0x1652c4),
    guanyinGoldDome: namedMat("guanyinGoldDome", 0xe8b638),
    guanyinSkyMural: namedMat("guanyinSkyMural", 0x2f94d6),
    guanyinCreamFloor: namedMat("guanyinCreamFloor", 0xdfd2b8),
    guanyinYellowDrape: namedMat("guanyinYellowDrape", 0xebc628),
    dizangClerestoryLattice: namedMat("dizangClerestoryLattice", 0x2b3042),
    dizangUpperBlackPlaque: namedMat("dizangUpperBlackPlaque", 0x141416),
    dizangValanceBanner: namedMat("dizangValanceBanner", 0x7a1b17),
    sutraOrangeRoofTile: namedMat("sutraOrangeRoofTile", 0xd47a2a),
    sutraRedBrick: namedMat("sutraRedBrick", 0xa84b31),
    sutraLapisBack: namedMat("sutraLapisBack", 0x163984),
    sutraDadoMandala: namedMat("sutraDadoMandala", 0xd96b27),
    sutraDragonCornice: namedMat("sutraDragonCornice", 0x1c4b8e),
    sutraGoldBundle: namedMat("sutraGoldBundle", 0xebb933),
    cinnabarWood: mat,
    darkTimber: namedMat("darkTimber", 0x3b2a20),
    goldRoofTile: namedMat("goldRoofTile", 0xc89d3e),
    goldRoofImperial: namedMat("goldRoofImperial", 0xf4cf58),
    greenRoofTile: namedMat("greenRoofTile", 0x2c6e55),
    greyRoofTile: namedMat("greyRoofTile", 0x5c6066),
    xuanziFrieze: namedMat("xuanziFrieze", 0x265d4f),
    gildedBronze: mat,
    stoneRailing: mat,
    waterSurface: mat,
    lanternGlow: mat,
    pineTrunk: mat,
    pineFoliage: mat,
    bambooFoliage: mat,
    rockStone: mat,
    boundaryWall: mat,
    jinzhuanFloor: mat,
    stairTread: mat,
    stairRiser: mat,
    bronzeBell: mat,
    lacquerDrum: mat,
    carvedDoor: mat,
    latticeWindow: winBack,
    dougongTimber: mat,
    cushionFabric: mat,
    incenseGlow: mat,
    lotusPink: mat,
    lotusLeaf: mat,
    statues: null,
    v74Pool: null,
    getPlaqueMaterial: (title: string) => namedMat(`PLAQUE:${title}`, 0x111111),
    getCoupletMaterial: (text: string) => namedMat(`COUPLET:${text}`, 0x1a1310),
    getGateBlueCoupletMaterial: (text: string) => namedMat(`GATE_COUPLET:${text}`, 0x13357a),
    textures: [],
    dispose: () => mat.dispose(),
  };
}

test("V9.2 Phase 3B upgraded: doors, walls, anti-tunneling, stairs, statue collisions, open summit, railing-free VR21 & interactions", () => {
  const bundle = loadV92ConstructionBundle();
  const mats = createHeadlessMaterials();

  const roads = buildV92Roads(bundle, mats);
  const terrain = buildV92Terrain(bundle, mats, roads.walkables);
  const buildings = buildV92Buildings(bundle, mats);
  const doorSystem = createV92DoorSystem(buildings.doorSpecs, mats);
  const interactions = createV92InteractionSystem(
    buildings.offeringStations,
    mats,
    buildings.bellAssembly,
  );
  const fortuneSystem = createV92FortuneSystem(mats);
  const prayerPlaques = buildV92PrayerPlaques(mats);
  const walk = createV92WalkSystem(
    bundle,
    terrain.sampler,
    [...roads.walkables, ...buildings.walkables],
    [
      ...terrain.colliders,
      ...roads.colliders,
      ...buildings.colliders,
      ...doorSystem.colliders,
      ...interactions.colliders,
      ...fortuneSystem.colliders,
      ...prayerPlaques.colliders,
    ],
  );

  // 1. World completeness (54 masterplan entities + #05W 文殊殿 + 8 extra varied pagodas = 63)
  assert.equal(terrain.totalChunks, 48);
  assert.equal(roads.builtRoadIds.length, 60);
  assert.ok(roads.skippedRoadIds.includes("VR18-LINK"));
  assert.equal(buildings.builtEntityIds.length, 55 + V93_EXTRA_PAGODAS.length);
  assert.ok(buildings.occluderBoxes.length >= 100, `Expected >=100 pre-batch label occluder boxes, got ${buildings.occluderBoxes.length}`);
  assert.ok(doorSystem.doors.length >= 50, `Expected >=50 interactive hinged doors, got ${doorSystem.doors.length}`);

  // All normal public doors default OPEN; ZERO doors on any pagoda!
  const closedDefaultDoors = doorSystem.doors.filter((d) => !d.spec.initialOpen);
  assert.equal(closedDefaultDoors.length, 0, `Expected 0 default-closed public doors, found ${closedDefaultDoors.map((d) => d.spec.id).join(", ")}`);
  const pagodaIds = new Set(["#25", "#26", "#37", ...V93_EXTRA_PAGODAS.map((p) => p.id)]);
  const pagodaDoors = doorSystem.doors.filter((d) => pagodaIds.has(d.spec.buildingId));
  assert.equal(pagodaDoors.length, 0, `Pagodas must have ZERO doors, found ${pagodaDoors.map((d) => d.spec.id).join(", ")}`);
  for (const pid of pagodaIds) {
    assert.ok(
      buildings.colliders.some((c) => c.id === `COL_${pid}_SOLID`),
      `Closed monumental pagoda ${pid} must have solid base collider COL_${pid}_SOLID`,
    );
  }

  const countStaticMeshes = (root: THREE.Object3D): number => {
    let n = 0;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && !(obj as THREE.InstancedMesh).isInstancedMesh) n++;
    });
    return n;
  };
  const doorMeshes = countStaticMeshes(doorSystem.group);
  const buildingMeshes = countStaticMeshes(buildings.group);
  const roadMeshes = countStaticMeshes(roads.group);
  assert.ok(doorMeshes <= 440, `Expected door meshes <= 440 after leaf merge, got ${doorMeshes}`);
  assert.ok(
    doorMeshes + buildingMeshes + roadMeshes <= 920,
    `Expected batched static meshes (doors+buildings+roads) <= 920, got ${doorMeshes + buildingMeshes + roadMeshes}`,
  );

  // 2. Continuous walking & discrete step-top stairs (zero sinking or cliffs)
  const checkWalkLine = (
    label: string,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    stepM = 0.25,
    maxDeltaY = 0.45,
  ) => {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(dist / stepM));
    let prevY = walk.sampleGround(x0, z0).y;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const g = walk.sampleGround(x, z);
      assert.ok(Number.isFinite(g.y), `${label}: non-finite Y at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      const dy = Math.abs(g.y - prevY);
      assert.ok(
        dy <= maxDeltaY,
        `${label}: step jump ${dy.toFixed(3)}m > ${maxDeltaY}m at (${x.toFixed(2)}, ${z.toFixed(2)}) prev=${prevY.toFixed(3)} cur=${g.y.toFixed(3)} (${g.surfaceId})`,
      );
      const blk = walk.isPositionBlocked(x, z, g.y, 0.3);
      assert.equal(blk.blocked, false, `${label}: blocked by '${blk.hitId}' at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      prevY = g.y;
    }
  };

  checkWalkLine("Outer Road -> #39 Stone Pailou -> Plaza -> Main Gate -> #01", 0, 272, 0, 156);
  checkWalkLine("#01 north -> #38 forecourt -> wide west bypass -> #02 south", 0, 158, 0, 144, 0.25, 0.45);
  checkWalkLine("#38 forecourt west bypass -> #02 south", -13.5, 144, -13.5, 128, 0.25, 0.45);
  checkWalkLine("#38 forecourt east bypass -> #02 south", 13.5, 144, 13.5, 128, 0.25, 0.45);
  checkWalkLine("#38 north -> #02 大香炉南侧", 0, 132.0, 0, 115.0, 0.25, 0.45);
  checkWalkLine("#02 大香炉西侧绕行 -> #02 台阶前", -3.8, 120.0, -3.8, 108.0, 0.25, 0.45);
  checkWalkLine("#02 大香炉东侧绕行 -> #02 台阶前", 3.8, 120.0, 3.8, 108.0, 0.25, 0.45);
  assert.equal(walk.isPositionBlocked(0, 113.0, 0, 0.35).blocked, true, "#02 outdoor bronze incense burner must block walking through center");
  checkWalkLine("#02 天王殿7级阶穿堂 -> 供桌前", 0, 110, 0, 100.2, 0.25, 0.45);
  checkWalkLine("#03 扩建大殿南广场 -> 内凹丹墀阶 -> 殿内中轴主通道", 0, 12, 0, -23.0, 0.25, 0.45);
  checkWalkLine("#03 殿内北后绕佛走廊 (西->东)", -18, -34.9, 18, -34.9, 0.4, 0.2);
  checkWalkLine("VR10-W -> VR10-E (#03 南侧东西道路保持畅通)", -64, -0.5, 64, -0.5, 0.4, 0.35);
  checkWalkLine("VR12-W -> VR12-E (#03 北侧东西道路保持畅通)", -64, -43.5, 64, -43.5, 0.4, 0.35);
  checkWalkLine("VR10/VR12 东侧道路保持畅通", 64.0, -4, 64.0, -39, 0.4, 0.35);
  checkWalkLine("VR10/VR12 西侧道路保持畅通", -64.0, -4, -64.0, -39, 0.4, 0.35);
  checkWalkLine("VR18-POND 观音殿北侧池苑步道畅通", 64.0, -36.5, 182.0, -36.5, 0.4, 0.35);
  checkWalkLine("#24 后山门南北贯通(T04+T03)", 0, -137.6, 0, -148.5, 0.2, 0.35);
  assert.ok(Math.abs(walk.sampleGround(0, -145.95).y - 3.082) < 0.01);
  checkWalkLine("VR02-REST -> #32 内凹台阶与室内", 22, 202, 79, 202, 0.2, 0.35);
  assert.ok(Math.abs(walk.sampleGround(76.45, 202).y - 0.15) < 0.01, "#32 recessed step must sit at exact Y=0.15m");

  // 3. Discrete stair step-top precision on #02 south stair (7 risers of 1/7m; V9.4 stylobate at Z=95+11=106)
  const s1 = walk.sampleGround(0, 106.85).y; // bottom tread
  const sTop = walk.sampleGround(0, 105.25).y; // top tread
  assert.ok(Math.abs(s1 - 1 / 7) < 0.02, `#02 bottom step expected ~0.143m, got ${s1.toFixed(3)}`);
  assert.ok(Math.abs(sTop - 1.0) < 0.02, `#02 top step expected ~1.000m, got ${sTop.toFixed(3)}`);

  // 4. Screen policy check: #38 carved spirit wall RESTORED with spacious side bypass walkways; #02 carved screen intact!
  const wall38Col = buildings.colliders.find((c) => c.id === "COL_#38");
  assert.ok(wall38Col, "#38 carved spirit wall must have solid collider COL_#38");
  const screen02Col = buildings.colliders.find((c) => c.id === "COL_#02_SCREEN");
  assert.ok(
    screen02Col,
    "#02 restored carved wooden partition screen must have solid collider COL_#02_SCREEN",
  );
  assert.ok(
    screen02Col.maxY - screen02Col.minY >= 5.1,
    `#02 raised partition screen height must be >=5.1m, got ${(screen02Col.maxY - screen02Col.minY).toFixed(2)}m`,
  );
  assert.equal(walk.isPositionBlocked(0, 136, 0, 0.42).blocked, true, "#38 carved spirit wall center at (0,136) must block straight-through movement");
  assert.equal(walk.isPositionBlocked(-13.5, 136, 0, 0.42).blocked, false, "#38 west wide walkway (-13.5,136) must be passable");
  assert.equal(walk.isPositionBlocked(13.5, 136, 0, 0.42).blocked, false, "#38 east wide walkway (13.5,136) must be passable");
  assert.equal(walk.isPositionBlocked(0, 94.95, 1.0, 0.35).blocked, true, "Restored #02 carved screen between Maitreya & Skanda must block center");
  assert.equal(walk.isPositionBlocked(3.8, 94.95, 1.0, 0.42).blocked, false, "#02 east aisle beside screen (x=+3.8) must remain passable");
  assert.equal(walk.isPositionBlocked(-3.8, 94.95, 1.0, 0.42).blocked, false, "#02 west aisle beside screen (x=-3.8) must remain passable");
  assert.equal(walk.isPositionBlocked(5.5, 94.95, 1.0, 0.42).blocked, false, "#02 outer east aisle (x=+5.5) must remain passable");
  assert.equal(walk.isPositionBlocked(-5.5, 94.95, 1.0, 0.42).blocked, false, "#02 outer west aisle (x=-5.5) must remain passable");

  // 5. Buddha statue, altar, grand offering table & pillar solid collision blocking (rebuilt #03 interior!)
  const blockedProbes: Array<[string, number, number, number]> = [
    ["#03 Rebuilt Shakyamuni Buddha", 0, 1.8, -30.65],
    ["#03 Rebuilt Grand Sumeru Altar", 0, 1.8, -28.0],
    ["#03 Rebuilt Grand Offering Table", 0, 1.8, -25.4],
    ["#03 Rebuilt Grand Offering Table West Wing", -5.2, 1.8, -25.4],
    ["#03 Rebuilt Grand Offering Table East Wing", 5.2, 1.8, -25.4],
    ["#03 Rebuilt Interior Golden Column (Row 2)", -11.2, 1.8, -21.8],
    ["#03 Rebuilt Interior Golden Column (Row 1)", 11.2, 1.8, -14.6],
    ["#02 Maitreya Buddha", 0, 1.0, 96.4],
    ["#04 Guanyin Statue", 104.0 + 3.6, 0.9, -16], // V9.5 shifted X=+104.0, Z=-16, rotY=-90 local -Z = world +X
    ["#05W Manjushri Statue", -104.0 - 3.6, 0.9, -16],
    ["#05 Dizang Statue", -104.0 - 3.6, 3.3, -76.0],
    ["#03 Fortune Stick Stand", V93_FORTUNE_STAND_POS[0], V93_FORTUNE_STAND_POS[1], V93_FORTUNE_STAND_POS[2]],
  ];
  for (const [label, sx, sy, sz] of blockedProbes) {
    const res = walk.isPositionBlocked(sx, sz, sy, 0.42);
    assert.equal(res.blocked, true, `Obstacle '${label}' at (${sx},${sz}) MUST block player!`);
  }
  const table03 = interactions.colliders.find((c) => c.id === "COL_TABLE_STATION_#03")!;
  assert.ok(table03.maxX - table03.minX >= 11.8, `#03 grand offering table width must be >=11.8m, got ${(table03.maxX - table03.minX).toFixed(2)}`);
  assert.ok(table03.maxZ - table03.minZ >= 1.85, `#03 grand offering table depth must be >=1.85m, got ${(table03.maxZ - table03.minZ).toFixed(2)}`);
  // All 4 interior corners must be freely accessible!
  for (const [cornerName, cx, cz] of [
    ["NW", -22.5, -34.0],
    ["NE", 22.5, -34.0],
    ["SW", -22.5, -10.0],
    ["SE", 22.5, -10.0],
  ] as const) {
    const blk = walk.isPositionBlocked(cx, cz, 1.8, 0.42);
    assert.equal(blk.blocked, false, `#03 ${cornerName} interior corner (${cx},${cz}) must be walkable, hit '${blk.hitId}'`);
  }
  const pillarColliders = buildings.colliders.filter((c) => c.kind === "pillar");
  assert.ok(pillarColliders.length >= 20, `Expected >=20 pillar colliders, got ${pillarColliders.length}`);

  // 6. Real hinged door physics: closed blocks entry, open swings 86° & clears doorway!
  const verifyDoorToggle = (buildingId: string, expectClosedInitially = true) => {
    const door = doorSystem.doors.find(
      (d) => d.spec.buildingId === buildingId && (expectClosedInitially ? !d.spec.initialOpen : d.spec.initialOpen),
    );
    assert.ok(door, `Expected a hinged door for building ${buildingId}`);
    const [dx, dy, dz] = door.spec.worldCenter;
    if (expectClosedInitially) {
      const blockedClosed = walk.isPositionBlocked(dx, dz, dy, 0.42);
      assert.equal(blockedClosed.blocked, true, `Closed door ${door.spec.id} at ${buildingId} MUST block entry!`);
    }

    // Toggle open and step spring to full 86° swing
    doorSystem.setDoorOpen(door.spec.id, true);
    doorSystem.update(1.0);
    assert.equal(door.openAmount, 1, `Door ${door.spec.id} should be fully open`);
    const blockedOpen = walk.isPositionBlocked(dx, dz, dy, 0.42);
    assert.equal(blockedOpen.blocked, false, `Open door ${door.spec.id} MUST allow entry, got hit '${blockedOpen.hitId}'`);

    // Swept anti-tunneling check: close door again and attempt a single 3m dash straight through it
    doorSystem.setDoorOpen(door.spec.id, false);
    doorSystem.update(1.0);
    const startX = dx + door.normalX * 1.5;
    const startZ = dz + door.normalZ * 1.5;
    const endX = dx - door.normalX * 1.5;
    const endZ = dz - door.normalZ * 1.5;
    const swept = walk.resolveCollision(endX, endZ, dy, 0.42, startX, startZ);
    assert.equal(swept.blocked, true, `Swept dash through closed door ${door.spec.id} MUST be stopped!`);
    const passedThrough = (swept.x - dx) * door.normalX + (swept.z - dz) * door.normalZ;
    assert.ok(passedThrough > 0, `Player tunneled past closed door ${door.spec.id} (dot=${passedThrough.toFixed(3)})`);
  };

  verifyDoorToggle("#28S01", false);
  verifyDoorToggle("#10", false);
  verifyDoorToggle("#01", false);
  verifyDoorToggle("#03", false); // harmonized 7.2×6.8m bi-fold main door!

  // 7. All major public portals reachable once hinged doors are swung open
  assert.ok(buildings.portalProbes.length >= 16, `Expected >=16 open portal probes, got ${buildings.portalProbes.length}`);
  doorSystem.openAll(true);
  for (const p of buildings.portalProbes) {
    const g = walk.sampleGround(p.x, p.z);
    assert.ok(Math.abs(g.y - p.expectedY) < 0.12, `Portal ${p.label} expected Y=${p.expectedY}, got ${g.y.toFixed(3)}`);
    const blk = walk.isPositionBlocked(p.x, p.z, g.y, 0.28);
    assert.equal(blk.blocked, false, `Portal ${p.label} blocked even when open by ${blk.hitId}`);
  }

  // 8. Non-safety decorative road railings removed; VR17E safety guardrail intact; winding VR21 climbs to 58m cloud-sea peak!
  const vr21Rail = roads.colliders.find((c) => c.id.includes("VR21"));
  assert.equal(vr21Rail, undefined, "VR21 must have ZERO artificial guardrail colliders!");
  assert.equal(roads.guardrailSegments, 2, `Only VR17E east embankment guardrail (2 segments) should remain, got ${roads.guardrailSegments}`);
  const vr17eRail = walk.isPositionBlocked(V93_VR17E_EAST_EDGE_X + 0.05, -67, 2.1, 0.35);
  assert.equal(vr17eRail.blocked, true, `VR17E east embankment guardrail must remain intact at V9.4 X=${V93_VR17E_EAST_EDGE_X}!`);

  const smoothedVr21 = getSmoothedVr21Points();
  const trailXs = smoothedVr21.map((p) => p.x);
  const vr21XSpan = Math.max(...trailXs) - Math.min(...trailXs);
  assert.ok(vr21XSpan >= 25.0, `VR21 must wind organically (X span >=25m), got ${vr21XSpan.toFixed(1)}m`);
  const vr21Group = roads.group.getObjectByName("ROAD_VR21");
  assert.ok(vr21Group, "ROAD_VR21 group must exist");
  assert.equal(vr21Group.getObjectByName("VR21_Moss_Shoulders"), undefined, "VR21 must have ZERO formal rectangular curb blocks");
  const roadBuilderSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src/v92Temple/world/v92RoadBuilder.ts"),
    "utf8",
  );
  assert.ok(roadBuilderSrc.includes('treadMesh.name = "VR21_Continuous_Trail_Tread"'), "VR21 must build single continuous dirt trail tread ribbon");
  assert.ok(roadBuilderSrc.includes('skirtMesh.name = "VR21_Continuous_Trail_Shoulders"'), "VR21 must build continuous sloped buried earthen shoulders");
  assert.equal(vr21Group.getObjectByName("VR21_Natural_Flagstones"), undefined, "VR21 brick-patterned overlay flagstones must stay removed");
  assert.ok(vr21Group.getObjectByName("VR21_Shoulder_Boulders"), "VR21 must include natural shoulder boulders");
  let vr21MaxGradeDeg = 0;
  let vr21MaxTerrainDeltaM = 0;
  for (let i = 0; i < smoothedVr21.length - 1; i++) {
    const a = smoothedVr21[i];
    const b = smoothedVr21[i + 1];
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    if (horiz > 1e-4) {
      const deg = (Math.atan2(Math.abs(b.y - a.y), horiz) * 180) / Math.PI;
      if (deg > vr21MaxGradeDeg) vr21MaxGradeDeg = deg;
    }
    const terrY = bundle.getTerrainY(a.x, a.z);
    const delta = Math.abs(a.y - terrY);
    if (delta > vr21MaxTerrainDeltaM) vr21MaxTerrainDeltaM = delta;
    checkWalkLine(`VR21 seg ${i}`, a.x, a.z, b.x, b.z, 0.35, 0.55);
  }
  const vr21Top = smoothedVr21[smoothedVr21.length - 1];
  const vr21TopTerrDelta = Math.abs(vr21Top.y - bundle.getTerrainY(vr21Top.x, vr21Top.z));
  if (vr21TopTerrDelta > vr21MaxTerrainDeltaM) vr21MaxTerrainDeltaM = vr21TopTerrDelta;
  assert.ok(vr21MaxGradeDeg < 35.0, `VR21 smoothed max slope grade must be <35°, got ${vr21MaxGradeDeg.toFixed(1)}°`);
  assert.ok(vr21TopTerrDelta < 0.85, `VR21 summit top seam |trailY-terrainY| must be <0.85m (no cliff gap!), got ${vr21TopTerrDelta.toFixed(2)}m`);
  checkWalkLine(
    "VR21 top -> 云海观景台南侧宽口 -> 禅坐区",
    V93_SUMMIT_CENTER_X,
    V93_SUMMIT_SOUTH_EDGE_Z + 0.2,
    V93_SUMMIT_CENTER_X,
    V93_SUMMIT_CENTER_Z + 1.5,
    0.35,
    0.35,
  );
  assert.ok(
    Math.abs(walk.sampleGround(V93_SUMMIT_CENTER_X, V93_SUMMIT_CENTER_Z).y - V93_SUMMIT_ELEVATION_Y) < 0.1,
    `PLAT01 deck must sit at ${V93_SUMMIT_ELEVATION_Y}m`,
  );
  assert.equal(walk.isPositionBlocked(V93_SUMMIT_CENTER_X, V93_SUMMIT_CENTER_Z - 1.5, V93_SUMMIT_ELEVATION_Y, 0.3).blocked, true, "Summit censer tripod must block player");
  // PLAT01 unified deck paving: jarring mountainEarth rectangle patch WALK_VR21_TOP_APP must be removed!
  assert.equal(roads.walkables.find((w) => w.id === "WALK_VR21_TOP_APP"), undefined, "PLAT01 must NOT contain mountainEarth patch WALK_VR21_TOP_APP");

  // 9. Interactive stations functional闭环 + default-OFF offering lamps toggle cleanly ON/OFF!
  assert.ok(buildings.offeringStations.length >= 10, "Should register >=10 offering/ritual stations");
  const st03 = buildings.offeringStations.find((s) => s.hallId === "#03")!;
  assert.equal(interactions.getState(st03.id).lampsLit, false, "Interactive offering lamps must start OFF by default");
  assert.match(interactions.offerIncense(st03.id), /敬香三炷/);
  assert.match(interactions.offerFlowers(st03.id), /敬献莲花/);
  const lampOn = interactions.toggleLamp(st03.id);
  assert.equal(lampOn.lit, true, "First toggleLamp must turn offering lamp ON");
  assert.match(lampOn.message, /长明酥油灯/);
  const lampOff = interactions.toggleLamp(st03.id);
  assert.equal(lampOff.lit, false, "Second toggleLamp must extinguish offering lamp OFF");
  assert.equal(interactions.getState(st03.id).lampsLit, false);
  // Leave ON briefly during inspection, then verify fixed warm ambient altar PointLight stays active
  interactions.toggleLamp(st03.id);
  assert.match(interactions.recordBow(st03.id), /至诚礼佛/);
  assert.match(interactions.strikeBell(), /晨钟鸣响/);

  // 10. V9.4 expanded #03 proportions, grand stair & harmonized doors (raised to 27.0m so 14.64m central Buddha clears beams!)
  const e03 = bundle.entities.find((e) => e.id === "#03")!;
  assert.equal(e03.bodySize.width, V93_MAIN_HALL_03_SPEC.bodyW);
  assert.equal(e03.bodySize.depth, V93_MAIN_HALL_03_SPEC.bodyD);
  assert.equal(e03.bodySize.height, V93_MAIN_HALL_03_SPEC.stH + V93_MAIN_HALL_03_SPEC.wallH + V93_MAIN_HALL_03_SPEC.roofH);
  assert.equal(e03.bodySize.height, 27.0, `#03 re-proportioned total height must be 27.0m, got ${e03.bodySize.height}`);
  assert.ok(e03.bodySize.height <= 28.0, `#03 total height must remain disciplined <= 28m, got ${e03.bodySize.height}`);
  assert.equal(V93_MAIN_HALL_03_SPEC.wallH, 14.6, `#03 wall height must be 14.6m`);
  assert.equal(V93_MAIN_HALL_03_SPEC.roofH, 10.6, `#03 roof height must be 10.6m`);
  assert.equal(V93_MAIN_HALL_03_SPEC.stairW, 18.4, `#03 grand entrance stair width must be 18.4m`);
  const door03 = doorSystem.doors.find((d) => d.spec.id === "DOOR_#03_SC")!;
  assert.ok(Math.abs(door03.spec.widthM - (V93_MAIN_HALL_03_SPEC.mainDoorW - 0.04)) < 0.01, `#03 main door width mismatch: ${door03.spec.widthM}`);
  assert.ok(Math.abs(door03.spec.heightM - (V93_MAIN_HALL_03_SPEC.mainDoorH - 0.04)) < 0.01, `#03 main door height mismatch: ${door03.spec.heightM}`);
  const door03Side = doorSystem.doors.find((d) => d.spec.id === "DOOR_#03_SE")!;
  assert.ok(
    door03.spec.widthM / door03Side.spec.widthM < 1.65,
    `#03 main/side door width ratio must be harmonized <1.65, got ${(door03.spec.widthM / door03Side.spec.widthM).toFixed(2)}`,
  );
  // #04, #05W & #05 expanded substantially (~8,294–10,483 m³ each, approaching #01!)
  for (const hid of ["#04", "#05", "#05W"]) {
    const h = bundle.entities.find((e) => e.id === hid)!;
    const vol = h.bodySize.width * h.bodySize.depth * h.bodySize.height;
    assert.ok(vol >= 8000, `${hid} expanded volume must be >=8000m³, got ${vol.toFixed(1)}`);
  }

  // 10a. Low-ceiling building height upgrades across temple grounds
  const getH = (id: string) => bundle.entities.find((e) => e.id === id)!.bodySize.height;
  assert.ok(getH("#28M") >= 13.0, `#28M 静修禅堂 must be raised >=13.0m, got ${getH("#28M")}`);
  for (let i = 1; i <= 10; i++) {
    const sid = `#28S${String(i).padStart(2, "0")}`;
    assert.ok(getH(sid) >= 6.6, `${sid} 静修精舍 must be raised >=6.6m, got ${getH(sid)}`);
  }
  const upgradedMinHeights: Array<[string, number]> = [
    ["#06", 12.5], ["#07", 12.5], ["#08", 11.8], ["#09", 11.8],
    ["#12", 10.8], ["#13", 10.8], ["#14", 11.4], ["#15", 11.4],
    ["#16", 12.2], ["#17", 10.8], ["#18", 19.0], ["#19", 21.5],
    ["#20", 11.0], ["#21", 10.4], ["#22", 9.6], ["#23", 8.8],
    ["#32", 5.2], ["#33", 5.2], ["#34", 5.2], ["#35", 8.4], ["#42", 6.0],
  ];
  for (const [id, minH] of upgradedMinHeights) {
    assert.ok(getH(id) >= minH, `${id} raised height must be >=${minH}m, got ${getH(id)}`);
  }

  // 10a2. Expanded hall-to-hall eave gaps (#06<->#14, #07<->#15, #20<->#21, #08<->#12, #09<->#13)
  const measureBodyGap = (idA: string, idB: string): number => {
    const a = getEntityWorldFootprint(bundle.entities.find((e) => e.id === idA)!);
    const b = getEntityWorldFootprint(bundle.entities.find((e) => e.id === idB)!);
    const gx = Math.max(0, Math.max(a.bodyMinX - b.bodyMaxX, b.bodyMinX - a.bodyMaxX));
    const gz = Math.max(0, Math.max(a.bodyMinZ - b.bodyMaxZ, b.bodyMinZ - a.bodyMaxZ));
    return Math.hypot(gx, gz);
  };
  const eaveGapReport = {
    "#06-#14": Number(measureBodyGap("#06", "#14").toFixed(2)),
    "#07-#15": Number(measureBodyGap("#07", "#15").toFixed(2)),
    "#08-#12": Number(measureBodyGap("#08", "#12").toFixed(2)),
    "#09-#13": Number(measureBodyGap("#09", "#13").toFixed(2)),
    "#20-#21": Number(measureBodyGap("#20", "#21").toFixed(2)),
  };
  assert.ok(eaveGapReport["#06-#14"] >= 5.5, `#06<->#14 body gap must be >=5.5m, got ${eaveGapReport["#06-#14"]}`);
  assert.ok(eaveGapReport["#07-#15"] >= 5.5, `#07<->#15 body gap must be >=5.5m, got ${eaveGapReport["#07-#15"]}`);
  assert.ok(eaveGapReport["#20-#21"] >= 5.5, `#20<->#21 body gap must be >=5.5m, got ${eaveGapReport["#20-#21"]}`);

  // 10a3. Reduced front peristyle columns clearing main & flanking doors on #03, #01 & #02
  const h03FrontCols = buildings.colliders.filter(
    (c) => c.id.startsWith("COL_PILLAR_#03_") && (c.minZ + c.maxZ) * 0.5 > -7.2,
  );
  const h03FrontXs = h03FrontCols.map((c) => Number(((c.minX + c.maxX) * 0.5).toFixed(2))).sort((a, b) => a - b);
  assert.equal(h03FrontXs.length, 6, `#03 front colonnade must have exactly 6 open-bay columns, got ${h03FrontXs.length}: [${h03FrontXs.join(",")}]`);
  for (const fx of h03FrontXs) {
    assert.ok(Math.abs(fx) >= 6.8, `#03 front pillar X=${fx} intrudes on main doorway ±3.8m!`);
    assert.ok(Math.abs(Math.abs(fx) - V93_MAIN_HALL_03_SPEC.sideDoorCX) >= 2.8, `#03 front pillar X=${fx} intrudes on side door!`);
  }
  for (const [hid, sideRanges] of [
    ["#01", [[-10.9, -6.3], [-4.0, 4.0], [6.3, 10.9]]],
    ["#02", [[-11.1, -5.6], [-4.7, 4.7], [5.6, 11.1]]],
  ] as const) {
    const ent = bundle.entities.find((e) => e.id === hid)!;
    const frontCols = buildings.colliders.filter(
      (c) => c.id.startsWith(`COL_PILLAR_${hid}_`) && (c.minZ + c.maxZ) * 0.5 > ent.anchor[2] + ent.bodySize.depth * 0.35,
    );
    for (const fc of frontCols) {
      const fx = (fc.minX + fc.maxX) * 0.5;
      for (const [lo, hi] of sideRanges) {
        assert.ok(!(fx > lo && fx < hi), `${hid} front pillar X=${fx.toFixed(2)} blocks doorway range [${lo},${hi}]!`);
      }
    }
  }

  // 10b. V9.3 expanded boundary area, E-W span, zero outside entities & zero stylobate overlaps
  const siteAreaSqm = computePolygonAreaSqm(bundle.boundaryVertices);
  const bXs = bundle.boundaryVertices.map((v) => v.x);
  const ewSpanM = Math.max(...bXs) - Math.min(...bXs);
  assert.ok(siteAreaSqm >= 200000, `V9.3 site area must be >=200,000㎡, got ${siteAreaSqm.toFixed(0)}`);
  assert.ok(ewSpanM >= 525, `V9.3 E-W span must be >=525m, got ${ewSpanM.toFixed(1)}`);

  // 10c. Western Courtyard dispersed C-class buildings & continuous walkable connectors
  const westBuildings = bundle.entities.filter((e) => e.anchor[0] < -100);
  assert.ok(westBuildings.length >= 4, `Expected >=4 dispersed buildings in Western Courtyard (x<-100), got ${westBuildings.length}`);
  checkWalkLine("VR16W -> #16 五观堂 east stairs & threshold", -168.0, -24.0, -213.0, -24.0, 0.25, 0.35);
  checkWalkLine("VR16W -> #17 云水僧寮 east stairs & threshold", -168.0, 32.0, -215.2, 32.0, 0.25, 0.35);
  checkWalkLine("VR16W -> #33 西苑净房 east stairs & threshold", -168.0, 78.0, -218.6, 78.0, 0.25, 0.35);
  checkWalkLine("West spine -> behind #16 -> #22 大寮 east stairs", -196.0, -6.2, -260.0, -6.2, 0.4, 0.35);
  checkWalkLine("Behind #16 N-S -> #22 大寮 corner", -260.0, -6.2, -260.0, -24.0, 0.4, 0.35);
  checkWalkLine("Corner -> #22 大寮 east stairs & threshold", -260.0, -24.0, -269.2, -24.0, 0.25, 0.35);

  const footprints = bundle.entities.map((e) => ({
    id: e.id,
    fp: getEntityWorldFootprint(e),
  }));
  for (const { id, fp } of footprints) {
    const cx = (fp.stMinX + fp.stMaxX) * 0.5;
    const cz = (fp.stMinZ + fp.stMaxZ) * 0.5;
    if (id === "#39") {
      // Grand stone pailou intentionally stands OUTSIDE the south temple perimeter wall (z=252 > z=220)
      assert.equal(isPointInPolygonXZ(cx, cz, bundle.boundaryVertices), false, `#39 stone pailou must stand outside south wall!`);
      continue;
    }
    assert.equal(isPointInPolygonXZ(cx, cz, bundle.boundaryVertices), true, `Entity ${id} outside V9.3 boundary!`);
  }
  for (let i = 0; i < footprints.length; i++) {
    for (let j = i + 1; j < footprints.length; j++) {
      const a = footprints[i];
      const b = footprints[j];
      // #29 pavilion was cancelled in favor of open PLAT01 summit deck (it intentionally occupies PLAT01's center)
      if ((a.id === "#29" && b.id === "PLAT01") || (a.id === "PLAT01" && b.id === "#29")) continue;
      const ovX = Math.min(a.fp.stMaxX, b.fp.stMaxX) - Math.max(a.fp.stMinX, b.fp.stMinX);
      const ovZ = Math.min(a.fp.stMaxZ, b.fp.stMaxZ) - Math.max(a.fp.stMinZ, b.fp.stMinZ);
      assert.ok(!(ovX > 0.2 && ovZ > 0.2), `Stylobate overlap: ${a.id} vs ${b.id} (${ovX.toFixed(2)}×${ovZ.toFixed(2)}m)`);
    }
  }

  // 11. Place names & labels
  assert.ok(buildings.hallLabels.some((l) => l.name === "云海观景台"));
  assert.ok(buildings.hallLabels.some((l) => l.name === "大雄宝殿"));
  assert.ok(roads.zoneNames.some((z) => z.name.includes("通天云径")));

  // 12. Layered perimeter walls & ZERO pass-through across orthogonal + diagonal edges
  const perimWallCols = terrain.colliders.filter((c) => c.id.startsWith("COL_PERIM_WALL_"));
  assert.ok(perimWallCols.length >= 120, `Expected >=120 continuous perimeter wall colliders, got ${perimWallCols.length}`);
  assert.equal(walk.isPositionBlocked(0, 220, 0, 0.3).blocked, false, "Main south temple gate (0,220) must be open");
  assert.equal(walk.isPositionBlocked(-35, 220, 0, 0.3).blocked, true, "South perimeter wall west wing must block player");
  assert.equal(walk.isPositionBlocked(35, 220, 0, 0.3).blocked, true, "South perimeter wall east wing must block player");
  assert.equal(walk.isPositionBlocked(204, 199, 0, 0.3).blocked, true, "Diagonal SE perimeter wall midpoint must block player");
  assert.equal(walk.isPositionBlocked(-204, 199, 0, 0.3).blocked, true, "Diagonal SW perimeter wall midpoint must block player");

  // 13. #03 four-panel carved lattice door: outer 2 panels stay CLOSED, middle 2 panels swing inward 90°
  assert.equal(door03.isOpen, true, "DOOR_#03_SC must be open by default");
  assert.equal(door03.spec.bifold, true, "DOOR_#03_SC must use compact bi-fold folding leaves");
  assert.ok(door03.leftCollider.minZ > -9.2, `Middle-open left leaf must swing cleanly inward, got minZ=${door03.leftCollider.minZ}`);
  assert.ok(door03.rightCollider.minZ > -9.2, `Middle-open right leaf must swing cleanly inward, got minZ=${door03.rightCollider.minZ}`);
  assert.ok(door03.leftCollider.maxZ >= -6.7 && door03.rightCollider.maxZ >= -6.7, "Outer panels of #03 four-panel door must stay closed at doorway plane");
  for (const sid of ["DOOR_#03_SW", "DOOR_#03_SE"]) {
    const sd = doorSystem.doors.find((d) => d.spec.id === sid)!;
    assert.equal(sd.isOpen, true, `${sid} must be open by default for welcoming 3-portal facade`);
  }
  const door03Rc = new THREE.Raycaster();
  buildings.group.updateMatrixWorld(true);
  doorSystem.group.updateMatrixWorld(true);
  door03Rc.set(new THREE.Vector3(0, 3.42, -2.0), new THREE.Vector3(0, 0, -1));
  const openHits = door03Rc.intersectObjects([buildings.group, doorSystem.group], true);
  assert.ok(openHits.length > 0 && openHits[0].point.z < -26.0, `Expected unobstructed sightline into #03 altar, hit Z=${openHits[0]?.point.z}`);
  // Close -> solid barrier -> re-open -> clear
  doorSystem.setDoorOpen("DOOR_#03_SC", false);
  doorSystem.update(2.0);
  for (let i = 0; i < 40; i++) doorSystem.update(0.2);
  doorSystem.group.updateMatrixWorld(true);
  assert.equal(door03.openAmount, 0, "DOOR_#03_SC must finish closing cleanly");
  assert.equal(walk.isPositionBlocked(0, -6.6, 1.8, 0.35).blocked, true, "Closed #03 main door must block entry");
  doorSystem.setDoorOpen("DOOR_#03_SC", true);
  for (let i = 0; i < 40; i++) doorSystem.update(0.2);
  assert.equal(door03.openAmount, 1, "DOOR_#03_SC must finish re-opening cleanly");
  assert.equal(walk.isPositionBlocked(0, -6.6, 1.8, 0.35).blocked, false, "Re-opened #03 main door must be passable");

  // 13b. #03 Unobstructed elevated sightlines from doorway, mid-nave & bowing mat to BOTH Buddha head & mandorla apex!
  const sightlineChecks: Array<[string, THREE.Vector3, THREE.Vector3]> = [
    ["stair foot -> head", new THREE.Vector3(0, 1.8 + 1.62, -2.5), new THREE.Vector3(0, 1.8 + 9.74, -30.5)],
    ["south threshold -> head", new THREE.Vector3(0, 1.8 + 1.62, -7.2), new THREE.Vector3(0, 1.8 + 9.74, -30.5)],
    ["south threshold -> apex", new THREE.Vector3(0, 1.8 + 1.62, -7.2), new THREE.Vector3(0, 1.8 + 14.02, -30.5)],
    ["mid-nave -> head", new THREE.Vector3(0, 1.8 + 1.62, -16.0), new THREE.Vector3(0, 1.8 + 9.74, -30.5)],
    ["mid-nave -> apex", new THREE.Vector3(0, 1.8 + 1.62, -16.0), new THREE.Vector3(0, 1.8 + 14.02, -30.5)],
    ["bowing mat -> head", new THREE.Vector3(0, 1.8 + 1.62, -23.2), new THREE.Vector3(0, 1.8 + 9.74, -30.5)],
    ["bowing mat -> apex", new THREE.Vector3(0, 1.8 + 1.62, -23.2), new THREE.Vector3(0, 1.8 + 14.02, -30.5)],
  ];
  const sightlineReport: Record<string, string> = {};
  for (const [label, orig, target] of sightlineChecks) {
    const dir = target.clone().sub(orig).normalize();
    const dist = orig.distanceTo(target);
    door03Rc.set(orig, dir);
    const hits = door03Rc.intersectObjects([buildings.group], true);
    const blockingHit = hits.find((h) => h.distance < dist - 3.6 && h.point.z > -27.2);
    sightlineReport[label] = hits[0]
      ? `firstHit=(${hits[0].point.x.toFixed(2)},${hits[0].point.y.toFixed(2)},${hits[0].point.z.toFixed(2)})`
      : "CLEAR_NO_HIT";
    assert.equal(
      blockingHit,
      undefined,
      `#03 sightline [${label}] BLOCKED at Z=${blockingHit?.point.z.toFixed(2)} Y=${blockingHit?.point.y.toFixed(2)} (obj=${blockingHit?.object.name || "batched"})`,
    );
  }

  // 13c. Plaque direct-front raycast clearance check across ALL plaques in scene (zero darkTimber/roof fascia obstruction!)
  const plaqueRc = new THREE.Raycaster();
  const plaqueCheckReport: Record<string, string> = {};
  const blockedPlaques: string[] = [];
  let checkedPlaqueCount = 0;
  buildings.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const matName = (mesh.material as THREE.Material | undefined)?.name || "";
    if (!mesh.isMesh || !matName.startsWith("PLAQUE:")) return;
    checkedPlaqueCount += 1;
    const pos = new THREE.Vector3();
    mesh.getWorldPosition(pos);
    const q = new THREE.Quaternion();
    mesh.getWorldQuaternion(q);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    const box = new THREE.Box3().setFromObject(mesh);
    let worst = "CLEAR";
    for (const ty of [box.max.y - 0.08, pos.y, box.min.y + 0.08]) {
      const target = new THREE.Vector3(pos.x, ty, pos.z);
      const orig = target.clone().addScaledVector(normal, 4.0);
      if (![orig.x, orig.y, orig.z, target.x, target.y, target.z].every(Number.isFinite)) continue;
      plaqueRc.set(orig, target.clone().sub(orig).normalize());
      const hits = plaqueRc.intersectObject(buildings.group, true);
      const first = hits[0];
      if (!first) continue;
      const hitMatName = ((first.object as THREE.Mesh).material as THREE.Material | undefined)?.name || "unknown";
      if (hitMatName !== matName && first.distance < 3.92) {
        worst = `BLOCKED(${hitMatName}@d=${first.distance.toFixed(2)})`;
        blockedPlaques.push(`${matName}:${worst}`);
        break;
      }
    }
    plaqueCheckReport[matName.replace("PLAQUE:", "")] = worst;
  });
  assert.ok(checkedPlaqueCount >= 40, `Expected >=40 plaque meshes scanned, got ${checkedPlaqueCount}`);
  assert.equal(blockedPlaques.length, 0, `Blocked plaques found: ${blockedPlaques.join(", ")}`);

  // 13c2. Unified Han-Buddhist architectural realism elements: emerald roofs (#19/#23), Xuanzi polychrome friezes,
  //       all 26 pillar couplet raycast clearance, and #01/#02 north-door dado clearance
  let greenRoofMeshCount = 0;
  let xuanziFriezeMeshCount = 0;
  const coupletNames = new Set<string>();
  const blockedCouplets: string[] = [];
  buildings.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const matName = (mesh.material as THREE.Material | undefined)?.name || "";
    if (matName === "greenRoofTile") greenRoofMeshCount += 1;
    if (matName === "xuanziFrieze") xuanziFriezeMeshCount += 1;
    if (matName.startsWith("COUPLET:")) {
      coupletNames.add(matName);
      const pos = new THREE.Vector3();
      mesh.getWorldPosition(pos);
      const q = new THREE.Quaternion();
      mesh.getWorldQuaternion(q);
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
      const box = new THREE.Box3().setFromObject(mesh);
      for (const ty of [box.max.y - 0.12, pos.y, box.min.y + 0.12]) {
        const target = new THREE.Vector3(pos.x, ty, pos.z);
        const orig = target.clone().addScaledVector(normal, 3.0);
        if (![orig.x, orig.y, orig.z, target.x, target.y, target.z].every(Number.isFinite)) continue;
        plaqueRc.set(orig, target.clone().sub(orig).normalize());
        const first = plaqueRc.intersectObject(buildings.group, true)[0];
        if (!first) continue;
        const hitMatName = ((first.object as THREE.Mesh).material as THREE.Material | undefined)?.name || "unknown";
        if (hitMatName !== matName && first.distance < 2.94) {
          blockedCouplets.push(`${matName}@y=${ty.toFixed(2)}:${hitMatName}(d=${first.distance.toFixed(2)})`);
          break;
        }
      }
    }
  });
  assert.ok(greenRoofMeshCount >= 1, `Expected batched emerald-jade glazed roof tile mesh (#19/#23) >= 1, got ${greenRoofMeshCount}`);
  assert.ok(xuanziFriezeMeshCount >= 1, `Expected batched Xuanzi polychrome frieze mesh >= 1, got ${xuanziFriezeMeshCount}`);
  assert.equal(coupletNames.size, 30, `Expected 30 unique vertical couplet boards (14 halls + #05W inner altar), got ${coupletNames.size}`);
  assert.equal(blockedCouplets.length, 0, `Blocked couplets found: ${blockedCouplets.join(", ")}`);

  const northDoorBlockedByDado: string[] = [];
  for (const ds of buildings.doorSpecs) {
    if (!ds.id.startsWith("DOOR_#01_N") && !ds.id.startsWith("DOOR_#02_N")) continue;
    const [dx, dy, dz] = ds.worldCenter;
    const orig = new THREE.Vector3(dx, dy + 0.3, dz - 1.5);
    plaqueRc.set(orig, new THREE.Vector3(0, 0, 1));
    const first = plaqueRc.intersectObject(buildings.group, true)[0];
    if (first && first.distance < 2.2) {
      const hitMatName = ((first.object as THREE.Mesh).material as THREE.Material | undefined)?.name || "unknown";
      if (hitMatName === "stoneRailing") {
        northDoorBlockedByDado.push(`${ds.id}@d=${first.distance.toFixed(2)}`);
      }
    }
  }
  assert.equal(northDoorBlockedByDado.length, 0, `North doorways crossed by stoneRailing dado: ${northDoorBlockedByDado.join(", ")}`);

  // 13d. VR21 frame-by-frame continuous walking simulation from LANDMARKS.vr21 (0,-191.6) to PLAT01 summit!
  let wx = 0;
  let wz = -191.6;
  let wy = walk.sampleGround(wx, wz).y;
  let vr21WalkStalls = 0;
  const vr21StartY = wy;
  const waypoints: Array<[number, number]> = [
    ...smoothedVr21.slice(2).map((p): [number, number] => [p.x, p.z]),
    [V93_SUMMIT_CENTER_X, V93_SUMMIT_CENTER_Z + 1.5],
  ];
  for (const [tx, tz] of waypoints) {
    for (let step = 0; step < 60; step++) {
      const dx = tx - wx;
      const dz = tz - wz;
      const d = Math.hypot(dx, dz);
      if (d < 0.8) break;
      const move = Math.min(d, 0.35);
      const nx = wx + (dx / d) * move;
      const nz = wz + (dz / d) * move;
      const ng = walk.sampleGround(nx, nz);
      const res = walk.resolveCollision(nx, nz, ng.y, 0.3, wx, wz);
      if (Math.hypot(res.x - wx, res.z - wz) < 0.05) {
        vr21WalkStalls += 1;
        break;
      }
      wx = res.x;
      wz = res.z;
      wy = walk.sampleGround(wx, wz).y;
    }
  }
  assert.equal(vr21WalkStalls, 0, `VR21 walk simulation stalled ${vr21WalkStalls} times!`);
  assert.ok(wy >= V93_SUMMIT_ELEVATION_Y - 0.5, `VR21 walk sim must reach summit ~${V93_SUMMIT_ELEVATION_Y}m, ended at (${wx.toFixed(1)},${wy.toFixed(1)},${wz.toFixed(1)})`);

  // 13e. Fatang landing visual-vs-walkable parity check (no SPUR_#18 overhang!)
  roads.group.updateMatrixWorld(true);
  const ftWalkY = walk.sampleGround(0, -61.8).y;
  const downRc = new THREE.Raycaster(new THREE.Vector3(0, ftWalkY + 1.6, -61.8), new THREE.Vector3(0, -1, 0));
  const ftVisHit = downRc.intersectObjects([roads.group, buildings.group], true)[0];
  const ftDiffM = ftVisHit ? ftVisHit.point.y - ftWalkY : 0;
  assert.ok(Math.abs(ftDiffM) < 0.25, `Fatang landing visual-vs-walkable diff must be <0.25m, got ${ftDiffM.toFixed(3)}m`);

  // 13f. Visible outward entrance stair raycast checks (#19 藏经阁, #18, #04, #05, #16, #17, #22)
  const stairProbeRay = new THREE.Raycaster();
  const sampleStairVisY = (x: number, z: number, approxTopY: number): number => {
    stairProbeRay.set(new THREE.Vector3(x, approxTopY + 1.5, z), new THREE.Vector3(0, -1, 0));
    const hits = stairProbeRay.intersectObject(buildings.group, true);
    return hits[0] ? hits[0].point.y : -999;
  };
  const s19Low = sampleStairVisY(0, -100.45, 3.4);
  const s19Mid = sampleStairVisY(0, -101.2, 3.4);
  const s19Top = sampleStairVisY(0, -101.95, 3.4);
  assert.ok(s19Low > 2.4 && s19Mid > s19Low + 0.1 && s19Top > s19Mid + 0.1 && s19Top <= 3.45,
    `#19 outward stone stairs must visibly rise from 2.4->3.4m, got low=${s19Low.toFixed(2)} mid=${s19Mid.toFixed(2)} top=${s19Top.toFixed(2)}`);
  const s18Low = sampleStairVisY(0, -59.85, 3.3);
  const s18Top = sampleStairVisY(0, -61.35, 3.3);
  assert.ok(s18Low > 2.4 && s18Top > s18Low + 0.35, `#18 outward stairs must rise visibly, got ${s18Low.toFixed(2)}->${s18Top.toFixed(2)}`);
  assert.ok(sampleStairVisY(93.05, -16, 0.9) > sampleStairVisY(91.55, -16, 0.9) + 0.35, "#04 outward stairs must rise visibly");
  assert.ok(sampleStairVisY(-93.05, -16, 0.9) > sampleStairVisY(-91.55, -16, 0.9) + 0.35, "#05W outward stairs must rise visibly");
  assert.ok(sampleStairVisY(-93.05, -76.0, 3.3) > sampleStairVisY(-91.55, -76.0, 3.3) + 0.35, "#05 outward stairs must rise visibly");
  assert.ok(sampleStairVisY(-212.35, -24, 0.6) > sampleStairVisY(-211.45, -24, 0.6) + 0.2, "#16 outward stairs must rise visibly");
  assert.ok(sampleStairVisY(-214.65, 32, 0.5) > sampleStairVisY(-214.05, 32, 0.5) + 0.15, "#17 outward stairs must rise visibly");
  assert.ok(sampleStairVisY(-268.65, -24, 0.5) > sampleStairVisY(-268.05, -24, 0.5) + 0.15, "#22 outward stairs must rise visibly");
  // Confirm window mullions use darkTimber contrast against red/ochre/grey walls
  const buildingSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src/v92Temple/world/v92BuildingBuilder.ts"),
    "utf8",
  );
  const winBlock = buildingSrc.slice(buildingSrc.indexOf("function addFramedLatticeWindow"), buildingSrc.indexOf("function addCircularStoneMedallionWindow"));
  assert.ok(winBlock.includes("mats.darkTimber") && !winBlock.includes("mats.cinnabarWood"), "Window mullions must use mats.darkTimber for crisp wall contrast");

  // 14. VR21 continuous trail ribbon + buried earthen shoulders directly seated on terrain (zero floating cliff gaps!)
  roads.group.updateMatrixWorld(true);
  const vr21DownRc = new THREE.Raycaster();
  const sampleIdxs = [6, 18, 36, 54, smoothedVr21.length - 2];
  for (const idx of sampleIdxs) {
    const { x: px, y: roadY, z: pz } = smoothedVr21[idx];
    vr21DownRc.set(new THREE.Vector3(px, roadY + 2.0, pz), new THREE.Vector3(0, -1, 0));
    const vHits = vr21DownRc.intersectObject(roads.group, true);
    assert.ok(vHits.length > 0 && Math.abs(vHits[0].point.y - roadY) < 0.45, `VR21 continuous ribbon at idx=${idx} (${px.toFixed(1)},${pz.toFixed(1)}) expected ~${roadY.toFixed(2)}, got ${vHits[0]?.point.y.toFixed(2)}`);
  }
  assert.ok(roads.group.getObjectByName("V92_ROADS_BATCH"), "VR21 continuous ribbon should be batched cleanly into V92_ROADS_BATCH");
  // Confirm #19 Sutra Library has layered shelves populated with instanced box sets & scrolls
  const h19Grp = buildings.group.getObjectByName("ENTITY_#19");
  assert.ok(h19Grp, "ENTITY_#19 must exist");
  assert.ok(h19Grp.getObjectByName("SUTRA_BOX_SETS"), "#19 must contain instanced sutra box sets (函套)");
  assert.ok(h19Grp.getObjectByName("SUTRA_VOLUMES"), "#19 must contain instanced thread-bound sutra volumes (线装书)");
  assert.ok(h19Grp.getObjectByName("SUTRA_SCROLLS"), "#19 must contain instanced rolled sutra scrolls (卷轴)");

  // 15. Rich tree coverage & offering proportion checks
  assert.ok(terrain.treeCount >= 1400, `Expected >=1400 total trees/shrubs/bamboo across temple & VR21, got ${terrain.treeCount}`);
  const st03Grp = interactions.group.getObjectByName(`INTERACT_${st03.id}`)!;
  let maxStickLen = 0;
  let offeredFlowerCount = 0;
  let hasPointLight = false;
  const plantedSticks: THREE.Object3D[] = [];
  st03Grp.traverse((o) => {
    if (o.userData?.isStick) {
      maxStickLen = Math.max(maxStickLen, 0.78 * o.scale.y);
      plantedSticks.push(o);
    }
    if (o.userData?.isFlowerOffer) offeredFlowerCount += 1;
    if ((o as THREE.PointLight).isPointLight && (o as THREE.PointLight).intensity > 0) hasPointLight = true;
  });
  assert.ok(maxStickLen >= 1.1, `Expected #03 incense sticks >= 1.10m, got ${maxStickLen.toFixed(2)}m`);
  assert.ok(offeredFlowerCount >= 6, `Expected #03 multi-stem offered lotus bouquet >= 6 stems, got ${offeredFlowerCount}`);
  assert.equal(hasPointLight, true, "#03 must have active warm altar PointLight");

  // 15b. Incense stick symmetry & strict parallel bundle alignment inside censer
  assert.ok(plantedSticks.length >= 3, "Expected >=3 planted incense sticks in #03 censer");
  const firstBundle = plantedSticks.slice(0, 3);
  const meanStickX = firstBundle.reduce((s, o) => s + o.position.x, 0) / 3;
  assert.ok(Math.abs(meanStickX) < 0.005, `First 3 sticks must be centered symmetrically around X=0, got meanX=${meanStickX.toFixed(4)}`);
  for (const s of firstBundle) {
    assert.equal(s.rotation.x, 0, `Planted stick rot.x must be 0 (no crossing), got ${s.rotation.x}`);
    assert.ok(Math.abs(s.rotation.z) <= 0.03, `Planted stick rot.z must stay nearly parallel <=0.03, got ${s.rotation.z}`);
  }

  // 15c. First-person 3-stick incense offering rig lifecycle test
  const incenseRig = createV92IncenseRig(mats);
  assert.equal(incenseRig.isActive(), false, "Incense rig starts idle");
  let rigPlantCount = 0;
  incenseRig.startOffering(() => {
    rigPlantCount += 1;
  });
  assert.equal(incenseRig.isActive(), true, "Incense rig must become active on startOffering");
  assert.equal(incenseRig.group.visible, true, "Incense rig group must show during offering");
  incenseRig.update(0.5);
  assert.equal(rigPlantCount, 0, "Plant callback must NOT fire before stage 4 (p>=0.82)");
  for (let i = 0; i < 20; i++) incenseRig.update(0.15);
  assert.equal(rigPlantCount, 1, `Plant callback must fire exactly once at p>=0.82, fired ${rigPlantCount}`);
  assert.equal(incenseRig.isActive(), false, "Incense rig must finish & deactivate after 2.8s");
  incenseRig.dispose();

  // 16. Solid thick roofs (outward top +Y, downward soffit -Y, closed fascia walls)
  const testRoof = createSolidCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 33.2,
    spanDepth: 20.2,
    eaveY: 0,
    ridgeY: 7.4,
    thicknessM: 0.36,
  });
  let upNormals = 0;
  let downNormals = 0;
  let fasciaNormals = 0;
  const topNorm = testRoof.tileGeo.getAttribute("normal");
  for (let i = 0; i < topNorm.count; i++) {
    const ny = topNorm.getY(i);
    if (ny > 0.2) upNormals += 1;
    else if (Math.abs(ny) < 0.2) fasciaNormals += 1;
  }
  const sofNorm = testRoof.soffitGeo.getAttribute("normal");
  for (let i = 0; i < sofNorm.count; i++) {
    if (sofNorm.getY(i) < -0.2) downNormals += 1;
  }
  assert.ok(upNormals > 100, `Roof tileGeo must have outward upward (+Y) normals, got ${upNormals}`);
  assert.ok(downNormals > 100, `Roof soffitGeo must have outward downward (-Y) normals, got ${downNormals}`);
  assert.ok(fasciaNormals > 40, `Roof must include closed perimeter fascia skirts (horizontal normals), got ${fasciaNormals}`);
  // Verify thickness: solid soffit + rafters extend cleanly beneath the top tile shell eave line (>= 0.28m)
  testRoof.tileGeo.computeBoundingBox();
  testRoof.soffitGeo.computeBoundingBox();
  const roofDropM = testRoof.tileGeo.boundingBox!.min.y - testRoof.soffitGeo.boundingBox!.min.y;
  assert.ok(
    roofDropM >= 0.28,
    `Roof solid soffit + rafters must extend >= 0.28m beneath top tile eave line, got ${roofDropM.toFixed(3)}m`,
  );
  testRoof.tileGeo.dispose();
  testRoof.soffitGeo.dispose();
  testRoof.ridgeGeo.dispose();
  testRoof.goldGeo.dispose();
  testRoof.gableGeo?.dispose();

  // 17. #03 Forecourt traditional brick-stone plaza alignment
  const mainPlaza = roads.walkables.find((w) => w.id === "WALK_MAIN_COURTYARD");
  const imperialStrip = roads.walkables.find((w) => w.id === "WALK_MAIN_IMPERIAL_STRIP");
  assert.ok(mainPlaza, "WALK_MAIN_COURTYARD must exist");
  assert.ok(imperialStrip, "WALK_MAIN_IMPERIAL_STRIP must exist");
  assert.ok(Math.abs(mainPlaza.bounds.minZ - -3.7) < 0.08, `#03 plaza north edge must meet stylobate at -3.7, got ${mainPlaza.bounds.minZ}`);

  // 18. Tree trunk-radius vs perimeter wall clearance + open cloud-sea summit treeline exclusion!
  const treeCols = terrain.colliders.filter((c) => c.kind === "tree");
  let treeWallHits = 0;
  let summitTreelineHits = 0;
  let minTreeWallDistM = Infinity;
  let maxTreeY = -Infinity;
  for (const tc of treeCols) {
    const cx = (tc.minX + tc.maxX) * 0.5;
    const cz = (tc.minZ + tc.maxZ) * 0.5;
    const trunkR = Math.max((tc.maxX - tc.minX) * 0.5, (tc.maxZ - tc.minZ) * 0.5);
    const d = distToPolygonEdgeXZ(cx, cz, bundle.boundaryVertices);
    if (d < minTreeWallDistM) minTreeWallDistM = d;
    if (!isPointInPolygonXZ(cx, cz, bundle.boundaryVertices) || d < trunkR + 0.85) {
      treeWallHits += 1;
    }
    const distSummit = Math.hypot(cx - V93_SUMMIT_CENTER_X, cz - V93_SUMMIT_CENTER_Z);
    const terrY = bundle.getTerrainY(cx, cz);
    if (terrY > maxTreeY) maxTreeY = terrY;
    if (distSummit < 36.0 || terrY > V93_SUMMIT_TREELINE_MAX_Y + 1.0) {
      summitTreelineHits += 1;
    }
  }
  assert.equal(treeWallHits, 0, `Found ${treeWallHits} tree trunks clipping/crossing perimeter walls!`);
  assert.equal(summitTreelineHits, 0, `Found ${summitTreelineHits} trees intruding above treeline/into open summit horizon!`);

  // 18a. Verify ZERO tree trunks inside paved plazas, courtyards, connectors, or building stylobates
  const activePlazas = roads.walkables.filter(
    (w) => w.id.startsWith("WALK_") && !w.id.includes("VR21"),
  );
  const treePlazaHits: string[] = [];
  for (const tc of treeCols) {
    const cx = (tc.minX + tc.maxX) * 0.5;
    const cz = (tc.minZ + tc.maxZ) * 0.5;
    const r = Math.max((tc.maxX - tc.minX) * 0.5, (tc.maxZ - tc.minZ) * 0.5);
    for (const w of activePlazas) {
      const b = w.bounds;
      if (cx > b.minX - r && cx < b.maxX + r && cz > b.minZ - r && cz < b.maxZ + r) {
        treePlazaHits.push(`${tc.id}->${w.id}`);
      }
    }
    for (const e of bundle.entities) {
      if (e.id === "#29") continue;
      const fp = getEntityWorldFootprint(e);
      if (cx > fp.stMinX - r && cx < fp.stMaxX + r && cz > fp.stMinZ - r && cz < fp.stMaxZ + r) {
        treePlazaHits.push(`${tc.id}->BLDG:${e.id}`);
      }
    }
  }
  assert.equal(treePlazaHits.length, 0, `Found trees overlapping plazas/roads/buildings: ${treePlazaHits.join(", ")}`);

  // 18b. Dedicated Wishing Pavilion (`祈愿亭`) & pond rack (48 wooden ema plaques, dynamic text refresh!)
  assert.equal(prayerPlaques.racks.length, 2, "Must provide 2 prayer plaque sanctuaries");
  assert.equal(prayerPlaques.racks[0].isPavilion, true, "Guanyin wish sanctuary must be an open Wishing Pavilion (祈愿亭)");
  assert.equal(prayerPlaques.plaqueCount, 48, "Must provide 48 wooden ema plaques (24×2)");
  assert.equal(walk.isPositionBlocked(84.0, -41.5, 0, 0.3).blocked, true, "Guanyin wish pavilion rack must block");
  assert.equal(walk.isPositionBlocked(84.0, -37.5, 0, 0.3).blocked, false, "Walkway in front of Wishing Pavilion must stay open");
  assert.equal(walk.isPositionBlocked(189.0, -38.0, 0, 0.3).blocked, true, "Pond wish rack frame must block");
  assert.ok(prayerPlaques.findNearest(84.0, 0, -37.5), "Wishing Pavilion proximity prompt must detect visitor");
  prayerPlaques.refreshPlaques([
    { id: "w_test_1", category: "安康", text: "山河无恙", authorLabel: "云客", createdAt: Date.now(), slotIndex: 0 },
  ]);
  prayerPlaques.update(1.2);

  // 19. #03 Interactive Fortune Sticks (`抽签`) — 3D props, shake/rise animation, re-draw & per-session isolation
  assert.equal(fortuneSystem.stickCount, 20, "Bamboo cylinder must hold 20 protruding sticks");
  assert.ok(fortuneSystem.findNearest(V93_FORTUNE_STAND_POS[0], V93_FORTUNE_STAND_POS[1], V93_FORTUNE_STAND_POS[2] + 2.2), "Stand must detect player in front");
  const stickStartY = fortuneSystem.drawnStickMesh.position.y;
  const drawA1 = fortuneSystem.startDraw("session-A");
  assert.equal(drawA1.started, true, "Session A first draw must start");
  assert.equal(fortuneSystem.isShaking(), true, "Cylinder must enter shaking state");
  fortuneSystem.update(0.65);
  assert.ok(
    Math.abs(fortuneSystem.cylinderPivot.rotation.x) > 0.05 || Math.abs(fortuneSystem.cylinderPivot.rotation.z) > 0.05,
    "Bamboo cylinder must visibly tilt/shake mid-animation",
  );
  for (let i = 0; i < 20; i++) fortuneSystem.update(0.1);
  assert.equal(fortuneSystem.isRevealed(), true, "Draw must finish and reveal drawn stick");
  assert.ok(fortuneSystem.drawnStickMesh.position.y > stickStartY + 0.3, "Drawn stick must visibly rise out of cylinder");
  const resA1 = fortuneSystem.getSessionResult("session-A")!;
  assert.ok(resA1 && resA1.lot.lotNumber >= 1 && resA1.lot.lotNumber <= 24, "Drawn lot number must be 1..24");
  assert.equal(resA1.drawCount, 1);

  // Session B draw must NOT overwrite Session A!
  const drawB1 = fortuneSystem.startDraw("session-B");
  assert.equal(drawB1.started, true);
  for (let i = 0; i < 25; i++) fortuneSystem.update(0.1);
  const resB1 = fortuneSystem.getSessionResult("session-B")!;
  assert.equal(resB1.sessionId, "session-B");
  assert.equal(fortuneSystem.getSessionResult("session-A")?.lot.lotNumber, resA1.lot.lotNumber, "Session A result must remain isolated");
  // Re-draw on Session A increments drawCount cleanly
  assert.equal(fortuneSystem.startDraw("session-A").started, true);
  for (let i = 0; i < 25; i++) fortuneSystem.update(0.1);
  const resA2 = fortuneSystem.getSessionResult("session-A")!;
  assert.equal(resA2.drawCount, 2, "Re-draw on Session A must increment drawCount to 2");

  assert.ok(roadBuilderSrc.includes('treadMesh.name = "VR21_Continuous_Trail_Tread"'), "VR21 must keep continuous natural trail tread");
  assert.equal(vr21Group.getObjectByName("VR21_Natural_Flagstones"), undefined, "VR21 brick-patterned overlay flagstones must stay removed");

  console.log(
    JSON.stringify({
      siteAreaSqm: Math.round(siteAreaSqm),
      ewSpanM: Math.round(ewSpanM),
      westCourtyardCount: westBuildings.length,
      westCourtyardIds: westBuildings.map((b) => b.id),
      chunks: terrain.totalChunks,
      roads: roads.builtRoadIds.length,
      entities: buildings.builtEntityIds.length,
      doors: doorSystem.doors.length,
      closedDoors: doorSystem.doors.filter((d) => !d.spec.initialOpen).length,
      openDoors: doorSystem.doors.filter((d) => d.spec.initialOpen).length,
      trees: terrain.treeCount,
      treeWallHits,
      summitTreelineHits,
      maxTreeY: Number(maxTreeY.toFixed(2)),
      minTreeWallDistM: Number(minTreeWallDistM.toFixed(2)),
      pagodasTotal: pagodaIds.size,
      pagodaDoors: pagodaDoors.length,
      vr21XSpanM: Number(vr21XSpan.toFixed(1)),
      vr21MaxGradeDeg: Number(vr21MaxGradeDeg.toFixed(1)),
      vr21MaxTerrainDeltaM: Number(vr21MaxTerrainDeltaM.toFixed(2)),
      vr21TopTerrDeltaM: Number(vr21TopTerrDelta.toFixed(2)),
      vr21SlabCount: 0,
      summitElevationY: V93_SUMMIT_ELEVATION_Y,
      guardrailSegments: roads.guardrailSegments,
      prayerPlaques: prayerPlaques.plaqueCount,
      terrainColliders: terrain.colliders.length,
      perimeterWallColliders: perimWallCols.length,
      buildingColliders: buildings.colliders.length,
      pillarColliders: pillarColliders.length,
      occluderBoxes: buildings.occluderBoxes.length,
      staticMeshes: {
        doors: doorMeshes,
        buildings: buildingMeshes,
        roads: roadMeshes,
        total: doorMeshes + buildingMeshes + roadMeshes,
      },
      portalProbes: buildings.portalProbes.length,
      offeringStations: buildings.offeringStations.length,
      hall03SizeM: [e03.bodySize.width, e03.bodySize.depth, e03.bodySize.height],
      hall03StairW: V93_MAIN_HALL_03_SPEC.stairW,
      hall03FrontPillars: h03FrontXs,
      hall03MainDoorM: [V93_MAIN_HALL_03_SPEC.mainDoorW, V93_MAIN_HALL_03_SPEC.mainDoorH],
      hall03SideDoorM: [V93_MAIN_HALL_03_SPEC.sideDoorW, V93_MAIN_HALL_03_SPEC.sideDoorH],
      hall03DoorRatio: Number((V93_MAIN_HALL_03_SPEC.mainDoorW / V93_MAIN_HALL_03_SPEC.sideDoorW).toFixed(2)),
      hall28MHeightM: getH("#28M"),
      hall28S01HeightM: getH("#28S01"),
      eaveGaps: eaveGapReport,
      incenseCheck: { meanX: Number(meanStickX.toFixed(4)), maxRotZ: Number(Math.max(...firstBundle.map((s) => Math.abs(s.rotation.z))).toFixed(4)), rigPlantCount },
      hall03Sightlines: sightlineReport,
      plaqueChecks: plaqueCheckReport,
      stair19Check: [Number(s19Low.toFixed(2)), Number(s19Mid.toFixed(2)), Number(s19Top.toFixed(2))],
      vr21FullWalkSim: {
        start: [0, Number(vr21StartY.toFixed(2)), -191.6],
        end: [Number(wx.toFixed(2)), Number(wy.toFixed(2)), Number(wz.toFixed(2))],
        stalls: vr21WalkStalls,
      },
      fatangVisMinusWalkM: Number(ftDiffM.toFixed(3)),
      hall02ScreenHeightM: Number((screen02Col.maxY - screen02Col.minY).toFixed(2)),
      hall03IncenseStickM: Number(maxStickLen.toFixed(2)),
      hall03OfferedLotusStems: offeredFlowerCount,
      roofUpNormals: upNormals,
      roofDownNormals: downNormals,
      fortuneSticks: fortuneSystem.stickCount,
      fortuneDemoLots: [resA1.lot.lotNumber, resB1.lot.lotNumber, resA2.lot.lotNumber],
    }),
  );

  doorSystem.dispose();
  interactions.dispose();
  fortuneSystem.dispose();
  prayerPlaques.dispose();
  terrain.dispose();
  roads.dispose();
  buildings.dispose();
  mats.dispose();
});

test("V9.2 Phase 3B upgraded: architectural wall/wood/stone materials enforce opaque FrontSide in v92Materials.ts", () => {
  const matSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src/v92Temple/world/v92Materials.ts"),
    "utf8",
  );
  assert.ok(matSrc.includes("m.transparent = false"), "Must enforce transparent = false");
  assert.ok(matSrc.includes("m.opacity = 1.0"), "Must enforce opacity = 1.0");
  assert.ok(matSrc.includes("m.depthWrite = true"), "Must enforce depthWrite = true");
  assert.ok(matSrc.includes("m.depthTest = true"), "Must enforce depthTest = true");
  assert.ok(matSrc.includes("THREE.FrontSide"), "Must enforce THREE.FrontSide");
  for (const key of [
    "whiteMarble",
    "plasterWall",
    "plasterWarm",
    "wallImperialRed",
    "wallOchreHall",
    "wallQuietStucco",
    "wallInteriorWarm",
    "windowBacking",
    "cinnabarWood",
    "darkTimber",
    "jinzhuanFloor",
    "courtyardPlaza",
    "stairTread",
    "stairRiser",
    "stoneRailing",
    "bronzeBell",
    "lacquerDrum",
    "carvedDoor",
    "latticeWindow",
    "dougongTimber",
    "boundaryWall",
  ]) {
    assert.ok(matSrc.includes(key), `Opaque material '${key}' must be registered in v92Materials.ts`);
  }
  assert.ok(matSrc.includes("drawPerimeterWallPlaster"), "Perimeter wall must use textured Han-Buddhist plaster canvas");
  assert.ok(matSrc.includes("drawTemplePlasterStucco"), "Rank-differentiated exterior walls must use stucco canvas");
  const stuccoBlock = matSrc.slice(matSrc.indexOf("function drawTemplePlasterStucco"), matSrc.indexOf("function drawWindowPaperBacking"));
  assert.ok(!stuccoBlock.includes("ctx.arc("), "Exterior stucco must NOT paint blotchy circular marble spots via ctx.arc()");
  assert.ok(!matSrc.includes("#6e7e60") && !matSrc.includes("0x9aaa90"), "Formal stone road materials must NOT contain green moss blotch tints");
  assert.ok(matSrc.includes("drawWindowPaperBacking"), "Window backing must use warm dimmed rice paper canvas");
  assert.ok(matSrc.includes("latticeWindow = windowBacking"), "latticeWindow must alias warm dimmed windowBacking (zero bare white slabs)");
  assert.ok(matSrc.includes("drawCourtyardPlazaStone"), "#03 plaza must use ordered running-bond brick-stone texture");
});

test("V9.2 Phase 3B upgraded: frozen planning & src/App.tsx SHA-256 unchanged", () => {
  const baselinePath = path.resolve(
    process.cwd(),
    "docs/v9.2-new-masterplan/v9.2-errata-r1-20261219/00_PRE_CONSTRUCTION_SHA256_BASELINE.json",
  );
  const raw = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as {
    files: Array<{ path: string; sha256: string }>;
  };
  let checkedFrozen = 0;
  for (const f of raw.files) {
    if (
      f.path.startsWith("docs/v9.2-new-masterplan/review-round-02-20261217-0709/") ||
      f.path.startsWith("docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/") ||
      f.path === "src/App.tsx"
    ) {
      const full = path.resolve(process.cwd(), f.path);
      const digest = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
      assert.equal(digest, f.sha256, `Frozen file modified: ${f.path}`);
      checkedFrozen += 1;
    }
  }
  assert.ok(checkedFrozen >= 10);
});

test("V9.2 Phase 3B movement responsiveness: natural speeds, zero-drift stop, Arrow preventDefault & visibility cleanup", () => {
  const pageSrc = fs.readFileSync(
    path.resolve(process.cwd(), "src/v92Temple/ui/V92TempleScenePage.tsx"),
    "utf8",
  );
  assert.ok(pageSrc.includes("const V92_NORMAL_WALK_SPEED_MPS = 1.55;"), "Normal walk speed must be 1.55 m/s");
  assert.ok(pageSrc.includes("const V92_FAST_WALK_SPEED_MPS = 2.8;"), "Fast walk speed must be 2.8 m/s");
  assert.ok(pageSrc.includes('if (k.startsWith("arrow")) e.preventDefault();'), "Arrow keys must preventDefault");
  assert.ok(pageSrc.includes('document.addEventListener("visibilitychange", onVisibilityChange);'), "Must clear keys on visibilitychange");
  assert.ok(pageSrc.includes("Math.min(0.1, Math.max(0.001"), "dt clamp must be raised to 0.1s");
  const dprMatch = pageSrc.match(/Math\.min\(window\.devicePixelRatio \|\| 1,\s*([0-9.]+)\)/);
  assert.ok(dprMatch && Number(dprMatch[1]) <= 1.5, "DPR cap must be <= 1.5");
  assert.ok(pageSrc.includes("buildings.occluderBoxes.map"), "Label occlusion must use pre-batch Box3 bounds");
});

test("V9.3 two critical defects restoration: zero tree encroachments on #05/all roads & distinct Han-Buddhist hall massing", () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevWin = (globalThis as Record<string, unknown>).window;
  const fakeCtx = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "center", textBaseline: "middle",
    clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    getImageData() { return { data: new Uint8ClampedArray(16) }; },
    putImageData() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    bezierCurveTo() {}, quadraticCurveTo() {}, rect() {}, arcTo() {}, ellipse() {}, setLineDash() {},
    measureText() { return { width: 40 }; },
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => fakeCtx }),
  };
  (globalThis as Record<string, unknown>).window = {};

  try {
    const bundle = loadV92ConstructionBundle();
    const mats = createHeadlessMaterials();
    const roads = buildV92Roads(bundle, mats);
    const terrainA = buildV92Terrain(bundle, mats, roads.walkables);
    const terrainB = buildV92Terrain(bundle, mats, roads.walkables);
    const buildings = buildV92Buildings(bundle, mats);

    // Verify user-requested 文殊殿 (#05W) sits at #05's former spot and 地藏殿 (#05) is relocated behind it
    const wenshu = bundle.entities.find((e) => e.id === "#05W");
    const dizang = bundle.entities.find((e) => e.id === "#05");
    assert.ok(wenshu && wenshu.name.includes("文殊"), "#05W 文殊殿 must exist");
    assert.deepEqual(wenshu!.anchor, [-104.0, 0, -16.0], "#05W 文殊殿 must occupy former #05 spot");
    assert.ok(dizang && dizang.name.includes("地藏"), "#05 地藏殿 must exist");
    assert.deepEqual(dizang!.anchor, [-104.0, 2.4, -76.0], "#05 地藏殿 must be relocated forward onto west upper terrace row");

    const walkBoxes = roads.walkables
      .filter((w) => !w.id.includes("VR21"))
      .map((w) => ({ id: w.id, minX: w.bounds.minX, maxX: w.bounds.maxX, minZ: w.bounds.minZ, maxZ: w.bounds.maxZ }));
    const vr21Pts = getSmoothedVr21Points();
    const distToVr21Edge = (x: number, z: number) => {
      let minD = Infinity;
      for (let i = 0; i < vr21Pts.length - 1; i++) {
        const p0 = vr21Pts[i];
        const p1 = vr21Pts[i + 1];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const len2 = dx * dx + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((x - p0.x) * dx + (z - p0.z) * dz) / len2));
        const d = Math.hypot(x - (p0.x + u * dx), z - (p0.z + u * dz)) - (p0.widthM + p1.widthM) * 0.25;
        if (d < minD) minD = d;
      }
      return minD;
    };

    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    let totalTrunks = 0;
    let d05Hits = 0;
    let centerHits = 0;
    let trunkPadHits = 0;
    let buildingWalkHits = 0;

    terrainA.group.traverse((obj) => {
      if (!(obj instanceof THREE.InstancedMesh) || !obj.name.includes("trunks")) return;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, m);
        pos.setFromMatrixPosition(m);
        totalTrunks += 1;
        if (pos.x >= -88.5 && pos.x <= -62.0 && pos.z >= -21.5 && pos.z <= -10.5) d05Hits += 1;
        let minWalk = Infinity;
        for (const b of walkBoxes) {
          const dx = Math.max(b.minX - pos.x, 0, pos.x - b.maxX);
          const dz = Math.max(b.minZ - pos.z, 0, pos.z - b.maxZ);
          const d = dx === 0 && dz === 0 ? 0 : Math.hypot(dx, dz);
          if (d < minWalk) minWalk = d;
        }
        const vr21D = distToVr21Edge(pos.x, pos.z);
        if (minWalk === 0 || vr21D <= 0) centerHits += 1;
        else if (minWalk < 0.72 || vr21D < 0.72) trunkPadHits += 1;

        for (const bw of buildings.walkables) {
          const bb = bw.bounds;
          if (pos.x >= bb.minX - 0.3 && pos.x <= bb.maxX + 0.3 && pos.z >= bb.minZ - 0.3 && pos.z <= bb.maxZ + 0.3) {
            buildingWalkHits += 1;
            break;
          }
        }
      }
    });

    assert.ok(totalTrunks >= 2000, `Expected >=2000 real InstancedMesh trunk instances scanned, got ${totalTrunks}`);
    assert.equal(d05Hits, 0, `Expected 0 trees/shrubs in #05 地藏殿 front approach, found ${d05Hits}`);
    assert.equal(centerHits, 0, `Expected 0 trees/shrubs centered on any active road/spur/plaza/VR21, found ${centerHits}`);
    assert.equal(trunkPadHits, 0, `Expected 0 trees/shrubs inside road trunk clearance pad (<0.72m), found ${trunkPadHits}`);
    assert.equal(buildingWalkHits, 0, `Expected 0 trees/shrubs on any building stair/apron, found ${buildingWalkHits}`);
    assert.equal(terrainA.treeCount, terrainB.treeCount, "Terrain botanical count must be deterministic on reload");
    assert.equal(terrainA.colliders.length, terrainB.colliders.length, "Terrain collider count must be deterministic on reload");

    // Architectural differentiation checks
    const roofSrc = fs.readFileSync(path.resolve(process.cwd(), "src/v92Temple/world/v92RoofStructure.ts"), "utf8");
    const bldSrc = fs.readFileSync(path.resolve(process.cwd(), "src/v92Temple/world/v92BuildingBuilder.ts"), "utf8");
    for (const style of ["wudian", "juanshan", "yingshan", "xuanshan", "xieshan"]) {
      assert.ok(roofSrc.includes(`"${style}"`), `Roof builder must support ${style}`);
    }
    assert.ok(bldSrc.includes("isTwoStorySutra") && bldSrc.includes("floor2Y"), "#19 藏经阁 must build a true 2-story gallery");
    assert.ok(bldSrc.includes("临水敞轩卷棚水榭") || bldSrc.includes("美人靠"), "#23 莲池水榭 must be an open-sided waterside pavilion");
    assert.ok(bldSrc.includes("createOctagonalPagodaEaveTier"), "#11 钟楼 must feature an octagonal upper bell pavilion");
    assert.ok(bldSrc.includes("抱厦"), "#02/#18 must include projecting baosha entrance porticos");
    assert.ok(bldSrc.includes("中央攒尖采光天窗阁"), "#14 罗汉堂 must include central square daylight lantern pavilion");
    assert.ok(bldSrc.includes("采光气楼"), "#08 药师殿 must include raised emerald clerestory monitor");
  } finally {
    if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDoc;
    if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWin;
  }
});

test("V9.3 global architecture duplication elimination: zero duplicate entities/colliders, clean #03 balustrade, clear #19 shelves & single-assembly roofs", () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevWin = (globalThis as Record<string, unknown>).window;
  const fakeCtx = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "center", textBaseline: "middle",
    clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    getImageData() { return { data: new Uint8ClampedArray(16) }; },
    putImageData() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    bezierCurveTo() {}, quadraticCurveTo() {}, rect() {}, arcTo() {}, ellipse() {}, setLineDash() {},
    measureText() { return { width: 40 }; },
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => fakeCtx }),
  };
  (globalThis as Record<string, unknown>).window = {};

  try {
    const bundle = loadV92ConstructionBundle();
    const mats = createHeadlessMaterials();
    const buildings = buildV92Buildings(bundle, mats);
    try {
      // 1. Unique built entity IDs (54 masterplan + #05W 文殊殿 + 8 extra pagodas = 63)
      assert.equal(buildings.builtEntityIds.length, 55 + V93_EXTRA_PAGODAS.length);
      assert.equal(
        new Set(buildings.builtEntityIds).size,
        buildings.builtEntityIds.length,
        "Built entity IDs must be strictly unique",
      );

      // 2. Zero duplicate collider IDs
      const seenColIds = new Set<string>();
      for (const col of buildings.colliders) {
        assert.equal(seenColIds.has(col.id), false, `Duplicate collider ID found: ${col.id}`);
        seenColIds.add(col.id);
      }

      // 3. #03 duplicate legacy south rails removed; unified balustrade remains
      assert.equal(
        buildings.colliders.some((c) => c.id === "COL_#03_RAIL_W" || c.id === "COL_#03_RAIL_E"),
        false,
        "Legacy duplicate #03 COL_#03_RAIL_W/E colliders must be removed",
      );
      assert.ok(
        buildings.colliders.some((c) => c.id.startsWith("COL_#03_BAL_")),
        "Unified #03 stone balustrade colliders COL_#03_BAL_* must remain",
      );

      // 4. Zero overlapping guardrail<->guardrail colliders
      const guardrails = buildings.colliders.filter((c) => c.kind === "guardrail");
      for (let i = 0; i < guardrails.length; i++) {
        for (let j = i + 1; j < guardrails.length; j++) {
          const a = guardrails[i];
          const b = guardrails[j];
          const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
          const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
          const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
          if (ox > 0.05 && oz > 0.05 && oy > 0.05) {
            const minArea = Math.min((a.maxX - a.minX) * (a.maxZ - a.minZ), (b.maxX - b.minX) * (b.maxZ - b.minZ));
            const ratio = minArea > 0 ? (ox * oz) / minArea : 0;
            assert.ok(ratio <= 0.3, `Overlapping guardrails: ${a.id} <-> ${b.id} (ratio=${ratio.toFixed(2)})`);
          }
        }
      }

      // 5. Zero overlapping prop<->pillar colliders (#19 shelves clear of interior columns)
      const props = buildings.colliders.filter((c) => c.kind === "prop");
      const pillars = buildings.colliders.filter((c) => c.kind === "pillar");
      for (const a of props) {
        for (const b of pillars) {
          const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
          const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
          const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
          if (ox > 0.05 && oz > 0.05 && oy > 0.1) {
            const minArea = Math.min((a.maxX - a.minX) * (a.maxZ - a.minZ), (b.maxX - b.minX) * (b.maxZ - b.minZ));
            const ratio = minArea > 0 ? (ox * oz) / minArea : 0;
            assert.ok(ratio <= 0.25, `Prop pierces pillar: ${a.id} <-> ${b.id} (ratio=${ratio.toFixed(2)})`);
          }
        }
      }

      // 6. Source-level guards against reintroducing removed #01 3rd roof & leaked dougong buffers
      const bldSrc = fs.readFileSync(path.resolve(process.cwd(), "src/v92Temple/world/v92BuildingBuilder.ts"), "utf8");
      assert.equal(bldSrc.includes("山门中阁 16"), false, "#01 colliding 3rd-story roof must stay removed");
      assert.ok(bldSrc.includes("doubleEave?: boolean"), "addInteriorRoofStructure must clamp beams inside double-eave waist");
      assert.equal(bldSrc.includes("buildFourSidedDougongRing(parent, [],"), false, "addEaveDougong must track geometries instead of passing []");
      assert.ok(bldSrc.includes("skipDoorFrame?: boolean"), "Stone-arch portals must suppress duplicate inner red door frames");
      assert.equal(bldSrc.includes("if (mats && w >= 3.4 && wallCenterZ > 0)"), false, "Legacy auto-injected windows in buildSlottedWallZ must stay removed");
      assert.ok(bldSrc.includes("skipSouth: true,"), "#03 Daxiong Hall must suppress boxy south-front patch windows");

      // 7. V9.3-R2 expanded spacing guarantees (body/eave clearances without shrinking any hall)
      const byId = new Map(bundle.entities.map((e) => [e.id, e]));
      const eaveGap = (idA: string, idB: string) => {
        const a = byId.get(idA)!;
        const b = byId.get(idB)!;
        const fp = (e: typeof a) => {
          const rot = ((e.rotYDeg ?? 0) * Math.PI) / 180;
          const bw = e.bodySize?.width ?? 6;
          const bd = e.bodySize?.depth ?? 6;
          const rw = Math.abs(Math.cos(rot)) * bw + Math.abs(Math.sin(rot)) * bd;
          const rd = Math.abs(Math.sin(rot)) * bw + Math.abs(Math.cos(rot)) * bd;
          const ov = e.eaveOverhangM ?? 1.2;
          const cz = e.anchor[2] + (e.id === "#03" ? -1.6 : 0);
          return { minX: e.anchor[0] - rw * 0.5 - ov, maxX: e.anchor[0] + rw * 0.5 + ov, minZ: cz - rd * 0.5 - ov, maxZ: cz + rd * 0.5 + ov };
        };
        const fa = fp(a);
        const fb = fp(b);
        return Math.hypot(
          Math.max(fa.minX - fb.maxX, 0, fb.minX - fa.maxX),
          Math.max(fa.minZ - fb.maxZ, 0, fb.minZ - fa.maxZ),
        );
      };
      assert.ok(eaveGap("#03", "#04") >= 29.0, `#03-#04 eave gap too tight: ${eaveGap("#03", "#04").toFixed(2)}m`);
      assert.ok(eaveGap("#03", "#05W") >= 29.0, `#03-#05W eave gap too tight: ${eaveGap("#03", "#05W").toFixed(2)}m`);
      assert.ok(eaveGap("#04", "#15") >= 9.5, `#04-#15 eave gap too tight: ${eaveGap("#04", "#15").toFixed(2)}m`);
      assert.ok(eaveGap("#05W", "#14") >= 9.5, `#05W-#14 eave gap too tight: ${eaveGap("#05W", "#14").toFixed(2)}m`);
      assert.ok(eaveGap("#05", "#20") >= 6.5, `#05-#20 eave gap too tight: ${eaveGap("#05", "#20").toFixed(2)}m`);
      assert.ok(eaveGap("#06", "#14") >= 12.5, `#06-#14 eave gap too tight: ${eaveGap("#06", "#14").toFixed(2)}m`);
      assert.ok(eaveGap("#07", "#15") >= 12.5, `#07-#15 eave gap too tight: ${eaveGap("#07", "#15").toFixed(2)}m`);
      assert.ok(eaveGap("#06", "#08") >= 16.0, `#06-#08 eave gap too tight: ${eaveGap("#06", "#08").toFixed(2)}m`);
      assert.ok(eaveGap("#20", "#21") >= 12.0, `#20-#21 eave gap too tight: ${eaveGap("#20", "#21").toFixed(2)}m`);
      assert.ok(eaveGap("#16", "#17") >= 16.5, `#16-#17 eave gap too tight: ${eaveGap("#16", "#17").toFixed(2)}m`);
      assert.ok(eaveGap("#28M", "#28S04") >= 15.5, `#28M-#28S04 eave gap too tight: ${eaveGap("#28M", "#28S04").toFixed(2)}m`);
    } finally {
      buildings.dispose();
    }
  } finally {
    if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = prevDoc;
    if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = prevWin;
  }
});

