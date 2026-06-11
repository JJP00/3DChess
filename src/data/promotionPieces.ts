import * as THREE from "three";
import { Piece } from "../class/Piece.ts";

export function getPromotionPieceData(
  nodes: Record<string, THREE.Mesh>,
  materials: Record<string, THREE.Material>,
  color: "w" | "b",
  pieceType: string,
): {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  rotation?: [number, number, number];
} | null {
  const mat = color === "w" ? materials.Lights : materials.Darks;
  const nodeMap: Record<string, string> = {
    Queen: "Queen",
    Rook: "Rook",
    Bishop: "Bishop",
    Knight: "Knight",
  };
  const nodeName = nodeMap[pieceType];
  if (!nodeName || !nodes[nodeName]) return null;

  const needsFlip =
    color === "b" && (pieceType === "Bishop" || pieceType === "Knight");
  const rotation: [number, number, number] | undefined = needsFlip
    ? [-Math.PI, 0, -Math.PI]
    : undefined;

  return { geometry: nodes[nodeName].geometry, material: mat, rotation };
}

export function getPromotionPieces(
  nodes: Record<string, THREE.Mesh>,
  materials: Record<string, THREE.Material>,
  color: "w" | "b",
): Piece[] {
  const mat = color === "w" ? materials.Lights : materials.Darks;

  return [
    {
      id: "Queen",
      geometry: nodes.Queen.geometry,
      material: mat,
      pos: [-2.1, 0, 0] as [number, number, number],
      color,
    },
    {
      id: "Rook",
      geometry: nodes.Rook.geometry,
      material: mat,
      pos: [-0.7, 0, 0] as [number, number, number],
      color,
    },
    {
      id: "Bishop",
      geometry: nodes.Bishop.geometry,
      material: mat,
      pos: [0.7, 0, 0] as [number, number, number],
      color,
    },
    {
      id: "Knight",
      geometry: nodes.Knight.geometry,
      material: mat,
      pos: [2.1, 0, 0] as [number, number, number],
      color,
    },
  ];
}
