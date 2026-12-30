/**
 * The guided story behind the welcome page. Starly walks from island to island as the page
 * scrolls: `story.t` goes from 0 (first screen) to 4 (last), and everything follows from it.
 */
import { createRoot, extend, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import * as T from "three";
import { Bars, Starly, C, Coin, Coins, Gate, Jar, Puck, Tag, HEAVY, clay, heap, pose, seeded, stack } from "./clay";
import { useStudioLight } from "./light";
import { SKY, where, type Story } from "./path";
import { file } from "../store";

extend({
  Group: T.Group,
  Mesh: T.Mesh,
  InstancedMesh: T.InstancedMesh,
  Sprite: T.Sprite,
  Fog: T.Fog,
  DirectionalLight: T.DirectionalLight,
  OrthographicCamera: T.OrthographicCamera,
  PlaneGeometry: T.PlaneGeometry,
  SphereGeometry: T.SphereGeometry,
  CapsuleGeometry: T.CapsuleGeometry,
  MeshBasicMaterial: T.MeshBasicMaterial,
  SpriteMaterial: T.SpriteMaterial,
});

const ISLAND = [
  [0, 0, 0],
  [9, -1.6, -3],
  [18, 0.2, 0.5],
  [27, -1.2, -3],
  [40, 3.4, 1],
].map(([x, y, z]) => new T.Vector3(x, y, z));
/** Where the camera stands, seen from each island, and the height it looks at. */
const CAMERA: [number, number, number, number][] = [
  [0.6, 2.5, 11.5, 1.6],
  [-1, 3.2, 12, 1.5],
  [1.2, 3.4, 12.8, 1.5],
  [-1.6, 2.7, 13, 1.5],
  [0, 1.9, 17, 1.9],
];
/** Which side the words are on, so the scene takes the other one. */
const SIDE = [1, -1, 1, -1, 1];
const NETWORKS = ["Base", "Solana", "Arc", "Arbitrum", "Avalanche"];
const STONES = 2;

const smooth = (x: number) => x * x * (3 - 2 * x);
const anchors = ISLAND.slice(0, -1).map((a, i) => {
  const b = ISLAND[i + 1];
  return Array.from({ length: STONES + 2 }, (_, k) => {
    const p = a.clone().lerp(b, k === 0 ? 0 : k === STONES + 1 ? 1 : 0.36 + (k - 1) * 0.28);
    if (k > 0 && k <= STONES) p.y -= 0.35;
    return p;
  });
});

function Traveller({ story, centred }: { story: RefObject<Story>; centred: boolean }) {
  const drive = useRef(pose());
  const coin = useRef<T.Mesh>(null);
  const { scene, camera } = useThree();
  const tmp = useMemo(
    () => ({ look: new T.Vector3(), cam: new T.Vector3(), sky: new T.Color(), next: new T.Color() }),
    [],
  );

  useFrame(({ clock, size }) => {
    const time = clock.elapsedTime;
    const { i, f } = where(story.current.t),
      p = drive.current;

    // Starly: three hops between islands, each landing on something.
    const u = Math.min(f * (STONES + 1), STONES + 0.9999),
      k = Math.floor(u),
      h = u - k,
      walking = f > 0.001 && f < 0.999;
    const a = anchors[i][k],
      b = anchors[i][k + 1],
      air = walking ? 4 * h * (1 - h) : 0;
    const chapter = f < 0.5 ? i : i + 1;
    const aside =
      i === 2
        ? smooth(T.MathUtils.clamp((f - 0.67) * 3, 0, 1))
        : i === 3
          ? smooth(T.MathUtils.clamp(1 - f * 3, 0, 1))
          : 0; // beside the gate, so the lock shows
    p.x = T.MathUtils.lerp(a.x, b.x, smooth(h));
    p.z = T.MathUtils.lerp(a.z, b.z, smooth(h)) + aside * 0.95;
    p.x -= aside * 1.1;
    p.y = T.MathUtils.lerp(a.y, b.y, h) + air * 1.7;
    p.turn = Math.sin(f * Math.PI) * 0.85;
    p.lean = -Math.sin(f * Math.PI) * 0.08;
    p.squash = walking ? 0.16 - air * 0.26 : Math.sin(time * 2.2) * 0.018;
    p.step = walking ? Math.sin(h * Math.PI) * 1.3 : 0;
    p.eyes = time % 4.2 > 4.06 ? 0.1 : 1;
    p.mouth = "smile";
    if (!walking && chapter === 1) {
      p.eyes = 0.1;
      p.mouth = "flat";
      p.lean = 0.2 + Math.sin(time * 1.1) * 0.03;
      p.squash = Math.sin(time * 1.4) * 0.035;
      p.y += 0.62;
    } else if (walking && (i === 0 || i === 1)) p.y += 0.62 * (i === 0 ? f : 1 - f);
    if (!walking && chapter === 2) {
      p.turn = 0.35;
    }
    if (!walking && chapter === 3) {
      const bump = Math.max(0, Math.sin(time * 1.5)) ** 12;
      p.mouth = "oh";
      p.lean = Math.sin(time * 16) * 0.05 * bump;
      p.squash = bump * 0.1;
    }
    if (!walking && chapter === 4) p.y += Math.abs(Math.sin(time * 2.4)) * 0.22;

    // On a phone the words are above the scene. The shorter it is, the smaller and lower the scene.
    const tall = size.width < 820,
      short = tall ? T.MathUtils.clamp(800 / size.height, 1, 1.35) : 1;

    // The coin that keeps time, caught between its arms.
    if (coin.current) {
      const beat = Math.abs(Math.sin(time * 2.6));
      coin.current.visible = chapter !== 1 || walking;
      coin.current.position.set(p.x + 0.02, p.y + 1.62 + 0.4 + (walking ? 0.35 : beat * (tall ? 0.6 : 1.25)), p.z);
      coin.current.rotation.set(time * (walking ? 0 : 1.3), 0.4, 0.2);
    }

    // Camera, and the picture moved aside so words and scene never overlap.
    const from = CAMERA[i],
      to = CAMERA[i + 1],
      back = tall ? (1.5 + (i === 3 ? f * 0.24 : 0)) * short : 1;
    tmp.look.lerpVectors(ISLAND[i], ISLAND[i + 1], f);
    tmp.cam
      .set(
        T.MathUtils.lerp(from[0], to[0], f),
        T.MathUtils.lerp(from[1], to[1], f),
        (T.MathUtils.lerp(from[2], to[2], f) + Math.sin(f * Math.PI) * 2.5) * back,
      )
      .add(tmp.look);
    camera.position.copy(tmp.cam);
    camera.position.x += Math.sin(time * 0.35) * 0.18;
    tmp.look.y += T.MathUtils.lerp(from[3], to[3], f);
    camera.lookAt(tmp.look);
    const side = centred ? 0 : T.MathUtils.lerp(SIDE[i], SIDE[i + 1], f);
    (camera as T.PerspectiveCamera).setViewOffset(
      size.width,
      size.height,
      tall ? 0 : -side * size.width * 0.21,
      tall ? -size.height * (0.22 + (short - 1) * 0.16) : 0,
      size.width,
      size.height,
    );

    const fog = scene.fog as T.Fog,
      far = tmp.cam.distanceTo(tmp.look);
    fog.near = far + 3;
    fog.far = far + 21; // the island in front is always clear
    fog.color.copy(tmp.sky.set(SKY[i]).lerp(tmp.next.set(SKY[i + 1]), f));
  }, -1);
  return (
    <>
      <Starly drive={drive} />
      <Coin ref={coin} scale={1.15} />
    </>
  );
}

/** Coins flying in arcs from one point to others. */
function Flight({
  from,
  to,
  n = 7,
  lift = 1.6,
  speed = 0.28,
}: {
  from: [number, number, number];
  to: [number, number, number][];
  n?: number;
  lift?: number;
  speed?: number;
}) {
  const group = useRef<T.Group>(null);
  useFrame(
    ({ clock }) =>
      group.current!.parent!.visible &&
      group.current!.children.forEach((c, i) => {
        const u = (clock.elapsedTime * speed + i / n) % 1,
          d = to[i % to.length];
        c.position.set(
          T.MathUtils.lerp(from[0], d[0], u),
          T.MathUtils.lerp(from[1], d[1], u) + 4 * u * (1 - u) * lift,
          T.MathUtils.lerp(from[2], d[2], u),
        );
        c.rotation.set(u * 7, i, 0);
        c.scale.setScalar(Math.min(1, u * 6, (1 - u) * 6) * 0.72);
      }),
  );
  return (
    <group ref={group}>
      {Array.from({ length: n }, (_, i) => (
        <Coin key={i} small />
      ))}
    </group>
  );
}

/** A network's own logo, untouched: flat, in its colours and on plain white clay. */
function Medal({ id, name }: { id: string; name: string }) {
  const [map, setMap] = useState<T.CanvasTexture | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"),
        n = (cv.width = cv.height = 320),
        k = (id === "base" ? 180 : 230) / Math.max(img.width || 1, img.height || 1);
      const [w, h] = img.width && img.height ? [img.width * k, img.height * k] : [230, 230];
      cv.getContext("2d")!.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
      const t = new T.CanvasTexture(cv);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 8;
      setMap(t);
    };
    img.src = file(`networks/${id}.svg`);
  }, [id]);
  return (
    <>
      <Puck r={0.72} h={0.3} soft={0.12} color={C.white} position={[0, 0, 0.15]} rotation={[Math.PI / 2, 0, 0]} />
      {map && (
        <mesh position={[0, 0, 0.175]}>
          <planeGeometry args={[1.22, 1.22]} />
          <meshBasicMaterial map={map} transparent toneMapped={false} fog={false} />
        </mesh>
      )}
      <Tag text={name} position={[0, -0.98, 0.4]} scale={0.8} />
    </>
  );
}
/** The networks money can go to, in an arch around a centre. */
export function Networks({
  radius,
  center,
  still = false,
}: {
  radius: number;
  center: [number, number, number];
  still?: boolean;
}) {
  const spots = useMemo(
    () =>
      NETWORKS.map((_, i): [number, number, number] => {
        const a = Math.PI * (-0.1 + i * 0.3);
        return [
          center[0] - Math.cos(a) * radius * 1.12,
          center[1] + Math.sin(a) * radius * 0.92 - 0.3,
          center[2] - 0.6 + (i % 2) * 0.5,
        ];
      }),
    [radius, center.join()],
  );
  // The coins go in from behind, so they never cover a logo.
  const behind = useMemo(() => spots.map(([x, y, z]): [number, number, number] => [x, y, z - 0.7]), [spots]);
  const group = useRef<T.Group>(null);
  useFrame(({ clock }) => {
    if (!still)
      group.current!.children.forEach((g, i) => {
        g.position.y = spots[i][1] + Math.sin(clock.elapsedTime * 1.1 + i * 1.7) * 0.12;
      });
  });
  return (
    <>
      <group ref={group}>
        {spots.map((p, i) => (
          <group key={i} position={p}>
            <Medal id={NETWORKS[i].toLowerCase()} name={NETWORKS[i]} />
          </group>
        ))}
      </group>
      {!still && (
        <Flight from={[center[0], center[1] + 0.9, center[2] - 0.5]} to={behind} n={10} lift={1} speed={0.24} />
      )}
    </>
  );
}

