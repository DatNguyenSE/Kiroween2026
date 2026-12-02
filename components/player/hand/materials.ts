import * as THREE from "three";

/**
 * Procedural horror materials for the severed hand. No texture downloads: veins, dirt, bruising,
 * dead fingertips and the wet blood at the stump are computed in the fragment shader from the
 * bind-pose position, so they stay glued to the skin while the fingers move.
 */

const NOISE = /* glsl */ `
float hHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hHash(i), hHash(i + vec3(1,0,0)), f.x), mix(hHash(i + vec3(0,1,0)), hHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hHash(i + vec3(0,0,1)), hHash(i + vec3(1,0,1)), f.x), mix(hHash(i + vec3(0,1,1)), hHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float hFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * hNoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

export interface SkinUniforms {
  uTopY: { value: number };
  uImpact: { value: number };
}

/**
 * Grey-blue dead skin, warm translucent rim, veins on the back of the hand, dirt in the creases and
 * under the fingertips, and wet clearcoated blood running down from the cut at the wrist.
 * `topY` is the bind-pose height of the wrist cut (the top of the mesh).
 */
export function createSkinMaterial(topY: number): { material: THREE.MeshPhysicalMaterial; uniforms: SkinUniforms } {
  const uniforms: SkinUniforms = { uTopY: { value: topY }, uImpact: { value: 0 } };
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#3a3f44"),
    roughness: 0.7,
    metalness: 0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.5,
    sheen: 0.15,
    sheenColor: new THREE.Color("#a3473a"),
    sheenRoughness: 0.45,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTopY = uniforms.uTopY;
    shader.uniforms.uImpact = uniforms.uImpact;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vObjPos;\nvarying vec3 vObjN;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObjPos = position;\nvObjN = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `varying vec3 vObjPos;
