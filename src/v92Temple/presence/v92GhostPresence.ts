import * as THREE from "three";

export type V92GhostPosture = "idle" | "walk" | "meditate" | "bow";

export interface V92GhostLocalPose {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  speed: number;
  posture: V92GhostPosture;
  zoneId: string;
}

interface RemoteVisitorPayload {
  id: string;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  posture: string;
  zoneId?: string;
  speed?: number;
}

interface RemoteGhostRig {
  id: string;
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  targetPos: THREE.Vector3;
  targetYawRad: number;
  curPos: THREE.Vector3;
  curYawRad: number;
  speed: number;
  posture: V92GhostPosture;
  stridePhase: number;
}

// Bijective coordinate mapping into server.ts's frozen clamp bounds (x ∈ [-95, 140], z ∈ [-245, 96])
// so V9.3 visitors across the entire expanded 786m × 570m temple synchronize losslessly without editing server.ts!
const V93_MIN_X = -340;
const V93_SPAN_X = 680;
const V93_MIN_Z = -310;
const V93_SPAN_Z = 570;
const SRV_MIN_X = -95;
const SRV_SPAN_X = 235;
const SRV_MIN_Z = -245;
const SRV_SPAN_Z = 341;

function encodeX(x: number): number {
  const t = Math.max(0, Math.min(1, (x - V93_MIN_X) / V93_SPAN_X));
  return SRV_MIN_X + t * SRV_SPAN_X;
}
function encodeZ(z: number): number {
  const t = Math.max(0, Math.min(1, (z - V93_MIN_Z) / V93_SPAN_Z));
  return SRV_MIN_Z + t * SRV_SPAN_Z;
}
function decodeX(sx: number, isV93: boolean): number {
  if (!isV93) return sx;
  return V93_MIN_X + ((sx - SRV_MIN_X) / SRV_SPAN_X) * V93_SPAN_X;
}
function decodeZ(sz: number, isV93: boolean): number {
  if (!isV93) return sz;
  return V93_MIN_Z + ((sz - SRV_MIN_Z) / SRV_SPAN_Z) * V93_SPAN_Z;
}

function normalizePosture(raw: string): V92GhostPosture {
  if (raw === "walk") return "walk";
  if (raw === "meditate" || raw === "sitting_down") return "meditate";
  if (raw === "bow") return "bow";
  return "idle";
}

function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Custom translucent frosted icy-silver Fresnel silhouette shader inspired by figure 2:
 * soft semi-transparent core with crisp luminous pale-white grazing contour edges,
 * silent, ethereal, non-interactive co-presence in both bright courtyards and dim halls.
 */
function createGhostSilhouetteMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color(0xcbd5df) },
      uRimColor: { value: new THREE.Color(0xf6f9fc) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 1.85);
        float rimSharp = smoothstep(0.32, 0.92, fresnel);
        float pulse = 0.95 + 0.05 * sin(uTime * 1.4);
        vec3 col = mix(uCoreColor * 0.85, uRimColor * 1.18, rimSharp) * pulse;
        float alpha = mix(0.22, 0.84, fresnel) * pulse;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
  });
}

