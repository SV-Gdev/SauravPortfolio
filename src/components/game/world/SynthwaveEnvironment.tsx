'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GraphicsQuality, useGameStore } from '@/store/gameStore';
import { ENVIRONMENT_CONFIG, getRoadCenterX, QUALITY_PRESETS } from './env/environmentConfig';
import { computeIndiaAstronomyState } from './env/astronomyCycle';
import {
  createDefaultClearWeather,
  fetchOpenMeteoWeather,
  getDeveloperWeatherOverride,
  createWeatherOverrideSnapshot,
  LiveWeatherSnapshot,
  readCachedWeather,
  snapshotToAtmosphereTarget,
  WeatherAtmosphereParams,
} from './env/liveWeather';
import JungleVegetation from './env/JungleVegetation';
import NightSkySystem, { NightSkyUniformState } from './env/NightSkySystem';
import { createRoadMudMaterial } from './env/roadMudShader';
import { createTriplanarTerrainMaterial } from './env/triplanarTerrain';

interface SynthwaveEnvironmentProps {
  robotZ: number;
  isRunning: boolean;
  quality: GraphicsQuality;
  reduceMotion: boolean;
}

const SKY_VERTEX = /* glsl */ `
  varying vec3 vLocalDir;
  void main() {
    vLocalDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  varying vec3 vLocalDir;
  uniform float uTime;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunDimming;
  uniform float uStarOpacity;
  uniform float uHazeMix;
  uniform vec3 uHazeColor;

  float mwHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float mwNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mwHash(i), mwHash(i + vec2(1.0, 0.0)), f.x),
               mix(mwHash(i + vec2(0.0, 1.0)), mwHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec3 dir = normalize(vLocalDir);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 col = h < 0.28
      ? mix(uHorizon, uMid, smoothstep(0.0, 0.28, h))
      : mix(uMid, uZenith, smoothstep(0.28, 0.92, h));

    // Solar atmospheric Mie scatter glow around sun vector
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float scatter = pow(sunDot, 7.0) * 0.42 + pow(sunDot, 36.0) * 0.55;
    float sunVisible = smoothstep(-0.14, 0.08, uSunDir.y);
    col += uSunColor * scatter * uSunDimming * sunVisible;

    // Subtle Milky Way galactic band soft dust glow aligned with NightSkySystem stars
    if (uStarOpacity > 0.01 && h > 0.02) {
      vec3 galNormal = normalize(vec3(0.58, 0.36, 0.73));
      float galLat = abs(dot(dir, galNormal));
      float band = exp(-galLat * galLat * 26.0);
      float rift = mwNoise(dir.xz * 7.5 + dir.xy * 4.5);
      float dustRift = smoothstep(0.28, 0.78, rift);
      float horizonFade = smoothstep(0.02, 0.24, h);
      col += vec3(0.11, 0.14, 0.23) * band * (0.45 + 0.55 * dustRift) * uStarOpacity * horizonFade;
    }

    // Overcast / fog / rain atmospheric veil
    col = mix(col, uHazeColor, uHazeMix * (0.45 + 0.55 * (1.0 - h)));

    gl_FragColor = vec4(col, 1.0);
  }
`;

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
  uniform vec3 uSunColor;
  uniform float uOpacity;
  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);
    if (dist > 0.5 || uOpacity <= 0.01) discard;

    float disc = smoothstep(0.145, 0.115, dist);
    float innerHalo = smoothstep(0.34, 0.08, dist);
    float outerHalo = smoothstep(0.5, 0.06, dist);

    float pulse = 1.0 + 0.015 * sin(uTime * 1.1);
    vec3 discCol = mix(uSunColor, vec3(1.0, 0.98, 0.9), 0.55) * 1.55 * pulse;
    vec3 innerCol = uSunColor * 0.95;
    vec3 outerCol = uSunColor * 0.4;

    vec3 col = mix(outerCol, innerCol, innerHalo);
    col = mix(col, discCol, disc);

    float alpha = clamp(disc + innerHalo * 0.58 + outerHalo * 0.28, 0.0, 1.0) * uOpacity;
    gl_FragColor = vec4(col, alpha);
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
  uniform float uCloudDensity;
  uniform float uCloudDarkness;
  uniform vec3 uSunColor;
  uniform float uNightFactor;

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
    vec2 uv = vUv + vec2(uTime * 0.0022, uTime * 0.0009);

    float clouds = fbm(uv * 3.0);
    clouds += fbm(uv * 6.0 + vec2(uTime * 0.0025, 0.0)) * 0.5;
    clouds += fbm(uv * 12.0) * 0.25;

    float thresholdLow = mix(0.64, 0.24, uCloudDensity);
    float thresholdHigh = mix(0.84, 0.48, uCloudDensity);
    float cloudMask = smoothstep(thresholdLow, thresholdHigh, clouds);

    vec3 dayLit = mix(vec3(0.98, 0.96, 0.94), uSunColor, 0.42);
    vec3 nightLit = vec3(0.24, 0.30, 0.44);
    vec3 cloudLit = mix(dayLit, nightLit, uNightFactor);

    vec3 stormTone = mix(vec3(0.55, 0.58, 0.64), vec3(0.16, 0.19, 0.25), uNightFactor);
    cloudLit = mix(cloudLit, stormTone, uCloudDarkness);

    vec3 cloudShadow = mix(vec3(0.32, 0.34, 0.42), vec3(0.10, 0.12, 0.18), max(uCloudDarkness, uNightFactor));
    float shadow = smoothstep(0.32, 0.68, vUv.y);
    vec3 cloudColor = mix(cloudLit, cloudShadow, shadow * 0.65);

    float edgeFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float alpha = cloudMask * mix(0.45, 0.94, uCloudDensity) * edgeFade;
    gl_FragColor = vec4(cloudColor, alpha);
  }
