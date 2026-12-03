"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DIM, type WoodTheme } from "./assets";

/**
 * The Wish surprises that rise out of the opened box. Simple physics only: gravity, drag, bounces with
 * friction, flutter. Christmas: snowflakes with depth of field and a small mercury-glass star ornament.
 * Halloween: wrapped candies tumbling onto the table and a small friendly sheet ghost. Congrats: paper and foil
 * confetti that curls, flutters and catches the candlelight. Nothing flashes. Reduced motion: one still frame.
 */
interface Props {
  theme: WoodTheme;
  /** performance.now() time at which the surprise starts; null: not yet. */
  startRef: MutableRefObject<number | null>;
  reduced: boolean;
  lidTop: number;
}

/** Still frame time for reduced motion (seconds after the start). */
const STILL_AT = 1.7;
const MAX_DT = 1 / 30;
const HW = DIM.w / 2 - DIM.wall;
const HD = DIM.d / 2 - DIM.wall;

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Floor height under a point: the table, or the floor of the box inside its walls. */
function floorAt(x: number, z: number, y: number) {
  return Math.abs(x) < HW && Math.abs(z) < HD && y < DIM.bodyH + 0.05 ? DIM.wall : 0;
}

/** Runs `step(dt, t)` from the start time; with reduced motion it simulates to STILL_AT once and stops. */
function useSim(startRef: MutableRefObject<number | null>, reduced: boolean, step: (dt: number, t: number) => void) {
  const st = useRef({ t: 0, done: false });
  useFrame((_, delta) => {
    const s = st.current;
    const start = startRef.current;
    if (start == null || performance.now() < start || s.done) return;
    if (reduced) {
      while (s.t < STILL_AT) {
        step(1 / 60, s.t);
        s.t += 1 / 60;
      }
      s.done = true;
      return;
    }
    const dt = Math.min(MAX_DT, delta);
    s.t += dt;
    step(dt, s.t);
  });
}

// ---------- Christmas ----------

function flakeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.translate(64, 64);
  g.strokeStyle = "#fff";
  g.lineCap = "round";
  g.shadowColor = "rgba(255,255,255,0.8)";
  g.shadowBlur = 3;
  for (let a = 0; a < 6; a++) {
    g.save();
    g.rotate((a * Math.PI) / 3);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -54);
    g.stroke();
    g.lineWidth = 3.5;
    for (const [y, l] of [
      [-20, 15],
      [-34, 12],
      [-46, 7],
    ]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(l, y - l * 0.8);
      g.moveTo(0, y);
      g.lineTo(-l, y - l * 0.8);
      g.stroke();
    }
    g.restore();
  }
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(0, 0, 7, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const SNOW_N = 170;

function Snow({ startRef, reduced, lidTop }: Omit<Props, "theme">) {
  const r = useMemo(() => seeded(2512), []);
  const data = useMemo(() => {
    const pos = new Float32Array(SNOW_N * 3);
    const vel = new Float32Array(SNOW_N * 3);
    const sizes = new Float32Array(SNOW_N);
    const rot = new Float32Array(SNOW_N);
    const alpha = new Float32Array(SNOW_N);
    const delay = new Float32Array(SNOW_N);
    const spin = new Float32Array(SNOW_N);
    const ph = new Float32Array(SNOW_N);
    const melt = new Float32Array(SNOW_N);
    for (let i = 0; i < SNOW_N; i++) {
      pos.set([(r() * 2 - 1) * HW * 0.9, DIM.bodyH * 0.6, (r() * 2 - 1) * HD * 0.9], i * 3);
      const a = r() * Math.PI * 2;
      const h = 0.15 + r() * 0.75;
      vel.set([Math.cos(a) * h, 1.6 + r() * 1.6, Math.sin(a) * h + 0.25], i * 3);
      sizes[i] = 0.014 + Math.pow(r(), 3) * 0.055;
      rot[i] = r() * Math.PI * 2;
      spin[i] = (r() * 2 - 1) * 1.4;
      delay[i] = r() * 1.0;
      ph[i] = r() * 10;
      melt[i] = 1;
    }
    return { pos, vel, sizes, rot, alpha, delay, spin, ph, melt };
  }, [r]);
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.pos, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(data.sizes, 1));
    g.setAttribute("aRot", new THREE.BufferAttribute(data.rot, 1));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(data.alpha, 1));
    return g;
  }, [data]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { map: { value: flakeTexture() }, uScale: { value: 400 }, uFocus: { value: 3.4 } },
        vertexShader: /* glsl */ `
          attribute float aSize; attribute float aRot; attribute float aAlpha;
          uniform float uScale; uniform float uFocus;
          varying float vRot; varying float vAlpha; varying float vBlur;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = -mv.z;
            vBlur = clamp(abs(d - uFocus) * 3.2, 0.0, 5.0);
            gl_PointSize = aSize * uScale / d * (1.0 + vBlur * 0.22);
            vRot = aRot;
            vAlpha = aAlpha * (1.0 - vBlur * 0.12);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D map;
          varying float vRot; varying float vAlpha; varying float vBlur;
          void main() {
            vec2 p = gl_PointCoord - 0.5;
            float c = cos(vRot), s = sin(vRot);
            p = mat2(c, -s, s, c) * p;
            float a = texture2D(map, p + 0.5, vBlur).r;
            gl_FragColor = vec4(vec3(1.0, 0.97, 0.93), a * vAlpha);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame((three) => snowUniforms(mat, three.camera, three.size.height * three.gl.getPixelRatio(), lidTop));
  useSim(startRef, reduced, (dt, t) => stepSnow(data, geom, dt, t));

  return <points geometry={geom} material={mat} frustumCulled={false} renderOrder={5} />;
}

type SnowData = Record<"pos" | "vel" | "sizes" | "rot" | "alpha" | "delay" | "spin" | "ph" | "melt", Float32Array>;

/** Point size in pixels per world unit at distance 1, and the focus distance for the depth of field. */
function snowUniforms(mat: THREE.ShaderMaterial, camera: THREE.Camera, heightPx: number, lidTop: number) {
  const cam = camera as THREE.PerspectiveCamera;
  mat.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
  mat.uniforms.uFocus.value = cam.position.distanceTo(new THREE.Vector3(0, lidTop + 0.3, 0.1));
}

function stepSnow(data: SnowData, geom: THREE.BufferGeometry, dt: number, t: number) {
  {
    const { pos, vel, rot, alpha, delay, spin, ph, melt } = data;
    for (let i = 0; i < SNOW_N; i++) {
      if (t < delay[i]) continue;
      const k = i * 3;
      const y = pos[k + 1];
      if (y <= 0.004) {
        melt[i] = Math.max(0, melt[i] - dt * 1.2);
        alpha[i] = melt[i] * 0.9;
        continue;
      }
      // Gravity and heavy air drag: up out of the box, then a slow fall with a sideways sway.
      vel[k + 1] -= 2.6 * dt;
      const drag = Math.exp(-3.2 * dt);
      vel[k] *= drag;
      vel[k + 1] *= drag;
      vel[k + 2] *= drag;
      const sway = Math.sin(t * 1.4 + ph[i]) * 0.22;
      pos[k] += (vel[k] + sway) * dt;
      pos[k + 1] = Math.max(0.003, y + vel[k + 1] * dt);
      pos[k + 2] += (vel[k + 2] + Math.cos(t * 1.1 + ph[i]) * 0.08) * dt;
      rot[i] += spin[i] * dt;
      alpha[i] = Math.min(0.78, alpha[i] + dt * 4);
    }
    geom.attributes.position.needsUpdate = true;
    geom.attributes.aRot.needsUpdate = true;
    geom.attributes.aAlpha.needsUpdate = true;
  }
}

function starGeometry() {
  const sh = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 ? 0.048 : 0.115;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) sh.moveTo(x, y);
    else sh.lineTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.012, bevelSegments: 4, curveSegments: 4 });
  g.center();
  return g;
}

function Star({ startRef, reduced, lidTop }: Omit<Props, "theme">) {
  const g = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const geo = useMemo(() => starGeometry(), []);
  const mat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: "#ffd98e", metalness: 0.6, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, emissive: new THREE.Color("#ffa24a"), emissiveIntensity: 0.5, iridescence: 0.25 }),
    [],
  );
  useSim(startRef, reduced, (_, t) => {
    const o = g.current;
    if (!o) return;
    const u = 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - 0.2) / 1.5)), 3);
    o.visible = t > 0.2;
    o.position.set(0, DIM.bodyH * 0.5 + (lidTop + 0.42 - DIM.bodyH * 0.5) * u + Math.sin(t * 1.5) * 0.012 * u, 0.06);
    o.rotation.y = t * 0.55;
    o.rotation.z = Math.sin(t * 1.1) * 0.08;
    if (glow.current) glow.current.intensity = 0.9 * u;
  });
  return (
    <group ref={g} visible={false}>
      <mesh geometry={geo} material={mat} castShadow />
      {/* The little cap and the thread loop it hangs from. */}
      <mesh material={mat} position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.012, 0.014, 0.018, 12]} />
      </mesh>
      <mesh material={mat} position={[0, 0.148, 0]}>
        <torusGeometry args={[0.009, 0.002, 6, 16]} />
      </mesh>
      <pointLight ref={glow} color="#ffc27a" intensity={0} distance={1.2} decay={2} />
    </group>
  );
}

// ---------- Halloween ----------

function candyGeometry() {
  const body = new THREE.SphereGeometry(1, 20, 14);
  body.scale(0.058, 0.036, 0.036);
  const ends = [1, -1].map((s) => {
    const c = new THREE.ConeGeometry(0.034, 0.05, 10, 1, true);
    c.scale(1, 1, 0.38);
    c.rotateZ((s * Math.PI) / 2);
    c.translate(s * 0.075, 0, 0);
    return c;
  });
  const g = mergeGeometries([body.toNonIndexed(), ...ends.map((e) => e.toNonIndexed())]);
  return g ?? body;
}

const CANDY_N = 16;
const CANDY_COLORS = ["#d8542a", "#6c3a9e", "#e3b22c", "#3f8a4c", "#b8262e", "#efe7d6", "#e37a1c", "#2f5f9e"];

function Candies({ startRef, reduced }: Omit<Props, "theme" | "lidTop">) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => candyGeometry(), []);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ metalness: 0.5, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, side: THREE.DoubleSide }), []);
  const sim = useMemo(() => {
    const r = seeded(3110);
    return Array.from({ length: CANDY_N }, () => {
      const a = r() * Math.PI * 2;
      const h = 0.95 + r() * 0.6;
      return {
        p: new THREE.Vector3((r() * 2 - 1) * 0.2, DIM.bodyH * 0.6, (r() * 2 - 1) * 0.12),
        v: new THREE.Vector3(Math.cos(a) * h, 2.6 + r() * 0.9, Math.abs(Math.sin(a)) * h * 0.8 + 0.45),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
        axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
        w: 6 + r() * 8,
        delay: r() * 0.45,
        rest: false,
      };
    });
  }, []);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < CANDY_N; i++) m.setColorAt(i, c.set(CANDY_COLORS[i % CANDY_COLORS.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), x: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), hide: new THREE.Vector3(0, 0, 0) }), []);
  useSim(startRef, reduced, (dt, t) => stepCandies(mesh.current, sim, tmp, dt, t));
  return <instancedMesh ref={mesh} args={[geo, mat, CANDY_N]} castShadow frustumCulled={false} />;
}

function ghostGeometry() {
  const pts = [
    [0.0, 0.31],
    [0.055, 0.305],
    [0.1, 0.285],
    [0.135, 0.245],
    [0.152, 0.19],
    [0.158, 0.12],
    [0.163, 0.05],
    [0.175, -0.01],
    [0.195, -0.05],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 56);
}

function Ghost({ startRef, reduced, lidTop }: Omit<Props, "theme">) {
  const g = useRef<THREE.Group>(null);
  const geo = useMemo(() => ghostGeometry(), []);
  const uTime = useMemo(() => ({ value: 0 }), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: "#f3f0ea", roughness: 0.88, sheen: 0.7, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.96 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float hem = clamp((0.13 - position.y) / 0.18, 0.0, 1.0);
          float ang = atan(position.z, position.x);
          float wave = sin(ang * 7.0 + uTime * 2.6) * 0.5 + sin(ang * 3.0 - uTime * 1.7) * 0.5;
          transformed.xz *= 1.0 + wave * 0.07 * hem;
          transformed.y += wave * 0.012 * hem;`,
        );
    };
    return m;
  }, [uTime]);
  const eye = useMemo(() => new THREE.MeshBasicMaterial({ color: "#16110f" }), []);
  useSim(startRef, reduced, (_, t) => {
    const o = g.current;
    if (!o) return;
    setValue(uTime, t);
    const u = 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - 0.35) / 1.6)), 3);
    o.visible = t > 0.35;
    o.position.set(0, DIM.wall + (lidTop + 0.42 - DIM.wall) * u + Math.sin(t * 1.8) * 0.018 * u, 0.04);
    o.rotation.z = Math.sin(t * 1.2) * 0.07;
    o.rotation.x = -0.55;
  });
  return (
    <group ref={g} visible={false} scale={1.2}>
      <mesh geometry={geo} material={mat} castShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} material={eye} position={[s * 0.045, 0.2, 0.151]} rotation-y={s * 0.3} scale={[0.016, 0.024, 1]}>
          <circleGeometry args={[1, 20]} />
        </mesh>
      ))}
    </group>
  );
}

