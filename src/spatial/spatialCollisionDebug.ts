import * as THREE from "three";
import type {
  CollisionProxy,
  CollisionProxyCategory,
  SpatialSceneCollisionConfig,
} from "@/spatial/spatialCollisionConfig";
import type { CollisionStepReport } from "@/spatial/spatialCollisionSystem";
import { SpatialWalkableArea } from "@/spatial/spatialWalkableArea";

export type SpatialCollisionDebugHandle = {
  group: THREE.Group;
  setEnabled: (enabled: boolean) => void;
  syncProxies: (proxies: CollisionProxy[]) => void;
  updateFromReport: (report: CollisionStepReport) => void;
  dispose: () => void;
};

function colorForCategory(category: CollisionProxyCategory): number {
  switch (category) {
    case "wall":
    case "exterior-wall":
    case "closed-boundary":
      return 0xe8735a; // 砖红壁垒
    case "building":
    case "hall-solid":
      return 0xd99b52; // 殿堂实体
    case "pillar":
      return 0xf2c166; // 殿柱金
    case "step":
      return 0x5dd3b3; // 石阶青
    case "obstacle":
    default:
      return 0xd8a86a; // 器物障碍
  }
}

function buildCapsuleWireframe(
  radius: number,
  height: number,
  color: number,
): {
  mesh: THREE.LineSegments;
  material: THREE.LineBasicMaterial;
} {
  const segLen = Math.max(0.05, height - radius * 2);
  const geo = new THREE.CapsuleGeometry(radius, segLen, 4, 14);
  const edges = new THREE.EdgesGeometry(geo);
  geo.dispose();
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    depthTest: true,
  });
  const mesh = new THREE.LineSegments(edges, material);
  return { mesh, material };
}

function buildProxyVisual(proxy: CollisionProxy): {
  object: THREE.Object3D;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const color = colorForCategory(proxy.category);
  const holder = new THREE.Group();
  holder.name = `debug-proxy-${proxy.id}`;

  const lineMat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9,
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(lineMat, fillMat);

  if (proxy.kind === "box") {
    const geo = new THREE.BoxGeometry(
      proxy.size[0],
      proxy.size[1],
      proxy.size[2],
    );
    const edges = new THREE.EdgesGeometry(geo);
    const fill = new THREE.Mesh(geo, fillMat);
    const wire = new THREE.LineSegments(edges, lineMat);
    holder.add(fill, wire);
    holder.position.set(proxy.center[0], proxy.center[1], proxy.center[2]);
    holder.rotation.y = THREE.MathUtils.degToRad(proxy.rotationYDeg ?? 0);
    disposables.push(geo, edges);
  } else if (proxy.kind === "cylinder") {
    const h = Math.max(0.05, proxy.maxY - proxy.minY);
    const geo = new THREE.CylinderGeometry(
      proxy.radius,
      proxy.radius,
      h,
      20,
      1,
      false,
    );
    const edges = new THREE.EdgesGeometry(geo, 16);
    const fill = new THREE.Mesh(geo, fillMat);
    const wire = new THREE.LineSegments(edges, lineMat);
    holder.add(fill, wire);
    holder.position.set(
      proxy.center[0],
      proxy.minY + h * 0.5,
      proxy.center[1],
    );
    disposables.push(geo, edges);
  } else if (proxy.kind === "capsule") {
    const start = new THREE.Vector3(...proxy.start);
    const end = new THREE.Vector3(...proxy.end);
    const diff = new THREE.Vector3().subVectors(end, start);
    const segLen = Math.max(0.02, diff.length());
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const geo = new THREE.CapsuleGeometry(proxy.radius, segLen, 4, 14);
    const edges = new THREE.EdgesGeometry(geo);
    const fill = new THREE.Mesh(geo, fillMat);
    const wire = new THREE.LineSegments(edges, lineMat);
    holder.add(fill, wire);
    holder.position.copy(mid);
    if (diff.lengthSq() > 1e-6) {
      const up = new THREE.Vector3(0, 1, 0);
      holder.quaternion.setFromUnitVectors(up, diff.clone().normalize());
    }
    disposables.push(geo, edges);
  } else if (proxy.kind === "plane") {
    const w = (proxy.halfWidth ?? 1.5) * 2;
    const h = (proxy.halfHeight ?? 1.2) * 2;
    const geo = new THREE.PlaneGeometry(w, h);
    const edges = new THREE.EdgesGeometry(geo);
    const fill = new THREE.Mesh(geo, fillMat);
    const wire = new THREE.LineSegments(edges, lineMat);
    holder.add(fill, wire);
    holder.position.set(...proxy.point);
    const normal = new THREE.Vector3(...proxy.normal).normalize();
    holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    disposables.push(geo, edges);
  }

  return { object: holder, disposables };
}

/**
 * 碰撞调试可视化层（SpatialCollisionDebug）：
 * - 正常漫游模式下完全关闭隐藏且零额外更新开销
 * - 调试模式开启后渲染：行走胶囊体、墙体/柱体/障碍物代理边界、可走区域及空间边界、地面检测点、运动向量与碰撞法线
 */
