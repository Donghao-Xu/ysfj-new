import path from "node:path";
import {
  attachErrorCollectors,
  BASE_URL,
  createIncrementalReporter,
  dragCanvas,
  ensurePerfPanel,
  launchTestBrowser,
  readTelemetry,
  setQualityLite,
  SHOTS_DIR,
  waitForSceneReady,
  waitForTelemetryChange,
  waitFrames,
  walkSegmentWithTelemetry,
} from "./.tmp_verify_v73_common.mjs";

const PHASE2_CHECKS = [
  { id: "p2_A_main_exterior", label: "A. 大雄宝殿外部" },
  { id: "p2_B_main_stairs", label: "B. 大雄宝殿台阶" },
  { id: "p2_C_main_doorway", label: "C. 大雄宝殿正门" },
  { id: "p2_D_main_interior", label: "D. 大雄宝殿内部" },
  { id: "p2_E_main_move_look", label: "E. 大雄宝殿内部移动与回望" },
  { id: "p2_F_main_exit", label: "F. 退出大雄宝殿" },
  { id: "p2_G_walk_to_guanyin", label: "G. 沿广场连续移动至观音殿" },
  { id: "p2_H_guanyin_stairs", label: "H. 观音殿台阶" },
  { id: "p2_I_guanyin_doorway", label: "I. 观音殿正门" },
  { id: "p2_J_guanyin_interior", label: "J. 观音殿内部" },
  { id: "p2_K_guanyin_move_look", label: "K. 观音殿内部移动与回望" },
  { id: "p2_L_guanyin_exit", label: "L. 退出观音殿" },
];

