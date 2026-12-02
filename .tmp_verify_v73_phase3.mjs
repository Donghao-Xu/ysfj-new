import path from "node:path";
import {
  attachErrorCollectors,
  BASE_URL,
  createIncrementalReporter,
  ensurePerfPanel,
  launchTestBrowser,
  readTelemetry,
  setInfoPanelVisible,
  setQualityLite,
  SHOTS_DIR,
  waitForSceneReady,
  waitFrames,
  walkSegmentWithTelemetry,
} from "./.tmp_verify_v73_common.mjs";

const PHASE3_CHECKS = [
  { id: "p3_v73_initial_load", label: "1. 加载 V7.3 双建筑模式" },
  { id: "p3_switch_v72", label: "2. 切换至 V7.2 大雄宝殿单体验证模式" },
  { id: "p3_v72_structure_spec", label: "3. 检查大雄宝殿结构和规格" },
  { id: "p3_v72_climb_enter", label: "4. 实际走上台阶并进入大雄宝殿" },
  { id: "p3_v72_move_exit", label: "5. 在殿内移动并正常退出" },
  { id: "p3_switch_v70", label: "6. 切换至 V7.0 全寺建筑群模式" },
  { id: "p3_v70_display", label: "7. 检查 V7.0 场景正常显示并可移动" },
  { id: "p3_switch_back_v73", label: "8. 再次切换回 V7.3 双建筑模式" },
  { id: "p3_v73_reload_dual", label: "9. 检查双建筑恢复与无残留/重复建筑" },
  { id: "p3_no_stale_state", label: "10. 检查状态残留、白屏、碰撞与双殿漫游状态" },
];

async function switchModeAndWait(
  page,
  buttonLabel,
  expectedTitleSnippet,
  telemetryPredicate,
  timeoutMs = 45000,
) {
  const t0 = Date.now();
  await page.getByRole("button", { name: buttonLabel }).click();
  await page.waitForFunction(
    (titlePart) => {
      const h1 = document.querySelector("header h1")?.textContent || "";
      const text = document.body.innerText;
      return (
        h1.includes(titlePart) &&
        !text.includes("正在构建 V7.") &&
        !text.includes("正在切换至 V7.")
      );
    },
    expectedTitleSnippet,
    { timeout: timeoutMs },
  );

  // Wait until telemetry actually reflects the newly built mode's scene & pose
  let metrics = await readTelemetry(page);
  const pollStart = Date.now();
  while (Date.now() - pollStart < 12000) {
    if (telemetryPredicate(metrics)) break;
    await page.waitForTimeout(250);
    metrics = await readTelemetry(page);
  }
  await page.waitForTimeout(700);
  metrics = await readTelemetry(page);
  return { elapsedMs: Date.now() - t0, metrics };
}

async function captureViewportShot(page, reporter, filename) {
  const shotPath = path.join(SHOTS_DIR, filename);
  await ensurePerfPanel(page, false);
  await setInfoPanelVisible(page, false);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: shotPath });
  reporter.addScreenshot(shotPath);
  await ensurePerfPanel(page, true);
  return shotPath;
}

async function checkCanvasHealthy(page) {
  return page.evaluate(() => {
    const c = document.querySelector("canvas");
    const r = c?.getBoundingClientRect();
    const textLen = document.body.innerText.trim().length;
    return {
      exists: Boolean(c),
      width: r ? Math.round(r.width) : 0,
      height: r ? Math.round(r.height) : 0,
      nonBlankDom: textLen > 50,
    };
  });
}

