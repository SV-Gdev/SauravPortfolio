import * as THREE from 'three';
import { createSeededRandom } from './environmentConfig';

export interface FoliageTextureSet {
  broadleafMap: THREE.CanvasTexture;
  bushLeafMap: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  fernFrondMap: THREE.CanvasTexture;
  lodTreeMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Draws a single realistic botanical leaf with midrib, lateral veins, and color variation.
 */
function drawLeafBlade(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  width: number,
  angle: number,
  baseHue: number,
  sat: number,
  light: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Leaf gradient from sunlit tip to shaded petiole
  const grad = ctx.createLinearGradient(0, 0, 0, -length);
  grad.addColorStop(0, `hsl(${baseHue - 4}, ${sat}%, ${Math.max(14, light - 8)}%)`);
  grad.addColorStop(0.55, `hsl(${baseHue}, ${sat + 4}%, ${light}%)`);
  grad.addColorStop(1, `hsl(${baseHue + 6}, ${sat + 6}%, ${Math.min(52, light + 8)}%)`);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(
    -width * 0.68,
    -length * 0.28,
    -width * 0.56,
    -length * 0.78,
    0,
    -length
  );
  ctx.bezierCurveTo(
    width * 0.56,
    -length * 0.78,
    width * 0.68,
    -length * 0.28,
    0,
    0
  );
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle dark margin for crisp alpha-cutout edge contrast
  ctx.strokeStyle = `hsla(${baseHue - 6}, ${sat}%, ${Math.max(10, light - 14)}%, 0.65)`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Midrib
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -length * 0.92);
  ctx.strokeStyle = `hsla(${baseHue + 12}, ${sat - 5}%, ${Math.min(62, light + 16)}%, 0.65)`;
  ctx.lineWidth = Math.max(1.2, width * 0.055);
  ctx.stroke();

  // Lateral veins
  const veinCount = 5;
  ctx.lineWidth = Math.max(0.8, width * 0.025);
  ctx.strokeStyle = `hsla(${baseHue + 10}, ${sat - 8}%, ${Math.min(60, light + 12)}%, 0.35)`;
  for (let i = 1; i <= veinCount; i++) {
    const t = i / (veinCount + 1);
    const vy = -length * t;
    const vw = width * Math.sin(t * Math.PI) * 0.42;
    ctx.beginPath();
    ctx.moveTo(0, vy);
    ctx.quadraticCurveTo(-vw * 0.5, vy - length * 0.04, -vw, vy - length * 0.09);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, vy);
    ctx.quadraticCurveTo(vw * 0.5, vy - length * 0.04, vw, vy - length * 0.09);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Bleeds adjacent opaque pixel RGB into transparent neighbors so mipmapped
 * alpha-cutout cards never show black or white fringes at grazing distances.
 */
function bleedAlphaEdges(ctx: CanvasRenderingContext2D, size: number, passes = 4) {
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const copy = new Uint8ClampedArray(data);

  for (let p = 0; p < passes; p++) {
    copy.set(data);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const idx = (y * size + x) * 4;
        if (copy[idx + 3] > 20) continue;

        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        const neighbors = [
          idx - 4,
          idx + 4,
          idx - size * 4,
          idx + size * 4,
        ];
        for (const n of neighbors) {
          if (copy[n + 3] > 40) {
            r += copy[n];
            g += copy[n + 1];
            b += copy[n + 2];
            count++;
          }
        }
        if (count > 0) {
          data[idx] = Math.round(r / count);
          data[idx + 1] = Math.round(g / count);
          data[idx + 2] = Math.round(b / count);
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createBroadleafClusterTexture(seed: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRandom(seed);

  ctx.clearRect(0, 0, size, size);

  // Central woody twig stem
  ctx.strokeStyle = '#3f301d';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.quadraticCurveTo(size * 0.48, size * 0.62, size * 0.51, size * 0.28);
  ctx.stroke();

  const leaves = 18;
  for (let i = 0; i < leaves; i++) {
    const t = i / (leaves - 1);
    const side = i % 2 === 0 ? -1 : 1;
    const cx = size * (0.5 + (rng() - 0.5) * 0.14);
    const cy = size * (0.86 - t * 0.56);
    const angle = side * (0.35 + rng() * 0.78) + (rng() - 0.5) * 0.25;
    const len = size * (0.24 + rng() * 0.14);
    const wid = len * (0.42 + rng() * 0.14);
    const hue = 96 + rng() * 24;
    const sat = 36 + rng() * 18;
    const light = 22 + rng() * 15;
    drawLeafBlade(ctx, cx, cy, len, wid, angle, hue, sat, light);
  }

  // Crown terminal leaves
  for (let i = 0; i < 4; i++) {
    const angle = (i - 1.5) * 0.34;
    drawLeafBlade(
      ctx,
      size * 0.5,
      size * 0.33,
      size * (0.22 + rng() * 0.06),
      size * 0.11,
      angle,
      104 + rng() * 14,
      44,
      30 + rng() * 8
    );
  }

  bleedAlphaEdges(ctx, size, 5);
  return finalizeCanvasTexture(canvas, true);
}

function createBushLeafTexture(seed: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRandom(seed + 101);

  ctx.clearRect(0, 0, size, size);

  // Branching shrub twig
  ctx.strokeStyle = '#473620';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.97);
  ctx.lineTo(size * 0.5, size * 0.36);
  ctx.moveTo(size * 0.5, size * 0.72);
  ctx.lineTo(size * 0.25, size * 0.44);
  ctx.moveTo(size * 0.5, size * 0.65);
  ctx.lineTo(size * 0.76, size * 0.4);
  ctx.stroke();

  for (let i = 0; i < 24; i++) {
    const cx = size * (0.22 + rng() * 0.56);
    const cy = size * (0.25 + rng() * 0.64);
    const angle = (rng() - 0.5) * 2.2;
    const len = size * (0.14 + rng() * 0.1);
    const wid = len * (0.52 + rng() * 0.15);
    const hue = 88 + rng() * 26;
    drawLeafBlade(ctx, cx, cy, len, wid, angle, hue, 40 + rng() * 16, 20 + rng() * 15);
  }

  bleedAlphaEdges(ctx, size, 5);
  return finalizeCanvasTexture(canvas, true);
}

function createPalmFrondTexture(seed: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRandom(seed + 202);

  ctx.clearRect(0, 0, size, size);

  // Central rachis spine (bottom to top)
  const rachisGrad = ctx.createLinearGradient(0, size, 0, 0);
  rachisGrad.addColorStop(0, '#5a6328');
  rachisGrad.addColorStop(1, '#4b6b29');
  ctx.strokeStyle = rachisGrad;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.98);
  ctx.lineTo(size * 0.5, size * 0.04);
  ctx.stroke();

  // Long slender pinnate palm leaflets along both sides
  const pairCount = 22;
  for (let i = 0; i < pairCount; i++) {
    const t = i / (pairCount - 1);
    const y = size * (0.9 - t * 0.82);
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92 + 0.18);
    const leafletLen = size * (0.14 + envelope * 0.34);
    const leafletWid = size * (0.022 + envelope * 0.015);
    const spread = 0.95 - t * 0.55;

    for (const side of [-1, 1]) {
      const hue = 94 + rng() * 18;
      drawLeafBlade(
        ctx,
        size * 0.5,
        y,
        leafletLen,
        leafletWid,
        side * (spread + (rng() - 0.5) * 0.08),
        hue,
        42 + rng() * 12,
        24 + t * 10 + rng() * 6
      );
    }
  }

  bleedAlphaEdges(ctx, size, 5);
  return finalizeCanvasTexture(canvas, true);
}

function createFernFrondTexture(seed: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRandom(seed + 303);

  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = '#3f5a23';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.98);
  ctx.lineTo(size * 0.5, size * 0.05);
  ctx.stroke();

