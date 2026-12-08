import * as THREE from "three";
import { V74_BUILDINGS } from "@/v74Temple/v74BaselineData";
import { V80_SOLO_COTTAGE_SEEDS } from "@/v80Meditation/v80MeditationCompound";
import { V74_WIND_UNIFORMS } from "@/v74Temple/v74TreePrototypes";

export const SNOW_SHELTER_MAX = 40;

type ShelterPacked = {
  a: THREE.Vector4[];
  b: THREE.Vector4[];
  count: number;
};

let cachedShelters: ShelterPacked | null = null;

function getPackedShelters(): ShelterPacked {
  if (cachedShelters) return cachedShelters;
  const a: THREE.Vector4[] = [];
  const b: THREE.Vector4[] = [];

  const pushBox = (
    cx: number,
    cz: number,
    yawDeg: number,
    halfW: number,
    halfD: number,
    roofY: number,
  ) => {
    if (a.length >= SNOW_SHELTER_MAX) return;
    const rad = (yawDeg * Math.PI) / 180;
    a.push(new THREE.Vector4(cx, cz, Math.cos(rad), Math.sin(rad)));
    b.push(new THREE.Vector4(halfW, halfD, roofY, 0));
  };

  // 1. All roofed #01..#26 buildings (excluding #21 spirit screen, #27 cloud platform, #28 compound)
  for (const bld of V74_BUILDINGS) {
    if (bld.category === "spirit-screen" || bld.id === "#27" || bld.id === "#28") continue;
    const halfW = bld.bodySize.width * 0.5 + 0.4;
    const halfD = bld.bodySize.depth * 0.5 + 0.4;
    const roofY = bld.anchor[1] + bld.stylobate.height + bld.bodySize.height * 0.55;
    pushBox(bld.anchor[0], bld.anchor[2], bld.rotYDeg, halfW, halfD, roofY);
  }

  // 2. Cloud summit overlook pavilion roof only (open platform outside remains snow-receiving)
  pushBox(-8.0, -218.2, 0, 3.5, 2.7, 41.2);

  // 3. #28 Meditation Compound covered halls (vestibule, public hall, north group wing)
  pushBox(42.0, 12.0, 0, 2.2, 2.6, 3.9);
  pushBox(64.0, 12.0, 0, 6.6, 6.4, 4.4);
  pushBox(56.0, -4.25, 0, 14.3, 3.6, 3.8);

  // 4. #28 10 Solo Woodland Cottages (cabin + covered front veranda, leaving front stone steps open)
  for (const seed of V80_SOLO_COTTAGE_SEEDS) {
    const rad = (seed.rotYDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    // Offset +0.6 along local +Z to cover both cabin and veranda while keeping steps open
    const cx = seed.centerXZ[0] + 0.6 * s;
    const cz = seed.centerXZ[1] + 0.6 * c;
    pushBox(cx, cz, seed.rotYDeg, 3.1, 3.55, seed.padY + 3.1);
  }

  const count = a.length;
  while (a.length < SNOW_SHELTER_MAX) {
    a.push(new THREE.Vector4(0, 0, 1, 0));
    b.push(new THREE.Vector4(0, 0, -999, 0));
  }

  cachedShelters = { a, b, count };
  return cachedShelters;
}

const initialShelters = getPackedShelters();

export const V74_SNOW_UNIFORMS = {
  uSnowDepth: { value: 0 },
  uSnowShelterA: { value: initialShelters.a },
  uSnowShelterB: { value: initialShelters.b },
  uSnowShelterCount: { value: initialShelters.count },
};

export type V74SnowShaderOptions = {
  tag: string;
  maxCover?: number;
  normalMin?: number;
  normalMax?: number;
  checkShelter?: boolean;
  isFoliage?: boolean;
  isDistantRing?: boolean;
  windAmp?: number;
};

const SNOW_GLSL_HELPERS = `
uniform float uSnowDepth;
varying vec3 vSnowWorldPos;
varying vec3 vSnowWorldNormal;

float v74SnowHash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float v74SnowNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(v74SnowHash21(i), v74SnowHash21(i + vec2(1.0, 0.0)), u.x),
    mix(v74SnowHash21(i + vec2(0.0, 1.0)), v74SnowHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
`;

const SNOW_SHELTER_GLSL = `
uniform vec4 uSnowShelterA[${SNOW_SHELTER_MAX}];
uniform vec4 uSnowShelterB[${SNOW_SHELTER_MAX}];
uniform int uSnowShelterCount;

float v74ComputeShelterMask(vec3 wp) {
  if (wp.x < -36.0 || wp.x > 108.0 || wp.z < -224.0 || wp.z > 54.0) {
    return 1.0;
  }
  float exposed = 1.0;
  for (int i = 0; i < ${SNOW_SHELTER_MAX}; i++) {
    if (i >= uSnowShelterCount) break;
    vec4 sA = uSnowShelterA[i];
    vec4 sB = uSnowShelterB[i];
    if (wp.y < sB.z) {
      vec2 d = wp.xz - sA.xy;
      float lx = abs(d.x * sA.z - d.y * sA.w);
      float lz = abs(d.x * sA.w + d.y * sA.z);
      float edgeX = smoothstep(sB.x - 0.18, sB.x + 0.18, lx);
      float edgeZ = smoothstep(sB.y - 0.18, sB.y + 0.18, lz);
      exposed = min(exposed, max(edgeX, edgeZ));
    }
  }
  return exposed;
}
`;

/**
 * Injects world-normal directional + XZ breakup noise snow accumulation onto MeshStandardMaterial,
 * optionally combined with wind vertex sway for instanced foliage so onBeforeCompile never overwrites.
 */
export function injectV74SnowOnBeforeCompile(
  material: THREE.MeshStandardMaterial,
  opts: V74SnowShaderOptions,
): void {
  const maxCover = opts.maxCover ?? 0.92;
  const normalMin = opts.normalMin ?? 0.32;
  const normalMax = opts.normalMax ?? 0.82;
  const checkShelter = opts.checkShelter ?? false;
  const isFoliage = opts.isFoliage ?? false;
  const isDistantRing = opts.isDistantRing ?? false;
  const windAmp = opts.windAmp ?? 0;

  material.customProgramCacheKey = () =>
    `v74-snow-${opts.tag}-sh${checkShelter ? 1 : 0}-fol${isFoliage ? 1 : 0}-dr${isDistantRing ? 1 : 0}-w${windAmp.toFixed(2)}-c${maxCover.toFixed(2)}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnowDepth = V74_SNOW_UNIFORMS.uSnowDepth;
    if (checkShelter) {
      shader.uniforms.uSnowShelterA = V74_SNOW_UNIFORMS.uSnowShelterA;
      shader.uniforms.uSnowShelterB = V74_SNOW_UNIFORMS.uSnowShelterB;
      shader.uniforms.uSnowShelterCount = V74_SNOW_UNIFORMS.uSnowShelterCount;
    }
    if (windAmp > 0) {
      shader.uniforms.uWindTime = V74_WIND_UNIFORMS.uWindTime;
      shader.uniforms.uWindStrength = V74_WIND_UNIFORMS.uWindStrength;
    }

    let vs = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
varying vec3 vSnowWorldPos;
varying vec3 vSnowWorldNormal;
${windAmp > 0 ? "uniform float uWindTime;\nuniform float uWindStrength;" : ""}`,
    );

    if (windAmp > 0) {
      vs = vs.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  vec2 vInstXZ = vec2(0.0);
  #ifdef USE_INSTANCING
    vInstXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
  #endif
  float heightWeight = clamp(position.y / 6.0, 0.0, 1.0);
  float gustPhase = uWindTime * (1.25 + uWindStrength * 2.2) + vInstXZ.x * 0.17 + vInstXZ.y * 0.13 + position.y * 0.42;
  float gustAmp = ${windAmp.toFixed(3)} * (0.28 + uWindStrength * 1.45) * heightWeight;
  transformed.x += sin(gustPhase) * gustAmp;
  transformed.z += cos(gustPhase * 0.83 + 0.9) * gustAmp * 0.72;
}`,
      );
    }

    vs = vs.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
{
  vec4 snowWp = vec4(transformed, 1.0);
  vec3 snowWn = objectNormal;
  #ifdef USE_INSTANCING
    snowWp = instanceMatrix * snowWp;
    snowWn = mat3(instanceMatrix) * snowWn;
  #endif
  snowWp = modelMatrix * snowWp;
  vSnowWorldPos = snowWp.xyz;
  vSnowWorldNormal = normalize(mat3(modelMatrix) * snowWn);
}`,
    );

    let fs = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