function Snore({ position }: { position: [number, number, number] }) {
  const g = useRef<T.Group>(null);
  const z = useMemo(() => {
    const s = new T.Shape();
    (
      [
        [0, 0],
        [0.5, 0],
        [0.5, 0.12],
        [0.2, 0.12],
        [0.5, 0.42],
        [0.5, 0.54],
        [0, 0.54],
        [0, 0.42],
        [0.3, 0.42],
        [0, 0.12],
      ] as const
    ).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    return new T.ExtrudeGeometry(s, { depth: 0.06, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4 });
  }, []);
  useFrame(({ clock }) =>
    g.current!.children.forEach((c, i) => {
      const u = (clock.elapsedTime * 0.28 + i / 3) % 1;
      c.position.set(u * 0.9 + Math.sin(u * 7) * 0.1, u * 1.9, 0);
      c.scale.setScalar(Math.sin(u * Math.PI) * (0.5 + u * 0.7));
    }),
  );
  return (
    <group ref={g} position={position}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={z} material={clay(C.white, 1, 0.5)} />
      ))}
    </group>
  );
}
function Stars() {
  const at = useMemo(() => {
    const r = seeded(21);
    return Array.from({ length: 90 }, () => [(r() - 0.35) * 60 + 18, r() * 18 - 4, -12 - r() * 14] as const);
  }, []);
  const ref = useRef<T.InstancedMesh>(null);
  useEffect(() => {
    const o = new T.Object3D(),
      r = seeded(5);
    at.forEach(([x, y, z], i) => {
      o.position.set(x, y, z);
      o.scale.setScalar(0.35 + r() * 0.9);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [at]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, at.length]} frustumCulled={false}>
      <sphereGeometry args={[0.07, 8, 6]} />
      <meshBasicMaterial color="#fff6d0" fog={false} transparent opacity={0.8} />
    </instancedMesh>
  );
}
/** Moon, stars and snoring only when the sky is dark. */
function Night({ story }: { story: RefObject<Story> }) {
  const g = useRef<T.Group>(null);
  useFrame(() => {
    const { i, f } = where(story.current.t);
    const dark = (k: number) => (k === 1 || k === 4 ? 1 : 0);
    g.current!.visible = T.MathUtils.lerp(dark(i), dark(i + 1), f) > 0.55;
  });
  return (
    <group ref={g}>
      <Stars />
      <Island story={story} n={1}>
        <Snore position={[1, 2.9, 0.3]} />
        <mesh position={[-4.4, 5, -6]} material={clay("#fff3b8", 2, 3)}>
          <sphereGeometry args={[1.1, 40, 30]} />
        </mesh>
      </Island>
    </group>
  );
}

/** The path shows up as Starly needs it. */
function Stones({ story, leg, at }: { story: RefObject<Story>; leg: number; at: T.Vector3[] }) {
  const g = useRef<T.Group>(null);
  useFrame(() =>
    g.current!.children.forEach((c, k) => {
      const s = smooth(T.MathUtils.clamp((story.current.t - leg - 0.12 - k * 0.12) / 0.14, 0, 1));
      c.visible = s > 0;
      c.scale.setScalar(Math.max(0.001, s));
    }),
  );
  return (
    <group ref={g}>
      {at.map((p, k) => (
        <group key={k} position={p}>
          <Puck r={0.85} h={0.34} color={k % 2 ? C.white : C.stone} />
        </group>
      ))}
    </group>
  );
}

/** An island is only drawn while Starly is on it or on the way. */
function Island({ story, n, children }: { story: RefObject<Story>; n: number; children: ReactNode }) {
  const g = useRef<T.Group>(null);
  useFrame(() => {
    g.current!.visible = Math.abs(story.current.t - n) < 1.3;
  });
  return (
    <group ref={g} position={ISLAND[n]}>
      {children}
    </group>
  );
}

/** Compiles every material before the first frame, so scrolling never stops to do it. */
function useWarmUp(onWarm: () => void) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let on = true;
    gl.compileAsync(scene, camera).then(
      () => on && onWarm(),
      () => on && onWarm(),
    );
    return () => {
      on = false;
    };
  }, []);
}
/** If the device cannot keep up, draws fewer pixels instead of fewer frames. */
function useTempo() {
  const setDpr = useThree((s) => s.setDpr);
  const m = useRef({ sum: 0, n: 0, cuts: 0 });
  useFrame(({ viewport }, delta) => {
    const c = m.current;
    if (delta > 0.25 || c.cuts > 2) return; // back from another tab, or nothing left to cut
    c.sum += delta;
    if (++c.n < 60) return;
    if (c.sum / c.n > 1 / 45) {
      c.cuts++;
      setDpr(Math.max(0.7, viewport.dpr * 0.78));
    }
    c.sum = c.n = 0;
  });
}

