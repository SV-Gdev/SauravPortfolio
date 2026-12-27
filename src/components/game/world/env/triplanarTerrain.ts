import * as THREE from 'three';

export interface TriplanarTerrainOptions {
  /** World-space tiling frequency (e.g. 0.12 for mountains, 0.48 for rocks) */
  scale: number;
  /** Offset added to slope threshold for moss/grass coverage */
  mossBias?: number;
  /** Subtle tint multiplier for rock faces */
  rockTint?: THREE.ColorRepresentation;
  /** Subtle tint multiplier for flat moss/grass faces */
  mossTint?: THREE.ColorRepresentation;
}

export interface TriplanarMaterialHandle {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
}

const TRIPLANAR_VERTEX_HEADER = /* glsl */ `
  varying vec3 vTriWorldPos;
  varying vec3 vTriWorldNormal;
`;

const TRIPLANAR_FRAGMENT_HEADER = /* glsl */ `
  varying vec3 vTriWorldPos;
  varying vec3 vTriWorldNormal;

  uniform float uTriScale;
  uniform float uMossBias;
  uniform vec3 uRockTint;
  uniform vec3 uMossTint;

  uniform sampler2D uRockDiff;
  uniform sampler2D uRockNorm;
  uniform sampler2D uRockRough;
  uniform sampler2D uMossDiff;
  uniform sampler2D uMossNorm;
  uniform sampler2D uMossRough;

  float triHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float triNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(triHash(i), triHash(i + vec2(1.0, 0.0)), u.x),
      mix(triHash(i + vec2(0.0, 1.0)), triHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  vec3 sampleTriplanarColor(sampler2D tex, vec3 pos, vec3 w, float scale) {
    vec3 cx = texture2D(tex, pos.zy * scale).rgb;
    vec3 cy = texture2D(tex, pos.xz * scale).rgb;
    vec3 cz = texture2D(tex, pos.xy * scale).rgb;
    return cx * w.x + cy * w.y + cz * w.z;
  }

  float sampleTriplanarFloat(sampler2D tex, vec3 pos, vec3 w, float scale) {
    float fx = texture2D(tex, pos.zy * scale).r;
    float fy = texture2D(tex, pos.xz * scale).r;
    float fz = texture2D(tex, pos.xy * scale).r;
    return fx * w.x + fy * w.y + fz * w.z;
  }

  // Whiteout world-space triplanar normal blending
  vec3 sampleTriplanarWorldNormal(sampler2D normTex, vec3 pos, vec3 geoN, vec3 w, float scale) {
    vec3 tnX = texture2D(normTex, pos.zy * scale).xyz * 2.0 - 1.0;
    vec3 tnY = texture2D(normTex, pos.xz * scale).xyz * 2.0 - 1.0;
    vec3 tnZ = texture2D(normTex, pos.xy * scale).xyz * 2.0 - 1.0;

    vec3 nX = vec3(tnX.z * geoN.x, tnX.y + geoN.y, tnX.x + geoN.z);
    vec3 nY = vec3(tnY.x + geoN.x, tnY.z * geoN.y, tnY.y + geoN.z);
    vec3 nZ = vec3(tnZ.x + geoN.x, tnZ.y + geoN.y, tnZ.z * geoN.z);

    return normalize(nX * w.x + nY * w.y + nZ * w.z);
  }
`;

