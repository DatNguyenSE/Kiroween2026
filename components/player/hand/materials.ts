import * as THREE from "three";

/**
 * Horror materials for the severed hand. The skin is procedural: veins, dirt, livor, cracked knuckles
 * and blood are computed in the fragment shader from the bind-pose position, so they stay glued to the
 * skin while the fingers move. The table and the envelope use the project's real photos.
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
  /** Distance of the screen glass from the camera; 0 turns the press off. Vertices past it are flattened. */
  uGlass: { value: number };
  uTips: { value: THREE.Vector3[] };
  uJoints: { value: THREE.Vector3[] };
}
export const SKIN_JOINTS = 15;
/**
 * Dead skin: mottled grey-green, purple livor pooled in the fingertips, knuckles and palm, dark veins
 * under the surface, dry cracked knuckles, grime in the creases, a wet sheen only where blood is.
 * `topY` is the bind-pose height of the wrist cut (the top of the mesh); `tips` and `joints` are the
 * bind-pose fingertip and knuckle positions. At the impact the vertex shader flattens everything that
 * passes the glass plane and the fragment shader blanches the pressed skin.
 */
export function createSkinMaterial(topY: number, tips: THREE.Vector3[] = [], joints: THREE.Vector3[] = []): { material: THREE.MeshPhysicalMaterial; uniforms: SkinUniforms } {
  const pad = (a: THREE.Vector3[], n: number) => Array.from({ length: n }, (_, i) => (a[i] ?? a[a.length - 1] ?? new THREE.Vector3(9, 9, 9)).clone());
  const uniforms: SkinUniforms = { uTopY: { value: topY }, uImpact: { value: 0 }, uGlass: { value: 0 }, uTips: { value: pad(tips, 5) }, uJoints: { value: pad(joints, SKIN_JOINTS) } };
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#ffffff"),
    roughness: 0.75,
    metalness: 0,
    clearcoat: 0.1,
    clearcoatRoughness: 0.5,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "uniform float uGlass;\nvarying vec3 vObjPos;\nvarying vec3 vObjN;\nvarying float vPress;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObjPos = position;\nvObjN = normal;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vPress = 0.0;
if (uGlass > 0.0) {
  float over = mvPosition.z + uGlass;
  vPress = smoothstep(-0.007, 0.0, over);
  if (over > 0.0) {
    mvPosition.z = -uGlass - over * 0.03;
    mvPosition.xy *= 1.0 + over * 1.6;
    gl_Position = projectionMatrix * mvPosition;
  }
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `varying vec3 vObjPos;
varying vec3 vObjN;
varying float vPress;
uniform float uTopY;
uniform float uImpact;
uniform vec3 uTips[5];
uniform vec3 uJoints[${SKIN_JOINTS}];
${NOISE}
float gBlood; float gHeight; float gDry;
void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  vec3 p = vObjPos;
  vec3 n = normalize(vObjN);
  float dorsal = smoothstep(-0.1, 0.6, n.x);              // back of the hand faces +x in bind space
  float palmSide = 1.0 - dorsal;
  float dTip = 1.0; for (int i = 0; i < 5; i++) dTip = min(dTip, distance(p, uTips[i]));
  float dJ = 1.0; for (int i = 0; i < ${SKIN_JOINTS}; i++) dJ = min(dJ, distance(p, uJoints[i]));
  float tips = smoothstep(0.034, 0.004, dTip);
  float knuck = smoothstep(0.016, 0.004, dJ);
  float mott = hFbm(p * 60.0);
  float big = hFbm(p * 13.0 + 3.1);
  // Base: grey-green dead skin, sallow and greenish patches, never pink.
  vec3 skin = vec3(0.17, 0.19, 0.15);
  skin = mix(skin, vec3(0.11, 0.155, 0.09), smoothstep(0.42, 0.72, hFbm(p * 28.0 + 4.4)) * 0.85);
  skin = mix(skin, vec3(0.22, 0.20, 0.12), smoothstep(0.55, 0.8, big) * 0.5);
  skin = mix(skin, vec3(0.13, 0.14, 0.15), smoothstep(0.5, 0.75, hFbm(p * 40.0 + 7.0)) * 0.6);
  // Livor mortis: purple pooled blood in the fingertips, around the knuckles and on the palm.
  float livor = tips * (0.75 + 0.25 * mott) + knuck * 0.55 * smoothstep(0.3, 0.6, hFbm(p * 50.0)) + palmSide * smoothstep(0.45, 0.7, hFbm(p * 22.0 + 2.0)) * 0.7;
  skin = mix(skin, vec3(0.17, 0.05, 0.15), clamp(livor, 0.0, 1.0) * 0.8);
  skin = mix(skin, vec3(0.06, 0.02, 0.06), tips * tips * 0.55);
  skin *= 0.55 + mott * 0.7;
  // Veins: dark branching cords under the skin, on the back of the hand and the wrist.
  float vn = abs(hNoise(vec3(p.x * 38.0, p.y * 14.0, p.z * 38.0)) * 2.0 - 1.0);
  float vn2 = abs(hNoise(vec3(p.x * 75.0 + 5.0, p.y * 26.0, p.z * 75.0)) * 2.0 - 1.0);
  float vein = (1.0 - smoothstep(0.0, 0.1, vn)) * 0.9 + (1.0 - smoothstep(0.0, 0.06, vn2)) * 0.5;
  vein *= (0.08 + dorsal * 0.92) * smoothstep(-0.05, -0.02, p.y);
  skin = mix(skin, vec3(0.03, 0.05, 0.08), clamp(vein, 0.0, 1.0) * 0.85);
  // Dry cracked knuckles: pale flaking skin with dark splits across the finger.
  float crack = 1.0 - smoothstep(0.0, 0.14, abs(hNoise(vec3(p.x * 60.0, p.y * 130.0, p.z * 60.0)) * 2.0 - 1.0));
  float kd = knuck * dorsal;
  gDry = kd;
  skin = mix(skin, vec3(0.30, 0.29, 0.24) * (0.6 + mott * 0.5), kd * 0.45);
  skin = mix(skin, vec3(0.03, 0.015, 0.01), kd * crack * 0.5);
  // Grime: almost black-brown in the creases, the palm lines and around the nails.
  float crease = knuck * palmSide * (1.0 - smoothstep(0.0, 0.12, abs(hNoise(vec3(p.x * 55.0, p.y * 130.0, p.z * 55.0)) * 2.0 - 1.0)));
  float dirt = smoothstep(0.52, 0.8, hFbm(p * 95.0 + 1.7)) * (0.4 + palmSide * 0.6) + tips * 0.35 * smoothstep(0.4, 0.7, hFbm(p * 140.0)) + crease;
  skin = mix(skin, vec3(0.04, 0.03, 0.015), clamp(dirt, 0.0, 1.0) * 0.85);
  // Blood: soaked at the wrist cut, with drips running down toward the fingers.
  float streak = hNoise(vec3(p.x * 90.0, 0.0, p.z * 90.0));
  float drip = pow(streak, 3.0) * 0.07;
  float edge = uTopY - 0.03 - drip + (hNoise(p * 160.0) - 0.5) * 0.01;
  gBlood = smoothstep(edge - 0.003, edge + 0.002, p.y);
  // At the impact the palm is smeared with blood.
  float palm = palmSide * smoothstep(0.48, 0.7, hFbm(p * 26.0) + uImpact * 0.1) * uImpact;
  gBlood = max(gBlood, palm * 0.9);
  vec3 blood = mix(vec3(0.025, 0.001, 0.001), vec3(0.11 + uImpact * 0.05, 0.004, 0.003), hFbm(p * 120.0));
  diffuseColor.rgb = mix(skin, blood, gBlood);
  // The wrist sinks into bruised darkness toward the cut, so the stump never reads in the light.
  diffuseColor.rgb *= mix(1.0, 0.3, smoothstep(uTopY - 0.06, uTopY - 0.01, p.y));
  // Pressed on the glass: the skin goes pale and bloodless where it touches, with a dark ring around it.
  float ring = smoothstep(0.0, 0.5, vPress) * (1.0 - smoothstep(0.5, 1.0, vPress));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.26, 0.22) * (0.55 + mott * 0.7), smoothstep(0.6, 1.0, vPress) * 0.55 * (1.0 - gBlood * 0.6));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.04, 0.06), clamp(vein + dirt * 0.5, 0.0, 1.0) * smoothstep(0.6, 1.0, vPress) * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.03, 0.08), ring * 0.7);
  gHeight = vein * 0.9 + mott * 0.3 + dirt * 0.15 + kd * crack * -0.6 + hNoise(p * 260.0) * 0.07 - gBlood * 0.2;
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = mix(0.55 + hNoise(vObjPos * 140.0) * 0.4 + gDry * 0.2, 0.08, max(gBlood, vPress * 0.12));`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{
  float hh = gHeight * 0.0022;
  vec3 dpdx = dFdx(-vViewPosition); vec3 dpdy = dFdy(-vViewPosition);
  float dhx = dFdx(hh); float dhy = dFdy(hh);
  vec3 r1 = cross(dpdy, normal); vec3 r2 = cross(normal, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  normal = normalize(abs(det) * normal - grad);
  normal = normalize(mix(normal, vec3(0.0, 0.0, 1.0), smoothstep(0.7, 1.0, vPress) * 0.45));
}`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat = mix(0.04, 0.9, max(gBlood, vPress * 0.12));
material.clearcoatRoughness = mix(0.6, 0.08, max(gBlood, vPress * 0.5));
#endif`,
      );
  };
  material.customProgramCacheKey = () => "wd-hand-skin-3";
  return { material, uniforms };
}
/** Yellow-black horn nails; the colour gradient is baked into vertex colours by the nail geometry. */
export function createNailMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 });
}
/** Torn meat and dark wet blood at the stump; per-vertex colour from the geometry, very glossy. */
export function createWoundMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.35 });
}
export function createBloodPoolMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: "#1e0202", roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, polygonOffset: true, polygonOffsetFactor: -2 });
}
export function createBoneMaterial() {
  return new THREE.MeshStandardMaterial({ color: "#b8ab8c", roughness: 0.7 });
}
export const TABLE_URL = "/photo/spirit/table.webp";
export const PAPER_URL = "/photo/envelope/body.webp";
export const FLAP_URL = "/photo/envelope/flap.webp";
/** Dark worn planks: the spirit board's real table photo, also used as a bump and roughness map. */
export function createTableMaterial(map?: THREE.Texture) {
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  return new THREE.MeshStandardMaterial({ color: "#ffffff", map: map ?? null, bumpMap: map ?? null, bumpScale: 2, roughness: 0.82 });
}
/** Aged torn paper (real photo with its own cut-out alpha), dimmed so it never glows white. */
export function createPaperMaterial(map?: THREE.Texture) {
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ color: "#a8957a", map: map ?? null, alphaTest: 0.45, roughness: 0.95, side: THREE.DoubleSide });
}
