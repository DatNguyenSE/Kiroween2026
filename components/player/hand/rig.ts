import * as THREE from "three";
import { createBoneMaterial, createNailMaterial, createWoundMaterial } from "./materials";

/**
 * Procedural finger animation for the WebXR generic hand. That model stores every joint as a direct
 * child of the armature (no bone hierarchy, joint poses in hand space), so curling a finger is done
 * here with forward kinematics: each joint rotates every segment after it.
 *
 * Bind space of the model: fingers point to -y, the wrist cut is the top (+y), the palm faces -x.
 *
 * The fingers are made uncanny here: every phalanx is LONG times longer than the model's and the
 * finger bones are scaled THIN across, so the skin follows (gaunt, a little too long).
 */
const LONG = 1.22;
const THIN = 0.74;
export const PALM_N = new THREE.Vector3(-1, 0, 0);

const CHAINS: Record<FingerName, string[]> = {
  thumb: ["thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip"],
  index: ["index-finger-metacarpal", "index-finger-phalanx-proximal", "index-finger-phalanx-intermediate", "index-finger-phalanx-distal", "index-finger-tip"],
  middle: ["middle-finger-metacarpal", "middle-finger-phalanx-proximal", "middle-finger-phalanx-intermediate", "middle-finger-phalanx-distal", "middle-finger-tip"],
  ring: ["ring-finger-metacarpal", "ring-finger-phalanx-proximal", "ring-finger-phalanx-intermediate", "ring-finger-phalanx-distal", "ring-finger-tip"],
  pinky: ["pinky-finger-metacarpal", "pinky-finger-phalanx-proximal", "pinky-finger-phalanx-intermediate", "pinky-finger-phalanx-distal", "pinky-finger-tip"],
};
export type FingerName = "thumb" | "index" | "middle" | "ring" | "pinky";
export const FINGERS: FingerName[] = ["thumb", "index", "middle", "ring", "pinky"];

/** Flex in radians per joint (proximal, intermediate, distal; positive curls toward the palm) and spread. */
export interface FingerPose {
  flex: [number, number, number];
  spread: number;
}
export type HandPose = Record<FingerName, FingerPose>;

interface Chain {
  bones: THREE.Object3D[];
  restP: THREE.Vector3[];
  restQ: THREE.Quaternion[];
  spreadSign: number;
}

export interface HandRig {
  chains: Record<FingerName, Chain>;
  tips: THREE.Object3D[];
  topY: number;
  palmCenter: THREE.Vector3;
  /** Bind-pose fingertip and knuckle positions, for the skin shader. */
  tipRest: THREE.Vector3[];
  jointRest: THREE.Vector3[];
  apply(pose: HandPose): void;
}

const _a = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _ax = new THREE.Vector3();

