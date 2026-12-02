import fs from "node:fs";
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
} from "./.tmp_verify_v73_common.mjs";

const PHASE1_CHECKS = [
  { id: "route_root", label: "/ 路由正常" },
  { id: "route_temple_lab", label: "/temple-lab 路由正常" },
  { id: "route_ai_temple_lab", label: "/ai-temple-lab 正常加载" },
  { id: "v73_dual_display", label: "V7.3 双建筑模式正常显示" },
  { id: "main_hall_validation", label: "大雄宝殿规格校验通过" },
  { id: "guanyin_hall_validation", label: "观音殿规格校验通过" },
  { id: "shared_coordinate_system", label: "两座建筑位于同一空间坐标系统" },
  { id: "no_unreasonable_overlap", label: "两座建筑不存在不合理重叠" },
  { id: "collision_and_ground_registered", label: "碰撞代理和地面区域正确注册" },
  { id: "guanyin_slot_ui", label: "观音殿资产插槽正常显示" },
  { id: "mobile_390x844_no_overflow", label: "390×844 移动端视口无横向溢出" },
];

function parseSlotSnapshot(infoText) {
  const curMatch = infoText.match(/当前：([^\n]+)/);
  const meshMatch = infoText.match(/网格 \/ 三角面 \/ 材质\s*\n\s*(\d+)m\s*\/\s*([\d,]+)\s*tris\s*\/\s*(\d+)\s*mats/);
  const boundsMatch = infoText.match(
    /世界包围尺幅\s*\n\s*([\d.]+)×([\d.]+)×([\d.]+)m\s*\(minY\s*([-\d.]+)m\)/,
  );
  const groundMatch = infoText.match(/落地对齐与偏差\s*\n\s*([^\n]+)/);
  return {
    sourceLabel: curMatch?.[1]?.trim() ?? "",
    meshCount: meshMatch ? Number(meshMatch[1]) : 0,
    triangles: meshMatch ? Number(meshMatch[2].replace(/,/g, "")) : 0,
    materialCount: meshMatch ? Number(meshMatch[3]) : 0,
    worldBounds: boundsMatch
      ? {
          width: Number(boundsMatch[1]),
          height: Number(boundsMatch[2]),
          depth: Number(boundsMatch[3]),
          minY: Number(boundsMatch[4]),
        }
      : null,
    grounding: groundMatch?.[1]?.trim() ?? "",
  };
}

