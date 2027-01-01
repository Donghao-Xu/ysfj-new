import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92CollisionBox } from "./v92WorldTypes";

export interface V92DoorSpec {
  id: string;
  buildingId: string;
  label: string;
  /** World-space doorway center at sill (bottom of door) */
  worldCenter: [number, number, number];
  /** Building local rotation around Y (degrees), where +Z is doorway outward face */
  rotYDeg: number;
  widthM: number;
  heightM: number;
  thicknessM?: number;
  initialOpen?: boolean;
  /** Swing inward into building (-1) or outward (+1). Default inward (-1). */
  swingDir?: 1 | -1;
  /** Bi-fold accordion 4-leaf door (folds compactly back against inner wall pier when open). */
  bifold?: boolean;
  /** True 6-panel carved lattice door (`六联门`): 3 identical equal-width leaves per side (outer 1 frames jamb, inner 2 fold cleanly inward accordion-style). */
  sixPanel?: boolean;
  /** True 8-panel grand lattice door (`八联门`): 4 identical equal-width leaves per side (outer 1 frames jamb, inner 3 fold flat tight behind jamb leaf). */
  eightPanel?: boolean;
  /** Tight inward accordion fold (88° / -168°) for continuous connected multi-bay door screens so leaves never clip adjacent bays. */
  bifoldTight?: boolean;
  /** Ultra-flat accordion fold (168°/-168° for 6-panel, 171°/-171°/+171° for 8-panel) so inner leaves tuck flat behind outer jamb leaves with minimal inward projection. */
  flatFold?: boolean;
  /** Architectural hierarchy door style: grand studded, carved vermilion diamond-flower lattice (`朱红雕花菱纹隔扇门`), imperial blue hexagonal lattice (`石青六角菱花隔扇门`), traditional framed lattice (`隔扇门`), crimson palace lattice (`红漆格扇门`), or lighter wood panel. */
  style?: "grand" | "carved-lattice" | "imperial-blue-lattice" | "lattice" | "palace-lattice" | "panel";
}

export interface V92DoorState {
  spec: V92DoorSpec;
  isOpen: boolean;
  /** 0 = closed, 1 = fully swung open */
  openAmount: number;
  leftPivot: THREE.Group;
  rightPivot: THREE.Group;
  leftFoldPivot?: THREE.Group;
  rightFoldPivot?: THREE.Group;
  leftFold2Pivot?: THREE.Group;
  rightFold2Pivot?: THREE.Group;
  leftFold3Pivot?: THREE.Group;
  rightFold3Pivot?: THREE.Group;
  leftCollider: V92CollisionBox;
  rightCollider: V92CollisionBox;
  /** World-space doorway normal (+Z rotated by rotYDeg) */
  normalX: number;
  normalZ: number;
}

export interface V92NearbyDoor {
  door: V92DoorState;
  distanceM: number;
}

export interface V92DoorSystem {
  group: THREE.Group;
  doors: V92DoorState[];
  colliders: V92CollisionBox[];
  findNearest: (x: number, y: number, z: number, maxDistM?: number) => V92NearbyDoor | null;
  toggleDoor: (doorId: string) => { ok: boolean; isOpen: boolean; label: string };
  setDoorOpen: (doorId: string, open: boolean) => boolean;
  openAll: (open: boolean) => void;
  update: (dt: number) => void;
  isAnimating: () => boolean;
  dispose: () => void;
}

const MAX_SWING_RAD = THREE.MathUtils.degToRad(86);

function computeLeafCollider(
  out: V92CollisionBox,
  hingeX: number,
  hingeZ: number,
  baseY: number,
  heightM: number,
  leafW: number,
  leafThick: number,
  worldAngleRad: number,
) {
  // Leaf extends along local +X from 0..leafW in hinge space, thickness along local Z
  const c = Math.cos(worldAngleRad);
  const s = Math.sin(worldAngleRad);
  const ht = leafThick * 0.5 + 0.02;
  const corners: Array<[number, number]> = [
    [0, -ht],
    [leafW, -ht],
    [0, ht],
    [leafW, ht],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lx, lz] of corners) {
    const wx = hingeX + lx * c + lz * s;
    const wz = hingeZ - lx * s + lz * c;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  out.minX = minX;
  out.maxX = maxX;
  out.minZ = minZ;
  out.maxZ = maxZ;
  out.minY = baseY;
  out.maxY = baseY + heightM;
}

/**
 * Syncs both hinged leaf pivots AND their live collision boxes for exact door physics:
 * - Closed (openAmount = 0): solid colliders span the entire doorway opening.
 * - Open   (openAmount = 1): normal doors swing 86° flush against inner jambs;
 *   bi-fold grand hall doors fold compactly flush against the interior wall piers,
 *   leaving the full clear width & panoramic nave sightline completely unobstructed.
 */
