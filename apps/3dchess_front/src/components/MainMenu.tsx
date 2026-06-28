import { Outlines, Text3D, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

// Camera distance to fit height H vertically with margin ratio
// distance = (H / 2) / tan(FOV / 2) * margin
function cameraDistanceForHeight(height: number, fovRad: number) {
  return height / 2 / Math.tan(fovRad / 2);
}

// Camera distance to fit width W horizontally with margin
// distance = (W / 2) / (aspect * tan(FOV / 2)) * margin
function cameraDistanceForWidth(width: number, fovRad: number, aspect: number) {
  return width / 2 / (Math.tan(fovRad / 2) * aspect);
}

export default function MainMenu() {
  const { nodes, materials } = useGLTF('./models/Chess4-Draco.glb') as unknown as {
    nodes: Record<string, THREE.Mesh>;
    materials: Record<string, THREE.Material>;
  };
  const { camera, size } = useThree();
  const targetPos = useRef(new THREE.Vector3(0, 0, 0));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    const fovRad = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov);
    const aspect = size.width / size.height;

    // Say your menu panel is 5 world-units wide, 4 tall
    const menuW = 6;
    const menuH = 8;
    const margin = 1.2; // 20% padding

    const distFromHeight = cameraDistanceForHeight(menuH, fovRad) * margin;
    const distFromWidth = cameraDistanceForWidth(menuW, fovRad, aspect) * margin;
    const distance = Math.max(distFromHeight, distFromWidth);

    targetPos.current.set(-3, 12, distance); // in front
    // target.current.set(0, distance * 0.3, distance * 0.9);  // angled top-down
  }, [(camera as THREE.PerspectiveCamera).fov, size]);

  useFrame((_, delta) => {
    camera.position.lerp(targetPos.current, 1 - Math.exp(-2 * delta));
    camera.lookAt(targetLookAt.current);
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
            material={materials.Lights}
            position={[3, 0, 0]}
          >
            Chess
          </Text3D>
        </group>

        <group scale={0.7}>
          <Text3D
            castShadow={true}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            position={[-5.5, 0.1, 1]}
            rotation={[-Math.PI / 3, 0, 0]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            Create Room
          </Text3D>
          <Text3D
            castShadow={true}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            rotation={[-Math.PI / 3, 0, 0]}
            position={[-5.5, 0.1, 3]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            Enter Room
          </Text3D>
          <Text3D
            castShadow={true}
            material={new THREE.MeshStandardMaterial({ color: '#fc7f03' })}
            rotation={[-Math.PI / 3, 0, 0]}
            position={[-5.5, 0.1, 5]}
            font={'/fonts/ArchivoBlack-Regular.json'}
          >
            Explore
          </Text3D>
        </group>

        {/* Board squares */}
        <mesh // white squares
          receiveShadow
          geometry={nodes.Board_0.geometry}
          material={materials.Lights}
          position={[3.5, 0, -3.5]}
        ></mesh>
        <mesh // black squares
          receiveShadow
          geometry={nodes.Board_1.geometry}
          material={materials.Darks}
          position={[3.5, 0, -3.5]}
        >
          <Outlines screenspace thickness={0.08} color={'#383838'} />
        </mesh>
      </group>
    </>
  );
}
