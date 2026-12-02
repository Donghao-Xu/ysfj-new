import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
export const { chromium } = require("/usr/local/share/bun-global/node_modules/playwright-core");

export const CHROME_BIN =
  "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
export const BASE_URL = "http://localhost:3000";
export const SHOTS_DIR = path.resolve(".tmp_shots");
export const MASTER_REPORT_PATH = path.resolve(".tmp_report_v73.json");

export function phaseReportPath(phaseKey) {
  return path.resolve(`.tmp_report_v73_${phaseKey}.json`);
}

fs.mkdirSync(SHOTS_DIR, { recursive: true });

export const VALID_STATUSES = new Set(["PASS", "FAIL", "NOT RUN", "UNKNOWN"]);

export function makeEnvironmentInfo(extra = {}) {
  return {
    baseUrl: BASE_URL,
    chromiumBinary: CHROME_BIN,
    headlessGl: "angle-swiftshader",
    nodeVersion: process.version,
    platform: process.platform,
    ...extra,
  };
}

export function createInitialChecks(definitions) {
  return definitions.map((def) => ({
    id: def.id,
    label: def.label,
    status: "NOT RUN",
    details: "尚未执行",
  }));
}

export function computeOverallStatus(checks, errors = []) {
  if (checks.some((c) => c.status === "FAIL") || errors.length > 0) {
    return "FAIL";
  }
  if (checks.length === 0 || checks.every((c) => c.status === "NOT RUN")) {
    return "NOT RUN";
  }
  if (checks.some((c) => c.status === "UNKNOWN" || c.status === "NOT RUN")) {
    return "UNKNOWN";
  }
  return "PASS";
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createIncrementalReporter(phaseKey, checkDefinitions, envExtra = {}) {
  const startedAt = Date.now();
  const testRunId = `v73-${phaseKey}-${startedAt}`;
  const phaseFile = phaseReportPath(phaseKey);

  const report = {
    testRunId,
    timestamp: new Date(startedAt).toISOString(),
    phase: phaseKey,
    overallStatus: "NOT RUN",
    individualChecks: createInitialChecks(checkDefinitions),
    screenshots: [],
    errors: [],
    duration: 0,
    environment: makeEnvironmentInfo(envExtra),
  };

  function flush() {
    report.timestamp = new Date().toISOString();
    report.duration = Date.now() - startedAt;
    report.overallStatus = computeOverallStatus(report.individualChecks, report.errors);

    fs.writeFileSync(phaseFile, JSON.stringify(report, null, 2));

    const existingMaster = readJsonSafe(MASTER_REPORT_PATH);
    const master =
      existingMaster && typeof existingMaster === "object"
        ? existingMaster
        : {
            testRunId: `v73-master-${startedAt}`,
            timestamp: report.timestamp,
            phase: "summary",
            overallStatus: "NOT RUN",
            phases: {
              phase1: { overallStatus: "NOT RUN", individualChecks: [], screenshots: [], errors: [], duration: 0 },
              phase2: { overallStatus: "NOT RUN", individualChecks: [], screenshots: [], errors: [], duration: 0 },
              phase3: { overallStatus: "NOT RUN", individualChecks: [], screenshots: [], errors: [], duration: 0 },
            },
            individualChecks: [],
            screenshots: [],
            errors: [],
            duration: 0,
            environment: report.environment,
          };

    master.phases = master.phases || {};
    master.phases[phaseKey] = {
      testRunId: report.testRunId,
      timestamp: report.timestamp,
      phase: phaseKey,
      overallStatus: report.overallStatus,
      individualChecks: report.individualChecks,
      screenshots: report.screenshots,
      errors: report.errors,
      duration: report.duration,
      environment: report.environment,
    };

    const orderedPhases = ["phase1", "phase2", "phase3"];
    const mergedChecks = [];
    const mergedShots = [];
    const mergedErrors = [];
    let totalDuration = 0;

    for (const pk of orderedPhases) {
      const p = master.phases[pk];
      if (!p) continue;
      for (const c of p.individualChecks || []) {
        mergedChecks.push({ phase: pk, ...c });
      }
      for (const s of p.screenshots || []) {
        if (!mergedShots.includes(s)) mergedShots.push(s);
      }
      for (const e of p.errors || []) {
        mergedErrors.push({ phase: pk, ...e });
      }
      totalDuration += Number(p.duration || 0);
    }

    master.timestamp = report.timestamp;
    master.phase = phaseKey;
    master.individualChecks = mergedChecks;
    master.screenshots = mergedShots;
    master.errors = mergedErrors;
    master.duration = totalDuration;
    master.environment = report.environment;

    const phaseStatuses = orderedPhases.map((pk) => master.phases[pk]?.overallStatus || "NOT RUN");
    if (phaseStatuses.some((s) => s === "FAIL") || mergedErrors.length > 0) {
      master.overallStatus = "FAIL";
    } else if (phaseStatuses.every((s) => s === "PASS")) {
      master.overallStatus = "PASS";
    } else if (phaseStatuses.every((s) => s === "NOT RUN")) {
      master.overallStatus = "NOT RUN";
    } else {
      master.overallStatus = "UNKNOWN";
    }

    fs.writeFileSync(MASTER_REPORT_PATH, JSON.stringify(master, null, 2));
  }

  flush();

  return {
    report,
    flush,
    setCheck(id, status, details, extra = {}) {
      if (!VALID_STATUSES.has(status)) {
        throw new Error(`Invalid status ${status}`);
      }
      const target = report.individualChecks.find((c) => c.id === id);
      if (!target) {
        report.individualChecks.push({ id, label: id, status, details, ...extra });
      } else {
        target.status = status;
        target.details = details;
        Object.assign(target, extra);
      }
      flush();
    },
    addScreenshot(filePath) {
      const rel = path.relative(process.cwd(), filePath);
      if (!report.screenshots.includes(rel)) {
        report.screenshots.push(rel);
      }
      flush();
    },
    addError(stage, message) {
      report.errors.push({ stage, message, timestamp: new Date().toISOString() });
      flush();
    },
    attachExtra(key, value) {
      report[key] = value;
      flush();
    },
  };
}

export async function launchTestBrowser() {
  return chromium.launch({
    executablePath: CHROME_BIN,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });
}

export function attachErrorCollectors(page, onError) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!text.includes("WebSocket")) {
        consoleErrors.push(text);
        onError?.("console", text);
      }
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
    onError?.("pageerror", err.message);
  });
  return { consoleErrors, pageErrors };
}

