import { useRef, useEffect, useLayoutEffect, type CSSProperties } from 'react';
import { Html, Outlines } from '@react-three/drei';
import * as THREE from 'three';
import { cardinalToSquare } from '../utils/fenTranslation';
import gsap from 'gsap';

const coordLabelStyle: CSSProperties = {
  background: 'rgba(0, 0, 0, 0.75)',
  color: '#fff',
  padding: '4px 8px',
  borderRadius: '4px',
  fontSize: '12px',
  fontWeight: 600,
  pointerEvents: 'none',
  userSelect: 'none',
  whiteSpace: 'nowrap',
};

const SHOW_COORDS = false;
const OUTLINES = true;
const OUTLINE_THICKNESS = 0.03;
const OUTLINE_COLOR = '#383838';
const SELECTED_COLOR = '#ff7575';
const SELECTED_OPACITY = 0.6;

interface AnimatedPieceProps {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  position: [number, number, number];
  rotation?: [number, number, number];
  isSelected: boolean;
  onClick: () => void;
  leaving?: boolean;
  onLeaveComplete?: () => void;
  animateIn?: boolean;
  onAnimateInComplete?: () => void;
  animatePosition?: boolean;
}

export default function AnimatedPiece({
  geometry,
  material,
  position,
  rotation,
  isSelected,
  onClick,
  leaving = false,
  onLeaveComplete,
  animateIn = false,
  onAnimateInComplete,
  animatePosition = true,
}: AnimatedPieceProps) {
  const ref = useRef<THREE.Mesh>(null);
  const initialized = useRef(false);

  // Keep the latest callbacks without mutating refs during render
  const leaveCompleteRef = useRef(onLeaveComplete);
  useEffect(() => {
    leaveCompleteRef.current = onLeaveComplete;
  }, [onLeaveComplete]);
  const animateInCompleteRef = useRef(onAnimateInComplete);
  useEffect(() => {
    animateInCompleteRef.current = onAnimateInComplete;
  }, [onAnimateInComplete]);
  const leavingStarted = useRef(false);
  const animateInStarted = useRef(false);

  // Set initial position and scale before first paint
  useLayoutEffect(() => {
    if (ref.current && !initialized.current) {
      ref.current.position.set(...position);
      if (animateIn) {
        ref.current.scale.set(0, 0, 0);
      }
      initialized.current = true;
    }
  }, [position, animateIn]);

  // Snap position when animatePosition is disabled
  useEffect(() => {
    if (!ref.current || animatePosition || leaving || animateIn || !initialized.current) return;
    ref.current.position.set(...position);
  }, [position, animatePosition, leaving, animateIn]);

  // Leaving animation — scale to zero
  useEffect(() => {
    if (!ref.current || !leaving || leavingStarted.current) return;
    leavingStarted.current = true;

    const tl = gsap.timeline({
      onComplete: () => {
        leaveCompleteRef.current?.();
      },
    });

    tl.to(ref.current.scale, {
      x: 0,
      y: 0,
      z: 0,
      duration: 0.3,
      ease: 'power2.in',
    });

    return () => {
      tl.kill();
    };
  }, [leaving]);

  // Animate-in — scale from 0 to 1 with bounce
  useEffect(() => {
    if (!ref.current || !animateIn || animateInStarted.current || leaving) return;
    animateInStarted.current = true;

    ref.current.position.set(...position);

    const tl = gsap.timeline({
      onComplete: () => {
        animateInCompleteRef.current?.();
      },
    });

    tl.to(ref.current.scale, {
      x: 1,
      y: 1,
      z: 1,
      duration: 0.35,
      ease: 'back.out(1.7)',
    });

    return () => {
      tl.kill();
    };
  }, [animateIn, leaving, position]);

  // Position animation — parabolic jump (board pieces only)
  useEffect(() => {
    if (!ref.current || !animatePosition || leaving || animateIn) return;
    if (!initialized.current) return;

    const [targetX, targetY, targetZ] = position;
    const jumpHeight = 0.5;
    const totalDuration = 0.25;

    const tl = gsap.timeline();

    tl.to(
      ref.current.position,
      {
        x: targetX,
        z: targetZ,
        duration: totalDuration,
        ease: 'power1.inOut',
      },
      0,
    );

    tl.to(
      ref.current.position,
      {
        y: targetY + jumpHeight,
        duration: totalDuration / 2,
        ease: 'power1.out',
      },
      0,
    );

    tl.to(
      ref.current.position,
      {
        y: targetY,
        duration: totalDuration / 2,
        ease: 'power1.in',
      },
      totalDuration / 2,
    );

    return () => {
      tl.kill();
    };
  }, [position, animatePosition, leaving, animateIn]);

  return (
    <mesh
      ref={ref}
      castShadow
      receiveShadow
      geometry={geometry}
      material={material}
      rotation={rotation || [0, 0, 0]}
      onClick={(e) => {
        if (leaving) return;
        e.stopPropagation();
        onClick();
      }}
    >
      {SHOW_COORDS && (
        <Html center distanceFactor={8} style={coordLabelStyle}>
          x: {position[0]} , z: {position[2]} , square: {cardinalToSquare(position[0], position[2])}
        </Html>
      )}
      <Outlines
        visible={OUTLINES && !leaving}
        screenspace
        thickness={OUTLINE_THICKNESS}
        color={OUTLINE_COLOR}
      />

      {isSelected && !leaving && (
        <meshBasicMaterial color={SELECTED_COLOR} transparent opacity={SELECTED_OPACITY} />
      )}
    </mesh>
  );
}