// ---------- Congrats ----------

function confettiGeometry() {
  const g = new THREE.PlaneGeometry(0.05, 0.03, 6, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) * p.getX(i) * 9);
  g.computeVertexNormals();
  return g;
}

const PAPER = ["#f3e6c8", "#e39a76", "#77ab9e", "#c9504f", "#efbe4c", "#8f72ad", "#f6f1e6"];
const FOIL = ["#e4bf62", "#d6d6d6", "#e2a48a"];

function ConfettiSet({ startRef, reduced, n, colors, foil, seed }: { startRef: Props["startRef"]; reduced: boolean; n: number; colors: string[]; foil: boolean; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => confettiGeometry(), []);
  const mat = useMemo(
    () => (foil ? new THREE.MeshStandardMaterial({ metalness: 0.65, roughness: 0.3, side: THREE.DoubleSide, emissive: new THREE.Color("#3a2a10"), emissiveIntensity: 0.6 }) : new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.72, side: THREE.DoubleSide, emissive: new THREE.Color("#1a120c"), emissiveIntensity: 0.5 })),
    [foil],
  );
  const sim = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: n }, () => {
      const a = r() * Math.PI * 2;
      const h = 0.25 + r() * 1.25;
      return {
        p: new THREE.Vector3((r() * 2 - 1) * 0.25, DIM.bodyH * 0.7, (r() * 2 - 1) * 0.15),
        v: new THREE.Vector3(Math.cos(a) * h, 3.6 + r() * 1.8, Math.sin(a) * h + 0.3),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
        axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
        w: 8 + r() * 10,
        ph: r() * 10,
        fq: 4 + r() * 4,
        delay: r() * 0.22,
        yaw: r() * Math.PI * 2,
        landed: false,
        s: 0.7 + r() * 0.6,
      };
    });
  }, [n, seed]);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) m.setColorAt(i, c.set(colors[i % colors.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [n, colors]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), sc: new THREE.Vector3(), zero: new THREE.Vector3() }), []);
  useSim(startRef, reduced, (dt, t) => stepConfetti(mesh.current, sim, tmp, dt, t));
  return <instancedMesh ref={mesh} args={[geo, mat, n]} frustumCulled={false} />;
}

