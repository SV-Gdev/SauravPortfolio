import * as THREE from 'three';
import { createSeededRandom } from './environmentConfig';

/**
 * Generates multi-blade 3D grass clump geometries with `aWindWeight` attribute
 * (0 at root -> 1 at blade tips) for GPU wind displacement in Step 3.
 */
export function createGrassClumpVariants(seed: number): THREE.BufferGeometry[] {
  const rng = createSeededRandom(seed + 888);
  const variants: THREE.BufferGeometry[] = [];

  for (let v = 0; v < 2; v++) {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const windWeights: number[] = [];
    const indices: number[] = [];
    let vertCount = 0;

    const bladeCount = 9;
    const segments = 3;

    for (let b = 0; b < bladeCount; b++) {
      const yaw = (b / bladeCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const offsetR = rng() * 0.24;
      const ox = Math.cos(yaw) * offsetR;
      const oz = Math.sin(yaw) * offsetR;

      const bladeH = 0.45 + rng() * 0.38;
      const bladeW = 0.055 + rng() * 0.025;
      const bend = 0.18 + rng() * 0.26;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const baseIdx = vertCount;

      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const w = bladeW * (1 - t * 0.88);
        const reach = bend * t * t;
        const cx = ox + cosY * reach;
        const cy = bladeH * t;
        const cz = oz + sinY * reach;

        // Blade tangent perpendicular in XZ
        const tx = -sinY * w * 0.5;
        const tz = cosY * w * 0.5;

        const nx = cosY * 0.45;
        const ny = 0.88;
        const nz = sinY * 0.45;

        if (s < segments) {
          positions.push(cx - tx, cy, cz - tz, cx + tx, cy, cz + tz);
          normals.push(nx, ny, nz, nx, ny, nz);
          uvs.push(0, t, 1, t);
          windWeights.push(t * t, t * t);
          vertCount += 2;
        } else {
          // Single sharp blade tip vertex
          positions.push(cx, cy, cz);
          normals.push(nx, ny, nz);
          uvs.push(0.5, 1);
          windWeights.push(1.0);
          vertCount += 1;
        }
      }

      for (let s = 0; s < segments - 1; s++) {
        const r0 = baseIdx + s * 2;
        const r1 = baseIdx + (s + 1) * 2;
        indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
      }
      const lastPair = baseIdx + (segments - 1) * 2;
      const tip = lastPair + 2;
      indices.push(lastPair, lastPair + 1, tip);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(windWeights, 1));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    variants.push(geo);
  }

  return variants;
}

/**
 * Generates displaced boulder geometries (upgraded to world-space triplanar PBR in Step 5).
 */
export function createRockVariants(seed: number): THREE.BufferGeometry[] {
  const rng = createSeededRandom(seed + 999);
  const variants: THREE.BufferGeometry[] = [];

  for (let v = 0; v < 2; v++) {
    const geo = new THREE.IcosahedronGeometry(0.85, 2);
    const pos = geo.attributes.position;
    const p1 = rng() * 10;
    const p2 = rng() * 10;
    const sx = 1.05 + rng() * 0.4;
    const sy = 0.62 + rng() * 0.25;
    const sz = 0.95 + rng() * 0.35;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const n =
        Math.sin(x * 2.6 + p1) * Math.cos(y * 2.3 - p2) * 0.22 +
        Math.sin(z * 4.1 + x * 3.1) * 0.1;

      x *= sx * (1 + n);
      y *= sy * (1 + n * 0.8);
      z *= sz * (1 + n);

      // Flatten bottom slightly so rocks embed naturally into soil
      if (y < -0.15) y = -0.15 + (y + 0.15) * 0.35;
      pos.setXYZ(i, x, y, z);
    }

    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    variants.push(geo);
  }

  return variants;
}
