import "./style.css";
import ReactDOM from "react-dom/client";
import { Canvas } from "@react-three/fiber";
import Experience from "./Experience.tsx";

const rootElement = document.querySelector("#root");
if (!rootElement) throw new Error("Root element not found");

const root = ReactDOM.createRoot(rootElement);

root.render(
  <Canvas
    shadows
    dpr={[1, 2]}
    gl={{ alpha: true }}
    camera={{
      fov: 80,
      near: 0.1,
      far: 200,
      position: [0, 8, -11],
    }}
  >
    <Experience />
  </Canvas>,
);
