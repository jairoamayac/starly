/** The clay everything is made of, and the pieces: Beat (our character), coins, places, gate, jar. */
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const C = {
  gold: "#fdda24",
  lilac: "#b7ace8",
  teal: "#00a7b5",
  navy: "#002e5d",
  stone: "#d6d3c4",
  ink: "#161616",
  white: "#fbfaf5",
  red: "#ff5a28",
};

/** Same numbers on every visit: props never jump around between loads. */
export const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** Hand-pressed clay: soft lumps, fine grain and a few thumb marks. Tiles in both directions. */
let press: T.CanvasTexture | null = null;
function clayTexture(): T.CanvasTexture {
  if (press) return press;
  const n = 256,
    rnd = seeded(7),
    h = new Float32Array(n * n);
  for (const [cells, amp] of [
    [4, 0.45],
    [9, 0.3],
    [24, 0.14],
    [96, 0.1],
  ]) {
    const grid = Array.from({ length: cells * cells }, rnd);
    const s = (x: number) => x * x * (3 - 2 * x);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const gx = (x / n) * cells,
          gy = (y / n) * cells,
          x0 = gx | 0,
          y0 = gy | 0,
          fx = s(gx - x0),
          fy = s(gy - y0);
        const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
        h[y * n + x] +=
          amp *
          T.MathUtils.lerp(
            T.MathUtils.lerp(at(x0, y0), at(x0 + 1, y0), fx),
            T.MathUtils.lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx),
            fy,
          );
      }
  }
  for (let k = 0; k < 7; k++) {
    const cx = rnd() * n,
      cy = rnd() * n,
      r = 14 + rnd() * 16,
      a = rnd() * 3;
    for (let y = -40; y < 40; y++)
      for (let x = -40; x < 40; x++) {
        const u = (x * Math.cos(a) + y * Math.sin(a)) / r,
          v = (y * Math.cos(a) - x * Math.sin(a)) / (r * 0.7),
          d = u * u + v * v;
        if (d < 1)
          h[(((cy + y + n) % n) | 0) * n + (((cx + x + n) % n) | 0)] -=
            (1 - d) * (0.16 + 0.05 * Math.sin(Math.sqrt(d) * 26));
      }
  }
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d")!,
    img = g.createImageData(n, n);
  h.forEach((v, i) => {
    img.data.fill(Math.max(0, Math.min(255, v * 255)), i * 4, i * 4 + 3);
    img.data[i * 4 + 3] = 255;
  });
  g.putImageData(img, 0, 0);
  press = new T.CanvasTexture(cv);
  press.wrapS = press.wrapT = T.RepeatWrapping;
  press.anisotropy = 4;
  return press;
}
const cache = new Map<string, T.MeshPhysicalMaterial>();
export function clay(color: string, repeat = 1, bump = 2.2, rough = 0.78): T.MeshPhysicalMaterial {
  const k = `${color}|${repeat}|${bump}|${rough}`;
  let m = cache.get(k);
  if (!m) {
    const map = clayTexture().clone();
    map.repeat.set(repeat, repeat);
    m = new T.MeshPhysicalMaterial({
      color,
      roughness: rough,
      bumpMap: map,
      bumpScale: bump,
      sheen: 0.35,
      sheenRoughness: 0.6,
      sheenColor: new T.Color("#fff"),
    });
    cache.set(k, m);
  }
  return m;
}

