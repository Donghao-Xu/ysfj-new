import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import * as THREE from "three";
import {
  probeSpatialWebCapabilities,
  type WebGLCapabilityReport,
} from "@/spatial/spatialAssetLoader";
import { SpatialCameraController } from "@/spatial/spatialCameraController";
import {
  createSpatialCollisionDebugLayer,
  type SpatialCollisionDebugHandle,
} from "@/spatial/spatialCollisionDebug";
import {
  SpatialCollisionSystem,
  type CollisionStepReport,
} from "@/spatial/spatialCollisionSystem";
import {
  smoothLookAngles,
  smoothMovementInput,
  stepSpatialNavigation,
  type SpatialCameraPose,
  type SpatialMovementInput,
} from "@/spatial/spatialNavigation";
import {
  collectSpatialDeviceSnapshot,
  computeFrameWindowStats,
  type SpatialDeviceSnapshot,
} from "@/spatial/spatialPerformance";
import {
  V74_CLOUD_PLATFORM,
  V74_INITIAL_SPAWN,
  V74_WALKER_SPEC,
  findNearestBuildingAtPoint,
  findV74ZoneForPoint,
  type V74BuildingRecord,
  type V74ZoneSpec,
} from "@/v74Temple/v74BaselineData";
import { buildV74CollisionConfig } from "@/v74Temple/v74CollisionConfig";
import {
  buildV74TempleScene,
  findNearestV74Interaction,
  type BuiltV74TempleScene,
  type V74AtmosphereMode,
  type V74InteractionAnchor,
} from "@/v74Temple/v74TempleScene";

export type V74RendererStatus =
  | { state: "loading"; message: string }
  | { state: "ready" }
  | { state: "error"; message: string };

export type V74RenderMetrics = {
  fps: number;
  fpsMin: number;
  fpsMax: number;
  avgFrameMs: number;
  p95FrameMs: number;
  cpuRenderMs: number;
  triangles: number;
  drawCalls: number;
  geometriesCount: number;
  texturesCount: number;
  renderWidth: number;
  renderHeight: number;
  renderPixelRatio: number;
  isSoftwareGl: boolean;
  pose: SpatialCameraPose;
  feetY: number;
  groundModeLabel: string;
  groundSurfaceLabel: string;
  raycastHit: boolean;
  currentZone: V74ZoneSpec;
  nearestBuilding: {
    building: V74BuildingRecord;
    isInside: boolean;
    distanceMeters: number;
  } | null;
  nearbyInteraction: (V74InteractionAnchor & { distance: number }) | null;
  boundaryNotice: string | null;
  isColliding: boolean;
  slideActive: boolean;
  contactLabels: string[];
  sceneStats: BuiltV74TempleScene["stats"];
  capabilities: WebGLCapabilityReport;
  device: SpatialDeviceSnapshot;
  atCloudSummit: boolean;
};

export type V74LandmarkPreset = {
  id: string;
  label: string;
  subtitle: string;
  position: [number, number, number];
  yawDeg: number;
  pitchDeg: number;
};

export type V74TempleRendererHandle = {
  setVirtualMovement: (next: Partial<SpatialMovementInput>) => void;
  resetToSpawn: () => void;
  jumpToPose: (pos: [number, number, number], yawDeg?: number, pitchDeg?: number) => void;
  triggerNearestInteraction: () => string | null;
  setAtmosphereMode: (mode: V74AtmosphereMode) => void;
  setCloudSeaDense: (dense: boolean) => void;
  requestPointerLock: () => void;
};

type Props = {
  paused: boolean;
  speedMetersPerSec: number;
  shadowsEnabled: boolean;
  lodEnabled: boolean;
  debugCollision: boolean;
  invertHorizontalDrag: boolean;
  invertVerticalDrag: boolean;
  atmosphereMode: V74AtmosphereMode;
  cloudSeaDense: boolean;
  seatedMeditation: boolean;
  onStatusChange: (status: V74RendererStatus) => void;
  onMetricsUpdate: (metrics: V74RenderMetrics) => void;
  onPointerLockChange: (locked: boolean) => void;
  onTogglePause: () => void;
  onInteractionFeedback: (msg: string) => void;
};

