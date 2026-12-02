"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type RootState } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DIM, LOOK, themeTextures, type ThemeLook, type WoodStage, type WoodTheme } from "./assets";
import { quadToCss } from "./projection";
import { Surprise } from "./surprises";
import { candleSpots } from "./Table";

/**
 * The three.js scene of the wooden box: a lacquered box with a hinged lid and carved panels on a transparent
 * canvas over the table photo (Table.tsx). The two candles of the table are the key lights (spot lights from the
 * flames, soft shadows on a shadow-catcher plane), a faint cool fill, a warm room environment for the metal.
 * The card on the lid is a lit paper mesh; its text is the DOM element `cardEl`, mapped onto the mesh every
 * frame with a projective CSS transform. Loaded only in the browser (`next/dynamic`, `ssr: false`).
 */
export interface BoxCanvasProps {
  theme: WoodTheme;
  stage: WoodStage;
  mood: "wish" | "dread";
  light: number;
  reduced: boolean;
  cardEl: MutableRefObject<HTMLDivElement | null>;
  onReady: () => void;
  onError: () => void;
}

/** The DOM card's layout size (box3d.css .w3b-card). */
export const CARD_PX = { w: 600, h: 406 };

const CAM_POS = new THREE.Vector3(0, 2.75, 2.45);
const BOX_CENTER = new THREE.Vector3(0, 0.22, 0);
const LID_Y = DIM.bodyH + DIM.seam;
const LID_TOP = LID_Y + DIM.lidH;
const OPEN_ANGLE = -1.92;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const outCubic = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
const pulse = (t: number, c: number, w: number) => Math.pow(Math.max(0, 1 - Math.abs(t - c) / w), 2);

function portraitOf(w: number, h: number) {
  return h > w * 1.05;
}

/** Card size: larger on phones so the text stays readable at 360 px (it overhangs the lid a little). */
function cardSize(portrait: boolean) {
  const cw = portrait ? 0.98 : 0.66;
  return { cw, ch: (cw * CARD_PX.h) / CARD_PX.w };
}

/** A canvas texture: a soft dark rounded rectangle (contact shadows). */
function softRect(w: number, h: number, inset: number, blur: number) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = Math.round((256 * h) / w);
  const g = c.getContext("2d")!;
  g.filter = `blur(${blur}px)`;
  g.fillStyle = "#000";
  const ix = (inset / w) * c.width;
  g.beginPath();
  g.roundRect(ix, ix, c.width - ix * 2, c.height - ix * 2, ix * 0.6);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  return t;
}

/** The rim mask for the body top: opaque where the walls are, open over the inside. */
function rimMask() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.round((512 * DIM.d) / DIM.w);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#000";
  const b = ((DIM.wall + DIM.radius * 0.4) / DIM.w) * c.width;
  g.fillRect(b, b, c.width - b * 2, c.height - b * 2);
  return new THREE.CanvasTexture(c);
}

