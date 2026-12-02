"use client";

import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type RootState } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { ChromaticAberration, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import { BlendFunction, type ChromaticAberrationEffect } from "postprocessing";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createBloodPoolMaterial, createPaperMaterial, createSkinMaterial, createTableMaterial } from "./materials";
import { allFingers, attachHorror, buildRig, FINGERS, pose, type FingerName, type HandPose, type HandRig } from "./rig";
import type { SkinUniforms } from "./materials";
import { HAND_MS, jitter, normalizedMs, smooth } from "./timeline";

/**
 * The three.js scene of the Hand_Scare: a severed hand under one hard top spotlight on a dark table.
 * Loaded only in the browser (`next/dynamic`, `ssr: false`). Time comes from `clock.start`, set by
 * HandScare when this scene reports ready; until then the first emerge frame is held.
 */
export const HAND_MODEL_URL = "/models/hand/right.glb";

export interface HandClock {
  start: number | null;
}

interface Props {
  clock: MutableRefObject<HandClock>;
  speed: number;
  reduced: boolean;
  onReady: () => void;
  onError: () => void;
  /** Dev review only: hold the timeline at this speed-1 millisecond. */
  debugAtMs?: number | null;
  /** Called from the render loop in the first frame that shows the impact (the leap has ended). */
  onImpactFrame?: () => void;
}

const CAM_POS = new THREE.Vector3(0, 0.16, 0.5);
const CAM_LOOK = new THREE.Vector3(0, 0.025, -0.08);
const CAM_FWD = CAM_LOOK.clone().sub(CAM_POS).normalize();
const ENV_FRONT_Z = -0.17;

// Hand orientations (armature axes: palm normal -x, fingers -y).
const Q_DOWN = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
const Q_FACE = (() => {
  const toCam = CAM_FWD.clone().negate();
  const up = new THREE.Vector3(0, 1, 0);
  const camUp = up.clone().addScaledVector(CAM_FWD, -up.dot(CAM_FWD)).normalize();
  const x = toCam.clone().negate();
  const y = camUp.clone().negate();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
})();
const AX_X = new THREE.Vector3(1, 0, 0);
/** Rear-up tilt at the freeze: negative lifts the clawed fingertips toward the lens (positive showed the stump). */
const REAR = -0.95;
const RIM_OFF = new THREE.Vector3(0.12, 0.16, -0.32);
const _lp = new THREE.Vector3();
const _front = new THREE.Vector3(0.1, 0.62, 0.3);
const AX_Y = new THREE.Vector3(0, 1, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);

function lerpPose(a: HandPose, b: HandPose, t: number, out: HandPose) {
  for (const f of FINGERS) {
    for (let k = 0; k < 3; k++) out[f].flex[k] = a[f].flex[k] + (b[f].flex[k] - a[f].flex[k]) * t;
    out[f].spread = a[f].spread + (b[f].spread - a[f].spread) * t;
  }
  return out;
}

const SEED: Record<FingerName, number> = { thumb: 1, index: 2, middle: 3, ring: 4, pinky: 5 };
const GAIT_OFF: Record<FingerName, number> = { thumb: 2.2, index: 0, middle: Math.PI, ring: 0.4, pinky: Math.PI + 0.5 };

/** Spasms inside the envelope: fast irregular clawing, with sudden clenches. */
function twitchPose(T: number, out: HandPose) {
  const s = T / 1000;
  for (const f of FINGERS) {
    const sd = SEED[f];
    const spasm = jitter(s * 16, sd) * 0.7 + jitter(s * 37, sd + 9) * 0.25;
    const clench = Math.max(0, jitter(s * 5, sd + 3)) * 1.1;
    out[f].flex[0] = 0.25 + spasm * 0.5 + clench * 0.4;
    out[f].flex[1] = 0.55 + spasm * 0.6 + clench;
    out[f].flex[2] = 0.35 + spasm * 0.4 + clench * 0.6;
    out[f].spread = 0.12 + jitter(s * 9, sd + 4) * 0.15;
  }
  return out;
}

