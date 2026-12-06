import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { COINS, coinFace, payoutFace } from "./coins";

/**
 * The story, driven by scroll:
 *  deploy 0→1  memecoins in free fall, tumbling → the canopy bursts open and
 *              gathers them into a net under it
 *  line   0→1  the bag drifts down toward a glowing line: SOL −10%
 *  pay    0→1  the bag touches the line, the coins flash, and green payout chips rise
 */
export type Stage = { deploy: number; line: number; pay: number; mx: number; my: number; side: number };

const GORES = 14;
const SC = 0.95;
const R = 2.5;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  v = clamp01(v);
  return v * v * (3 - 2 * v);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** A spring-ish overshoot for the canopy popping open. */
const pop = (t: number) => {
  t = clamp01(t);
  return 1 - Math.cos(t * Math.PI * 1.5) * Math.exp(-t * 4.2) * (1 - t * 0.2);
};

function useEnv() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);
}

/** A ripstop canopy: gores billow between the seams, the hem scallops and curls in, the crown has a vent. */
function canopyGeometry() {
  const g = new THREE.SphereGeometry(R, GORES * 10, 40, 0, Math.PI * 2, 0.09, 1.13);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const phi = Math.atan2(v.z, v.x) + Math.PI;
    const local = ((phi / (Math.PI * 2)) * GORES) % 1;
    const down = 1 - v.y / R;
    const bulge = Math.pow(Math.sin(local * Math.PI), 0.8) * 0.075 * Math.min(1, down * 2.2);
    const hem = clamp01((down - 0.5) / 0.16);
    const curl = 1 - 0.07 * hem * hem; // the skirt tucks in
    v.x *= (1 + bulge) * curl;
    v.z *= (1 + bulge) * curl;
    v.y += Math.sin(local * Math.PI) * 0.2 * hem;
    v.y *= 0.74;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function noiseCanvas(W: number, H: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  draw(cv.getContext("2d")!);
  return cv;
}

/** Gores, seam tapes, a hem tape and a faint ripstop grid; plus a wrinkle bump map. */
function canopyMaps() {
  const W = 2048, H = 512;
  const color = noiseCanvas(W, H, (g) => {
    for (let i = 0; i < GORES; i++) {
      const x0 = (i / GORES) * W, gw = W / GORES;
      g.fillStyle = i % 2 === 0 ? "#ff4a0c" : "#ffffff";
      g.fillRect(x0, 0, gw + 1, H);
      // each gore is lit in the middle and shadowed at its seams
      const gr = g.createLinearGradient(x0, 0, x0 + gw, 0);
      gr.addColorStop(0, "rgba(40,10,0,0.28)");
      gr.addColorStop(0.22, "rgba(40,10,0,0)");
      gr.addColorStop(0.5, "rgba(255,255,255,0.10)");
      gr.addColorStop(0.78, "rgba(40,10,0,0)");
      gr.addColorStop(1, "rgba(40,10,0,0.28)");
      g.fillStyle = gr;
      g.fillRect(x0, 0, gw + 1, H);
    }
    // ripstop grid
    g.globalAlpha = 0.05;
    g.fillStyle = "#000";
    for (let x = 0; x < W; x += 12) g.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 12) g.fillRect(0, y, W, 1);
    g.globalAlpha = 1;
    // seam tapes
    for (let i = 0; i < GORES; i++) {
      const x = (i / GORES) * W;
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(x - 4, 0, 8, H);
      g.fillStyle = "rgba(70,25,10,0.35)";
      g.fillRect(x - 1, 0, 2, H);
    }
    // crown band and hem tape (v: 0 = crown at the top of the canvas)
    g.fillStyle = "rgba(255,255,255,0.5)";
    g.fillRect(0, 0, W, 10);
    g.fillStyle = "#c9461a";
    g.fillRect(0, H - 18, W, 18);
    const shade = g.createLinearGradient(0, H * 0.55, 0, H);
    shade.addColorStop(0, "rgba(60,20,10,0)");
    shade.addColorStop(1, "rgba(60,20,10,0.28)");
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
  });
  const bump = noiseCanvas(1024, 256, (g) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, 1024, 256);
    const rnd = mulberry(5);
    // radial wrinkles running down from the crown
    for (let i = 0; i < 420; i++) {
      const x = rnd() * 1024;
      const y0 = rnd() * 120;
      const len = 60 + rnd() * 190;
      const gr = g.createLinearGradient(x - 3, 0, x + 3, 0);
      const c = rnd() > 0.5 ? 255 : 0;
      gr.addColorStop(0, `rgba(${c},${c},${c},0)`);
      gr.addColorStop(0.5, `rgba(${c},${c},${c},${0.12 + rnd() * 0.18})`);
      gr.addColorStop(1, `rgba(${c},${c},${c},0)`);
      g.fillStyle = gr;
      g.fillRect(x - 3, y0, 6, len);
    }
  });
  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bump);
  return { map, bumpMap };
}

