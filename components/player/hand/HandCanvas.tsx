"use client";

import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type RootState } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import { ChromaticAberration, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import { BlendFunction, type ChromaticAberrationEffect } from "postprocessing";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createBloodPoolMaterial, createPaperMaterial, createSkinMaterial, createTableMaterial, FLAP_URL, PAPER_URL, TABLE_URL } from "./materials";
import { allFingers, attachHorror, buildRig, FINGERS, pose, type FingerName, type HandPose, type HandRig } from "./rig";
import type { SkinUniforms } from "./materials";
import { HAND_MS, jitter, lightDip, normalizedMs, smooth, stutter } from "./timeline";

/**
 * The three.js scene of the Hand_Scare: a severed hand under one hard swaying bulb on a dark wooden
 * table (real photo), bursting out of a torn paper envelope (real photo).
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
const CAM_UP = new THREE.Vector3(0, 1, 0).addScaledVector(CAM_FWD, -CAM_FWD.y).normalize();
/** Distance of the screen glass from the camera at the impact. */
const GLASS_D = 0.22;
/** How far the crawl travels toward the lens. */
const CRAWL_Z = 0.2;
/** Freeze time (ms after crawlEnd) from which nothing moves: 150 ms of stillness before the leap. */
const STILL_FROM = HAND_MS.freezeEnd - HAND_MS.crawlEnd - 150;
/** Standing on its stump, palm to the viewer, fingertips leaning at the lens, cocked sideways. */
const Q_NOTICE = Q_FACE.clone()
  .premultiply(new THREE.Quaternion().setFromAxisAngle(AX_X, 0.62))
  .premultiply(new THREE.Quaternion().setFromAxisAngle(CAM_FWD, -0.28));
/** Pressed on the glass: palm to the lens, the wrist trailing away into the dark below. */
const Q_PRESS = Q_FACE.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(AX_X, 0.5));
const RIM_OFF = new THREE.Vector3(0.12, 0.16, -0.32);
const _lp = new THREE.Vector3();
const _front = new THREE.Vector3(0.05, 0.44, 0.6);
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
      // Planted fingertips bend too far backward at the last joint, like a spider's legs.
      out[f].flex[0] = 0.45 - lift * 0.7 + tw;
      out[f].flex[1] = 1.0 + lift * 0.3 + tw;
      out[f].flex[2] = -0.42 + lift * 0.9;
      out[f].spread = 0.16 + jitter(s * 6, sd + 2) * 0.08;
    }
  }
  return out;
}

/** Noticed you: splayed claw, the middle finger bent backward at its tip, the index straight (it curls next). */
const P_NOTICE = allFingers(pose([0.15, 0.5, 0.4], 0.42));
P_NOTICE.thumb = pose([0.1, 0.35, 0.3], 0.75);
P_NOTICE.index = pose([0, 0.08, 0.05], 0.3);
P_NOTICE.middle = pose([0.1, 0.25, -0.35], 0.4);
const P_NOTICE_CURLED = allFingers(pose([0, 0, 0]));
for (const f of FINGERS) P_NOTICE_CURLED[f] = { flex: [...P_NOTICE[f].flex], spread: P_NOTICE[f].spread };
P_NOTICE_CURLED.index = pose([0.85, 1.55, 1.25], 0.3);
/** Flat on the glass: fingers splayed wide, the tips pressed back. */
const P_PRESS = allFingers(pose([0.12, 0.02, -0.22], 0.5));
P_PRESS.thumb = pose([-0.1, 0, -0.1], 0.85);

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
    const { material, uniforms } = createSkinMaterial(rig.topY, rig.tipRest, rig.jointRest);
    skinned.material = material;
    const armature = root.getObjectByName("Armature") ?? root;
    const { stump } = attachHorror(rig, skinned, armature);
    return { root, rig, uniforms, stump };
  }, [gltf]);

  const outer = useRef<THREE.Group>(null);
  const orient = useRef<THREE.Group>(null);
  const flap = useRef<THREE.Group>(null);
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
  const flapGeo = useMemo(() => new THREE.PlaneGeometry(0.3, 0.126).translate(0, -0.063, 0), []);
  const [tableTex, paperTex, flapTex] = useTexture([TABLE_URL, PAPER_URL, FLAP_URL]);
  const mats = useMemo(() => ({ table: createTableMaterial(tableTex), paper: createPaperMaterial(paperTex), flap: createPaperMaterial(flapTex) }), [tableTex, paperTex, flapTex]);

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
      <fogExp2 attach="fog" args={["#030205", 1.35]} />
      <ambientLight color="#1c2633" intensity={0.035} />
      {/* The one hard light: a bare bulb above the table, swaying on its cord. */}
      <spotLight
        ref={spot}
        position={[0.03, 0.62, -0.27]}
        angle={0.26}
        penumbra={0.35}
        decay={2}
        distance={3}
        intensity={9}
        color="#f0e2c8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-radius={2}
        shadow-bias={-0.0004}
        shadow-normalBias={0.002}
        shadow-camera-near={0.2}
        shadow-camera-far={2}
      />
      {/* A cold blue back rim that follows the hand, no shadow, so the silhouette reads in the dark. */}
      <pointLight ref={rim} position={[0, 0.12, -0.65]} color="#6f93c4" intensity={0.35} distance={2} decay={2} />

      {/* The table: the real plank photo, its own dark vignette melting into the room. */}
      <mesh rotation-x={-Math.PI / 2} position-z={-0.06} receiveShadow material={mats.table}>
        <planeGeometry args={[1.25, 0.83]} />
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
          <group ref={flap} rotation-x={-0.25}>
            <mesh geometry={flapGeo} material={mats.flap} castShadow />
          </group>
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
        <Noise premultiply blendFunction={BlendFunction.OVERLAY} opacity={0.34} />
        <Vignette offset={0.18} darkness={1.05} eskil={false} />
      </EffectComposer>
    </>
  );
}

