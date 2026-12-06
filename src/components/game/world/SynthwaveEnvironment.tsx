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
  uniform float uTime;
  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);
    if (dist > 0.5) discard;

    // Realistic sun - bright yellow-white core with warm corona
    float core = smoothstep(0.5, 0.35, dist);
    float corona = smoothstep(0.5, 0.45, dist);
    float outerGlow = smoothstep(0.5, 0.5, dist);

    // Pulsing glow
    float pulse = 1.0 + 0.08 * sin(uTime * 1.5);

    // Sun core - bright yellow-white
    vec3 coreColor = vec3(1.0, 0.98, 0.85) * pulse;
    // Corona - warm golden
    vec3 coronaColor = vec3(1.0, 0.85, 0.4) * pulse;
    // Outer glow - soft warm
    vec3 glowColor = vec3(1.0, 0.7, 0.3) * 0.3;

    vec3 col = mix(glowColor, coronaColor, corona) * (1.0 - core) + coreColor * core;

    float alpha = max(core, corona * 0.7);
    gl_FragColor = vec4(col, alpha);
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
  uniform float uTime;
  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);

    // Realistic deep blue sky gradient
    vec3 zenith = vec3(0.12, 0.28, 0.55);        // Deep blue at top
    vec3 upperMid = vec3(0.2, 0.42, 0.75);       // Rich blue
    vec3 mid = vec3(0.32, 0.55, 0.85);           // Clear blue
    vec3 lowerMid = vec3(0.45, 0.7, 0.92);       // Lighter blue
    vec3 horizon = vec3(0.65, 0.82, 0.95);       // Pale blue at horizon

    vec3 col;
    if (h > 0.8) {
      col = mix(upperMid, zenith, (h - 0.8) / 0.2);
    } else if (h > 0.6) {
      col = mix(mid, upperMid, (h - 0.6) / 0.2);
    } else if (h > 0.4) {
      col = mix(lowerMid, mid, (h - 0.4) / 0.2);
    } else if (h > 0.2) {
      col = mix(horizon, lowerMid, (h - 0.2) / 0.2);
    } else {
      col = horizon;
    }

    // Subtle atmospheric haze near horizon
    if (h < 0.15) {
      float haze = (1.0 - h / 0.15) * 0.15;
      col = mix(col, vec3(0.8, 0.88, 0.95), haze);
    }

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
  uniform float uTime;
  varying vec3 vWorldPos;

  void main() {
    float x = vWorldPos.x;
    float z = vWorldPos.z + uOffsetZ;

    // Road lane width
    float halfRoad = 5.5;
    bool onRoad = abs(x) < halfRoad;

    // Subtle road texture - not neon grid
    float gridSizeX = 8.0;
    float gridSizeZ = 12.0;

    float animatedZ = z + uTime * 3.0;

    float gx = abs(fract(x / gridSizeX - 0.5) - 0.5) / fwidth(x / gridSizeX);
    float gz = abs(fract(animatedZ / gridSizeZ - 0.5) - 0.5) / fwidth(animatedZ / gridSizeZ);
    float line = 1.0 - min(min(gx, gz), 1.0);

    // Distance fade for horizon blending
    float distFade = exp(-abs(vWorldPos.z - uOffsetZ) * 0.008);

    // Realistic asphalt road colors
    vec3 roadBase = vec3(0.18, 0.18, 0.2);      // Dark asphalt
    vec3 roadLine = vec3(0.45, 0.45, 0.48);     // Subtle tire marks/seams
    vec3 offRoad = vec3(0.12, 0.15, 0.1);       // Dark ground/grass edge
    vec3 shoulder = vec3(0.22, 0.2, 0.18);      // Road shoulder

    // Edge of road - subtle highlight
    float edgeRail = smoothstep(0.4, 0.05, abs(abs(x) - halfRoad));
    vec3 edgeColor = vec3(0.35, 0.33, 0.3) * 0.5;

    // Center dashed line - yellowish
    float centerLine = smoothstep(0.12, 0.0, abs(x));
    vec3 centerCol = vec3(0.85, 0.75, 0.2) * 0.8;

    vec3 finalCol = mix(offRoad, roadBase, step(abs(x), halfRoad));
    finalCol = mix(finalCol, roadLine, line * 0.15 * distFade);
    finalCol = mix(finalCol, edgeColor, edgeRail * distFade);
    finalCol = mix(finalCol, centerCol, centerLine * 0.4 * distFade);

    // Subtle sun reflection on road
    if (onRoad && vWorldPos.z < uOffsetZ - 50.0) {
      float sunReflect = smoothstep(-80.0, -120.0, vWorldPos.z - uOffsetZ) * 0.15;
      finalCol += vec3(1.0, 0.9, 0.7) * sunReflect * distFade;
    }

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const MOUNTAIN_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MOUNTAIN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    float h = clamp((vWorldPos.y + 5.0) / 60.0, 0.0, 1.0);
    float absX = abs(vWorldPos.x);

    // Green mountain colors with atmospheric perspective
    vec3 mountainBase = vec3(0.12, 0.28, 0.1);      // Dark forest green base
    vec3 mountainMid = vec3(0.18, 0.38, 0.15);      // Mid green
    vec3 mountainTop = vec3(0.25, 0.48, 0.22);      // Lighter green top
    vec3 mountainHighlight = vec3(0.35, 0.55, 0.3); // Sunlit green
    vec3 atmospheric = vec3(0.45, 0.6, 0.65);       // Atmospheric blue-green at distance

    // Ridge variation for texture
    float ridge = sin(vWorldPos.x * 0.08 + vWorldPos.z * 0.05) * 0.5
                + cos(vWorldPos.x * 0.15 - vWorldPos.z * 0.1) * 0.3;
    float ridge2 = sin(vWorldPos.x * 0.03 + vWorldPos.z * 0.02) * 0.8;
    float terrain = ridge + ridge2;

    // Base color by height
    vec3 col = mix(mountainBase, mountainMid, h * 0.6);
    col = mix(col, mountainTop, h);

    // Add ridge highlights (sunlight on slopes)
    float slopeHighlight = smoothstep(0.3, 0.7, terrain) * 0.4;
    col = mix(col, mountainHighlight, slopeHighlight * (1.0 - h * 0.3));

    // Atmospheric perspective - farther mountains are bluer/lighter
    float dist = abs(vWorldPos.z);
    float atmosphere = smoothstep(50.0, 200.0, dist);
    col = mix(col, atmospheric, atmosphere * 0.6);

    // Fog blend at far distance
    float fogFactor = smoothstep(120.0, 220.0, dist);
    col = mix(col, vec3(0.55, 0.7, 0.8), fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  
  // Simple noise for cloud shapes
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  
  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 uv = vUv;
    
    // Animated cloud movement
    uv += vec2(uTime * 0.002, uTime * 0.001);
    
    // Multiple cloud layers
    float clouds = fbm(uv * 3.0);
    clouds += fbm(uv * 6.0 + vec2(uTime * 0.003, 0.0)) * 0.5;
    clouds += fbm(uv * 12.0) * 0.25;
    
    // Shape clouds with soft edges
    float cloudMask = smoothstep(0.35, 0.55, clouds);
    
    // Cloud colors - white to light grey with subtle shadows
    vec3 cloudWhite = vec3(1.0, 0.98, 0.95);
    vec3 cloudGrey = vec3(0.75, 0.75, 0.8);
    vec3 cloudShadow = vec3(0.55, 0.55, 0.6);
    
    // Shadow on bottom of clouds
    float shadow = smoothstep(0.4, 0.6, uv.y);
    vec3 cloudColor = mix(cloudWhite, cloudGrey, shadow * 0.5);
    cloudColor = mix(cloudColor, cloudShadow, shadow * 0.3);
    
    // Sun highlight on top of clouds
    float sunHighlight = smoothstep(0.5, 0.3, uv.y) * 0.3;
    cloudColor += vec3(1.0, 0.95, 0.85) * sunHighlight;
    
    float alpha = cloudMask * 0.9;
    gl_FragColor = vec4(cloudColor, alpha);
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

  const sunUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const skyUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const gridUniforms = useMemo(
    () => ({
      uOffsetZ: { value: 0 },
      uTime: { value: 0 },
    }),
    []
  );
  const mountainUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const cloudUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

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
    // Update time uniforms
    if (sunUniforms) sunUniforms.uTime.value += delta;
    if (skyUniforms) skyUniforms.uTime.value += delta;
    if (gridUniforms) gridUniforms.uTime.value += delta;
    if (mountainUniforms) mountainUniforms.uTime.value += delta;
    if (cloudUniforms) cloudUniforms.uTime.value += delta;
  });

  return (
    <>
      {/* Realistic day sky background */}
      <color attach="background" args={['#3a7bd5']} />
      <fog attach="fog" args={['#7db9e8', 80, 300]} />

      {/* Lighting - realistic daylight */}
      <ambientLight intensity={0.6} color="#a8d0e6" />
      <directionalLight position={[20, 40, 15]} intensity={2.5} color="#fff8e7" />
      <directionalLight position={[-15, 25, -30]} intensity={1.2} color="#e8f4ff" />
      <hemisphereLight groundColor="#5a7a5a" skyColor="#87ceeb" intensity={0.8} />

      {/* Clouds layer - high up */}
      <mesh position={[0, 45, robotZ - 180]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-3}>
        <planeGeometry args={[600, 300]} />
        <shaderMaterial
          vertexShader={CLOUD_VERTEX}
          fragmentShader={CLOUD_FRAGMENT}
          uniforms={cloudUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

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

      {/* Realistic Sun on the horizon */}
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

      {/* Realistic Road Surface */}
      <mesh position={[0, 0, -110]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[280, 360, 1, 1]} />
        <shaderMaterial
          ref={gridMatRef}
          vertexShader={GRID_VERTEX}
          fragmentShader={GRID_FRAGMENT}
          uniforms={gridUniforms}
        />
      </mesh>

      {/* Green Mountains with atmospheric perspective */}
      <mesh position={[0, 0, -115]} geometry={mountainGeo} renderOrder={0}>
        <shaderMaterial
          vertexShader={MOUNTAIN_VERTEX}
          fragmentShader={MOUNTAIN_FRAGMENT}
          uniforms={mountainUniforms}
        />
      </mesh>

      {/* Instanced Center Road Dashes - yellow lines */}
      <instancedMesh ref={centerDashesRef} args={[undefined, undefined, dashCount]}>
        <boxGeometry args={[0.2, 0.04, 2.5]} />
        <meshBasicMaterial color="#e8d04a" transparent opacity={0.9} />
      </instancedMesh>

      {/* Road edge markers - subtle white posts */}
      <instancedMesh ref={pylonsRef} args={[undefined, undefined, pylonCount]}>
        <cylinderGeometry args={[0.12, 0.1, 1.2, 8]} />
        <meshStandardMaterial color="#e8e8e0" roughness={0.8} metalness={0.1} />
      </instancedMesh>

      {/* Trees along the road - green */}
      <instancedMesh ref={palmsRef} args={[undefined, undefined, palmCount]}>
        <coneGeometry args={[1.2, 5.5, 6]} />
        <meshStandardMaterial color="#2d5a2d" roughness={0.9} metalness={0.0} />
      </instancedMesh>

      {/* Subtle atmospheric dust particles */}
      {dustCount > 0 && (
        <points geometry={dustGeo}>
          <pointsMaterial
            color="#fff8e7"
            size={0.08}
            transparent
            opacity={0.3}
            depthWrite={false}
          />
        </points>
      )}
    </>
  );
}
