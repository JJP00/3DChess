import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import DomOverlays from './components/DomOverlays.tsx';
import NavigationGuard from './components/NavigationGuard.tsx';
import LoadingScreen from './components/LoadingScreen.tsx';

const DPR: [number, number] = [1, 2];
const GL_CONFIG = { alpha: true };
const CAMERA_CONFIG = {
  fov: 60,
  near: 0.1,
  far: 200,
  position: [-2, 2, 8] as [number, number, number],
};

function LoadingFallback() {
  return (
    <Html fullscreen>
      <LoadingScreen />
    </Html>
  );
}

export default function AppLayout() {
  return (
    <>
      <Canvas shadows dpr={DPR} gl={GL_CONFIG} camera={CAMERA_CONFIG}>
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </Canvas>
      <DomOverlays />
      <NavigationGuard />
    </>
  );
}