export function Surprise({ theme, startRef, reduced, lidTop }: Props) {
  if (theme === "christmas")
    return (
      <>
        <Snow startRef={startRef} reduced={reduced} lidTop={lidTop} />
        <Star startRef={startRef} reduced={reduced} lidTop={lidTop} />
      </>
    );
  if (theme === "halloween")
    return (
      <>
        <Candies startRef={startRef} reduced={reduced} />
        <Ghost startRef={startRef} reduced={reduced} lidTop={lidTop} />
      </>
    );
  return (
    <>
      <ConfettiSet startRef={startRef} reduced={reduced} n={170} colors={PAPER} foil={false} seed={77} />
      <ConfettiSet startRef={startRef} reduced={reduced} n={80} colors={FOIL} foil seed={91} />
    </>
  );
}

interface Candy { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; w: number; delay: number; rest: boolean }
interface Confetto { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; w: number; ph: number; fq: number; delay: number; yaw: number; landed: boolean; s: number }

/** Sets a shader uniform (kept outside the components so the frame loop does not mutate hook values). */
function setValue(u: { value: number }, v: number) {
  u.value = v;
}

function stepConfetti(m: THREE.InstancedMesh | null, sim: Confetto[], tmp: { m: THREE.Matrix4; q: THREE.Quaternion; sc: THREE.Vector3; zero: THREE.Vector3 }, dt: number, t: number) {
    if (!m) return;
    sim.forEach((c, i) => {
      if (t < c.delay) {
        m.setMatrixAt(i, tmp.m.compose(c.p, c.q, tmp.zero));
        return;
      }
      if (!c.landed) {
        c.v.y -= 7 * dt;
        // Paper drag: strong, stronger when falling (it floats down), plus a sideways flutter.
        const k = Math.exp(-(c.v.y < 0 ? 4.2 : 1.8) * dt);
        c.v.multiplyScalar(k);
        c.v.x += Math.sin(t * c.fq + c.ph) * 1.3 * dt;
        c.v.z += Math.cos(t * c.fq * 0.8 + c.ph) * 0.7 * dt;
        c.p.addScaledVector(c.v, dt);
        c.w = Math.max(4, c.w * Math.exp(-0.5 * dt));
        c.q.premultiply(tmp.q.setFromAxisAngle(c.axis, c.w * dt));
        const fl = floorAt(c.p.x, c.p.z, c.p.y) + 0.0016 + (i % 7) * 0.0003;
        if (c.p.y < fl && c.v.y < 0) {
          c.p.y = fl;
          c.landed = true;
          c.q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, c.yaw));
        }
      }
      m.setMatrixAt(i, tmp.m.compose(c.p, c.q, tmp.sc.setScalar(c.s)));
    });
    m.instanceMatrix.needsUpdate = true;
}

