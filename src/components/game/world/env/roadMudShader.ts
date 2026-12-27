import * as THREE from 'three';
import { ENVIRONMENT_CONFIG } from './environmentConfig';

export interface RoadMudUniforms {
  uRutDepth: { value: number };
  uParallaxMinSteps: { value: number };
  uParallaxMaxSteps: { value: number };
  uRainWetness: { value: number };
  uPuddleLevel: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uAsphaltDiff: { value: THREE.Texture };
  uAsphaltNorm: { value: THREE.Texture };
  uAsphaltRough: { value: THREE.Texture };
  uMudDiff: { value: THREE.Texture };
  uMudNorm: { value: THREE.Texture };
  uMudRough: { value: THREE.Texture };
  uMudDisp: { value: THREE.Texture };
  uGrassDiff: { value: THREE.Texture };
  uGrassNorm: { value: THREE.Texture };
  uGrassRough: { value: THREE.Texture };
}

export interface RoadMudMaterialHandle {
  material: THREE.MeshStandardMaterial;
  uniforms: RoadMudUniforms;
  dispose: () => void;
}

const ROAD_POM_FRAGMENT_HEADER = /* glsl */ `
  varying vec3 vRoadWorldPos;

  uniform float uRutDepth;
  uniform float uParallaxMinSteps;
  uniform float uParallaxMaxSteps;
  uniform float uRainWetness;
  uniform float uPuddleLevel;
  uniform vec3 uSunDir;

  uniform sampler2D uAsphaltDiff;
  uniform sampler2D uAsphaltNorm;
  uniform sampler2D uAsphaltRough;
  uniform sampler2D uMudDiff;
  uniform sampler2D uMudNorm;
  uniform sampler2D uMudRough;
  uniform sampler2D uMudDisp;
  uniform sampler2D uGrassDiff;
  uniform sampler2D uGrassNorm;
  uniform sampler2D uGrassRough;

  float rmHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float rmNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(rmHash(i), rmHash(i + vec2(1.0, 0.0)), u.x),
      mix(rmHash(i + vec2(0.0, 1.0)), rmHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float rmFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * rmNoise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  // Smooth curve matching SceneController road spline X(z)
  float roadCenterOffset(float z) {
    float t = clamp(-z / 192.0, 0.0, 1.0);
    return -0.35 * sin(t * 6.2831853) * (1.0 - 0.15 * t) + 0.12 * sin(t * 9.424778);
  }

  struct ShoulderMasks {
    float mudMask;
    float asphaltMask;
    float grassMask;
    float xLocal;
  };

  ShoulderMasks computeShoulderMasks(vec2 xz) {
    float center = roadCenterOffset(xz.y);
    float xLocal = xz.x - center;
    float ax = abs(xLocal);

    float innerNoise = (rmFbm(xz * 0.42) - 0.5) * 1.15 + (rmNoise(xz * 1.9) - 0.5) * 0.35;
    float outerNoise = (rmFbm(xz * 0.32 + vec2(17.3, 9.1)) - 0.5) * 1.85 + (rmNoise(xz * 1.4) - 0.5) * 0.45;

    float innerEdge = 4.95 + innerNoise;
    float outerEdge = 8.45 + outerNoise;

    float mudStart = smoothstep(innerEdge - 0.55, innerEdge + 0.45, ax);
    float mudEnd = 1.0 - smoothstep(outerEdge - 0.75, outerEdge + 0.85, ax);
    float mudMask = clamp(mudStart * mudEnd, 0.0, 1.0);
    float asphaltMask = 1.0 - mudStart;
    float grassMask = clamp(1.0 - asphaltMask - mudMask, 0.0, 1.0);

    return ShoulderMasks(mudMask, asphaltMask, grassMask, xLocal);
  }

  // Analytical tyre-rut profile + CC0 mud height map (1.0 = ridge top, 0.0 = deep rut trough)
  float sampleMudHeight(vec2 xz, float mudMask) {
    float center = roadCenterOffset(xz.y);
    float ax = abs(xz.x - center);
    float wander = sin(xz.y * 0.095 + sign(xz.x - center) * 1.4) * 0.16
                 + (rmNoise(vec2(xz.y * 0.18, sign(xz.x - center) * 5.0)) - 0.5) * 0.18;

    float rut1Dist = (ax - (5.72 + wander)) / 0.42;
    float rut2Dist = (ax - (6.98 + wander)) / 0.42;

    float r1 = exp(-rut1Dist * rut1Dist * 1.65);
    float r2 = exp(-rut2Dist * rut2Dist * 1.65);
    float rutCarve = clamp(max(r1, r2), 0.0, 1.0);

    // Raised squished mud berms flanking the tyre ruts
    float berm1 = exp(-pow((abs(ax - (5.72 + wander)) - 0.52) / 0.24, 2.0)) * 0.22;
    float berm2 = exp(-pow((abs(ax - (6.98 + wander)) - 0.52) / 0.24, 2.0)) * 0.22;
    float berms = clamp(berm1 + berm2, 0.0, 0.28);

    // Break up rut continuity slightly along Z
    float longitudinalBreak = 0.78 + 0.22 * rmNoise(vec2(xz.y * 0.35, sign(xz.x - center) * 3.1));

    vec2 mudUv = xz * 0.32;
    float microDisp = texture2D(uMudDisp, mudUv).r;

    float baseH = 0.52 + (microDisp - 0.5) * 0.36 + berms * mudMask;
    float h = baseH - rutCarve * longitudinalBreak * (0.62 * mudMask);
    return clamp(h, 0.02, 1.0);
  }
`;