function applyDoorTransform(door: V92DoorState) {
  const { spec, openAmount, leftPivot, rightPivot, leftFoldPivot, rightFoldPivot, leftFold2Pivot, rightFold2Pivot, leftFold3Pivot, rightFold3Pivot, leftCollider, rightCollider } = door;
  const rad = THREE.MathUtils.degToRad(spec.rotYDeg);
  const leafW = spec.widthM * 0.5 - 0.002;
  const thick = spec.thicknessM ?? 0.1;
  const swingDir = spec.swingDir ?? -1; // default: swing inward into room (-Z local)

  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const [cx, cy, cz] = spec.worldCenter;
  const halfW = spec.widthM * 0.5;
  const leftHingeX = cx - halfW * c;
  const leftHingeZ = cz + halfW * s;
  const rightHingeX = cx + halfW * c;
  const rightHingeZ = cz - halfW * s;

  if (spec.eightPanel && leftFoldPivot && rightFoldPivot && leftFold2Pivot && rightFold2Pivot && leftFold3Pivot && rightFold3Pivot) {
    // True 8-panel hinged accordion door (`八联门`):
    // Closed (0): [L1][L2][L3][L4] | [R4][R3][R2][R1] — 8 equal-width leaves flush edge-to-edge.
    // Open   (1): outer [L1]/[R1] frame jambs while inner trios fold razor-flat inward behind them (171°/-171°/+171°)!
    const panelW = (spec.widthM - 0.004) / 8;
    const fAng = spec.flatFold !== false ? 171 : 162;
    const fold1 = openAmount * THREE.MathUtils.degToRad(fAng);
    const fold2 = openAmount * THREE.MathUtils.degToRad(-fAng);
    const fold3 = openAmount * THREE.MathUtils.degToRad(fAng);

    const leftOuterAngle = 0;
    const rightOuterAngle = Math.PI;
    leftPivot.rotation.y = leftOuterAngle;
    rightPivot.rotation.y = rightOuterAngle;
    leftFoldPivot.rotation.y = swingDir < 0 ? fold1 : -fold1;
    rightFoldPivot.rotation.y = swingDir < 0 ? -fold1 : fold1;
    leftFold2Pivot.rotation.y = swingDir < 0 ? fold2 : -fold2;
    rightFold2Pivot.rotation.y = swingDir < 0 ? -fold2 : fold2;
    leftFold3Pivot.rotation.y = swingDir < 0 ? fold3 : -fold3;
    rightFold3Pivot.rotation.y = swingDir < 0 ? -fold3 : fold3;

    const computeEightPanelBox = (
      out: V92CollisionBox,
      hx: number,
      hz: number,
      outerAng: number,
      rel1: number,
      rel2: number,
      rel3: number,
    ) => {
      const oc = Math.cos(outerAng), os = Math.sin(outerAng);
      const p1x = hx + panelW * oc, p1z = hz - panelW * os;
      const c1 = Math.cos(outerAng + rel1), s1 = Math.sin(outerAng + rel1);
      const p2x = p1x + panelW * c1, p2z = p1z - panelW * s1;
      const c2 = Math.cos(outerAng + rel1 + rel2), s2 = Math.sin(outerAng + rel1 + rel2);
      const p3x = p2x + panelW * c2, p3z = p2z - panelW * s2;
      const c3 = Math.cos(outerAng + rel1 + rel2 + rel3), s3 = Math.sin(outerAng + rel1 + rel2 + rel3);
      const p4x = p3x + panelW * c3, p4z = p3z - panelW * s3;
      const pad = thick * 0.5 + 0.06;
      out.minX = Math.min(hx, p1x, p2x, p3x, p4x) - pad;
      out.maxX = Math.max(hx, p1x, p2x, p3x, p4x) + pad;
      out.minZ = Math.min(hz, p1z, p2z, p3z, p4z) - pad;
      out.maxZ = Math.max(hz, p1z, p2z, p3z, p4z) + pad;
      out.minY = cy;
      out.maxY = cy + spec.heightM;
    };
    computeEightPanelBox(leftCollider, leftHingeX, leftHingeZ, rad + leftOuterAngle, leftFoldPivot.rotation.y, leftFold2Pivot.rotation.y, leftFold3Pivot.rotation.y);
    computeEightPanelBox(rightCollider, rightHingeX, rightHingeZ, rad + rightOuterAngle, rightFoldPivot.rotation.y, rightFold2Pivot.rotation.y, rightFold3Pivot.rotation.y);
    return;
  }

  if (spec.sixPanel && leftFoldPivot && rightFoldPivot && leftFold2Pivot && rightFold2Pivot) {
    // True 6-panel hinged accordion door (`六联门`):
    // Closed (0): [L1][L2][L3] | [R3][R2][R1] — 6 identical equal-width leaves flush edge-to-edge.
    // Open   (1): outer [L1]/[R1] stay framing jambs while inner pairs [L2+L3] and [R2+R3] fold flat tight behind them!
    const panelW = (spec.widthM - 0.004) / 6;
    const useFlat = spec.flatFold !== false;
    const fold1 = openAmount * THREE.MathUtils.degToRad(useFlat ? 168 : 88);
    const fold2 = openAmount * THREE.MathUtils.degToRad(useFlat ? -168 : 152);

    const leftOuterAngle = 0;
    const rightOuterAngle = Math.PI;
    leftPivot.rotation.y = leftOuterAngle;
    rightPivot.rotation.y = rightOuterAngle;
    leftFoldPivot.rotation.y = swingDir < 0 ? fold1 : -fold1;
    rightFoldPivot.rotation.y = swingDir < 0 ? -fold1 : fold1;
    leftFold2Pivot.rotation.y = swingDir < 0 ? fold2 : -fold2;
    rightFold2Pivot.rotation.y = swingDir < 0 ? -fold2 : fold2;

    const computeSixPanelBox = (
      out: V92CollisionBox,
      hx: number,
      hz: number,
      outerAng: number,
      rel1: number,
      rel2: number,
    ) => {
      const oc = Math.cos(outerAng), os = Math.sin(outerAng);
      const p1x = hx + panelW * oc;
      const p1z = hz - panelW * os;
      const c1 = Math.cos(outerAng + rel1), s1 = Math.sin(outerAng + rel1);
      const p2x = p1x + panelW * c1;
      const p2z = p1z - panelW * s1;
      const c2 = Math.cos(outerAng + rel1 + rel2), s2 = Math.sin(outerAng + rel1 + rel2);
      const p3x = p2x + panelW * c2;
      const p3z = p2z - panelW * s2;
      const pad = thick * 0.5 + 0.06;
      out.minX = Math.min(hx, p1x, p2x, p3x) - pad;
      out.maxX = Math.max(hx, p1x, p2x, p3x) + pad;
      out.minZ = Math.min(hz, p1z, p2z, p3z) - pad;
      out.maxZ = Math.max(hz, p1z, p2z, p3z) + pad;
      out.minY = cy;
      out.maxY = cy + spec.heightM;
    };
    computeSixPanelBox(leftCollider, leftHingeX, leftHingeZ, rad + leftOuterAngle, leftFoldPivot.rotation.y, leftFold2Pivot.rotation.y);
    computeSixPanelBox(rightCollider, rightHingeX, rightHingeZ, rad + rightOuterAngle, rightFoldPivot.rotation.y, rightFold2Pivot.rotation.y);
    return;
  }

  if (spec.bifold && leftFoldPivot && rightFoldPivot) {
    // 4-panel carved wood lattice door (`四联木格门`):
    // Outer two leaves stay gracefully CLOSED framing the doorway; ONLY the middle two leaves swing inward 90°!
    // Closed (0): all 4 panels sit flat edge-to-edge across the opening.
    // Open   (1): [outerLeft closed] [innerLeft open +90°]  <walkable center>  [innerRight open -90°] [outerRight closed].
    const panelW = leafW * 0.5;
    const innerSwing = openAmount * THREE.MathUtils.degToRad(90);

    const leftOuterAngle = 0;
    const rightOuterAngle = Math.PI;
    leftPivot.rotation.y = leftOuterAngle;
    rightPivot.rotation.y = rightOuterAngle;
    leftFoldPivot.rotation.y = swingDir < 0 ? innerSwing : -innerSwing;
    rightFoldPivot.rotation.y = swingDir < 0 ? -innerSwing : innerSwing;

    // Bounding box covering the fixed outer leaf + swinging inner leaf accurately
    const computeBifoldBox = (
      out: V92CollisionBox,
      hx: number,
      hz: number,
      outerAng: number,
      relInnerAng: number,
    ) => {
      const oc = Math.cos(outerAng), os = Math.sin(outerAng);
      const midX = hx + panelW * oc;
      const midZ = hz - panelW * os;
      const ic = Math.cos(outerAng + relInnerAng), is = Math.sin(outerAng + relInnerAng);
      const tipX = midX + panelW * ic;
      const tipZ = midZ - panelW * is;
      const pad = thick * 0.5 + 0.08;
      out.minX = Math.min(hx, midX, tipX) - pad;
      out.maxX = Math.max(hx, midX, tipX) + pad;
      out.minZ = Math.min(hz, midZ, tipZ) - pad;
      out.maxZ = Math.max(hz, midZ, tipZ) + pad;
      out.minY = cy;
      out.maxY = cy + spec.heightM;
    };
    computeBifoldBox(leftCollider, leftHingeX, leftHingeZ, rad + leftOuterAngle, leftFoldPivot.rotation.y);
    computeBifoldBox(rightCollider, rightHingeX, rightHingeZ, rad + rightOuterAngle, rightFoldPivot.rotation.y);
    return;
  }

  const swing = openAmount * MAX_SWING_RAD;
  const leftLocalAngle = swingDir < 0 ? swing : -swing;
  const rightLocalAngle = swingDir < 0 ? Math.PI - swing : Math.PI + swing;

  leftPivot.rotation.y = leftLocalAngle;
  rightPivot.rotation.y = rightLocalAngle;

  computeLeafCollider(
    leftCollider,
    leftHingeX,
    leftHingeZ,
    cy,
    spec.heightM,
    leafW,
    thick,
    rad + leftLocalAngle,
  );
  computeLeafCollider(
    rightCollider,
    rightHingeX,
    rightHingeZ,
    cy,
    spec.heightM,
    leafW,
    thick,
    rad + rightLocalAngle,
  );
}

/**
 * Builds an authentic double-leaf Chinese temple hinged door system with gilt studs,
 * bronze ring knockers, outer-edge hinges, smooth spring motion, and live collider sync.
 */
/**
 * Shared procedural materials for authentic weathered vermilion Han-Buddhist `隔扇门`
 * (`三交六椀菱花隔心` + `鎏金团寿纹裙板`) matching the user's reference photograph.
 */