export async function waitFrames(page, count = 2, timeoutMs = 12000) {
  await Promise.race([
    page.evaluate(
      (n) =>
        new Promise((resolve) => {
          let remaining = n;
          const step = () => {
            remaining -= 1;
            if (remaining <= 0) resolve(true);
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
      count,
    ),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`waitFrames(${count}) timed out after ${timeoutMs}ms`)), timeoutMs),
    ),
  ]);
}

export function parseTelemetry(panelText) {
  const fpsMatch = panelText.match(/实时 FPS\s*\n\s*([^\n]+)/);
  const frameMatch = panelText.match(/单帧耗时 \/ P95\s*\n\s*([^\n]+)/);
  const objMatch = panelText.match(/当前场景模型对象数\s*\n\s*([^\n]+)/);
  const triMatch = panelText.match(/实时渲染三角面数\s*\n\s*([^\n]+)/);
  const drawMatch = panelText.match(/Draw Calls \/ 显存资源\s*\n\s*([^\n]+)/);
  const timeMatch = panelText.match(/初始化 \/ 场景构建耗时\s*\n\s*([^\n]+)/);
  const zoneMatch = panelText.match(/所在空间区域\s*\n\s*([^\n]+)/);
  const surfMatch = panelText.match(/脚下地面表面\s*\n\s*([^\n]+)/);
  const poseMatch = panelText.match(
    /脚底高度 \/ 相机坐标\s*\n\s*y=([-\d.]+)m\s*\(([-\d.]+),\s*([-\d.]+)\)/,
  );
  const statsHeadingMatch = panelText.match(/V7\.[023][^\n]+建筑结构统计（(\d+)\s*座）/);
  return {
    fps: fpsMatch?.[1]?.trim() ?? "",
    frameMs: frameMatch?.[1]?.trim() ?? "",
    objects: objMatch?.[1]?.trim() ?? "",
    triangles: triMatch?.[1]?.trim() ?? "",
    drawResources: drawMatch?.[1]?.trim() ?? "",
    initLoadMs: timeMatch?.[1]?.trim() ?? "",
    zone: zoneMatch?.[1]?.trim() ?? "",
    surface: surfMatch?.[1]?.trim() ?? "",
    groundY: poseMatch ? Number(poseMatch[1]) : null,
    x: poseMatch ? Number(poseMatch[2]) : null,
    z: poseMatch ? Number(poseMatch[3]) : null,
    buildingCountInStats: statsHeadingMatch ? Number(statsHeadingMatch[1]) : null,
  };
}