${SNOW_GLSL_HELPERS}
${checkShelter ? SNOW_SHELTER_GLSL : ""}`,
    );

    const snowComputeGlsl = isDistantRing
      ? `
float v74SnowMask = 0.0;
if (uSnowDepth > 0.002) {
  float macroN = v74SnowNoise2(vSnowWorldPos.xz * 0.045);
  float ridgeCap = smoothstep(7.5, 16.5, vSnowWorldPos.y + macroN * 3.5);
  v74SnowMask = smoothstep(0.0, 0.18, uSnowDepth) * ridgeCap * clamp(uSnowDepth * 0.95, 0.0, 1.0);
}`
      : `
float v74SnowMask = 0.0;
if (uSnowDepth > 0.002) {
  vec3 snowN = normalize(vSnowWorldNormal);
  ${isFoliage ? "snowN *= (gl_FrontFacing ? 1.0 : -1.0);" : ""}
  float upMask = smoothstep(${normalMin.toFixed(3)}, ${normalMax.toFixed(3)}, snowN.y);
  if (upMask > 0.001) {
    float macroN = v74SnowNoise2(vSnowWorldPos.xz * 0.16);
    float fineN = v74SnowNoise2(vSnowWorldPos.xz * 1.35 + vec2(7.3, -4.1));
    float breakup = macroN * 0.65 + fineN * 0.35;
    float depth = clamp(uSnowDepth, 0.0, 1.0);
    float patchMask = smoothstep(1.04 - depth * 1.16, 1.30 - depth * 1.16, breakup * 0.52 + upMask * 0.78);
    float shelter = ${checkShelter ? "v74ComputeShelterMask(vSnowWorldPos)" : "1.0"};
    v74SnowMask = smoothstep(0.0, 0.14, depth) * upMask * patchMask * shelter;
  }
}`;

    fs = fs
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
${snowComputeGlsl}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.94, 0.98), v74SnowMask * ${maxCover.toFixed(3)});`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.56, v74SnowMask * 0.72);`,
      );

    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  material.needsUpdate = true;
}