export function createCarvedLatticeDoorMaterials(): {
  frameMat: THREE.MeshStandardMaterial;
  latticeMat: THREE.MeshStandardMaterial;
  windowLatticeMat: THREE.MeshStandardMaterial;
  wainscotMat: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const texs: THREE.Texture[] = [];
  const makeTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (ctx) draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    texs.push(t);
    return t;
  };

  // Shared helper: intricate `三交六椀菱花` carved vermilion struts over chosen translucent paper backing
  const drawDiamondLatticePattern = (ctx: CanvasRenderingContext2D, w: number, h: number, backlit: boolean) => {
    ctx.clearRect(0, 0, w, h);
    if (backlit) {
      // Warm sunlit genuinely translucent oiled mulberry paper (`透光宣纸`) behind opaque carved wood lattice!
      ctx.globalAlpha = 0.62;
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.0, "#cfab6c");
      bg.addColorStop(0.42, "#f6e2b0");
      bg.addColorStop(0.68, "#eed49a");
      bg.addColorStop(1.0, "#bf9659");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const halo = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.48, w * 0.62);
      halo.addColorStop(0.0, "rgba(255, 250, 228, 0.72)");
      halo.addColorStop(0.6, "rgba(246, 214, 148, 0.25)");
      halo.addColorStop(1.0, "rgba(104, 66, 30, 0.22)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      // Fine mulberry paper fibers
      ctx.strokeStyle = "rgba(255, 248, 225, 0.28)";
      ctx.lineWidth = 1.1;
      for (let f = 0; f < 46; f++) {
        const fx = (f * 37) % w;
        const fy = (f * 53) % h;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + ((f % 3) - 1) * 28, fy + 10);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      // Softly glowing semi-transparent amber rice paper (`透光门纱`) so depth/light shows through every carved door!
      ctx.globalAlpha = 0.56;
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0.0, "#9e7248");
      bg.addColorStop(0.48, "#d4a66d");
      bg.addColorStop(1.0, "#855b36");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    const cells = 4;
    const step = w / cells;
    const drawStrut = (x1: number, y1: number, x2: number, y2: number, width: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    // Subtle dark-shadow outer halo then weathered vermilion strut then warm sunlit bevel highlight
    const drawLayer = (width: number, col: string) => {
      for (let r = -1; r <= cells + 1; r++) {
        for (let c = -1; c <= cells + 1; c++) {
          const cx = c * step;
          const cy = r * step;
          const hs = step * 0.5;
          // Diagonal cross-bars (diamonds)
          drawStrut(cx - hs, cy, cx, cy - hs, width, col);
          drawStrut(cx, cy - hs, cx + hs, cy, width, col);
          drawStrut(cx + hs, cy, cx, cy + hs, width, col);
          drawStrut(cx, cy + hs, cx - hs, cy, width, col);
          // Horizontal & vertical intersections creating authentic 6-petal flower stars
          drawStrut(cx - hs, cy, cx + hs, cy, width * 0.85, col);
          drawStrut(cx, cy - hs, cx, cy + hs, width * 0.85, col);
          // Inner rosette circle at each lattice node
          ctx.strokeStyle = col;
          ctx.lineWidth = width * 0.62;
          ctx.beginPath();
          ctx.arc(cx, cy, step * 0.16, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    };
    drawLayer(17, "#641e19");
    drawLayer(11, "#b4453d");
    drawLayer(4.2, "#de7e72");
  };
  const latTex = makeTex(512, 512, (ctx, w, h) => drawDiamondLatticePattern(ctx, w, h, false));
  const winLatTex = makeTex(512, 512, (ctx, w, h) => drawDiamondLatticePattern(ctx, w, h, true));
  for (const t of [latTex, winLatTex]) {
    if (t) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.2, 2.2);
      t.anisotropy = 4;
    }
  }

  // Weathered vermilion wainscot (`裙板`) w/ double carved molding & gilded circular `团寿` medallion
  const wainTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#a63b34";
    ctx.fillRect(0, 0, w, h);
    // Subtle vertical antique wood grain
    for (let x = 0; x < w; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? "rgba(220,130,115,0.06)" : "rgba(48,12,10,0.08)";
      ctx.fillRect(x, 0, 2, h);
    }
    // Recessed double molding frame
    ctx.strokeStyle = "#6c1f1a";
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = "#d96f62";
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = "#7c261f";
    ctx.lineWidth = 5;
    ctx.strokeRect(32, 32, w - 64, h - 64);

    // Gilded carved circular longevity medallion (`鎏金团寿纹`)
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.strokeStyle = "#5c1b16";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#e0b355";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#f2d37b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.stroke();
    // Decorative gold cloud scrolls radiating from the medallion
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66, 9, a - 1.2, a + 1.2);
      ctx.stroke();
    }
    // Stylized calligraphic gold longevity emblem inside ring
    ctx.fillStyle = "#e5b856";
    ctx.font = "bold 56px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("壽", cx, cy + 4);
  });

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xa43b34, roughness: 0.62, metalness: 0.04 });
  const latticeMat = new THREE.MeshStandardMaterial({
    ...(latTex ? { map: latTex, emissiveMap: latTex, emissive: 0xffd088, emissiveIntensity: 0.32 } : { color: 0x7c5030 }),
    roughness: 0.46, metalness: 0.04,
    transparent: true, opacity: 0.96, side: THREE.DoubleSide,
  });
  const windowLatticeMat = new THREE.MeshStandardMaterial({
    ...(winLatTex ? { map: winLatTex, emissiveMap: winLatTex, emissive: 0xffd896, emissiveIntensity: 0.52 } : { color: 0xd9b377 }),
    roughness: 0.34, metalness: 0.03,
    transparent: true, opacity: 0.96, side: THREE.DoubleSide,
  });
  windowLatticeMat.envMapIntensity = 0.68;
  const wainscotMat = new THREE.MeshStandardMaterial({
    ...(wainTex ? { map: wainTex } : { color: 0xa63b34 }),
    roughness: 0.58, metalness: 0.14,
  });
  return {
    frameMat,
    latticeMat,
    windowLatticeMat,
    wainscotMat,
    dispose: () => {
      texs.forEach((t) => t.dispose());
      frameMat.dispose();
      latticeMat.dispose();
      windowLatticeMat.dispose();
      wainscotMat.dispose();
    },
  };
}

/**
 * Shared procedural materials for photo-faithful Tianwang Hall continuous `隔扇门`:
 * deep crimson frames, mineral-blue hexagonal snowflake lattice (`石青六角菱花格心`),
 * gilded cloud-scroll waist frieze (`鎏金如意云纹绦环板`), and circular gold-rimmed
 * blue-and-red cloud-scroll wainscot medallion (`金边蓝底红云团纹裙板`).
 */