export async function ensurePerfPanel(page, shouldShow) {
  const perfAside = page.locator("aside", { hasText: "Mesh / GLB 性能测试面板" });
  const visible = await perfAside.isVisible().catch(() => false);
  if (visible !== shouldShow) {
    await page.getByRole("button", { name: "性能测试面板" }).click();
    if (shouldShow) {
      await perfAside.waitFor({ state: "visible", timeout: 8000 });
    } else {
      await perfAside.waitFor({ state: "hidden", timeout: 8000 }).catch(() => {});
    }
    await waitFrames(page, 1, 8000);
  }
  return perfAside;
}

export async function setQualityLite(page) {
  const perfAside = await ensurePerfPanel(page, true);
  const liteBtn = perfAside.getByRole("button", { name: "轻量", exact: true });
  await liteBtn.click();
  await waitFrames(page, 2, 10000);
}

export async function readTelemetry(page) {
  const perfAside = await ensurePerfPanel(page, true);
  const text = await perfAside.innerText();
  return parseTelemetry(text);
}

/**
 * Wait until the renderer emits a new pose/telemetry update (i.e. at least 1 real WebGL tick completed),
 * or return on timeout without hanging indefinitely.
 */
export async function waitForTelemetryChange(page, prevPoseText, timeoutMs = 3500) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const cur = await readTelemetry(page);
    const sig = `${cur.x},${cur.z},${cur.groundY},${cur.zone},${cur.surface}`;
    if (sig !== prevPoseText) {
      return { changed: true, telemetry: cur, waitedMs: Date.now() - started };
    }
    await page.waitForTimeout(180);
  }
  return { changed: false, telemetry: await readTelemetry(page), waitedMs: Date.now() - started };
}

export async function readBoundaryNotice(page) {
  const locator = page.locator("main div", { hasText: /已接近|受阻|碰撞|走廊|边缘|边界/ }).first();
  const visible = await locator.isVisible().catch(() => false);
  if (!visible) return null;
  return (await locator.innerText().catch(() => "")) || null;
}

export async function setInfoPanelVisible(page, shouldShow) {
  const infoAside = page.locator("aside", { hasText: "漫游工具、建筑插槽与控制设置" });
  const visible = await infoAside.isVisible().catch(() => false);
  if (visible !== shouldShow) {
    await page.getByRole("button", { name: "建筑插槽与工具" }).click();
    if (shouldShow) {
      await infoAside.waitFor({ state: "visible", timeout: 8000 });
    } else {
      await infoAside.waitFor({ state: "hidden", timeout: 8000 }).catch(() => {});
    }
    await waitFrames(page, 1, 8000);
  }
  return infoAside;
}

export async function waitForSceneReady(page, loadingTextSnippet, timeoutMs = 35000) {
  await page.waitForSelector("canvas", { timeout: timeoutMs });
  await page.waitForFunction(
    (snippet) => !document.body.innerText.includes(snippet),
    loadingTextSnippet,
    { timeout: timeoutMs },
  );
  await waitFrames(page, 2, 12000);
}

export async function dragCanvas(page, dx, dy = 0) {
  const canvas = page.locator("canvas").first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas bounding box not found");
  const cx = Math.round(box.x + box.width * 0.5);
  const cy = Math.round(box.y + box.height * 0.5);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(220);
}

