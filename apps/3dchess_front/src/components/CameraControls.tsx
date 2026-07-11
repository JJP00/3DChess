import { useEffect, useRef, useState, type ElementRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { PlayerColor } from '@3dchess/shared';
import { computeBoardCameraFit } from '../utils/cameraFit.ts';

interface CameraControlsProps {
  snapEnabled: boolean;
  onSnapToggle: (enabled: boolean) => void;
  playerColor: PlayerColor | null;
  controlsRef: React.RefObject<ElementRef<typeof OrbitControls> | null>;
}

export default function CameraControls({
  snapEnabled,
  onSnapToggle,
  playerColor,
  controlsRef,
}: CameraControlsProps) {
  const [animating, setAnimating] = useState(false);
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  const handleReset = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    const cam = controls.object as THREE.PerspectiveCamera;
    const aspect = window.innerWidth / window.innerHeight;
    const fit = computeBoardCameraFit(cam.fov, aspect, playerColor);

    tweenRef.current?.kill();

    const proxy = {
      px: cam.position.x,
      py: cam.position.y,
      pz: cam.position.z,
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
    };

    setAnimating(true);

    // Disable controls during the fly-in so they don't fight the animation
    if (controlsRef.current) {
      controlsRef.current.enabled = false;
    }

    tweenRef.current = gsap.to(proxy, {
      px: fit.position[0],
      py: fit.position[1],
      pz: fit.position[2],
      tx: fit.lookAt[0],
      ty: fit.lookAt[1],
      tz: fit.lookAt[2],
      duration: 1.5,
      ease: 'power3.inOut',
      onUpdate: () => {
        const c = controlsRef.current;
        if (!c) return;
        c.object.position.set(proxy.px, proxy.py, proxy.pz);
        c.target.set(proxy.tx, proxy.ty, proxy.tz);
        c.update();
      },
      onComplete: () => {
        const c = controlsRef.current;
        if (c) c.enabled = true;
        setAnimating(false);
      },
    });
  };

  // oxlint-disable-next-line react-doctor/exhaustive-deps -- mount-only; ref.current in cleanup is safe
  useEffect(() => {
    return () => {
      tweenRef.current?.kill();
    };
  }, []);

  return (
    <div className="camera-controls">
      <button
        type="button"
        className="overlay-btn-secondary"
        onClick={handleReset}
        disabled={animating}
      >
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