/** A clear pouch: round belly, cinched neck, a ruffled open top. The coins show through. */
function sackGeometry() {
  const prof: [number, number][] = [
    [0.0, -4.5], [0.38, -4.47], [0.72, -4.34], [0.94, -4.1], [1.03, -3.8], [1.0, -3.5], [0.86, -3.24], [0.6, -3.04], [0.4, -2.94], [0.37, -2.88], [0.44, -2.8], [0.62, -2.7], [0.74, -2.64],
  ];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 64);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.x);
    const r = Math.hypot(v.x, v.z);
    // gathers above the neck, soft lumps in the belly where the coins push
    const top = clamp01((v.y + 2.92) / 0.28);
    const belly = clamp01(1 - Math.abs(v.y + 3.75) / 0.7);
    const k = 1 + top * 0.1 * Math.sin(a * 11) + belly * 0.015 * Math.sin(a * 5 + 1);
    v.x = Math.cos(a) * r * k;
    v.z = Math.sin(a) * r * k;
    v.y += top * 0.05 * Math.sin(a * 7);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Reeded coin edge: fine vertical ridges as a bump map. */
function reedMap() {
  const cv = noiseCanvas(512, 8, (g) => {
    for (let x = 0; x < 512; x += 4) {
      g.fillStyle = "#fff";
      g.fillRect(x, 0, 2, 8);
      g.fillStyle = "#000";
      g.fillRect(x + 2, 0, 2, 8);
    }
  });
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

/** Hem points where the suspension lines attach, in canopy space. */
const rimPoints = () =>
  Array.from({ length: GORES }, (_, i) => {
    const a = (i / GORES) * Math.PI * 2;
    const r = R * Math.sin(1.22) * 0.93;
    return new THREE.Vector3(Math.cos(a) * r, R * Math.cos(1.22) * 0.74, Math.sin(a) * r);
  });

/** Adds a time-driven flutter along the hem to a material's vertex shader. */
function flutter(mat: THREE.Material, u: { uTime: { value: number }; uAmp: { value: number } }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = u.uTime;
    sh.uniforms.uAmp = u.uAmp;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uAmp;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float ang = atan(transformed.z, transformed.x);
        float hemK = clamp((1.45 - transformed.y) / 0.9, 0.0, 1.0);
        float crown = clamp((transformed.y - 0.9) / 0.9, 0.0, 1.0);
        transformed.xz *= 1.0 + uAmp * (hemK * (0.016 * sin(uTime * 5.0 + ang * ${GORES}.0) + 0.012 * sin(uTime * 2.6 + ang * 3.0)) + crown * 0.012 * sin(uTime * 1.7));
        transformed.y += uAmp * hemK * 0.035 * sin(uTime * 3.4 + ang * 5.0);`,
      );
  };
}

const SACK_TOP = -2.7;
const CONF = -2.25; // where the canopy lines meet the riser

type CoinSeat = { home: THREE.Vector3; homeRot: THREE.Euler; fall: THREE.Vector3; axis: THREE.Vector3; w: number; rot: THREE.Euler; speed: number };

function Rig({ stage }: { stage: RefObject<Stage> }) {
  useEnv();
  const rig = useRef<THREE.Group>(null);
  const hero = useRef<THREE.Group>(null);
  const canopyG = useRef<THREE.Group>(null);
  const sack = useRef<THREE.Group>(null);
  const cordRefs = useRef<(THREE.Mesh | null)[]>([]);
  const link = useRef<THREE.Mesh>(null);
  const coinRefs = useRef<(THREE.Mesh | null)[]>([]);
    const chips = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.PointLight>(null);
  const ring = useRef<THREE.Mesh>(null);

  const geo = useMemo(canopyGeometry, []);
  const cmaps = useMemo(canopyMaps, []);
  const sackGeo = useMemo(sackGeometry, []);
  const rim = useMemo(rimPoints, []);
  const fl = useMemo(() => ({ uTime: { value: 0 }, uAmp: { value: 1 } }), []);
  const outerMat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ map: cmaps.map, bumpMap: cmaps.bumpMap, bumpScale: 1.2, roughness: 0.6, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color("#ffe3d2"), side: THREE.FrontSide });
    flutter(m, fl);
    return m;
  }, [cmaps, fl]);
  // the underside: sunlight through the fabric
  const innerMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: cmaps.map, emissiveMap: cmaps.map, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.42, color: new THREE.Color("#a88878"), roughness: 0.9, side: THREE.BackSide });
    flutter(m, fl);
    return m;
  }, [cmaps, fl]);
  const sackMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#eaf6ff", transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.2, specularIntensity: 1, side: THREE.DoubleSide, depthWrite: false }), []);

  const coinGeo = useMemo(() => new THREE.CylinderGeometry(0.6, 0.6, 0.13, 72, 1), []);
  const reed = useMemo(reedMap, []);
  const edge = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e3ad48", metalness: 1, roughness: 0.3, bumpMap: reed, bumpScale: 3 }), [reed]);
  const faces = useMemo(() => COINS.map((c) => new THREE.MeshPhysicalMaterial({ map: coinFace(c.symbol, c.image), metalness: 0.35, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2 })), []);

  // cords: unit-height cylinders stretched between two points each frame
  const cordGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), []);
  const cordMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f1ebe1", roughness: 0.55, metalness: 0.05 }), []);
  const riserMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d9cdb8", roughness: 0.8 }), []);
  const cv = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), []);
  const stretch = (mesh: THREE.Mesh | null, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    if (!mesh) return;
    cv.d.subVectors(b, a);
    const len = cv.d.length();
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(cv.up, cv.d.normalize());
    mesh.scale.set(r, len, r);
  };

  const seats = useMemo<CoinSeat[]>(() => {
    const rnd = mulberry(7);
    const n = COINS.length;
    return COINS.map((_, i) => {
      // a fan of coins bursting out of the sack's mouth
      const f = n > 1 ? i / (n - 1) : 0.5;
      const fan = (f - 0.5) * 1.9;
      const back = i % 2 === 0 ? -0.12 : 0.14;
      return {
        home: new THREE.Vector3(Math.cos(i * 2.39996) * 0.55 * Math.sqrt((i + 0.5) / n), -3.72 + Math.sin(i * 2.39996) * 0.42 * Math.sqrt((i + 0.5) / n), back + Math.sin(i * 1.3) * 0.18),
        homeRot: new THREE.Euler(Math.PI / 2 - 0.35 + (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 1.2),
        fall: new THREE.Vector3((rnd() - 0.5) * 4.4, (i / n) * 13 - 6.5 + rnd() * 0.8, (rnd() - 0.5) * 3.2 - 0.3),
        axis: new THREE.Vector3(1, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4).normalize(),
        w: 2.2 + rnd() * 2.6,
        rot: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6),
        speed: 0.75 + rnd() * 0.5,
      };
    });
  }, []);

  const farRefs = useRef<(THREE.Mesh | null)[]>([]);
  const far = useMemo(() => {
    const rnd = mulberry(23);
    return Array.from({ length: 14 }, (_, i) => ({ m: i % COINS.length, x: (rnd() - 0.5) * 6, y: rnd() * 18, z: -5 - rnd() * 5, sp: 1.2 + rnd() * 0.6, s: 0.5 + rnd() * 0.25, w: 2 + rnd() * 3 }));
  }, []);

  const N_CHIPS = 26;
  const chipSeeds = useMemo(() => {
    const rnd = mulberry(11);
    return Array.from({ length: N_CHIPS }, () => ({ ph: rnd(), vx: (rnd() - 0.5) * 3.2, vy: 4.6 + rnd() * 2.2, vz: 0.3 + rnd() * 1.6, w: 8 + rnd() * 8, ax: rnd() * 6 }));
  }, []);
  const m = useMemo(() => ({ mat: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(), v: new THREE.Vector3() }), []);
  const fallY = useRef(0);
  const sideX = useRef(3);
  const tmpQ = useMemo(() => new THREE.Quaternion(), []);
  const tmpQ2 = useMemo(() => new THREE.Quaternion(), []);

  useFrame((state, dt) => {
    const s = stage.current;
    if (!s || !rig.current || !hero.current || !canopyG.current || !sack.current) return;
    const t = state.clock.elapsedTime;
    fl.uTime.value = t;
    const d = clamp01(s.deploy);
    const enter = clamp01((d - 0.22) / 0.4);
    const open = pop(clamp01((d - 0.22) / 0.22));
    const gather = smooth((d - 0.55) / 0.33);
    const ln = smooth(s.line);
    const pay = clamp01(s.pay);
    const narrow = state.size.width / state.size.height < 0.9;

    // rig: lifts after the catch, eases between sides of the page
    rig.current.scale.setScalar(narrow ? SC * 0.72 : SC);
    const lift = smooth((d - 0.85) / 0.15);
    rig.current.position.y = (narrow ? 1.35 : 0) + lerp(0.55, 1.0, lift) - ln * 0.1 + Math.sin(t * 1.1) * 0.05 * open;
    sideX.current += (s.side - sideX.current) * Math.min(1, dt * 2.2);
    rig.current.position.x = sideX.current + s.mx * 0.2;
    rig.current.rotation.y = s.mx * 0.2;

    // the hero entrance: swoops in from the top right, banking, overshoots, swings back
    const back = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
    const ex = back(enter);
    hero.current.position.set(lerp(9, 0, ex), lerp(10, 0, 1 - Math.pow(1 - enter, 3)), 0);
    const settle = Math.exp(-Math.max(0, d - 0.62) * 9);
    hero.current.rotation.z = lerp(0.65, 0, ex) + Math.sin(t * 0.9) * 0.05 + Math.sin(d * 30) * 0.08 * settle * (enter >= 1 ? 1 : 0);
    hero.current.visible = d > 0.225;
    fl.uAmp.value = 1 + (1 - enter) * 2.5; // flaps hard in the dive

    // canopy pops open from a bundle at the start of the dive
    const w = lerp(0.25, 1, open);
    const h = lerp(0.55, 1, open) * (1 + Math.sin(t * 2.1) * 0.015);
    canopyG.current.scale.set(w, h, w);

    // the sack swings like a pendulum under the riser, and sags as the coins land
    const sag = Math.sin(clamp01((d - 0.75) / 0.22) * Math.PI);
    sack.current.rotation.z = Math.sin(t * 1.6) * 0.04 + (1 - enter) * -0.25;
    sack.current.scale.set(1 + sag * 0.05, 1 - sag * 0.06, 1 + sag * 0.05);

    // cords: hem → a steel link, then four webbing risers → the bag's neck
    for (let i = 0; i < GORES; i++) {
      const r = rim[i];
      cv.a.set(r.x * w, r.y * h - 0.02, r.z * w);
      cv.b.set(Math.cos(i) * 0.05, CONF + 0.06, Math.sin(i) * 0.05);
      stretch(cordRefs.current[i], cv.a, cv.b, 0.011);
    }
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + Math.PI / 4;
      cv.a.set(Math.cos(a) * 0.05, CONF - 0.05, Math.sin(a) * 0.05);
      cv.b.set(Math.cos(a) * 0.34, -2.86, Math.sin(a) * 0.34);
      stretch(cordRefs.current[GORES + j], cv.a, cv.b, 0.03);
    }
    if (link.current) link.current.position.set(0, CONF, 0);

    // camera
    state.camera.position.x = s.mx * 0.5;
    state.camera.position.y = 0.5 + s.my * 0.3 - (narrow ? 1.6 : 0);
    state.camera.position.z = narrow ? 19 : 12.5;
    state.camera.lookAt(0, narrow ? -1.6 : -0.45, 0);

    // coins: flip end over end as they fall, drift on the air, then arc into the sack
    fallY.current += dt * lerp(1.35, 0, gather);
    const hp = hero.current.position;
    coinRefs.current.forEach((c, i) => {
      if (!c) return;
      const st = seats[i];
      const SPAN = 13;
      const wrapY = ((((st.fall.y - fallY.current * st.speed + SPAN / 2) % SPAN) + SPAN) % SPAN) - SPAN / 2;
      const drift = Math.sin(t * (0.7 + st.speed * 0.5) + i * 1.7) * 0.35;
      const fx = (st.fall.x + drift) / SC;
      const fy = (wrapY - rig.current!.position.y) / SC;
      const hx = st.home.x + hp.x;
      const hy = st.home.y + hp.y + Math.sin(t * 1.3 + i) * 0.015;
      const g2 = gather;
      c.position.set(lerp(fx, hx, g2), lerp(fy, hy, g2) + Math.sin(g2 * Math.PI) * 1.1, lerp(st.fall.z, st.home.z, g2));
      // tumbling rotation (flip about a per-coin axis) blended into the resting fan
      tmpQ.setFromEuler(st.rot);
      tmpQ2.setFromAxisAngle(st.axis, t * st.w);
      tmpQ.premultiply(tmpQ2);
      m.e.copy(st.homeRot);
      m.q.setFromEuler(m.e);
      tmpQ.slerp(m.q, g2);
      c.quaternion.copy(tmpQ);
      const sc = lerp(1, 0.58, g2);
      c.scale.setScalar(sc);
    });

    farRefs.current.forEach((c, i) => {
      if (!c) return;
      const f = far[i];
      const y = ((((f.y - fallY.current * f.sp) % 18) + 18) % 18) - 9;
      c.position.set(f.x + sideX.current * 1.9 + Math.sin(t * 0.8 + i) * 0.3, y, f.z);
      c.rotation.set(t * f.w, 0.3, Math.sin(t + i) * 0.4);
      c.scale.setScalar(f.s * (1 - gather));
      c.visible = gather < 0.99;
    });

    // payout: a fountain of $ coins out of the sack's mouth, arcing up and away
    const flow = smooth(pay / 0.12) * (1 - smooth((pay - 0.85) / 0.25));
    const mouthX = rig.current.position.x + hp.x * SC;
    const mouthY = rig.current.position.y + (hp.y + SACK_TOP + 0.2) * SC;
    if (chips.current) {
      chipSeeds.forEach((c, i) => {
        const L = 2.6;
        const age = (t * 0.55 + c.ph * L) % L;
        const k = age / L;
        // rise up out of the bag, spreading and swaying like they're floating
        m.p.set(
          mouthX + c.vx * 0.9 * k + Math.sin(t * 1.6 + c.ax) * 0.2 * k,
          mouthY + 0.1 + k * (1.6 + c.vy * 0.2) - k * k * 0.6,
          1.2 + c.vz * k,
        );
        m.e.set(Math.PI / 2 + Math.sin(t * 2 + c.ax) * 0.5, t * (1.2 + c.w * 0.08) + c.ax, Math.sin(t + c.ax) * 0.3);
        m.q.setFromEuler(m.e);
        const sz = flow * 0.62 * Math.min(1, k * 6) * (1 - smooth((k - 0.7) / 0.3));
        m.s.set(sz, sz, sz);
        m.mat.compose(m.p, m.q, m.s);
        chips.current!.setMatrixAt(i, m.mat);
      });
      chips.current.instanceMatrix.needsUpdate = true;
    }
    if (glow.current) {
      glow.current.position.set(mouthX, mouthY + 0.4, 1.4);
      glow.current.intensity = 14 * flow;
    }
    if (ring.current) {
      const rk = clamp01(pay / 0.35);
      ring.current.position.set(mouthX, mouthY, 0.4);
      ring.current.scale.setScalar(0.3 + rk * 3.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = pay > 0 ? 0.55 * (1 - rk) : 0;
    }
  });

  const chipMats = useMemo(() => {
    const face = new THREE.MeshPhysicalMaterial({ map: payoutFace(), metalness: 0.25, roughness: 0.3, clearcoat: 0.8 });
    return [new THREE.MeshStandardMaterial({ color: "#2fbf86", metalness: 0.7, roughness: 0.3, bumpMap: reed, bumpScale: 2 }), face, face];
  }, [reed]);

  return (
    <>
      <group ref={rig}>
        <group ref={hero}>
          <group ref={canopyG}>
            <mesh geometry={geo} material={outerMat} />
            <mesh geometry={geo} material={innerMat} />
          </group>
          {Array.from({ length: GORES + 4 }, (_, i) => (
            <mesh key={i} ref={(el) => (cordRefs.current[i] = el)} geometry={cordGeo} material={i < GORES ? cordMat : riserMat} frustumCulled={false} />
          ))}
          <mesh ref={link}>
            <torusGeometry args={[0.07, 0.022, 10, 24]} />
            <meshStandardMaterial color="#c9ced6" metalness={1} roughness={0.25} />
          </mesh>
          <group ref={sack} position={[0, -2.9, 0]}>
            <group position={[0, 2.9, 0]}>
              <mesh geometry={sackGeo} material={sackMat} rotation={[0, Math.PI, 0]} />
              <mesh position={[0, -2.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.36, 0.045, 12, 48]} />
                <meshStandardMaterial color="#cdbb9a" roughness={0.9} />
              </mesh>
            </group>
          </group>
        </group>
        {COINS.map((c, i) => (
          <mesh key={c.symbol} ref={(el) => (coinRefs.current[i] = el)} geometry={coinGeo} material={[edge, faces[i], faces[i]]} />
        ))}
      </group>

      {far.map((f, i) => (
        <mesh key={i} ref={(el) => (farRefs.current[i] = el)} geometry={coinGeo} material={[edge, faces[f.m], faces[f.m]]} />
      ))}


      <mesh ref={ring} rotation={[0, 0, 0]}>
        <ringGeometry args={[0.9, 1, 64]} />
        <meshBasicMaterial color="#8ff0c4" transparent opacity={0} depthWrite={false} />
      </mesh>
      <pointLight ref={glow} color="#7fe8c0" distance={7} intensity={0} />

      <instancedMesh ref={chips} args={[undefined, undefined, N_CHIPS]} material={chipMats} frustumCulled={false}>
        <cylinderGeometry args={[0.42, 0.42, 0.08, 48]} />
      </instancedMesh>

      <hemisphereLight args={["#dbe8ff", "#3a2a22", 0.95]} />
      <directionalLight position={[5, 7, 6]} intensity={2.3} color="#fff2df" />
      <directionalLight position={[-6, -1, -4]} intensity={0.9} color="#ffb98a" />
      <directionalLight position={[0, -6, 3]} intensity={0.35} color="#9ec2ff" />
    </>
  );
}

export function Scene({ stage, active }: { stage: RefObject<Stage>; active: boolean }) {
  return (
    <Canvas
      className="scene"
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0.4, 12], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <Rig stage={stage} />
    </Canvas>
  );
}

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
