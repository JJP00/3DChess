import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import DomOverlays from './components/DomOverlays.tsx';
import NavigationGuard from './components/NavigationGuard.tsx';

const DPR: [number, number] = [1, 2];
const GL_CONFIG = { alpha: true };
const CAMERA_CONFIG = {
  fov: 60,
  near: 0.1,
  far: 200,
  position: [-2, 2, 8] as [number, number, number],
};

export default function AppLayout() {
  return (
    <>
      <Canvas shadows dpr={DPR} gl={GL_CONFIG} camera={CAMERA_CONFIG}>
        <Suspense>
          <Outlet />
        </Suspense>
      </Canvas>
      <DomOverlays />
      <NavigationGuard />
    </>
  );
}