export async function runPhase2() {
  const reporter = createIncrementalReporter("phase2", PHASE2_CHECKS, {
    viewport: "960x540 (lite mode)",
    qualityMode: "lite",
  });

  const browser = await launchTestBrowser();
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await context.newPage();
  attachErrorCollectors(page, (kind, msg) => reporter.addError(kind, msg));

  const saveShot = async (filename) => {
    const p = path.join(SHOTS_DIR, filename);
    await ensurePerfPanel(page, false);
    await waitFrames(page, 1, 8000).catch(() => {});
    await page.screenshot({ path: p });
    reporter.addScreenshot(p);
    await ensurePerfPanel(page, true);
    return p;
  };

  try {
    await page.goto(`${BASE_URL}/ai-temple-lab`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await waitForSceneReady(page, "正在构建 V7.3 大雄宝殿与观音殿", 35000);
    await setQualityLite(page);

    // A. 大雄宝殿外部：从初始广场 (-1.8, -6.2) 行走至石阶脚下 (0, -14.8)
    const timeoutShotA = path.join(SHOTS_DIR, "phase2_timeout_A.png");
    const segA = await walkSegmentWithTelemetry(page, 0, -14.8, {
      tolerance: 0.75,
      maxSteps: 36,
      timeoutMs: 95000,
      expectedZoneRegex: /广场/,
      maxExpectedY: 0.05,
      logPrefix: "A-MainExt",
      timeoutShotPath: timeoutShotA,
    });
    if (segA.timedOut) reporter.addScreenshot(timeoutShotA);
    await saveShot("02_v73_main_hall_front.png");
    reporter.setCheck(
      "p2_A_main_exterior",
      segA.enteredTargetSpace && segA.displacementMeters > 4.0 && !segA.timedOut ? "PASS" : "FAIL",
      `from=(${segA.startPose.x},${segA.startPose.z}) to=(${segA.endPose.x},${segA.endPose.z}) dist=${segA.displacementMeters}m y=${segA.endPose.groundY}m zone="${segA.endPose.zone}" clip=${segA.clippingHits.length} retries=${segA.retries}`,
      { telemetry: segA },
    );

    // B. 大雄宝殿台阶：沿丹陛四级石阶连续攀登至月台前缘 (0, -17.8)
    const timeoutShotB = path.join(SHOTS_DIR, "phase2_timeout_B.png");
    const segB = await walkSegmentWithTelemetry(page, 0, -17.8, {
      tolerance: 0.65,
      maxSteps: 28,
      timeoutMs: 80000,
      minExpectedY: 0.52,
      expectedZoneRegex: /月台|石阶/,
      logPrefix: "B-MainStairs",
      timeoutShotPath: timeoutShotB,
    });
    if (segB.timedOut) reporter.addScreenshot(timeoutShotB);
    const climbedMainStairs =
      segB.enteredTargetSpace &&
      (segB.maxGroundY ?? 0) >= 0.58 &&
      (segB.minGroundY ?? 99) <= 0.16;
    reporter.setCheck(
      "p2_B_main_stairs",
      climbedMainStairs && !segB.timedOut ? "PASS" : "FAIL",
      `from=(${segB.startPose.x},${segB.startPose.z}) y=${segB.startPose.groundY}m -> to=(${segB.endPose.x},${segB.endPose.z}) y=${segB.endPose.groundY}m (minY=${segB.minGroundY}m, maxY=${segB.maxGroundY}m) surfs=[${segB.observedSurfaces.join(",")}]`,
      { telemetry: segB },
    );

    // C. 大雄宝殿正门：经前廊跨过中门洞 (Z=-20.22, 净宽 4.2m) 进入门内侧 (0, -20.8)
    const timeoutShotC = path.join(SHOTS_DIR, "phase2_timeout_C.png");
    const segC = await walkSegmentWithTelemetry(page, 0, -20.8, {
      tolerance: 0.45,
      maxSteps: 24,
      timeoutMs: 65000,
      minExpectedY: 0.58,
      logPrefix: "C-MainDoor",
      timeoutShotPath: timeoutShotC,
    });
    if (segC.timedOut) reporter.addScreenshot(timeoutShotC);
    const crossedMainDoor =
      segC.enteredTargetSpace &&
      (segC.endPose.z ?? 0) <= -20.22 &&
      Math.abs(segC.endPose.x ?? 99) <= 1.8 &&
      segC.clippingHits.length === 0;
    reporter.setCheck(
      "p2_C_main_doorway",
      crossedMainDoor && !segC.timedOut ? "PASS" : "FAIL",
      `from=(${segC.startPose.x},${segC.startPose.z}) -> doorway=(${segC.endPose.x},${segC.endPose.z}) y=${segC.endPose.groundY}m zone="${segC.endPose.zone}" clip=${segC.clippingHits.length}`,
      { telemetry: segC },
    );

    // D. 大雄宝殿内部：继续深入大殿拜垫/金砖区 (0, -21.8)
    const segD = await walkSegmentWithTelemetry(page, 0, -21.8, {
      tolerance: 0.55,
      maxSteps: 18,
      timeoutMs: 55000,
      minExpectedY: 0.6,
      expectedZoneRegex: /大雄宝殿\s*·\s*殿内圣境/,
      expectedSurfaceRegex: /大雄宝殿内殿金砖地面/,
      logPrefix: "D-MainInt",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_D.png"),
    });
    await saveShot("03_v73_main_hall_interior.png");
    const insideMainHall =
      segD.enteredTargetSpace &&
      (segD.endPose.z ?? 0) <= -21.2 &&
      Math.abs(segD.endPose.x ?? 99) <= 5.8 &&
      (segD.endPose.groundY ?? 0) >= 0.6;
    reporter.setCheck(
      "p2_D_main_interior",
      insideMainHall && !segD.timedOut ? "PASS" : "FAIL",
      `from=(${segD.startPose.x},${segD.startPose.z}) -> inside=(${segD.endPose.x},${segD.endPose.z}) y=${segD.endPose.groundY}m zone="${segD.endPose.zone}" surf="${segD.endPose.surface}"`,
      { telemetry: segD },
    );

    // E. 大雄宝殿内部移动与回望：向西移动至 (-2.3, -22.1)，随后向南回望中门与广场
    const segE = await walkSegmentWithTelemetry(page, -2.3, -22.1, {
      tolerance: 0.7,
      maxSteps: 22,
      timeoutMs: 55000,
      minExpectedY: 0.6,
      expectedZoneRegex: /大雄宝殿\s*·\s*殿内圣境/,
      expectedSurfaceRegex: /大雄宝殿内殿金砖地面/,
      logPrefix: "E-MainMove",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_E.png"),
    });
    for (let i = 0; i < 4; i++) {
      await dragCanvas(page, 230, 0);
    }
    await page.waitForTimeout(1900);
    const lookPoseE = await readTelemetry(page);
    await saveShot("03b_v73_main_hall_looking_out.png");
    reporter.setCheck(
      "p2_E_main_move_look",
      segE.enteredTargetSpace && segE.displacementMeters > 1.2 && !segE.timedOut ? "PASS" : "FAIL",
      `moved=${segE.displacementMeters}m to=(${lookPoseE.x},${lookPoseE.z}) y=${lookPoseE.groundY}m zone="${lookPoseE.zone}" clip=${segE.clippingHits.length}`,
      { telemetry: segE, lookPose: lookPoseE },
    );

    // F. 退出大雄宝殿：经中门 (0, -19.2) 下四级台阶回到青石广场 (0, -14.5)
    const segFDoor = await walkSegmentWithTelemetry(page, 0, -19.2, {
      tolerance: 0.7,
      maxSteps: 24,
      timeoutMs: 65000,
      logPrefix: "F-MainDoorOut",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_F_door.png"),
    });
    const segF = await walkSegmentWithTelemetry(page, 0, -14.5, {
      tolerance: 0.75,
      maxSteps: 26,
      timeoutMs: 65000,
      maxExpectedY: 0.05,
      expectedZoneRegex: /广场/,
      logPrefix: "F-MainExit",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_F.png"),
    });
    reporter.setCheck(
      "p2_F_main_exit",
      segF.enteredTargetSpace && !segFDoor.timedOut && !segF.timedOut ? "PASS" : "FAIL",
      `door=(${segFDoor.endPose.x},${segFDoor.endPose.z}) -> plaza=(${segF.endPose.x},${segF.endPose.z}) y=${segF.endPose.groundY}m zone="${segF.endPose.zone}"`,
      { doorStep: segFDoor, telemetry: segF },
    );

    // G. 沿广场连续移动至观音殿石阶前 (11.2, -14.5)
    const segG = await walkSegmentWithTelemetry(page, 11.2, -14.5, {
      tolerance: 0.7,
      maxSteps: 42,
      timeoutMs: 95000,
      maxExpectedY: 0.05,
      expectedZoneRegex: /广场/,
      logPrefix: "G-ToGuanyin",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_G.png"),
    });
    await saveShot("04_v73_guanyin_exterior.png");
    reporter.setCheck(
      "p2_G_walk_to_guanyin",
      segG.enteredTargetSpace && segG.displacementMeters > 7.0 && !segG.timedOut ? "PASS" : "FAIL",
      `from=(${segG.startPose.x},${segG.startPose.z}) -> to=(${segG.endPose.x},${segG.endPose.z}) dist=${segG.displacementMeters}m y=${segG.endPose.groundY}m zone="${segG.endPose.zone}"`,
      { telemetry: segG },
    );

    // H. 观音殿台阶：沿花岗岩三级石阶升至前廊台基 (14.4, -14.5, y=0.42m)
    const segH = await walkSegmentWithTelemetry(page, 14.4, -14.5, {
      tolerance: 0.65,
      maxSteps: 24,
      timeoutMs: 65000,
      minExpectedY: 0.38,
      expectedZoneRegex: /观音殿/,
      logPrefix: "H-GuanyinStairs",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_H.png"),
    });
    const climbedGuanyinStairs =
      segH.enteredTargetSpace &&
      (segH.maxGroundY ?? 0) >= 0.4 &&
      (segH.minGroundY ?? 99) <= 0.16;
    reporter.setCheck(
      "p2_H_guanyin_stairs",
      climbedGuanyinStairs && !segH.timedOut ? "PASS" : "FAIL",
      `from=(${segH.startPose.x},${segH.startPose.z}) y=${segH.startPose.groundY}m -> to=(${segH.endPose.x},${segH.endPose.z}) y=${segH.endPose.groundY}m (minY=${segH.minGroundY}m, maxY=${segH.maxGroundY}m) surfs=[${segH.observedSurfaces.join(",")}]`,
      { telemetry: segH },
    );

    // I. 观音殿正门：越过观音殿中门洞 (x=16.3, z=-14.5, 净宽 2.6m) 进入门内侧 (16.9, -14.5)
    const segI = await walkSegmentWithTelemetry(page, 16.9, -14.5, {
      tolerance: 0.55,
      maxSteps: 20,
      timeoutMs: 60000,
      minExpectedY: 0.4,
      logPrefix: "I-GuanyinDoor",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_I.png"),
    });
    const crossedGuanyinDoor =
      segI.enteredTargetSpace &&
      (segI.endPose.x ?? 0) >= 16.4 &&
      Math.abs((segI.endPose.z ?? 0) + 14.5) <= 1.2 &&
      segI.clippingHits.length === 0;
    reporter.setCheck(
      "p2_I_guanyin_doorway",
      crossedGuanyinDoor && !segI.timedOut ? "PASS" : "FAIL",
      `from=(${segI.startPose.x},${segI.startPose.z}) -> doorway=(${segI.endPose.x},${segI.endPose.z}) y=${segI.endPose.groundY}m zone="${segI.endPose.zone}" clip=${segI.clippingHits.length}`,
      { telemetry: segI },
    );

    // J. 观音殿内部：深入内殿礼敬区域 (18.1, -14.5)
    const segJ = await walkSegmentWithTelemetry(page, 18.1, -14.5, {
      tolerance: 0.55,
      maxSteps: 16,
      timeoutMs: 55000,
      minExpectedY: 0.42,
      expectedZoneRegex: /观音殿\s*·\s*殿内静境/,
      expectedSurfaceRegex: /观音殿内殿金砖地面/,
      logPrefix: "J-GuanyinInt",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_J.png"),
    });
    await saveShot("05_v73_guanyin_interior.png");
    const insideGuanyinHall =
      segJ.enteredTargetSpace &&
      (segJ.endPose.x ?? 0) >= 17.5 &&
      (segJ.endPose.groundY ?? 0) >= 0.42;
    reporter.setCheck(
      "p2_J_guanyin_interior",
      insideGuanyinHall && !segJ.timedOut ? "PASS" : "FAIL",
      `from=(${segJ.startPose.x},${segJ.startPose.z}) -> inside=(${segJ.endPose.x},${segJ.endPose.z}) y=${segJ.endPose.groundY}m zone="${segJ.endPose.zone}" surf="${segJ.endPose.surface}"`,
      { telemetry: segJ },
    );

    // K. 观音殿内部移动与回望：移至 (18.0, -16.2) 并向西回望前廊与广场
    const segK = await walkSegmentWithTelemetry(page, 18.0, -16.2, {
      tolerance: 0.7,
      maxSteps: 18,
      timeoutMs: 55000,
      minExpectedY: 0.42,
      expectedZoneRegex: /观音殿\s*·\s*殿内静境/,
      expectedSurfaceRegex: /观音殿内殿金砖地面/,
      logPrefix: "K-GuanyinMove",
      timeoutShotPath: path.join(SHOTS_DIR, "phase2_timeout_K.png"),
    });
    for (let i = 0; i < 4; i++) {
      await dragCanvas(page, 225, 0);
    }
    await page.waitForTimeout(1900);
    const lookPoseK = await readTelemetry(page);
    await saveShot("06_v73_guanyin_looking_out.png");
    reporter.setCheck(
      "p2_K_guanyin_move_look",
      segK.enteredTargetSpace && segK.displacementMeters > 0.9 && !segK.timedOut ? "PASS" : "FAIL",
      `moved=${segK.displacementMeters}m to=(${lookPoseK.x},${lookPoseK.z}) y=${lookPoseK.groundY}m zone="${lookPoseK.zone}" clip=${segK.clippingHits.length}`,
      { telemetry: segK, lookPose: lookPoseK },
    );

    // L. 退出观音殿：经中门 (15.2, -14.5) 下三级台阶返回中庭广场 (10.5, -14.5)
    const timeoutShotLDoor = path.join(SHOTS_DIR, "phase2_timeout_L_door.png");
    const segLDoor = await walkSegmentWithTelemetry(page, 15.2, -14.5, {
      tolerance: 0.7,
      maxSteps: 26,
      timeoutMs: 75000,
      logPrefix: "L-GuanyinDoorOut",
      timeoutShotPath: timeoutShotLDoor,
    });
    if (segLDoor.timedOut) reporter.addScreenshot(timeoutShotLDoor);
    const timeoutShotL = path.join(SHOTS_DIR, "phase2_timeout_L.png");
    const segL = await walkSegmentWithTelemetry(page, 10.5, -14.5, {
      tolerance: 0.75,
      maxSteps: 28,
      timeoutMs: 75000,
      maxExpectedY: 0.05,
      expectedZoneRegex: /广场/,
      logPrefix: "L-GuanyinExit",
      timeoutShotPath: timeoutShotL,
    });
    if (segL.timedOut) reporter.addScreenshot(timeoutShotL);
    await saveShot("06b_v73_guanyin_exit_plaza.png");
    reporter.setCheck(
      "p2_L_guanyin_exit",
      segL.enteredTargetSpace && !segLDoor.timedOut && !segL.timedOut ? "PASS" : "FAIL",
      `door=(${segLDoor.endPose.x},${segLDoor.endPose.z}) -> plaza=(${segL.endPose.x},${segL.endPose.z}) y=${segL.endPose.groundY}m zone="${segL.endPose.zone}"`,
      { doorStep: segLDoor, telemetry: segL },
    );
  } catch (err) {
    const errShot = path.join(SHOTS_DIR, "phase2_error_state.png");
    await page.screenshot({ path: errShot }).catch(() => {});
    reporter.addScreenshot(errShot);
    reporter.addError("phase2-runtime", err instanceof Error ? err.message : String(err));
  } finally {
    await browser.close();
  }

  console.log("=== PHASE 2 REPORT ===");
  console.log(JSON.stringify(reporter.report, null, 2));
  return reporter.report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase2()
    .then((rep) => {
      process.exit(rep.overallStatus === "PASS" ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