export async function runPhase3() {
  const reporter = createIncrementalReporter("phase3", PHASE3_CHECKS, {
    viewport: "960x540 (lite mode)",
    qualityMode: "lite",
  });

  const browser = await launchTestBrowser();
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await context.newPage();
  const { consoleErrors, pageErrors } = attachErrorCollectors(page, (kind, msg) =>
    reporter.addError(kind, msg),
  );

  const modeTransitions = [];

  try {
    // 1. 打开 /ai-temple-lab，确认 V7.3 双建筑模式
    const tInit0 = Date.now();
    await page.goto(`${BASE_URL}/ai-temple-lab`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await waitForSceneReady(page, "正在构建 V7.3 大雄宝殿与观音殿", 35000);
    await setQualityLite(page);
    const v73InitMetrics = await readTelemetry(page);
    const v73InitTitle = await page.locator("header h1").innerText();
    const initElapsedMs = Date.now() - tInit0;
    const initCanvas = await checkCanvasHealthy(page);
    await captureViewportShot(page, reporter, "07a_p3_v73_initial.png");

    modeTransitions.push({
      step: "1_v73_initial",
      title: v73InitTitle,
      switchElapsedMs: initElapsedMs,
      initLoadMs: v73InitMetrics.initLoadMs,
      objects: v73InitMetrics.objects,
      triangles: v73InitMetrics.triangles,
      drawResources: v73InitMetrics.drawResources,
      buildingCountInStats: v73InitMetrics.buildingCountInStats,
      pose: [v73InitMetrics.x, v73InitMetrics.z, v73InitMetrics.groundY],
      zone: v73InitMetrics.zone,
    });

    reporter.setCheck(
      "p3_v73_initial_load",
      v73InitTitle.includes("V7.3") &&
        v73InitMetrics.buildingCountInStats === 2 &&
        initCanvas.exists &&
        initCanvas.width > 200
        ? "PASS"
        : "FAIL",
      `title="${v73InitTitle}", buildings=${v73InitMetrics.buildingCountInStats}, objects="${v73InitMetrics.objects}", tris=${v73InitMetrics.triangles}, load=${initElapsedMs}ms`,
      { metrics: v73InitMetrics, elapsedMs: initElapsedMs, canvas: initCanvas },
    );

    // 2. 切换至 V7.2 大雄宝殿单体验证模式
    const swV72 = await switchModeAndWait(
      page,
      "V7.2 大雄宝殿单体验证",
      "V7.2",
      (m) => m.buildingCountInStats === 1 && m.z !== null && m.z < -8 && m.z > -11,
    );
    const v72Metrics = swV72.metrics;
    const v72Title = await page.locator("header h1").innerText();
    const v72Canvas = await checkCanvasHealthy(page);
    await captureViewportShot(page, reporter, "07b_p3_v72_switched.png");

    modeTransitions.push({
      step: "2_switch_v72",
      title: v72Title,
      switchElapsedMs: swV72.elapsedMs,
      initLoadMs: v72Metrics.initLoadMs,
      objects: v72Metrics.objects,
      triangles: v72Metrics.triangles,
      drawResources: v72Metrics.drawResources,
      buildingCountInStats: v72Metrics.buildingCountInStats,
      pose: [v72Metrics.x, v72Metrics.z, v72Metrics.groundY],
      zone: v72Metrics.zone,
    });

    const v72Tris = Number((v72Metrics.triangles || "0").replace(/,/g, ""));
    const v72Ok =
      v72Title.includes("V7.2") &&
      v72Metrics.buildingCountInStats === 1 &&
      v72Metrics.x !== null &&
      v72Metrics.z !== null &&
      v72Metrics.z < -8 &&
      v72Metrics.zone.includes("广场") &&
      v72Tris > 20000 &&
      v72Canvas.width > 200;
    reporter.setCheck(
      "p3_switch_v72",
      v72Ok ? "PASS" : "FAIL",
      `elapsed=${swV72.elapsedMs}ms, buildings=${v72Metrics.buildingCountInStats}, objects="${v72Metrics.objects}", tris=${v72Metrics.triangles}, pose=(${v72Metrics.x},${v72Metrics.z}) y=${v72Metrics.groundY}m, zone="${v72Metrics.zone}"`,
      { elapsedMs: swV72.elapsedMs, metrics: v72Metrics, canvas: v72Canvas },
    );

    // 3. 确认 V7.2 大雄宝殿建筑结构、尺寸规格与无观音殿残留
    const infoAside = await setInfoPanelVisible(page, true);
    const infoText = await infoAside.innerText();
    const mainValBadge =
      infoText.match(/大雄宝殿参数体系与结构校验\s*\n\s*([^\n]+)/)?.[1]?.trim() ?? "";
    const hasMainSpan = infoText.includes("12.60m");
    const hasMainDepth = infoText.includes("6.76 + 0.57m");
    const hasMainDoor = infoText.includes("4.2×3.35m");
    const hasGuanyinCard = infoText.includes("观音殿参数体系与结构校验");
    const hasGuanyinSlot = (await infoAside.getByRole("button", { name: "观音殿插槽" }).count()) > 0;
    const hasShanmenSlot = (await infoAside.getByRole("button", { name: "山门插槽" }).count()) > 0;
    const hasMainSlot = (await infoAside.getByRole("button", { name: "大雄宝殿插槽" }).count()) > 0;
    await setInfoPanelVisible(page, false);

    const specOk =
      /\d+\s*项全通过/.test(mainValBadge) &&
      hasMainSpan &&
      hasMainDepth &&
      hasMainDoor &&
      hasMainSlot &&
      !hasGuanyinCard &&
      !hasGuanyinSlot &&
      !hasShanmenSlot;
    reporter.setCheck(
      "p3_v72_structure_spec",
      specOk ? "PASS" : "FAIL",
      `mainVal="${mainValBadge}", span12.6=${hasMainSpan}, depth6.76+0.57=${hasMainDepth}, door4.2x3.35=${hasMainDoor}, hasGuanyin=${hasGuanyinCard || hasGuanyinSlot}, hasShanmen=${hasShanmenSlot}`,
      { mainValBadge, hasMainSpan, hasMainDepth, hasMainDoor, hasGuanyinCard, hasGuanyinSlot, hasShanmenSlot },
    );

    // 4. V7.2 回归：实际走上四级台阶，穿过正门，进入大雄宝殿内部并截图
    const v72Approach = await walkSegmentWithTelemetry(page, 0, -14.5, {
      tolerance: 0.75,
      maxSteps: 22,
      timeoutMs: 65000,
      expectedZoneRegex: /广场/,
      logPrefix: "V72Plaza",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v72_plaza.png"),
    });
    const v72Stairs = await walkSegmentWithTelemetry(page, 0, -17.8, {
      tolerance: 0.65,
      maxSteps: 18,
      timeoutMs: 60000,
      minExpectedY: 0.55,
      expectedSurfaceRegex: /石阶第[1-4]级|须弥月台/,
      logPrefix: "V72Stairs",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v72_stairs.png"),
    });
    const v72Enter = await walkSegmentWithTelemetry(page, 0, -21.2, {
      tolerance: 0.55,
      maxSteps: 20,
      timeoutMs: 70000,
      minExpectedY: 0.6,
      expectedZoneRegex: /大雄宝殿(内殿空间|\s*·\s*殿内圣境)/,
      expectedSurfaceRegex: /内殿金砖地面/,
      logPrefix: "V72Enter",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v72_enter.png"),
    });

    await captureViewportShot(page, reporter, "07c_p3_v72_interior.png");

    const allStairSurfaces = [
      ...v72Approach.observedSurfaces,
      ...v72Stairs.observedSurfaces,
      ...v72Enter.observedSurfaces,
    ];
    const climbEnterOk =
      v72Approach.enteredTargetSpace &&
      v72Stairs.enteredTargetSpace &&
      v72Enter.enteredTargetSpace &&
      (v72Enter.endPose.groundY ?? 0) >= 0.6 &&
      v72Enter.clippingHits.length === 0 &&
      v72Stairs.clippingHits.length === 0;

    reporter.setCheck(
      "p3_v72_climb_enter",
      climbEnterOk ? "PASS" : "FAIL",
      `from=(${v72Approach.startPose.x},${v72Approach.startPose.z}) -> stairs=(${v72Stairs.endPose.x},${v72Stairs.endPose.z}) y=${v72Stairs.endPose.groundY}m -> inside=(${v72Enter.endPose.x},${v72Enter.endPose.z}) y=${v72Enter.endPose.groundY}m zone="${v72Enter.endPose.zone}" surf="${v72Enter.endPose.surface}"`,
      {
        approach: v72Approach,
        stairs: v72Stairs,
        enter: v72Enter,
        observedStairSurfaces: allStairSurfaces,
      },
    );

    // 5. V7.2 殿内移动，并正常退出回到室外广场
    const v72InsideMove = await walkSegmentWithTelemetry(page, -1.6, -21.8, {
      tolerance: 0.7,
      maxSteps: 14,
      timeoutMs: 45000,
      minExpectedY: 0.6,
      expectedZoneRegex: /大雄宝殿(内殿空间|\s*·\s*殿内圣境)/,
      expectedSurfaceRegex: /内殿金砖地面/,
      logPrefix: "V72Inside",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v72_inside.png"),
    });
    const v72DoorOut = await walkSegmentWithTelemetry(page, 0, -19.2, {
      tolerance: 0.7,
      maxSteps: 16,
      timeoutMs: 50000,
      expectedZoneRegex: /月台|台阶|广场/,
      logPrefix: "V72DoorOut",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v72_door_out.png"),
    });
    const v72Exit = await walkSegmentWithTelemetry(page, 0, -14.2, {
      tolerance: 0.75,
      maxSteps: 20,
      timeoutMs: 65000,
      maxExpectedY: 0.05,
      expectedZoneRegex: /广场/,
      logPrefix: "V72Exit",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v72_exit.png"),
    });

    const moveExitOk =
      v72InsideMove.enteredTargetSpace &&
      v72DoorOut.enteredTargetSpace &&
      v72Exit.enteredTargetSpace &&
      (v72Exit.endPose.groundY ?? 99) <= 0.05 &&
      v72InsideMove.clippingHits.length === 0 &&
      v72DoorOut.clippingHits.length === 0 &&
      v72Exit.clippingHits.length === 0;
    reporter.setCheck(
      "p3_v72_move_exit",
      moveExitOk ? "PASS" : "FAIL",
      `inside=${v72InsideMove.displacementMeters}m to (${v72InsideMove.endPose.x},${v72InsideMove.endPose.z}), doorOut=(${v72DoorOut.endPose.x},${v72DoorOut.endPose.z}) y=${v72DoorOut.endPose.groundY}m, exitPlaza=(${v72Exit.endPose.x},${v72Exit.endPose.z}) y=${v72Exit.endPose.groundY}m`,
      { inside: v72InsideMove, doorOut: v72DoorOut, exit: v72Exit },
    );

    // 6. 切换至 V7.0 全寺建筑群模式
    const swV70 = await switchModeAndWait(
      page,
      "V7.0 全寺建筑群",
      "V7.0",
      (m) => (m.buildingCountInStats ?? 0) >= 3 && m.z !== null && m.z > 10,
    );
    const v70Metrics = swV70.metrics;
    const v70Title = await page.locator("header h1").innerText();
    const v70Canvas = await checkCanvasHealthy(page);

    modeTransitions.push({
      step: "6_switch_v70",
      title: v70Title,
      switchElapsedMs: swV70.elapsedMs,
      initLoadMs: v70Metrics.initLoadMs,
      objects: v70Metrics.objects,
      triangles: v70Metrics.triangles,
      drawResources: v70Metrics.drawResources,
      buildingCountInStats: v70Metrics.buildingCountInStats,
      pose: [v70Metrics.x, v70Metrics.z, v70Metrics.groundY],
      zone: v70Metrics.zone,
    });

    reporter.setCheck(
      "p3_switch_v70",
      v70Title.includes("V7.0") &&
        (v70Metrics.buildingCountInStats ?? 0) >= 3 &&
        v70Metrics.z !== null &&
        v70Metrics.z > 10 &&
        v70Canvas.width > 200
        ? "PASS"
        : "FAIL",
      `elapsed=${swV70.elapsedMs}ms, buildings=${v70Metrics.buildingCountInStats}, objects="${v70Metrics.objects}", pose=(${v70Metrics.x},${v70Metrics.z}) y=${v70Metrics.groundY}m, zone="${v70Metrics.zone}"`,
      { elapsedMs: swV70.elapsedMs, metrics: v70Metrics, canvas: v70Canvas },
    );

    // 7. 确认 V7.0 场景正常加载 + 截图 + 切换后移动验证
    await captureViewportShot(page, reporter, "07d_p3_v70_complex.png");
    const v70Walk = await walkSegmentWithTelemetry(page, 0, 12.2, {
      tolerance: 0.75,
      maxSteps: 14,
      timeoutMs: 45000,
      logPrefix: "V70Walk",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v70_walk.png"),
    });
    const v70Tris = Number((v70Metrics.triangles || "0").replace(/,/g, ""));
    reporter.setCheck(
      "p3_v70_display",
      v70Tris > 50000 &&
        (v70Metrics.buildingCountInStats ?? 0) >= 3 &&
        v70Walk.displacementMeters >= 1.5
        ? "PASS"
        : "FAIL",
      `buildings=${v70Metrics.buildingCountInStats}, tris=${v70Metrics.triangles}, draw=${v70Metrics.drawResources}, moved=${v70Walk.displacementMeters}m to (${v70Walk.endPose.x},${v70Walk.endPose.z})`,
      { metrics: v70Metrics, walk: v70Walk },
    );

    // 8. 切换回 V7.3 双建筑模式
    const swBack = await switchModeAndWait(
      page,
      "V7.3 双建筑组合验证",
      "V7.3",
      (m) =>
        m.buildingCountInStats === 2 &&
        m.zone.includes("双殿连通青石广场") &&
        m.z !== null &&
        m.z < 0,
    );
    const v73BackMetrics = swBack.metrics;
    const v73BackTitle = await page.locator("header h1").innerText();
    const v73BackCanvas = await checkCanvasHealthy(page);
    await captureViewportShot(page, reporter, "07e_p3_v73_restored.png");

    modeTransitions.push({
      step: "8_switch_back_v73",
      title: v73BackTitle,
      switchElapsedMs: swBack.elapsedMs,
      initLoadMs: v73BackMetrics.initLoadMs,
      objects: v73BackMetrics.objects,
      triangles: v73BackMetrics.triangles,
      drawResources: v73BackMetrics.drawResources,
      buildingCountInStats: v73BackMetrics.buildingCountInStats,
      pose: [v73BackMetrics.x, v73BackMetrics.z, v73BackMetrics.groundY],
      zone: v73BackMetrics.zone,
    });

    reporter.setCheck(
      "p3_switch_back_v73",
      v73BackTitle.includes("V7.3") &&
        v73BackMetrics.buildingCountInStats === 2 &&
        v73BackCanvas.width > 200
        ? "PASS"
        : "FAIL",
      `elapsed=${swBack.elapsedMs}ms, buildings=${v73BackMetrics.buildingCountInStats}, objects="${v73BackMetrics.objects}", pose=(${v73BackMetrics.x},${v73BackMetrics.z}) y=${v73BackMetrics.groundY}m, zone="${v73BackMetrics.zone}"`,
      { elapsedMs: swBack.elapsedMs, metrics: v73BackMetrics, canvas: v73BackCanvas },
    );

    // 9. 确认大雄宝殿和观音殿同时恢复，无重复建筑、无旧模式残留
    const backInfoAside = await setInfoPanelVisible(page, true);
    const backInfoText = await backInfoAside.innerText();
    const backHasMainCard = backInfoText.includes("大雄宝殿参数体系与结构校验");
    const backHasGuanyinCard = backInfoText.includes("观音殿参数体系与结构校验");
    const backHasMainSlot =
      (await backInfoAside.getByRole("button", { name: "大雄宝殿插槽" }).count()) > 0;
    const backHasGuanyinSlot =
      (await backInfoAside.getByRole("button", { name: "观音殿插槽" }).count()) > 0;
    const backHasShanmenSlot =
      (await backInfoAside.getByRole("button", { name: "山门插槽" }).count()) > 0;
    await setInfoPanelVisible(page, false);

    const backTris = Number((v73BackMetrics.triangles || "0").replace(/,/g, ""));
    const initTris = Number((v73InitMetrics.triangles || "0").replace(/,/g, ""));
    const trisDelta = Math.abs(backTris - initTris);
    const reloadOk =
      v73BackMetrics.buildingCountInStats === 2 &&
      v73BackMetrics.objects === v73InitMetrics.objects &&
      backTris > 10000 &&
      trisDelta <= Math.max(5000, initTris * 0.1) &&
      backHasMainCard &&
      backHasGuanyinCard &&
      backHasMainSlot &&
      backHasGuanyinSlot &&
      !backHasShanmenSlot &&
      v73BackMetrics.zone.includes("双殿连通青石广场");

    reporter.setCheck(
      "p3_v73_reload_dual",
      reloadOk ? "PASS" : "FAIL",
      `buildings=${v73BackMetrics.buildingCountInStats}, initObj="${v73InitMetrics.objects}", backObj="${v73BackMetrics.objects}", initTris=${initTris}, backTris=${backTris}, dualCards=${backHasMainCard && backHasGuanyinCard}, noShanmen=${!backHasShanmenSlot}`,
      {
        initTris,
        backTris,
        trisDelta,
        initObjects: v73InitMetrics.objects,
        backObjects: v73BackMetrics.objects,
        backHasMainCard,
        backHasGuanyinCard,
        backHasShanmenSlot,
      },
    );

    // 10. 再次检查双建筑空间、碰撞及漫游状态 + 零报错/零白屏/零残留
    const v73PostSwitchWalk = await walkSegmentWithTelemetry(page, 0, -13.5, {
      tolerance: 0.75,
      maxSteps: 22,
      timeoutMs: 70000,
      expectedZoneRegex: /双殿连通青石广场/,
      logPrefix: "V73RestoredWalk",
      timeoutShotPath: path.join(SHOTS_DIR, "phase3_timeout_v73_walk.png"),
    });

    const finalCanvas = await checkCanvasHealthy(page);
    const noResidual =
      finalCanvas.exists &&
      finalCanvas.width > 200 &&
      finalCanvas.height > 200 &&
      consoleErrors.length === 0 &&
      pageErrors.length === 0 &&
      v73BackMetrics.buildingCountInStats === 2 &&
      Math.abs(v73BackMetrics.groundY ?? 99) <= 0.05 &&
      !v73BackMetrics.objects.includes("undefined") &&
      v73PostSwitchWalk.enteredTargetSpace &&
      v73PostSwitchWalk.displacementMeters >= 3.0 &&
      v73PostSwitchWalk.clippingHits.length === 0;

    reporter.setCheck(
      "p3_no_stale_state",
      noResidual ? "PASS" : "FAIL",
      `canvas=${finalCanvas.width}x${finalCanvas.height}, consoleErr=${consoleErrors.length}, pageErr=${pageErrors.length}, restoredWalk=${v73PostSwitchWalk.displacementMeters}m to (${v73PostSwitchWalk.endPose.x},${v73PostSwitchWalk.endPose.z}) clip=${v73PostSwitchWalk.clippingHits.length}`,
      {
        consoleErrors,
        pageErrors,
        canvas: finalCanvas,
        restoredWalk: v73PostSwitchWalk,
      },
    );

    reporter.attachExtra("modeTransitions", modeTransitions);
  } catch (err) {
    const errShot = path.join(SHOTS_DIR, "phase3_error_state.png");
    await page.screenshot({ path: errShot }).catch(() => {});
    reporter.addScreenshot(errShot);
    reporter.addError("phase3-runtime", err instanceof Error ? err.message : String(err));
  } finally {
    await browser.close();
  }

  console.log("=== PHASE 3 REPORT ===");
  console.log(JSON.stringify(reporter.report, null, 2));
  return reporter.report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase3()
    .then((rep) => {
      process.exit(rep.overallStatus === "PASS" ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
