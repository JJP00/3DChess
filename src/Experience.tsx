import { OrbitControls } from "@react-three/drei";
import { Perf } from "r3f-perf";
import { Suspense, useEffect, useRef, useState, ElementRef } from "react";
import Chessboard, { type GameState } from "./components/Chessboard.tsx";
import { useControls } from "leva";
import { useThree } from "@react-three/fiber";
import CameraSnap from "./components/CameraSnap.tsx";
import * as THREE from "three";

function WireframeToggle({ enabled }: { enabled: boolean }) {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        const mats = Array.isArray(child.material)
          ? child.material
          : [child.material];
        mats.forEach((m) => (m.wireframe = enabled));
      }
    });
  }, [enabled, scene]);
  return null;
}

export default function Experience() {
  const controlsRef = useRef<ElementRef<typeof OrbitControls>>(null);
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [gameState, setGameState] = useState<GameState>({
    isCheckmate: false,
    isStalemate: false,
    isDraw: false,
    isGameOver: false,
    isCheck: false,
  });

  const { wireframe, snapEnabled } = useControls({
    wireframe: false,
    snapEnabled: false,
  });

  return (
    <>
      <Perf position="top-left" />

      <OrbitControls makeDefault ref={controlsRef} />

      <CameraSnap controlsRef={controlsRef} enabled={snapEnabled} />

      <directionalLight
        castShadow
        position={[-3, 3, 1]}
        intensity={4.5}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.1}
        shadow-camera-far={20}
        shadow-camera-top={5}
        shadow-camera-right={5}
        shadow-camera-bottom={-5}
        shadow-camera-left={-5}
        shadow-normalBias={0.03}
      />
      <ambientLight intensity={1.5} />

      <WireframeToggle enabled={wireframe} />

      <Suspense>
        <Chessboard onTurnChange={setTurn} onGameStateChange={setGameState} />
      </Suspense>
    </>
  );
}
