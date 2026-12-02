import * as THREE from "three";
import { createBoneMaterial, createNailMaterial, createThreadMaterial, createWoundMaterial } from "./materials";

/**
 * Procedural finger animation for the WebXR generic hand. That model stores every joint as a direct
 * child of the armature (no bone hierarchy, joint poses in hand space), so curling a finger is done
 * here with forward kinematics: each joint rotates every segment after it.
 *
 * Bind space of the model: fingers point to -y, the wrist cut is the top (+y), the palm faces -x.
 */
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
        _v.subVectors(c.restP[i], c.restP[i - 1]).applyQuaternion(_a);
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
  return { chains, tips: FINGERS.map((f) => chains[f].bones[chains[f].bones.length - 1]), topY, palmCenter, apply };
}

// ---------------------------------------------------------------- attachments

const NAILS: Record<FingerName, { len: number; broken: number }> = {
  thumb: { len: 0.018, broken: 0.7 },
  index: { len: 0.03, broken: 0.15 },
  middle: { len: 0.012, broken: 1 },
  ring: { len: 0.032, broken: 0.35 },
  pinky: { len: 0.024, broken: 0.6 },
};

/** A long claw-like nail with a jagged broken tip, built along +y, normal +z. */
function nailGeometry(width: number, length: number, broken: number, seed: number) {
  const s = new THREE.Shape();
  const w = width / 2;
  const rnd = (k: number) => {
    const x = Math.sin(seed * 91.7 + k * 13.3) * 43758.5;
    return x - Math.floor(x);
  };
  s.moveTo(-w, 0);
  s.quadraticCurveTo(-w * 1.0, length * 0.45, -w * 0.22, length * (0.92 - broken * 0.2));
  // Jagged break across the tip.
  const steps = 5;
  for (let i = 1; i < steps; i++) {
    const x = -w * 0.22 + (w * 0.44 * i) / steps;
    s.lineTo(x, length * (0.84 + rnd(i) * 0.16 - broken * 0.2 * rnd(i + 7)));
  }
  s.lineTo(w * 0.22, length * (0.9 - broken * 0.25));
  s.quadraticCurveTo(w * 1.0, length * 0.45, w, 0);
  s.lineTo(-w, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0004, bevelSegments: 1, curveSegments: 6 });
  // Curl the nail down over the fingertip like a claw, and arch it across.
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = Math.max(0, y / length);
    // A lengthwise crack (a sunken groove off-center) and a lifted, uneven surface.
    const crackX = (rnd(11) - 0.5) * w * 0.8 + t * w * 0.25 * (rnd(12) - 0.5);
    const crack = t > 0.3 ? Math.exp(-((x - crackX) * (x - crackX)) / (w * w * 0.006)) * 0.0007 : 0;
    const lumpy = (Math.sin(x * 900 + seed) * Math.sin(y * 700 + seed * 3)) * 0.00025;
    p.setZ(i, z - t * t * length * 0.4 - (x * x) / (w * w) * 0.0016 - crack + lumpy);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Black broken nails on the distal bones, crude X stitches around the wrist, and a ragged wet stump
 * with a bone end at the cut. Everything is parented so it follows the procedural pose.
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
    // Short, uneven, cracked nails (about 0.6 of the old claw length), not costume talons.
    const geo = nailGeometry(side * 1.2, (segLen * 0.75 + len + 0.01) * 0.6, broken, fi + 1);
    const nail = new THREE.Mesh(geo, nailMat);
    nail.castShadow = true;
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(dir, dorsal), dir, dorsal);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    const center = pd.clone().addScaledVector(dir, segLen * 0.25).addScaledVector(dorsal, up * 0.95 + 0.0004);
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
  stump.position.set(cx, top - 0.003, cz);
  armature.add(stump);
  const wound = createWoundMaterial();
  // Ragged meat cap.
  const cap = new THREE.Shape();
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const j = 0.9 + Math.sin(i * 7.3) * 0.06 + Math.sin(i * 3.1 + 1) * 0.05;
    const x = Math.cos(a) * rx * j;
    const y = Math.sin(a) * rz * j;
    if (i === 0) cap.moveTo(x, y);
    else cap.lineTo(x, y);
  }
  const capGeo = new THREE.ExtrudeGeometry(cap, { depth: 0.002, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.002, bevelSegments: 2 });
  const capMesh = new THREE.Mesh(capGeo, wound);
  capMesh.rotation.x = -Math.PI / 2;
  capMesh.castShadow = true;
  stump.add(capMesh);
  // Torn skin flaps hanging over the cut.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + Math.sin(i * 2.7) * 0.3;
    const flap = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.012 + (i % 3) * 0.004, 3), wound);
    flap.position.set(Math.cos(a) * rx * 1.02, 0.005, Math.sin(a) * rz * 1.02);
    flap.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
    stump.add(flap);
  }
  // The bone ends (radius and ulna): small, stained, sunk in the meat and half hidden by torn flesh.
  const boneMat = createBoneMaterial();
  [
    [rx * 0.1, rz * 0.35, 0.003],
    [-rx * 0.15, -rz * 0.4, 0.0026],
  ].forEach(([bx, bz, r], k) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 1.1, 0.008, 7), boneMat);
    b.position.set(bx, 0.0025, bz);
    b.rotation.set(0.25 * (k ? -1 : 1), 0, 0.2);
    stump.add(b);
    // Ragged meat lumps around and over the bone end.
    for (let j = 0; j < 4; j++) {
      const a = j * 1.7 + k;
      const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.9 + (j % 2) * 0.4), 0), wound);
      lump.position.set(bx + Math.cos(a) * r * 1.1, 0.005 + (j % 2) * 0.0015, bz + Math.sin(a) * r * 1.1);
      lump.scale.set(1, 0.6, 1);
      stump.add(lump);
    }
  });
  // More torn flaps across the cut so no clean disc reads as an eye.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.4;
    const flap = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.009, 3), wound);
    flap.position.set(Math.cos(a) * rx * 0.5, 0.006, Math.sin(a) * rz * 0.5);
    flap.rotation.set(Math.sin(a * 3) * 1.2, a, Math.cos(a * 2) * 1.2);
    stump.add(flap);
  }
  // Crude X stitches across a seam just below the cut.
  const thread = createThreadMaterial();
  const stitchGeo = new THREE.CylinderGeometry(0.00055, 0.00055, 0.013, 4);
  const seamY = -0.011;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.2;
    const px = Math.cos(a) * rx * 1.08;
    const pz = Math.sin(a) * rz * 1.06;
    const tangent = new THREE.Vector3(-Math.sin(a) * rx, 0, Math.cos(a) * rz).normalize();
    for (const tilt of [0.75, -0.75]) {
      const st = new THREE.Mesh(stitchGeo, thread);
      st.position.set(px, seamY, pz);
      const axis = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize(), tilt + Math.sin(i * 5.1) * 0.25);
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      stump.add(st);
    }
  }
  // Puckered dark seam line.
  const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 4, 40), wound);
  seam.scale.set(rx * 1.05, rz * 1.04, rx * 1.05);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = seamY;
  stump.add(seam);
  return { stump };
}

/** Rest pose, helpers to blend poses. */
export function pose(flex: [number, number, number], spread = 0): FingerPose {
  return { flex, spread };
}
export function allFingers(p: FingerPose): HandPose {
  return { thumb: { ...p, flex: [...p.flex] }, index: { ...p, flex: [...p.flex] }, middle: { ...p, flex: [...p.flex] }, ring: { ...p, flex: [...p.flex] }, pinky: { ...p, flex: [...p.flex] } } as HandPose;
}