  const pinnaeCount = 19;
  for (let i = 0; i < pinnaeCount; i++) {
    const t = i / (pinnaeCount - 1);
    const y = size * (0.88 - t * 0.8);
    const taper = Math.sin(Math.pow(1 - t * 0.7, 0.7) * Math.PI * 0.78);
    const len = size * (0.08 + taper * 0.3);
    const wid = size * (0.042 + taper * 0.025);
    const angle = 1.15 - t * 0.52;

    for (const side of [-1, 1]) {
      drawLeafBlade(
        ctx,
        size * 0.5,
        y,
        len,
        wid,
        side * angle,
        102 + rng() * 16,
        46 + rng() * 10,
        25 + t * 8
      );
    }
  }

  // Terminal tip pinna
  drawLeafBlade(ctx, size * 0.5, size * 0.1, size * 0.08, size * 0.036, 0, 108, 48, 32);

  bleedAlphaEdges(ctx, size, 5);
  return finalizeCanvasTexture(canvas, true);
}

function createLodTreeTexture(seed: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRandom(seed + 404);

  ctx.clearRect(0, 0, size, size);

  // Trunk silhouette
  ctx.fillStyle = '#3d2c1e';
  ctx.beginPath();
  ctx.moveTo(size * 0.45, size);
  ctx.lineTo(size * 0.48, size * 0.42);
  ctx.lineTo(size * 0.52, size * 0.42);
  ctx.lineTo(size * 0.55, size);
  ctx.closePath();
  ctx.fill();

  // Layered canopy foliage blobs
  for (let i = 0; i < 48; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.6) * size * 0.34;
    const cx = size * 0.5 + Math.cos(angle) * rad;
    const cy = size * 0.38 + Math.sin(angle) * rad * 0.72;
    const r = size * (0.06 + rng() * 0.08);
    const hue = 96 + rng() * 22;
    const light = 18 + (1 - cy / size) * 20 + rng() * 8;
    ctx.fillStyle = `hsl(${hue}, 40%, ${light}%)`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  bleedAlphaEdges(ctx, size, 3);
  return finalizeCanvasTexture(canvas, true);
}

export function createFoliageTextures(seed: number): FoliageTextureSet {
  const broadleafMap = createBroadleafClusterTexture(seed);
  const bushLeafMap = createBushLeafTexture(seed);
  const palmFrondMap = createPalmFrondTexture(seed);
  const fernFrondMap = createFernFrondTexture(seed);
  const lodTreeMap = createLodTreeTexture(seed);

  return {
    broadleafMap,
    bushLeafMap,
    palmFrondMap,
    fernFrondMap,
    lodTreeMap,
    dispose: () => {
      broadleafMap.dispose();
      bushLeafMap.dispose();
      palmFrondMap.dispose();
      fernFrondMap.dispose();
      lodTreeMap.dispose();
    },
  };
}