`;

export default function SynthwaveEnvironment({
  robotZ,
  isRunning,
  quality,
  reduceMotion,
}: SynthwaveEnvironmentProps) {
  const { gl, scene } = useThree();
  const glRef = useRef(gl);
  const sceneRef = useRef(scene);
  useEffect(() => {
    glRef.current = gl;
    sceneRef.current = scene;
  }, [gl, scene]);
  const preset = QUALITY_PRESETS[quality];

  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const sunTargetRef = useRef<THREE.Object3D>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const bgColorRef = useRef<THREE.Color>(null);
  const lightningLightRef = useRef<THREE.DirectionalLight>(null);

  const skyDomeRef = useRef<THREE.Mesh>(null);
  const sunMeshRef = useRef<THREE.Mesh>(null);
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const sunMatRef = useRef<THREE.ShaderMaterial>(null);
  const cloudMatRef = useRef<THREE.ShaderMaterial>(null);

  const nightSkyStateRef = useRef<NightSkyUniformState>({
    moonDir: new THREE.Vector3(0.28, 0.31, -0.91).normalize(),
    moonSunDir: new THREE.Vector3(-0.7, 0.2, 0.6).normalize(),
    moonOpacity: 0,
    moonFraction: 0.8,
    starOpacity: 0,
    cloudDensity: 0.2,
    cloudDarkness: 0,
    fogHazeBlend: 0,
  });

  const rainMeshRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const lampBulbsRef = useRef<THREE.InstancedMesh>(null);
  const lampPostsRef = useRef<THREE.InstancedMesh>(null);
  const lampLight0Ref = useRef<THREE.PointLight>(null);
  const lampLight1Ref = useRef<THREE.PointLight>(null);

  // Live weather state + smoothed atmospheric interpolation
  const weatherSnapRef = useRef<LiveWeatherSnapshot>(createDefaultClearWeather(false));
  const weatherTargetRef = useRef<WeatherAtmosphereParams>(
    snapshotToAtmosphereTarget(createDefaultClearWeather(false))
  );
  const weatherCurrentRef = useRef<WeatherAtmosphereParams>(
    snapshotToAtmosphereTarget(createDefaultClearWeather(false))
  );
  const lightningTimerRef = useRef({ nextFlash: 4.5, flashIntensity: 0 });
  const lastHudSyncRef = useRef(0);

  // Fetch & refresh Open-Meteo weather every 15 minutes (or immediately apply ?weather= override)
  useEffect(() => {
    let active = true;

    const override = getDeveloperWeatherOverride();
    if (override) {
      const snap = createWeatherOverrideSnapshot(override);
      weatherSnapRef.current = snap;
      weatherTargetRef.current = snapshotToAtmosphereTarget(snap);
      weatherCurrentRef.current = snapshotToAtmosphereTarget(snap);
      return;
    }

    const cached = readCachedWeather();
    if (cached) {
      weatherSnapRef.current = cached;
      weatherTargetRef.current = snapshotToAtmosphereTarget(cached);
      weatherCurrentRef.current = snapshotToAtmosphereTarget(cached);
    }

    const refresh = async () => {
      const snap = await fetchOpenMeteoWeather();
      if (!active) return;
      weatherSnapRef.current = snap;
      weatherTargetRef.current = snapshotToAtmosphereTarget(snap);
    };

    void refresh();
    const timer = window.setInterval(refresh, ENVIRONMENT_CONFIG.weather.refreshIntervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const skyUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#1d3769') },
      uMid: { value: new THREE.Color('#7d5b72') },
      uHorizon: { value: new THREE.Color('#f2a463') },
      uSunDir: { value: ENVIRONMENT_CONFIG.sun.direction.clone() },
      uSunColor: { value: new THREE.Color('#ffbe7a') },
      uSunDimming: { value: 1.0 },
      uStarOpacity: { value: 0.0 },
      uHazeMix: { value: 0.0 },
      uHazeColor: { value: new THREE.Color('#8b949e') },
    }),
    []
  );

  const sunUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSunColor: { value: new THREE.Color('#ffbe7a') },
      uOpacity: { value: 1.0 },
    }),
    []
  );

  const cloudUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCloudDensity: { value: 0.2 },
      uCloudDarkness: { value: 0.0 },
      uSunColor: { value: new THREE.Color('#ffbe7a') },
      uNightFactor: { value: 0.0 },
    }),
    []
  );

  // Step 4: Unified PBR road + POM wet-mud tyre-rut shoulders + leafy jungle floor
  const roadMud = useMemo(() => createRoadMudMaterial(), []);
  const roadUniformsRef = useRef(roadMud.uniforms);

  // Step 5: World-space triplanar PBR mountain material
  const mountainTriplanar = useMemo(
    () =>
      createTriplanarTerrainMaterial({
        scale: 0.12,
        mossBias: 0.04,
        rockTint: '#d8cfc6',
        mossTint: '#9dbd72',
      }),
    []
  );

  useEffect(() => {
    roadUniformsRef.current = roadMud.uniforms;
  }, [roadMud]);

  useEffect(() => {
    const u = roadUniformsRef.current;
    u.uParallaxMinSteps.value = preset.parallaxStepsMin;
    u.uParallaxMaxSteps.value = preset.parallaxStepsMax;
    u.uRutDepth.value = ENVIRONMENT_CONFIG.rutDepth;
  }, [preset.parallaxStepsMin, preset.parallaxStepsMax]);

  // Mountain ridge geometry flanking left and right sides of the highway
  const mountainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(240, 260, 72, 78);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const absX = Math.abs(x);
      if (absX > 16) {
        const distOut = absX - 16;
        const ramp = Math.min(1, distOut / 14);
        const ridge = distOut * 0.28;
        const n1 = Math.abs(Math.sin(x * 0.12 + z * 0.07)) * 13;
        const n2 = Math.abs(Math.cos(x * 0.24 - z * 0.11)) * 6.5;
        const n3 = Math.sin(x * 0.05 - z * 0.04) * 3.5;
        const height = Math.min(34, (ridge + n1 + n2 + n3) * ramp);
        pos.setY(i, height - 0.5);
      } else {
        pos.setY(i, -0.6);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const dustCount = preset.dustCount;
  const dustGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = Math.max(dustCount, 1);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = ((Math.sin(i * 91.7) * 43758.5) % 1) * 18;
      positions[i * 3 + 1] = 0.6 + Math.abs((Math.cos(i * 31.3) * 12345.6) % 1) * 6;
      positions[i * 3 + 2] = -Math.abs((Math.sin(i * 19.1) * 98765.4) % 1) * 205;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [dustCount]);

  // Rain drop particle bank (kept in ref for React compiler immutability safety)
  const rainCount = quality === 'low' ? 220 : 620;
  const rainDropsRef = useRef<{ x: number; y: number; z: number; speed: number; len: number }[]>([]);
  useEffect(() => {
    const arr: { x: number; y: number; z: number; speed: number; len: number }[] = [];
    for (let i = 0; i < rainCount; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 19341.12) % 1 + 1) % 1;
      const rz = ((Math.cos(i * 41.71) * 28491.3) % 1 + 1) % 1;
      arr.push({
        x: (rx - 0.5) * 32,
        y: ry * 16,
        z: -rz * 34 + 8,
        speed: 17 + (i % 7) * 1.4,
        len: 0.48 + (i % 5) * 0.08,
      });
    }
    rainDropsRef.current = arr;
  }, [rainCount]);

  // Warm roadside lantern bollards along the road shoulders (glow softly after dark)
  const lampPositions = useMemo(() => {
    const list: [number, number][] = [];
    for (let z = 6; z >= -196; z -= 22) {
      const cx = getRoadCenterX(z);
      list.push([cx - 5.15, z]);
      list.push([cx + 5.15, z - 11]);
    }
    return list;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (lampPostsRef.current && lampBulbsRef.current) {
      lampPositions.forEach(([lx, lz], i) => {
        dummy.position.set(lx, 0.52, lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostsRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lx, 1.12, lz);
        dummy.updateMatrix();
        lampBulbsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampPostsRef.current.instanceMatrix.needsUpdate = true;
      lampBulbsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [lampPositions]);

  useEffect(() => {
    return () => {
      mountainGeo.dispose();
      dustGeo.dispose();
      roadMud.dispose();
      mountainTriplanar.dispose();
    };
  }, [mountainGeo, dustGeo, roadMud, mountainTriplanar]);

  const rainDummy = useMemo(() => new THREE.Object3D(), []);
  const tmpFogColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    // 1. Evaluate real-time India (Asia/Kolkata) SunCalc astronomy
    const astro = computeIndiaAstronomyState();

    // 2. Smoothly fade current weather atmosphere toward live Open-Meteo target
    const curW = weatherCurrentRef.current;
    const tgtW = weatherTargetRef.current;
    const blendAlpha = 1 - Math.exp(-dt * 1.1);
    curW.cloudDensity = THREE.MathUtils.lerp(curW.cloudDensity, tgtW.cloudDensity, blendAlpha);
    curW.cloudDarkness = THREE.MathUtils.lerp(curW.cloudDarkness, tgtW.cloudDarkness, blendAlpha);
    curW.sunDimming = THREE.MathUtils.lerp(curW.sunDimming, tgtW.sunDimming, blendAlpha);
    curW.fogDensityMultiplier = THREE.MathUtils.lerp(
      curW.fogDensityMultiplier,
      tgtW.fogDensityMultiplier,
      blendAlpha
    );
    curW.fogHazeColor.lerp(tgtW.fogHazeColor, blendAlpha);
    curW.fogHazeBlend = THREE.MathUtils.lerp(curW.fogHazeBlend, tgtW.fogHazeBlend, blendAlpha);
    curW.rainIntensity = THREE.MathUtils.lerp(curW.rainIntensity, tgtW.rainIntensity, blendAlpha);
    curW.thunderIntensity = THREE.MathUtils.lerp(curW.thunderIntensity, tgtW.thunderIntensity, blendAlpha);
    curW.roadWetness = THREE.MathUtils.lerp(curW.roadWetness, tgtW.roadWetness, blendAlpha);
    curW.puddleLevel = THREE.MathUtils.lerp(curW.puddleLevel, tgtW.puddleLevel, blendAlpha);
    curW.windStrength = THREE.MathUtils.lerp(curW.windStrength, tgtW.windStrength, blendAlpha);
    curW.windDirectionVec.lerp(tgtW.windDirectionVec, blendAlpha).normalize();

    // 3. Thunderstorm distant lightning flashes
    if (curW.thunderIntensity > 0.25 && !reduceMotion) {
      lightningTimerRef.current.nextFlash -= dt;
      if (lightningTimerRef.current.nextFlash <= 0) {
        lightningTimerRef.current.flashIntensity = 4.2;
        lightningTimerRef.current.nextFlash = 4.0 + ((Math.sin(performance.now() * 0.01) * 0.5 + 0.5) * 6.5);
      }
      lightningTimerRef.current.flashIntensity = Math.max(
        0,
        lightningTimerRef.current.flashIntensity - dt * 16.0
      );
    } else {
      lightningTimerRef.current.flashIntensity = 0;
    }

    if (lightningLightRef.current) {
      lightningLightRef.current.intensity = lightningTimerRef.current.flashIntensity;
    }

    // 4. Update sky dome, sun disc, NightSkySystem (moon + stars + shooting star) & cloud uniforms
    if (skyDomeRef.current) {
      skyDomeRef.current.position.copy(state.camera.position);
    }

    const nightFactor = THREE.MathUtils.clamp(-astro.sunAltitudeDeg / 10, 0, 1);

    nightSkyStateRef.current.moonDir.copy(astro.moonDirection);
    nightSkyStateRef.current.moonSunDir.copy(astro.moonSunDirection);
    nightSkyStateRef.current.moonOpacity = astro.moonVisibility;
    nightSkyStateRef.current.moonFraction = astro.moonFraction;
    nightSkyStateRef.current.starOpacity = astro.starOpacity;
    nightSkyStateRef.current.cloudDensity = curW.cloudDensity;
    nightSkyStateRef.current.cloudDarkness = curW.cloudDarkness;
    nightSkyStateRef.current.fogHazeBlend = curW.fogHazeBlend;

    if (skyMatRef.current) {
      const u = skyMatRef.current.uniforms;
      u.uTime.value += dt;
      u.uZenith.value.copy(astro.skyZenith);
      u.uMid.value.copy(astro.skyMid);
      u.uHorizon.value.copy(astro.skyHorizon);
      u.uSunDir.value.copy(astro.sunDirection);
      u.uSunColor.value.copy(astro.sunColor);
      u.uSunDimming.value = curW.sunDimming;
      u.uStarOpacity.value = astro.starOpacity * (1 - curW.cloudDensity * 0.85);
      u.uHazeMix.value = curW.fogHazeBlend;
      u.uHazeColor.value.copy(curW.fogHazeColor).multiplyScalar(THREE.MathUtils.lerp(1.0, 0.35, nightFactor));
    }

    if (sunMeshRef.current && sunMatRef.current) {
      const sunDist = 230;
      sunMeshRef.current.position.set(
        state.camera.position.x + astro.sunDirection.x * sunDist,
        state.camera.position.y + astro.sunDirection.y * sunDist,
        state.camera.position.z + astro.sunDirection.z * sunDist
      );
      sunMeshRef.current.lookAt(state.camera.position);
      sunMatRef.current.uniforms.uTime.value += dt;
      sunMatRef.current.uniforms.uSunColor.value.copy(astro.sunColor);
      const sunHorizonFade = THREE.MathUtils.smoothstep(astro.sunAltitudeDeg, -6, 3);
      sunMatRef.current.uniforms.uOpacity.value =
        sunHorizonFade * curW.sunDimming * (1 - curW.fogHazeBlend * 0.75);
    }

    if (cloudMatRef.current) {
      const u = cloudMatRef.current.uniforms;
      u.uTime.value += dt;
      u.uCloudDensity.value = curW.cloudDensity;
      u.uCloudDarkness.value = curW.cloudDarkness;
      u.uSunColor.value.copy(astro.sunColor);
      u.uNightFactor.value = nightFactor;
    }

    // 5. Update directional shadow light, ambient, hemisphere, fog & toneMappingExposure
    const weatherFogCol = curW.fogHazeColor
      .clone()
      .multiplyScalar(THREE.MathUtils.lerp(1.0, 0.34, nightFactor));
    tmpFogColor.copy(astro.fogColor).lerp(weatherFogCol, curW.fogHazeBlend);

    if (bgColorRef.current) bgColorRef.current.copy(tmpFogColor);
    if (sceneRef.current.background instanceof THREE.Color) {
      sceneRef.current.background.copy(tmpFogColor);
    }
    if (fogRef.current) {
      fogRef.current.color.copy(tmpFogColor);
      fogRef.current.near = astro.fogNear * curW.fogDensityMultiplier;
      fogRef.current.far = Math.max(70, astro.fogFar * curW.fogDensityMultiplier);
    }

    if (ambientLightRef.current) {
      ambientLightRef.current.color.copy(astro.ambientColor).lerp(weatherFogCol, curW.fogHazeBlend * 0.45);
      ambientLightRef.current.intensity = astro.ambientIntensity * (1 + curW.fogHazeBlend * 0.25);
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(astro.hemiSkyColor).lerp(weatherFogCol, curW.fogHazeBlend * 0.5);
      hemiLightRef.current.groundColor.copy(astro.hemiGroundColor);
      hemiLightRef.current.intensity = astro.hemiIntensity * THREE.MathUtils.lerp(1.0, 0.72, curW.cloudDarkness);
    }

    if (sunLightRef.current && sunTargetRef.current) {
      const lDir = astro.shadowLightDir;
      const focusZ = robotZ - 18;
      sunLightRef.current.position.set(
        lDir.x * 75,
        lDir.y * 75,
        focusZ + lDir.z * 75
      );
      sunTargetRef.current.position.set(0, 0, focusZ);
      sunTargetRef.current.updateMatrixWorld();
      sunLightRef.current.target = sunTargetRef.current;

      sunLightRef.current.color.copy(astro.shadowLightColor);
      const dayDim = astro.sunAltitudeDeg > -2.5 ? curW.sunDimming : THREE.MathUtils.lerp(1.0, 0.45, curW.cloudDensity);
      sunLightRef.current.intensity = astro.shadowLightIntensity * dayDim;
    }

    glRef.current.toneMappingExposure =
      astro.exposure * THREE.MathUtils.lerp(1.0, 0.92, curW.cloudDarkness);

    // 6. Drive road wetness, mud rut puddles, and sun direction for POM self-shadowing
    roadUniformsRef.current.uRainWetness.value = curW.roadWetness;
    roadUniformsRef.current.uPuddleLevel.value = curW.puddleLevel;
    roadUniformsRef.current.uSunDir.value.copy(astro.shadowLightDir);

    // 7. Warm roadside lantern glow + player-following pools of warm light at night
    if (lampBulbMatRef.current) {
      lampBulbMatRef.current.emissiveIntensity = astro.nightGlowFactor * 2.4;
    }
    const lampNear = lampPositions.find(([, lz]) => lz <= robotZ + 8 && lz >= robotZ - 24) ?? lampPositions[0];
    const lampNext = lampPositions.find(([, lz]) => lz < (lampNear?.[1] ?? robotZ) - 4) ?? lampPositions[1];
    if (lampLight0Ref.current && lampNear) {
      lampLight0Ref.current.position.set(lampNear[0], 1.45, lampNear[1]);
      lampLight0Ref.current.intensity = astro.nightGlowFactor * 3.8;
    }
    if (lampLight1Ref.current && lampNext) {
      lampLight1Ref.current.position.set(lampNext[0], 1.45, lampNext[1]);
      lampLight1Ref.current.intensity = astro.nightGlowFactor * 3.8;
    }

    // 8. Animate instanced rain streaks when raining
    if (rainMeshRef.current) {
      const drops = rainDropsRef.current;
      if (curW.rainIntensity > 0.03 && drops.length > 0) {
        const activeCount = Math.min(drops.length, Math.round(rainCount * curW.rainIntensity));
        const windTiltX = curW.windDirectionVec.x * curW.windStrength * 0.22;
        const windTiltZ = curW.windDirectionVec.y * curW.windStrength * 0.22;
        for (let i = 0; i < activeCount; i++) {
          const drop = drops[i];
          drop.y -= drop.speed * dt;
          drop.x += windTiltX * drop.speed * dt * 0.3;
          if (drop.y < 0) {
            drop.y = 14 + (i % 4);
            drop.x = ((((Math.sin(i * 12.9898 + performance.now() * 0.001) * 43758.5) % 1) + 1) % 1 - 0.5) * 32;
          }
          rainDummy.position.set(drop.x, drop.y, robotZ + drop.z);
          rainDummy.rotation.set(windTiltZ, 0, -windTiltX);
          rainDummy.scale.set(1, drop.len, 1);
          rainDummy.updateMatrix();
          rainMeshRef.current.setMatrixAt(i, rainDummy.matrix);
        }
        rainMeshRef.current.count = activeCount;
        rainMeshRef.current.instanceMatrix.needsUpdate = true;
      } else {
        rainMeshRef.current.count = 0;
      }
    }

    // 9. Throttled sync of time/weather/wind/nightGlow to Zustand HUD & vegetation/robot
    const nowMs = performance.now();
    if (nowMs - lastHudSyncRef.current > 250) {
      lastHudSyncRef.current = nowMs;
      useGameStore.getState().setAtmosphereHud({
        hudCity: ENVIRONMENT_CONFIG.location.city.toUpperCase(),
        hudTimeIst: astro.istTimeLabel,
        hudWeatherLabel: weatherSnapRef.current.label,
        nightGlowFactor: astro.nightGlowFactor,
        liveWindStrength: curW.windStrength,
        liveWindDir: [curW.windDirectionVec.x, curW.windDirectionVec.y],
        rainIntensity: curW.rainIntensity,
      });
    }

    void isRunning;
  });

  return (
    <>
      <color ref={bgColorRef} attach="background" args={[ENVIRONMENT_CONFIG.sun.fogColor]} />
      <fog
        ref={fogRef}
        attach="fog"
        args={[
          ENVIRONMENT_CONFIG.sun.fogColor,
          ENVIRONMENT_CONFIG.sun.fogNear,
          ENVIRONMENT_CONFIG.sun.fogFar,
        ]}
      />

      {/* Dynamic Sky, Hemisphere & Sun/Moon Shadow Lighting */}
      <ambientLight ref={ambientLightRef} intensity={0.28} color="#ffd4ae" />
      <hemisphereLight ref={hemiLightRef} color="#8eb2df" groundColor="#2d3b22" intensity={0.92} />
      <object3D ref={sunTargetRef} />
      <directionalLight
        ref={sunLightRef}
        position={[-20, 18, -70]}
        intensity={3.0}
        color="#ffbe7a"
        castShadow={preset.shadowsEnabled}
        shadow-mapSize={[preset.shadowMapSize, preset.shadowMapSize]}
        shadow-camera-near={5}
        shadow-camera-far={185}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
      />

      {/* Thunderstorm distant lightning flash */}
      <directionalLight ref={lightningLightRef} position={[12, 42, -90]} intensity={0} color="#cce0ff" />

      {/* Warm roadside pools of light after dusk */}
      <pointLight ref={lampLight0Ref} color="#ffaa55" intensity={0} distance={18} decay={1.6} />
      <pointLight ref={lampLight1Ref} color="#ffaa55" intensity={0} distance={18} decay={1.6} />

      {/* 360° Atmospheric Sky Dome + Soft Milky Way Dust Band */}
      <mesh ref={skyDomeRef} renderOrder={-5}>
        <sphereGeometry args={[285, 32, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          uniforms={skyUniforms}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      {/* GPU Starfield, Milky Way Band, Shooting Star & NASA 128x128 Moon */}
      <NightSkySystem
        quality={quality}
        reduceMotion={reduceMotion}
        skyStateRef={nightSkyStateRef}
      />

      {/* SunCalc-Positioned Sun Disc */}
      <mesh ref={sunMeshRef} renderOrder={-2}>
        <planeGeometry args={[52, 52]} />
        <shaderMaterial
          ref={sunMatRef}
          vertexShader={SUN_VERTEX}
          fragmentShader={SUN_FRAGMENT}
          uniforms={sunUniforms}
          transparent
          depthWrite={false}
          fog={false}
        />
      </mesh>

      {/* Live Cloud-Cover Layer */}
      <mesh position={[0, 48, robotZ - 155]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
        <planeGeometry args={[560, 290]} />
        <shaderMaterial
          ref={cloudMatRef}
          vertexShader={CLOUD_VERTEX}
          fragmentShader={CLOUD_FRAGMENT}
          uniforms={cloudUniforms}
          transparent
          depthWrite={false}
          fog={false}
        />
      </mesh>

      {/* Unified Road, POM Wet-Mud Tyre-Rut Shoulders & Jungle Floor */}
      <mesh
        position={[0, 0, -110]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={roadMud.material}
        receiveShadow={preset.shadowsEnabled}
      >
        <planeGeometry args={[280, 360, 1, 1]} />
      </mesh>

      {/* Mountains with World-Space Triplanar PBR Mapping */}
      <mesh
        position={[0, 0, -115]}
        geometry={mountainGeo}
        material={mountainTriplanar.material}
        receiveShadow={preset.shadowsEnabled}
      />

      {/* Warm Roadside Lantern Bollards (glow after dark) */}
      <instancedMesh
        ref={lampPostsRef}
        args={[undefined, undefined, lampPositions.length]}
        castShadow={preset.shadowsEnabled}
      >
        <cylinderGeometry args={[0.08, 0.11, 1.04, 8]} />
        <meshStandardMaterial color="#2a2d33" roughness={0.65} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={lampBulbsRef} args={[undefined, undefined, lampPositions.length]}>
        <sphereGeometry args={[0.13, 10, 8]} />
        <meshStandardMaterial
          ref={lampBulbMatRef}
          color="#ffd7a1"
          emissive="#ff9f43"
          emissiveIntensity={0}
          roughness={0.3}
        />
      </instancedMesh>

      {/* L-system Jungle Vegetation + Poisson Scatter + Live Wind */}
      <JungleVegetation quality={quality} reduceMotion={reduceMotion} />

      {/* Rain Streaks */}
      <instancedMesh
        ref={rainMeshRef}
        args={[undefined, undefined, rainCount]}
        frustumCulled={false}
      >
        <boxGeometry args={[0.016, 1.0, 0.016]} />
        <meshBasicMaterial color="#bfd6ee" transparent opacity={0.45} depthWrite={false} />
      </instancedMesh>

      {/* Atmospheric Dust Particles */}
      {dustCount > 0 && (
        <points geometry={dustGeo}>
          <pointsMaterial
            color="#ffdca8"
            size={0.08}
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </points>
      )}
    </>
  );
}