interface FrameCtx {
  outer: THREE.Group | null;
  orient: THREE.Group | null;
  flap: THREE.Group | null;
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
const _q = new THREE.Quaternion();
const _v3 = new THREE.Vector3();
/** Where the hand sits when its palm is pressed on the glass (just in front of the camera). */
function glassPos(out: THREE.Vector3, aspect: number) {
  const portrait = aspect < 0.8;
  return out
    .copy(CAM_POS)
    .addScaledVector(CAM_FWD, GLASS_D + 0.006)
    .addScaledVector(CAM_UP, portrait ? -0.004 : 0.02);
}
/** One animation frame of the Hand_Scare (pure three.js, outside React). Returns true once the impact frame is shown. */
function animateFrame(c: FrameCtx, three: RootState): boolean {
  const o = c.outer;
  const q = c.orient;
  if (!o || !q) return false;
  const st = c.st;
  const start = c.start;
  const T = c.debugAtMs != null ? c.debugAtMs : c.reduced ? HAND_MS.leapEnd + 200 : start == null ? 0 : normalizedMs(performance.now() - start, c.speed);
  // Stop-motion: poses and positions hold for 60 to 120 ms, then snap (emerge and crawl).
  const Ts = T < HAND_MS.crawlEnd ? stutter(T) : T;
  const s = Ts / 1000;
  const sl = T / 1000;
  const aspect = three.size.width / three.size.height;
  const cam = three.camera as THREE.PerspectiveCamera;
  cam.position.copy(CAM_POS);
  let shake = 0;
  let ca = 0.0012;
  let blur = 0;
  let impact = 0;
  let glass = 0;
  let front = 0;
  o.scale.set(1, 1, 1);
  const flipAt = HAND_MS.emergeEnd - 250;
  if (T < HAND_MS.emergeEnd) {
    // Inside the envelope, palm up, clawing at the torn edge; then it flips out onto the table.
    twitchPose(Ts, c.work);
    const creep = Math.min(1, Ts / flipAt);
    const z = -0.275 + creep * 0.05;
    const f = smooth((Ts - flipAt) / 230);
    if (f <= 0) {
      q.quaternion.setFromAxisAngle(AX_Z, Math.PI).multiply(Q_DOWN);
      o.position.set(Math.sin(s * 40) * 0.002, 0.03, z);
    } else {
      lerpPose(c.work, crawlPose(Ts, c.tmp), f, c.work);
      q.quaternion.setFromAxisAngle(AX_Z, Math.PI * (1 - f)).multiply(Q_DOWN);
      q.quaternion.premultiply(_q.setFromAxisAngle(AX_X, -Math.sin(f * Math.PI) * 0.5));
      o.position.set(0, 0.03 + Math.sin(f * Math.PI) * 0.07, z + (-0.12 - z) * f);
    }
    if (c.flap) c.flap.rotation.x = -0.25 + jitter(s * 22, 3) * 0.15 * (1 - f) - f * 2.2;
    if (c.lid) c.lid.rotation.x = -0.23 - Math.abs(jitter(s * 18, 8)) * 0.07 - f * 0.25;
    shake = 0.002 + f * 0.007;
    st.groundY = 0.05;
  } else if (T < HAND_MS.crawlEnd) {
    // Spider crawl at the lens in stop-motion snaps, zig-zag, the camera jolting with each snap.
    const u = (Ts - HAND_MS.emergeEnd) / (HAND_MS.crawlEnd - HAND_MS.emergeEnd);
    crawlPose(Ts, c.work);
    const burst = u + Math.sin(u * 17) * 0.03;
    const z = -0.12 + burst * CRAWL_Z;
    const x = Math.sin(u * Math.PI * 2.2) * 0.05 + jitter(s * 9, 11) * 0.012;
    const yaw = Math.cos(u * Math.PI * 2.2) * 0.4 + jitter(s * 12, 12) * 0.15;
    q.quaternion.setFromAxisAngle(AX_Y, yaw).multiply(_q.setFromAxisAngle(AX_Z, jitter(s * 14, 13) * 0.18)).multiply(Q_DOWN);
    o.position.set(x, st.groundY + Math.abs(Math.sin(s * Math.PI * 13)) * 0.008, z);
    shake = 0.004 + u * 0.007;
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
      const sc = 0.006 + Math.abs(jitter(T, 4)) * 0.008;
      m.scale.set(sc, sc * 1.7, 1);
      m.visible = true;
    }
  } else if (T < HAND_MS.freezeEnd) {
    // It stops dead. Then, in two stop-motion snaps, it stands on its stump and turns its palm to you,
    // cocks itself sideways, and one finger curls slowly. The last 150 ms nothing moves at all.
    const nt = T - HAND_MS.crawlEnd;
    if (st.crawlEnd.lengthSq() === 0) {
      // Jumped straight here (dev review): rebuild the end of the crawl.
      st.crawlEnd.set(Math.sin(Math.PI * 2.2) * 0.05, 0.045, -0.12 + CRAWL_Z);
      st.crawlQ.setFromAxisAngle(AX_Y, Math.cos(Math.PI * 2.2) * 0.4).multiply(Q_DOWN);
    }
    const r = nt < 60 ? 0 : nt < 110 ? 0.6 : nt < 150 ? 0.92 : 1;
    crawlPose(stutter(HAND_MS.crawlEnd - 1), c.tmp);
    lerpPose(c.tmp, P_NOTICE, r, c.work);
    const curl = smooth((nt - 160) / (STILL_FROM - 160));
    const idx = c.work.index;
    idx.flex[0] += (0.85 - idx.flex[0]) * curl;
    idx.flex[1] += (1.55 - idx.flex[1]) * curl;
    idx.flex[2] += (1.25 - idx.flex[2]) * curl;
    if (nt < STILL_FROM) for (const f of FINGERS) if (f !== "index") c.work[f].flex[2] += jitter(sl * 45, SEED[f]) * 0.025 * r;
    q.quaternion.slerpQuaternions(st.crawlQ, Q_NOTICE, r);
    noticePos(o.position, st.crawlEnd, r);
    front = r;
    shake = 0;
  } else if (T < HAND_MS.leapEnd) {
    // Leap straight at the lens; the light dips out mid-flight and comes back on the palm.
    const l = (T - HAND_MS.freezeEnd) / (HAND_MS.leapEnd - HAND_MS.freezeEnd);
    const e = l * l * (1.7 - 0.7 * l);
    lerpPose(P_NOTICE_CURLED, P_PRESS, smooth((l - 0.35) / 0.55), c.work);
    for (const f of FINGERS) c.work[f].flex[2] += jitter(sl * 50, SEED[f]) * 0.1;
    if (st.crawlEnd.lengthSq() === 0) st.crawlEnd.set(Math.sin(Math.PI * 2.2) * 0.05, 0.045, -0.12 + CRAWL_Z);
    noticePos(_v3, st.crawlEnd, 1);
    o.position.lerpVectors(_v3, glassPos(_lp2, aspect), e);
    o.position.y += Math.sin(l * Math.PI) * 0.04;
    q.quaternion.slerpQuaternions(Q_NOTICE, Q_PRESS, smooth(l / 0.8));
    blur = Math.sin(l * Math.PI) * 3.5 + l * 1.5;
    ca = 0.002 + l * 0.012;
    shake = 0.002;
    front = 1;
  } else {
    // Impact: the palm flattened on the glass (the skin shader clamps everything past the glass plane),
    // fingers splayed, then the fingers start to claw down the glass. Hard shake. This frame keeps
    // rendering (h clamps at 1) until HandScare is unmounted, so it never cuts to black.
    const h = Math.min(1, (T - HAND_MS.leapEnd) / HAND_MS.holdMs);
    lerpPose(P_PRESS, P_PRESS, 0, c.work);
    const claw = c.reduced ? 0 : smooth((h - 0.3) / 0.7);
    for (const f of FINGERS) {
      c.work[f].flex[1] += claw * 0.35 + (c.reduced ? 0 : jitter(sl * 22, SEED[f]) * 0.04);
      c.work[f].flex[2] += claw * 0.45;
    }
    q.quaternion.copy(Q_PRESS);
    glassPos(o.position, aspect);
    o.position.addScaledVector(CAM_UP, -claw * 0.012);
    const squash = c.reduced ? 0 : Math.max(0, 1 - h * 3);
    o.scale.set(1.04 + squash * 0.1, 1.04 + squash * 0.08, 0.72);
    shake = c.reduced ? 0 : 0.028 * Math.max(0, 1 - h * 2.2);
    ca = c.reduced ? 0.0008 : 0.0018 + 0.009 * Math.max(0, 1 - h * 2);
    impact = 1;
    glass = GLASS_D;
    front = 1;
  }
  c.built.rig.apply(c.work);
  const u = c.built.uniforms;
  u.uImpact.value = c.debugAtMs != null ? impact : u.uImpact.value + (impact - u.uImpact.value) * 0.35;
  u.uGlass.value = glass;
  // Keep the fingertips on the table while it walks.
  if (T >= HAND_MS.emergeEnd - 120 && T < HAND_MS.crawlEnd) {
    o.updateMatrixWorld(true);
    let minY = Infinity;
    for (const tip of c.built.rig.tips) minY = Math.min(minY, tip.getWorldPosition(_v3).y);
    const want = o.position.y + (0.008 - minY);
    st.groundY += (want - st.groundY) * (c.debugAtMs != null ? 1 : 0.5);
    if (T >= HAND_MS.emergeEnd) o.position.y = st.groundY + Math.abs(Math.sin(s * Math.PI * 13)) * 0.008;
  }
  if (!c.reduced && shake > 0) {
    cam.position.x += jitter(s * 40, 21) * shake;
    cam.position.y += jitter(s * 43, 22) * shake + Math.sin(s * Math.PI * 13) * shake * 0.6;
  }
  cam.lookAt(CAM_LOOK);
  if (!c.reduced && shake > 0) cam.rotateZ(jitter(s * 25, 23) * shake * 2.5);
  if (c.spot) {
    // One hard bulb above the hand, swaying on its cord, following the hand with a lag so the table
    // falls into black around it. When the hand turns to you it swings forward and rakes the palm
    // from above. Brightness only dips into darkness and back (lightDip: at most 3 dips per second).
    const sway = c.reduced ? 0 : Math.sin(sl * 2.6) * 0.05 + Math.sin(sl * 5.3 + 1) * 0.012;
    _lp.set(o.position.x * 0.6 + 0.03 + sway, 0.6, o.position.z - 0.06).lerp(_front, front);
    c.spot.position.lerp(_lp, st.ready && c.debugAtMs == null ? 0.3 : 1);
    // Facing you, the cone narrows onto the palm and fingers; the wrist and the stump stay in the dark.
    c.spot.target.position.set(o.position.x, Math.max(0, o.position.y - 0.03 + front * 0.075), o.position.z);
    c.spot.target.updateMatrixWorld();
    c.spot.angle = 0.26 - front * 0.07;
    const dip = c.reduced ? 1 : lightDip(T);
    c.spot.intensity = (2.6 - front * 1.85) * (0.9 + 0.1 * Math.sin(sl * 2.6 + 0.6)) * dip;
    if (c.rim) c.rim.intensity = 0.35 * dip * (1 - front * 0.85);
  }
  if (c.rim) c.rim.position.copy(o.position).add(RIM_OFF);
  const ab = c.chroma;
  if (ab) ab.offset.set(ca, ca * 0.6);
  const el = three.gl.domElement;
  el.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : "";
  return impact === 1;
}
const _lp2 = new THREE.Vector3();
/** Position of the hand standing on its stump, palm to the viewer, at the end of the crawl. */
function noticePos(out: THREE.Vector3, crawlEnd: THREE.Vector3, r: number) {
  out.copy(crawlEnd);
  out.x *= 1 - 0.5 * r;
  out.y += (0.085 - out.y) * r;
  out.z += 0.02 * r;
  return out;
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
        gl.toneMappingExposure = 0.92;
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
  useTexture.preload([TABLE_URL, PAPER_URL, FLAP_URL]);
}
