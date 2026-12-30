/**
 * Photo studio for the still pictures in public/art (dev only, see app/README.md).
 * Open /studio.html?shot=work in `npm run dev`; `npm run art` takes them all.
 */
import { Canvas } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as T from "three";
import { Bars, Starly, C, Coin, Coins, Gate, Jar, Puck, Receipt, heap, pose, stack, type Pose } from "./clay";
import { useStudioLight } from "./light";
import "../treasury.css"; // for the brand font on the name tags
import World, { Networks } from "./World";

function Still({ p = {} }: { p?: Partial<Pose> }) {
  const d = useRef(pose(p));
  return <Starly drive={d} />;
}
type Shot = { cam: [number, number, number]; look: [number, number, number]; el: ReactNode };
const SHOTS: Record<string, Shot> = {
  starly: {
    cam: [1.2, 2.2, 9],
    look: [0, 1.75, 0],
    el: (
      <>
        <Still p={{ turn: 0.18, lean: 0.04 }} />
        <Coin position={[0.08, 2.75, 0]} rotation={[0.2, 0.5, 0.15]} scale={1.25} />
      </>
    ),
  },
  work: {
    cam: [0.5, 3, 11.4],
    look: [0, 1.15, 0],
    el: (
      <>
        <Puck r={2.6} h={0.4} color={C.lilac} />
        <group scale={0.85} position={[-1.05, 0, 0.5]}>
          <Still p={{ turn: 0.42 }} />
        </group>
        <Bars live={false} color={C.teal} position={[1.25, 0, -0.1]} heights={[0.9, 1.6, 2.4]} />
        <Coins at={stack(0.3, 1.5, 3)} />
        <Coin position={[0.35, 3.1, 0.3]} rotation={[0, 0.5, 0.3]} />
      </>
    ),
  },
  stop: {
    cam: [-0.6, 2.9, 11.4],
    look: [0, 1.15, 0],
    el: (
      <>
        <Puck r={2.7} h={0.4} color={C.stone} />
        <Gate position={[0.1, 0, -0.75]} />
        <group scale={0.72} position={[-0.75, 0, 1.15]}>
          <Still p={{ turn: 0.35, lean: 0.1, mouth: "oh" }} />
        </group>
      </>
    ),
  },
  back: {
    cam: [0.4, 2.9, 10.6],
    look: [0, 1.1, 0],
    el: (
      <>
        <Puck r={2.4} h={0.4} color={C.gold} />
        <group scale={0.85} position={[-0.7, 0, 0]}>
          <Still p={{ turn: 0.25, eyes: 0.14 }} />
        </group>
        <Jar position={[1.15, 0, 0.55]} />
        <Coins at={stack(0.1, 1.55, 2)} />
      </>
    ),
  },
  send: {
    cam: [0, 2.3, 14.2],
    look: [0, 2.05, 0],
    el: (
      <>
        <group scale={0.8} position={[0, 0.1, 0]}>
          <Still p={{ turn: 0.1 }} />
        </group>
        <Networks radius={2.35} center={[0, 1.75, 0]} still />
      </>
    ),
  },
  record: {
    cam: [-0.4, 2.8, 10.6],
    look: [0, 1.1, 0],
    el: (
      <>
        <Puck r={2.4} h={0.4} color={C.teal} />
        <group scale={0.85} position={[-0.75, 0, 0]}>
          <Still p={{ turn: 0.3 }} />
        </group>
        <Receipt position={[1.05, 0.02, 0.6]} rotation={[-0.12, -0.3, -0.06]} scale={1.05} />
      </>
    ),
  },
  sleep: {
    cam: [0.4, 3, 11.4],
    look: [0, 1.3, 0],
    el: (
      <>
        <Puck r={2.6} h={0.4} color={C.lilac} />
        <Coins at={heap(70, 1.9)} />
        <group position={[0, 0.45, 0.2]} scale={0.85}>
          <Still p={{ lean: 0.24, eyes: 0.1, mouth: "flat" }} />
        </group>
      </>
    ),
  },
};
function Set({ shot }: { shot: Shot }) {
  useStudioLight(0.6);
  return (
    <>
      <directionalLight
        position={[-4, 8, 6]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={7}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      >
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 6, -3, 0.1, 30]} />
      </directionalLight>
      <directionalLight position={[5, 3, -4]} intensity={1.1} color="#cfc6ff" />
      {shot.el}
    </>
  );
}
// The opening scene itself, shown while the 3D loads: wide for computers, tall for phones.
const poster = new URLSearchParams(location.search).get("shot")?.startsWith("poster");
const shot = SHOTS[new URLSearchParams(location.search).get("shot") ?? "starly"];
createRoot(document.getElementById("root")!).render(
  poster ? (
    <div style={{ position: "fixed", inset: 0 }}>
      <World story={{ current: { t: 0 } }} active centred />
    </div>
  ) : (
    <Canvas
      shadows="percentage"
      dpr={1}
      style={{ width: "100vw", height: "100vh" }}
      gl={{ alpha: true, antialias: true, toneMapping: T.NeutralToneMapping, preserveDrawingBuffer: true }}
      camera={{ fov: 28, position: shot.cam }}
      onCreated={({ camera }) => camera.lookAt(...shot.look)}
    >
      <Set shot={shot} />
    </Canvas>
  ),
);