export function buildRig(root: THREE.Object3D, mesh: THREE.SkinnedMesh): HandRig {
  const byName = new Map<string, THREE.Object3D>();
  root.traverse((o) => byName.set(o.name, o));
  const middleZ = byName.get("middle-finger-phalanx-proximal")?.position.z ?? 0;
  const chains = {} as Record<FingerName, Chain>;
  for (const f of FINGERS) {
    const bones = CHAINS[f].map((n) => {
      const b = byName.get(n);
      if (!b) throw new Error(`Hand model is missing the joint ${n}.`);
      return b;
    });
    const z = bones[1].position.z;
    chains[f] = {
      bones,
      restP: bones.map((b) => b.position.clone()),
      restQ: bones.map((b) => b.quaternion.clone()),
      spreadSign: f === "middle" ? 0 : Math.sign(z - middleZ) || 1,
    };
  }
  const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  let topY = -Infinity;
  for (let i = 0; i < pos.count; i++) topY = Math.max(topY, pos.getY(i));
  const palmCenter = new THREE.Vector3()
    .add(chains.index.restP[1])
    .add(chains.pinky.restP[1])
    .add(byName.get("wrist")?.position ?? new THREE.Vector3())
    .multiplyScalar(1 / 3);

  const apply = (pose: HandPose) => {
    for (const f of FINGERS) {
      const c = chains[f];
      const p = pose[f];
      _a.identity();
      const n = c.bones.length;
      let prev = c.restP[0];
      const cur: THREE.Vector3[] = [c.restP[0]];
      c.bones[0].position.copy(c.restP[0]);
      c.bones[0].quaternion.copy(c.restQ[0]);
      for (let i = 1; i < n; i++) {
        _v.subVectors(c.restP[i], c.restP[i - 1]);
        if (i >= 2) _v.multiplyScalar(LONG);
        _v.applyQuaternion(_a);
        const at = prev.clone().add(_v);
        cur.push(at);
        prev = at;
        if (i < n - 1) {
          _d.subVectors(c.restP[i + 1], c.restP[i]).normalize().applyQuaternion(_a);
          _n.copy(PALM_N).applyQuaternion(_a);
          _ax.crossVectors(_d, _n).normalize();
          const k = Math.min(i - 1, 2);
          _r.setFromAxisAngle(_ax, p.flex[k]);
          _a.premultiply(_r);
          if (i === 1 && p.spread !== 0 && c.spreadSign !== 0) {
            _r.setFromAxisAngle(_n, p.spread * c.spreadSign * (f === "thumb" ? 0.6 : 1));
            _a.premultiply(_r);
          }
        }
        c.bones[i].position.copy(at);
        c.bones[i].quaternion.copy(c.restQ[i]).premultiply(_a);
      }
    }
  };
  // Thin every phalanx across its own length axis (the skin bound to it gets gaunt).
  for (const f of FINGERS) {
    const c = chains[f];
    for (let i = 1; i < c.bones.length - 1; i++) {
      const d = _d.subVectors(c.restP[i + 1], c.restP[i]).applyQuaternion(c.restQ[i].clone().invert());
      const ax = Math.abs(d.x) > Math.abs(d.y) ? (Math.abs(d.x) > Math.abs(d.z) ? 0 : 2) : Math.abs(d.y) > Math.abs(d.z) ? 1 : 2;
      const sc = [THIN, THIN, THIN];
      sc[ax] = LONG;
      c.bones[i].scale.set(sc[0], sc[1], sc[2]);
    }
  }
  const tipRest = FINGERS.map((f) => chains[f].restP[chains[f].restP.length - 1].clone());
  const jointRest = FINGERS.flatMap((f) => chains[f].restP.slice(1, -1).map((p) => p.clone()));
  return { chains, tips: FINGERS.map((f) => chains[f].bones[chains[f].bones.length - 1]), topY, palmCenter, tipRest, jointRest, apply };
}

// ---------------------------------------------------------------- attachments
const NAILS: Record<FingerName, { len: number; broken: number }> = {
  thumb: { len: 0.02, broken: 0.7 },
  index: { len: 0.034, broken: 0.2 },
  middle: { len: 0.014, broken: 1 },
  ring: { len: 0.036, broken: 0.4 },
  pinky: { len: 0.026, broken: 0.65 },
};
const rand = (seed: number, k: number) => {
  const x = Math.sin(seed * 91.7 + k * 13.3) * 43758.5;
  return x - Math.floor(x);
};
/** A long thick nail with a jagged broken tip, built along +y, normal +z, yellow horn at the bed to black at the tip. */
function nailGeometry(width: number, length: number, broken: number, seed: number) {
  const s = new THREE.Shape();
  const w = width / 2;
  const rnd = (k: number) => rand(seed, k);
  s.moveTo(-w, 0);
  s.quadraticCurveTo(-w * 1.02, length * 0.5, -w * 0.3, length * (0.92 - broken * 0.2));
  // Jagged break across the tip.
  const steps = 6;
  for (let i = 1; i < steps; i++) {
    const x = -w * 0.3 + (w * 0.6 * i) / steps;
    s.lineTo(x, length * (0.8 + rnd(i) * 0.2 - broken * 0.25 * rnd(i + 7)));
  }
  s.lineTo(w * 0.3, length * (0.88 - broken * 0.3));
  s.quadraticCurveTo(w * 1.02, length * 0.5, w, 0);
  s.lineTo(-w, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.0016, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0004, bevelSegments: 1, curveSegments: 6 });
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const yellow = new THREE.Color("#6b5a24");
  const brown = new THREE.Color("#2a1d0c");
  const black = new THREE.Color("#080605");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = Math.max(0, y / length);
    // A lengthwise crack, ridges along the nail and an uneven lifted surface.
    const crackX = (rnd(11) - 0.5) * w * 0.8 + t * w * 0.25 * (rnd(12) - 0.5);
    const crack = t > 0.25 ? Math.exp(-((x - crackX) * (x - crackX)) / (w * w * 0.006)) * 0.0008 : 0;
    const ridge = Math.sin((x / w) * 14 + seed) * 0.00012;
    const lumpy = Math.sin(x * 900 + seed) * Math.sin(y * 700 + seed * 3) * 0.0003;
    p.setZ(i, z - t * t * length * 0.45 - ((x * x) / (w * w)) * 0.0018 - crack + ridge + lumpy);
    const n = 0.75 + 0.5 * rand(seed + i * 0.37, 3);
    c.copy(yellow).lerp(brown, Math.min(1, t * 1.6)).lerp(black, Math.max(0, t * 1.4 - 0.4)).multiplyScalar(n);
    if (crack > 0.0003) c.multiplyScalar(0.25);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/** Per-vertex wet meat colours: near-black clots, dark maroon, a few fresher red fibres. */
