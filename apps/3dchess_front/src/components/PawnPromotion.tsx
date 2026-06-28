import { Piece } from '../types/Piece.ts';
import { useMemo, useRef, useState } from 'react';
import { getPromotionPieces } from '../data/promotionPieces';
import { MeshPortalMaterial, useGLTF } from '@react-three/drei';
import { extend, type ThreeElement } from '@react-three/fiber';
import * as THREE from 'three';
import { geometry } from 'maath';
import AnimatedPiece from './AnimatedPiece.tsx';

declare module '@react-three/fiber' {
  interface ThreeElements {
    roundedPlaneGeometry: ThreeElement<typeof geometry.RoundedPlaneGeometry>;
  }
}
extend({ RoundedPlaneGeometry: geometry.RoundedPlaneGeometry });

const AMBIENT_COLOR = '#ffffff';
const AMBIENT_INTENSITY = 0.6;
const DIRECTIONAL_COLOR = '#ffffff';
const LIGHT_X = 3;
const LIGHT_Y = 3;
const LIGHT_Z = 1;
const LIGHT_INTENSITY = 4.5;
const BORDER_COLOR = '#383838';
const BACKGROUND_COLOR = '#777777';

interface PawnPromotionProps {
  color: 'w' | 'b';
  pieceScale: number;
  piecePosition: [number, number, number];
  position: [number, number, number];
  planeSize: [number, number];
  borderWidth: number;
  visible: boolean;
  onPieceSelect: (pieceId: string) => void;
}

export default function PawnPromotion({
  color,
  pieceScale,
  piecePosition,
  position,
  planeSize,
  borderWidth,
  visible,
  onPieceSelect,
}: PawnPromotionProps) {
  const { nodes, materials } = useGLTF('./models/Chess4-Draco.glb') as unknown as {
    nodes: Record<string, THREE.Mesh>;
    materials: Record<string, THREE.Material>;
  };
  const pieces = useMemo<Piece[]>(
    () => getPromotionPieces(nodes, materials, color),
    [nodes, materials, color],
  );

  const borderPlaneRef = useRef(null);
  const portalPlaneRef = useRef(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // useFrame((state) => {
  //   // if (borderPlaneRef.current) {
  //   //   borderPlaneRef.current.lookAt(state.camera.position);
  //   // }
  //   // if (portalPlaneRef.current) {
  //   //   portalPlaneRef.current.lookAt(state.camera.position);
  //   // }
  // });

  const handlePieceClick = (id: string) => {
    if (selectedId !== id) {
      //select
      setSelectedId(id);
    } else if (selectedId === id) {
      //confirm
      onPieceSelect(id);
      setSelectedId(null);
    }
  };

  return (
    <>
      <group visible={visible} rotation-y={color === 'w' ? Math.PI : 0}>
        <mesh ref={borderPlaneRef} position={[position[0], position[1], position[2] - 0.001]}>
          <roundedPlaneGeometry
            args={[planeSize[0] + borderWidth, planeSize[1] + borderWidth, 0.1]}
          />
          <meshBasicMaterial color={BORDER_COLOR} />
        </mesh>
        <mesh ref={portalPlaneRef} position={position}>
          <roundedPlaneGeometry args={[planeSize[0], planeSize[1], 0.05]} />
          <MeshPortalMaterial resolution={512} blur={0}>
            <color attach={'background'} args={[BACKGROUND_COLOR]} />
            <ambientLight color={AMBIENT_COLOR} intensity={AMBIENT_INTENSITY} />
            <directionalLight
              color={DIRECTIONAL_COLOR}
              position={[LIGHT_X, LIGHT_Y, LIGHT_Z]}
              intensity={LIGHT_INTENSITY}
            />
            <group
              scale={pieceScale}
              position={[piecePosition[0], piecePosition[1], piecePosition[2]]}
            >
              {pieces.map((piece) => (
                <AnimatedPiece
                  key={piece.id}
                  geometry={piece.geometry}
                  material={piece.material}
                  position={piece.pos}
                  rotation={piece.rotation}
                  isSelected={selectedId === piece.id}
                  onClick={() => handlePieceClick(piece.id)}
                ></AnimatedPiece>
              ))}
            </group>
          </MeshPortalMaterial>
        </mesh>
      </group>
    </>
  );
}
