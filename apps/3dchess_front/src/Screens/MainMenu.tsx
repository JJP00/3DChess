import { Outlines, Text3D, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import gsap from 'gsap';
import CreateRoomOverlay from '../components/CreateRoomOverlay.tsx';
import EnterRoomOverlay from '../components/EnterRoomOverlay.tsx';
import DifficultyOverlay from '../components/DifficultyOverlay.tsx';

type HoverAction =
  | { type: 'hoverCreate'; value: boolean }
  | { type: 'hoverEnter'; value: boolean }
  | { type: 'hoverExplore'; value: boolean }
  | { type: 'hoverVsMachine'; value: boolean };

function hoverReducer(
  state: { create: boolean; enter: boolean; explore: boolean; vsMachine: boolean },
  action: HoverAction,
) {
  switch (action.type) {
    case 'hoverCreate':
      return { ...state, create: action.value };
    case 'hoverEnter':
      return { ...state, enter: action.value };
    case 'hoverExplore':
      return { ...state, explore: action.value };
    case 'hoverVsMachine':
      return { ...state, vsMachine: action.value };
    default:
      return state;
  }
}

function cameraDistanceForHeight(height: number, fovRad: number) {
  return height / 2 / Math.tan(fovRad / 2);
}

function cameraDistanceForWidth(width: number, fovRad: number, aspect: number) {
  return width / 2 / (Math.tan(fovRad / 2) * aspect);
}

export default function MainMenu() {
  const { nodes: chessNodes, materials: chessMaterials } = useGLTF(
    './models/Chess4-Draco.glb',
  ) as unknown as {
    nodes: Record<string, THREE.Mesh>;
    materials: Record<string, THREE.Material>;
  };

  const { nodes: tableNodes } = useGLTF('./models/Table1-Draco.glb') as unknown as {
    nodes: Record<string, THREE.Mesh>;
    materials: Record<string, THREE.Material>;
  };

  const { camera, size } = useThree();
  const navigate = useNavigate();
  const [
    { create: hovered1, enter: hovered2, explore: hovered3, vsMachine: hovered4 },
    hoverDispatch,
  ] = useReducer(hoverReducer, { create: false, enter: false, explore: false, vsMachine: false });
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [showEnterRoom, setShowEnterRoom] = useState(false);
  const [showDifficulty, setShowDifficulty] = useState(false);
  const target = useRef({ px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0 });
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (hasAnimated.current) return;
    hasAnimated.current = true;

    const fovRad = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov);
    const aspect = size.width / size.height;

    const menuW = 6;
    const menuH = 8;
    const margin = 1.2;

    const fullDistH = cameraDistanceForHeight(menuH, fovRad) * margin;
    const fullDistW = cameraDistanceForWidth(menuW, fovRad, aspect) * margin;
    const fullDist = Math.max(fullDistH, fullDistW);

    const textW = 9;
    const textH = 3;
    const closeMargin = 1.1;

    const closeDistH = cameraDistanceForHeight(textH, fovRad) * closeMargin;
    const closeDistW = cameraDistanceForWidth(textW, fovRad, aspect) * closeMargin;
    const closeDist = Math.max(closeDistH, closeDistW);

    gsap.set(target.current, {
      px: -2,
      py: 1.5,
      pz: -1 + closeDist,
      lx: 0,
      ly: 1.5,
      lz: -2,
    });

    const tl = gsap.to(target.current, {
      px: -3,
      py: 8,
      pz: fullDist,
      lx: -1,
      ly: 0,
      lz: 2,
      duration: 2,
      ease: 'power3.inOut',
      delay: 0.5,
    });

    return () => {
      tl.kill();
    };
  }, [camera, size]);

  useFrame(() => {
    const t = target.current;
    camera.position.set(t.px, t.py, t.pz);
    camera.lookAt(t.lx, t.ly, t.lz);
    camera.zoom = 1.0;
  });

  return (
    <>
      <group position={[0, 0, 0]}>
        <directionalLight
          castShadow
          position={[-3, 3, 1]}
          intensity={4.5}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={0.1}
          shadow-camera-far={20}
          shadow-camera-top={5}
          shadow-camera-right={5}
          shadow-camera-bottom={-5}
          shadow-camera-left={-5}
          shadow-normalBias={0.03}
        />

        <ambientLight intensity={1.5} />
        <group position={new THREE.Vector3(-4, 1, -2)} rotation={[0, -Math.PI * 0.08, 0]}>
          <Text3D
            castShadow={true}
            font={'/fonts/ArchivoBlack-Regular.json'}
            material={new THREE.MeshStandardMaterial({ color: '#fa4343' })}
            scale={1.5}
          >
            3D
          </Text3D>
          <Text3D
            castShadow={true}
            font={'/fonts/ArchivoBlack-Regular.json'}
            material={chessMaterials.Lights}
            position={[3, 0, 0]}
          >
            Chess
          </Text3D>
        </group>

        <group scale={0.7}>
          <mesh
            onClick={() => setShowCreateRoom(true)}
            onPointerOver={(e) => {
              e.stopPropagation();
              hoverDispatch({ type: 'hoverCreate', value: true });
            }}
            onPointerOut={() => hoverDispatch({ type: 'hoverCreate', value: false })}
            position={[-0.5, 0.1, 0.3]}
            rotation={[-Math.PI / 3, 0, 0]}
          >
            <boxGeometry args={[10, 1.4, 1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Text3D
            castShadow={true}
            scale={hovered1 ? 1.1 : 1}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            position={[-5.5, 0.1, 0.8]}
            rotation={[-Math.PI / 3, 0, 0]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            Create Room
          </Text3D>
          <mesh
            onClick={() => setShowEnterRoom(true)}
            onPointerOver={(e) => {
              e.stopPropagation();
              hoverDispatch({ type: 'hoverEnter', value: true });
            }}
            onPointerOut={() => hoverDispatch({ type: 'hoverEnter', value: false })}
            position={[-1, 0.1, 1.7]}
            rotation={[-Math.PI / 3, 0, 0]}
          >
            <boxGeometry args={[9, 1.4, 1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Text3D
            castShadow={true}
            scale={hovered2 ? 1.1 : 1}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            rotation={[-Math.PI / 3, 0, 0]}
            position={[-5.5, 0.1, 2.2]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            Enter Room
          </Text3D>
          <mesh //explore hitbox
            onClick={() => void navigate('/play?mode=local')}
            onPointerOver={(e) => {
              e.stopPropagation();
              hoverDispatch({ type: 'hoverExplore', value: true });
            }}
            onPointerOut={() => hoverDispatch({ type: 'hoverExplore', value: false })}
            position={[-2.5, 0.1, 3.1]}
            rotation={[-Math.PI / 3, 0, 0]}
          >
            <boxGeometry args={[6, 1.4, 1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Text3D
            castShadow={true}
            scale={hovered3 ? 1.1 : 1}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            rotation={[-Math.PI / 3, 0, 0]}
            position={[-5.5, 0.1, 3.6]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            Explore
          </Text3D>
          <mesh //vs machine hitbox
            onClick={() => setShowDifficulty(true)}
            onPointerOver={(e) => {
              e.stopPropagation();
              hoverDispatch({ type: 'hoverVsMachine', value: true });
            }}
            onPointerOut={() => hoverDispatch({ type: 'hoverVsMachine', value: false })}
            position={[-0.5, 0.1, 4.5]}
            rotation={[-Math.PI / 3, 0, 0]}
          >
            <boxGeometry args={[10, 1.4, 1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Text3D
            castShadow={true}
            scale={hovered4 ? 1.1 : 1}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            position={[-5.5, 0.1, 5]}
            rotation={[-Math.PI / 3, 0, 0]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            VS. machine
          </Text3D>
        </group>

        {/* Board squares */}
        <mesh // white squares
          receiveShadow
          geometry={chessNodes.Board_0.geometry}
          material={chessMaterials.Lights}
          position={[3.5, 0, -3.5]}
        ></mesh>
        <mesh // black squares
          receiveShadow
          geometry={chessNodes.Board_1.geometry}
          material={chessMaterials.Darks}
          position={[3.5, 0, -3.5]}
        >
          <Outlines screenspace thickness={0.08} color={'#383838'} />
        </mesh>
        {/* tables */}
        <mesh // black squares
          geometry={tableNodes.OPM0038_OPM0038_0.geometry}
          material={new THREE.MeshStandardMaterial({ color: '#5c472d' })}
          position={[0, -16.28, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={29}
        >
          {' '}
          <Outlines screenspace thickness={0.003} color={'#383838'} />
        </mesh>
      </group>

      {showCreateRoom && <CreateRoomOverlay onClose={() => setShowCreateRoom(false)} />}
      {showEnterRoom && <EnterRoomOverlay onClose={() => setShowEnterRoom(false)} />}
      {showDifficulty && <DifficultyOverlay onClose={() => setShowDifficulty(false)} />}
    </>
  );
}
