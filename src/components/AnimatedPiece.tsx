import { useRef, useEffect, useLayoutEffect, type CSSProperties } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Outlines } from "@react-three/drei";
import * as THREE from "three";
import { cardinalToSquare } from "../utils/fenTranslation";
import { useControls } from "leva";

const coordLabelStyle: CSSProperties = {
  background: "rgba(0, 0, 0, 0.75)",
  color: "#fff",
  padding: "4px 8px",
  borderRadius: "4px",
  fontSize: "12px",
  fontWeight: 600,
  pointerEvents: "none",
  userSelect: "none",
  whiteSpace: "nowrap",
};

interface AnimatedPieceProps {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  position: [number, number, number];
  rotation?: [number, number, number];
  isSelected: boolean;
  onClick: () => void;
}

export default function AnimatedPiece({
  geometry,
  material,
  position,
  rotation,
  isSelected,
  onClick,
}: AnimatedPieceProps) {
  const ref = useRef<THREE.Mesh>(null);
  const targetPos = useRef<THREE.Vector3>(null!);
  if (targetPos.current === null) targetPos.current = new THREE.Vector3(...position);
  const initialized = useRef(false);

  const { showCoords } = useControls({
    showCoords: false,
  });
  const {
    outlines,
    outlineThickness,
    outlineColor,
    selectedColor,
    selectedOpacity,
  } = useControls(
    "AnimatedPiece",
    {
      outlines: true,
      outlineThickness: { value: 0.03, min: 0, max: 0.2, step: 0.01 },
      outlineColor: "#383838",
      selectedColor: "#ff7575",
      selectedOpacity: { value: 0.6, min: 0, max: 1, step: 0.01 },
    },
    { collapsed: true },
  );

  // Set initial position before first paint
  useLayoutEffect(() => {
    if (ref.current && !initialized.current) {
      ref.current.position.set(...position);
      initialized.current = true;
    }
  }, [position]);

  // Update target whenever position prop changes
  useEffect(() => {
    targetPos.current.set(...position);
  }, [position]);

  useFrame((_, delta) => {
    if (!ref.current) return;
    const dx = targetPos.current.x - ref.current.position.x;
    const dz = targetPos.current.z - ref.current.position.z;
    if (Math.abs(dx) < 0.001 && Math.abs(dz) < 0.001) return;
    ref.current.position.x = THREE.MathUtils.lerp(
      ref.current.position.x,
      targetPos.current.x,
      delta * 10,
    );
    ref.current.position.z = THREE.MathUtils.lerp(
      ref.current.position.z,
      targetPos.current.z,
      delta * 10,
    );
  });

  return (
    <mesh
      ref={ref}
      castShadow
      receiveShadow
      geometry={geometry}
      material={material}
      rotation={rotation || [0, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {showCoords && (
        <Html center distanceFactor={8} style={coordLabelStyle}>
          x: {position[0]} , z: {position[2]} , square:{" "}
          {cardinalToSquare(position[0], position[2])}
        </Html>
      )}
      <Outlines
        visible={outlines}
        screenspace
        thickness={outlineThickness}
        color={outlineColor}
      />

      {isSelected && (
        <meshBasicMaterial
          color={selectedColor}
          transparent
          opacity={selectedOpacity}
        />
      )}
    </mesh>
  );
}
