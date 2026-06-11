import { useEffect, useRef, ElementRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";

// Snap angles (radians) — edit these to change snap points
const AZIMUTHAL_SNAPS = [
  -Math.PI,
  (-3 * Math.PI) / 4,
  -Math.PI / 2,
  -Math.PI / 4,
  0,
  Math.PI / 4,
  Math.PI / 2,
  (3 * Math.PI) / 4,
  Math.PI,
];

const POLAR_THRESHOLD = Math.PI / 4; // Only snap to top if within 45° of it
const LERP_SPEED = 4; // Higher = snappier, lower = smoother

function nearestSnap(angle: number, snaps: number[]): number {
  let best = snaps[0];
  let bestDiff = Infinity;
  for (const snap of snaps) {
    const diff = Math.abs(angle - snap);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = snap;
    }
  }
  return best;
}

// Lerp that handles angle wrapping (e.g. 170° → -170° goes the short way)
function lerpAngle(from: number, to: number, t: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  return from + delta * t;
}

interface CameraSnapProps {
  controlsRef: React.RefObject<ElementRef<typeof OrbitControls> | null>;
  enabled: boolean;
}

export default function CameraSnap({ controlsRef, enabled }: CameraSnapProps) {
  const { camera } = useThree();
  const isDragging = useRef(false);
  const snapTarget = useRef<{ az: number; pol: number } | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls || !enabled) return;

    const onStart = () => {
      isDragging.current = true;
      snapTarget.current = null;
    };

    const onEnd = () => {
      isDragging.current = false;
      const az = controls.getAzimuthalAngle();
      const pol = controls.getPolarAngle();
      const snapAz = nearestSnap(az, AZIMUTHAL_SNAPS);
      // Only snap polar to top if close enough, otherwise keep current angle
      const snapPol = pol <= POLAR_THRESHOLD ? 0.01 : pol;

      if (snapAz !== az || snapPol !== pol) {
        snapTarget.current = { az: snapAz, pol: snapPol };
        controls.enableDamping = false; // prevent damping from fighting the snap
      }
    };

    controls.addEventListener("start", onStart);
    controls.addEventListener("end", onEnd);
    return () => {
      controls.removeEventListener("start", onStart);
      controls.removeEventListener("end", onEnd);
    };
  }, [controlsRef, enabled]);

  useFrame((_, delta) => {
    if (!enabled || isDragging.current || !snapTarget.current || !controlsRef.current)
      return;

    const controls = controlsRef.current;
    const currentAz = controls.getAzimuthalAngle();
    const currentPol = controls.getPolarAngle();
    const { az: targetAz, pol: targetPol } = snapTarget.current;

    const t = 1 - Math.exp(-LERP_SPEED * delta);
    const newAz = lerpAngle(currentAz, targetAz, t);
    const newPol = THREE.MathUtils.lerp(currentPol, targetPol, t);

    const radius = camera.position.distanceTo(controls.target);
    camera.position
      .setFromSphericalCoords(radius, newPol, newAz)
      .add(controls.target);
    camera.lookAt(controls.target);
    controls.update(); // sync OrbitControls internal state

    if (
      Math.abs(currentAz - targetAz) < 0.001 &&
      Math.abs(currentPol - targetPol) < 0.001
    ) {
      snapTarget.current = null;
      controls.enableDamping = true; // re-enable damping for next interaction
    }
  });

  return null;
}