function stepCandies(m: THREE.InstancedMesh | null, sim: Candy[], tmp: { m: THREE.Matrix4; q: THREE.Quaternion; x: THREE.Vector3; s: THREE.Vector3; hide: THREE.Vector3 }, dt: number, t: number) {
    if (!m) return;
    sim.forEach((c, i) => {
      if (t < c.delay) {
        m.setMatrixAt(i, tmp.m.compose(c.p, c.q, tmp.hide));
        return;
      }
      const R = 0.034;
      if (!c.rest) {
        c.v.y -= 6.5 * dt;
        c.p.addScaledVector(c.v, dt);
        c.q.premultiply(tmp.q.setFromAxisAngle(c.axis, c.w * dt));
        const fl = floorAt(c.p.x, c.p.z, c.p.y) + R;
        if (c.p.y < fl) {
          c.p.y = fl;
          if (Math.abs(c.v.y) < 0.6) {
            c.rest = true;
          } else {
            c.v.y = -c.v.y * 0.32;
            c.v.x *= 0.55;
            c.v.z *= 0.55;
            c.w *= 0.45;
          }
        }
      } else {
        // Rolling to a stop, settling with the long axis flat on the table.
        const k = Math.exp(-5 * dt);
        c.v.x *= k;
        c.v.z *= k;
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        tmp.x.set(1, 0, 0).applyQuaternion(c.q);
        const flat = tmp.x.clone().setY(0);
        if (flat.lengthSq() > 1e-6) {
          flat.normalize();
          c.q.premultiply(tmp.q.setFromUnitVectors(tmp.x, flat).slerp(new THREE.Quaternion(), 1 - Math.min(1, dt * 8)));
        }
      }
      m.setMatrixAt(i, tmp.m.compose(c.p, c.q, tmp.s));
    });
    m.instanceMatrix.needsUpdate = true;
}