export function createTriplanarTerrainMaterial(
  options: TriplanarTerrainOptions
): TriplanarMaterialHandle {
  const loader = new THREE.TextureLoader();

  const loadTex = (url: string, isColor: boolean) => {
    const tex = loader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  const textures = {
    rockDiff: loadTex('/textures/rock/rock_06_diff_1k.jpg', true),
    rockNorm: loadTex('/textures/rock/rock_06_nor_gl_1k.jpg', false),
    rockRough: loadTex('/textures/rock/rock_06_rough_1k.jpg', false),
    mossDiff: loadTex('/textures/ground/leafy_grass_diff_1k.jpg', true),
    mossNorm: loadTex('/textures/ground/leafy_grass_nor_gl_1k.jpg', false),
    mossRough: loadTex('/textures/ground/leafy_grass_rough_1k.jpg', false),
  };

  const rockTint = new THREE.Color(options.rockTint ?? '#ffffff');
  const mossTint = new THREE.Color(options.mossTint ?? '#b8d48b');

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.88,
    metalness: 0.02,
  });

  material.customProgramCacheKey = () =>
    `triplanar-terrain-v1-${options.scale.toFixed(2)}-${(options.mossBias ?? 0).toFixed(2)}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTriScale = { value: options.scale };
    shader.uniforms.uMossBias = { value: options.mossBias ?? 0.0 };
    shader.uniforms.uRockTint = { value: rockTint };
    shader.uniforms.uMossTint = { value: mossTint };
    shader.uniforms.uRockDiff = { value: textures.rockDiff };
    shader.uniforms.uRockNorm = { value: textures.rockNorm };
    shader.uniforms.uRockRough = { value: textures.rockRough };
    shader.uniforms.uMossDiff = { value: textures.mossDiff };
    shader.uniforms.uMossNorm = { value: textures.mossNorm };
    shader.uniforms.uMossRough = { value: textures.mossRough };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TRIPLANAR_VERTEX_HEADER}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          mat4 triMat = modelMatrix * instanceMatrix;
        #else
          mat4 triMat = modelMatrix;
        #endif
        vTriWorldPos = (triMat * vec4(transformed, 1.0)).xyz;
        vec3 triAx = triMat[0].xyz;
        vec3 triAy = triMat[1].xyz;
        vec3 triAz = triMat[2].xyz;
        vTriWorldNormal = normalize(
          (objectNormal.x / max(dot(triAx, triAx), 0.0001)) * triAx +
          (objectNormal.y / max(dot(triAy, triAy), 0.0001)) * triAy +
          (objectNormal.z / max(dot(triAz, triAz), 0.0001)) * triAz
        );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TRIPLANAR_FRAGMENT_HEADER}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 triGeoN = normalize(vTriWorldNormal);
        vec3 triW = pow(abs(triGeoN), vec3(4.5));
        triW /= max(triW.x + triW.y + triW.z, 0.0001);

        vec3 rockCol = sampleTriplanarColor(uRockDiff, vTriWorldPos, triW, uTriScale) * uRockTint;
        vec3 mossCol = sampleTriplanarColor(uMossDiff, vTriWorldPos, triW, uTriScale * 1.45) * uMossTint;

        vec3 rockWorldN = sampleTriplanarWorldNormal(uRockNorm, vTriWorldPos, triGeoN, triW, uTriScale);
        vec3 mossWorldN = sampleTriplanarWorldNormal(uMossNorm, vTriWorldPos, triGeoN, triW, uTriScale * 1.45);

        float rockR = sampleTriplanarFloat(uRockRough, vTriWorldPos, triW, uTriScale) * 0.65 + 0.30;
        float mossR = sampleTriplanarFloat(uMossRough, vTriWorldPos, triW, uTriScale * 1.45) * 0.45 + 0.48;

        // Slope-based blend: moss/grass on flatter tops, exposed rock on steep cliffs/sides
        float breakup = (triNoise(vTriWorldPos.xz * (uTriScale * 1.8)) - 0.5) * 0.22;
        float slopeUp = mix(triGeoN.y, rockWorldN.y, 0.35);
        float mossMask = smoothstep(0.62 - uMossBias, 0.86 - uMossBias, slopeUp + breakup);

        diffuseColor.rgb = mix(rockCol, mossCol, mossMask);
        float triRoughness = clamp(mix(rockR, mossR, mossMask), 0.12, 0.98);
        vec3 triBlendedWorldN = normalize(mix(rockWorldN, mossWorldN, mossMask));
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = triRoughness;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(triBlendedWorldN, 0.0)).xyz);`
      );
  };

  material.needsUpdate = true;

  return {
    material,
    dispose: () => {
      material.dispose();
      Object.values(textures).forEach((t) => t.dispose());
    },
  };
}