export function createSpatialCollisionDebugLayer(
  config: SpatialSceneCollisionConfig,
): SpatialCollisionDebugHandle {
  const group = new THREE.Group();
  group.name = "spatial-collision-debug-layer";
  group.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];
  let proxyDisposables: Array<{ dispose: () => void }> = [];
  let enabled = false;

  // 1. Dynamic Collision Proxies Group
  const proxyGroup = new THREE.Group();
  proxyGroup.name = "spatial-collision-debug-proxies";
  group.add(proxyGroup);

  const syncProxies = (proxies: CollisionProxy[]) => {
    while (proxyGroup.children.length > 0) {
      proxyGroup.remove(proxyGroup.children[0]);
    }
    for (const d of proxyDisposables) {
      d.dispose();
    }
    proxyDisposables = [];

    for (const proxy of proxies) {
      const built = buildProxyVisual(proxy);
      proxyGroup.add(built.object);
      proxyDisposables.push(...built.disposables);
    }
  };

  syncProxies(config.proxies);

  // 2. Walkable Area & Spatial Bounds
  const walkableArea = new SpatialWalkableArea(config.walkableArea);
  const boundarySegments = walkableArea.getBoundarySegments();
  const baseGroundY = config.ground.baseGroundY;

  for (const seg of boundarySegments) {
    if (seg.points.length < 2) continue;
    const isOuter = seg.kind === "outer-bounds";
    const pts: THREE.Vector3[] = [];
    const y = baseGroundY + (isOuter ? 0.02 : 0.035);
    for (const [px, pz] of seg.points) {
      pts.push(new THREE.Vector3(px, y, pz));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: isOuter ? 0x67b8de : 0x72d59b,
      transparent: true,
      opacity: isOuter ? 0.8 : 0.9,
    });
    const loop = new THREE.LineLoop(geo, mat);
    group.add(loop);
    disposables.push(geo, mat);
  }

  // 3. Walker Capsule Wireframe + Ground Ring + Movement & Normal Vectors
  const walkerWire = buildCapsuleWireframe(
    config.walker.radius,
    config.walker.height,
    0x5fe3d0,
  );
  group.add(walkerWire.mesh);
  disposables.push(walkerWire.mesh.geometry, walkerWire.material);

  const groundRingGeo = new THREE.RingGeometry(
    Math.max(0.05, config.walker.radius * 0.85),
    config.walker.radius * 1.05,
    24,
  );
  groundRingGeo.rotateX(-Math.PI / 2);
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0x72d59b,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(groundRingGeo, groundRingMat);
  group.add(groundRing);
  disposables.push(groundRingGeo, groundRingMat);

  const moveLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]);
  const moveLineMat = new THREE.LineBasicMaterial({ color: 0xf4e285 });
  const moveLine = new THREE.Line(moveLineGeo, moveLineMat);
  group.add(moveLine);
  disposables.push(moveLineGeo, moveLineMat);

  const normalLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]);
  const normalLineMat = new THREE.LineBasicMaterial({ color: 0xff6b6b });
  const normalLine = new THREE.Line(normalLineGeo, normalLineMat);
  group.add(normalLine);
  disposables.push(normalLineGeo, normalLineMat);

  const updateFromReport = (report: CollisionStepReport) => {
    if (!enabled) return;

    const [fx, fy, fz] = report.feetPosition;
    const capCenterY = fy + config.walker.height * 0.5;
    walkerWire.mesh.position.set(fx, capCenterY, fz);
    walkerWire.material.color.setHex(
      report.isColliding ? 0xff7b6b : 0x5fe3d0,
    );

    groundRing.position.set(fx, report.ground.groundY + 0.015, fz);
    groundRingMat.color.setHex(
      report.ground.isFallSafe ? 0x72d59b : 0xff5a5a,
    );

    // Intended horizontal move direction vector
    const [ix, , iz] = report.intendedMoveVec;
    const iLen = Math.hypot(ix, iz);
    if (iLen > 1e-5) {
      const scale = 0.65 / iLen;
      const posAttr = moveLineGeo.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      posAttr.setXYZ(0, fx, fy + 0.25, fz);
      posAttr.setXYZ(1, fx + ix * scale, fy + 0.25, fz + iz * scale);
      posAttr.needsUpdate = true;
      moveLine.visible = true;
    } else {
      moveLine.visible = false;
    }

    // Active collision contact normal vector
    if (report.primaryNormal) {
      const [nx, ny, nz] = report.primaryNormal;
      const posAttr = normalLineGeo.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      posAttr.setXYZ(0, fx, fy + 0.45, fz);
      posAttr.setXYZ(1, fx + nx * 0.65, fy + 0.45 + ny * 0.65, fz + nz * 0.65);
      posAttr.needsUpdate = true;
      normalLine.visible = true;
    } else {
      normalLine.visible = false;
    }
  };

  return {
    group,
    setEnabled: (next: boolean) => {
      enabled = next;
      group.visible = next;
    },
    syncProxies,
    updateFromReport,
    dispose: () => {
      for (const d of proxyDisposables) {
        d.dispose();
      }
      proxyDisposables = [];
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