function Scene({ story, centred, onWarm }: { story: RefObject<Story>; centred: boolean; onWarm: () => void }) {
  useStudioLight(0.5);
  useWarmUp(onWarm);
  useTempo();
  const sun = useRef<T.DirectionalLight>(null);
  const pile = useMemo(() => heap(90, 2), []);
  const start = useMemo(
    () => [
      ...stack(-1.6, 0.9, 5),
      ...stack(1.5, 1.1, 3, 4),
      ...stack(1.95, 0.35, 6, 9),
      [-0.75, 0.07, 1.7] as [number, number, number],
    ],
    [],
  );
  const lure = useMemo(() => heap(60, 1.1, 8), []);
  useFrame(() => {
    // The key light travels with Starly, so one small shadow map is enough for the whole path.
    const { i, f } = where(story.current.t),
      l = sun.current!;
    l.target.position.lerpVectors(ISLAND[i], ISLAND[i + 1], f);
    l.position.copy(l.target.position).add(LIGHT);
    l.target.updateMatrixWorld();
  });
  return (
    <>
      <fog attach="fog" args={[SKY[0], 15, 34]} />
      <directionalLight
        ref={sun}
        intensity={2.3}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={6}
        shadow-bias={-0.0005}
        shadow-normalBias={0.035}
      >
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -5, 0.1, 30]} />
      </directionalLight>
      <directionalLight position={[8, 3, -6]} intensity={0.9} color="#d6ceff" />
      <Traveller story={story} centred={centred} />
      <Night story={story} />
      {anchors.map((a, i) => (
        <Stones key={i} story={story} leg={i} at={a.slice(1, -1)} />
      ))}

      <Island story={story} n={0}>
        <Puck r={2.8} h={0.7} color="#f1eee4" soft={0.3} />
        <Coins at={start} />
      </Island>
      <Island story={story} n={1}>
        <Puck r={2.8} h={0.7} color={C.lilac} soft={0.3} />
        <Coins at={pile} />
      </Island>
      <Island story={story} n={2}>
        <Puck r={3.1} h={0.7} color="#f1eee4" soft={0.3} />
        <Bars color={C.teal} heights={[0.9, 1.6, 2.3]} position={[1.9, 0, -0.9]} />
        <Bars color={C.lilac} heights={[0.6, 0.9, 0.7]} position={[0.1, 0, -2]} />
        <Jar position={[-1.8, 0, 0.5]} scale={0.8} />
        <Flight from={[0.1, 2.3, 0]} to={[[1.9, 2.4, -0.9]]} n={5} lift={1.3} speed={0.36} />
      </Island>
      <Island story={story} n={3}>
        <Puck r={3.1} h={0.7} color="#f1eee4" soft={0.3} />
        <Gate position={[0, 0, -0.7]} />
        <group position={[0, 0, -2]}>
          <Coins at={lure} scale={1.1} />
        </group>
      </Island>
      <Island story={story} n={4}>
        <Puck r={1.7} h={0.6} color={C.gold} soft={0.26} />
        <Networks radius={2.75} center={[0, 1.75, -0.4]} />
      </Island>
    </>
  );
}
const LIGHT = new T.Vector3(-5, 9, 6);

