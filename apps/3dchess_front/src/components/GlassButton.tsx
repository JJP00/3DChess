import { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import vertexShader from '../shaders/glass/glass.vert.glsl';
import fragmentShader from '../shaders/glass/glass.frag.glsl';
import blurVertexShader from '../shaders/glass/blur.vert.glsl';
import blurFragmentShader from '../shaders/glass/blur.frag.glsl';

export interface GlassButtonProps {
  width?: number;
  height?: number;
  frost?: number;
  refraction?: number;
  radius?: number;
  opacity?: number;
  opacityColor?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  text?: string;
  onClick?: () => void;
}

export default function GlassButton({
  width = 4,
  height = 1.5,
  frost = 0.04,
  refraction = 0.1,
  radius = 0.3,
  opacity = 0,
  opacityColor = '#ffffff',
  position = [0, 0, 0],
  rotation = [0, 0, 0] as [number, number, number],
  text,
  onClick,
}: GlassButtonProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const tempV = useMemo(() => new THREE.Vector3(), []);
  const corners = useMemo(
    () => [
      new THREE.Vector3(-width / 2, -height / 2, 0.0),
      new THREE.Vector3(width / 2, -height / 2, 0.0),
      new THREE.Vector3(-width / 2, height / 2, 0.0),
      new THREE.Vector3(width / 2, height / 2, 0.0),
    ],
    [width, height],
  );

  const { size } = useThree();

  const renderTarget = useMemo(() => {
    return new THREE.WebGLRenderTarget(size.width, size.height, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      generateMipmaps: true,
    });
  }, [size.width, size.height]);

  const rtBlurH = useMemo(() => {
    return new THREE.WebGLRenderTarget(size.width, size.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
  }, [size.width, size.height]);

  const rtBlurV = useMemo(() => {
    return new THREE.WebGLRenderTarget(size.width, size.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
  }, [size.width, size.height]);

  const orthoCamera = useMemo(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), []);

  const blurMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: blurVertexShader,
      fragmentShader: blurFragmentShader,
      uniforms: {
        tDiffuse: { value: null },
        u_resolution: { value: new THREE.Vector2(size.width, size.height) },
        u_direction: { value: new THREE.Vector2(1, 0) },
        u_frost: { value: frost },
        u_glassCenterUv: { value: new THREE.Vector2(0.5, 0.5) },
        u_glassHalfSizeUv: { value: new THREE.Vector2(0.25, 0.25) },
        u_glassRadius: { value: radius },
      },
      glslVersion: THREE.GLSL3,
    });
  }, [size.width, size.height, frost, radius]);

  const blurScene = useMemo(() => {
    const scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMaterial);
    scene.add(quad);
    return scene;
  }, [blurMaterial]);

  const shaderUniforms = useMemo(
    () => ({
      tDiffuse: { value: null as THREE.Texture | null },
      u_resolution: { value: new THREE.Vector2(size.width, size.height) },
      u_halfSize: { value: new THREE.Vector2(width / 2, height / 2) },
      u_refraction: { value: refraction },
      u_radius: { value: radius },
      u_opacity: { value: opacity },
      u_opacityColor: { value: new THREE.Color(opacityColor) },
    }),
    [size.width, size.height, width, height, refraction, radius, opacity, opacityColor],
  );

  useEffect(() => {
    renderTarget.setSize(size.width, size.height);
    rtBlurH.setSize(size.width, size.height);
    rtBlurV.setSize(size.width, size.height);
    shaderUniforms.u_resolution.value.set(size.width, size.height);
    blurMaterial.uniforms.u_resolution.value.set(size.width, size.height);
  }, [size, renderTarget, rtBlurH, rtBlurV, shaderUniforms, blurMaterial]);

  useEffect(() => {
    shaderUniforms.u_halfSize.value.set(width / 2, height / 2);
  }, [width, height, shaderUniforms]);

  useEffect(() => {
    if (!materialRef.current) return;
    const u = materialRef.current.uniforms;
    u.u_refraction.value = refraction;
    u.u_radius.value = radius;
    u.u_opacity.value = opacity;
    u.u_opacityColor.value.set(opacityColor);
    blurMaterial.uniforms.u_frost.value = frost;
    blurMaterial.uniforms.u_glassRadius.value = radius;
  }, [frost, refraction, radius, opacity, opacityColor, blurMaterial]);

  useEffect(() => {
    return () => {
      renderTarget.dispose();
      rtBlurH.dispose();
      rtBlurV.dispose();
      blurMaterial.dispose();
      const quad = blurScene.children[0] as THREE.Mesh;
      if (quad && quad.geometry) quad.geometry.dispose();
    };
  }, [renderTarget, rtBlurH, rtBlurV, blurMaterial, blurScene]);

  const handleClick = () => {
    onClick?.();
  };

  useFrame(({ gl: renderer, scene, camera: cam }) => {
    if (!meshRef.current || !materialRef.current) return;

    const mesh = meshRef.current;
    let minX = 1.0;
    let minY = 1.0;
    let maxX = 0.0;
    let maxY = 0.0;
    for (const c of corners) {
      tempV.copy(c).applyMatrix4(mesh.matrixWorld);
      tempV.project(cam);
      const x = tempV.x * 0.5 + 0.5;
      const y = tempV.y * 0.5 + 0.5;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    blurMaterial.uniforms.u_glassCenterUv.value.set((minX + maxX) * 0.5, (minY + maxY) * 0.5);
    blurMaterial.uniforms.u_glassHalfSizeUv.value.set((maxX - minX) * 0.5, (maxY - minY) * 0.5);

    // 1. capture scene without glass
    meshRef.current.visible = false;
    renderer.setRenderTarget(renderTarget);
    renderer.render(scene, cam);

    // 2. horizontal blur
    blurMaterial.uniforms.tDiffuse.value = renderTarget.texture;
    blurMaterial.uniforms.u_direction.value.set(1, 0);
    renderer.setRenderTarget(rtBlurH);
    renderer.render(blurScene, orthoCamera);

    // 3. vertical blur
    blurMaterial.uniforms.tDiffuse.value = rtBlurH.texture;
    blurMaterial.uniforms.u_direction.value.set(0, 1);
    renderer.setRenderTarget(rtBlurV);
    renderer.render(blurScene, orthoCamera);

    // 4. render scene to screen with blurred background
    meshRef.current.visible = true;
    materialRef.current.uniforms.tDiffuse.value = rtBlurV.texture;
    renderer.setRenderTarget(null);
    renderer.render(scene, cam);

    // Constrain text width to fit inside the glass button
    if (textRef.current) {
      const gw = (maxX - minX) * size.width;
      textRef.current.style.maxWidth = `${gw}px`;
    }
  }, 1);

  return (
    <mesh ref={meshRef} position={position} rotation={rotation} onClick={handleClick}>
      <planeGeometry args={[width, height]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={shaderUniforms}
        transparent={true}
        glslVersion={THREE.GLSL3}
      />
      {text !== undefined && (
        <Html center>
          <div ref={textRef} className="texto-boton">
            {text}
          </div>
        </Html>
      )}
    </mesh>
  );
}
