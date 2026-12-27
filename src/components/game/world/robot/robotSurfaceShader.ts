import * as THREE from 'three';
import { createSeededRandom, ENVIRONMENT_CONFIG } from '../env/environmentConfig';

export interface RobotSurfaceMaterials {
  paintedArmor: THREE.MeshStandardMaterial;
  bareMetal: THREE.MeshStandardMaterial;
  rubberJoint: THREE.MeshStandardMaterial;
  visorGlass: THREE.MeshPhysicalMaterial;
  visorEmissive: THREE.MeshStandardMaterial;
  coreEmissive: THREE.MeshStandardMaterial;
  cableSheath: THREE.MeshStandardMaterial;
  strapFabric: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a 16x16 mipmapped equirectangular-style sunset + sky + ground environment map
 * via PMREMGenerator so robot metals and glass visor reflect the sunset sky naturally.
 */
export function createRobotSunsetEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 zenith = vec3(0.16, 0.28, 0.56);
        vec3 horizon = vec3(0.98, 0.62, 0.34);
        vec3 ground = vec3(0.12, 0.14, 0.09);

        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(clamp(y, 0.0, 1.0), 0.55))
          : mix(horizon * 0.45, ground, pow(clamp(-y, 0.0, 1.0), 0.45));

        vec3 sunDir = normalize(vec3(-0.28, 0.24, -0.93));
        float sunDot = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.4, 0.85, 0.42) * pow(sunDot, 28.0) * 1.8;
        col += vec3(1.0, 0.55, 0.25) * pow(sunDot, 6.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(dome);
  const rt = pmrem.fromScene(envScene, 0.035);

  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * Generates a Poisson-disk distributed scratch + mud splatter mask texture (RGB: R=scratches, G=mud droplets, B=plate dents).
 */
function createPoissonWeatheringTexture(seed: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRandom(seed + 5150);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Simple 2D Bridson Poisson sampler in [0, size)^2 for non-overlapping mud splatters & dents
  const samplePoisson = (minDist: number, k = 16): [number, number][] => {
    const cell = minDist / Math.SQRT2;
    const cols = Math.ceil(size / cell);
    const grid = new Int32Array(cols * cols).fill(-1);
    const pts: [number, number][] = [];
    const active: number[] = [];

    const insert = (x: number, y: number) => {
      const idx = pts.length;
      pts.push([x, y]);
      active.push(idx);
      grid[Math.floor(y / cell) * cols + Math.floor(x / cell)] = idx;
    };

    insert(size * 0.5, size * 0.5);
    while (active.length > 0) {
      const pick = Math.floor(rng() * active.length);
      const [bx, by] = pts[active[pick]];
      let placed = false;
      for (let i = 0; i < k; i++) {
        const ang = rng() * Math.PI * 2;
        const r = minDist * (1 + rng());
        const nx = bx + Math.cos(ang) * r;
        const ny = by + Math.sin(ang) * r;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
        const gx = Math.floor(nx / cell);
        const gy = Math.floor(ny / cell);
        let ok = true;
        for (let oy = Math.max(0, gy - 2); oy <= Math.min(cols - 1, gy + 2) && ok; oy++) {
          for (let ox = Math.max(0, gx - 2); ox <= Math.min(cols - 1, gx + 2); ox++) {
            const si = grid[oy * cols + ox];
            if (si !== -1) {
              const dx = nx - pts[si][0];
              const dy = ny - pts[si][1];
              if (dx * dx + dy * dy < minDist * minDist) {
                ok = false;
                break;
              }
            }
          }
        }
        if (ok) {
          insert(nx, ny);
          placed = true;
          break;
        }
      }
      if (!placed) {
        active[pick] = active[active.length - 1];
        active.pop();
      }
    }
    return pts;
  };

  // Channel G: Mud splatters (Poisson spaced)
  const mudPts = samplePoisson(22, 18);
  for (const [x, y] of mudPts) {
    const rad = 4 + rng() * 11;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const alpha = 0.55 + rng() * 0.45;
    grad.addColorStop(0, `rgba(0, 255, 0, ${alpha})`);
    grad.addColorStop(0.7, `rgba(0, 190, 0, ${alpha * 0.6})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Channel R: Micro-scratches (Poisson origins + directional streak)
  ctx.globalCompositeOperation = 'lighter';
  const scratchPts = samplePoisson(18, 14);
  for (const [x, y] of scratchPts) {
    const ang = (rng() - 0.5) * 1.4;
    const len = 8 + rng() * 22;
    ctx.strokeStyle = `rgba(${Math.round(140 + rng() * 115)}, 0, 0, 0.85)`;
    ctx.lineWidth = 0.8 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Channel B: Subtle impact dents (sparse Poisson circles)
  const dentPts = samplePoisson(54, 14);
  for (const [x, y] of dentPts) {
    const rad = 7 + rng() * 12;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(0, 0, 210, 0.8)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bakes rest-pose object-space `aRestPos` and `aRestNormal` into a BufferGeometry
 * so triplanar weathering never slides when skeleton bones animate.
 */
export function bakeRestPoseAttributes(
  geometry: THREE.BufferGeometry,
  toRobotRootMatrix?: THREE.Matrix4
): THREE.BufferGeometry {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return geometry;
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const normAttr = geometry.getAttribute('normal');

  const count = posAttr.count;
  const restPos = new Float32Array(count * 3);
  const restNorm = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  if (toRobotRootMatrix) {
    normalMat.getNormalMatrix(toRobotRootMatrix);
  }

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(posAttr, i);
    n.fromBufferAttribute(normAttr, i);
    if (toRobotRootMatrix) {
      v.applyMatrix4(toRobotRootMatrix);
      n.applyMatrix3(normalMat).normalize();
    }
    restPos[i * 3] = v.x;
    restPos[i * 3 + 1] = v.y;
    restPos[i * 3 + 2] = v.z;
    restNorm[i * 3] = n.x;
    restNorm[i * 3 + 1] = n.y;
    restNorm[i * 3 + 2] = n.z;
  }

  geometry.setAttribute('aRestPos', new THREE.BufferAttribute(restPos, 3));
  geometry.setAttribute('aRestNormal', new THREE.BufferAttribute(restNorm, 3));
  return geometry;
}

const ROBOT_SURFACE_VERTEX_HEADER = /* glsl */ `
  attribute vec3 aRestPos;
  attribute vec3 aRestNormal;
  varying vec3 vRestPos;
  varying vec3 vRestNormal;
`;

const ROBOT_SURFACE_FRAGMENT_HEADER = /* glsl */ `
  varying vec3 vRestPos;
  varying vec3 vRestNormal;

  uniform sampler2D uWeatherTex;
  uniform sampler2D uMudDiffTex;
  uniform float uEnablePlatePom;
  uniform float uMudIntensity;
  uniform float uScratchIntensity;

  vec3 robotTriSample(sampler2D tex, vec3 p, vec3 w, float scale) {
    vec3 cx = texture2D(tex, p.zy * scale).rgb;
    vec3 cy = texture2D(tex, p.xz * scale).rgb;
    vec3 cz = texture2D(tex, p.xy * scale).rgb;
    return cx * w.x + cy * w.y + cz * w.z;
  }

  // Subtle recessed panel-line + impact-dent height field in rest-pose space
  float plateSurfaceHeight(vec3 rp, vec3 weatherRGB) {
    float gridX = abs(fract(rp.x * 3.1 + 0.5) - 0.5);
    float gridY = abs(fract(rp.y * 2.6 + 0.5) - 0.5);
    float seam = min(smoothstep(0.0, 0.032, gridX), smoothstep(0.0, 0.032, gridY));
    float dent = weatherRGB.b * 0.42;
    return clamp(seam - dent, 0.0, 1.0);
  }
`;

function injectRobotRestTriplanarShader<T extends THREE.MeshStandardMaterial>(
  mat: T,
  weatherTex: THREE.Texture,
  mudDiffTex: THREE.Texture,
  opts: { enablePlatePom: boolean; mudIntensity: number; scratchIntensity: number; tag: string }
): T {
  mat.customProgramCacheKey = () =>
    `robot-rest-surface-${opts.tag}-${opts.enablePlatePom ? 1 : 0}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWeatherTex = { value: weatherTex };
    shader.uniforms.uMudDiffTex = { value: mudDiffTex };
    shader.uniforms.uEnablePlatePom = { value: opts.enablePlatePom ? 1.0 : 0.0 };
    shader.uniforms.uMudIntensity = { value: opts.mudIntensity };
    shader.uniforms.uScratchIntensity = { value: opts.scratchIntensity };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${ROBOT_SURFACE_VERTEX_HEADER}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRestPos = aRestPos;
        vRestNormal = aRestNormal;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROBOT_SURFACE_FRAGMENT_HEADER}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 rNorm = normalize(vRestNormal);
        vec3 rWeights = pow(abs(rNorm), vec3(4.0));
        rWeights /= max(rWeights.x + rWeights.y + rWeights.z, 0.0001);

        vec3 restSamplePos = vRestPos;
        vec3 weatherRGB = robotTriSample(uWeatherTex, restSamplePos, rWeights, 0.95);
        float plateH = 1.0;

        // Subtle POM for recessed armor panel lines & dents on large plates
        if (uEnablePlatePom > 0.5) {
          vec3 V = normalize(vViewPosition);
          vec3 dpdx = dFdx(vViewPosition);
          vec3 dpdy = dFdy(vViewPosition);
          vec3 drdx = dFdx(vRestPos);
          vec3 drdy = dFdy(vRestPos);
          vec3 viewDeltaRest = drdx * dot(V, dpdx) + drdy * dot(V, dpdy);
          float vLen = length(viewDeltaRest);
          vec3 rayStepRest = vLen > 0.00001 ? -(viewDeltaRest / vLen) * 0.0075 : vec3(0.0);

          float layer = 0.0;
          vec3 curP = vRestPos;
          float curDepth = 1.0 - plateSurfaceHeight(curP, weatherRGB);
          for (int s = 0; s < 5; s++) {
            if (layer >= curDepth) break;
            curP += rayStepRest;
            layer += 0.2;
            vec3 wTmp = robotTriSample(uWeatherTex, curP, rWeights, 0.95);
            curDepth = 1.0 - plateSurfaceHeight(curP, wTmp);
          }
          restSamplePos = curP;
          weatherRGB = robotTriSample(uWeatherTex, restSamplePos, rWeights, 0.95);
          plateH = plateSurfaceHeight(restSamplePos, weatherRGB);
        }

        // Rest-pose triplanar scratches reveal bright bare steel under worn paint
        float scratchMask = smoothstep(0.32, 0.78, weatherRGB.r) * uScratchIntensity;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.70, 0.73), scratchMask * 0.65);

        // Darken recessed panel seams slightly for crisp plate separation
        float seamAO = mix(0.45, 1.0, plateH);
        diffuseColor.rgb *= seamAO;

        // Poisson mud splatters concentrated on feet & lower legs (rest Y < 0.85m)
        float legHeightMask = 1.0 - smoothstep(0.18, 1.15, vRestPos.y);
        float mudSplatter = smoothstep(0.22, 0.75, weatherRGB.g) * legHeightMask * uMudIntensity;
        float bootCaking = smoothstep(0.38, 0.04, vRestPos.y) * 0.52 * uMudIntensity;
        float mudMask = clamp(max(mudSplatter, bootCaking), 0.0, 0.92);

        vec3 mudAlbedo = robotTriSample(uMudDiffTex, restSamplePos, rWeights, 1.6) * 0.72;
        diffuseColor.rgb = mix(diffuseColor.rgb, mudAlbedo, mudMask);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.24, scratchMask * 0.7);
        roughnessFactor = mix(roughnessFactor, 0.88, mudMask);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.92, scratchMask * 0.8);
        metalnessFactor = mix(metalnessFactor, 0.05, mudMask);`
      );
  };

  mat.needsUpdate = true;
  return mat;
}

export function createRobotSurfaceMaterials(
  envMap: THREE.Texture | null,
  enablePlatePom: boolean
): RobotSurfaceMaterials {
  const loader = new THREE.TextureLoader();

  const loadTex = (url: string, isColor: boolean, repeat = 1.5) => {
    const tex = loader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  const paintDiff = loadTex('/textures/robot/painted_metal_shutter_diff_1k.jpg', true, 1.6);
  const paintNorm = loadTex('/textures/robot/painted_metal_shutter_nor_gl_1k.jpg', false, 1.6);
  const paintRough = loadTex('/textures/robot/painted_metal_shutter_rough_1k.jpg', false, 1.6);

  const metalDiff = loadTex('/textures/robot/metal_plate_02_diff_1k.jpg', true, 2.0);
  const metalNorm = loadTex('/textures/robot/metal_plate_02_nor_gl_1k.jpg', false, 2.0);
  const metalRough = loadTex('/textures/robot/metal_plate_02_rough_1k.jpg', false, 2.0);
  const metalMap = loadTex('/textures/robot/metal_plate_02_metal_1k.jpg', false, 2.0);

  const rubberDiff = loadTex('/textures/robot/rubberized_track_diff_1k.jpg', true, 2.5);
  const rubberNorm = loadTex('/textures/robot/rubberized_track_nor_gl_1k.jpg', false, 2.5);
  const rubberRough = loadTex('/textures/robot/rubberized_track_rough_1k.jpg', false, 2.5);

  const mudDiff = loadTex('/textures/ground/brown_mud_02_diff_1k.jpg', true, 1.0);
  const weatherTex = createPoissonWeatheringTexture(ENVIRONMENT_CONFIG.seed);

  // 1. Worn painted gunmetal armor
  const paintedArmor = injectRobotRestTriplanarShader(
    new THREE.MeshStandardMaterial({
      color: '#b8bdc4',
      map: paintDiff,
      normalMap: paintNorm,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: paintRough,
      roughness: 0.46,
      metalness: 0.72,
      envMap,
      envMapIntensity: 1.15,
    }),
    weatherTex,
    mudDiff,
    { enablePlatePom, mudIntensity: 1.0, scratchIntensity: 0.95, tag: 'armor' }
  );

  // 2. Bare machined steel (pistons, frame, rivets, collars)
  const bareMetal = injectRobotRestTriplanarShader(
    new THREE.MeshStandardMaterial({
      color: '#c8ccd2',
      map: metalDiff,
      normalMap: metalNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: metalRough,
      metalnessMap: metalMap,
      roughness: 0.34,
      metalness: 0.92,
      envMap,
      envMapIntensity: 1.35,
    }),
    weatherTex,
    mudDiff,
    { enablePlatePom: false, mudIntensity: 0.75, scratchIntensity: 0.45, tag: 'bare' }
  );

  // 3. Matte vulcanized rubber joints & bellows
  const rubberJoint = injectRobotRestTriplanarShader(
    new THREE.MeshStandardMaterial({
      color: '#34363b',
      map: rubberDiff,
      normalMap: rubberNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: rubberRough,
      roughness: 0.84,
      metalness: 0.08,
      envMap,
      envMapIntensity: 0.5,
    }),
    weatherTex,
    mudDiff,
    { enablePlatePom: false, mudIntensity: 0.9, scratchIntensity: 0.1, tag: 'rubber' }
  );

  // 4. Smoked glass outer visor lens
  const visorGlass = new THREE.MeshPhysicalMaterial({
    color: '#2a1808',
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.42,
    transparent: true,
    opacity: 0.72,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMap,
    envMapIntensity: 1.6,
  });

  // 5. Glowing amber-orange optical visor & thruster cores
  const visorEmissive = new THREE.MeshStandardMaterial({
    color: '#ff8a24',
    emissive: '#ff6a00',
    emissiveIntensity: 2.35,
    roughness: 0.2,
    metalness: 0.2,
  });

  const coreEmissive = new THREE.MeshStandardMaterial({
    color: '#6b421c',
    emissive: '#d96b18',
    emissiveIntensity: 1.65,
    roughness: 0.28,
    metalness: 0.55,
    envMap,
  });

  const cableSheath = new THREE.MeshStandardMaterial({
    color: '#292c30',
    normalMap: rubberNorm,
    roughness: 0.62,
    metalness: 0.22,
    envMap,
    envMapIntensity: 0.7,
  });

  const strapFabric = new THREE.MeshStandardMaterial({
    color: '#6b4e2e',
    normalMap: rubberNorm,
    roughness: 0.85,
    metalness: 0.05,
  });

  return {
    paintedArmor,
    bareMetal,
    rubberJoint,
    visorGlass,
    visorEmissive,
    coreEmissive,
    cableSheath,
    strapFabric,
    dispose: () => {
      paintedArmor.dispose();
      bareMetal.dispose();
      rubberJoint.dispose();
      visorGlass.dispose();
      visorEmissive.dispose();
      coreEmissive.dispose();
      cableSheath.dispose();
      strapFabric.dispose();
      paintDiff.dispose();
      paintNorm.dispose();
      paintRough.dispose();
      metalDiff.dispose();
      metalNorm.dispose();
      metalRough.dispose();
      metalMap.dispose();
      rubberDiff.dispose();
      rubberNorm.dispose();
      rubberRough.dispose();
      mudDiff.dispose();
      weatherTex.dispose();
    },
  };
}