varying vec3 vObjN;
uniform float uTopY;
uniform float uImpact;
${NOISE}
float gBlood; float gHeight;
void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  vec3 p = vObjPos;
  vec3 n = normalize(vObjN);
  float dorsal = smoothstep(-0.1, 0.6, n.x);              // back of the hand faces +x in bind space
  float mott = hFbm(p * 55.0);
  float big = hFbm(p * 14.0 + 3.1);
  // Veins: ridged noise, stretched along the fingers (y), only on the back of the hand.
  float vn = abs(hNoise(vec3(p.x * 40.0, p.y * 16.0, p.z * 40.0)) * 2.0 - 1.0);
  float vn2 = abs(hNoise(vec3(p.x * 70.0 + 5.0, p.y * 28.0, p.z * 70.0)) * 2.0 - 1.0);
  float vein = (1.0 - smoothstep(0.0, 0.09, vn)) * 0.8 + (1.0 - smoothstep(0.0, 0.06, vn2)) * 0.45;
  vein *= dorsal * smoothstep(-0.07, 0.0, p.y);
  // Dead skin: dark grey-blue base, greenish-grey decay, sallow yellow and bruised purple patches.
  vec3 skin = vec3(0.10, 0.115, 0.13);
  skin = mix(skin, vec3(0.17, 0.16, 0.11), smoothstep(0.5, 0.78, big) * 0.55);
  skin = mix(skin, vec3(0.11, 0.14, 0.09), smoothstep(0.52, 0.74, hFbm(p * 31.0 + 4.4)) * 0.85);
  skin = mix(skin, vec3(0.14, 0.08, 0.13), smoothstep(0.55, 0.8, hFbm(p * 22.0 + 9.0)) * 0.8);
  // Livor mortis: purple-red blood pooled on the underside (palm) and in the knuckles.
  float under = smoothstep(0.15, -0.6, n.x);
  float knuck = (0.5 + 0.5 * sin(p.y * 260.0)) * smoothstep(-0.075, -0.02, p.y) * (1.0 - smoothstep(-0.02, 0.0, p.y)) * dorsal;
  float livor = clamp(under * smoothstep(0.42, 0.68, hFbm(p * 26.0 + 2.0)) * 0.9 + knuck * 0.6 * smoothstep(0.35, 0.7, hFbm(p * 48.0)), 0.0, 1.0);
  skin = mix(skin, vec3(0.12, 0.03, 0.06), livor * 0.7);
  skin *= 0.45 + mott * 0.5;
  skin = mix(skin, vec3(0.025, 0.03, 0.06), clamp(vein * 1.2, 0.0, 1.0));
  // Bruised dead fingertips: dirty purple-grey, not painted black.
  float tips = smoothstep(-0.05, -0.12, p.y);
  skin = mix(skin, vec3(0.09, 0.055, 0.07) * (0.7 + mott * 0.6), tips * 0.45);
  // Dirt: crusted in creases and on the palm side, almost black-brown.
  float dirt = smoothstep(0.5, 0.78, hFbm(p * 90.0 + 1.7)) * (0.5 + 0.5 * (1.0 - dorsal)) + tips * 0.3;
  skin = mix(skin, vec3(0.05, 0.035, 0.02), clamp(dirt, 0.0, 1.0) * 0.75);
  // Blood: soaked at the wrist cut, with drips running down toward the fingers.
  float streak = hNoise(vec3(p.x * 90.0, 0.0, p.z * 90.0));
  float drip = pow(streak, 4.0) * 0.05;
  float edge = uTopY - 0.028 - drip + (hNoise(p * 160.0) - 0.5) * 0.008;
  gBlood = smoothstep(edge - 0.003, edge + 0.002, p.y);
  // At the impact the palm is smeared with blood from the glass.
  float palm = smoothstep(0.1, -0.5, n.x) * smoothstep(0.5, 0.72, hFbm(p * 30.0) + uImpact * 0.12) * smoothstep(-0.09, -0.02, p.y) * uImpact;
  gBlood = max(gBlood, palm);
  vec3 blood = mix(vec3(0.07, 0.003, 0.003), vec3(0.24 + uImpact * 0.06, 0.012, 0.01), hFbm(p * 120.0));
  diffuseColor.rgb = mix(skin, blood, gBlood);
  gHeight = vein * 0.7 + mott * 0.25 + dirt * 0.15 + hNoise(p * 400.0) * 0.12 - gBlood * 0.2;
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = mix(0.62 + hNoise(vObjPos * 120.0) * 0.3, 0.1, gBlood);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{
  float hh = gHeight * 0.0018;
  vec3 dpdx = dFdx(-vViewPosition); vec3 dpdy = dFdy(-vViewPosition);
  float dhx = dFdx(hh); float dhy = dFdy(hh);
  vec3 r1 = cross(dpdy, normal); vec3 r2 = cross(normal, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
{
  // Warm blood under thin skin at grazing angles (a cheap subsurface look).
  float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
  totalEmissiveRadiance += vec3(0.30, 0.05, 0.025) * fr * 0.05 * (1.0 - gBlood);
}`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat = mix(0.08, 0.6, gBlood);
material.clearcoatRoughness = mix(0.55, 0.18, gBlood);
#endif`,
      );
  };
  material.customProgramCacheKey = () => "wd-hand-skin";
  return { material, uniforms };
}

export function createNailMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: "#1a130d", roughness: 0.65, clearcoat: 0.2, clearcoatRoughness: 0.6 });
}

export function createWoundMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: "#0e0101", roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.15, sheen: 0.12, sheenColor: new THREE.Color("#4a0805") });
}

export function createBloodPoolMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: "#250202", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, polygonOffset: true, polygonOffsetFactor: -2 });
}

export function createThreadMaterial() {
  return new THREE.MeshStandardMaterial({ color: "#16100b", roughness: 0.9 });
}

export function createBoneMaterial() {
  return new THREE.MeshStandardMaterial({ color: "#7d6c50", roughness: 0.85 });
}

/** Dark worn wood for the table, procedural grain so the spotlight pool has texture. */
export function createTableMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#160d08", roughness: 0.72 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vWPos;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `varying vec3 vWPos;\n${NOISE}\nvoid main() {`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  float g = hFbm(vec3(vWPos.x * 6.0, 0.0, vWPos.z * 60.0));
  float ring = sin((vWPos.z * 90.0 + g * 9.0)) * 0.5 + 0.5;
  diffuseColor.rgb *= 0.55 + g * 0.6 + ring * 0.12;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.015), smoothstep(0.62, 0.8, hFbm(vWPos * 18.0)) * 0.6);
}`,
      );
  };
  m.customProgramCacheKey = () => "wd-hand-table";
  return m;
}

export function createPaperMaterial() {
  return new THREE.MeshStandardMaterial({ color: "#6b5a40", roughness: 0.92, side: THREE.DoubleSide });
}