/** A disc with soft edges, standing on y = 0 and going down. */
function puck(r: number, height: number, soft: number, round = 56, edge = 8): T.LatheGeometry {
  const pts = [new T.Vector2(0, 0)];
  for (let i = 0; i <= edge; i++) {
    const a = (i / edge) * (Math.PI / 2);
    pts.push(new T.Vector2(r - soft + Math.sin(a) * soft, -soft + Math.cos(a) * soft));
  }
  for (let i = 0; i <= edge; i++) {
    const a = (i / edge) * (Math.PI / 2);
    pts.push(new T.Vector2(r - soft + Math.cos(a) * soft, -height + soft - Math.sin(a) * soft));
  }
  pts.push(new T.Vector2(0, -height));
  const g = new T.LatheGeometry(pts.reverse(), round);
  // Flat mapping: the usual one squeezes the clay into streaks at the centre and the rim.
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.4 + p.getY(i) * 0.3, p.getZ(i) * 0.4 + p.getY(i) * 0.3);
  return g;
}
export function Puck({
  r,
  h,
  color,
  soft = 0.18,
  ...rest
}: {
  r: number;
  h: number;
  color: string;
  soft?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const g = useMemo(() => puck(r, h, soft), [r, h, soft]);
  return <mesh geometry={g} material={clay(color)} castShadow receiveShadow {...rest} />;
}

// ----------------------------------------------------------------------- coins

/** `small` is the same coin with a quarter of the triangles, for heaps and flights. */
const coins: Partial<Record<"big" | "small", T.BufferGeometry>> = {};
function coinGeometry(kind: "big" | "small") {
  const made = coins[kind];
  if (made) return made;
  const fine = kind === "big";
  const disc = puck(0.36, 0.13, 0.05, fine ? 48 : 26, fine ? 5 : 2)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.065);
  const parts: T.BufferGeometry[] = [disc];
  const s = new T.CatmullRomCurve3(
    [
      [0.1, 0.1],
      [0.02, 0.15],
      [-0.09, 0.11],
      [-0.08, 0.03],
      [0.05, -0.02],
      [0.1, -0.09],
      [0, -0.15],
      [-0.11, -0.11],
    ].map(([x, y]) => new T.Vector3(x, y, 0)),
  );
  for (const z of [0.068, -0.068]) {
    parts.push(new T.TorusGeometry(0.285, 0.022, fine ? 8 : 4, fine ? 40 : 24).translate(0, 0, z));
    const flip = z < 0 ? Math.PI : 0;
    parts.push(
      new T.TubeGeometry(s, fine ? 28 : 12, 0.03, fine ? 8 : 4).rotateY(flip).translate(0, 0, z),
      new T.CapsuleGeometry(0.022, 0.38, fine ? 4 : 1, fine ? 8 : 4).translate(0, 0, z),
    );
  }
  return (coins[kind] = mergeGeometries(parts)!);
}
export const coinMaterial = () => {
  const m = clay(C.gold, 1, 0.8, 0.36);
  m.metalness = 0.28;
  return m;
};
export function Coin({
  small,
  ...props
}: {
  small?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  ref?: RefObject<T.Mesh | null>;
}) {
  return <mesh geometry={coinGeometry(small ? "small" : "big")} material={coinMaterial()} castShadow {...props} />;
}
export type Spot = [x: number, y: number, z: number, rx?: number, ry?: number, rz?: number];
export function Coins({ at, scale = 1 }: { at: Spot[]; scale?: number }) {
  const ref = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    at.forEach(([x, y, z, rx = -Math.PI / 2, ry = 0, rz = 0], i) => {
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.scale.setScalar(scale);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [at, scale]);
  return (
    <instancedMesh
      ref={ref}
      args={[coinGeometry(at.length > 20 ? "small" : "big"), coinMaterial(), at.length]}
      castShadow
      receiveShadow
    />
  );
}
export function stack(x: number, z: number, n: number, seed = 1): Spot[] {
  const r = seeded(seed + n * 31);
  return Array.from({ length: n }, (_, i) => [
    x + (r() - 0.5) * 0.07,
    0.07 + i * 0.135,
    z + (r() - 0.5) * 0.07,
    -Math.PI / 2,
    0,
    r() * 6,
  ]);
}
export function heap(n: number, radius: number, seed = 3): Spot[] {
  const r = seeded(seed);
  return Array.from({ length: n }, () => {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * radius,
      top = (1 - d / radius) * radius * 0.62;
    return [
      Math.cos(a) * d,
      0.08 + r() * top,
      Math.sin(a) * d,
      -Math.PI / 2 + (r() - 0.5) * 1.1,
      (r() - 0.5) * 0.9,
      r() * 6,
    ];
  });
}

// ----------------------------------------------------------------------- Beat

/** What Beat is doing. The story writes it every frame; still pictures set it once. */
export type Pose = {
  x: number;
  y: number;
  z: number;
  turn: number;
  lean: number;
  squash: number;
  eyes: number;
  mouth: "smile" | "oh" | "flat";
  step: number;
};
export const pose = (p: Partial<Pose> = {}): Pose => ({
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  lean: 0,
  squash: 0,
  eyes: 1,
  mouth: "smile",
  step: 0,
  ...p,
});

/** The logo itself with volume: a "u" whose right arm goes up. Units match the SVG, over 20. */
let bodyG: T.BufferGeometry | null = null;
function bodyGeometry() {
  if (bodyG) return bodyG;
  const s = new T.Shape();
  s.moveTo(-22, 3);
  s.quadraticCurveTo(-22, 8, -17, 8);
  s.lineTo(-13, 8);
  s.quadraticCurveTo(-8, 8, -8, 3);
  s.lineTo(-8, 1);
  s.absarc(0, 1, 8, Math.PI, 2 * Math.PI, false);
  s.lineTo(8, 10);
  s.quadraticCurveTo(8, 13.4, 10.6, 15.5);
  s.lineTo(18, 21.4);
  s.quadraticCurveTo(22, 24.4, 22, 19);
  s.lineTo(22, -2);
  s.absarc(0, -2, 22, 0, -Math.PI, true);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, {
    depth: 7,
    bevelEnabled: true,
    bevelThickness: 6,
    bevelSize: 5.4,
    bevelOffset: -3.4,
    bevelSegments: 14,
    curveSegments: 40,
  });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 30, uv.getY(i) / 30);
  return (bodyG = g.translate(0, 0, -3.5).scale(0.05, 0.05, 0.05));
}
const arc = (from: number, to: number, r: number) => new T.TorusGeometry(r, 0.032, 10, 24, to - from).rotateZ(from);
export function Beat({ drive, color = C.gold }: { drive: RefObject<Pose>; color?: string }) {
  const root = useRef<T.Group>(null),
    body = useRef<T.Group>(null),
    eyes = useRef<T.Group>(null),
    l = useRef<T.Group>(null),
    r = useRef<T.Group>(null);
  const mouths = useRef<Record<string, T.Mesh | null>>({});
  const g = useMemo(
    () => ({
      body: bodyGeometry(),
      smile: arc(Math.PI * 1.14, Math.PI * 1.86, 0.17),
      eye: new T.SphereGeometry(0.115, 24, 18),
      oh: new T.SphereGeometry(0.075, 18, 14),
      shine: new T.SphereGeometry(0.032, 10, 8),
      leg: new T.CapsuleGeometry(0.085, 0.26, 6, 12),
      shoe: new T.SphereGeometry(0.2, 24, 18),
      cheek: new T.SphereGeometry(0.11, 18, 12),
    }),
    [],
  );
  const dark = clay(C.ink, 1, 0.4, 0.42),
    blush = clay("#ff9d3c", 1, 0.6);
  const face = 0.48; // front of the body
  const apply = () => {
    const p = drive.current;
    if (!root.current || !p) return;
    root.current.position.set(p.x, p.y, p.z);
    root.current.rotation.set(0, p.turn, p.lean);
    const k = p.squash;
    body.current!.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
    eyes.current!.scale.y = Math.max(0.1, p.eyes);
    l.current!.rotation.x = Math.sin(p.step) * 0.7;
    r.current!.rotation.x = -Math.sin(p.step) * 0.7;
    for (const [m, mesh] of Object.entries(mouths.current)) if (mesh) mesh.visible = m === p.mouth;
  };
  useLayoutEffect(apply);
  useFrame(apply);
  const leg = (ref: RefObject<T.Group | null>, x: number) => (
    <group ref={ref} position={[x, 0.5, 0]}>
      <mesh geometry={g.leg} material={dark} position={[0, -0.18, 0]} castShadow />
      <mesh geometry={g.shoe} material={dark} position={[0, -0.39, 0.07]} scale={[0.85, 0.55, 1.25]} castShadow />
    </group>
  );
  return (
    <group ref={root}>
      <group ref={body}>
        {leg(l, -0.42)}
        {leg(r, 0.42)}
        <group position={[0, 1.62, 0]}>
          <mesh geometry={g.body} material={clay(color, 1, 2.6, 0.66)} castShadow receiveShadow />
          <group ref={eyes} position={[0, -0.6, face]}>
            {[-0.4, 0.4].map((x) => (
              <group key={x} position={[x, 0, 0]}>
                <mesh geometry={g.eye} material={dark} scale={[0.95, 1.35, 0.4]} />
                <mesh geometry={g.shine} material={clay(C.white, 1, 0)} position={[0.035, 0.06, 0.04]} />
              </group>
            ))}
          </group>
          {[-0.66, 0.66].map((x) => (
            <mesh
              key={x}
              geometry={g.cheek}
              material={blush}
              position={[x, -0.78, face - 0.02]}
              rotation={[0, x * 0.35, 0]}
              scale={[1, 0.62, 0.3]}
            />
          ))}
          <mesh
            ref={(m) => {
              mouths.current.smile = m;
            }}
            geometry={g.smile}
            material={dark}
            position={[0, -0.63, face + 0.01]}
          />
          <mesh
            ref={(m) => {
              mouths.current.oh = m;
            }}
            geometry={g.oh}
            material={dark}
            position={[0, -0.8, face]}
            scale={[0.9, 1.2, 0.4]}
          />
          <mesh
            ref={(m) => {
              mouths.current.flat = m;
            }}
            geometry={g.oh}
            material={dark}
            position={[0, -0.78, face]}
            scale={[1.5, 0.3, 0.35]}
          />
        </group>
      </group>
    </group>
  );
}

