import { Piece } from "../class/Piece.ts";
import { useMemo, useRef, useState } from "react";
import { getPromotionPieces } from "../data/promotionPieces";
import { MeshPortalMaterial, useGLTF } from "@react-three/drei";
import { extend, useFrame, type ThreeElement } from "@react-three/fiber";
import { useControls } from "leva";
import * as THREE from "three";
import { geometry } from "maath";
import AnimatedPiece from "./AnimatedPiece.tsx";

declare module "@react-three/fiber" {
  interface ThreeElements {
    roundedPlaneGeometry: ThreeElement<typeof geometry.RoundedPlaneGeometry>;
  }
}
extend({ RoundedPlaneGeometry: geometry.RoundedPlaneGeometry });

interface PawnPromotionProps {
  color: "w" | "b";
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
  const { nodes, materials } = useGLTF(
    "./models/Chess4-Draco.glb",
  ) as unknown as {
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

  const {
    ambientColor,
    ambientIntensity,
    directionalColor,
    lightX,
    lightY,
    lightZ,
    lightIntensity,
    borderColor,
    backgroundColor,
  } = useControls(
    "PawnPromotion",
    {
      ambientColor: "#ffffff",
      ambientIntensity: { value: 0.6, min: 0, max: 10, step: 0.1 },
      directionalColor: "#ffffff",
      lightX: { value: 3, min: -10, max: 10, step: 0.1 },
      lightY: { value: 3, min: -10, max: 10, step: 0.1 },
      lightZ: { value: 1, min: -10, max: 10, step: 0.1 },
      lightIntensity: { value: 4.5, min: 0, max: 20, step: 0.1 },
      borderColor: "#383838",
      backgroundColor: "#777777",
    },
    { collapsed: true },
  );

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
      <group visible={visible} rotation-y={color === "w" ? Math.PI : 0}>
        <mesh
          ref={borderPlaneRef}
          position={[position[0], position[1], position[2] - 0.001]}
        >
          <roundedPlaneGeometry
            args={[planeSize[0] + borderWidth, planeSize[1] + borderWidth, 0.1]}
          />
          <meshBasicMaterial color={borderColor} />
        </mesh>
        <mesh ref={portalPlaneRef} position={position}>
          <roundedPlaneGeometry args={[planeSize[0], planeSize[1], 0.05]} />
          <MeshPortalMaterial resolution={512} blur={0}>
            <color attach={"background"} args={[backgroundColor]} />
            <ambientLight color={ambientColor} intensity={ambientIntensity} />
            <directionalLight
              color={directionalColor}
              position={[lightX, lightY, lightZ]}
              intensity={lightIntensity}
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