/**
 * Checks whether a trajectory pose illegally penetrates known solid wall / altar footprints
 * of Main Hall or Guanyin Hall (in world XZ coordinates).
 */
export function detectWallOrObstacleClipping(x, z) {
  if (x === null || z === null) return null;
  const solidBoxes = [
    // Main Hall walls & altar
    { id: "main-wall-west", minX: -6.48, maxX: -6.12, minZ: -27.15, maxZ: -20.05 },
    { id: "main-wall-east", minX: 6.12, maxX: 6.48, minZ: -27.15, maxZ: -20.05 },
    { id: "main-front-wing-west", minX: -6.28, maxX: -2.14, minZ: -20.4, maxZ: -20.04 },
    { id: "main-front-wing-east", minX: 2.14, maxX: 6.28, minZ: -20.4, maxZ: -20.04 },
    { id: "main-back-wall", minX: -6.48, maxX: 6.48, minZ: -27.16, maxZ: -26.8 },
    // Guanyin Hall (anchor [19.5, 0, -14.5], rot -90: local +Z faces -X, local +X faces -Z)
    { id: "guanyin-wall-north", minX: 16.32, maxX: 22.68, minZ: -19.56, maxZ: -19.24 },
    { id: "guanyin-wall-south", minX: 16.32, maxX: 22.68, minZ: -9.76, maxZ: -9.44 },
    { id: "guanyin-front-wing-north", minX: 16.14, maxX: 16.46, minZ: -19.38, maxZ: -15.84 },
    { id: "guanyin-front-wing-south", minX: 16.14, maxX: 16.46, minZ: -13.16, maxZ: -9.62 },
    { id: "guanyin-back-wall", minX: 22.54, maxX: 22.86, minZ: -19.56, maxZ: -9.44 },
  ];
  for (const b of solidBoxes) {
    if (x > b.minX + 0.05 && x < b.maxX - 0.05 && z > b.minZ + 0.05 && z < b.maxZ - 0.05) {
      return b.id;
    }
  }
  return null;
}

