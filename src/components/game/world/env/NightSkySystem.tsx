'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GraphicsQuality } from '@/store/gameStore';
import { createSeededRandom, ENVIRONMENT_CONFIG } from './environmentConfig';

export interface NightSkyUniformState {
  moonDir: THREE.Vector3;
  moonSunDir: THREE.Vector3;
  moonOpacity: number;
  moonFraction: number;
  starOpacity: number;
  cloudDensity: number;
  cloudDarkness: number;
  fogHazeBlend: number;
}

interface NightSkySystemProps {
  quality: GraphicsQuality;
  reduceMotion: boolean;
  skyStateRef: React.MutableRefObject<NightSkyUniformState>;
}

const MOON_VERTEX = /* glsl */ `
  uniform sampler2D uMoonDisp;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    float elev = texture2D(uMoonDisp, uv).r - 0.5;
    vec3 displaced = position + normal * (elev * 0.14);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MOON_FRAGMENT = /* glsl */ `
  uniform sampler2D uMoonColor;
  uniform sampler2D uMoonNormal;
  uniform vec3 uMoonSunDir;
  uniform float uOpacity;
  uniform float uCloudDim;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    if (uOpacity <= 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Analytical spherical tangent-space basis (seam-free across equirectangular poles)
    vec3 upRef = abs(N.y) < 0.995 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, N));
    vec3 B = normalize(cross(N, T));

    vec3 mapN = texture2D(uMoonNormal, vUv).xyz * 2.0 - 1.0;
    mapN.xy *= 1.35;
    vec3 craterN = normalize(T * mapN.x + B * mapN.y + N * mapN.z);

    vec3 L = normalize(uMoonSunDir);
    float rawNdotL = dot(N, L);
    float craterNdotL = dot(craterN, L);

    // Combine macro sphere terminator with crisp crater relief near the terminator
    float macroLit = smoothstep(-0.04, 0.06, rawNdotL);
    float diff = max(craterNdotL, 0.0) * macroLit;

    // Slight Lommel-Seeliger lunar opposition/limb flatness characteristic of dusty regolith
    float ndotv = max(dot(N, V), 0.08);
    float regolith = diff / max(diff + ndotv * 0.65, 0.12);

    vec3 albedo = texture2D(uMoonColor, vUv).rgb;
    vec3 sunlit = albedo * vec3(1.02, 1.01, 0.98) * (regolith * 1.48);

    // Faint cool Earthshine on the unlit lunar hemisphere so dark side remains readable
    vec3 earthshine = albedo * vec3(0.11, 0.14, 0.21) * (0.35 + 0.15 * max(dot(N, V), 0.0));
    float limbGlow = pow(1.0 - ndotv, 3.0) * 0.08 * macroLit;

    vec3 finalCol = (sunlit + earthshine + vec3(0.85, 0.90, 1.0) * limbGlow) * uCloudDim;
    gl_FragColor = vec4(finalCol, uOpacity);
  }
`;

const HALO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uMoonFraction;

  void main() {
    vec2 p = vUv - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0 || uOpacity <= 0.01) discard;

    // Soft atmospheric corona halo around the moon
    float inner = exp(-d * 4.2) * 0.55;
    float outer = pow(max(0.0, 1.0 - d), 2.6) * 0.24;
    float halo = (inner + outer) * (0.4 + 0.6 * uMoonFraction);

    vec3 col = vec3(0.76, 0.85, 1.0) * 1.15;
    gl_FragColor = vec4(col, halo * uOpacity);
  }
`;

const STARS_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aBrightness;
  attribute float aPhase;
  attribute float aTwinkleSpeed;
  attribute vec3 aStarColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uStarOpacity;
  uniform float uCloudDim;
  uniform vec3 uMoonDir;
  uniform float uMoonGlow;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 dir = normalize(position);
    float twinkle = 0.72 + 0.28 * sin(uTime * aTwinkleSpeed + aPhase);

    // Dim stars near a bright moon due to lunar skyglow
    float moonAlignment = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonGlare = pow(moonAlignment, 14.0) * uMoonGlow * 0.82;
    float horizonFade = smoothstep(0.02, 0.22, dir.y);

    vColor = aStarColor;
    vAlpha = aBrightness * twinkle * uStarOpacity * uCloudDim * (1.0 - moonGlare) * horizonFade;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * uPixelRatio;
  }
`;

const STARS_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 5.2);
    gl_FragColor = vec4(vColor * (0.9 + core * 0.65), core * vAlpha);
  }
`;

const METEOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const METEOR_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uOpacity;
  void main() {
    if (uOpacity <= 0.01) discard;
    float along = smoothstep(0.0, 0.85, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
    float cross = exp(-pow((vUv.y - 0.5) * 4.5, 2.0));
    float head = smoothstep(0.75, 0.96, vUv.x) * cross;
    vec3 col = mix(vec3(0.68, 0.84, 1.0), vec3(1.4, 1.45, 1.55), head);
    gl_FragColor = vec4(col, along * cross * uOpacity);
  }
`;

export default function NightSkySystem({
  quality,
  reduceMotion,
  skyStateRef,
}: NightSkySystemProps) {
  const { camera } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const moonSphereRef = useRef<THREE.Mesh>(null);
  const haloMeshRef = useRef<THREE.Mesh>(null);
  const meteorMeshRef = useRef<THREE.Mesh>(null);

  const moonMatRef = useRef<THREE.ShaderMaterial>(null);
  const haloMatRef = useRef<THREE.ShaderMaterial>(null);
  const starsMatRef = useRef<THREE.ShaderMaterial>(null);
  const meteorMatRef = useRef<THREE.ShaderMaterial>(null);

  // Load NASA CGI Moon Kit textures + Sobel crater normal map
  const moonTextures = useMemo(() => {
    const loader = new THREE.TextureLoader();

    const colorTex = loader.load('/textures/moon/lroc_color_poles_1k.jpg');
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.wrapS = THREE.RepeatWrapping;
    colorTex.wrapT = THREE.ClampToEdgeWrapping;
    colorTex.anisotropy = 4;

    const dispTex = loader.load('/textures/moon/ldem_3_8bit.jpg');
    dispTex.colorSpace = THREE.NoColorSpace;
    dispTex.wrapS = THREE.RepeatWrapping;
    dispTex.wrapT = THREE.ClampToEdgeWrapping;

    const normTex = loader.load('/textures/moon/moon_normal_1k.png');
    normTex.colorSpace = THREE.NoColorSpace;
    normTex.wrapS = THREE.RepeatWrapping;
    normTex.wrapT = THREE.ClampToEdgeWrapping;
    normTex.anisotropy = 4;

    return {
      colorTex,
      dispTex,
      normTex,
      dispose: () => {
        colorTex.dispose();
        dispTex.dispose();
        normTex.dispose();
      },
    };
  }, []);

  // Build GPU Point Starfield + Milky Way Band
  const starGeometry = useMemo(() => {
    const totalStars = quality === 'low' ? 1600 : 4000;
    const milkyWayCount = Math.floor(totalStars * 0.44);
    const fieldCount = totalStars - milkyWayCount;
    const rng = createSeededRandom(ENVIRONMENT_CONFIG.seed + 7771);

    const positions = new Float32Array(totalStars * 3);
    const sizes = new Float32Array(totalStars);
    const brightness = new Float32Array(totalStars);
    const phases = new Float32Array(totalStars);
    const speeds = new Float32Array(totalStars);
    const colors = new Float32Array(totalStars * 3);

    // Galactic plane basis for the Milky Way band (tilted gracefully across the road sky)
    const galNormal = new THREE.Vector3(0.58, 0.36, 0.73).normalize();
    const galU = new THREE.Vector3(0, 1, 0).cross(galNormal).normalize();
    const galV = galNormal.clone().cross(galU).normalize();

    const palette = [
      new THREE.Color('#9bb8ff'), // O/B blue-white
      new THREE.Color('#cad8ff'), // B/A crisp white-blue
      new THREE.Color('#f8f7ff'), // A/F pure white
      new THREE.Color('#fff2d6'), // G warm solar
      new THREE.Color('#ffd09b'), // K pale orange
    ];

    const skyRadius = 268;
    const dir = new THREE.Vector3();

    for (let i = 0; i < totalStars; i++) {
      const isMilkyWay = i >= fieldCount;
      if (!isMilkyWay) {
        const theta = rng() * Math.PI * 2;
        const u = rng() * 1.08 - 0.04; // Mostly upper hemisphere down to horizon
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        dir.set(Math.cos(theta) * s, u, Math.sin(theta) * s).normalize();

        const magRoll = Math.pow(rng(), 2.8);
        sizes[i] = 1.4 + magRoll * 3.4;
        brightness[i] = 0.25 + Math.pow(rng(), 1.6) * 0.75;
      } else {
        // Cluster around galactic equator with Gaussian-like latitude spread
        const lon = rng() * Math.PI * 2;
        const latSpread = ((rng() + rng() + rng()) / 3 - 0.5) * 0.42;
        dir
          .set(0, 0, 0)
          .addScaledVector(galU, Math.cos(lon))
          .addScaledVector(galV, Math.sin(lon))
          .addScaledVector(galNormal, latSpread)
          .normalize();
        if (dir.y < -0.05) dir.y = Math.abs(dir.y);

        sizes[i] = 1.0 + Math.pow(rng(), 2.2) * 1.9;
        brightness[i] = 0.14 + rng() * 0.42;
      }

      positions[i * 3] = dir.x * skyRadius;
      positions[i * 3 + 1] = dir.y * skyRadius;
      positions[i * 3 + 2] = dir.z * skyRadius;

      phases[i] = rng() * Math.PI * 2;
      speeds[i] = 1.1 + rng() * 2.6;

      const c = palette[Math.floor(rng() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aBrightness', new THREE.BufferAttribute(brightness, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aTwinkleSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aStarColor', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [quality]);

  useEffect(() => {
    return () => {
      moonTextures.dispose();
      starGeometry.dispose();
    };
  }, [moonTextures, starGeometry]);

  const moonUniforms = useMemo(
    () => ({
      uMoonColor: { value: moonTextures.colorTex },
      uMoonDisp: { value: moonTextures.dispTex },
      uMoonNormal: { value: moonTextures.normTex },
      uMoonSunDir: { value: new THREE.Vector3(-1, 0.2, 0.4).normalize() },
      uOpacity: { value: 0 },
      uCloudDim: { value: 1 },
    }),
    [moonTextures]
  );

  const haloUniforms = useMemo(
    () => ({
      uOpacity: { value: 0 },
      uMoonFraction: { value: 0.8 },
    }),
    []
  );

  const starsUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1 },
      uStarOpacity: { value: 0 },
      uCloudDim: { value: 1 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonGlow: { value: 0 },
    }),
    []
  );

  const meteorUniforms = useMemo(
    () => ({
      uOpacity: { value: 0 },
    }),
    []
  );

  const meteorStateRef = useRef({
    active: false,
    progress: 0,
    cooldown: 6.5,
    startDir: new THREE.Vector3(),
    endDir: new THREE.Vector3(),
  });

  // Real angular radius of the Moon (~0.26 deg) scaled by ~3x for dramatic presence
  const moonDistance = ENVIRONMENT_CONFIG.moon.distance;
  const moonRadius =
    moonDistance *
    Math.tan(THREE.MathUtils.degToRad(0.265)) *
    ENVIRONMENT_CONFIG.moon.scaleMultiplier;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const st = skyStateRef.current;

    // Anchor sky stars & moon around camera.position so they stay at infinity (never grow closer as robot walks)
    if (rootRef.current) {
      rootRef.current.position.copy(camera.position);
    }

    const cloudOpaqueDim = THREE.MathUtils.clamp(
      1.0 - st.cloudDensity * 0.72 - st.fogHazeBlend * 0.65,
      0.08,
      1.0
    );

    if (moonGroupRef.current) {
      moonGroupRef.current.position.copy(st.moonDir).multiplyScalar(moonDistance);
    }
    if (moonSphereRef.current) {
      // Face the near side of NASA LROC texture toward the Earth/camera
      moonSphereRef.current.lookAt(camera.position);
      moonSphereRef.current.rotateY(-Math.PI / 2);
    }
    if (haloMeshRef.current) {
      haloMeshRef.current.lookAt(camera.position);
    }

    if (moonMatRef.current) {
      const u = moonMatRef.current.uniforms;
      u.uMoonSunDir.value.copy(st.moonSunDir);
      u.uOpacity.value = st.moonOpacity;
      u.uCloudDim.value = cloudOpaqueDim;
    }

    if (haloMatRef.current) {
      const u = haloMatRef.current.uniforms;
      u.uOpacity.value = st.moonOpacity * cloudOpaqueDim * (1 - st.cloudDarkness * 0.7);
      u.uMoonFraction.value = st.moonFraction;
    }

    if (starsMatRef.current) {
      const u = starsMatRef.current.uniforms;
      u.uTime.value += reduceMotion ? 0 : dt;
      u.uStarOpacity.value = st.starOpacity;
      // Hide stars behind dense cloud cover / overcast / fog
      u.uCloudDim.value = THREE.MathUtils.clamp(
        (1.0 - st.cloudDensity * 0.96) * (1.0 - st.fogHazeBlend * 0.95),
        0.0,
        1.0
      );
      u.uMoonDir.value.copy(st.moonDir);
      u.uMoonGlow.value = st.moonOpacity * st.moonFraction;
    }

    // Occasional shooting star across upper night sky
    const ms = meteorStateRef.current;
    if (meteorMeshRef.current && meteorMatRef.current) {
      const canShowMeteor = !reduceMotion && st.starOpacity > 0.28 && st.cloudDensity < 0.65;
      if (!canShowMeteor) {
        ms.active = false;
        meteorMatRef.current.uniforms.uOpacity.value = 0;
      } else if (!ms.active) {
        ms.cooldown -= dt;
        meteorMatRef.current.uniforms.uOpacity.value = 0;
        if (ms.cooldown <= 0) {
          ms.active = true;
          ms.progress = 0;
          ms.cooldown = 8 + Math.random() * 10;
          const sx = (Math.random() - 0.5) * 0.9;
          const sy = 0.28 + Math.random() * 0.34;
          const dx = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.16);
          const dy = -(0.14 + Math.random() * 0.1);
          ms.startDir.set(sx, sy, -0.88).normalize();
          ms.endDir.set(sx + dx, sy + dy, -0.88).normalize();
        }
      } else {
        ms.progress += dt * 1.45;
        if (ms.progress >= 1) {
          ms.active = false;
          meteorMatRef.current.uniforms.uOpacity.value = 0;
        } else {
          const curDir = ms.startDir.clone().lerp(ms.endDir, ms.progress).normalize();
          const prevDir = ms.startDir
            .clone()
            .lerp(ms.endDir, Math.max(0, ms.progress - 0.08))
            .normalize();
          const rMeteor = 258;
          meteorMeshRef.current.position.copy(curDir).multiplyScalar(rMeteor);
          meteorMeshRef.current.lookAt(camera.position);

          const screenVel = curDir.clone().sub(prevDir);
          const angle = Math.atan2(screenVel.y, screenVel.x);
          meteorMeshRef.current.rotateZ(angle);

          const fade = Math.sin(ms.progress * Math.PI);
          meteorMatRef.current.uniforms.uOpacity.value = fade * st.starOpacity * 0.95;
        }
      }
    }
  });

  const sphereSegs = 128;

  return (
    <group ref={rootRef}>
      {/* GPU Starfield + Milky Way Band */}
      <points geometry={starGeometry} renderOrder={-4} frustumCulled={false}>
        <shaderMaterial
          ref={starsMatRef}
          vertexShader={STARS_VERTEX}
          fragmentShader={STARS_FRAGMENT}
          uniforms={starsUniforms}
          transparent
          depthWrite={false}
          depthTest
          blending={THREE.AdditiveBlending}
          fog={false}
        />
      </points>

      {/* Occasional Shooting Star */}
      <mesh ref={meteorMeshRef} renderOrder={-3} frustumCulled={false}>
        <planeGeometry args={[18, 0.75]} />
        <shaderMaterial
          ref={meteorMatRef}
          vertexShader={METEOR_VERTEX}
          fragmentShader={METEOR_FRAGMENT}
          uniforms={meteorUniforms}
          transparent
          depthWrite={false}
          depthTest
          blending={THREE.AdditiveBlending}
          fog={false}
        />
      </mesh>

      {/* High-Poly NASA CGI Moon (128x128 segments) + Soft Halo */}
      <group ref={moonGroupRef}>
        <mesh ref={haloMeshRef} renderOrder={-2}>
          <planeGeometry args={[moonRadius * 5.6, moonRadius * 5.6]} />
          <shaderMaterial
            ref={haloMatRef}
            vertexShader={HALO_VERTEX}
            fragmentShader={HALO_FRAGMENT}
            uniforms={haloUniforms}
            transparent
            depthWrite={false}
            depthTest
            blending={THREE.AdditiveBlending}
            fog={false}
          />
        </mesh>

        <mesh ref={moonSphereRef} renderOrder={-2}>
          <sphereGeometry args={[moonRadius, sphereSegs, sphereSegs]} />
          <shaderMaterial
            ref={moonMatRef}
            vertexShader={MOON_VERTEX}
            fragmentShader={MOON_FRAGMENT}
            uniforms={moonUniforms}
            transparent
            depthWrite={false}
            depthTest
            fog={false}
          />
        </mesh>
      </group>
    </group>
  );
}
