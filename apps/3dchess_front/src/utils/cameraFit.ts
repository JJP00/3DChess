import * as THREE from 'three';
import { PlayerColor } from '@3dchess/shared';

const BOARD_SIZE = 8;
const MARGIN = 1.25;

function cameraDistanceForHeight(height: number, fovRad: number) {
  return height / 2 / Math.tan(fovRad / 2);
}

function cameraDistanceForWidth(width: number, fovRad: number, aspect: number) {
  return width / 2 / (Math.tan(fovRad / 2) * aspect);
}

export interface CameraFit {
  position: [number, number, number];
  lookAt: [number, number, number];
}

export function computeBoardCameraFit(
  fov: number,
  aspect: number,
  playerColor: PlayerColor | null,
): CameraFit {
  const fovRad = THREE.MathUtils.degToRad(fov);
  const distH = cameraDistanceForHeight(BOARD_SIZE, fovRad) * MARGIN;
  const distW = cameraDistanceForWidth(BOARD_SIZE, fovRad, aspect) * MARGIN;
  const dist = Math.max(distH, distW);

  if (playerColor === PlayerColor.White) {
    return { position: [0, 4.5, -4 - dist], lookAt: [0, 0, 0] };
  }
  if (playerColor === PlayerColor.Black) {
    return { position: [0, 4.5, 4 + dist], lookAt: [0, 0, 0] };
  }
  // Local: top-down view, tiny Z offset avoids OrbitControls polar-angle singularity
  return { position: [0, 6 + dist, 0.01], lookAt: [0, 0, 0] };
}