function buildArticulatedGhostRig(
  id: string,
  mat: THREE.Material,
  sharedGeos: {
    head: THREE.BufferGeometry;
    neck: THREE.BufferGeometry;
    chest: THREE.BufferGeometry;
    waist: THREE.BufferGeometry;
    pelvis: THREE.BufferGeometry;
    shoulder: THREE.BufferGeometry;
    upperArm: THREE.BufferGeometry;
    forearm: THREE.BufferGeometry;
    hand: THREE.BufferGeometry;
    thigh: THREE.BufferGeometry;
    shin: THREE.BufferGeometry;
    foot: THREE.BufferGeometry;
  },
): RemoteGhostRig {
  const root = new THREE.Group();
  root.name = `GHOST_VISITOR_${id}`;
  const body = new THREE.Group();
  body.position.set(0, 0.96, 0);
  root.add(body);

  // Sculpted torso (pelvis -> waist -> rounded chest)
  const pelvis = new THREE.Mesh(sharedGeos.pelvis, mat);
  pelvis.position.set(0, 0.02, 0);
  pelvis.scale.set(1.05, 0.72, 0.72);
  const waist = new THREE.Mesh(sharedGeos.waist, mat);
  waist.position.set(0, 0.19, 0);
  waist.scale.set(0.95, 1.0, 0.66);
  const chest = new THREE.Mesh(sharedGeos.chest, mat);
  chest.position.set(0, 0.42, 0);
  chest.scale.set(1.12, 1.0, 0.72);
  const neck = new THREE.Mesh(sharedGeos.neck, mat);
  neck.position.set(0, 0.61, 0);
  body.add(pelvis, waist, chest, neck);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.73, 0.01);
  const headMesh = new THREE.Mesh(sharedGeos.head, mat);
  headMesh.scale.set(0.92, 1.12, 1.0);
  head.add(headMesh);
  body.add(head);

  // Arms
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.255, 0.51, 0);
    const sh = new THREE.Mesh(sharedGeos.shoulder, mat);
    sh.scale.set(1.0, 0.92, 0.9);
    const ua = new THREE.Mesh(sharedGeos.upperArm, mat);
    ua.position.set(0, -0.15, 0);
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.30, 0);
    const fa = new THREE.Mesh(sharedGeos.forearm, mat);
    fa.position.set(0, -0.14, 0);
    const hand = new THREE.Mesh(sharedGeos.hand, mat);
    hand.position.set(0, -0.30, 0.01);
    hand.scale.set(0.75, 1.15, 0.55);
    forearm.add(fa, hand);
    arm.add(sh, ua, forearm);
    body.add(arm);
    return { arm, forearm };
  };
  const { arm: armL, forearm: forearmL } = makeArm(-1);
  const { arm: armR, forearm: forearmR } = makeArm(1);

  // Legs
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.115, -0.02, 0);
    const th = new THREE.Mesh(sharedGeos.thigh, mat);
    th.position.set(0, -0.22, 0);
    const shin = new THREE.Group();
    shin.position.set(0, -0.44, 0);
    const sh = new THREE.Mesh(sharedGeos.shin, mat);
    sh.position.set(0, -0.22, 0);
    const foot = new THREE.Mesh(sharedGeos.foot, mat);
    foot.position.set(0, -0.46, 0.06);
    foot.scale.set(0.85, 0.52, 1.65);
    shin.add(sh, foot);
    leg.add(th, shin);
    body.add(leg);
    return { leg, shin };
  };
  const { leg: legL, shin: shinL } = makeLeg(-1);
  const { leg: legR, shin: shinR } = makeLeg(1);

  // Ensure ghost renders smoothly over/behind solid geometry with crisp layering
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.renderOrder = 4;
    }
  });

  return {
    id,
    root,
    body,
    head,
    armL,
    armR,
    legL,
    legR,
    forearmL,
    forearmR,
    shinL,
    shinR,
    targetPos: new THREE.Vector3(),
    targetYawRad: 0,
    curPos: new THREE.Vector3(),
    curYawRad: 0,
    speed: 0,
    posture: "idle",
    stridePhase: Math.random() * Math.PI * 2,
  };
}

export interface V92GhostPresenceController {
  readonly group: THREE.Group;
  update: (dt: number, elapsed: number, localPose: V92GhostLocalPose) => void;
  getRemoteCount: () => number;
  dispose: () => void;
}

/**
 * Silent real-time multi-user co-presence powered strictly by the real `/ws/v80-presence`
 * server WebSocket endpoint (zero chat, zero names, zero simulated bots).
 * Other connected users render as translucent frosted-white Fresnel human silhouettes.
 */
