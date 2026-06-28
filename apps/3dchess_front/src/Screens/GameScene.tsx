import { Perf } from 'r3f-perf';
import { Suspense, useEffect, useState } from 'react';
import Chessboard from '../components/Chessboard.tsx';
import { useControls } from 'leva';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GameState } from '../types/Gamestate.ts';

function WireframeToggle({ enabled }: { enabled: boolean }) {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => (m.wireframe = enabled));
      }
    });
  }, [enabled, scene]);
  return null;
}

export default function GameScene() {
  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [gameState, setGameState] = useState<GameState>({
    isCheckmate: false,
    isStalemate: false,
    isDraw: false,
    isGameOver: false,
    isCheck: false,
  });

  const { wireframe } = useControls({
    wireframe: false,
  });

  return (
    <>
      <Perf position="top-left" />

      <WireframeToggle enabled={wireframe} />
      <Suspense>
        <Chessboard onTurnChange={setTurn} onGameStateChange={setGameState} />
      </Suspense>
    </>
  );
}