export function createImperialBlueLatticeDoorMaterials(): {
  frameMat: THREE.MeshStandardMaterial;
  latticeMat: THREE.MeshStandardMaterial;
  waistMat: THREE.MeshStandardMaterial;
  wainscotMat: THREE.MeshStandardMaterial;
  apronMat: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const texs: THREE.Texture[] = [];
  const makeTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (ctx) draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    texs.push(t);
    return t;
  };

  // Mineral-blue hexagonal snowflake/star lattice (`石青六角三交六椀菱花`) w/ warm translucent backlit ground
  const latTex = makeTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.56;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0.0, "#6c87a0");
    bg.addColorStop(0.5, "#b5cde0");
    bg.addColorStop(1.0, "#617c96");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const stepX = w / 4;
    const stepY = stepX * 0.866;
    const rows = Math.ceil(h / stepY) + 2;
    const cols = 6;
    const drawStrut = (x1: number, y1: number, x2: number, y2: number, lw: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    // Warm crimson/terracotta tiny rosette core visible inside each blue hex star
    for (let r = -1; r <= rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const cx = c * stepX + (r % 2 === 0 ? 0 : stepX * 0.5);
        const cy = r * stepY;
        ctx.fillStyle = "#9d3a2f";
        ctx.beginPath();
        ctx.arc(cx, cy, stepX * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const drawWeb = (lw: number, col: string) => {
      for (let r = -1; r <= rows; r++) {
        for (let c = -1; c <= cols; c++) {
          const cx = c * stepX + (r % 2 === 0 ? 0 : stepX * 0.5);
          const cy = r * stepY;
          const R = stepX * 0.58;
          for (let k = 0; k < 6; k++) {
            const a1 = (k / 6) * Math.PI * 2;
            const a2 = ((k + 1) / 6) * Math.PI * 2;
            const x1 = cx + Math.cos(a1) * R;
            const y1 = cy + Math.sin(a1) * R;
            const x2 = cx + Math.cos(a2) * R;
            const y2 = cy + Math.sin(a2) * R;
            drawStrut(cx, cy, x1, y1, lw * 0.85, col);
            drawStrut(x1, y1, x2, y2, lw, col);
          }
          // Inner hex ring petal framing
          ctx.strokeStyle = col;
          ctx.lineWidth = lw * 0.65;
          ctx.beginPath();
          ctx.arc(cx, cy, stepX * 0.25, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    };
    drawWeb(14, "#1e456e");
    drawWeb(9.5, "#4c88bc");
    drawWeb(3.4, "#8fc0e6");
  });
  if (latTex) {
    latTex.wrapS = THREE.RepeatWrapping;
    latTex.wrapT = THREE.RepeatWrapping;
    latTex.repeat.set(1.2, 2.8);
    latTex.anisotropy = 4;
  }

  // Gilded carved `如意云纹` horizontal cloud-scroll waist frieze (`绦环板`)
  const waistTex = makeTex(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#6c1f1a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#481410";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#2b4f78";
    ctx.fillRect(16, 16, w - 32, h - 32);
    // Gold cloud-scroll relief carving across the indigo band
    ctx.strokeStyle = "#e8bc52";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(26, h * 0.56);
    ctx.bezierCurveTo(64, 20, 96, h - 18, 128, h * 0.48);
    ctx.bezierCurveTo(160, 18, 192, h - 20, w - 26, h * 0.46);
    ctx.stroke();
    ctx.strokeStyle = "#f9e399";
    ctx.lineWidth = 2.6;
    for (const cx of [58, 102, 154, 198]) {
      ctx.beginPath();
      ctx.arc(cx, h * 0.5, 13, 0.2, Math.PI * 1.65);
      ctx.stroke();
    }
    ctx.strokeStyle = "#d9a944";
    ctx.lineWidth = 3.5;
    ctx.strokeRect(14, 14, w - 28, h - 28);
  });

  // Circular gold-rimmed medallion filled with mineral-blue & cinnabar-red cloud scrolls (`裙板`)
  const wainTex = makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#7e221d";
    ctx.fillRect(0, 0, w, h);
    // Subtle aged wood grain
    for (let x = 0; x < w; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? "rgba(210,115,100,0.05)" : "rgba(38,8,6,0.08)";
      ctx.fillRect(x, 0, 2, h);
    }
    // Deep recessed crimson square frame with beveled highlights
    ctx.strokeStyle = "#4d120f";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = "#b8453a";
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const R = 78;
    // Mineral-blue circular medallion interior
    ctx.fillStyle = "#3a6e9e";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    // Subtle inner darker azure swirl depth
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 2, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sx = cx + Math.cos(a) * 34;
      const sy = cy + Math.sin(a) * 34;
      ctx.strokeStyle = i % 2 === 0 ? "#c23d30" : "#8a221c";
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(sx, sy, 26, a, a + Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = "#7cb5e2";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, 18, a + 0.4, a + Math.PI * 1.3);
      ctx.stroke();
    }
    // Central swirling red & gold pearl motif
    ctx.fillStyle = "#b5362a";
    ctx.beginPath();
    ctx.arc(cx, cy, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e8c05a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // Crisp golden outer circular medallion rim
    ctx.strokeStyle = "#521611";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#e6bc55";
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#9dc4e4";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R - 8, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Bottom horizontal apron panel (`障水板`) w/ muted slate-blue carved rectangular border
  const apronTex = makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#7a201b";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#4d1310";
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = "#4e7aa2";
    ctx.lineWidth = 7;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.strokeStyle = "#90bcd9";
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, w - 64, h - 64);
    ctx.strokeStyle = "#c99b46";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(42, 42, w - 84, h - 84);
  });

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x82241f, roughness: 0.56, metalness: 0.06 });
  const latticeMat = new THREE.MeshStandardMaterial({
    ...(latTex ? { map: latTex, emissiveMap: latTex, emissive: 0xbfd8f0, emissiveIntensity: 0.28 } : { color: 0x4f7ca6 }),
    roughness: 0.48, metalness: 0.06,
    transparent: true, opacity: 0.96, side: THREE.DoubleSide,
  });
  const waistMat = new THREE.MeshStandardMaterial({
    ...(waistTex ? { map: waistTex } : { color: 0xd4a442 }),
    roughness: 0.48, metalness: 0.25,
  });
  const wainscotMat = new THREE.MeshStandardMaterial({
    ...(wainTex ? { map: wainTex } : { color: 0x7e221d }),
    roughness: 0.54, metalness: 0.14,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    ...(apronTex ? { map: apronTex } : { color: 0x7a201b }),
    roughness: 0.58, metalness: 0.1,
  });
  return {
    frameMat,
    latticeMat,
    waistMat,
    wainscotMat,
    apronMat,
    dispose: () => {
      texs.forEach((t) => t.dispose());
      frameMat.dispose();
      latticeMat.dispose();
      waistMat.dispose();
      wainscotMat.dispose();
      apronMat.dispose();
    },
  };
}

