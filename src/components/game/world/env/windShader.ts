import * as THREE from 'three';
import { ENVIRONMENT_CONFIG } from './environmentConfig';

export interface WindUniforms {
  uWindTime: { value: number };
  uWindStrength: { value: number };
  uWindDir: { value: THREE.Vector2 };
}

export function createWindUniforms(): WindUniforms {
  return {
    uWindTime: { value: 0 },
    uWindStrength: { value: ENVIRONMENT_CONFIG.windStrength },
    uWindDir: { value: ENVIRONMENT_CONFIG.windDirection.clone().normalize() },
  };
}

const WIND_VERTEX_HEADER = /* glsl */ `
  attribute float aWindWeight;
  attribute float aInstancePhase;
  uniform float uWindTime;
  uniform float uWindStrength;
  uniform vec2 uWindDir;

  float windHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float windNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(windHash(i), windHash(i + vec2(1.0, 0.0)), u.x),
      mix(windHash(i + vec2(0.0, 1.0)), windHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  vec3 computeWindLocalOffset(vec3 localPos, float weight, float instPhase, float flutterScale) {
    if (weight <= 0.001 || uWindStrength <= 0.001) return vec3(0.0);

    #ifdef USE_INSTANCING
      mat4 fullMat = modelMatrix * instanceMatrix;
    #else
      mat4 fullMat = modelMatrix;
    #endif

    vec3 instWorldOrigin = fullMat[3].xyz;

    // Shared scrolling gust field moving along uWindDir
    vec2 gustCoord = instWorldOrigin.xz * 0.055 - uWindDir * (uWindTime * 0.72);
    float gust1 = windNoise(gustCoord);
    float gust2 = windNoise(gustCoord * 2.15 + vec2(13.7, 7.3) - uWindDir * (uWindTime * 0.45));
    float gust = 0.35 + (gust1 * 0.65 + gust2 * 0.35) * 1.15;

    // Per-instance trunk/branch sway wave
    float swayWave = sin(uWindTime * 1.75 + instPhase + dot(instWorldOrigin.xz, uWindDir) * 0.14);
    float secondaryWave = sin(uWindTime * 3.1 + instPhase * 1.7) * 0.25;

    // Hierarchy stiffness: trunks barely move, branches sway, tips/leaves bend most
    float bendFactor = pow(clamp(weight, 0.0, 1.0), 1.45);
    float swayMag = uWindStrength * bendFactor * (gust * 0.34 + swayWave * 0.18 * gust + secondaryWave * 0.08);

    // High-frequency leaf & grass-tip flutter (zero on trunks/main limbs)
    float flutterMask = smoothstep(0.45, 1.0, weight) * flutterScale;
    float flutterA = sin(uWindTime * 7.8 + instPhase * 3.3 + localPos.x * 2.9 + localPos.y * 2.1);
    float flutterB = cos(uWindTime * 6.4 + instPhase * 2.1 + localPos.z * 3.2);
    float flutterMag = uWindStrength * flutterMask * (0.042 + 0.045 * gust);

    vec2 perpDir = vec2(-uWindDir.y, uWindDir.x);
    vec3 worldDisp = vec3(
      uWindDir.x * swayMag + perpDir.x * (flutterA * flutterMag),
      -abs(swayMag) * 0.14 + flutterB * flutterMag * 0.65,
      uWindDir.y * swayMag + perpDir.y * (flutterA * flutterMag)
    );

    // Convert world-space wind displacement to instance-local space (supports arbitrary rotation/scale)
    vec3 ax = fullMat[0].xyz;
    vec3 ay = fullMat[1].xyz;
    vec3 az = fullMat[2].xyz;
    return vec3(
      dot(worldDisp, ax) / max(dot(ax, ax), 0.0001),
      dot(worldDisp, ay) / max(dot(ay, ay), 0.0001),
      dot(worldDisp, az) / max(dot(az, az), 0.0001)
    );
  }
`;

export function applyWindToMaterial<T extends THREE.Material>(
  material: T,
  uniforms: WindUniforms,
  flutterScale: number,
  cacheTag: string
): T {
  material.customProgramCacheKey = () => `jungle-wind-${cacheTag}-${flutterScale.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uniforms.uWindTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uWindDir = uniforms.uWindDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${WIND_VERTEX_HEADER}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed += computeWindLocalOffset(position, aWindWeight, aInstancePhase, ${flutterScale.toFixed(2)});`
      );
  };
  material.needsUpdate = true;
  return material;
}

export function createWindDepthMaterial(
  uniforms: WindUniforms,
  flutterScale: number,
  alphaMap?: THREE.Texture | null,
  alphaTest = 0
): THREE.MeshDepthMaterial {
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: alphaMap ?? null,
    alphaTest,
    side: alphaMap ? THREE.DoubleSide : THREE.FrontSide,
  });

  return applyWindToMaterial(
    depthMat,
    uniforms,
    flutterScale,
    `depth-${alphaMap ? 'cutout' : 'solid'}`
  );
}
