import { useMemo } from 'react';
import { Hud, PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useCapturedPieces } from '../context/CapturedPiecesContext';
import AnimatedPiece from './AnimatedPiece';

const PIECE_Z = -15;
const CAMERA_FOV = 50;
const SPACING_FRAC = 0.05;
const V_MARGIN_TOP = 0.14;
const V_MARGIN_BOTTOM = 0.07;

export default function CapturedHud() {
  const { capturedPieces, newCapturedIds, clearNewCapturedId } = useCapturedPieces();
  const { whiteCaptured, blackCaptured } = capturedPieces;

  const { size } = useThree();

  const layout = useMemo(() => {
    const fovRad = THREE.MathUtils.degToRad(CAMERA_FOV);
    const distance = Math.abs(PIECE_Z);
    const frustumH = 2 * distance * Math.tan(fovRad / 2);
    const frustumW = frustumH * (size.width / Math.max(size.height, 1));

    const spacingX = frustumW * SPACING_FRAC;

    return {
      spacingX: Math.min(spacingX, 1),
      blackY: frustumH / 2 - frustumH * V_MARGIN_TOP,
      whiteY: -frustumH / 2 + frustumH * V_MARGIN_BOTTOM,
    };
  }, [size.width, size.height]);

  const centeredStartX = (count: number) => -((count - 1) * layout.spacingX) / 2;

  return (
    <Hud>
      <PerspectiveCamera makeDefault position={[0, 0, 0]} fov={CAMERA_FOV} near={0.1} far={100} />
      <directionalLight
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
      {blackCaptured.map((piece, index) => {
        const isNew = newCapturedIds.has(piece.id);
        return (
          <AnimatedPiece
            key={piece.id}
            geometry={piece.geometry}
            material={piece.material}
            position={[
              centeredStartX(blackCaptured.length) + index * layout.spacingX,
              layout.blackY,
              PIECE_Z,
            ]}
            rotation={[Math.PI * 0.19, 0, 0]}
            isSelected={false}
            animatePosition={false}
            animateIn={isNew}
            onAnimateInComplete={isNew ? () => clearNewCapturedId(piece.id) : undefined}
            onClick={() => {}}
          />
        );
      })}
      {whiteCaptured.map((piece, index) => {
        const isNew = newCapturedIds.has(piece.id);
        return (
          <AnimatedPiece
            key={piece.id}
            geometry={piece.geometry}
            material={piece.material}
            position={[
              centeredStartX(whiteCaptured.length) + index * layout.spacingX,
              layout.whiteY,
              PIECE_Z,
            ]}
            rotation={[0, 0, 0]}
            isSelected={false}
            animatePosition={false}
            animateIn={isNew}
            onAnimateInComplete={isNew ? () => clearNewCapturedId(piece.id) : undefined}
            onClick={() => {}}
          />
        );
      })}
    </Hud>
  );
}