export function createRoadMudMaterial(): RoadMudMaterialHandle {
  const loader = new THREE.TextureLoader();

  const loadTex = (url: string, isColor: boolean) => {
    const tex = loader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    return tex;
  };

  const textures = {
    asphaltDiff: loadTex('/textures/ground/asphalt_02_diff_1k.jpg', true),
    asphaltNorm: loadTex('/textures/ground/asphalt_02_nor_gl_1k.jpg', false),
    asphaltRough: loadTex('/textures/ground/asphalt_02_rough_1k.jpg', false),
    mudDiff: loadTex('/textures/ground/brown_mud_02_diff_1k.jpg', true),
    mudNorm: loadTex('/textures/ground/brown_mud_02_nor_gl_1k.jpg', false),
    mudRough: loadTex('/textures/ground/brown_mud_02_rough_1k.jpg', false),
    mudDisp: loadTex('/textures/ground/brown_mud_02_disp_1k.jpg', false),
    grassDiff: loadTex('/textures/ground/leafy_grass_diff_1k.jpg', true),
    grassNorm: loadTex('/textures/ground/leafy_grass_nor_gl_1k.jpg', false),
    grassRough: loadTex('/textures/ground/leafy_grass_rough_1k.jpg', false),
  };

  const uniforms: RoadMudUniforms = {
    uRutDepth: { value: ENVIRONMENT_CONFIG.rutDepth },
    uParallaxMinSteps: { value: 12 },
    uParallaxMaxSteps: { value: 28 },
    uRainWetness: { value: 0.0 },
    uPuddleLevel: { value: 0.25 },
    uSunDir: { value: ENVIRONMENT_CONFIG.sun.direction.clone().normalize() },
    uAsphaltDiff: { value: textures.asphaltDiff },
    uAsphaltNorm: { value: textures.asphaltNorm },
    uAsphaltRough: { value: textures.asphaltRough },
    uMudDiff: { value: textures.mudDiff },
    uMudNorm: { value: textures.mudNorm },
    uMudRough: { value: textures.mudRough },
    uMudDisp: { value: textures.mudDisp },
    uGrassDiff: { value: textures.grassDiff },
    uGrassNorm: { value: textures.grassNorm },
    uGrassRough: { value: textures.grassRough },
  };

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.85,
    metalness: 0.04,
  });

  material.customProgramCacheKey = () => 'road-mud-pom-v1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRoadWorldPos;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROAD_POM_FRAGMENT_HEADER}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 groundXZ = vRoadWorldPos.xz;
        ShoulderMasks masks = computeShoulderMasks(groundXZ);

        vec3 viewVec = normalize(cameraPosition - vRoadWorldPos);
        float camDist = length(cameraPosition - vRoadWorldPos);
        float pomFade = 1.0 - smoothstep(16.0, 42.0, camDist);

        vec2 hitXZ = groundXZ;
        float hitHeight = sampleMudHeight(groundXZ, masks.mudMask);

        // Adaptive POM ray-marching on wet mud shoulders, fading to normal mapping with distance
        if (masks.mudMask > 0.01 && pomFade > 0.01) {
          float ndotv = clamp(viewVec.y, 0.08, 1.0);
          float stepsF = mix(uParallaxMaxSteps, uParallaxMinSteps, ndotv);
          int steps = int(clamp(stepsF, 4.0, 28.0));
          float layerDepth = 1.0 / float(steps);
          float currentLayer = 0.0;

          vec2 rayDelta = (-viewVec.xz / max(viewVec.y, 0.22)) * (uRutDepth * pomFade * 2.4);
          vec2 stepXZ = rayDelta / float(steps);

          vec2 currXZ = groundXZ;
          float currH = hitHeight;
          float currMapDepth = 1.0 - currH;
          vec2 prevXZ = currXZ;
          float prevDepthDiff = currMapDepth;

          for (int i = 0; i < 28; i++) {
            if (i >= steps) break;
            if (currentLayer >= currMapDepth) break;
            prevXZ = currXZ;
            prevDepthDiff = currMapDepth - currentLayer;
            currXZ += stepXZ;
            currentLayer += layerDepth;
            currH = sampleMudHeight(currXZ, masks.mudMask);
            currMapDepth = 1.0 - currH;
          }

          float afterDiff = currMapDepth - currentLayer;
          float denom = afterDiff - prevDepthDiff;
          float weight = abs(denom) > 0.0001 ? clamp(afterDiff / denom, 0.0, 1.0) : 0.0;
          hitXZ = mix(currXZ, prevXZ, weight);
          hitHeight = sampleMudHeight(hitXZ, masks.mudMask);
        }

        // Soft self-shadowing inside tyre ruts toward sun direction
        float pomShadow = 1.0;
        if (masks.mudMask > 0.05 && pomFade > 0.02) {
          vec2 sunStepXZ = (uSunDir.xz / max(uSunDir.y, 0.2)) * (uRutDepth * 0.72);
          float shH = hitHeight;
          float minClearance = 1.0;
          for (int s = 1; s <= 4; s++) {
            float fs = float(s) * 0.25;
            float sampleH = sampleMudHeight(hitXZ + sunStepXZ * fs, masks.mudMask);
            float rayH = shH + fs * 0.26;
            float diff = (rayH - sampleH) * 4.2 + 0.5;
            minClearance = min(minClearance, clamp(diff, 0.0, 1.0));
          }
          pomShadow = mix(0.42, 1.0, minClearance);
        }

        // Recompute smooth masks at POM-displaced XZ for crisp edge occlusion
        ShoulderMasks hitMasks = computeShoulderMasks(hitXZ);

        // Sample CC0 PBR textures for asphalt, wet mud, and leafy grass
        vec2 asphaltUv = hitXZ * 0.28;
        vec2 mudUv = hitXZ * 0.32;
        vec2 grassUv = hitXZ * 0.22;

        vec3 asphaltCol = texture2D(uAsphaltDiff, asphaltUv).rgb;
        vec3 mudCol = texture2D(uMudDiff, mudUv).rgb;
        vec3 grassCol = texture2D(uGrassDiff, grassUv).rgb;

        // Subtle weathered center dashed yellow road paint along road spline
        float dashPattern = step(0.42, fract(hitXZ.y * 0.22));
        float centerStripe = smoothstep(0.11, 0.06, abs(hitMasks.xLocal)) * dashPattern;
        float edgeWear = rmNoise(hitXZ * 1.8);
        asphaltCol = mix(asphaltCol, vec3(0.68, 0.52, 0.14), centerStripe * (0.55 + 0.3 * edgeWear));

        // Subtle weathered white shoulder edge line partially covered by mud creep
        float shoulderLine = smoothstep(0.08, 0.03, abs(abs(hitMasks.xLocal) - 4.55));
        asphaltCol = mix(asphaltCol, vec3(0.62, 0.60, 0.56), shoulderLine * 0.45 * (0.5 + 0.5 * edgeWear));

        // Puddles & wetness inside deep tyre ruts (amplified by live rain)
        float puddleThreshLow = mix(0.36, 0.56, uPuddleLevel);
        float puddleThreshHigh = mix(0.14, 0.28, uPuddleLevel);
        float puddleMask = smoothstep(puddleThreshLow, puddleThreshHigh, hitHeight) * hitMasks.mudMask;
        float dampMask = smoothstep(0.66, 0.28, hitHeight) * hitMasks.mudMask;
        vec3 wetMudCol = mudCol * mix(1.0, 0.45, max(dampMask, uRainWetness * 0.72)) * mix(1.0, 0.72, puddleMask);
        wetMudCol *= mix(1.0, pomShadow, hitMasks.mudMask);

        // Rain darkens asphalt & adds wet sheen + roadside rut pooling
        float roadPuddle = smoothstep(0.55, 0.78, rmFbm(hitXZ * 0.26)) * uRainWetness * 0.65;
        vec3 rainedAsphalt = asphaltCol * mix(1.0, 0.54, uRainWetness);
        vec3 rainedGrass = grassCol * mix(1.0, 0.72, uRainWetness);

        vec3 customAlbedo =
          rainedAsphalt * hitMasks.asphaltMask +
          wetMudCol * hitMasks.mudMask +
          rainedGrass * hitMasks.grassMask;

        diffuseColor.rgb = customAlbedo;

        // Roughness: glossy mirror-like puddles in deep ruts, wet asphalt in rain, matte dry grass
        float rAsphaltBase = texture2D(uAsphaltRough, asphaltUv).r * 0.85 + 0.12;
        float rAsphalt = mix(rAsphaltBase, mix(0.24, 0.06, roadPuddle), uRainWetness);
        float rMudBase = texture2D(uMudRough, mudUv).r * 0.52 + 0.24;
        float rMud = mix(rMudBase * mix(1.0, 0.55, uRainWetness), 0.04, puddleMask);
        float rGrass = texture2D(uGrassRough, grassUv).r * 0.45 + 0.48 * mix(1.0, 0.7, uRainWetness);
        float customRoughness = clamp(
          rAsphalt * hitMasks.asphaltMask + rMud * hitMasks.mudMask + rGrass * hitMasks.grassMask,
          0.04,
          0.98
        );

        // Normals: blend CC0 tangent-space normal maps + analytical rut wall gradient, flattened on puddles
        vec3 nAsphalt = texture2D(uAsphaltNorm, asphaltUv).xyz * 2.0 - 1.0;
        vec3 nMud = texture2D(uMudNorm, mudUv).xyz * 2.0 - 1.0;
        vec3 nGrass = texture2D(uGrassNorm, grassUv).xyz * 2.0 - 1.0;
        vec3 blendMapN = normalize(
          nAsphalt * hitMasks.asphaltMask +
          nMud * hitMasks.mudMask +
          nGrass * hitMasks.grassMask
        );

        // Convert OpenGL tangent-space normal on XZ plane (+X=T, -Z=B, +Y=N) to world space
        vec3 mapWorldN = normalize(vec3(blendMapN.x * 0.85, blendMapN.z, -blendMapN.y * 0.85));

        // Analytical height slope normal so tyre ruts still catch light when POM fades at distance
        float eps = 0.07;
        float hL = sampleMudHeight(hitXZ - vec2(eps, 0.0), hitMasks.mudMask);
        float hR = sampleMudHeight(hitXZ + vec2(eps, 0.0), hitMasks.mudMask);
        float hD = sampleMudHeight(hitXZ - vec2(0.0, eps), hitMasks.mudMask);
        float hU = sampleMudHeight(hitXZ + vec2(0.0, eps), hitMasks.mudMask);
        float slopeScale = (0.65 + uRutDepth * 7.5) * hitMasks.mudMask;
        vec3 rutSlopeN = normalize(vec3((hL - hR) / (2.0 * eps) * slopeScale, 1.0, (hD - hU) / (2.0 * eps) * slopeScale));

        vec3 groundWorldN = normalize(vec3(
          mapWorldN.x + rutSlopeN.x,
          mapWorldN.y * rutSlopeN.y,
          mapWorldN.z + rutSlopeN.z
        ));

        // Standing puddle water has a calm, flat normal
        vec3 customWorldNormal = normalize(mix(groundWorldN, vec3(0.0, 1.0, 0.0), puddleMask * 0.92));
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = customRoughness;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(customWorldNormal, 0.0)).xyz);`
      );
  };

  material.needsUpdate = true;

  return {
    material,
    uniforms,
    dispose: () => {
      material.dispose();
      Object.values(textures).forEach((t) => t.dispose());
    },
  };
}