const breath = () => new Promise((ok) => setTimeout(ok));

/**
 * Draws the story. It uses R3F's root and not its <Canvas>, which would bring in all of
 * three.js: only the pieces named in `extend` end up in the download.
 */
export default function World({
  story,
  active,
  onReady,
  centred = false,
}: {
  story: RefObject<Story>;
  active: boolean;
  onReady?: () => void;
  centred?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const run = useRef<(on: boolean) => void>(null);
  useEffect(() => {
    const el = box.current!,
      canvas = document.createElement("canvas");
    el.append(canvas);
    const root = createRoot(canvas);
    let on = true,
      shown = false,
      frames = active;
    const configure = () =>
      root.configure({
        shadows: "percentage",
        dpr: [1, 1.6],
        frameloop: shown && frames ? "always" : "never",
        size: { width: el.clientWidth, height: el.clientHeight, top: 0, left: 0 },
        camera: { fov: 30, near: 0.5, far: 60, position: [0, 3, 12] },
        gl: {
          alpha: true,
          antialias: true,
          toneMapping: T.NeutralToneMapping,
          powerPreference: "high-performance",
          preserveDrawingBuffer: centred,
        },
      });
    const fit = new ResizeObserver(() => {
      if (on && el.clientWidth) configure();
    });
    const start = () => {
      if (!on) return;
      shown = true;
      configure();
      requestAnimationFrame(() => requestAnimationFrame(() => on && onReady?.()));
    };
    (async () => {
      await document.fonts.load("700 60px Inter").catch(() => {}); // the name tags are drawn with it
      for (const make of [...HEAVY, configure]) {
        if (!on) return;
        await make();
        await breath();
      }
      if (!on) return;
      root.render(<Scene story={story} centred={centred} onWarm={start} />);
      fit.observe(el);
    })().catch(() => {}); // no 3D here: the picture underneath stays
    run.current = (v) => {
      frames = v;
      if (shown) configure();
    };
    return () => {
      on = false;
      run.current = null;
      fit.disconnect();
      root.unmount();
      canvas.remove();
    };
  }, []);
  useEffect(() => {
    run.current?.(active);
  }, [active]);
  return (
    <div ref={box} aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }} />
  );
}
