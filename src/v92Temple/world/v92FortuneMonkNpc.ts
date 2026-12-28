import * as THREE from "three";

export interface V92FortuneMonkNpcHandle {
  group: THREE.Group;
  update: (dt: number, isDrawing: boolean) => void;
  dispose: () => void;
}

function createMonkFresnelMaterial(
  coreHex: number,
  rimHex: number,
  baseAlpha: number,
  rimAlpha: number,
  fresnelPow = 1.75,
  doubleSide = false,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uTime: { value: 0 },
      uBaseAlpha: { value: baseAlpha },
      uRimAlpha: { value: rimAlpha },
      uFresnelPow: { value: fresnelPow },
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
      uniform float uBaseAlpha;
      uniform float uRimAlpha;
      uniform float uFresnelPow;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uFresnelPow);
        float rimSharp = smoothstep(0.24, 0.9, fresnel);
        float pulse = 0.95 + 0.05 * sin(uTime * 1.15);
        vec3 col = mix(uCoreColor * 0.9, uRimColor * 1.18, rimSharp) * pulse;
        float alpha = mix(uBaseAlpha, uRimAlpha, fresnel) * pulse;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

/**
 * Adds organic vertical drapery folds to a LatheGeometry skirt/robe so light catches real pleats.
 */
function applyRobePleats(
  geo: THREE.BufferGeometry,
  yMin: number,
  yMax: number,
  amplitude: number,
  freqPrimary: number,
  freqSecondary: number,
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;
    const t = Math.max(0, Math.min(1, 1 - (y - yMin) / span)); // 0 at waist, 1 at hem
    const ang = Math.atan2(z, x);
    const wave =
      Math.sin(ang * freqPrimary + t * 0.45) * 0.65 +
      Math.sin(ang * freqSecondary - t * 0.35 + 1.2) * 0.35;
    const dr = wave * amplitude * (0.18 + 0.82 * t * t);
    const scale = (r + dr) / r;
    pos.setX(i, x * scale);
    pos.setZ(i, z * scale);
  }
  geo.computeVertexNormals();
}

/**
 * Shapes a high-segment sphere into a serene adult monastic cranium, gentle brow, tapered jaw & chin.
 */
function shapeMonkHeadGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 32, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / radius; // -1 chin .. +1 crown
    const nx = x / radius;
    const nz = z / radius;

    // Adult ovoid vertical elongation + calm balanced width
    x *= 0.88;
    y *= 1.12;
    z *= 0.96;

    // Slight fullness at rear cranium
    if (nz < 0 && ny > -0.1) {
      z -= 0.06 * radius * Math.max(0, -nz) * Math.max(0, ny + 0.15);
    }

    // Taper lower jaw & chin gracefully
    if (ny < 0.05) {
      const jt = Math.min(1, (0.05 - ny) / 1.05);
      const widthTaper = 1.0 - 0.24 * jt * jt;
      x *= widthTaper;
      if (nz > 0) {
        // Gentle chin forward contour
        z += 0.045 * radius * Math.sin(jt * Math.PI) * Math.max(0, 1 - Math.abs(nx) * 1.4);
      }
      if (ny < -0.55) {
        y *= 0.97 + 0.03 * (1 - jt);
      }
    }

    // Subtle cheekbone & serene brow plane
    if (nz > 0.45 && ny > -0.18 && ny < 0.28) {
      const brow = Math.exp(-Math.pow((ny - 0.18) / 0.11, 2)) * 0.032 * radius;
      const cheek = Math.exp(-Math.pow((ny + 0.04) / 0.14, 2)) * Math.max(0, 1 - Math.abs(Math.abs(nx) - 0.42) * 2.5) * 0.024 * radius;
      const eyeSocket = Math.exp(-Math.pow((ny - 0.06) / 0.085, 2)) * Math.exp(-Math.pow((Math.abs(nx) - 0.34) / 0.18, 2)) * 0.028 * radius;
      z += brow + cheek - eyeSocket;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a draped wide monastic sleeve (`广袖`) flowing smoothly from shoulder through elbow to a flared hanging cuff.
 */
function buildWideSleeveGeometry(side: -1 | 1): THREE.BufferGeometry {
  const segsU = 14;
  const segsV = 18;
  const positions: number[] = [];
  const indices: number[] = [];

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.265, 0.055, -0.01), // shoulder
    new THREE.Vector3(side * 0.295, -0.12, 0.045), // upper arm out
    new THREE.Vector3(side * 0.245, -0.25, 0.155), // elbow forward
    new THREE.Vector3(side * 0.145, -0.14, 0.265), // forearm sweeping in
    new THREE.Vector3(side * 0.055, -0.035, 0.315), // wrist cuff near chest
  ]);

  const frames = curve.computeFrenetFrames(segsU, false);
  for (let i = 0; i <= segsU; i++) {
    const t = i / segsU;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Radius widens gracefully mid-arm into a draped monastic sleeve
    const baseR = 0.068 + Math.sin(t * Math.PI) * 0.042 + t * 0.01;
    const hangDrop = Math.pow(Math.sin(t * Math.PI), 1.3) * 0.205;

    for (let j = 0; j <= segsV; j++) {
      const ang = (j / segsV) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const fold = 1 + 0.09 * Math.sin(ang * 5 + t * 2.1) * t;
      const vx = p.x + (N.x * ca + B.x * sa) * baseR * fold;
      let vy = p.y + (N.y * ca + B.y * sa) * baseR * fold;
      const vz = p.z + (N.z * ca + B.z * sa) * baseR * fold;

      // Let the lower hemisphere of the sleeve drape downward under gravity
      const downBias = Math.max(0, -(vy - p.y) / Math.max(0.01, baseR));
      vy -= hangDrop * downBias * downBias;

      positions.push(vx, vy, vz);
    }
  }

  const stride = segsV + 1;
  for (let i = 0; i < segsU; i++) {
    for (let j = 0; j < segsV; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gracefully draped kasaya (`袈裟`) ribbon sash wrapping diagonally across the left shoulder and chest/back.
 */
function buildKasayaDrapeGeometry(): THREE.BufferGeometry {
  const segsU = 44;
  const segsV = 8;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsU; i++) {
    const t = i / segsU;
    const ang = t * Math.PI * 2; // 0 = front (+Z), PI/2 = right (+X), PI = back (-Z), 3PI/2 = left (-X)
    const cx = Math.sin(ang) * 0.258;
    const cz = Math.cos(ang) * 0.194;
    // Left shoulder high (~0.51), right hip low (~0.10)
    const cy = 0.305 - Math.sin(ang) * 0.215 + 0.025 * Math.cos(ang * 2);

    const nx = Math.sin(ang);
    const nz = Math.cos(ang);
    const widthHalf = 0.088 + 0.016 * Math.sin(ang * 2 + 0.7);

    for (let j = 0; j <= segsV; j++) {
      const v = j / segsV - 0.5;
      const pleat = Math.sin(v * Math.PI * 4) * 0.008;
      const px = cx + nx * (0.012 + pleat);
      const py = cy + v * widthHalf * 2.0;
      const pz = cz + nz * (0.012 + pleat);
      positions.push(px, py, pz);
    }
  }

  const stride = segsV + 1;
  for (let i = 0; i < segsU; i++) {
    for (let j = 0; j < segsV; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Full-scale, finely sculpted translucent frosted Fresnel Buddhist monk NPC tending the fortune stand (`灵签案`).
 * Total standing height: ~2.16m (eye height ~2.00m, matching V9.3's monumental-temple player eye height of 2.02m).
 * Features pleated monastic robe (`海青`), draped kasaya sash with golden clasp (`袈裟`), inner crossed collar (`交领`),
 * waist sash with hanging ribbons (`腰带`), 21-bead chest mala with mother bead & tassel (`念珠`), sculpted head with
 * serene brow/eyes/ears/ordination marks (`法相`), custom curved wide sleeves (`广袖`), and sculpted `合十` hands with fingers.
 */
export function createV92FortuneMonkNpc(): V92FortuneMonkNpcHandle {
  const root = new THREE.Group();
  root.name = "V93_Fortune_Monk_NPC";

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // Layered translucent frosted Fresnel materials for sculptural depth
  const robeMat = trackMat(createMonkFresnelMaterial(0xd4cfc0, 0xfff5e0, 0.22, 0.88, 1.75, false));
  const innerMat = trackMat(createMonkFresnelMaterial(0xeae3d2, 0xfffaf0, 0.26, 0.9, 1.65, true));
  const sashMat = trackMat(createMonkFresnelMaterial(0xd5b170, 0xffe4a1, 0.28, 0.92, 1.6, true));
  const detailMat = trackMat(createMonkFresnelMaterial(0xe5c78a, 0xffefbe, 0.42, 0.96, 1.35, true));
  const skinMat = trackMat(createMonkFresnelMaterial(0xdfd6c5, 0xfff6e6, 0.28, 0.9, 1.85, false));

  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf5dca0,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const auraInnerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffefc9,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Delicate double floor halo anchoring the monk onto the sanctuary mat
  const floorAuraOuter = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.32, 0.52, 40)), auraMat);
  floorAuraOuter.rotation.x = -Math.PI * 0.5;
  floorAuraOuter.position.y = 0.006;
  root.add(floorAuraOuter);

  const floorAuraInner = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.18, 0.28, 32)), auraInnerMat);
  floorAuraInner.rotation.x = -Math.PI * 0.5;
  floorAuraInner.position.y = 0.008;
  root.add(floorAuraInner);

  // Slight monumental-temple scale so eyes sit naturally at ~2.00m (head crown ~2.16m) matching player EYE_H = 2.02m
  const figure = new THREE.Group();
  figure.scale.setScalar(1.19);
  root.add(figure);

  // 1. Pleated full-length lower robe skirt (`僧袍下摆`, ground Y=0 -> waist Y=1.02)
  const robeProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.31, 0.012),
    new THREE.Vector2(0.295, 0.14),
    new THREE.Vector2(0.268, 0.34),
    new THREE.Vector2(0.238, 0.58),
    new THREE.Vector2(0.212, 0.8),
    new THREE.Vector2(0.194, 1.015),
  ];
  const lowerRobeGeo = trackGeo(new THREE.LatheGeometry(robeProfile, 36));
  applyRobePleats(lowerRobeGeo, 0.0, 1.015, 0.022, 9, 5);
  const lowerRobe = new THREE.Mesh(lowerRobeGeo, robeMat);
  lowerRobe.scale.set(1.06, 1.0, 0.88);
  lowerRobe.renderOrder = 2;
  figure.add(lowerRobe);

  // Subtle folded hem border trim near the floor
  const hemTrimGeo = trackGeo(new THREE.TorusGeometry(0.304, 0.011, 8, 40));
  const hemTrim = new THREE.Mesh(hemTrimGeo, sashMat);
  hemTrim.rotation.x = Math.PI * 0.5;
  hemTrim.position.y = 0.032;
  hemTrim.scale.set(1.06, 0.88, 1.0);
  hemTrim.renderOrder = 3;
  figure.add(hemTrim);

  // Front pleated central panel (`僧裙前幅`) for added vertical structure
  const frontPanelGeo = trackGeo(new THREE.PlaneGeometry(0.2, 0.94, 8, 12));
  const fpPos = frontPanelGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fpPos.count; i++) {
    const px = fpPos.getX(i);
    const py = fpPos.getY(i);
    const t = 1 - (py + 0.47) / 0.94;
    const widen = 1 + t * 0.35;
    fpPos.setX(i, px * widen);
    fpPos.setZ(i, 0.176 + t * 0.095 + Math.cos(px * 32) * 0.008);
  }
  frontPanelGeo.computeVertexNormals();
  const frontPanel = new THREE.Mesh(frontPanelGeo, innerMat);
  frontPanel.position.y = 0.52;
  frontPanel.renderOrder = 3;
  figure.add(frontPanel);

  // Subtle rounded monastic cloth shoe tips peeking cleanly below hem (`僧鞋`)
  const shoeGeo = trackGeo(new THREE.CapsuleGeometry(0.038, 0.07, 6, 10));
  for (const side of [-1, 1] as const) {
    const shoe = new THREE.Mesh(shoeGeo, detailMat);
    shoe.rotation.x = Math.PI * 0.5;
    shoe.position.set(side * 0.09, 0.025, 0.245);
    shoe.scale.set(1.15, 1.0, 0.65);
    shoe.renderOrder = 3;
    figure.add(shoe);
  }

  // 2. Upper-body pivot for calm breathing & welcoming bow
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 1.0, 0);
  figure.add(upperPivot);

  // Waist cloth belt (`腰带`) + two hanging soft ribbons (`飘带`)
  const beltGeo = trackGeo(new THREE.TorusGeometry(0.206, 0.024, 10, 32));
  const belt = new THREE.Mesh(beltGeo, sashMat);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.032;
  belt.scale.set(1.06, 0.82, 1.0);
  belt.renderOrder = 4;
  upperPivot.add(belt);

  const beltKnot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 8)), detailMat);
  beltKnot.position.set(0, 0.032, 0.175);
  beltKnot.scale.set(1.3, 0.85, 0.72);
  beltKnot.renderOrder = 4;
  upperPivot.add(beltKnot);

  for (const side of [-1, 1] as const) {
    const ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.022, 0.015, 0.18),
      new THREE.Vector3(side * 0.048, -0.14, 0.205),
      new THREE.Vector3(side * 0.062, -0.34, 0.232),
      new THREE.Vector3(side * 0.056, -0.49, 0.25),
    ]);
    const ribbonGeo = trackGeo(new THREE.TubeGeometry(ribbonCurve, 14, 0.018, 6, false));
    const ribbon = new THREE.Mesh(ribbonGeo, sashMat);
    ribbon.scale.set(1.0, 1.0, 0.35);
    ribbon.position.z = 0.125;
    ribbon.renderOrder = 4;
    upperPivot.add(ribbon);
  }

  // Sculpted upper torso with soft shoulder drape
  const torsoProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.188, 0.0),
    new THREE.Vector2(0.202, 0.12),
    new THREE.Vector2(0.228, 0.26),
    new THREE.Vector2(0.246, 0.38),
    new THREE.Vector2(0.214, 0.46),
    new THREE.Vector2(0.145, 0.495),
    new THREE.Vector2(0.072, 0.515),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 32));
  applyRobePleats(torsoGeo, 0.0, 0.515, 0.008, 7, 11);
  const torso = new THREE.Mesh(torsoGeo, robeMat);
  torso.scale.set(1.08, 1.0, 0.78);
  torso.renderOrder = 2;
  upperPivot.add(torso);

  // Overlapping crossed inner collar (`中单交领`) + outer robe lapel (`大襟`)
  for (const side of [-1, 1] as const) {
    const lapelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.088, 0.5, 0.01),
      new THREE.Vector3(side * 0.095, 0.455, 0.095),
      new THREE.Vector3(side * 0.032, 0.35, 0.172),
      new THREE.Vector3(-side * 0.068, 0.23, 0.182),
    ]);
    const lapelGeo = trackGeo(new THREE.TubeGeometry(lapelCurve, 16, 0.018, 6, false));
    const lapel = new THREE.Mesh(lapelGeo, side === -1 ? innerMat : sashMat);
    lapel.renderOrder = 4;
    upperPivot.add(lapel);
  }

  // Draped diagonal kasaya (`袈裟`) patchwork mantle + golden chest clasp ring (`袈裟环`)
  const kasayaGeo = trackGeo(buildKasayaDrapeGeometry());
  const kasaya = new THREE.Mesh(kasayaGeo, sashMat);
  kasaya.renderOrder = 3;
  upperPivot.add(kasaya);

  // Fine gold grid ribs over the front of the kasaya (`福田纹`)
  const ribCurveA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.45, 0.115),
    new THREE.Vector3(-0.04, 0.34, 0.205),
    new THREE.Vector3(0.11, 0.21, 0.202),
    new THREE.Vector3(0.22, 0.11, 0.125),
  ]);
  const ribA = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(ribCurveA, 18, 0.0055, 6, false)), detailMat);
  ribA.renderOrder = 4;
  upperPivot.add(ribA);

  const claspRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.034, 0.008, 10, 22)), detailMat);
  claspRing.position.set(-0.135, 0.395, 0.168);
  claspRing.rotation.set(0.18, -0.52, 0);
  claspRing.renderOrder = 5;
  upperPivot.add(claspRing);

  // 3. Prayer-bead mala (`念珠`) — 21 translucent beads + larger mother bead (`佛头`) + dangling tassel (`流苏`)
  const beadGeo = trackGeo(new THREE.SphereGeometry(0.0135, 10, 8));
  const beadCount = 21;
  for (let i = 0; i < beadCount; i++) {
    const t = i / (beadCount - 1);
    const ang = Math.PI * (0.08 + t * 0.84);
    const isCenter = i === Math.floor(beadCount / 2);
    const bead = new THREE.Mesh(beadGeo, isCenter ? detailMat : sashMat);
    const drop = Math.sin(ang);
    bead.position.set(
      Math.cos(ang) * 0.128,
      0.465 - drop * 0.185,
      0.132 + drop * 0.056,
    );
    if (isCenter) bead.scale.setScalar(1.38);
    bead.renderOrder = 5;
    upperPivot.add(bead);
  }
  const tassel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.015, 0.07, 8)), detailMat);
  tassel.position.set(0, 0.232, 0.188);
  tassel.renderOrder = 5;
  upperPivot.add(tassel);

  // 4. Neck + Finely Sculpted Monk Head (`法相`)
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.07, 0.115, 18)), skinMat);
  neck.position.set(0, 0.54, 0.006);
  neck.renderOrder = 2;
  upperPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.692, 0.018);
  upperPivot.add(headGroup);

  const headGeo = trackGeo(shapeMonkHeadGeometry(0.118));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.renderOrder = 2;
  headGroup.add(head);

  // Sculpted gentle nose bridge & tip
  const noseBridge = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.009, 0.026, 6, 8)), skinMat);
  noseBridge.position.set(0, -0.008, 0.112);
  noseBridge.rotation.x = -0.22;
  noseBridge.renderOrder = 3;
  headGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 10, 8)), skinMat);
  noseTip.position.set(0, -0.024, 0.117);
  noseTip.scale.set(1.22, 0.78, 0.85);
  noseTip.renderOrder = 3;
  headGroup.add(noseTip);

  // Serene curved eyebrows & calm downcast meditative eyes + gentle smile
  for (const side of [-1, 1] as const) {
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.016, 0.028, 0.108),
      new THREE.Vector3(side * 0.036, 0.033, 0.103),
      new THREE.Vector3(side * 0.056, 0.025, 0.092),
    ]);
    const brow = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(browCurve, 10, 0.0032, 5, false)), detailMat);
    brow.renderOrder = 4;
    headGroup.add(brow);

    const eyeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.019, 0.012, 0.107),
      new THREE.Vector3(side * 0.036, 0.007, 0.104),
      new THREE.Vector3(side * 0.053, 0.011, 0.094),
    ]);
    const eye = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(eyeCurve, 10, 0.0026, 5, false)), detailMat);
    eye.renderOrder = 4;
    headGroup.add(eye);
  }

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.026, -0.052, 0.098),
    new THREE.Vector3(0, -0.058, 0.105),
    new THREE.Vector3(0.026, -0.052, 0.098),
  ]);
  const smile = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(smileCurve, 10, 0.0025, 5, false)), detailMat);
  smile.renderOrder = 4;
  headGroup.add(smile);

  // Subtle elongated benevolent ears (`耳垂`)
  for (const side of [-1, 1] as const) {
    const earOuter = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 12, 10)), skinMat);
    earOuter.position.set(side * 0.102, -0.01, -0.008);
    earOuter.scale.set(0.42, 1.55, 0.78);
    earOuter.rotation.z = side * -0.08;
    earOuter.renderOrder = 2;
    headGroup.add(earOuter);

    const earlobe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 10, 8)), skinMat);
    earlobe.position.set(side * 0.101, -0.052, -0.006);
    earlobe.scale.set(0.55, 1.25, 0.8);
    earlobe.renderOrder = 3;
    headGroup.add(earlobe);
  }

  // Delicate traditional 6 ordination marks (`戒疤`) glowing softly near front crown
  const markGeo = trackGeo(new THREE.SphereGeometry(0.0036, 6, 6));
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const m = new THREE.Mesh(markGeo, detailMat);
      m.position.set(col * 0.017, 0.114 - row * 0.008, 0.054 + row * 0.018);
      m.renderOrder = 5;
      headGroup.add(m);
    }
  }

  // 5. Custom Draped Wide Sleeves (`广袖`) + Sculpted `合十` Palms & Fingers
  const armsGroup = new THREE.Group();
  armsGroup.position.set(0, 0.37, 0.02);
  upperPivot.add(armsGroup);

  const wristCuffGeo = trackGeo(new THREE.TorusGeometry(0.044, 0.01, 8, 18));
  const palmGeo = trackGeo(new THREE.CapsuleGeometry(0.022, 0.068, 6, 10));
  const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.0068, 0.058, 4, 8));
  const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.0075, 0.036, 4, 8));

  for (const side of [-1, 1] as const) {
    const sleeveGeo = trackGeo(buildWideSleeveGeometry(side));
    const sleeve = new THREE.Mesh(sleeveGeo, robeMat);
    sleeve.renderOrder = 2;
    armsGroup.add(sleeve);

    // Shoulder cap seam for smooth continuity
    const shoulderCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 14, 12)), robeMat);
    shoulderCap.position.set(side * 0.252, 0.052, -0.008);
    shoulderCap.scale.set(1.05, 0.92, 0.9);
    shoulderCap.renderOrder = 2;
    armsGroup.add(shoulderCap);

    // Embroidered cuff band near wrist
    const cuff = new THREE.Mesh(wristCuffGeo, innerMat);
    cuff.position.set(side * 0.058, -0.032, 0.312);
    cuff.rotation.set(0.38, side * 0.72, 0);
    cuff.renderOrder = 3;
    armsGroup.add(cuff);

    // Pressed-together `合十` hand (palm + 4 graceful fingers + thumb)
    const handGroup = new THREE.Group();
    handGroup.position.set(side * 0.011, 0.026, 0.338);
    handGroup.rotation.set(-0.18, 0, -side * 0.05);
    armsGroup.add(handGroup);

    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.scale.set(0.55, 1.0, 1.25);
    palm.renderOrder = 4;
    handGroup.add(palm);

    for (let f = 0; f < 4; f++) {
      const fLenScale = f === 0 ? 0.9 : f === 1 ? 1.06 : f === 2 ? 1.0 : 0.84;
      const finger = new THREE.Mesh(fingerGeo, detailMat);
      finger.position.set(0, 0.068 * fLenScale, -0.022 + f * 0.015);
      finger.scale.set(0.75, fLenScale, 0.85);
      finger.renderOrder = 5;
      handGroup.add(finger);
    }

    const thumb = new THREE.Mesh(thumbGeo, detailMat);
    thumb.position.set(0, 0.016, -0.038);
    thumb.rotation.x = 0.42;
    thumb.scale.set(0.75, 1.0, 0.88);
    thumb.renderOrder = 5;
    handGroup.add(thumb);
  }

  let elapsed = 0;
  let bowWeight = 0;

  const update = (dt: number, isDrawing: boolean) => {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    elapsed += safeDt;
    robeMat.uniforms.uTime.value = elapsed;
    innerMat.uniforms.uTime.value = elapsed;
    sashMat.uniforms.uTime.value = elapsed;
    detailMat.uniforms.uTime.value = elapsed;
    skinMat.uniforms.uTime.value = elapsed;

    // Gentle living breathing
    const breath = Math.sin(elapsed * 1.38);
    upperPivot.position.y = 1.0 + breath * 0.009;
    armsGroup.position.y = 0.37 + breath * 0.007;

    // Graceful welcoming bow/nod when a visitor draws a fortune stick
    const targetBow = isDrawing ? 1 : 0;
    const rate = targetBow > bowWeight ? 4.0 : 2.0;
    bowWeight += (targetBow - bowWeight) * Math.min(1, safeDt * rate);

    upperPivot.rotation.x = 0.016 * Math.sin(elapsed * 0.85) + bowWeight * 0.21;
    headGroup.rotation.x = 0.02 * Math.sin(elapsed * 0.68 + 0.4) + bowWeight * 0.16;
    armsGroup.rotation.x = bowWeight * -0.12;
    auraMat.opacity = 0.12 + 0.04 * Math.sin(elapsed * 1.15) + bowWeight * 0.09;
    auraInnerMat.opacity = 0.07 + 0.03 * Math.sin(elapsed * 1.45 + 0.7) + bowWeight * 0.06;
  };

  return {
    group: root,
    update,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
    },
  };
}
