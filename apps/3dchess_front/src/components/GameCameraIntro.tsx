import { useEffect, useRef, type ElementRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { PlayerColor } from '@3dchess/shared';
import { computeBoardCameraFit } from '../utils/cameraFit.ts';

interface GameCameraIntroProps {
  playerColor: PlayerColor | null;
  controlsRef: React.RefObject<ElementRef<typeof OrbitControls> | null>;
}

export default function GameCameraIntro({ playerColor, controlsRef }: GameCameraIntroProps) {
  const { camera, size } = useThree();
  const target = useRef({ px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0 });
  const animating = useRef(false);

  useEffect(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const aspect = size.width / size.height;
    const fit = computeBoardCameraFit(fov, aspect, playerColor);

    // Capture the camera's current position as the animation starting point
    const startPos = camera.position.clone();
    animating.current = true;
    target.current = {
      px: startPos.x,
      py: startPos.y,
      pz: startPos.z,
      lx: -1,
      ly: 0,
      lz: 2,
    };

    // Disable controls during the fly-in so they don't fight the animation
    if (controlsRef.current) {
      controlsRef.current.enabled = false;
    }

    const tl = gsap.to(target.current, {
      px: fit.position[0],
      py: fit.position[1],
      pz: fit.position[2],
      lx: fit.lookAt[0],
      ly: fit.lookAt[1],
      lz: fit.lookAt[2],
      duration: 2,
      ease: 'power3.inOut',
      delay: 0.3,
      onComplete: () => {
        animating.current = false;
        const controls = controlsRef.current;
        if (controls) {
          controls.target.set(fit.lookAt[0], fit.lookAt[1], fit.lookAt[2]);
          controls.enabled = true;
          controls.update();
        }
      },
    });

    return () => {
      tl.kill();
    };
     
    // oxlint-disable-next-line react-doctor/exhaustive-deps
  }, []);

  useFrame(() => {
    if (!animating.current) return;
    const t = target.current;
    camera.position.set(t.px, t.py, t.pz);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(t.lx, t.ly, t.lz);
      controls.update();
    } else {
      camera.lookAt(t.lx, t.ly, t.lz);
    }
  });

  return null;
}
