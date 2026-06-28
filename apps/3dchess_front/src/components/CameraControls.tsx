import { useEffect, useRef, useState, type ElementRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { PlayerColor } from '@3dchess/shared';
import { computeBoardCameraFit, type CameraFit } from '../utils/cameraFit.ts';

interface CameraControlsProps {
  snapEnabled: boolean;
  onSnapToggle: (enabled: boolean) => void;
  playerColor: PlayerColor | null;
  controlsRef: React.RefObject<ElementRef<typeof OrbitControls> | null>;
}

const LOOK_AT = new THREE.Vector3(0, 0, 0);

export default function CameraControls({
  snapEnabled,
  onSnapToggle,
  playerColor,
  controlsRef,
}: CameraControlsProps) {
  const [animating, setAnimating] = useState(false);
  const targetFit = useRef<CameraFit>({ position: [0, 8, 0.01], lookAt: [0, 0, 0] });
  const targetPos = useRef(new THREE.Vector3());

  const handleReset = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    const cam = controls.object as THREE.PerspectiveCamera;
    const aspect = window.innerWidth / window.innerHeight;
    const fit = computeBoardCameraFit(cam.fov, aspect, playerColor);
    targetFit.current = fit;
    targetPos.current.set(fit.position[0], fit.position[1], fit.position[2]);
    setAnimating(true);
  };

  useEffect(() => {
    if (!animating) return;
    let raf: number;
    const tick = () => {
      const controls = controlsRef.current;
      if (!controls) {
        raf = requestAnimationFrame(tick);
        return;
      }
      controls.target.lerp(LOOK_AT, 0.08);
      controls.object.position.lerp(targetPos.current, 0.08);
      controls.update();
      if (controls.object.position.distanceTo(targetPos.current) < 0.02) {
        controls.object.position.copy(targetPos.current);
        controls.target.copy(LOOK_AT);
        controls.update();
        setAnimating(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animating, controlsRef]);

  return (
    <div className="camera-controls">
      <button className="overlay-btn-secondary" onClick={handleReset}>
        Reset Camera
      </button>
      <label className="camera-snap-toggle">
        <input
          type="checkbox"
          checked={snapEnabled}
          onChange={(e) => onSnapToggle(e.target.checked)}
        />
        Snap
      </label>
    </div>
  );
}
