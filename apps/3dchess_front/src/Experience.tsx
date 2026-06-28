import { Perf } from 'r3f-perf';
import { Suspense, useEffect, useState } from 'react';
import Chessboard from './components/Chessboard.tsx';
import { useControls } from 'leva';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GameState } from './types/Gamestate.ts';
import MainMenu from './components/MainMenu.tsx';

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

export default function Experience() {
  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [gameState, setGameState] = useState<GameState>({
    isCheckmate: false,
    isStalemate: false,
    isDraw: false,
    isGameOver: false,
    isCheck: false,
  });

  // const { width, height, frost, refraction, radius, opacity, opacityColor } = useControls('Glass', {
  //   width: { value: 4, min: 1, max: 10, step: 0.1 },
  //   height: { value: 1.5, min: 0.5, max: 5, step: 0.1 },
  //   frost: { value: 0.04, min: 0, max: 1.0, step: 0.001 },
  //   refraction: { value: 0.1, min: 0, max: 0.5, step: 0.01 },
  //   radius: { value: 0.3, min: 0.0, max: 0.5, step: 0.001 },
  //   opacity: { value: 0, min: 0, max: 1, step: 0.01 },
  //   opacityColor: '#ffffff',
  // });
  const { wireframe } = useControls({
    wireframe: false,
  });

  return (
    <>
      <Perf position="top-left" />

      <WireframeToggle enabled={wireframe} />
      <Suspense>
        <MainMenu></MainMenu>
        <Chessboard onTurnChange={setTurn} onGameStateChange={setGameState} visible={false} />
      </Suspense>

      {/*<GlassButton
        width={width}
        height={height}
        frost={frost}
        refraction={refraction}
        radius={radius}
        opacity={opacity}
        opacityColor={opacityColor}
        text={'buttonText'}
        onClick={() => {}}
      />*/}
    </>
  );
}
