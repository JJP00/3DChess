import './style.css';
import ReactDOM from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { BrowserRouter } from 'react-router-dom';
import Experience from './Experience.tsx';
import { GameContextProvider } from './context/GameContext.tsx';
import DomOverlays from './components/DomOverlays.tsx';

const rootElement = document.querySelector('#root');
if (!rootElement) throw new Error('Root element not found');

const root = ReactDOM.createRoot(rootElement);

const DPR: [number, number] = [1, 2];
const GL_CONFIG = { alpha: true };
const CAMERA_CONFIG = {
  fov: 60,
  near: 0.1,
  far: 200,
  position: [-2, 2, 8] as [number, number, number],
};

root.render(
  <BrowserRouter>
    <GameContextProvider>
      <Canvas shadows dpr={DPR} gl={GL_CONFIG} camera={CAMERA_CONFIG}>
        <Experience />
      </Canvas>
      <DomOverlays />
    </GameContextProvider>
  </BrowserRouter>,
);