export async function runPhase1() {
  const reporter = createIncrementalReporter("phase1", PHASE1_CHECKS, {
    desktopViewport: "1280x720 (overview) / 960x540 (lite checks)",
    mobileViewport: "390x844",
    qualityMode: "lite (for fast checks after overview screenshot)",
  });

  const browser = await launchTestBrowser();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const { consoleErrors, pageErrors } = attachErrorCollectors(page, (kind, msg) => {
    reporter.addError(kind, msg);
  });

  try {
    // 1. / 路由正常
    try {
      const resp = await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForSelector("#root > *", { timeout: 10000 });
      const status = resp?.status() ?? 0;
      const title = await page.title();
      const bodyLen = await page.evaluate(() => document.body.innerText.trim().length);
      const ok = status === 200 && bodyLen > 10 && consoleErrors.length === 0 && pageErrors.length === 0;
      reporter.setCheck(
        "route_root",
        ok ? "PASS" : "FAIL",
        `HTTP ${status}, title="${title}", textLen=${bodyLen}`,
        { httpStatus: status, title },
      );
    } catch (err) {
      reporter.setCheck("route_root", "FAIL", err instanceof Error ? err.message : String(err));
    }

    // 2. /temple-lab 路由正常
    try {
      const resp = await page.goto(`${BASE_URL}/temple-lab`, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForSelector("#root > *", { timeout: 10000 });
      const status = resp?.status() ?? 0;
      const title = await page.title();
      const bodyLen = await page.evaluate(() => document.body.innerText.trim().length);
      const ok = status === 200 && bodyLen > 10 && consoleErrors.length === 0 && pageErrors.length === 0;
      reporter.setCheck(
        "route_temple_lab",
        ok ? "PASS" : "FAIL",
        `HTTP ${status}, title="${title}", textLen=${bodyLen}`,
        { httpStatus: status, title },
      );
    } catch (err) {
      reporter.setCheck("route_temple_lab", "FAIL", err instanceof Error ? err.message : String(err));
    }

    // 3. /ai-temple-lab 正常加载
    let sceneReady = false;
    try {
      const resp = await page.goto(`${BASE_URL}/ai-temple-lab`, { waitUntil: "domcontentloaded", timeout: 30000 });
      const status = resp?.status() ?? 0;
      await waitForSceneReady(page, "正在构建 V7.3 大雄宝殿与观音殿", 35000);
      const canvasRect = await page.evaluate(() => {
        const c = document.querySelector("canvas");
        const r = c?.getBoundingClientRect();
        return r ? { width: Math.round(r.width), height: Math.round(r.height) } : null;
      });
      const title = await page.title();
      const ok =
        status === 200 &&
        canvasRect !== null &&
        canvasRect.width > 200 &&
        canvasRect.height > 200 &&
        consoleErrors.length === 0 &&
        pageErrors.length === 0;
      sceneReady = ok;
      reporter.setCheck(
        "route_ai_temple_lab",
        ok ? "PASS" : "FAIL",
        `HTTP ${status}, canvas=${canvasRect?.width}x${canvasRect?.height}, title="${title}"`,
        { httpStatus: status, canvasRect, title },
      );
    } catch (err) {
      const failShot = path.join(SHOTS_DIR, "01_v73_load_failure.png");
      await page.screenshot({ path: failShot }).catch(() => {});
      reporter.addScreenshot(failShot);
      reporter.setCheck("route_ai_temple_lab", "FAIL", err instanceof Error ? err.message : String(err));
    }

    if (!sceneReady) {
      throw new Error("Aborting remaining Phase 1 checks because /ai-temple-lab failed to load.");
    }

    // 4. V7.3 双建筑模式正常显示 + 保存 01_v73_plaza_overview.png
    const shot1 = path.join(SHOTS_DIR, "01_v73_plaza_overview.png");
    await waitFrames(page, 2, 12000);
    await page.screenshot({ path: shot1 });
    reporter.addScreenshot(shot1);
    const shot1Size = fs.statSync(shot1).size;

    await setQualityLite(page);
    await page.setViewportSize({ width: 960, height: 540 });
    await waitFrames(page, 2, 12000);
    const metrics = await readTelemetry(page);
    const headerTitle = await page.locator("header h1").innerText();
    const triNum = Number((metrics.triangles || "0").replace(/,/g, ""));
    const dualDisplayOk =
      headerTitle.includes("V7.3") &&
      metrics.buildingCountInStats === 2 &&
      triNum > 10000 &&
      shot1Size > 10000;

    reporter.setCheck(
      "v73_dual_display",
      dualDisplayOk ? "PASS" : "FAIL",
      `title="${headerTitle}", statsBuildings=${metrics.buildingCountInStats}, triangles=${metrics.triangles}, draw=${metrics.drawResources}, overviewBytes=${shot1Size}`,
      { metrics, headerTitle, overviewBytes: shot1Size },
    );

    // 打开左侧抽屉校验 5, 6, 7, 8, 9, 10
    const infoAside = await setInfoPanelVisible(page, true);
    const drawerText = await infoAside.innerText();

    // 5. 大雄宝殿规格校验通过
    const mainValBadge = drawerText.match(/大雄宝殿参数体系与结构校验\s*\n\s*([^\n]+)/)?.[1]?.trim() ?? "";
    const mainDimSummary = drawerText.match(/开间\/面阔：[^\n]+/)?.[0]?.trim() ?? "";
    const mainSummaryBtn = infoAside.locator("summary", { hasText: /协同规则校验明细/ });
    await mainSummaryBtn.click();
    await waitFrames(page, 1, 6000);
    const mainDetailText = await infoAside.innerText();
    const mainFailCount = (mainDetailText.match(/\n异常\n/g) || []).length;
    const mainValOk = /\d+\s*项全通过/.test(mainValBadge) && !mainValBadge.includes("告警") && mainFailCount === 0;
    reporter.setCheck(
      "main_hall_validation",
      mainValOk ? "PASS" : "FAIL",
      `badge="${mainValBadge}", dim="${mainDimSummary}", failedRules=${mainFailCount}`,
      { badge: mainValBadge, mainDimSummary, failedRules: mainFailCount },
    );
    await mainSummaryBtn.click();

    // 6. 观音殿规格校验通过
    const guanyinValBadge = drawerText.match(/观音殿参数体系与结构校验\s*\n\s*([^\n]+)/)?.[1]?.trim() ?? "";
    const guanyinSummaryBtn = infoAside.locator("summary", { hasText: /观音殿规则校验明细/ });
    await guanyinSummaryBtn.click();
    await waitFrames(page, 1, 6000);
    const guanyinDetailText = await infoAside.innerText();
    const guanyinFailCount = (guanyinDetailText.match(/\n异常\n/g) || []).length;
    const guanyinValOk =
      /\d+\s*项全通过/.test(guanyinValBadge) && !guanyinValBadge.includes("告警") && guanyinFailCount === 0;
    reporter.setCheck(
      "guanyin_hall_validation",
      guanyinValOk ? "PASS" : "FAIL",
      `badge="${guanyinValBadge}", failedRules=${guanyinFailCount}`,
      { badge: guanyinValBadge, failedRules: guanyinFailCount },
    );
    await guanyinSummaryBtn.click();

    // 读取大雄宝殿插槽与观音殿插槽实际运行时包围盒
    await infoAside.getByRole("button", { name: "大雄宝殿插槽" }).click();
    await waitFrames(page, 1, 6000);
    const mainSlot = parseSlotSnapshot(await infoAside.innerText());

    await infoAside.getByRole("button", { name: "观音殿插槽" }).click();
    await waitFrames(page, 1, 6000);
    const guanyinSlotText = await infoAside.innerText();
    const guanyinSlot = parseSlotSnapshot(guanyinSlotText);

    // 10. 观音殿资产插槽正常显示
    const guanyinSlotOk =
      guanyinSlot.sourceLabel.length > 0 &&
      guanyinSlot.meshCount > 0 &&
      guanyinSlot.triangles > 0 &&
      guanyinSlot.worldBounds !== null &&
      guanyinSlot.worldBounds.width > 5 &&
      guanyinSlot.worldBounds.depth > 5 &&
      guanyinSlot.grounding.includes("贴地正常");
    reporter.setCheck(
      "guanyin_slot_ui",
      guanyinSlotOk ? "PASS" : "FAIL",
      `source="${guanyinSlot.sourceLabel}", meshes=${guanyinSlot.meshCount}, tris=${guanyinSlot.triangles}, bounds=${JSON.stringify(guanyinSlot.worldBounds)}, grounding="${guanyinSlot.grounding}"`,
      { guanyinSlot },
    );

    // 7. 两座建筑位于同一空间坐标系统
    const footerNodeLabels = await page.locator("footer button").allInnerTexts();
    const hasBothHallNodes =
      footerNodeLabels.some((t) => t.includes("大雄宝殿")) &&
      footerNodeLabels.some((t) => t.includes("观音殿"));
    const bothGroundedSamePlane =
      mainSlot.worldBounds !== null &&
      guanyinSlot.worldBounds !== null &&
      Math.abs(mainSlot.worldBounds.minY - guanyinSlot.worldBounds.minY) <= 0.05 &&
      metrics.x !== null &&
      metrics.z !== null &&
      metrics.groundY !== null;

    const sameCoordOk = hasBothHallNodes && bothGroundedSamePlane && metrics.buildingCountInStats === 2;
    reporter.setCheck(
      "shared_coordinate_system",
      sameCoordOk ? "PASS" : "FAIL",
      `pose=(${metrics.x}, ${metrics.z}) y=${metrics.groundY}m, mainMinY=${mainSlot.worldBounds?.minY}m, guanyinMinY=${guanyinSlot.worldBounds?.minY}m, pathNodes=${footerNodeLabels.join("|")}`,
      { mainBounds: mainSlot.worldBounds, guanyinBounds: guanyinSlot.worldBounds, pathNodes: footerNodeLabels },
    );

    // 8. 两座建筑不存在不合理重叠
    // Main Hall anchor [0, 0, -23.6] rot 0; Guanyin Hall anchor [19.5, 0, -14.5] rot -90 (width & depth swap in world XZ)
    const mainMinX = 0 - (mainSlot.worldBounds?.width ?? 17.6) * 0.5;
    const mainMaxX = 0 + (mainSlot.worldBounds?.width ?? 17.6) * 0.5;
    const mainMinZ = -23.6 - (mainSlot.worldBounds?.depth ?? 12.0) * 0.5;
    const mainMaxZ = -23.6 + (mainSlot.worldBounds?.depth ?? 12.0) * 0.5;

    // Under -90deg Y rotation, local Z (front apron/stairs) faces -X toward plaza: conservative outer envelope centered at [19.5, -14.5]
    const guanyinHalfWorldX = Math.max(guanyinSlot.worldBounds?.depth ?? 11.2, guanyinSlot.worldBounds?.width ?? 12.4) * 0.5;
    const guanyinMinX = 19.5 - guanyinHalfWorldX;
    const guanyinMaxX = 19.5 + guanyinHalfWorldX;
    const guanyinMinZ = -14.5 - guanyinHalfWorldX;
    const guanyinMaxZ = -14.5 + guanyinHalfWorldX;

    const xGap = Number((guanyinMinX - mainMaxX).toFixed(2));
    const overlapWarningPresent = /重叠|冲突/.test(drawerText);
    const noOverlapOk =
      mainSlot.worldBounds !== null &&
      guanyinSlot.worldBounds !== null &&
      xGap > 1.5 &&
      !overlapWarningPresent;
    reporter.setCheck(
      "no_unreasonable_overlap",
      noOverlapOk ? "PASS" : "FAIL",
      `mainX=[${mainMinX.toFixed(2)}, ${mainMaxX.toFixed(2)}], guanyinEnvX=[${guanyinMinX.toFixed(2)}, ${guanyinMaxX.toFixed(2)}], clearXGap=${xGap}m, overlapWarning=${overlapWarningPresent}`,
      {
        mainBoxXZ: { minX: mainMinX, maxX: mainMaxX, minZ: mainMinZ, maxZ: mainMaxZ },
        guanyinEnvelopeXZ: { minX: guanyinMinX, maxX: guanyinMaxX, minZ: guanyinMinZ, maxZ: guanyinMaxZ },
        xGapMeters: xGap,
      },
    );

    // 9. 碰撞代理和地面区域正确注册
    const debugBtn = infoAside.getByRole("button", { name: /碰撞代理网格可视化/ });
    const beforeDebugText = await debugBtn.innerText();
    await debugBtn.click();
    await waitFrames(page, 1, 6000);
    const afterDebugText = await debugBtn.innerText();
    await debugBtn.click(); // restore hidden
    await waitFrames(page, 1, 6000);

    const hasGroundTelemetry =
      metrics.zone.includes("双殿连通青石广场") &&
      (metrics.surface.includes("主殿中轴石板御道") ||
        metrics.surface.includes("双殿连通青石广场")) &&
      metrics.groundY !== null &&
      Math.abs(metrics.groundY) <= 0.02;
    const debugToggled = beforeDebugText.includes("隐藏") && afterDebugText.includes("显示");
    const bothSlotsGrounded =
      mainSlot.grounding.includes("贴地正常") && guanyinSlot.grounding.includes("贴地正常");
    const hasSpecRules = guanyinSlotText.includes("查看接入规范");
    const collisionRegOk = hasGroundTelemetry && debugToggled && bothSlotsGrounded && hasSpecRules;

    reporter.setCheck(
      "collision_and_ground_registered",
      collisionRegOk ? "PASS" : "FAIL",
      `zone="${metrics.zone}", surface="${metrics.surface}", groundY=${metrics.groundY}m, debugToggle="${beforeDebugText.replace(/\n/g, " ")} -> ${afterDebugText.replace(/\n/g, " ")}", mainGround="${mainSlot.grounding}", guanyinGround="${guanyinSlot.grounding}"`,
      {
        zone: metrics.zone,
        surface: metrics.surface,
        groundY: metrics.groundY,
        debugToggled,
        bothSlotsGrounded,
        hasSpecRules,
      },
    );

    // 11. 390×844 移动端视口无横向溢出 + 保存 08_v73_mobile_viewport.png
    await setInfoPanelVisible(page, false);
    await ensurePerfPanel(page, false);
    await page.setViewportSize({ width: 390, height: 844 });
    await waitFrames(page, 3, 12000);

    const mobileMetrics = await page.evaluate(() => {
      const docEl = document.documentElement;
      const canvas = document.querySelector("canvas");
      const header = document.querySelector("header");
      const footer = document.querySelector("footer");
      const cRect = canvas?.getBoundingClientRect();
      const hRect = header?.getBoundingClientRect();
      const fRect = footer?.getBoundingClientRect();
      return {
        scrollWidth: docEl.scrollWidth,
        clientWidth: docEl.clientWidth,
        overflowX: docEl.scrollWidth > docEl.clientWidth + 1,
        canvasW: Math.round(cRect?.width ?? 0),
        canvasH: Math.round(cRect?.height ?? 0),
        headerRight: Math.round(hRect?.right ?? 0),
        footerRight: Math.round(fRect?.right ?? 0),
      };
    });

    const shotMobile = path.join(SHOTS_DIR, "08_v73_mobile_viewport.png");
    await page.screenshot({ path: shotMobile });
    reporter.addScreenshot(shotMobile);

    const mobileOk =
      !mobileMetrics.overflowX &&
      mobileMetrics.canvasW >= 350 &&
      mobileMetrics.canvasH >= 300 &&
      mobileMetrics.headerRight <= 391 &&
      mobileMetrics.footerRight <= 391;

    reporter.setCheck(
      "mobile_390x844_no_overflow",
      mobileOk ? "PASS" : "FAIL",
      `scrollWidth=${mobileMetrics.scrollWidth}, clientWidth=${mobileMetrics.clientWidth}, overflowX=${mobileMetrics.overflowX}, canvas=${mobileMetrics.canvasW}x${mobileMetrics.canvasH}, headerRight=${mobileMetrics.headerRight}, footerRight=${mobileMetrics.footerRight}`,
      { mobileMetrics },
    );
  } catch (err) {
    const errShot = path.join(SHOTS_DIR, "phase1_error_state.png");
    await page.screenshot({ path: errShot }).catch(() => {});
    reporter.addScreenshot(errShot);
    reporter.addError("phase1-runtime", err instanceof Error ? err.message : String(err));
  } finally {
    await browser.close();
  }

  console.log("=== PHASE 1 REPORT ===");
  console.log(JSON.stringify(reporter.report, null, 2));
  return reporter.report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runPhase1()
    .then((rep) => {
      process.exit(rep.overallStatus === "PASS" ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