/** Spider gait: the hand stands on its fingertips, legs stepping fast and unevenly. */
function crawlPose(T: number, out: HandPose) {
  const s = T / 1000;
  for (const f of FINGERS) {
    const sd = SEED[f];
    const ph = s * Math.PI * 2 * 7.5 + GAIT_OFF[f] + jitter(s * 3, sd) * 1.4;
    const lift = Math.pow(Math.max(0, Math.sin(ph)), 0.7);
    const tw = jitter(s * 30, sd + 7) * 0.12;
    if (f === "thumb") {
      out.thumb.flex = [0.15 + lift * 0.35, 0.45 + tw, 0.35];
      out.thumb.spread = 0.45;
    } else {
      out[f].flex[0] = 0.4 - lift * 0.65 + tw;
      out[f].flex[1] = 0.95 + lift * 0.35 + tw;
      out[f].flex[2] = 0.45 - lift * 0.25;
      out[f].spread = 0.16 + jitter(s * 6, sd + 2) * 0.08;
    }
  }
  return out;
}

const P_CLAW = allFingers(pose([0.05, 0.75, 0.6], 0.3));
P_CLAW.thumb = pose([0.2, 0.6, 0.6], 0.5);
const P_SPLAY = allFingers(pose([-0.2, -0.12, -0.08], 0.38));
P_SPLAY.thumb = pose([-0.1, -0.1, 0], 0.7);

interface Built {
  root: THREE.Object3D;
  rig: HandRig;
  uniforms: SkinUniforms;
  stump: THREE.Object3D;
}
interface FrameState {
  groundY: number;
  lastPool: number;
  poolIdx: number;
  crawlEnd: THREE.Vector3;
  crawlQ: THREE.Quaternion;
  ready: boolean;
}

function fitCamera(camera: THREE.Camera, aspect: number) {
  const cam = camera as THREE.PerspectiveCamera;
  cam.fov = aspect < 0.8 ? 60 : 40;
  cam.near = 0.01;
  cam.far = 5;
  cam.updateProjectionMatrix();
}

