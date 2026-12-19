import {
  V92_AUTHORITATIVE_BASELINE_VERSION,
  V92_B28M_OPTION_A_SPEC,
  V92_CAPACITY_GOVERNANCE_CONSTANTS,
  V92_FROZEN_DATASET_SHA256,
} from "../config/v92FreezeConfig";
import type {
  V92LoadedBundle,
  V92ValidationCheckItem,
  V92ValidationReport,
} from "../types/v92Types";

function computePolygonAreaShoelace(
  vertices: Array<{ x: number; z: number }>,
): number {
  let sum = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const cur = vertices[i];
    const next = vertices[(i + 1) % vertices.length];
    sum += cur.x * next.z - next.x * cur.z;
  }
  return Math.abs(sum) / 2;
}

export function validateFrozenBundle(
  bundle: V92LoadedBundle,
): V92ValidationReport {
  const checks: V92ValidationCheckItem[] = [];
  const blockers: string[] = [];
  const pendingItems: string[] = [];

  const addCheck = (item: V92ValidationCheckItem) => {
    checks.push(item);
    if (item.status === "BLOCKED") {
      blockers.push(`[${item.code}] ${item.title}: ${item.detail}`);
    } else if (item.status === "PENDING") {
      pendingItems.push(`[${item.code}] ${item.title}: ${item.detail}`);
    }
  };

  // 1. Baseline version & manifest
  const manifestVersion = bundle.manifest?.baselineVersion;
  if (manifestVersion === V92_AUTHORITATIVE_BASELINE_VERSION) {
    addCheck({
      code: "CHK-MANIFEST-VERSION",
      title: "冻结基线版本校验",
      status: "PASS",
      detail: `baselineVersion=${manifestVersion}, option=${bundle.manifest.chosenB28MOption.option}`,
      sourceFile: "00_FREEZE_BASELINE_MANIFEST.json",
    });
  } else {
    addCheck({
      code: "CHK-MANIFEST-VERSION",
      title: "冻结基线版本校验",
      status: "BLOCKED",
      detail: `期望 ${V92_AUTHORITATIVE_BASELINE_VERSION}，实际 ${String(manifestVersion)}`,
      sourceFile: "00_FREEZE_BASELINE_MANIFEST.json",
    });
  }

  // 2. Raw SHA-256 checksums if loaded from Node filesystem
  if (bundle.rawChecksumsSha256) {
    const mismatches: string[] = [];
    for (const [filename, expectedSha] of Object.entries(
      V92_FROZEN_DATASET_SHA256,
    )) {
      const actualSha = bundle.rawChecksumsSha256[filename];
      const manifestSha =
        bundle.manifest.authoritativeDatasetChecksumsSha256?.[filename];
      if (actualSha !== expectedSha || manifestSha !== expectedSha) {
        mismatches.push(
          `${filename} (actual=${actualSha}, manifest=${manifestSha}, expected=${expectedSha})`,
        );
      }
    }
    addCheck({
      code: "CHK-DATASET-SHA256",
      title: "01..06 原始数据集 SHA-256 完整性校验",
      status: mismatches.length === 0 ? "PASS" : "BLOCKED",
      detail:
        mismatches.length === 0
          ? "6 个权威数据集 SHA-256 与冻结清单完全一致"
          : `发现校验不一致: ${mismatches.join("; ")}`,
      sourceFile: "00_FREEZE_BASELINE_MANIFEST.json",
    });
  } else {
    addCheck({
      code: "CHK-DATASET-SHA256",
      title: "01..06 原始数据集 SHA-256 完整性校验",
      status: "PENDING",
      detail: "当前处于纯浏览器静态 JSON 导入模式，原始字节 SHA-256 校验仅在 Node 运行时执行",
      sourceFile: "00_FREEZE_BASELINE_MANIFEST.json",
    });
  }

  // 3. Master Boundary
  const vertices = bundle.masterBoundary.verticesXZ ?? [];
  const computedArea = computePolygonAreaShoelace(vertices);
  const roundedArea = Math.round(computedArea * 100) / 100;
  const boundaryOk =
    vertices.length === 20 &&
    Math.abs(roundedArea - 140000.0) <= 0.01 &&
    bundle.masterBoundary.terrainModel?.cloudSummitPlatformOverride?.elevationY ===
      28.2;
  addCheck({
    code: "CHK-BOUNDARY-01",
    title: "规划红线 20 顶点与 140,000.00㎡ 闭合校验",
    status: boundaryOk ? "PASS" : "BLOCKED",
    detail: `顶点数=${vertices.length}, Shoelace=${computedArea.toFixed(4)}㎡ (rounded=${roundedArea.toFixed(2)}㎡), PLAT01_Y=${bundle.masterBoundary.terrainModel?.cloudSummitPlatformOverride?.elevationY}`,
    sourceFile: "01_MASTER_BOUNDARY.json",
  });

  // 4. Zones 9+1
  const rectZones = bundle.zones.rectangularZones ?? [];
  const rectSumSqm = rectZones.reduce((acc, z) => acc + z.areaSqm, 0);
  const zonesOk =
    rectZones.length === 9 &&
    bundle.zones.totalPlannedZones === 10 &&
    bundle.zones.rectangularCornerCount === 36 &&
    rectSumSqm === 68420 &&
    bundle.zones.complementZone?.id === "V92-Z10";
  addCheck({
    code: "CHK-ZONES-02",
    title: "9 矩形分区 + V92-Z10 补集分区校验",
    status: zonesOk ? "PASS" : "BLOCKED",
    detail: `rectZones=${rectZones.length}, corners=${bundle.zones.rectangularCornerCount}, rectAreaSum=${rectSumSqm}㎡, complement=${bundle.zones.complementZone?.complementAreaSqm}㎡`,
    sourceFile: "02_ZONES.json",
  });

  // 5. Entities count & #28M Option A strict enforcement
  const entities = bundle.entities.entities ?? [];
  const entityMap = new Map(entities.map((e) => [e.id, e]));
  const b28m = entityMap.get("#28M");
  const soloCottages = entities.filter((e) => /^#28S\d{2}$/.test(e.id));

  const entitiesCountOk =
    bundle.entities.totalEntities === 54 && entities.length === 54;
  addCheck({
    code: "CHK-ENTITIES-COUNT",
    title: "54 个规划实体数量与空间归属校验",
    status: entitiesCountOk ? "PASS" : "BLOCKED",
    detail: `declaredTotal=${bundle.entities.totalEntities}, actualCount=${entities.length}`,
    sourceFile: "03_ENTITIES.json",
  });

  const manifestB28M = bundle.manifest.chosenB28MOption;
  const optionAConflictReasons: string[] = [];
  if (!b28m) {
    optionAConflictReasons.push("03_ENTITIES.json 缺少 #28M 记录");
  } else {
    if (
      b28m.bodySize.width !== V92_B28M_OPTION_A_SPEC.bodyWidthM ||
      b28m.bodySize.depth !== V92_B28M_OPTION_A_SPEC.bodyDepthM ||
      b28m.bodySize.height !== V92_B28M_OPTION_A_SPEC.bodyHeightM
    ) {
      optionAConflictReasons.push(
        `#28M bodySize=${b28m.bodySize.width}×${b28m.bodySize.depth}×${b28m.bodySize.height}，违反冻结方案 A (${V92_B28M_OPTION_A_SPEC.bodyWidthM}×${V92_B28M_OPTION_A_SPEC.bodyDepthM}×${V92_B28M_OPTION_A_SPEC.bodyHeightM})`,
      );
    }
    if (
      b28m.bodySize.width === V92_B28M_OPTION_A_SPEC.rejectedBodyWidthM &&
      b28m.bodySize.depth === V92_B28M_OPTION_A_SPEC.rejectedBodyDepthM
    ) {
      optionAConflictReasons.push("检测到已作废方案 B (44×24m)");
    }
    if (
      Math.abs(
        b28m.interiorClearAreaSqm - V92_B28M_OPTION_A_SPEC.interiorNetAreaSqm,
      ) > 1e-6
    ) {
      optionAConflictReasons.push(
        `interiorClearAreaSqm=${b28m.interiorClearAreaSqm} !== ${V92_B28M_OPTION_A_SPEC.interiorNetAreaSqm}`,
      );
    }
    if (
      b28m.subRoomBreakdownSqm?.mainZenHallSqm !==
        V92_B28M_OPTION_A_SPEC.mainZenHallSqm ||
      b28m.subRoomBreakdownSqm?.groupRooms4TotalSqm !==
        V92_B28M_OPTION_A_SPEC.groupRooms4Sqm ||
      Math.abs(
        (b28m.subRoomBreakdownSqm?.corridorLobbyPartitionsSqm ?? 0) -
          V92_B28M_OPTION_A_SPEC.corridorLobbyWallsSqm,
      ) > 1e-6
    ) {
      optionAConflictReasons.push("subRoomBreakdownSqm 与方案 A 拆分不匹配");
    }
  }
  if (
    manifestB28M?.option !== "OPTION_A" ||
    manifestB28M?.decision !== "APPROVED_AND_FROZEN" ||
    manifestB28M?.mainCompoundSeats !== 128 ||
    manifestB28M?.meditationCompoundTotalSeats !== 138 ||
    soloCottages.length !== 10
  ) {
    optionAConflictReasons.push(
      `manifestB28M option=${manifestB28M?.option}, main=${manifestB28M?.mainCompoundSeats}, total=${manifestB28M?.meditationCompoundTotalSeats}, solo=${soloCottages.length}`,
    );
  }

  addCheck({
    code: "CHK-B28M-OPTION-A",
    title: "#28M 方案 A (40×22m / 807.04㎡ / 128+10=138席) 强制裁决校验",
    status: optionAConflictReasons.length === 0 ? "PASS" : "BLOCKED",
    detail:
      optionAConflictReasons.length === 0
        ? `已锁定方案 A: 40×22×7.6m, 净面积=807.04㎡ (440+256+111.04), 主院=128席 + 10林舍=138席; 上游#28M.status="${b28m?.status}" 保持原档不篡改并按 02_B28M_OPTION_A_DECISION_RECORD 锁定。`
        : optionAConflictReasons.join("; "),
    sourceFile: "03_ENTITIES.json & 00_FREEZE_BASELINE_MANIFEST.json",
  });

  // 6. Roads count & entity cross-references
  const roads = bundle.roads.roads ?? [];
  const missingEntityRefs: string[] = [];
  for (const r of roads) {
    for (const refId of [...r.passThroughPortals, ...r.connectedBuildings]) {
      if (!entityMap.has(refId)) {
        missingEntityRefs.push(`${r.id}->${refId}`);
      }
    }
  }
  const roadsOk =
    bundle.roads.totalRoads === 61 &&
    roads.length === 61 &&
    missingEntityRefs.length === 0;
  addCheck({
    code: "CHK-ROADS-04",
    title: "61 条独立道路及实体引用完整性校验",
    status: roadsOk ? "PASS" : "BLOCKED",
    detail:
      roadsOk
        ? `roads=${roads.length}, categories=${bundle.roads.roadTaxonomyCategories.length}, 全部路-建筑引用命中 54 实体`
        : `roads=${roads.length}/${bundle.roads.totalRoads}, missingRefs=[${missingEntityRefs.join(",")}]`,
    sourceFile: "04_ROADS.json",
  });

  // 7. Capacity Part A / Part B / Part C / NonVisitor / Z09
  const cap = bundle.capacityInputs;
  const partAIndoorCapacity = cap.partA_visitorIndoorHalls.reduce(
    (acc, item) => acc + item.capacity,
    0,
  );
  const b28MainCap = cap.partA_visitorIndoorHalls
    .filter((i) => i.id === "#28M-MainHall" || i.id === "#28M-Group4")
    .reduce((acc, i) => acc + i.capacity, 0);
  const b28SoloCap =
    cap.partA_visitorIndoorHalls.find((i) => i.id === "#28S01..10")?.capacity ??
    0;

  let partBOutdoorCapacity = 0;
  let v92P09Cap = 0;
  for (const plaza of cap.partB_outdoorStayPlazas) {
    const deductSlope = plaza.deductSlopeNonStayableSqm ?? 0;
    const effectiveSqm =
      plaza.zoneGrossSqm -
      plaza.deductBuildingsSqm -
      plaza.deductWaterSqm -
      plaza.deductRoadsSqm -
      deductSlope;
    const c = Math.floor(effectiveSqm / plaza.sqmPerPerson);
    partBOutdoorCapacity += c;
    if (plaza.zoneId === "V92-Z09" || plaza.id === "V92-P09") {
      v92P09Cap = c;
    }
  }
  const b29Cap =
    cap.partA_visitorIndoorHalls.find((i) => i.id === "#29")?.capacity ?? 0;
  const z09ComputedHardCap = b29Cap + v92P09Cap;
  const z09ComputedWarn = Math.floor(z09ComputedHardCap * 0.9);

  const partCBatchCapacity = cap.partC_rotationalTurnoverFacilities.reduce(
    (acc, item) => acc + item.seatsPerBatch,
    0,
  );
  const partCDailyTurnover = cap.partC_rotationalTurnoverFacilities.reduce(
    (acc, item) => acc + item.dailyTurnoverCapacity,
    0,
  );
  const excludedServiceSlots = cap.partA_nonVisitorServiceSupport.reduce(
    (acc, item) =>
      acc + (item.countedInVisitorCapacity === false ? item.serviceSlots : 0),
    0,
  );
  const nonVisitorWronglyIncluded = cap.partA_nonVisitorServiceSupport.some(
    (i) => i.countedInVisitorCapacity !== false,
  );
  const simultaneousWorshipStayTotal =
    partAIndoorCapacity + partBOutdoorCapacity;
  const upstreamManifestPlusPartCBatchRef =
    simultaneousWorshipStayTotal + partCBatchCapacity;

  const capacityMismatches: string[] = [];
  if (
    cap.targets.dailyNormalTarget !==
      V92_CAPACITY_GOVERNANCE_CONSTANTS.dailySimultaneousTarget ||
    cap.targets.peakSimultaneousTarget !==
      V92_CAPACITY_GOVERNANCE_CONSTANTS.peakSimultaneousTarget
  ) {
    capacityMismatches.push("3000/5000 全寺同时在场目标不匹配");
  }
  if (
    partAIndoorCapacity !== V92_CAPACITY_GOVERNANCE_CONSTANTS.partAIndoorTotal
  ) {
    capacityMismatches.push(
      `PartA=${partAIndoorCapacity} !== ${V92_CAPACITY_GOVERNANCE_CONSTANTS.partAIndoorTotal}`,
    );
  }
  if (b28MainCap !== 128 || b28SoloCap !== 10 || b28MainCap + b28SoloCap !== 138) {
    capacityMismatches.push(
      `#28 容量口径异常: main=${b28MainCap}, solo=${b28SoloCap}`,
    );
  }
  if (
    partBOutdoorCapacity !==
    V92_CAPACITY_GOVERNANCE_CONSTANTS.partBOutdoorTotal
  ) {
    capacityMismatches.push(
      `PartB=${partBOutdoorCapacity} !== ${V92_CAPACITY_GOVERNANCE_CONSTANTS.partBOutdoorTotal}`,
    );
  }
  if (
    simultaneousWorshipStayTotal !==
    V92_CAPACITY_GOVERNANCE_CONSTANTS.simultaneousABTotal
  ) {
    capacityMismatches.push(
      `A+B=${simultaneousWorshipStayTotal} !== ${V92_CAPACITY_GOVERNANCE_CONSTANTS.simultaneousABTotal}`,
    );
  }
  if (
    partCBatchCapacity !==
      V92_CAPACITY_GOVERNANCE_CONSTANTS.partCRotationalBatchTotal ||
    partCDailyTurnover !==
      V92_CAPACITY_GOVERNANCE_CONSTANTS.partCRotationalDailyTurnover
  ) {
    capacityMismatches.push(
      `PartC=${partCBatchCapacity}/${partCDailyTurnover}`,
    );
  }
  if (
    excludedServiceSlots !==
      V92_CAPACITY_GOVERNANCE_CONSTANTS.nonVisitorServiceExcludedSlots ||
    nonVisitorWronglyIncluded
  ) {
    capacityMismatches.push(`Excluded=${excludedServiceSlots}`);
  }
  if (
    upstreamManifestPlusPartCBatchRef !==
    V92_CAPACITY_GOVERNANCE_CONSTANTS.upstreamCombinedWithPartCBatchRef
  ) {
    capacityMismatches.push(
      `UpstreamA+B+C_batch=${upstreamManifestPlusPartCBatchRef} !== ${V92_CAPACITY_GOVERNANCE_CONSTANTS.upstreamCombinedWithPartCBatchRef}`,
    );
  }
  if (
    z09ComputedHardCap !== V92_CAPACITY_GOVERNANCE_CONSTANTS.v92Z09HardCap ||
    z09ComputedWarn !== V92_CAPACITY_GOVERNANCE_CONSTANTS.v92Z09WarnThreshold
  ) {
    capacityMismatches.push(
      `V92-Z09=${z09ComputedHardCap}(warn=${z09ComputedWarn})`,
    );
  }

  // Cross-verify raw frozen CSV SUMMARY row read-only (note: frozen CSV SUMMARY stores A+B+C_batch=11043,
  // while authoritative simultaneous worship/stay capacity is strictly A+B=10555)
  if (bundle.capacityCsvRows && bundle.capacityCsvRows.length > 0) {
    const summaryRow = bundle.capacityCsvRows.find(
      (r) => r.part === "SUMMARY" && r.id === "TOTAL-VISITOR",
    );
    if (
      !summaryRow ||
      summaryRow.simultaneousCapacity !== upstreamManifestPlusPartCBatchRef
    ) {
      capacityMismatches.push(
        `CSV SUMMARY row mismatch: ${summaryRow?.simultaneousCapacity}`,
      );
    }
  }

  addCheck({
    code: "CHK-CAPACITY-05-06",
    title: "Part A+B 同时在场口径 (10,555) 与 Part C/NonVisitor 严格隔离校验",
    status: capacityMismatches.length === 0 ? "PASS" : "BLOCKED",
    detail:
      capacityMismatches.length === 0
        ? `同时在场合计(A+B)=${simultaneousWorshipStayTotal} (PartA=${partAIndoorCapacity} + PartB=${partBOutdoorCapacity}); PartC 餐饮茶寮单批=${partCBatchCapacity}/日翻台=${partCDailyTurnover}(不并入A+B); 剔除后勤=${excludedServiceSlots}; 日常/峰值目标=${cap.targets.dailyNormalTarget}/${cap.targets.peakSimultaneousTarget}; V92-Z09预警/硬上限=${z09ComputedWarn}/${z09ComputedHardCap}（注：上游冻结CSV/Manifest另附A+B+C单批参考数=${upstreamManifestPlusPartCBatchRef}）`
        : capacityMismatches.join("; "),
    sourceFile: "05_CAPACITY_INPUTS.json & 06_CAPACITY_RESULTS.csv",
  });

  // 8. Honest PENDING status preservation check
  const pendingEntitiesCount = entities.filter(
    (e) => e.status === "PENDING" || e.status === "NEEDS_APPROVAL",
  ).length;
  const pendingRoadsCount = roads.filter((r) => r.status === "PENDING").length;
  addCheck({
    code: "CHK-PENDING-PRESERVED",
    title: "未施工三维实体与未实施项 PENDING 状态诚实保留",
    status:
      pendingEntitiesCount === 54 && pendingRoadsCount === 61
        ? "PENDING"
        : "BLOCKED",
    detail: `3D 建筑生产实体 PENDING=${pendingEntitiesCount}/54、3D 道路施工 PENDING=${pendingRoadsCount}/61，Phase 3A 仅建立数据校验与基础骨架，绝不把未施工项标为 PASS。`,
    sourceFile: "03_ENTITIES.json & 04_ROADS.json",
  });

  return {
    baselineVersion: String(manifestVersion ?? "UNKNOWN"),
    validatedAt: new Date().toISOString(),
    overallStatus: blockers.length === 0 ? "PASS" : "BLOCKED",
    summary: {
      boundaryVertices: vertices.length,
      boundaryAreaSqm: roundedArea,
      rectangularZones: rectZones.length,
      totalZones: bundle.zones.totalPlannedZones,
      entityCount: entities.length,
      roadCount: roads.length,
      b28mOption: manifestB28M?.option ?? "UNKNOWN",
      b28mMainSeats: b28MainCap,
      b28mTotalSeats: b28MainCap + b28SoloCap,
      partAIndoorCapacity,
      partBOutdoorCapacity,
      simultaneousWorshipStayTotal,
      partCBatchCapacity,
      partCDailyTurnover,
      excludedServiceSlots,
      upstreamManifestPlusPartCBatchRef,
      v92Z09HardCap: z09ComputedHardCap,
      v92Z09WarnThreshold: z09ComputedWarn,
      pendingEntitiesCount,
      pendingRoadsCount,
    },
    checks,
    blockers,
    pendingItems,
  };
}