const _euler = new THREE.Euler(0, 0, 0, "YXZ");

export const V74TempleRenderer = forwardRef<V74TempleRendererHandle, Props>(
  function V74TempleRenderer(
    {
      paused,
      speedMetersPerSec,
      shadowsEnabled,
      lodEnabled,
      debugCollision,
      invertHorizontalDrag,
      invertVerticalDrag,
      atmosphereMode,
      cloudSeaDense,
      seatedMeditation,
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onInteractionFeedback,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const pausedRef = useRef(paused);
    const speedRef = useRef(speedMetersPerSec);
    const shadowsRef = useRef(shadowsEnabled);
    const lodRef = useRef(lodEnabled);
    const debugCollisionRef = useRef(debugCollision);
    const invertHRef = useRef(invertHorizontalDrag);
    const invertVRef = useRef(invertVerticalDrag);
    const seatedRef = useRef(seatedMeditation);

    const callbacksRef = useRef({
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onInteractionFeedback,
    });
    callbacksRef.current = {
      onStatusChange,
      onMetricsUpdate,
      onPointerLockChange,
      onTogglePause,
      onInteractionFeedback,
    };

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const builtSceneRef = useRef<BuiltV74TempleScene | null>(null);
    const collisionSystemRef = useRef<SpatialCollisionSystem | null>(null);
    const collisionDebugRef = useRef<SpatialCollisionDebugHandle | null>(null);
    const controllerRef = useRef<SpatialCameraController | null>(null);
    const poseRef = useRef<SpatialCameraPose>({
      x: V74_INITIAL_SPAWN.position[0],
      y: V74_INITIAL_SPAWN.position[1],
      z: V74_INITIAL_SPAWN.position[2],
      yawDeg: V74_INITIAL_SPAWN.yawDeg,
      pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
    });
    const targetLookRef = useRef({
      yawDeg: V74_INITIAL_SPAWN.yawDeg,
      pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
    });
    const smoothedInputRef = useRef<SpatialMovementInput>({
      forward: 0,
      right: 0,
      up: 0,
      sprint: false,
    });
    const verticalTrimRef = useRef(0);
    const collisionReportRef = useRef<CollisionStepReport | null>(null);
    const emitNowRef = useRef<() => void>(() => {});
    const jumpToPoseRef = useRef<
      (pos: [number, number, number], yawDeg?: number, pitchDeg?: number) => void
    >(() => {});

    pausedRef.current = paused;
    speedRef.current = speedMetersPerSec;
    shadowsRef.current = shadowsEnabled;
    lodRef.current = lodEnabled;
    debugCollisionRef.current = debugCollision;
    invertHRef.current = invertHorizontalDrag;
    invertVRef.current = invertVerticalDrag;
    seatedRef.current = seatedMeditation;

    useEffect(() => {
      controllerRef.current?.setInvertHorizontalDrag(invertHorizontalDrag);
    }, [invertHorizontalDrag]);

    useEffect(() => {
      controllerRef.current?.setInvertVerticalDrag(invertVerticalDrag);
    }, [invertVerticalDrag]);

    useEffect(() => {
      collisionDebugRef.current?.setEnabled(debugCollision);
    }, [debugCollision]);

    useEffect(() => {
      builtSceneRef.current?.setAtmosphereMode(atmosphereMode);
    }, [atmosphereMode]);

    useEffect(() => {
      builtSceneRef.current?.setCloudSeaDense(cloudSeaDense);
    }, [cloudSeaDense]);

    useEffect(() => {
      const r = rendererRef.current;
      const bs = builtSceneRef.current;
      if (!r || !bs) return;
      const caps = probeSpatialWebCapabilities();
      const allowShadow = !caps.isSoftwareGl && shadowsEnabled;
      r.shadowMap.enabled = allowShadow;
      bs.sunLight.castShadow = allowShadow;
    }, [shadowsEnabled]);

    useImperativeHandle(
      ref,
      () => ({
        setVirtualMovement: (next) => {
          controllerRef.current?.setVirtualMovement(next);
        },
        resetToSpawn: () => {
          jumpToPoseRef.current(
            V74_INITIAL_SPAWN.position,
            V74_INITIAL_SPAWN.yawDeg,
            V74_INITIAL_SPAWN.pitchDeg,
          );
        },
        jumpToPose: (pos, yawDeg = 0, pitchDeg = -2) => {
          jumpToPoseRef.current(pos, yawDeg, pitchDeg);
        },
        triggerNearestInteraction: () => {
          const p = poseRef.current;
          const near = findNearestV74Interaction(p.x, p.y, p.z);
          if (!near || !builtSceneRef.current) return null;
          const msg = builtSceneRef.current.triggerRitualAnchor(near);
          callbacksRef.current.onInteractionFeedback(msg);
          return msg;
        },
        setAtmosphereMode: (mode) => {
          builtSceneRef.current?.setAtmosphereMode(mode);
        },
        setCloudSeaDense: (dense) => {
          builtSceneRef.current?.setCloudSeaDense(dense);
        },
        requestPointerLock: () => {
          controllerRef.current?.requestPointerLock();
        },
      }),
      [],
    );

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      let disposed = false;
      const caps = probeSpatialWebCapabilities();
      if (!caps.webgl2Supported) {
        callbacksRef.current.onStatusChange({
          state: "error",
          message: "当前浏览器不支持 WebGL2，无法启动云上梵境 V7.4 三维场景。",
        });
        return;
      }

      callbacksRef.current.onStatusChange({
        state: "loading",
        message: "正在构建云上梵境 V7.4 全寺 27 栋建筑、40 条山林道路与碰撞导航系统…",
      });

      const device = collectSpatialDeviceSnapshot();
      const rect = mount.getBoundingClientRect();
      const initW = Math.max(320, Math.round(rect.width || window.innerWidth || 960));
      const initH = Math.max(240, Math.round(rect.height || window.innerHeight || 540));

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !caps.isSoftwareGl,
          powerPreference: "high-performance",
        });
      } catch {
        callbacksRef.current.onStatusChange({
          state: "error",
          message: "WebGL2 渲染上下文初始化失败，请检查图形加速设置。",
        });
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.98;
      renderer.shadowMap.enabled = !caps.isSoftwareGl && shadowsRef.current;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(
        caps.isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, device.isLikelyMobile ? 1.35 : 1.75),
      );
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      mount.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const camera = new THREE.PerspectiveCamera(58, initW / initH, 0.32, 540);

      const builtScene = buildV74TempleScene({
        renderer,
        castShadow: !caps.isSoftwareGl && shadowsRef.current,
      });
      builtSceneRef.current = builtScene;
      builtScene.setAtmosphereMode(atmosphereMode);
      builtScene.setCloudSeaDense(cloudSeaDense);

      const collisionConfig = buildV74CollisionConfig();
      const collisionSystem = new SpatialCollisionSystem(collisionConfig);
      collisionSystem.getGroundDetector().setFloorMeshes(builtScene.walkableFloorMeshes);
      collisionSystemRef.current = collisionSystem;

      // Update world matrices once so ground raycasts immediately hit all real geometry
      builtScene.scene.updateMatrixWorld(true);

      const initReport = collisionSystem.createInitialStateReport(
        V74_INITIAL_SPAWN.position[0],
        V74_INITIAL_SPAWN.position[1],
        V74_INITIAL_SPAWN.position[2],
      );
      collisionReportRef.current = initReport;
      poseRef.current = {
        x: initReport.eyePosition[0],
        y: initReport.eyePosition[1],
        z: initReport.eyePosition[2],
        yawDeg: V74_INITIAL_SPAWN.yawDeg,
        pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
      };
      targetLookRef.current = {
        yawDeg: V74_INITIAL_SPAWN.yawDeg,
        pitchDeg: V74_INITIAL_SPAWN.pitchDeg,
      };

      const debugLayer = createSpatialCollisionDebugLayer(collisionConfig);
      debugLayer.setEnabled(debugCollisionRef.current);
      builtScene.scene.add(debugLayer.group);
      collisionDebugRef.current = debugLayer;

      const applyJump = (
        pos: [number, number, number],
        yawDeg = 0,
        pitchDeg = -2,
      ) => {
        verticalTrimRef.current = 0;
        smoothedInputRef.current = { forward: 0, right: 0, up: 0, sprint: false };
        const rep = collisionSystem.createInitialStateReport(pos[0], pos[1], pos[2]);
        collisionReportRef.current = rep;
        poseRef.current = {
          x: rep.eyePosition[0],
          y: rep.eyePosition[1],
          z: rep.eyePosition[2],
          yawDeg,
          pitchDeg,
        };
        targetLookRef.current = { yawDeg, pitchDeg };
        emitNowRef.current();
      };
      jumpToPoseRef.current = applyJump;

      const controller = new SpatialCameraController({
        canvas: renderer.domElement,
        getPose: () => ({
          ...poseRef.current,
          yawDeg: targetLookRef.current.yawDeg,
          pitchDeg: targetLookRef.current.pitchDeg,
        }),
        isPaused: () => pausedRef.current,
        invertHorizontalDrag: invertHRef.current,
        invertVerticalDrag: invertVRef.current,
        pitchBounds: [-65, 68],
        dragSensitivity: 0.17,
        touchSensitivity: 0.22,
        pointerLockSensitivity: 0.13,
        callbacks: {
          onPoseLookChange: (yawDeg, pitchDeg) => {
            targetLookRef.current = { yawDeg, pitchDeg };
          },
          onPointerLockChange: (locked) => {
            callbacksRef.current.onPointerLockChange(locked);
          },
          onTogglePause: () => {
            callbacksRef.current.onTogglePause();
          },
          onResetPose: () => {
            applyJump(
              V74_INITIAL_SPAWN.position,
              V74_INITIAL_SPAWN.yawDeg,
              V74_INITIAL_SPAWN.pitchDeg,
            );
          },
          onInteractKey: () => {
            const p = poseRef.current;
            const near = findNearestV74Interaction(p.x, p.y, p.z);
            if (!near) return false;
            const msg = builtScene.triggerRitualAnchor(near);
            callbacksRef.current.onInteractionFeedback(msg);
            return true;
          },
        },
      });
      controllerRef.current = controller;

      const resizeObs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(240, Math.round(entry.contentRect.width));
          const h = Math.max(180, Math.round(entry.contentRect.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObs.observe(mount);

      let frameId = 0;
      const startMs = performance.now();
      let lastMs = startMs;
      let lastMetricsMs = 0;
      let fpsAccumMs = 0;
      let cpuRenderAccumMs = 0;
      let frameDeltas: number[] = [];
      let measuredFps = 0;
      let measuredFpsMin = 0;
      let measuredFpsMax = 0;
      let measuredAvgMs = 0;
      let measuredP95Ms = 0;
      let measuredCpuMs = 0;

      const emitMetrics = () => {
        if (disposed) return;
        const p = poseRef.current;
        const rep = collisionReportRef.current ?? initReport;
        const feetY = rep.feetPosition[1];
        const zone = findV74ZoneForPoint(p.x, feetY, p.z);
        const nearestBuilding = findNearestBuildingAtPoint(p.x, feetY, p.z);
        const nearbyInteraction = findNearestV74Interaction(p.x, p.y, p.z);
        const atCloudSummit =
          p.x >= V74_CLOUD_PLATFORM.bounds.minX - 1.5 &&
          p.x <= V74_CLOUD_PLATFORM.bounds.maxX + 1.5 &&
          p.z >= V74_CLOUD_PLATFORM.bounds.minZ - 1.5 &&
          p.z <= V74_CLOUD_PLATFORM.bounds.maxZ + 1.5 &&
          feetY >= 22.0;

        const sizeBuf = new THREE.Vector2();
        renderer.getSize(sizeBuf);

        callbacksRef.current.onMetricsUpdate({
          fps: measuredFps,
          fpsMin: measuredFpsMin,
          fpsMax: measuredFpsMax,
          avgFrameMs: measuredAvgMs,
          p95FrameMs: measuredP95Ms,
          cpuRenderMs: measuredCpuMs,
          triangles: renderer.info.render.triangles,
          drawCalls: renderer.info.render.calls,
          geometriesCount: renderer.info.memory.geometries,
          texturesCount: renderer.info.memory.textures,
          renderWidth: Math.round(sizeBuf.x),
          renderHeight: Math.round(sizeBuf.y),
          renderPixelRatio: renderer.getPixelRatio(),
          isSoftwareGl: caps.isSoftwareGl,
          pose: { ...p },
          feetY,
          groundModeLabel: rep.ground.effectiveModeLabel,
          groundSurfaceLabel: rep.ground.surfaceLabel,
          raycastHit: rep.ground.raycastHit,
          currentZone: zone,
          nearestBuilding,
          nearbyInteraction,
          boundaryNotice: rep.boundaryNotice,
          isColliding: rep.isColliding,
          slideActive: rep.slideActive,
          contactLabels: rep.contacts.map((c) => c.label),
          sceneStats: builtScene.stats,
          capabilities: caps,
          device,
          atCloudSummit,
        });
      };
      emitNowRef.current = emitMetrics;

      // Software WebGL (SwiftShader) pacing using fenceSync prevents blocking main thread
      const afterDraw = (cb: () => void) => {
        if (!caps.isSoftwareGl) {
          frameId = window.requestAnimationFrame(cb);
          return;
        }
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 160);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 160);
          }
        };
        frameId = window.setTimeout(poll, 8);
      };

      let debugLoopFrozen = false;

      const stepPhysicsAndRender = (forcedDtSec?: number) => {
        const now = performance.now();
        const rawDeltaMs = Math.max(1, now - lastMs);
        const dtSec = forcedDtSec ?? Math.min(rawDeltaMs / 1000, 0.1);
        lastMs = now;

        fpsAccumMs += rawDeltaMs;
        frameDeltas.push(rawDeltaMs);
        if (fpsAccumMs >= 500) {
          const stats = computeFrameWindowStats(frameDeltas);
          measuredFps = stats.fps;
          measuredFpsMin = stats.fpsMin;
          measuredFpsMax = stats.fpsMax;
          measuredAvgMs = stats.avgFrameMs;
          measuredP95Ms = stats.p95FrameMs;
          measuredCpuMs = Number(
            (cpuRenderAccumMs / Math.max(1, frameDeltas.length)).toFixed(1),
          );
          fpsAccumMs = 0;
          frameDeltas = [];
          cpuRenderAccumMs = 0;
        }

        // Seated meditation smoothly lowers eye height -0.58m on summit platform
        const targetMedTrim = seatedRef.current ? -0.56 : 0;
        if (Math.abs(verticalTrimRef.current - targetMedTrim) > 0.005) {
          verticalTrimRef.current +=
            (targetMedTrim - verticalTrimRef.current) * Math.min(1, dtSec * 6);
        }

        if (!pausedRef.current) {
          const rawInput = controller.getMovementInput();
          const moveInput = smoothMovementInput(
            smoothedInputRef.current,
            rawInput,
            dtSec,
            smoothedInputRef.current,
          );
          const hasMove =
            Math.abs(moveInput.forward) > 0 ||
            Math.abs(moveInput.right) > 0 ||
            Math.abs(moveInput.up) > 0;

          if (hasMove) {
            const stepRes = stepSpatialNavigation({
              current: poseRef.current,
              input: moveInput,
              dtSec,
              speedMetersPerSec: speedRef.current,
              collisionSystem,
              verticalTrimOffset: verticalTrimRef.current,
            });
            const look = smoothLookAngles(
              stepRes.pose.yawDeg,
              stepRes.pose.pitchDeg,
              targetLookRef.current.yawDeg,
              targetLookRef.current.pitchDeg,
              dtSec,
            );
            poseRef.current = {
              ...stepRes.pose,
              yawDeg: look.yawDeg,
              pitchDeg: look.pitchDeg,
            };
            verticalTrimRef.current = stepRes.nextVerticalTrimOffset;
            collisionReportRef.current = stepRes.collisionReport;
          } else {
            const cur = poseRef.current;
            const tgt = targetLookRef.current;
            if (cur.yawDeg !== tgt.yawDeg || cur.pitchDeg !== tgt.pitchDeg) {
              const look = smoothLookAngles(
                cur.yawDeg,
                cur.pitchDeg,
                tgt.yawDeg,
                tgt.pitchDeg,
                dtSec,
              );
              poseRef.current = {
                ...cur,
                yawDeg: look.yawDeg,
                pitchDeg: look.pitchDeg,
              };
            }
          }
        }

        const p = poseRef.current;
        if (debugCollisionRef.current && collisionReportRef.current) {
          debugLayer.updateFromReport(collisionReportRef.current);
        }

        camera.position.set(p.x, p.y, p.z);
        _euler.set(
          THREE.MathUtils.degToRad(p.pitchDeg),
          THREE.MathUtils.degToRad(p.yawDeg),
          0,
          "YXZ",
        );
        camera.quaternion.setFromEuler(_euler);

        builtScene.updateFrame((now - startMs) / 1000, camera, lodRef.current);
        const rStart = performance.now();
        renderer.render(builtScene.scene, camera);
        cpuRenderAccumMs += performance.now() - rStart;

        if (now - lastMetricsMs >= 200) {
          lastMetricsMs = now;
          emitMetrics();
        }
      };

      const tick = () => {
        if (disposed) return;
        if (!debugLoopFrozen) {
          stepPhysicsAndRender();
          afterDraw(tick);
        } else {
          frameId = window.setTimeout(tick, 120);
        }
      };

      // Expose read-only + controlled debug hook for headless runtime audit
      const w = window as unknown as {
        __V74_TEMPLE_DEBUG__?: {
          getSnapshot: () => {
            pose: SpatialCameraPose;
            feetY: number;
            groundHit: boolean;
            groundSurfaceLabel: string;
            zoneId: string;
            zoneName: string;
            nearestBuildingId: string | null;
            isInsideBuilding: boolean;
            isColliding: boolean;
            contactLabels: string[];
            hitWalkableBoundary: boolean;
            stats: BuiltV74TempleScene["stats"];
            drawCalls: number;
            triangles: number;
            isSoftwareGl: boolean;
            measuredFps: number;
            measuredCpuRenderMs: number;
          };
          walkSteps: (opts: {
            forward?: number;
            right?: number;
            sprint?: boolean;
            yawDeg?: number;
            pitchDeg?: number;
            steps: number;
            dtSec?: number;
            renderFrame?: boolean;
          }) => {
            endPose: SpatialCameraPose;
            feetY: number;
            groundHit: boolean;
            groundSurfaceLabel: string;
            isColliding: boolean;
            contactLabels: string[];
            hitWalkableBoundary: boolean;
            minFeetY: number;
            maxFeetY: number;
          };
          placeAt: (
            pos: [number, number, number],
            yawDeg?: number,
            pitchDeg?: number,
            renderFrame?: boolean,
          ) => void;
          setAtmosphere: (mode: V74AtmosphereMode) => void;
          setLoopFrozen: (frozen: boolean) => void;
        };
      };

      w.__V74_TEMPLE_DEBUG__ = {
        getSnapshot: () => {
          const p = poseRef.current;
          const rep = collisionReportRef.current ?? initReport;
          const fy = rep.feetPosition[1];
          const zn = findV74ZoneForPoint(p.x, fy, p.z);
          const nb = findNearestBuildingAtPoint(p.x, fy, p.z);
          return {
            pose: { ...p },
            feetY: fy,
            groundHit: rep.ground.raycastHit,
            groundSurfaceLabel: rep.ground.surfaceLabel,
            zoneId: zn.id,
            zoneName: zn.name,
            nearestBuildingId: nb ? nb.building.id : null,
            isInsideBuilding: Boolean(nb?.isInside),
            isColliding: rep.isColliding,
            contactLabels: rep.contacts.map((c) => c.label),
            hitWalkableBoundary: rep.hitWalkableBoundary,
            stats: builtScene.stats,
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            isSoftwareGl: caps.isSoftwareGl,
            measuredFps,
            measuredCpuRenderMs: measuredCpuMs,
          };
        },
        walkSteps: ({
          forward = 1,
          right = 0,
          sprint = false,
          yawDeg,
          pitchDeg,
          steps,
          dtSec = 0.05,
          renderFrame = true,
        }) => {
          if (typeof yawDeg === "number") {
            poseRef.current.yawDeg = yawDeg;
            targetLookRef.current.yawDeg = yawDeg;
          }
          if (typeof pitchDeg === "number") {
            poseRef.current.pitchDeg = pitchDeg;
            targetLookRef.current.pitchDeg = pitchDeg;
          }
          let minFeetY = Infinity;
          let maxFeetY = -Infinity;
          let lastRep = collisionReportRef.current ?? initReport;
          for (let i = 0; i < steps; i++) {
            const stepRes = stepSpatialNavigation({
              current: poseRef.current,
              input: { forward, right, up: 0, sprint },
              dtSec,
              speedMetersPerSec: speedRef.current,
              collisionSystem,
              verticalTrimOffset: 0,
            });
            poseRef.current = stepRes.pose;
            lastRep = stepRes.collisionReport;
            collisionReportRef.current = lastRep;
            minFeetY = Math.min(minFeetY, lastRep.feetPosition[1]);
            maxFeetY = Math.max(maxFeetY, lastRep.feetPosition[1]);
          }
          if (renderFrame) {
            camera.position.set(poseRef.current.x, poseRef.current.y, poseRef.current.z);
            _euler.set(
              THREE.MathUtils.degToRad(poseRef.current.pitchDeg),
              THREE.MathUtils.degToRad(poseRef.current.yawDeg),
              0,
              "YXZ",
            );
            camera.quaternion.setFromEuler(_euler);
            builtScene.updateFrame(0, camera, lodRef.current);
            renderer.render(builtScene.scene, camera);
            emitMetrics();
          }
          return {
            endPose: { ...poseRef.current },
            feetY: lastRep.feetPosition[1],
            groundHit: lastRep.ground.raycastHit,
            groundSurfaceLabel: lastRep.ground.surfaceLabel,
            isColliding: lastRep.isColliding,
            contactLabels: lastRep.contacts.map((c) => c.label),
            hitWalkableBoundary: lastRep.hitWalkableBoundary,
            minFeetY,
            maxFeetY,
          };
        },
        placeAt: (pos, yawDeg = 0, pitchDeg = -2, renderFrame = false) => {
          applyJump(pos, yawDeg, pitchDeg);
          if (renderFrame) {
            camera.position.set(poseRef.current.x, poseRef.current.y, poseRef.current.z);
            _euler.set(
              THREE.MathUtils.degToRad(poseRef.current.pitchDeg),
              THREE.MathUtils.degToRad(poseRef.current.yawDeg),
              0,
              "YXZ",
            );
            camera.quaternion.setFromEuler(_euler);
            builtScene.updateFrame(0, camera, lodRef.current);
            renderer.render(builtScene.scene, camera);
            emitMetrics();
          }
        },
        setAtmosphere: (mode) => {
          builtScene.setAtmosphereMode(mode);
          renderer.render(builtScene.scene, camera);
        },
        setLoopFrozen: (frozen) => {
          debugLoopFrozen = frozen;
        },
      };

      // Initial warm render & ready transition
      camera.position.set(poseRef.current.x, poseRef.current.y, poseRef.current.z);
      _euler.set(
        THREE.MathUtils.degToRad(poseRef.current.pitchDeg),
        THREE.MathUtils.degToRad(poseRef.current.yawDeg),
        0,
        "YXZ",
      );
      camera.quaternion.setFromEuler(_euler);
      builtScene.updateFrame(0, camera, lodRef.current);
      renderer.render(builtScene.scene, camera);
      emitMetrics();
      callbacksRef.current.onStatusChange({ state: "ready" });

      afterDraw(tick);

      return () => {
        disposed = true;
        delete w.__V74_TEMPLE_DEBUG__;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObs.disconnect();
        controller.dispose();
        debugLayer.dispose();
        builtScene.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }
        rendererRef.current = null;
        builtSceneRef.current = null;
        collisionSystemRef.current = null;
        collisionDebugRef.current = null;
        controllerRef.current = null;
      };
    }, []);

    return <div ref={mountRef} className="h-full w-full touch-none select-none" />;
  },
);