/** Rust for the Halloween iron: mottled orange-brown on dark metal. */
function rustMap() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#3b2a22";
  g.fillRect(0, 0, 128, 128);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${120 + r() * 60},${50 + r() * 30},${20 + r() * 15},${0.2 + r() * 0.4})`;
    g.beginPath();
    g.arc(r() * 128, r() * 128, 1 + r() * 6, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A warm, dark room for reflections: two candle glows and a dim cool ceiling. */
function roomEnvironment(gl: THREE.WebGLRenderer) {
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.MeshBasicMaterial({ color: "#0d0907", side: THREE.BackSide })));
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb062").multiplyScalar(14) });
  for (const x of [-2.2, 2.2]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 8), glow);
    m.position.set(x, 1.6, -1.2);
    sc.add(m);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color("#33405a").multiplyScalar(0.6), side: THREE.DoubleSide }));
  ceil.position.y = 6;
  ceil.rotation.x = Math.PI / 2;
  sc.add(ceil);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: "#2a1a10", side: THREE.DoubleSide }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.05;
  sc.add(table);
  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromScene(sc, 0.04);
  pm.dispose();
  return rt;
}

interface Maps {
  diff: THREE.Texture;
  nor: THREE.Texture;
  rough: THREE.Texture;
}
function woodMaterial(look: ThemeLook, m: Maps, rx: number, ry: number, seed: number) {
  const tex = (t: THREE.Texture) => {
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.offset.set((seed * 0.37) % 1, (seed * 0.61) % 1);
    c.needsUpdate = true;
    return c;
  };
  return new THREE.MeshPhysicalMaterial({
    map: tex(m.diff),
    normalMap: tex(m.nor),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: tex(m.rough),
    roughness: 0.82,
    clearcoat: look.clearcoat,
    clearcoatRoughness: 0.32,
  });
}

function Scene({ theme, stage, mood, light, reduced, cardEl, onReady }: Omit<BoxCanvasProps, "onError">) {
  const look = LOOK[theme];
  const { gl, scene, camera, size } = useThree();
  const [diff, nor, rough, lidDiff, lidNor, frontDiff, frontNor, paper] = useTexture(themeTextures(theme));

  const mats = useMemo(() => {
    for (const t of [diff, lidDiff, frontDiff, paper]) t.colorSpace = THREE.SRGBColorSpace;
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    for (const t of [diff, nor, rough, lidDiff, lidNor, frontDiff, frontNor, paper]) t.anisotropy = aniso;
    const plain = { diff, nor, rough };
    const carved = (d: THREE.Texture, n: THREE.Texture) =>
      new THREE.MeshPhysicalMaterial({ map: d, normalMap: n, normalScale: new THREE.Vector2(1, 1), roughnessMap: rough, roughness: 0.85, clearcoat: look.clearcoat, clearcoatRoughness: 0.34 });
    const rim = woodMaterial(look, plain, 1, DIM.d, 4);
    rim.alphaMap = rimMask();
    rim.alphaTest = 0.5;
    const metal = new THREE.MeshStandardMaterial({ color: look.metal.color, metalness: look.metal.metalness, roughness: look.metal.roughness, map: look.metal.rust ? rustMap() : null });
    const velvet = (side: THREE.Side) =>
      new THREE.MeshPhysicalMaterial({ color: look.lining.color, roughness: look.lining.roughness, sheen: 1, sheenColor: new THREE.Color(look.lining.sheen), sheenRoughness: look.lining.sheenRoughness, side });
    const paperMat = new THREE.MeshStandardMaterial({ map: paper, roughness: 0.92, color: "#ddd5c8" });
    const edge = new THREE.MeshStandardMaterial({ color: "#e9dfcc", roughness: 0.95 });
    const shadow = (w: number, h: number, inset: number, blur: number, opacity: number) =>
      new THREE.MeshBasicMaterial({ map: softRect(w, h, inset, blur), transparent: true, opacity, depthWrite: false, color: "#000", alphaMap: null, blending: THREE.NormalBlending });
    const out = {
      bodySide: woodMaterial(look, plain, DIM.d, DIM.bodyH, 1),
      bodyBack: woodMaterial(look, plain, 1, DIM.bodyH, 2),
      bodyBottom: woodMaterial(look, plain, 1, DIM.d, 3),
      rim,
      front: carved(frontDiff, frontNor),
      lidTop: carved(lidDiff, lidNor),
      lidSide: woodMaterial(look, plain, DIM.d, DIM.lidH, 5),
      lidEdge: woodMaterial(look, plain, 1, DIM.lidH, 6),
      lidUnder: woodMaterial(look, plain, 1, DIM.d, 7),
      metal,
      liningIn: velvet(THREE.BackSide),
      liningLid: velvet(THREE.FrontSide),
      paper: paperMat,
      edge,
      ao: shadow(DIM.w + 0.5, DIM.d + 0.5, 0.2, 14, 0.85),
      cardShadow: shadow(1.2, 0.82, 0.12, 9, 0.55),
    };
    // Ebony (Halloween): the stained walnut taken further toward black.
    if (look.wood === "ebony") for (const m of [out.bodySide, out.bodyBack, out.bodyBottom, out.rim, out.front, out.lidTop, out.lidSide, out.lidEdge, out.lidUnder]) m.color.set("#6d6560");
    return out;
  }, [diff, nor, rough, lidDiff, lidNor, frontDiff, frontNor, paper, look, gl]);

  const geo = useMemo(() => {
    const body = new RoundedBoxGeometry(DIM.w, DIM.bodyH, DIM.d, 4, DIM.radius);
    const lid = new RoundedBoxGeometry(DIM.w + 0.012, DIM.lidH, DIM.d + 0.012, 4, DIM.radius);
    const lining = new THREE.BoxGeometry(DIM.w - DIM.wall * 2, DIM.bodyH - DIM.wall, DIM.d - DIM.wall * 2);
    const corner = new RoundedBoxGeometry(0.085, 0.085, 0.085, 3, 0.012);
    return { body, lid, lining, corner };
  }, []);

  // Environment for reflections (brass, lacquer, foil).
  useEffect(() => attachEnvironment(gl, scene), [gl, scene]);

  const portrait = portraitOf(size.width, size.height);
  const { cw, ch } = cardSize(portrait);
  const look3 = useMemo(() => new THREE.Vector3(0, 0.14, portrait ? 0.12 : 0.02), [portrait]);

  // Fit the camera: the box fills about 84% of a phone's width, about half a desktop's height.
  useLayoutEffect(() => fitCamera(camera, size.width, size.height, portrait, look3), [camera, size, portrait, look3]);

  // Candle lights at the flames of the table's DOM candles (same spots, unprojected onto the table).
  const spotL = useRef<THREE.SpotLight>(null);
  const spotR = useRef<THREE.SpotLight>(null);
  const targets = useMemo(() => [new THREE.Object3D(), new THREE.Object3D()], []);
  // Order matters: the camera fit above runs first, so the unprojection uses the fitted camera.
  useLayoutEffect(() => placeCandles(camera, size.width, size.height, [spotL.current, spotR.current], targets), [camera, size, targets, portrait, look3]);

  const lid = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const hasp = useRef<THREE.Group>(null);
  const card = useRef<THREE.Group>(null);
  const cardAnchor = useRef<THREE.Object3D>(null);
  const inside = useRef<THREE.PointLight>(null);
  const fill = useRef<THREE.HemisphereLight>(null);
  const surpriseStart = useRef<number | null>(null);

  const st = useRef({
    stage: stage as WoodStage,
    t0: 0,
    lid: 0,
    lidFrom: 0,
    attach: 1,
    cardPos: new THREE.Vector3(),
    cardQ: new THREE.Quaternion(),
    fromPos: new THREE.Vector3(),
    fromQ: new THREE.Quaternion(),
    light: light,
    ready: false,
    started: false,
  });

  // Ready: compile every program before the first visible frame.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        gl.compile(scene, camera);
      } catch {
        /* a failed compile shows up as a render error */
      }
      st.current.ready = true;
      onReady();
    });
    return () => cancelAnimationFrame(id);
  }, [gl, scene, camera, onReady]);

  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), v: new THREE.Vector3(), m: new THREE.Matrix4(), corners: [0, 1, 2, 3].map(() => new THREE.Vector3()) }), []);

  useFrame((three) => frameBox({ s: st.current, stage, reduced, light, mood, portrait, cw, ch, mats, tmp, surpriseStart, cardEl: cardEl.current, lid: lid.current, body: body.current, card: card.current, anchor: cardAnchor.current, hasp: hasp.current, inside: inside.current, fill: fill.current, spotL: spotL.current, spotR: spotR.current }, three));

  const hw = DIM.w / 2;
  const hd = DIM.d / 2;
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  const showCorners = theme !== "congrats";

  return (
    <>
      <hemisphereLight ref={fill} args={["#6f86b0", "#140c07", 0.4]} />
      <directionalLight position={[0.4, 1.4, 3]} intensity={0.75} color="#ffd2a6" />
      <spotLight ref={spotL} color="#ffb46b" angle={1.32} penumbra={1} decay={2} distance={0} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.01} shadow-radius={6} shadow-camera-near={0.1} shadow-camera-far={8} shadow-intensity={0.5} />
      <spotLight ref={spotR} color="#ffb067" angle={1.32} penumbra={1} decay={2} distance={0} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.01} shadow-radius={6} shadow-camera-near={0.1} shadow-camera-far={8} shadow-intensity={0.5} />
      <primitive object={targets[0]} />
      <primitive object={targets[1]} />

      {/* Shadow catcher: only the shadows land on the table photo. */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <shadowMaterial transparent opacity={0.8} color="#0b0503" />
      </mesh>
      {/* Contact darkness right under the box. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.0008} material={mats.ao}>
        <planeGeometry args={[DIM.w + 0.5, DIM.d + 0.5]} />
      </mesh>

      <group ref={body}>
        <mesh position-y={DIM.bodyH / 2} geometry={geo.body} material={[mats.bodySide, mats.bodySide, mats.rim, mats.bodyBottom, mats.front, mats.bodyBack]} castShadow receiveShadow />
        <mesh position-y={DIM.wall + (DIM.bodyH - DIM.wall) / 2} geometry={geo.lining} material={mats.liningIn} receiveShadow />
        <pointLight ref={inside} position={[0, DIM.bodyH * 0.7, 0]} color={look.inside} intensity={0} distance={2.2} decay={2} />

        {showCorners &&
          corners.map(([sx, sz], i) => <mesh key={`b${i}`} geometry={geo.corner} material={mats.metal} position={[sx * (hw - 0.038), 0.04, sz * (hd - 0.038)]} castShadow />)}
        {/* Gold feet for the oak box. */}
        {!showCorners &&
          corners.map(([sx, sz], i) => (
            <mesh key={`f${i}`} material={mats.metal} position={[sx * (hw - 0.07), 0.012, sz * (hd - 0.07)]}>
              <cylinderGeometry args={[0.03, 0.036, 0.024, 20]} />
            </mesh>
          ))}

        {/* The latch plate and its staple on the front, just under the seam. */}
        <group position={[0, DIM.bodyH - 0.045, hd + 0.003]}>
          <mesh material={mats.metal} castShadow>
            <boxGeometry args={[0.13, 0.07, 0.006]} />
          </mesh>
          <mesh material={mats.metal} position={[0, 0.005, 0.012]}>
            <torusGeometry args={[0.017, 0.0045, 8, 20, Math.PI]} />
          </mesh>
        </group>
        {/* Hinges at the back. */}
        {[-0.3, 0.3].map((x) => (
          <group key={x} position={[x, LID_Y - DIM.seam / 2, -hd - 0.006]}>
            <mesh material={mats.metal} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.012, 0.012, 0.11, 14]} />
            </mesh>
            <mesh material={mats.metal} position={[0, -0.035, 0.004]}>
              <boxGeometry args={[0.1, 0.06, 0.004]} />
            </mesh>
          </group>
        ))}

        {/* The lid, hinged at the back top edge of the body. */}
        <group ref={lid} position={[0, LID_Y, -hd - 0.006]}>
          <group position={[0, DIM.lidH / 2, hd + 0.006]}>
            <mesh geometry={geo.lid} material={[mats.lidSide, mats.lidSide, mats.lidTop, mats.lidUnder, mats.lidEdge, mats.lidEdge]} castShadow receiveShadow />
            {/* Lining under the lid. */}
            <mesh rotation-x={Math.PI / 2} position-y={-DIM.lidH / 2 - 0.0015} material={mats.liningLid}>
              <planeGeometry args={[DIM.w - DIM.wall * 2, DIM.d - DIM.wall * 2]} />
            </mesh>
            {showCorners &&
              corners.map(([sx, sz], i) => <mesh key={`l${i}`} geometry={geo.corner} material={mats.metal} position={[sx * (hw - 0.034), DIM.lidH / 2 - 0.036, sz * (hd - 0.034)]} castShadow />)}
            {look.inlay && <Inlay material={mats.metal} />}
            {[-0.3, 0.3].map((x) => (
              <mesh key={x} material={mats.metal} position={[x, -DIM.lidH / 2 + 0.03, -hd - 0.009]}>
                <boxGeometry args={[0.1, 0.05, 0.004]} />
              </mesh>
            ))}
            {/* The hasp hangs from the lid front over the staple. */}
            <group ref={hasp} position={[0, -DIM.lidH / 2 + 0.02, hd + 0.022]}>
              <mesh material={mats.metal} position={[0, -0.03, 0]} castShadow>
                <boxGeometry args={[0.06, 0.1, 0.006]} />
              </mesh>
            </group>
            {/* The card's resting place and its soft shadow on the lid. */}
            <mesh rotation-x={-Math.PI / 2} rotation-z={0.05} position={[0.01, DIM.lidH / 2 + 0.0012, 0.03]} material={mats.cardShadow}>
              <planeGeometry args={[cw * 1.12, ch * 1.16]} />
            </mesh>
            <object3D ref={cardAnchor} position={[0, DIM.lidH / 2 + 0.0035, 0.015]} rotation-y={0.05} />
          </group>
        </group>
      </group>

      <group ref={card}>
        <mesh material={[mats.edge, mats.edge, mats.paper, mats.edge, mats.edge, mats.edge]} castShadow receiveShadow>
          <boxGeometry args={[cw, 0.004, ch]} />
        </mesh>
      </group>

      {mood === "wish" && (stage === "opening" || stage === "open") && <Surprise theme={theme} startRef={surpriseStart} reduced={reduced} lidTop={LID_TOP} />}
    </>
  );
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
interface FrameState {
  stage: WoodStage;
  t0: number;
  lid: number;
  lidFrom: number;
  attach: number;
  cardPos: THREE.Vector3;
  cardQ: THREE.Quaternion;
  fromPos: THREE.Vector3;
  fromQ: THREE.Quaternion;
  light: number;
  ready: boolean;
  started: boolean;
}
interface FrameCtx {
  s: FrameState;
  stage: WoodStage;
  reduced: boolean;
  light: number;
  mood: "wish" | "dread";
  portrait: boolean;
  cw: number;
  ch: number;
  mats: { cardShadow: THREE.MeshBasicMaterial };
  tmp: { p: THREE.Vector3; q: THREE.Quaternion; q2: THREE.Quaternion; v: THREE.Vector3; corners: THREE.Vector3[] };
  surpriseStart: MutableRefObject<number | null>;
  cardEl: HTMLDivElement | null;
  lid: THREE.Group | null;
  body: THREE.Group | null;
  card: THREE.Group | null;
  anchor: THREE.Object3D | null;
  hasp: THREE.Group | null;
  inside: THREE.PointLight | null;
  fill: THREE.HemisphereLight | null;
  spotL: THREE.SpotLight | null;
  spotR: THREE.SpotLight | null;
}

/** Sets the room environment on the scene; returns the cleanup. */
function attachEnvironment(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
  const rt = roomEnvironment(gl);
  scene.environment = rt.texture;
  return () => {
    scene.environment = null;
    rt.dispose();
  };
}

/** The box fills about 84% of a phone's width and about half a desktop's height. */
function fitCamera(camera: THREE.Camera, width: number, height: number, portrait: boolean, look: THREE.Vector3) {
  const cam = camera as THREE.PerspectiveCamera;
  const aspect = width / Math.max(1, height);
  const dist = CAM_POS.distanceTo(BOX_CENTER);
  const needW = portrait ? (DIM.w + 0.1) / 0.84 : (DIM.w + 0.1) / 0.36;
  const needH = 0.95 / 0.5;
  const vW = 2 * Math.atan(needW / 2 / dist / aspect);
  const vH = 2 * Math.atan(needH / 2 / dist);
  cam.fov = THREE.MathUtils.radToDeg(Math.max(vW, vH));
  cam.near = 0.1;
  cam.far = 20;
  cam.position.copy(CAM_POS);
  cam.lookAt(look);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** Puts each candle light at the flame of the table's DOM candle (same spots, unprojected onto the table). */
function placeCandles(camera: THREE.Camera, width: number, height: number, lights: (THREE.SpotLight | null)[], targets: THREE.Object3D[]) {
  const cam = camera as THREE.PerspectiveCamera;
  cam.updateMatrixWorld();
  const spots = candleSpots(width, height);
  const ray = new THREE.Raycaster();
  const table = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const toNdc = (fx: number, fy: number) => new THREE.Vector2(fx * 2 - 1, -(fy * 2 - 1));
  lights.forEach((l, i) => {
    if (!l) return;
    const s = spots[i];
    const base = new THREE.Vector3();
    ray.setFromCamera(toNdc(s.x, s.y), cam);
    if (!ray.ray.intersectPlane(table, base)) return;
    // The flame: the screen point above the wax, on the upright plane through the base facing the camera.
    ray.setFromCamera(toNdc(s.x, s.y - s.h * 1.45), cam);
    const upright = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), base);
    const flame = new THREE.Vector3();
    if (!ray.ray.intersectPlane(upright, flame)) flame.copy(base).setY(0.6);
    l.position.copy(flame);
    l.position.y = Math.max(1.1, Math.min(1.5, flame.y));
    // Point each cone straight down (tilted a little toward the box): every table point lies in front of the
    // light, so the shadow catcher never samples from behind it (that showed as a dark band).
    const t = targets[i];
    t.position.set(l.position.x * 0.8, 0, l.position.z + 0.05);
    t.updateMatrixWorld();
    l.target = t;
  });
}

/** One frame of the box: the stage poses, the candle flicker and the DOM card placement (outside React). */
function frameBox(c: FrameCtx, three: RootState) {
  const { s, stage, reduced, light, mood, portrait, cw, ch, mats, tmp, surpriseStart } = c;
  const scene = three.scene;
    const now = performance.now();
    if (!s.started) {
      s.started = true;
      s.t0 = now;
    }
    // A new stage: remember where everything was, so each move starts from the current pose.
    if (stage !== s.stage) {
      const keep = (s.stage === "opening" && stage === "open") || (s.stage === "open" && stage === "opening");
      s.stage = stage;
      if (!keep) {
        s.t0 = now;
        s.lidFrom = s.lid;
        s.fromPos.copy(s.cardPos);
        s.fromQ.copy(s.cardQ);
      }
    }
    const t = reduced ? 10 : (now - s.t0) / 1000;
    const L = c.lid;
    const B = c.body;
    const C = c.card;
    const A = c.anchor;
    if (!L || !B || !C || !A) return;

    // Light: candle strength and exposure follow `light`, with a slow flicker (all under 3 Hz).
    s.light += (light - s.light) * (reduced ? 1 : 0.04);
    const sec = now / 1000;
    const flick = (k: number) => 1 + 0.05 * Math.sin(sec * 5.65 + k) + 0.035 * Math.sin(sec * 14.4 + k * 2) + 0.02 * Math.sin(sec * 17.6 + k * 3);
    const lightK = 0.25 + 0.75 * s.light;
    const fl = reduced ? 1 : flick(0);
    const fr = reduced ? 1 : flick(1.7);
    if (c.spotL) c.spotL.intensity = 3.6 * lightK * fl;
    if (c.spotR) c.spotR.intensity = 3.2 * lightK * fr;
    if (c.fill) c.fill.intensity = 0.32 + 0.25 * s.light;
    scene.environmentIntensity = 0.18 + 0.5 * s.light;
    three.gl.toneMappingExposure = 0.62 + 0.62 * s.light;

    // The lid, the body jolts and the hasp.
    let lidA = 0;
    let jx = 0;
    let jy = 0;
    let jz = 0;
    let haspA = 0;
    let insideK = 0;
    let attach = 1;
    const free = tmp.p.set(0, 0, 0);
    const freeQ = tmp.q.identity();
    const st0 = s.stage;
    if (st0 === "closed") {
      lidA = s.lidFrom * (1 - ease(t / 0.5));
    } else if (st0 === "locked") {
      const j = 0.05 * pulse(t, 0.06, 0.12) + 0.032 * pulse(t, 0.34, 0.1) + 0.016 * pulse(t, 0.58, 0.08);
      lidA = -j;
      haspA = j * 4;
      const decay = Math.max(0, 1 - t / 0.9);
      jx = Math.sin(t * 44) * 0.005 * decay;
      jz = Math.sin(t * 37 + 1) * 0.004 * decay;
    } else if (st0 === "opening" || st0 === "open") {
      // The card is lifted off and laid on the table, then the lid swings back on its hinges.
      const u = outCubic((t - 0.3) / 1.05);
      lidA = OPEN_ANGLE * u + Math.sin(Math.min(1, Math.max(0, (t - 0.3) / 1.05)) * Math.PI) * -0.05;
      insideK = ease((t - 0.55) / 0.9);
      const cu = ease(t / 0.6);
      attach = 1 - cu;
      free.set(portrait ? 0.08 : 0.5, 0.0035, DIM.d / 2 + (portrait ? ch * 0.5 + 0.12 : ch * 0.5 + 0.02));
      freeQ.setFromAxisAngle(Y_AXIS, portrait ? -0.06 : -0.32);
    } else if (st0 === "lettered") {
      const u = outCubic((t - 0.25) / 1.0);
      lidA = OPEN_ANGLE * u;
      insideK = 0.6 * ease((t - 0.4) / 0.8);
      attach = 1 - ease(t / 0.35);
    } else if (st0 === "burst") {
      const u = Math.min(1, t / 0.14);
      lidA = s.lidFrom + (-2.35 - s.lidFrom) * outCubic(u) + (t > 0.14 ? 0.22 * Math.exp(-6 * (t - 0.14)) * Math.sin((t - 0.14) * 20) : 0);
      jy = 0.06 * Math.exp(-9 * t) * Math.abs(Math.sin(t * 30));
      jx = 0.02 * Math.exp(-7 * t) * Math.sin(t * 26);
      haspA = -1.4 * outCubic(u);
      attach = 1 - ease(t / 0.2);
    }
    s.lid = lidA;
    L.rotation.x = lidA;
    B.position.set(jx, jy, jz);
    B.rotation.z = jx * 1.5;
    if (c.hasp) c.hasp.rotation.x = haspA;
    if (c.inside) c.inside.intensity = insideK * (mood === "wish" ? 1.1 : 0.6) * lightK;

    // The card: attached to the lid (it rides the jolts), or on its own path.
    B.updateMatrixWorld(true);
    A.getWorldPosition(tmp.v);
    A.getWorldQuaternion(tmp.q2);
    if (st0 === "opening" || st0 === "open") {
      const cu = ease(t / 0.6);
      const start = s.fromPos.lengthSq() ? s.fromPos : tmp.v;
      C.position.lerpVectors(start, free, cu);
      C.position.y += Math.sin(cu * Math.PI) * 0.22;
      C.quaternion.slerpQuaternions(s.fromPos.lengthSq() ? s.fromQ : tmp.q2, freeQ, cu);
    } else if (st0 === "lettered") {
      // Lifted, then raised to face you, gently floating.
      const r = ease((t - 0.45) / 0.9);
      const hover = tmp.p.copy(s.fromPos.lengthSq() ? s.fromPos : tmp.v);
      hover.y += 0.12 * ease(t / 0.35);
      const up = new THREE.Vector3(0, portrait ? 0.78 : 0.85, portrait ? 0.22 : 0.5);
      up.y += reduced ? 0 : Math.sin(sec * 1.6) * 0.012;
      C.position.lerpVectors(hover, up, r);
      const face = faceCamera(C.position, three.camera.position, tmp.q);
      C.quaternion.slerpQuaternions(s.fromPos.lengthSq() ? s.fromQ : tmp.q2, face, r);
    } else if (st0 === "burst") {
      const u = ease(t / 0.55);
      free.set(-0.62, 0.0035, DIM.d / 2 + 0.3);
      freeQ.setFromAxisAngle(Y_AXIS, 1.1);
      C.position.lerpVectors(s.fromPos.lengthSq() ? s.fromPos : tmp.v, free, u);
      C.position.y += Math.sin(u * Math.PI) * 0.5;
      C.quaternion.slerpQuaternions(s.fromQ, freeQ, u);
    } else {
      C.position.copy(tmp.v);
      C.quaternion.copy(tmp.q2);
    }
    s.cardPos.copy(C.position);
    s.cardQ.copy(C.quaternion);
    s.attach = attach;
    mats.cardShadow.opacity = 0.55 * Math.max(0, attach);

    if ((st0 === "opening" || st0 === "open") && mood === "wish" && surpriseStart.current == null) surpriseStart.current = s.t0 + 650;
    if (!(st0 === "opening" || st0 === "open")) surpriseStart.current = null;

    // The DOM card text, laid over the card's top face.
    const el = c.cardEl;
    if (el) {
      C.updateMatrixWorld(true);
      const y = 0.0021;
      const pts = [
        [-cw / 2, -ch / 2],
        [cw / 2, -ch / 2],
        [-cw / 2, ch / 2],
        [cw / 2, ch / 2],
      ];
      const dst: number[] = [];
      let ok = true;
      pts.forEach(([x, z], i) => {
        const v = tmp.corners[i].set(x, y, z).applyMatrix4(C.matrixWorld).project(three.camera);
        if (v.z > 1 || v.z < -1) ok = false;
        dst.push(((v.x + 1) / 2) * three.size.width, ((1 - v.y) / 2) * three.size.height);
      });
      const css = ok ? quadToCss(CARD_PX.w, CARD_PX.h, dst) : null;
      if (css) {
        el.style.transform = css;
        el.classList.add("is-placed");
      } else el.classList.remove("is-placed");
    }
}

const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
/** The rotation that turns the card's face (+y) toward the camera with its top edge (-z) up. */
function faceCamera(pos: THREE.Vector3, cam: THREE.Vector3, out: THREE.Quaternion) {
  _y.copy(cam).sub(pos).normalize();
  _z.set(0, 1, 0).addScaledVector(_y, -_y.y).normalize().negate();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}

/** A gold inlay line just inside the lid edge. */
function Inlay({ material }: { material: THREE.Material }) {
  const i = 0.05;
  const w = DIM.w + 0.012 - i * 2;
  const d = DIM.d + 0.012 - i * 2;
  const y = DIM.lidH / 2 + 0.0006;
  const t = 0.007;
  return (
    <group position-y={y}>
      <mesh material={material} position={[0, 0, -d / 2]}>
        <boxGeometry args={[w, 0.0014, t]} />
      </mesh>
      <mesh material={material} position={[0, 0, d / 2]}>
        <boxGeometry args={[w, 0.0014, t]} />
      </mesh>
      <mesh material={material} position={[-w / 2, 0, 0]}>
        <boxGeometry args={[t, 0.0014, d]} />
      </mesh>
      <mesh material={material} position={[w / 2, 0, 0]}>
        <boxGeometry args={[t, 0.0014, d]} />
      </mesh>
    </group>
  );
}

export default function BoxCanvas(props: BoxCanvasProps) {
  const { onError } = props;
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: CAM_POS.toArray(), fov: 35, near: 0.1, far: 20 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.domElement.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          onError();
        });
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </Canvas>
  );
}

/** Fetches the textures of a theme (all three when no theme is given) so the box shows without a wait. */
export function warmBox(theme?: WoodTheme) {
  const list = theme ? themeTextures(theme) : (["christmas", "halloween", "congrats"] as WoodTheme[]).flatMap(themeTextures);
  useTexture.preload([...new Set(list)]);
}
