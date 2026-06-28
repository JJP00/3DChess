import './style.css';
import ReactDOM from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { BrowserRouter } from 'react-router-dom';
import Experience from './Experience.tsx';

const rootElement = document.querySelector('#root');
if (!rootElement) throw new Error('Root element not found');

const root = ReactDOM.createRoot(rootElement);

root.render(
  <BrowserRouter>
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ alpha: true }}
      camera={{
        fov: 60,
        near: 0.1,
        far: 200,
        position: [-2, 2, 8],
      }}
    >
      <Experience />
    </Canvas>
  </BrowserRouter>,
);
