'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { GraphicsQuality } from '@/store/gameStore';

interface SynthwaveEnvironmentProps {
  robotZ: number;
  isRunning: boolean;
  quality: GraphicsQuality;
  reduceMotion: boolean;
}

const SUN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SUN_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);
    if (dist > 0.5) discard;

    // Gradient from warm yellow (#ffe66d) at top to neon magenta (#ff2bd6) at bottom
    vec3 topColor = vec3(1.0, 0.90, 0.42);
    vec3 midColor = vec3(1.0, 0.45, 0.25);
    vec3 botColor = vec3(1.0, 0.17, 0.84);
    float t = clamp(vUv.y, 0.0, 1.0);
    vec3 col = t > 0.5
      ? mix(midColor, topColor, (t - 0.5) * 2.0)
      : mix(botColor, midColor, t * 2.0);

    // Classic synthwave horizontal scan-cut stripes on lower half
    if (vUv.y < 0.56) {
      float band = fract(vUv.y * 18.0);
      float cutWidth = mix(0.55, 0.12, vUv.y / 0.56);
      if (band < cutWidth) discard;
    }

    float edge = smoothstep(0.5, 0.47, dist);
    gl_FragColor = vec4(col * 1.35, edge);
  }
`;

const SKY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 zenith = vec3(0.07, 0.0, 0.14);
    vec3 mid = vec3(0.21, 0.02, 0.36);
    vec3 horizon = vec3(0.62, 0.08, 0.48);

    vec3 col = h > 0.55
      ? mix(mid, zenith, (h - 0.55) / 0.45)
      : mix(horizon, mid, h / 0.55);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GRID_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GRID_FRAGMENT = /* glsl */ `
  uniform float uOffsetZ;
  varying vec3 vWorldPos;

  void main() {
    float x = vWorldPos.x;
    float z = vWorldPos.z + uOffsetZ;

    // Road lane width
    float halfRoad = 5.4;
    bool onRoad = abs(x) < halfRoad;

    // Infinite scrolling synthwave grid lines
    float gridSizeX = 2.5;
    float gridSizeZ = 3.0;
    float gx = abs(fract(x / gridSizeX - 0.5) - 0.5) / fwidth(x / gridSizeX);
    float gz = abs(fract(z / gridSizeZ - 0.5) - 0.5) / fwidth(z / gridSizeZ);
    float line = 1.0 - min(min(gx, gz), 1.0);

    // Distance fade so horizon blends smoothly into fog
    float distFade = exp(-abs(vWorldPos.z - uOffsetZ) * 0.008);

    vec3 baseCol = onRoad ? vec3(0.05, 0.00, 0.12) : vec3(0.07, 0.00, 0.15);
    vec3 gridCol = onRoad ? vec3(0.0, 0.85, 1.0) * 0.42 : vec3(1.0, 0.17, 0.84) * 0.85;

    // Bright cyan edge rails at road borders
    float edgeRail = smoothstep(0.28, 0.04, abs(abs(x) - halfRoad));
    vec3 railCol = vec3(0.0, 0.92, 1.0) * 1.4;

    vec3 finalCol = mix(baseCol, gridCol, line * (onRoad ? 0.45 : 0.85) * distFade);
    finalCol = mix(finalCol, railCol, edgeRail);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export default function SynthwaveEnvironment({
  robotZ,
  isRunning,
  quality,
  reduceMotion,
}: SynthwaveEnvironmentProps) {
  const pylonsRef = useRef<THREE.InstancedMesh>(null);
  const palmsRef = useRef<THREE.InstancedMesh>(null);
  const centerDashesRef = useRef<THREE.InstancedMesh>(null);
  const starsRef = useRef<THREE.InstancedMesh>(null);
  const gridMatRef = useRef<THREE.ShaderMaterial>(null);

  const sunUniforms = useMemo(() => ({}), []);
  const skyUniforms = useMemo(() => ({}), []);
  const gridUniforms = useMemo(
    () => ({
      uOffsetZ: { value: 0 },
    }),
    []
  );

  // Mountain ridge geometry flanking left and right sides of the highway
  const mountainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(240, 260, 40, 44);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const absX = Math.abs(x);
      if (absX > 15) {
        const ridge = (absX - 15) * 0.24;
        const n1 = Math.abs(Math.sin(x * 0.14 + z * 0.08)) * 12;
        const n2 = Math.abs(Math.cos(x * 0.27 - z * 0.12)) * 6;
        pos.setY(i, Math.min(28, ridge + n1 + n2 - 2));
      } else {
        pos.setY(i, -0.35);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const dustCount = quality === 'low' ? 0 : quality === 'medium' ? 45 : 90;

  const dustGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = Math.max(dustCount, 1);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = ((Math.sin(i * 91.7) * 43758.5) % 1) * 14;
      positions[i * 3 + 1] = 0.6 + Math.abs((Math.cos(i * 31.3) * 12345.6) % 1) * 6;
      positions[i * 3 + 2] = -Math.abs((Math.sin(i * 19.1) * 98765.4) % 1) * 205;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [dustCount]);

  // Cleanup procedural geometries on unmount
  useEffect(() => {
    return () => {
      mountainGeo.dispose();
      dustGeo.dispose();
    };
  }, [mountainGeo, dustGeo]);

  // Populate instanced meshes (pylons, palms, center dashes, stars)
  const pylonCount = 50;
  const palmCount = 36;
  const dashCount = 52;
  const starCount = quality === 'low' ? 90 : quality === 'medium' ? 180 : 300;

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (pylonsRef.current) {
      for (let i = 0; i < pylonCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 12 - Math.floor(i / 2) * 9.5;
        dummy.position.set(side * 6.3, 1.8, z);
        dummy.rotation.set(0, 0, side * -0.06);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pylonsRef.current.setMatrixAt(i, dummy.matrix);
      }
      pylonsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (palmsRef.current) {
      for (let i = 0; i < palmCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const z = 8 - Math.floor(i / 2) * 13;
        dummy.position.set(side * 10.6, 3.2, z);
        dummy.rotation.set(0, side * 0.4, side * 0.12);
        dummy.scale.set(1, 0.9 + (i % 3) * 0.15, 1);
        dummy.updateMatrix();
        palmsRef.current.setMatrixAt(i, dummy.matrix);
      }
      palmsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (centerDashesRef.current) {
      for (let i = 0; i < dashCount; i++) {
        const z = 14 - i * 4.5;
        dummy.position.set(0, 0.03, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        centerDashesRef.current.setMatrixAt(i, dummy.matrix);
      }
      centerDashesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (starsRef.current) {
      for (let i = 0; i < starCount; i++) {
        const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 160;
        const y = 18 + Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * 55;
        const z = -60 - Math.abs((Math.cos(i * 45.164) * 23421.63) % 1) * 180;
        const s = 0.12 + (i % 4) * 0.06;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        starsRef.current.setMatrixAt(i, dummy.matrix);
      }
      starsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [starCount]);

  useFrame((_, delta) => {
    if (gridMatRef.current) {
      // Gently scroll grid in menu when motion allowed, or follow world cleanly
      if (!reduceMotion && !isRunning) {
        gridMatRef.current.uniforms.uOffsetZ.value += delta * 2.2;
      } else {
        gridMatRef.current.uniforms.uOffsetZ.value = 0;
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#120024']} />
      <fog attach="fog" args={['#120024', 32, 165]} />

      {/* Lighting */}
      <ambientLight intensity={0.75} color="#c084fc" />
      <directionalLight position={[12, 24, 15]} intensity={1.3} color="#00e5ff" />
      <directionalLight position={[-14, 16, -40]} intensity={1.4} color="#ff2bd6" />

      {/* Gradient Sky Backdrop Plane following far behind horizon */}
      <mesh position={[0, 32, robotZ - 210]} renderOrder={-2}>
        <planeGeometry args={[520, 220]} />
        <shaderMaterial
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          uniforms={skyUniforms}
          depthWrite={false}
        />
      </mesh>

      {/* Striped Retro Sun on the horizon */}
      <mesh position={[0, 19, robotZ - 195]} renderOrder={-1}>
        <planeGeometry args={[64, 64]} />
        <shaderMaterial
          vertexShader={SUN_VERTEX}
          fragmentShader={SUN_FRAGMENT}
          uniforms={sunUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Instanced Starfield */}
      <instancedMesh
        ref={starsRef}
        args={[undefined, undefined, starCount]}
        position={[0, 0, robotZ * 0.5]}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#ffe6ff" />
      </instancedMesh>

      {/* Quality-scaled ambient synthwave dust motes */}
      {dustCount > 0 && (
        <points geometry={dustGeo}>
          <pointsMaterial
            color="#00e5ff"
            size={0.14}
            transparent
            opacity={0.55}
            depthWrite={false}
          />
        </points>
      )}

      {/* Infinite Neon Grid Floor + Road */}
      <mesh position={[0, 0, -110]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[280, 360, 1, 1]} />
        <shaderMaterial
          ref={gridMatRef}
          vertexShader={GRID_VERTEX}
          fragmentShader={GRID_FRAGMENT}
          uniforms={gridUniforms}
        />
      </mesh>

      {/* Instanced Center Road Dashes */}
      <instancedMesh ref={centerDashesRef} args={[undefined, undefined, dashCount]}>
        <boxGeometry args={[0.24, 0.04, 2.2]} />
        <meshBasicMaterial color="#ffd166" />
      </instancedMesh>

      {/* Silhouette Mountains (solid dark + magenta wireframe) */}
      <group position={[0, 0, -115]}>
        <mesh geometry={mountainGeo}>
          <meshBasicMaterial color="#090016" />
        </mesh>
        <mesh geometry={mountainGeo} position={[0, 0.05, 0]}>
          <meshBasicMaterial color="#ff2bd6" wireframe transparent opacity={0.48} />
        </mesh>
      </group>

      {/* Instanced Glowing Roadside Pylons */}
      <instancedMesh ref={pylonsRef} args={[undefined, undefined, pylonCount]}>
        <boxGeometry args={[0.22, 3.6, 0.22]} />
        <meshStandardMaterial
          color="#1f003d"
          emissive="#00e5ff"
          emissiveIntensity={1.6}
        />
      </instancedMesh>

      {/* Instanced Cyber Palm Silhouettes */}
      <instancedMesh ref={palmsRef} args={[undefined, undefined, palmCount]}>
        <coneGeometry args={[1.65, 6.4, 5]} />
        <meshStandardMaterial
          color="#0a0016"
          emissive="#ff2bd6"
          emissiveIntensity={0.35}
          wireframe={quality === 'high'}
        />
      </instancedMesh>

      {/* Subtle Bloom (disabled on Low quality or Reduce Motion) */}
      {quality !== 'low' && !reduceMotion && (
        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={0.48}
            luminanceSmoothing={0.25}
            intensity={quality === 'high' ? 0.65 : 0.35}
          />
        </EffectComposer>
      )}
    </>
  );
}