function HandScene({ clock, speed, reduced, onReady, debugAtMs, onImpactFrame }: Omit<Props, "onError">) {
  const gltf = useGLTF(HAND_MODEL_URL);
  const { gl, scene, camera, size } = useThree();
  const built = useMemo<Built>(() => {
    const root = cloneSkinned(gltf.scene);
    let mesh: THREE.SkinnedMesh | null = null;
    root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    if (!mesh) throw new Error("The hand model has no skinned mesh.");
    const skinned = mesh as THREE.SkinnedMesh;
    skinned.frustumCulled = false;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    const rig = buildRig(root, skinned);
    const { material, uniforms } = createSkinMaterial(rig.topY);
    skinned.material = material;
    const armature = root.getObjectByName("Armature") ?? root;
    const { stump } = attachHorror(rig, skinned, armature);
    return { root, rig, uniforms, stump };
  }, [gltf]);

  const outer = useRef<THREE.Group>(null);
  const orient = useRef<THREE.Group>(null);
  const flap = useRef<THREE.Mesh>(null);
  const lid = useRef<THREE.Group>(null);
  const spot = useRef<THREE.SpotLight>(null);
  const rim = useRef<THREE.PointLight>(null);
  const pools = useRef<THREE.Group>(null);
  const chroma = useRef<ChromaticAberrationEffect>(null);
  const caOffset = useMemo(() => new THREE.Vector2(0.0012, 0.0008), []);
  const work = useMemo(() => allFingers(pose([0, 0, 0])), []);
  const tmp = useMemo(() => allFingers(pose([0, 0, 0])), []);
  const state = useRef<FrameState>({ groundY: 0.05, lastPool: 0, poolIdx: 0, crawlEnd: new THREE.Vector3(), crawlQ: new THREE.Quaternion(), ready: false });

  const poolMat = useMemo(() => createBloodPoolMaterial(), []);
  const poolGeos = useMemo(
    () =>
      Array.from({ length: 6 }, (_, k) => {
        const sh = new THREE.Shape();
        for (let i = 0; i <= 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const r = 1 + Math.sin(i * (2.3 + k)) * 0.22 + Math.sin(i * 5.1 + k) * 0.12;
          if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        return new THREE.ShapeGeometry(sh);
      }),
    [],
  );
  const flapGeo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.15, 0);
    const pts = 14;
    for (let i = 1; i < pts; i++) {
      const x = -0.15 + (0.3 * i) / pts;
      const tri = 0.11 * (1 - Math.abs(x) / 0.15);
      sh.lineTo(x, -tri * (0.55 + Math.abs(Math.sin(i * 4.7)) * 0.45));
    }
    sh.lineTo(0.15, 0);
    sh.lineTo(-0.15, 0);
    return new THREE.ShapeGeometry(sh);
  }, []);
  const mats = useMemo(() => ({ table: createTableMaterial(), paper: createPaperMaterial() }), []);

  useEffect(() => fitCamera(camera, size.width / size.height), [camera, size]);

  // Compile every program before the first visible frame, then start the clock.
  useEffect(() => {
    if (state.current.ready) return;
    const id = requestAnimationFrame(() => {
      try {
        gl.compile(scene, camera);
      } catch {
        /* a failed compile shows up as a render error */
      }
      state.current.ready = true;
      onReady();
    });
    return () => cancelAnimationFrame(id);
  }, [gl, scene, camera, onReady]);

  const impactCb = useRef(onImpactFrame);
  useEffect(() => {
    impactCb.current = onImpactFrame;
  });
  useFrame((three) => {
    const hit = animateFrame(
      { outer: outer.current, orient: orient.current, flap: flap.current, lid: lid.current, spot: spot.current, rim: rim.current, pools: pools.current, chroma: chroma.current, built, work, tmp, st: state.current, start: clock.current.start, speed, reduced, debugAtMs: debugAtMs ?? null },
      three,
    );
    if (hit && clock.current.start != null) impactCb.current?.();
  });

  return (
    <>
      <color attach="background" args={["#020102"]} />
      <fogExp2 attach="fog" args={["#040306", 0.95]} />
      <ambientLight color="#1c2633" intensity={0.05} />
      {/* The one hard light: a bare bulb straight above the table. */}
      <spotLight
        ref={spot}
        position={[0.03, 0.62, -0.27]}
        angle={0.3}
        penumbra={0.25}
        decay={2}
        distance={3}
        intensity={9}
        color="#efe6da"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-normalBias={0.002}
        shadow-camera-near={0.2}
        shadow-camera-far={2}
      />
      {/* A cold blue back rim that follows the hand, no shadow, so the silhouette reads in the dark. */}
      <pointLight ref={rim} position={[0, 0.12, -0.65]} color="#6f93c4" intensity={0.6} distance={2} decay={2} />

      <mesh rotation-x={-Math.PI / 2} receiveShadow material={mats.table}>
        <planeGeometry args={[3, 3]} />
      </mesh>

      {/* The torn envelope the hand bursts out of. */}
      <group position={[0, 0, -0.27]} rotation-y={0.08}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.002} receiveShadow material={mats.paper}>
          <planeGeometry args={[0.3, 0.2]} />
        </mesh>
        {/* The top panel hinges at the back edge; the hand inside lifts its front. */}
        <group ref={lid} position={[0, 0.004, -0.1]} rotation-x={-0.23}>
          <mesh position-z={0.1} rotation-x={-Math.PI / 2} material={mats.paper} castShadow receiveShadow>
            <planeGeometry args={[0.3, 0.2]} />
          </mesh>
        </group>
        <group position={[0, 0.048, ENV_FRONT_Z + 0.27]}>
          <mesh ref={flap} geometry={flapGeo} rotation-x={-0.25} material={mats.paper} castShadow />
        </group>
        <mesh rotation-x={-Math.PI / 2} position={[0.02, 0.0035, 0.085]} scale={[0.03, 0.012, 1]} geometry={poolGeos[2]} material={poolMat} />
      </group>

      <group ref={pools}>
        {Array.from({ length: 16 }, (_, i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} geometry={poolGeos[i % poolGeos.length]} material={poolMat} visible={false} receiveShadow />
        ))}
      </group>


      <group ref={outer}>
        <group ref={orient}>
          <group position={built.rig.palmCenter.clone().negate()}>
            <primitive object={built.root} />
          </group>
        </group>
      </group>

      <EffectComposer multisampling={0}>
        <ChromaticAberration ref={chroma} offset={caOffset} radialModulation={false} modulationOffset={0} />
        <Noise premultiply blendFunction={BlendFunction.OVERLAY} opacity={0.2} />
        <Vignette offset={0.22} darkness={0.95} eskil={false} />
      </EffectComposer>
    </>
  );
}

