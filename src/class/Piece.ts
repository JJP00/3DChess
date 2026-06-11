import * as THREE from "three";

export interface Piece {
  id: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  pos: [x: number, y: number, z: number];
  rotation?: [x: number, y: number, z: number];
  color: "w" | "b";
}