/** The costly shapes, one per call, so the page can answer taps in between. */
export const HEAVY = [clayTexture, bodyGeometry, () => coinGeometry("big"), () => coinGeometry("small")];

// ---------------------------------------------------------------------- places

function roundedBox(w: number, h: number, d: number, r: number) {
  const s = new T.Shape(),
    x = w / 2 - r,
    y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2, false);
  s.absarc(-x, y, r, Math.PI / 2, Math.PI, false);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5, false);
  s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2, false);
  const b = Math.min(r, d / 2) * 0.8;
  const g = new T.ExtrudeGeometry(s, {
    depth: d - 2 * b,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: 6,
    curveSegments: 10,
  });
  return g.translate(0, h / 2, -(d - 2 * b) / 2);
}
export function Block({
  size,
  r = 0.14,
  color,
  ...rest
}: {
  size: [number, number, number];
  r?: number;
  color: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const g = useMemo(() => roundedBox(...size, r), [size.join(), r]);
  return <mesh geometry={g} material={clay(color)} castShadow receiveShadow {...rest} />;
}
/** A place that pays: the bars of the beat, growing. */
export function Bars({
  color,
  heights = [0.7, 1.2, 1.7],
  live = true,
  ...rest
}: {
  color: string;
  heights?: number[];
  live?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const bars = useRef<(T.Group | null)[]>([]);
  useFrame(({ clock }) => {
    if (live) bars.current.forEach((b, i) => b && (b.scale.y = 1 + 0.16 * Math.sin(clock.elapsedTime * 2.6 + i * 1.3)));
  });
  return (
    <group {...rest}>
      <Puck r={heights.length * 0.34} h={0.18} color={C.white} position={[0, 0.18, 0]} soft={0.08} />
      {heights.map((h, i) => (
        <group
          key={i}
          ref={(b) => {
            bars.current[i] = b;
          }}
          position={[(i - (heights.length - 1) / 2) * 0.5, 0.17, 0]}
        >
          <Block size={[0.42, h, 0.42]} color={color} />
        </group>
      ))}
    </group>
  );
}
/** What always stays ready. */
export function Jar({ coins = 34, ...rest }: { coins?: number; position?: [number, number, number]; scale?: number }) {
  const glass = useMemo(
    () =>
      new T.MeshPhysicalMaterial({
        color: "#eaf6ff",
        roughness: 0.08,
        transparent: true,
        opacity: 0.24,
        side: T.DoubleSide,
        depthWrite: false,
        envMapIntensity: 1.6,
      }),
    [],
  );
  const g = useMemo(
    () =>
      new T.LatheGeometry(
        [
          [0, 0],
          [0.66, 0],
          [0.8, 0.12],
          [0.82, 0.3],
          [0.82, 1.15],
          [0.74, 1.34],
          [0.66, 1.42],
          [0.66, 1.56],
        ].map(([x, y]) => new T.Vector2(x, y)),
        48,
      ),
    [],
  );
  const inside = useMemo(() => {
    const r = seeded(11);
    return Array.from({ length: coins }, (_, i): Spot => {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 0.42;
      return [
        Math.cos(a) * d,
        0.12 + (i / coins) * 0.85,
        Math.sin(a) * d,
        -Math.PI / 2 + (r() - 0.5) * 0.8,
        (r() - 0.5) * 0.8,
        r() * 6,
      ];
    });
  }, [coins]);
  return (
    <group {...rest}>
      <Coins at={inside} scale={0.82} />
      <mesh geometry={g} material={glass} renderOrder={2} />
      <Puck r={0.76} h={0.2} color={C.teal} position={[0, 1.72, 0]} soft={0.08} />
    </group>
  );
}
/** The door the contract keeps shut. */
export function Gate({
  shut = 1,
  ...rest
}: {
  shut?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const shackle = useMemo(() => new T.TorusGeometry(0.24, 0.07, 12, 32, Math.PI), []);
  const stripe = [-1.05, -0.35, 0.35, 1.05];
  return (
    <group {...rest}>
      {[-1.6, 1.6].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Block size={[0.5, 2.5, 0.5]} color={C.ink} />
          <Puck r={0.36} h={0.24} color={C.gold} position={[0, 2.72, 0]} soft={0.1} />
        </group>
      ))}
      {[0.55, 1.55].map((y) => (
        <group key={y} position={[-1.4, y, 0]} rotation={[0, 0, (1 - shut) * 1.3]}>
          <Block size={[2.8, 0.42, 0.24]} r={0.12} color={C.white} position={[1.4, 0, 0]} />
          {stripe.map((x) => (
            <Block key={x} size={[0.34, 0.43, 0.26]} r={0.06} color={C.red} position={[1.4 + x, -0.005, 0]} />
          ))}
        </group>
      ))}
      <group position={[0.62, 0.85, 0.3]}>
        <Block size={[0.86, 0.74, 0.3]} color={C.gold} />
        <mesh geometry={shackle} material={clay(C.ink, 1, 0.6, 0.5)} position={[0, 0.72, 0]} castShadow />
        <mesh material={clay(C.ink, 1, 0.4)} position={[0, 0.4, 0.15]} scale={[1, 1, 0.35]}>
          <sphereGeometry args={[0.1, 18, 14]} />
        </mesh>
        <mesh material={clay(C.ink, 1, 0.4)} position={[0, 0.27, 0.15]} scale={[1, 1, 0.35]}>
          <capsuleGeometry args={[0.045, 0.14, 4, 10]} />
        </mesh>
      </group>
    </group>
  );
}
/** A signed receipt, for the record of what happened. */
export function Receipt(props: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}) {
  return (
    <group {...props}>
      <Block size={[1.35, 1.9, 0.14]} r={0.12} color={C.white} />
      {[1.5, 1.2, 0.9].map((y, i) => (
        <Block
          key={y}
          size={[[0.9, 0.7, 0.8][i], 0.11, 0.08]}
          r={0.05}
          color={i ? C.stone : C.ink}
          position={[-[0, 0.1, 0.05][i], y - 0.06, 0.08]}
        />
      ))}
      <group position={[0.28, 0.38, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <Puck r={0.3} h={0.1} color={C.teal} position={[0, 0.05, 0]} soft={0.04} />
      </group>
    </group>
  );
}
/** A name tag that always faces the reader. */
export function Tag({
  text,
  position,
  scale = 1,
}: {
  text: string;
  position: [number, number, number];
  scale?: number;
}) {
  const { map, w } = useMemo(() => {
    const cv = document.createElement("canvas"),
      g = cv.getContext("2d")!,
      font = "700 60px Inter, sans-serif";
    g.font = font;
    g.letterSpacing = "-1.8px";
    const w = Math.ceil(g.measureText(text).width) + 64;
    cv.width = w;
    cv.height = 104;
    g.font = font;
    g.letterSpacing = "-1.8px";
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect(0, 0, w, 104, 52);
    g.fill();
    g.fillStyle = "#0f0f0f";
    g.textBaseline = "middle";
    g.textAlign = "center";
    g.fillText(text, w / 2, 55);
    const map = new T.CanvasTexture(cv);
    map.colorSpace = T.SRGBColorSpace;
    return { map, w };
  }, [text]);
  return (
    <sprite position={position} scale={[(w / 104) * 0.42 * scale, 0.42 * scale, 1]} renderOrder={5}>
      <spriteMaterial map={map} depthTest={false} toneMapped={false} fog={false} />
    </sprite>
  );
}