interface FrameCtx {
  outer: THREE.Group | null;
  orient: THREE.Group | null;
  flap: THREE.Mesh | null;
  lid: THREE.Group | null;
  spot: THREE.SpotLight | null;
  rim: THREE.PointLight | null;
  pools: THREE.Group | null;
  chroma: ChromaticAberrationEffect | null;
  built: Built;
  work: HandPose;
  tmp: HandPose;
  st: FrameState;
  start: number | null;
  speed: number;
  reduced: boolean;
  debugAtMs: number | null;
}

/** One animation frame of the Hand_Scare (pure three.js, outside React). Returns true once the impact frame is shown. */
function animateFrame(c: FrameCtx, three: RootState): boolean {
  const o = c.outer;
  const q = c.orient;
  if (!o || !q) return false;
  const st = c.st;
  const start = c.start;
  const T = c.debugAtMs != null ? c.debugAtMs : c.reduced ? HAND_MS.leapEnd + 200 : start == null ? 0 : normalizedMs(performance.now() - start, c.speed);
  const s = T / 1000;
  const cam = three.camera as THREE.PerspectiveCamera;
  cam.position.copy(CAM_POS);
  let shake = 0;
  let ca = 0.0012;
  let blur = 0;
  let impact = 0;
  o.scale.set(1, 1, 1);

  if (T < HAND_MS.emergeEnd) {
    // Inside the envelope, palm up, clawing at the torn edge; then it flips out onto the table.
    twitchPose(T, c.work);
    const creep = Math.min(1, T / 450);
    const jerk = Math.floor(creep * 6) / 6;
    const z = -0.275 + (creep * 0.3 + jerk * 0.7) * 0.05;
    const f = smooth((T - 450) / 250);
    if (f <= 0) {
      q.quaternion.setFromAxisAngle(AX_Z, Math.PI).multiply(Q_DOWN);
      o.position.set(Math.sin(s * 40) * 0.002, 0.03, z);
    } else {
      lerpPose(c.work, crawlPose(T, c.tmp), f, c.work);
      q.quaternion.setFromAxisAngle(AX_Z, Math.PI * (1 - f) * 1.0).multiply(Q_DOWN);
      q.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(AX_X, -Math.sin(f * Math.PI) * 0.5));
      o.position.set(0, 0.03 + Math.sin(f * Math.PI) * 0.07, z + (-0.12 - z) * f);
    }
    if (c.flap) c.flap.rotation.x = -0.25 + jitter(s * 22, 3) * 0.12 * (1 - f) - f * 2.2;
    if (c.lid) c.lid.rotation.x = -0.23 - Math.abs(jitter(s * 18, 8)) * 0.05 - f * 0.25;
    shake = 0.0015 + f * 0.006;
    st.groundY = 0.05;
  } else if (T < HAND_MS.crawlEnd) {
    // Spider crawl at the lens, uneven bursts of speed, zig-zag, the camera bobbing with each step.
    const u = (T - HAND_MS.emergeEnd) / (HAND_MS.crawlEnd - HAND_MS.emergeEnd);
    crawlPose(T, c.work);
    const burst = u + Math.sin(u * 19) * 0.025;
    const z = -0.12 + burst * 0.28;
    const x = Math.sin(u * Math.PI * 2.6) * 0.045 + jitter(s * 9, 11) * 0.01;
    const yaw = Math.cos(u * Math.PI * 2.6) * 0.35 + jitter(s * 12, 12) * 0.12;
    q.quaternion.setFromAxisAngle(AX_Y, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(AX_Z, jitter(s * 14, 13) * 0.15)).multiply(Q_DOWN);
    o.position.set(x, st.groundY + Math.abs(Math.sin(s * Math.PI * 15)) * 0.006, z);
    shake = 0.003 + u * 0.006;
    if (c.flap) c.flap.rotation.x = -2.45;
    if (c.lid) c.lid.rotation.x = -0.48;
    st.crawlEnd.copy(o.position);
    st.crawlQ.copy(q.quaternion);
    // Blood drops left behind on the table.
    if (c.pools && T - st.lastPool > 75) {
      st.lastPool = T;
      const m = c.pools.children[st.poolIdx % c.pools.children.length] as THREE.Mesh;
      st.poolIdx++;
      c.built.stump.getWorldPosition(m.position);
      m.position.y = 0.0012;
      const sc = 0.005 + Math.abs(jitter(T, 4)) * 0.007;
      m.scale.set(sc, sc * 1.6, 1);
      m.visible = true;
    }
  } else if (T < HAND_MS.freezeEnd) {
    // Freeze: it rears up on its fingertips and holds still. Silence before the leap.
    const r = smooth((T - HAND_MS.crawlEnd) / 90);
    lerpPose(crawlPose(HAND_MS.crawlEnd, c.tmp), P_CLAW, r, c.work);
    for (const f of FINGERS) c.work[f].flex[1] += jitter(s * 60, SEED[f]) * 0.02;
    q.quaternion.copy(st.crawlQ).premultiply(new THREE.Quaternion().setFromAxisAngle(AX_X, REAR * r));
    o.position.copy(st.crawlEnd);
    o.position.y += 0.02 * r;
    shake = 0;
  } else if (T < HAND_MS.leapEnd) {
    // Leap straight at the lens, opening into a splayed palm, smeared by motion blur.
    const l = (T - HAND_MS.freezeEnd) / (HAND_MS.leapEnd - HAND_MS.freezeEnd);
    const e = l * l * (1.6 - 0.6 * l);
    // Claws reaching first, fingers leading at the lens; the palm opens only in the last third.
    lerpPose(P_CLAW, P_SPLAY, smooth((l - 0.55) / 0.45), c.work);
    for (const f of FINGERS) c.work[f].flex[2] += jitter(s * 50, SEED[f]) * 0.08;
    const from = st.crawlEnd.clone();
    from.y += 0.02;
    const to = CAM_POS.clone().addScaledVector(CAM_FWD, three.size.width / three.size.height < 0.8 ? 0.27 : 0.21);
    o.position.lerpVectors(from, to, e);
    o.position.y += Math.sin(l * Math.PI) * 0.05;
    const reared = st.crawlQ.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(AX_X, REAR));
    q.quaternion.slerpQuaternions(reared, Q_FACE, smooth((l - 0.3) / 0.65));
    blur = Math.sin(l * Math.PI) * 7 + l * 3;
    ca = 0.002 + l * 0.012;
    shake = 0.002;
  } else {
    // Impact: the palm flat on the glass, fingers splayed and pressed, a faint clawing twitch. This
    // frame keeps rendering (h clamps at 1) until HandScare is unmounted, so it never cuts to black.
    const h = Math.min(1, (T - HAND_MS.leapEnd) / HAND_MS.holdMs);
    lerpPose(P_SPLAY, P_SPLAY, 0, c.work);
    for (const f of FINGERS) {
      c.work[f].flex[1] += h * 0.12 + jitter(s * 20, SEED[f]) * 0.03;
      c.work[f].flex[2] += 0.25 + h * 0.1;
    }
    q.quaternion.copy(Q_FACE);
    o.position.copy(CAM_POS).addScaledVector(CAM_FWD, three.size.width / three.size.height < 0.8 ? 0.27 : 0.21);
    o.position.y -= h * 0.006;
    const squash = c.reduced ? 0 : Math.max(0, 1 - h * 3);
    o.scale.set(1.04 + squash * 0.08, 1.04 + squash * 0.06, 0.7);
    shake = c.reduced ? 0 : 0.012 * Math.max(0, 1 - h * 2.5);
    ca = c.reduced ? 0.0008 : 0.0015 + 0.006 * Math.max(0, 1 - h * 2);
    impact = 1;
  }

  c.built.rig.apply(c.work);
  c.built.uniforms.uImpact.value += (impact - c.built.uniforms.uImpact.value) * 0.35;

  // Keep the fingertips on the table while it walks.
  if (T >= HAND_MS.emergeEnd - 120 && T < HAND_MS.crawlEnd) {
    o.updateMatrixWorld(true);
    let minY = Infinity;
    const v = new THREE.Vector3();
    for (const tip of c.built.rig.tips) minY = Math.min(minY, tip.getWorldPosition(v).y);
    const want = o.position.y + (0.008 - minY);
    st.groundY += (want - st.groundY) * 0.5;
    if (T >= HAND_MS.emergeEnd) o.position.y = st.groundY + Math.abs(Math.sin(s * Math.PI * 15)) * 0.006;
  }

  if (!c.reduced && shake > 0) {
    cam.position.x += jitter(s * 40, 21) * shake;
    cam.position.y += jitter(s * 43, 22) * shake + Math.sin(s * Math.PI * 15) * shake * 0.6;
  }
  cam.lookAt(CAM_LOOK);
  if (!c.reduced && shake > 0) cam.rotateZ(jitter(s * 25, 23) * shake * 2);

    if (c.spot) {
      // The one hard light hangs above the hand and follows it with a lag, so the table falls into black
      // around it. For the leap it swings over the viewer's head and rakes the palm from above.
      const front = T < HAND_MS.freezeEnd ? 0 : T < HAND_MS.leapEnd ? smooth((T - HAND_MS.freezeEnd) / (HAND_MS.leapEnd - HAND_MS.freezeEnd)) : 1;
      _lp.set(o.position.x * 0.6 + 0.03, 0.62, o.position.z - 0.02).lerp(_front, front);
      c.spot.position.lerp(_lp, st.ready ? 0.25 : 1);
      c.spot.target.position.set(o.position.x, Math.max(0, o.position.y - 0.03), o.position.z);
      c.spot.target.updateMatrixWorld();
      c.spot.angle = 0.3 + front * 0.15;
      const flicker = 0.88 + 0.12 * (0.5 + 0.5 * jitter(s * 2.2, 31));
      c.spot.intensity = (1.1 - front * 0.8) * flicker;
    }
  if (c.rim) c.rim.position.copy(o.position).add(RIM_OFF);
  const ab = c.chroma;
  if (ab) ab.offset.set(ca, ca * 0.6);
  const el = three.gl.domElement;
  el.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : "";
  return impact === 1;
}

export default function HandCanvas({ clock, speed, reduced, onReady, onError, debugAtMs, onImpactFrame }: Props) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: CAM_POS.toArray(), fov: 40, near: 0.01, far: 5 }}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.8;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          onError();
        });
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Suspense fallback={null}>
        <HandScene clock={clock} speed={speed} reduced={reduced} onReady={onReady} debugAtMs={debugAtMs} onImpactFrame={onImpactFrame} />
      </Suspense>
    </Canvas>
  );
}

/** Fetches and parses the model so the scare starts without a network wait. */
export function warmHand() {
  useGLTF.preload(HAND_MODEL_URL);
}