export function createV92DoorSystem(
  specs: V92DoorSpec[],
  mats: V92MaterialLibrary,
): V92DoorSystem {
  const group = new THREE.Group();
  group.name = "V92_Interactive_Doors";

  const geometries: THREE.BufferGeometry[] = [];
  const doors: V92DoorState[] = [];
  const colliders: V92CollisionBox[] = [];
  let carvedMats: ReturnType<typeof createCarvedLatticeDoorMaterials> | null = null;
  const getCarvedMats = () => {
    if (!carvedMats) carvedMats = createCarvedLatticeDoorMaterials();
    return carvedMats;
  };
  let imperialBlueMats: ReturnType<typeof createImperialBlueLatticeDoorMaterials> | null = null;
  const getImperialBlueMats = () => {
    if (!imperialBlueMats) imperialBlueMats = createImperialBlueLatticeDoorMaterials();
    return imperialBlueMats;
  };

  const studGeo = new THREE.SphereGeometry(0.042, 6, 4);
  const ringGeo = new THREE.TorusGeometry(0.095, 0.016, 5, 10);
  const plateGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.026, 10);
  plateGeo.rotateX(Math.PI / 2);
  geometries.push(studGeo, ringGeo, plateGeo);

  const pushBakedGeo = (
    target: THREE.BufferGeometry[],
    src: THREE.BufferGeometry,
    tx: number,
    ty: number,
    tz: number,
  ) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.translate(tx, ty, tz);
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== "position" && key !== "normal" && key !== "uv") g.deleteAttribute(key);
    }
    target.push(g);
  };

  for (const spec of specs) {
    const rad = THREE.MathUtils.degToRad(spec.rotYDeg);
    const doorRoot = new THREE.Group();
    doorRoot.name = `DOOR_${spec.id}`;
    doorRoot.position.set(...spec.worldCenter);
    doorRoot.rotation.y = rad;

    const style: "grand" | "carved-lattice" | "imperial-blue-lattice" | "lattice" | "palace-lattice" | "panel" =
      spec.style ?? (spec.widthM >= 4.2 ? "grand" : spec.widthM >= 2.3 ? "lattice" : "panel");
    const fullLeafW = Math.max(0.45, spec.widthM * 0.5 - 0.002);
    const leafW = spec.eightPanel
      ? Math.max(0.4, (spec.widthM - 0.004) / 8)
      : spec.sixPanel
        ? Math.max(0.42, (spec.widthM - 0.004) / 6)
        : spec.bifold
          ? fullLeafW * 0.5
          : fullLeafW;
    const leafH = Math.max(1.8, spec.heightM - 0.004);
    const thick = spec.thicknessM ?? (style === "grand" ? 0.16 : style === "palace-lattice" || style === "carved-lattice" || style === "imperial-blue-lattice" ? 0.1 : style === "lattice" ? 0.08 : 0.065);

    // Distinct door silhouette & craftsmanship per architectural rank:
    // - "grand": monumental thick cinnabar doors with heavy dark trim, brass ring knockers & gilt stud rows
    // - "carved-lattice": weathered vermilion `三交六椀菱花隔扇门` w/ gilded circular `团寿` wainscot medallion matching user photo
    // - "imperial-blue-lattice": photo-matched deep crimson `隔扇门` w/ mineral-blue hexagonal lattice, gilded cloud frieze & blue-red cloud medallions
    // - "palace-lattice": tall crimson-lacquered temple `隔扇门` matching #03 reference photo (crimson stiles/rails/grid + dark recess + recessed lower wainscot)
    // - "lattice": refined traditional Han-Buddhist `隔扇门` (lower solid carved wainscot + upper warm translucent lattice mullion grid)
    // - "panel": lighter domestic timber framed paneled door for meditation cottages & utility halls
    const panelParts: THREE.BufferGeometry[] = [];
    const trimParts: THREE.BufferGeometry[] = [];
    const latticeParts: THREE.BufferGeometry[] = [];
    const waistParts: THREE.BufferGeometry[] = [];
    const wainscotParts: THREE.BufferGeometry[] = [];
    const apronParts: THREE.BufferGeometry[] = [];
    const goldParts: THREE.BufferGeometry[] = [];

    const isRedFrame = style === "palace-lattice" || style === "carved-lattice" || style === "imperial-blue-lattice";
    const trimGeoH = new THREE.BoxGeometry(leafW, style === "grand" ? 0.14 : isRedFrame ? 0.11 : 0.08, thick + 0.04);
    trimGeoH.translate(leafW * 0.5, 0, 0);
    const trimGeoV = new THREE.BoxGeometry(style === "grand" ? 0.11 : isRedFrame ? 0.095 : 0.07, leafH, thick + 0.04);
    trimGeoV.translate(0, leafH * 0.5, 0);

    pushBakedGeo(trimParts, trimGeoH, 0, isRedFrame ? 0.055 : 0.07, 0);
    pushBakedGeo(trimParts, trimGeoH, 0, leafH - (isRedFrame ? 0.055 : 0.07), 0);
    pushBakedGeo(trimParts, trimGeoV, leafW - 0.05, 0, 0);
    pushBakedGeo(trimParts, trimGeoV, 0.05, 0, 0);

    if (style === "grand") {
      const solidGeo = new THREE.BoxGeometry(leafW, leafH, thick);
      solidGeo.translate(leafW * 0.5, leafH * 0.5, 0);
      pushBakedGeo(panelParts, solidGeo, 0, 0, 0);
      solidGeo.dispose();
      pushBakedGeo(trimParts, trimGeoH, 0, leafH * 0.42, 0);
      // Traditional gilded corner & hinge straps reinforcing thick temple doors
      const strapGeo = new THREE.BoxGeometry(Math.min(0.42, leafW * 0.28), 0.12, thick + 0.05);
      for (const sy of [0.22, leafH * 0.42, leafH - 0.22]) {
        pushBakedGeo(goldParts, strapGeo, Math.min(0.21, leafW * 0.14), sy, 0);
      }
      strapGeo.dispose();

      const knockerX = Math.max(0.24, leafW - 0.28);
      const knockerY = Math.min(1.56, leafH * 0.42);
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, knockerX, knockerY, side * (thick * 0.5 + 0.016));
        pushBakedGeo(goldParts, ringGeo, knockerX, knockerY - 0.065, side * (thick * 0.5 + 0.032));
      }
      const cols = Math.min(5, Math.max(3, Math.floor(leafW / 0.34)));
      const rows = Math.min(7, Math.max(5, Math.floor((leafH - 0.9) / 0.44)));
      for (let r = 0; r < rows; r++) {
        const sy = 0.65 + (r / Math.max(1, rows - 1)) * (leafH - 1.15);
        for (let c = 0; c < cols; c++) {
          const sx = 0.2 + (c / Math.max(1, cols - 1)) * (leafW - 0.4);
          pushBakedGeo(goldParts, studGeo, sx, sy, thick * 0.5 + 0.02);
          pushBakedGeo(goldParts, studGeo, sx, sy, -(thick * 0.5 + 0.02));
        }
      }
    } else if (style === "carved-lattice") {
      // Photo-faithful weathered vermilion `三交六椀菱花隔扇门` w/ gilded circular `团寿` medallion wainscot
      const wainH = leafH * 0.34;
      const wPanelGeo = new THREE.BoxGeometry(Math.max(0.24, leafW - 0.14), Math.max(0.4, wainH - 0.08), thick * 0.88);
      wPanelGeo.translate(leafW * 0.5, wainH * 0.5 + 0.04, 0);
      pushBakedGeo(wainscotParts, wPanelGeo, 0, 0, 0);
      wPanelGeo.dispose();

      // Waist band (`绦环板`) framed by dual horizontal vermilion rails + slim gilded bead strip
      pushBakedGeo(trimParts, trimGeoH, 0, wainH + 0.05, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, wainH + 0.31, 0);
      const waistFill = new THREE.BoxGeometry(Math.max(0.2, leafW - 0.14), 0.24, thick * 0.82);
      waistFill.translate(leafW * 0.5, wainH + 0.18, 0);
      pushBakedGeo(panelParts, waistFill, 0, 0, 0);
      waistFill.dispose();
      const goldBead = new THREE.BoxGeometry(Math.max(0.2, leafW - 0.22), 0.025, thick + 0.048);
      pushBakedGeo(goldParts, goldBead, leafW * 0.5, wainH + 0.18, 0);
      goldBead.dispose();

      // Upper openwork diamond-flower lattice (`三交六椀菱花隔心`) backed by shadowy interior depth
      const winBottom = wainH + 0.36;
      const winH = Math.max(0.85, leafH - winBottom - 0.11);
      const winW = Math.max(0.28, leafW - 0.16);
      const latFaceGeo = new THREE.BoxGeometry(winW, winH, thick * 0.62);
      latFaceGeo.translate(leafW * 0.5, winBottom + winH * 0.5, 0);
      pushBakedGeo(latticeParts, latFaceGeo, 0, 0, 0);
      latFaceGeo.dispose();

      // Slender 3D center frame rail for crisp depth across tall leaves
      if (winH > 1.8) {
        const midRail = new THREE.BoxGeometry(winW + 0.04, 0.05, thick + 0.02);
        pushBakedGeo(trimParts, midRail, leafW * 0.5, winBottom + winH * 0.5, 0);
        midRail.dispose();
      }

      // Antique-brass ring pull handle on inner stile
      const pullX = Math.max(0.14, leafW - 0.14);
      const pullY = wainH + 0.18;
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.014));
        pushBakedGeo(goldParts, ringGeo, pullX, pullY - 0.045, side * (thick * 0.5 + 0.026));
      }
    } else if (style === "imperial-blue-lattice") {
      // Photo-matched multi-leaf `隔扇门` (3 slender leaves for grand center bays >=1.8m panel width, 2 for side bays!)
      const subLeafCount = leafW >= 1.8 ? 2 : leafW >= 1.1 ? 1 : 1;
      const actualSubs = leafW >= 2.1 ? 2 : leafW >= 1.2 ? 1 : 1;
      const subW = leafW / actualSubs;
      const apronH = leafH * 0.15;
      const wainH = leafH * 0.24;
      const waistH = leafH * 0.08;
      const winBottom = apronH + wainH + waistH + 0.12;
      const winH = Math.max(1.0, leafH - winBottom - 0.12);
      void subLeafCount;

      for (let i = 0; i < actualSubs; i++) {
        const cx = (i + 0.5) * subW;
        const innerW = Math.max(0.28, subW - 0.14);
        // Divider stile between slender vertical leaves inside each hinged panel
        if (i > 0) {
          pushBakedGeo(trimParts, trimGeoV, i * subW, 0, 0);
        }
        // Bottom apron (`障水板`)
        const aGeo = new THREE.BoxGeometry(innerW, Math.max(0.24, apronH - 0.06), thick * 0.88);
        aGeo.translate(cx, apronH * 0.5 + 0.04, 0);
        pushBakedGeo(apronParts, aGeo, 0, 0, 0);
        aGeo.dispose();
        // Lower circular gold-rimmed blue-and-red cloud medallion (`裙板`)
        const wGeo = new THREE.BoxGeometry(innerW, Math.max(0.45, wainH - 0.06), thick * 0.88);
        wGeo.translate(cx, apronH + wainH * 0.5 + 0.04, 0);
        pushBakedGeo(wainscotParts, wGeo, 0, 0, 0);
        wGeo.dispose();
        // Gilded horizontal `如意云纹` waist band (`绦环板`)
        const wsGeo = new THREE.BoxGeometry(innerW, Math.max(0.2, waistH - 0.04), thick * 0.9);
        wsGeo.translate(cx, apronH + wainH + waistH * 0.5 + 0.06, 0);
        pushBakedGeo(waistParts, wsGeo, 0, 0, 0);
        wsGeo.dispose();
        // Upper mineral-blue hexagonal lattice (`石青六角菱花格心`)
        const lGeo = new THREE.BoxGeometry(innerW, winH, thick * 0.68);
        lGeo.translate(cx, winBottom + winH * 0.5, 0);
        pushBakedGeo(latticeParts, lGeo, 0, 0, 0);
        lGeo.dispose();
      }
      // Horizontal crimson dividing rails spanning across the full panel
      pushBakedGeo(trimParts, trimGeoH, 0, apronH + 0.04, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, apronH + wainH + 0.05, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, apronH + wainH + waistH + 0.08, 0);

      // Slim gold horizontal accent bead on top & bottom of waist frieze
      const goldBead = new THREE.BoxGeometry(Math.max(0.24, leafW - 0.16), 0.025, thick + 0.05);
      pushBakedGeo(goldParts, goldBead, leafW * 0.5, apronH + wainH + waistH + 0.08, 0);
      pushBakedGeo(goldParts, goldBead, leafW * 0.5, apronH + wainH + 0.05, 0);
      goldBead.dispose();

      // Antique-brass ring pull handle
      const pullX = Math.max(0.14, leafW - 0.14);
      const pullY = apronH + wainH + waistH * 0.5 + 0.06;
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.015));
        pushBakedGeo(goldParts, ringGeo, pullX, pullY - 0.045, side * (thick * 0.5 + 0.028));
      }
    } else if (style === "palace-lattice") {
      // Authentic crimson `红漆格扇门` matching #03 大雄宝殿 reference photo:
      // Lower solid crimson wainscot panel (`裙板`) with raised double molding rectangle (0..31% height)
      const wainscotH = leafH * 0.31;
      const wainscotGeo = new THREE.BoxGeometry(Math.max(0.2, leafW - 0.1), wainscotH, thick * 0.88);
      wainscotGeo.translate(leafW * 0.5, wainscotH * 0.5 + 0.03, 0);
      pushBakedGeo(panelParts, wainscotGeo, 0, 0, 0);
      wainscotGeo.dispose();
      // Decorative inset molding bars inside lower wainscot panel
      const insetW = Math.max(0.16, leafW - 0.34);
      const insetH = Math.max(0.28, wainscotH - 0.36);
      const insetTop = wainscotH * 0.5 + 0.03 + insetH * 0.5;
      const insetBot = wainscotH * 0.5 + 0.03 - insetH * 0.5;
      const mBarH = new THREE.BoxGeometry(insetW, 0.045, thick + 0.055);
      const mBarV = new THREE.BoxGeometry(0.045, insetH, thick + 0.055);
      pushBakedGeo(trimParts, mBarH, leafW * 0.5, insetTop, 0);
      pushBakedGeo(trimParts, mBarH, leafW * 0.5, insetBot, 0);
      pushBakedGeo(trimParts, mBarV, leafW * 0.5 - insetW * 0.5, wainscotH * 0.5 + 0.03, 0);
      pushBakedGeo(trimParts, mBarV, leafW * 0.5 + insetW * 0.5, wainscotH * 0.5 + 0.03, 0);
      mBarH.dispose();
      mBarV.dispose();

      // Narrow waist band (`绦环板`) between wainscot and upper lattice grille
      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH + 0.04, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH + 0.24, 0);
      const waistFill = new THREE.BoxGeometry(Math.max(0.2, leafW - 0.12), 0.18, thick * 0.8);
      waistFill.translate(leafW * 0.5, wainscotH + 0.14, 0);
      pushBakedGeo(panelParts, waistFill, 0, 0, 0);
      waistFill.dispose();

      // Upper 64% fine dense crimson square lattice grid (`格心`) backed by shadowy dark interior recess
      const winBottom = wainscotH + 0.28;
      const winH = Math.max(0.8, leafH - winBottom - 0.1);
      const winW = Math.max(0.28, leafW - 0.16);
      const recessGeo = new THREE.BoxGeometry(winW, winH, thick * 0.36);
      recessGeo.translate(leafW * 0.5, winBottom + winH * 0.5, 0);
      pushBakedGeo(latticeParts, recessGeo, 0, 0, 0);
      recessGeo.dispose();

      const vBarGeo = new THREE.BoxGeometry(0.034, winH, thick * 0.96);
      vBarGeo.translate(0, winBottom + winH * 0.5, 0);
      const hBarGeo = new THREE.BoxGeometry(winW, 0.034, thick * 0.96);
      hBarGeo.translate(leafW * 0.5, 0, 0);
      const vCols = Math.max(4, Math.round(winW / 0.18));
      for (let i = 1; i < vCols; i++) {
        pushBakedGeo(trimParts, vBarGeo, 0.08 + (i / vCols) * winW, 0, 0);
      }
      const hRows = Math.max(8, Math.round(winH / 0.22));
      for (let j = 1; j < hRows; j++) {
        pushBakedGeo(trimParts, hBarGeo, 0, winBottom + (j / hRows) * winH, 0);
      }
      vBarGeo.dispose();
      hBarGeo.dispose();

      // Slim brass vertical pull rings on inner stile edge
      const pullX = Math.max(0.14, leafW - 0.14);
      const pullY = wainscotH + 0.14;
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.012));
        pushBakedGeo(goldParts, ringGeo, pullX, pullY - 0.045, side * (thick * 0.5 + 0.024));
      }
    } else if (style === "lattice") {
      // Lower solid lacquered wainscot (`裙板`) up to 38% height + recessed decorative rail
      const wainscotH = leafH * 0.38;
      const wainscotGeo = new THREE.BoxGeometry(leafW - 0.06, wainscotH, thick * 0.86);
      wainscotGeo.translate(leafW * 0.5, wainscotH * 0.5, 0);
      pushBakedGeo(panelParts, wainscotGeo, 0, 0, 0);
      wainscotGeo.dispose();

      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH + 0.18, 0); // waist band (`绦环板`)

      // Upper traditional lattice window glazing (`格心窗棂`)
      const winBottom = wainscotH + 0.22;
      const winH = Math.max(0.45, leafH - winBottom - 0.09);
      const winW = Math.max(0.24, leafW - 0.14);
      const glassGeo = new THREE.BoxGeometry(winW, winH, thick * 0.42);
      glassGeo.translate(leafW * 0.5, winBottom + winH * 0.5, 0);
      pushBakedGeo(latticeParts, glassGeo, 0, 0, 0);
      glassGeo.dispose();

      // Delicate vertical & horizontal timber mullions framing the upper lattice
      const vBarGeo = new THREE.BoxGeometry(0.032, winH, thick * 0.9);
      vBarGeo.translate(0, winBottom + winH * 0.5, 0);
      const hBarGeo = new THREE.BoxGeometry(winW, 0.032, thick * 0.9);
      hBarGeo.translate(leafW * 0.5, 0, 0);
      const vCols = Math.max(2, Math.round(winW / 0.28));
      for (let i = 1; i < vCols; i++) {
        pushBakedGeo(trimParts, vBarGeo, 0.07 + (i / vCols) * winW, 0, 0);
      }
      const hRows = Math.max(3, Math.round(winH / 0.34));
      for (let j = 1; j < hRows; j++) {
        pushBakedGeo(trimParts, hBarGeo, 0, winBottom + (j / hRows) * winH, 0);
      }
      vBarGeo.dispose();
      hBarGeo.dispose();

      // Slender brass ring pull handle on stile
      const pullX = Math.max(0.16, leafW - 0.15);
      const pullY = Math.min(1.25, wainscotH + 0.09);
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.012));
        pushBakedGeo(goldParts, ringGeo, pullX, pullY - 0.04, side * (thick * 0.5 + 0.02));
      }
    } else {
      // Lightweight domestic framed panel door (slender warm wood panel + center rail + small brass pull)
      const pGeo = new THREE.BoxGeometry(leafW - 0.06, leafH - 0.06, thick * 0.78);
      pGeo.translate(leafW * 0.5, leafH * 0.5, 0);
      pushBakedGeo(panelParts, pGeo, 0, 0, 0);
      pGeo.dispose();
      pushBakedGeo(trimParts, trimGeoH, 0, leafH * 0.45, 0);
      const pullX = Math.max(0.14, leafW - 0.14);
      const pullY = Math.min(1.18, leafH * 0.45);
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.01));
      }
    }
    trimGeoH.dispose();
    trimGeoV.dispose();

    const mergedPanelGeo = panelParts.length > 0 ? mergeGeometries(panelParts, false)! : null;
    const mergedTrimGeo = mergeGeometries(trimParts, false)!;
    const mergedGoldGeo = mergeGeometries(goldParts, false)!;
    const mergedLatticeGeo = latticeParts.length > 0 ? mergeGeometries(latticeParts, false)! : null;
    const mergedWaistGeo = waistParts.length > 0 ? mergeGeometries(waistParts, false)! : null;
    const mergedWainscotGeo = wainscotParts.length > 0 ? mergeGeometries(wainscotParts, false)! : null;
    const mergedApronGeo = apronParts.length > 0 ? mergeGeometries(apronParts, false)! : null;
    panelParts.forEach((g) => g.dispose());
    trimParts.forEach((g) => g.dispose());
    goldParts.forEach((g) => g.dispose());
    latticeParts.forEach((g) => g.dispose());
    waistParts.forEach((g) => g.dispose());
    wainscotParts.forEach((g) => g.dispose());
    apronParts.forEach((g) => g.dispose());
    if (mergedPanelGeo) geometries.push(mergedPanelGeo);
    geometries.push(mergedTrimGeo, mergedGoldGeo);
    if (mergedLatticeGeo) geometries.push(mergedLatticeGeo);
    if (mergedWaistGeo) geometries.push(mergedWaistGeo);
    if (mergedWainscotGeo) geometries.push(mergedWainscotGeo);
    if (mergedApronGeo) geometries.push(mergedApronGeo);

    const cm = style === "carved-lattice" ? getCarvedMats() : null;
    const ibm = style === "imperial-blue-lattice" ? getImperialBlueMats() : null;
    const panelMat = ibm ? ibm.frameMat : cm ? cm.frameMat : style === "panel" ? mats.plasterWarm : mats.cinnabarWood;
    const trimMat = ibm ? ibm.frameMat : cm ? cm.frameMat : style === "palace-lattice" ? mats.cinnabarWood : mats.darkTimber;
    const latticeMat = ibm ? ibm.latticeMat : cm ? cm.latticeMat : mats.latticeWindow;

    const leafSubGeos: THREE.BufferGeometry[] = [];
    const leafSubMats: THREE.Material[] = [];
    if (mergedPanelGeo) {
      leafSubGeos.push(mergedPanelGeo);
      leafSubMats.push(panelMat);
    }
    leafSubGeos.push(mergedTrimGeo, mergedGoldGeo);
    leafSubMats.push(trimMat, mats.gildedBronze);
    if (mergedLatticeGeo) {
      leafSubGeos.push(mergedLatticeGeo);
      leafSubMats.push(latticeMat);
    }
    if (mergedWaistGeo && ibm) {
      leafSubGeos.push(mergedWaistGeo);
      leafSubMats.push(ibm.waistMat);
    }
    if (mergedWainscotGeo && (cm || ibm)) {
      leafSubGeos.push(mergedWainscotGeo);
      leafSubMats.push(ibm ? ibm.wainscotMat : cm!.wainscotMat);
    }
    if (mergedApronGeo && ibm) {
      leafSubGeos.push(mergedApronGeo);
      leafSubMats.push(ibm.apronMat);
    }
    const mergedLeafGeo = mergeGeometries(leafSubGeos, true)!;
    geometries.push(mergedLeafGeo);

    const populateLeaf = (pivot: THREE.Group) => {
      const leafMesh = new THREE.Mesh(mergedLeafGeo, leafSubMats);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;
      pivot.add(leafMesh);
    };

    // Overlapping vertical astragal molding strip (`中缝压口条`) sealing the center seam completely when closed
    const astragalOut = new THREE.BoxGeometry(0.056, leafH - 0.008, 0.022);
    astragalOut.translate(leafW + 0.002, leafH * 0.5, thick * 0.5 + 0.024);
    const astragalIn = new THREE.BoxGeometry(0.056, leafH - 0.008, 0.022);
    astragalIn.translate(leafW + 0.002, leafH * 0.5, -(thick * 0.5 + 0.024));
    const astragalGeo = mergeGeometries([astragalOut, astragalIn], false)!;
    astragalOut.dispose();
    astragalIn.dispose();
    geometries.push(astragalGeo);
    const addAstragal = (host: THREE.Group) => {
      const stripMesh = new THREE.Mesh(astragalGeo, trimMat);
      host.add(stripMesh);
    };

    const leftPivot = new THREE.Group();
    leftPivot.name = `DOOR_L_${spec.id}`;
    leftPivot.position.set(-spec.widthM * 0.5, 0, 0);
    populateLeaf(leftPivot);

    const rightPivot = new THREE.Group();
    rightPivot.name = `DOOR_R_${spec.id}`;
    rightPivot.position.set(spec.widthM * 0.5, 0, 0);
    populateLeaf(rightPivot);

    let leftFoldPivot: THREE.Group | undefined;
    let rightFoldPivot: THREE.Group | undefined;
    let leftFold2Pivot: THREE.Group | undefined;
    let rightFold2Pivot: THREE.Group | undefined;
    let leftFold3Pivot: THREE.Group | undefined;
    let rightFold3Pivot: THREE.Group | undefined;
    if (spec.eightPanel) {
      leftFoldPivot = new THREE.Group();
      leftFoldPivot.name = `DOOR_LF_${spec.id}`;
      leftFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(leftFoldPivot);

      leftFold2Pivot = new THREE.Group();
      leftFold2Pivot.name = `DOOR_LF2_${spec.id}`;
      leftFold2Pivot.position.set(leafW, 0, 0);
      populateLeaf(leftFold2Pivot);

      leftFold3Pivot = new THREE.Group();
      leftFold3Pivot.name = `DOOR_LF3_${spec.id}`;
      leftFold3Pivot.position.set(leafW, 0, 0);
      populateLeaf(leftFold3Pivot);
      addAstragal(leftFold3Pivot);
      leftFold2Pivot.add(leftFold3Pivot);
      leftFoldPivot.add(leftFold2Pivot);
      leftPivot.add(leftFoldPivot);

      rightFoldPivot = new THREE.Group();
      rightFoldPivot.name = `DOOR_RF_${spec.id}`;
      rightFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(rightFoldPivot);

      rightFold2Pivot = new THREE.Group();
      rightFold2Pivot.name = `DOOR_RF2_${spec.id}`;
      rightFold2Pivot.position.set(leafW, 0, 0);
      populateLeaf(rightFold2Pivot);

      rightFold3Pivot = new THREE.Group();
      rightFold3Pivot.name = `DOOR_RF3_${spec.id}`;
      rightFold3Pivot.position.set(leafW, 0, 0);
      populateLeaf(rightFold3Pivot);
      rightFold2Pivot.add(rightFold3Pivot);
      rightFoldPivot.add(rightFold2Pivot);
      rightPivot.add(rightFoldPivot);
    } else if (spec.sixPanel) {
      leftFoldPivot = new THREE.Group();
      leftFoldPivot.name = `DOOR_LF_${spec.id}`;
      leftFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(leftFoldPivot);

      leftFold2Pivot = new THREE.Group();
      leftFold2Pivot.name = `DOOR_LF2_${spec.id}`;
      leftFold2Pivot.position.set(leafW, 0, 0);
      populateLeaf(leftFold2Pivot);
      addAstragal(leftFold2Pivot);
      leftFoldPivot.add(leftFold2Pivot);
      leftPivot.add(leftFoldPivot);

      rightFoldPivot = new THREE.Group();
      rightFoldPivot.name = `DOOR_RF_${spec.id}`;
      rightFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(rightFoldPivot);

      rightFold2Pivot = new THREE.Group();
      rightFold2Pivot.name = `DOOR_RF2_${spec.id}`;
      rightFold2Pivot.position.set(leafW, 0, 0);
      populateLeaf(rightFold2Pivot);
      rightFoldPivot.add(rightFold2Pivot);
      rightPivot.add(rightFoldPivot);
    } else if (spec.bifold) {
      leftFoldPivot = new THREE.Group();
      leftFoldPivot.name = `DOOR_LF_${spec.id}`;
      leftFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(leftFoldPivot);
      addAstragal(leftFoldPivot);
      leftPivot.add(leftFoldPivot);

      rightFoldPivot = new THREE.Group();
      rightFoldPivot.name = `DOOR_RF_${spec.id}`;
      rightFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(rightFoldPivot);
      rightPivot.add(rightFoldPivot);
    } else {
      addAstragal(leftPivot);
    }

    doorRoot.add(leftPivot, rightPivot);
    group.add(doorRoot);

    const sweepPad = spec.eightPanel || spec.sixPanel || spec.bifold ? spec.widthM * 0.78 + 0.35 : spec.widthM * 0.55 + 0.25;
    const sweepBounds = {
      minX: spec.worldCenter[0] - sweepPad,
      maxX: spec.worldCenter[0] + sweepPad,
      minZ: spec.worldCenter[2] - sweepPad,
      maxZ: spec.worldCenter[2] + sweepPad,
    };
    const leftCollider: V92CollisionBox = {
      id: `COL_DOOR_L_${spec.id}`,
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      minY: spec.worldCenter[1],
      maxY: spec.worldCenter[1] + spec.heightM,
      kind: "door",
      sweepBounds,
    };
    const rightCollider: V92CollisionBox = {
      id: `COL_DOOR_R_${spec.id}`,
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      minY: spec.worldCenter[1],
      maxY: spec.worldCenter[1] + spec.heightM,
      kind: "door",
      sweepBounds,
    };
    colliders.push(leftCollider, rightCollider);

    const initOpen = Boolean(spec.initialOpen);
    const state: V92DoorState = {
      spec,
      isOpen: initOpen,
      openAmount: initOpen ? 1 : 0,
      leftPivot,
      rightPivot,
      leftFoldPivot,
      rightFoldPivot,
      leftFold2Pivot,
      rightFold2Pivot,
      leftFold3Pivot,
      rightFold3Pivot,
      leftCollider,
      rightCollider,
      normalX: Math.sin(rad),
      normalZ: Math.cos(rad),
    };
    applyDoorTransform(state);
    doors.push(state);
  }

  const byId = new Map<string, V92DoorState>();
  doors.forEach((d) => byId.set(d.spec.id, d));
  let animating = false;

  const findNearest = (
    x: number,
    y: number,
    z: number,
    maxDistM = 4.6,
  ): V92NearbyDoor | null => {
    let bestDoor: V92DoorState | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const wc = d.spec.worldCenter;
      const dy = y - wc[1];
      if (dy < -2.4 || dy > 2.4) continue;
      const dx = x - wc[0];
      const dz = z - wc[2];
      const reach = Math.max(maxDistM, d.spec.widthM * 0.72 + 2.0);
      const distSq = dx * dx + dz * dz;
      if (distSq <= reach * reach && distSq < bestDistSq) {
        bestDistSq = distSq;
        bestDoor = d;
      }
    }
    return bestDoor ? { door: bestDoor, distanceM: Math.sqrt(bestDistSq) } : null;
  };

  const toggleDoor = (doorId: string) => {
    const d = byId.get(doorId);
    if (!d) return { ok: false, isOpen: false, label: "" };
    d.isOpen = !d.isOpen;
    animating = true;
    return { ok: true, isOpen: d.isOpen, label: d.spec.label };
  };

  const setDoorOpen = (doorId: string, open: boolean) => {
    const d = byId.get(doorId);
    if (!d) return false;
    d.isOpen = open;
    animating = true;
    return true;
  };

  const openAll = (open: boolean) => {
    for (const d of doors) {
      d.isOpen = open;
      d.openAmount = open ? 1 : 0;
      applyDoorTransform(d);
    }
    animating = false;
  };

  const update = (dt: number) => {
    if (!animating) return;
    const step = Math.min(1, Math.max(0.01, dt * 3.8));
    let anyMoving = false;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const target = d.isOpen ? 1 : 0;
      const diff = target - d.openAmount;
      if (Math.abs(diff) > 0.001) {
        d.openAmount += diff * step;
        if (Math.abs(target - d.openAmount) < 0.008) {
          d.openAmount = target;
        } else {
          anyMoving = true;
        }
        applyDoorTransform(d);
      }
    }
    animating = anyMoving;
  };

  return {
    group,
    doors,
    colliders,
    findNearest,
    toggleDoor,
    setDoorOpen,
    openAll,
    update,
    isAnimating: () => animating,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      if (carvedMats) carvedMats.dispose();
      if (imperialBlueMats) imperialBlueMats.dispose();
    },
  };
}