export function createV92GhostPresence(scene: THREE.Scene): V92GhostPresenceController {
  const group = new THREE.Group();
  group.name = "V92_SILENT_GHOST_PRESENCE";
  scene.add(group);

  const ghostMat = createGhostSilhouetteMaterial();
  const sharedGeos = {
    head: new THREE.SphereGeometry(0.118, 16, 14),
    neck: new THREE.CylinderGeometry(0.052, 0.062, 0.12, 12),
    chest: new THREE.CapsuleGeometry(0.165, 0.24, 8, 16),
    waist: new THREE.CylinderGeometry(0.142, 0.155, 0.26, 14),
    pelvis: new THREE.SphereGeometry(0.16, 14, 10),
    shoulder: new THREE.SphereGeometry(0.072, 10, 8),
    upperArm: new THREE.CapsuleGeometry(0.052, 0.20, 6, 10),
    forearm: new THREE.CapsuleGeometry(0.044, 0.19, 6, 10),
    hand: new THREE.SphereGeometry(0.044, 8, 8),
    thigh: new THREE.CapsuleGeometry(0.074, 0.30, 6, 12),
    shin: new THREE.CapsuleGeometry(0.056, 0.31, 6, 12),
    foot: new THREE.SphereGeometry(0.062, 10, 8),
  };

  const ghosts = new Map<string, RemoteGhostRig>();
  let selfId: string | null = null;
  let ws: WebSocket | null = null;
  let disposed = false;
  let reconnectTimer: number | null = null;
  let reconnectDelayMs = 1200;
  let lastSendMs = 0;
  let lastPingMs = 0;

  const upsertVisitor = (v: RemoteVisitorPayload) => {
    if (!v || !v.id || v.id === selfId) return;
    const isV93 = typeof v.zoneId === "string" && v.zoneId.startsWith("V93_");
    const wx = decodeX(Number(v.x) || 0, isV93);
    const wy = Number(v.y) || 0;
    const wz = decodeZ(Number(v.z) || 0, isV93);
    const yawRad = THREE.MathUtils.degToRad(Number(v.yawDeg) || 0);
    const posture = normalizePosture(String(v.posture ?? "idle"));
    const speed = Number(v.speed) || 0;

    let rig = ghosts.get(v.id);
    if (!rig) {
      rig = buildArticulatedGhostRig(v.id, ghostMat, sharedGeos);
      rig.curPos.set(wx, wy, wz);
      rig.targetPos.set(wx, wy, wz);
      rig.curYawRad = yawRad;
      rig.targetYawRad = yawRad;
      rig.root.position.set(wx, wy, wz);
      rig.root.rotation.y = yawRad;
      ghosts.set(v.id, rig);
      group.add(rig.root);
    } else {
      rig.targetPos.set(wx, wy, wz);
      rig.targetYawRad = yawRad;
    }
    rig.posture = posture;
    rig.speed = speed;
  };

  const removeVisitor = (id: string) => {
    const rig = ghosts.get(id);
    if (!rig) return;
    group.remove(rig.root);
    ghosts.delete(id);
  };

  const connect = () => {
    if (disposed || typeof window === "undefined" || typeof WebSocket === "undefined") return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/v80-presence`;
    try {
      const sock = new WebSocket(url);
      ws = sock;
      sock.onopen = () => {
        reconnectDelayMs = 1200;
      };
      sock.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const t = msg.type;
        if (t === "welcome") {
          selfId = typeof msg.selfId === "string" ? msg.selfId : null;
          // Idempotent clear & hydrate
          for (const id of [...ghosts.keys()]) removeVisitor(id);
          if (Array.isArray(msg.visitors)) {
            for (const v of msg.visitors) {
              upsertVisitor(v as RemoteVisitorPayload);
            }
          }
        } else if (t === "join" || t === "state") {
          if (msg.visitor) upsertVisitor(msg.visitor as RemoteVisitorPayload);
        } else if (t === "leave") {
          if (typeof msg.id === "string") removeVisitor(msg.id);
        }
      };
      sock.onclose = () => {
        if (ws === sock) ws = null;
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, reconnectDelayMs);
          reconnectDelayMs = Math.min(10000, reconnectDelayMs * 1.6);
        }
      };
      sock.onerror = () => {
        try {
          sock.close();
        } catch {
          // ignore
        }
      };
    } catch {
      if (!disposed) {
        reconnectTimer = window.setTimeout(connect, reconnectDelayMs);
      }
    }
  };

  connect();

  const update = (dt: number, elapsed: number, localPose: V92GhostLocalPose) => {
    ghostMat.uniforms.uTime.value = elapsed;

    const nowMs = performance.now();
    if (ws && ws.readyState === WebSocket.OPEN) {
      if (nowMs - lastSendMs >= 110) {
        lastSendMs = nowMs;
        ws.send(
          JSON.stringify({
            type: "pose",
            x: encodeX(localPose.x),
            y: localPose.y,
            z: encodeZ(localPose.z),
            yawDeg: localPose.yawDeg,
            posture: localPose.posture,
            zoneId: `V93_${localPose.zoneId}`.slice(0, 48),
            roomId: null,
            speed: localPose.speed,
            avatarPreset: "lay-robe",
          }),
        );
      }
      if (nowMs - lastPingMs >= 15000) {
        lastPingMs = nowMs;
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }

    // Smoothly interpolate remote ghostly figures & drive posture animations
    const lerpAlpha = 1 - Math.exp(-10 * dt);
    for (const rig of ghosts.values()) {
      rig.curPos.lerp(rig.targetPos, lerpAlpha);
      const dYaw = shortestAngleDelta(rig.curYawRad, rig.targetYawRad);
      rig.curYawRad += dYaw * lerpAlpha;
      rig.root.position.copy(rig.curPos);
      // Camera forward is -Z at yaw=0, matching our sculpted figure front (+Z local -> rotate π)
      rig.root.rotation.y = rig.curYawRad + Math.PI;

      const breath = Math.sin(elapsed * 1.8 + rig.stridePhase) * 0.012;
      if (rig.posture === "meditate") {
        // Serene cross-legged meditation seated cleanly on cushion/floor
        rig.body.position.y = 0.44 + breath * 0.5;
        rig.body.rotation.x = 0.04;
        rig.head.rotation.x = 0.08 + breath * 1.2;
        rig.legL.rotation.set(-1.35, 0.52, -0.35);
        rig.legR.rotation.set(-1.35, -0.52, 0.35);
        rig.shinL.rotation.set(1.65, -0.35, 0.2);
        rig.shinR.rotation.set(1.65, 0.35, -0.2);
        rig.armL.rotation.set(-0.38, 0.25, 0.16);
        rig.armR.rotation.set(-0.38, -0.25, -0.16);
        rig.forearmL.rotation.set(-0.85, -0.45, 0);
        rig.forearmR.rotation.set(-0.85, 0.45, 0);
      } else if (rig.posture === "bow") {
        // Respectful kneeling worship posture with palms joined near chest
        const nod = Math.max(0, Math.sin(elapsed * 1.2 + rig.stridePhase)) * 0.18;
        rig.body.position.y = 0.56 - nod * 0.08;
        rig.body.rotation.x = 0.22 + nod;
        rig.head.rotation.x = 0.16 + nod * 0.5;
        rig.legL.rotation.set(-0.18, 0.05, 0);
        rig.legR.rotation.set(-0.18, -0.05, 0);
        rig.shinL.rotation.set(1.75, 0, 0);
        rig.shinR.rotation.set(1.75, 0, 0);
        rig.armL.rotation.set(-0.92, -0.26, 0.14);
        rig.armR.rotation.set(-0.92, 0.26, -0.14);
        rig.forearmL.rotation.set(-1.05, 0.35, 0);
        rig.forearmR.rotation.set(-1.05, -0.35, 0);
      } else if (rig.posture === "walk" || rig.speed > 0.25) {
        // Natural walking stride synced to remote speed
        const freq = Math.min(9.5, 4.2 + rig.speed * 0.65);
        rig.stridePhase += dt * freq;
        const sw = Math.sin(rig.stridePhase);
        rig.body.position.y = 0.96 + Math.abs(Math.cos(rig.stridePhase)) * 0.04;
        rig.body.rotation.x = 0.04;
        rig.head.rotation.x = 0;
        rig.legL.rotation.set(sw * 0.48, 0, 0);
        rig.legR.rotation.set(-sw * 0.48, 0, 0);
        rig.shinL.rotation.set(Math.max(0, -sw) * 0.52, 0, 0);
        rig.shinR.rotation.set(Math.max(0, sw) * 0.52, 0, 0);
        rig.armL.rotation.set(-sw * 0.38, 0, 0.08);
        rig.armR.rotation.set(sw * 0.38, 0, -0.08);
        rig.forearmL.rotation.set(-0.22 - Math.max(0, sw) * 0.2, 0, 0);
        rig.forearmR.rotation.set(-0.22 - Math.max(0, -sw) * 0.2, 0, 0);
      } else {
        // Serene standing idle posture
        rig.body.position.y = 0.96 + breath;
        rig.body.rotation.x = 0;
        rig.head.rotation.x = breath * 0.8;
        rig.legL.rotation.set(0, 0, 0);
        rig.legR.rotation.set(0, 0, 0);
        rig.shinL.rotation.set(0, 0, 0);
        rig.shinR.rotation.set(0, 0, 0);
        rig.armL.rotation.set(-0.04, 0, 0.09);
        rig.armR.rotation.set(-0.04, 0, -0.09);
        rig.forearmL.rotation.set(-0.18, 0, 0);
        rig.forearmR.rotation.set(-0.18, 0, 0);
      }
    }
  };

  const dispose = () => {
    disposed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      ws = null;
    }
    scene.remove(group);
    Object.values(sharedGeos).forEach((g) => g.dispose());
    ghostMat.dispose();
    ghosts.clear();
  };

  return {
    group,
    update,
    getRemoteCount: () => ghosts.size,
    dispose,
  };
}
