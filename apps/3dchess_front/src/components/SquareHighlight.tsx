import { useMemo } from 'react';
import { squareToCardinal } from '../utils/fenTranslation';
import { Square } from 'chess.js';
import * as THREE from 'three';
import vertexShader from '../shaders/squareHighlights/squareHighlight.vert.glsl';
import fragmentShader from '../shaders/squareHighlights/squareHighlight.frag.glsl';

interface SquareHighlightProps {
  squares: Square[];
  color: string;
}

export default function SquareHighlight({ squares, color }: SquareHighlightProps) {
  const uniforms = useMemo(
    () => ({
      colorBase: { value: new THREE.Color(color) },
    }),
    [color],
  );

  // useFrame((state, delta) => {
  //   const time = state.clock.getElapsedTime();
  //   cones.current.forEach((mesh) => {
  //     if (mesh) {
  //       mesh.rotation.y += 5 * delta;
  //       mesh.position.y = 0.6 + Math.sin(time * 10) * 0.1;
  //     }
  //   });
  // });

  return (
    <>
      {squares.map((square, i) => {
        const pos = squareToCardinal(square);

        return (
          <group key={square + i}>
            {/* Cylinder marker above the square */}
            <mesh
              receiveShadow={false}
              position={[pos[0], 0.26, pos[1]]}
              rotation-y={Math.PI * 0.165}
            >
              <cylinderGeometry args={[0.45, 0.45, 0.5, 6, 1, true]} />
              <shaderMaterial
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
                uniforms={uniforms}
                side={THREE.DoubleSide}
                transparent={true}
                depthWrite={false}
              />
            </mesh>
            <mesh
              receiveShadow={false}
              position={[pos[0], 0.01, pos[1]]}
              rotation-y={Math.PI * 0.165}
            >
              <cylinderGeometry args={[0.45, 0.45, 0.01, 6, 1, false]} />
              <meshStandardMaterial color={color} opacity={0.9} transparent />
            </mesh>
          </group>
        );
      })}
    </>
  );
}
