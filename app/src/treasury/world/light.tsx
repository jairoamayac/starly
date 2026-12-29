import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Soft studio light, made on the spot: nothing to download. */
export function useStudioLight(intensity = 0.55) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const p = new T.PMREMGenerator(gl);
    const env = p.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      env.dispose();
      p.dispose();
    };
  }, [gl, scene, intensity]);
}