export async function walkSegmentWithTelemetry(
  page,
  targetX,
  targetZ,
  {
    tolerance = 0.75,
    maxSteps = 45,
    maxRetries = 2,
    timeoutMs = 75000,
    expectedZoneRegex = null,
    expectedSurfaceRegex = null,
    minExpectedY = null,
    maxExpectedY = null,
    logPrefix = "Walk",
    timeoutShotPath = null,
  } = {},
) {
  const tStart = Date.now();
  await ensurePerfPanel(page, true);

  const startPose = await readTelemetry(page);
  const observedSurfaces = new Set(startPose.surface ? [startPose.surface] : []);
  const observedZones = new Set(startPose.zone ? [startPose.zone] : []);
  const observedHeights = startPose.groundY !== null ? [startPose.groundY] : [];
  const trajectory = [
    {
      x: startPose.x,
      z: startPose.z,
      y: startPose.groundY,
      zone: startPose.zone,
      surface: startPose.surface,
    },
  ];
  const boundaryNotices = [];
  const retryLog = [];
  const clippingHits = [];
  let blockedCount = 0;
  let timedOut = false;

  const recordTelemetry = (t) => {
    if (t.surface) observedSurfaces.add(t.surface);
    if (t.zone) observedZones.add(t.zone);
    if (t.groundY !== null) observedHeights.push(t.groundY);
    const last = trajectory[trajectory.length - 1];
    if (!last || last.x !== t.x || last.z !== t.z || last.y !== t.groundY || last.zone !== t.zone) {
      trajectory.push({ x: t.x, z: t.z, y: t.groundY, zone: t.zone, surface: t.surface });
    }
    const clip = detectWallOrObstacleClipping(t.x, t.z);
    if (clip && !clippingHits.includes(clip)) {
      clippingHits.push(clip);
    }
  };

  const alignYawFromDelta = async (fromPose, toPose, tgtX, tgtZ) => {
    const fx = (toPose.x ?? 0) - (fromPose.x ?? 0);
    const fz = (toPose.z ?? 0) - (fromPose.z ?? 0);
    const fLen = Math.hypot(fx, fz);
    if (fLen <= 0.04) return false;
    const targetAng = Math.atan2(-(tgtX - (toPose.x ?? 0)), -(tgtZ - (toPose.z ?? 0)));
    const curYawRad = Math.atan2(-fx / fLen, -fz / fLen);
    let diffDeg = ((targetAng - curYawRad) * 180) / Math.PI;
    while (diffDeg > 180) diffDeg -= 360;
    while (diffDeg < -180) diffDeg += 360;
    if (Math.abs(diffDeg) > 6) {
      let remaining = Math.round(diffDeg / 0.16);
      while (Math.abs(remaining) > 16) {
        const chunk = Math.max(-240, Math.min(240, remaining));
        await dragCanvas(page, chunk, 0);
        remaining -= chunk;
      }
      // Wait one SwiftShader tick for smoothLookAngles to settle toward targetLook
      await page.waitForTimeout(650);
    }
    return true;
  };

  // Probe facing by holding KeyW until telemetry pose actually updates (real renderer tick)
  const startSig = `${startPose.x},${startPose.z},${startPose.groundY},${startPose.zone},${startPose.surface}`;
  await page.keyboard.down("KeyW");
  const probeRes = await waitForTelemetryChange(page, startSig, 3500);
  await page.keyboard.up("KeyW");
  let cur = probeRes.telemetry;
  recordTelemetry(cur);

  const aligned = await alignYawFromDelta(startPose, cur, targetX, targetZ);
  if (!aligned) {
    retryLog.push({ step: 0, reason: "initial-probe-no-delta", action: "turn-90px" });
    await dragCanvas(page, 140, 0);
  }

  let prev = cur;
  let reachedTarget = false;
  let consecutiveZeroMoves = 0;

  for (let step = 1; step <= maxSteps; step++) {
    if (Date.now() - tStart > timeoutMs) {
      timedOut = true;
      break;
    }

    cur = await readTelemetry(page);
    recordTelemetry(cur);
    const dx = targetX - (cur.x ?? 0);
    const dz = targetZ - (cur.z ?? 0);
    const dist = Math.hypot(dx, dz);

    if (dist <= tolerance) {
      reachedTarget = true;
      break;
    }

    const moveDx = (cur.x ?? 0) - (prev.x ?? 0);
    const moveDz = (cur.z ?? 0) - (prev.z ?? 0);
    const moveLen = Math.hypot(moveDx, moveDz);

    if (step > 1 && moveLen > 0.06) {
      consecutiveZeroMoves = 0;
      await alignYawFromDelta(prev, cur, targetX, targetZ);
    } else if (step > 1 && moveLen <= 0.04) {
      consecutiveZeroMoves += 1;
      if (consecutiveZeroMoves >= 2) {
        blockedCount += 1;
        const notice = await readBoundaryNotice(page);
        if (notice && !boundaryNotices.includes(notice)) boundaryNotices.push(notice);

        if (retryLog.length < maxRetries) {
          const dir = retryLog.length % 2 === 0 ? "KeyD" : "KeyA";
          const turnPx = retryLog.length % 2 === 0 ? -95 : 95;
          retryLog.push({
            step,
            reason: `blocked-or-stall(moveLen=${moveLen.toFixed(3)})`,
            pos: [cur.x, cur.z],
            notice,
            action: `${dir}+drag(${turnPx})`,
          });
          await page.keyboard.down(dir);
          await waitForTelemetryChange(page, `${cur.x},${cur.z},${cur.groundY},${cur.zone},${cur.surface}`, 3000);
          await page.keyboard.up(dir);
          await dragCanvas(page, turnPx, 0);
          consecutiveZeroMoves = 0;
        } else if (blockedCount >= 4) {
          break;
        }
      }
    } else {
      consecutiveZeroMoves = 0;
    }

    prev = cur;
    const useSprint = dist > 1.8;
    const ticksTarget = dist > 5.0 ? 6 : dist > 2.2 ? 4 : 2;
    if (useSprint) await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");

    let lastSig = `${cur.x},${cur.z},${cur.groundY},${cur.zone},${cur.surface}`;
    let after = cur;
    let bestRem = dist;
    for (let tk = 0; tk < ticksTarget; tk++) {
      if (Date.now() - tStart > timeoutMs) {
        timedOut = true;
        break;
      }
      const res = await waitForTelemetryChange(page, lastSig, 2800);
      after = res.telemetry;
      lastSig = `${after.x},${after.z},${after.groundY},${after.zone},${after.surface}`;
      recordTelemetry(after);
      const remNow = Math.hypot(targetX - (after.x ?? 0), targetZ - (after.z ?? 0));
      if (remNow <= tolerance) break;
      if (remNow < bestRem) bestRem = remNow;
      else if (remNow > bestRem + 0.35) break;
    }

    await page.keyboard.up("KeyW");
    if (useSprint) await page.keyboard.up("ShiftLeft");

    const noticeAfter = await readBoundaryNotice(page);
    if (noticeAfter && !boundaryNotices.includes(noticeAfter)) boundaryNotices.push(noticeAfter);

    console.log(
      `  [${logPrefix} #${step}] pos=(${after.x?.toFixed(2)}, ${after.z?.toFixed(2)}) y=${after.groundY?.toFixed(2)}m surf="${after.surface}" zone="${after.zone}"`,
    );

    if (timedOut) break;
  }

  await page.keyboard.up("KeyW").catch(() => {});
  await page.keyboard.up("ShiftLeft").catch(() => {});

  const endPose = await readTelemetry(page);
  recordTelemetry(endPose);

  if (timedOut && timeoutShotPath) {
    await ensurePerfPanel(page, false).catch(() => {});
    await page.screenshot({ path: timeoutShotPath }).catch(() => {});
    await ensurePerfPanel(page, true).catch(() => {});
  }

  const displacementMeters = Number(
    Math.hypot((endPose.x ?? 0) - (startPose.x ?? 0), (endPose.z ?? 0) - (startPose.z ?? 0)).toFixed(3),
  );
  const remainingDist = Number(
    Math.hypot(targetX - (endPose.x ?? 0), targetZ - (endPose.z ?? 0)).toFixed(3),
  );

  let enteredTargetSpace = reachedTarget || remainingDist <= tolerance + 0.15;
  if (expectedZoneRegex) {
    const zoneMatched =
      Array.from(observedZones).some((z) => expectedZoneRegex.test(z)) ||
      expectedZoneRegex.test(endPose.zone || "");
    if (!zoneMatched) enteredTargetSpace = false;
  }
  if (expectedSurfaceRegex) {
    const surfMatched =
      Array.from(observedSurfaces).some((s) => expectedSurfaceRegex.test(s)) ||
      expectedSurfaceRegex.test(endPose.surface || "");
    if (!surfMatched) enteredTargetSpace = false;
  }
  if (minExpectedY !== null && (endPose.groundY === null || endPose.groundY < minExpectedY)) {
    enteredTargetSpace = false;
  }
  if (maxExpectedY !== null && (endPose.groundY === null || endPose.groundY > maxExpectedY)) {
    enteredTargetSpace = false;
  }
  if (clippingHits.length > 0) {
    enteredTargetSpace = false;
  }

  return {
    startPose: {
      x: startPose.x,
      z: startPose.z,
      groundY: startPose.groundY,
      zone: startPose.zone,
      surface: startPose.surface,
    },
    endPose: {
      x: endPose.x,
      z: endPose.z,
      groundY: endPose.groundY,
      zone: endPose.zone,
      surface: endPose.surface,
    },
    target: { x: targetX, z: targetZ, tolerance },
    displacementMeters,
    remainingDist,
    minGroundY: observedHeights.length ? Math.min(...observedHeights) : null,
    maxGroundY: observedHeights.length ? Math.max(...observedHeights) : null,
    observedSurfaces: Array.from(observedSurfaces),
    observedZones: Array.from(observedZones),
    blockedCount,
    boundaryNotices,
    clippingHits,
    retries: retryLog.length,
    retryLog,
    timedOut,
    enteredTargetSpace,
    trajectorySampleCount: trajectory.length,
    elapsedMs: Date.now() - tStart,
  };
}