function paintMeat(g: THREE.BufferGeometry, seed: number, fat = 0) {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const r = rand(seed + p.getX(i) * 300 + p.getZ(i) * 170, i % 7);
    if (r < 0.45) c.setRGB(0.012, 0.002, 0.002);
    else if (r < 0.88) c.setRGB(0.035 + r * 0.02, 0.004, 0.004);
    else c.setRGB(0.09, 0.008, 0.007);
    if (fat > 0 && rand(seed, i) < fat) c.setRGB(0.14, 0.11, 0.07);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
/**
 * Long yellow-black broken nails on the distal bones, and a ragged torn stump at the wrist cut: a
 * jagged ring of torn skin and meat, a lumpy wet core, two pale bone ends and a few torn tendons.
 * No stitches and no neat cap. Everything is parented so it follows the procedural pose.
 */
export function attachHorror(rig: HandRig, mesh: THREE.SkinnedMesh, armature: THREE.Object3D) {
  const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const nailMat = createNailMaterial();
  const v = new THREE.Vector3();
  FINGERS.forEach((f, fi) => {
    const c = rig.chains[f];
    const n = c.bones.length;
    const pd = c.restP[n - 2];
    const pt = c.restP[n - 1];
    const dir = new THREE.Vector3().subVectors(pt, pd);
    const segLen = dir.length();
    dir.normalize();
    const dorsal = PALM_N.clone().negate();
    dorsal.addScaledVector(dir, -dorsal.dot(dir)).normalize();
    // Skin surface height above the bone axis on the back of the finger, and finger width.
    let up = 0.006;
    let side = 0.006;
    const across = new THREE.Vector3().crossVectors(dir, dorsal);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).sub(pd);
      const along = v.dot(dir);
      if (along < segLen * 0.2 || along > segLen * 1.3) continue;
      const radial = v.clone().addScaledVector(dir, -along);
      if (radial.length() > 0.016) continue;
      up = Math.max(up, radial.dot(dorsal));
      side = Math.max(side, Math.abs(radial.dot(across)));
    }
    const { len, broken } = NAILS[f];
    const geo = nailGeometry(side * 1.25, (segLen * 0.75 + len + 0.01) * 0.85, broken, fi + 1);
    const nail = new THREE.Mesh(geo, nailMat);
    nail.castShadow = true;
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(dir, dorsal), dir, dorsal);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    const center = pd.clone().addScaledVector(dir, segLen * 0.2).addScaledVector(dorsal, up * 0.95 + 0.0004);
    const inv = c.restQ[n - 2].clone().invert();
    nail.position.copy(center.sub(pd).applyQuaternion(inv));
    nail.quaternion.copy(inv.multiply(q));
    c.bones[n - 2].add(nail);
  });
  // Wrist cross-section near the cut, measured from the mesh.
  const top = rig.topY;
  let cx = 0;
  let cz = 0;
  let count = 0;
  let rx = 0;
  let rz = 0;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < top - 0.014) continue;
    cx += pos.getX(i);
    cz += pos.getZ(i);
    count++;
  }
  cx /= Math.max(count, 1);
  cz /= Math.max(count, 1);
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < top - 0.014) continue;
    rx = Math.max(rx, Math.abs(pos.getX(i) - cx));
    rz = Math.max(rz, Math.abs(pos.getZ(i) - cz));
  }
  rx = Math.max(rx, 0.012);
  rz = Math.max(rz, 0.02);
  const stump = new THREE.Group();
  stump.position.set(cx, top - 0.004, cz);
  armature.add(stump);
  const wound = createWoundMaterial();
  // Torn ring: an open tube whose top edge is ripped to uneven heights and flares outward.
  const ringGeo = new THREE.CylinderGeometry(1, 1, 1, 30, 3, true);
  {
    const p = ringGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const h = p.getY(i) + 0.5; // 0 at the bottom, 1 at the top
      const k = Math.round(((a + Math.PI) / (Math.PI * 2)) * 30);
      const tear = h * (0.004 + rand(k, 2) * 0.011 + (k % 4 === 0 ? 0.008 : 0));
      const flare = 1 + h * (0.06 + rand(k, 5) * 0.16);
      p.setXYZ(i, Math.cos(a) * rx * flare, -0.006 + h * 0.004 + tear, Math.sin(a) * rz * flare);
    }
    ringGeo.computeVertexNormals();
    paintMeat(ringGeo, 3);
  }
  const ring = new THREE.Mesh(ringGeo, wound);
  ring.castShadow = true;
  stump.add(ring);
  // Lumpy wet core of meat filling the cut.
  const coreGeo = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  {
    const p = coreGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const bump = 0.55 + rand(Math.round(x * 40) * 7 + Math.round(z * 40), 1) * 0.9;
      p.setXYZ(i, x * rx * 0.98, y * 0.006 * bump, z * rz * 0.98);
    }
    coreGeo.computeVertexNormals();
    paintMeat(coreGeo, 9, 0.08);
  }
  const core = new THREE.Mesh(coreGeo, wound);
  core.position.y = -0.002;
  stump.add(core);
  // The bone ends (radius and ulna): pale stubs that stick out of the meat with a broken, slanted end.
  const boneMat = createBoneMaterial();
  [
    [rx * 0.15, rz * 0.38, 0.0034, 0.014],
    [-rx * 0.2, -rz * 0.42, 0.0029, 0.009],
  ].forEach(([bx, bz, r, h], k) => {
    const g = new THREE.CylinderGeometry(r * 0.9, r * 1.1, h, 9, 1, false);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + p.getX(i) * 0.9 + (rand(k + 4, i) - 0.5) * 0.002);
    g.computeVertexNormals();
    const b = new THREE.Mesh(g, boneMat);
    b.position.set(bx, h * 0.35, bz);
    b.rotation.set(0.2 * (k ? -1 : 1), 0, 0.15);
    b.castShadow = true;
    stump.add(b);
  });
  // A few torn tendons and veins hanging out.
  for (let i = 0; i < 5; i++) {
    const a = i * 1.37 + 0.3;
    const len = 0.008 + rand(i, 9) * 0.012;
    const g = paintMeat(new THREE.CylinderGeometry(0.0007, 0.0012, len, 5), 20 + i, i % 2 ? 0.5 : 0);
    g.translate(0, len / 2, 0);
    const t = new THREE.Mesh(g, wound);
    t.position.set(Math.cos(a) * rx * 0.55, 0, Math.sin(a) * rz * 0.55);
    t.rotation.set(Math.sin(a * 2) * 0.9, 0, Math.cos(a * 3) * 0.9);
    stump.add(t);
  }
  return { stump };
}
/** Rest pose, helpers to blend poses. */
export function pose(flex: [number, number, number], spread = 0): FingerPose {
  return { flex, spread };
}
export function allFingers(p: FingerPose): HandPose {
  return { thumb: { ...p, flex: [...p.flex] }, index: { ...p, flex: [...p.flex] }, middle: { ...p, flex: [...p.flex] }, ring: { ...p, flex: [...p.flex] }, pinky: { ...p, flex: [...p.flex] } } as HandPose;
}
