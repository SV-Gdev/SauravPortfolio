import * as THREE from 'three';
import {
  createSeededRandom,
  ENVIRONMENT_CONFIG,
  getInteractiveExclusionZones,
  getRoadCenterX,
} from './environmentConfig';
import { VegetationSpecies } from './lsystemVegetation';

export type ScatterKind = VegetationSpecies | 'grass' | 'rock';

export interface ScatterPlacement {
  kind: ScatterKind;
  variantIndex: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX: number;
  rotZ: number;
  scale: number;
  color: THREE.Color;
  phase: number;
}

interface BridsonPassConfig {
  kind: ScatterKind;
  variantCount: number;
  minRadius: number;
  maxRadius: number;
  roadClearance: number;
  outerLimit: number;
  scaleRange: [number, number];
  yOffset: number;
  tiltRange: number;
  /** Higher weight => denser further out, sparser near road edge */
  radialRampStrength: number;
  avoidList?: { x: number; z: number; radius: number }[];
  colorFn: (rng: () => number, radialFactor: number) => THREE.Color;
}

/**
 * Checks road bounds, interactive billboard/collectible/gate zones,
 * and sightline cones from the road toward each billboard.
 */
function createClearanceChecker() {
  const exclusions = getInteractiveExclusionZones();
  const roadHalf = ENVIRONMENT_CONFIG.road.halfWidth;

  return (x: number, z: number, roadPad: number, extraPad = 0): boolean => {
    const roadCenter = getRoadCenterX(z);
    if (Math.abs(x - roadCenter) < roadHalf + roadPad) {
      return false;
    }

    for (let i = 0; i < exclusions.length; i++) {
      const ex = exclusions[i];
      const dx = x - ex.x;
      const dz = z - ex.z;
      const r = ex.radius + extraPad;
      if (dx * dx + dz * dz < r * r) {
        return false;
      }
    }

    return true;
  };
}

/**
 * Bridson's Poisson disk sampling with variable radial density
 * (sparse near the road edge, progressively denser further into the jungle).
 */
function runBridsonPass(
  pass: BridsonPassConfig,
  densityScale: number,
  seed: number,
  isClear: (x: number, z: number, roadPad: number, extraPad?: number) => boolean
): ScatterPlacement[] {
  const rng = createSeededRandom(seed);
  const xMin = -pass.outerLimit;
  const xMax = pass.outerLimit;
  const zMin = ENVIRONMENT_CONFIG.road.endZ;
  const zMax = ENVIRONMENT_CONFIG.road.startZ;
  const width = xMax - xMin;
  const height = zMax - zMin;

  const densityFactor = Math.max(0.35, Math.sqrt(densityScale));
  const effectiveMinR = pass.minRadius / densityFactor;
  const effectiveMaxR = pass.maxRadius / densityFactor;
  const cellSize = effectiveMinR / Math.SQRT2;
  const cols = Math.ceil(width / cellSize);
  const rows = Math.ceil(height / cellSize);
  const grid = new Int32Array(cols * rows).fill(-1);

  const samples: { x: number; z: number; r: number; radialFactor: number }[] = [];
  const active: number[] = [];
  const searchCells = Math.ceil(effectiveMaxR / cellSize) + 1;
  const kCandidates = 22;

  const getRadialFactor = (x: number, z: number) => {
    const roadCenter = getRoadCenterX(z);
    const distFromEdge = Math.max(
      0,
      Math.abs(x - roadCenter) - (ENVIRONMENT_CONFIG.road.halfWidth + pass.roadClearance)
    );
    return Math.min(1, distFromEdge / 18);
  };

  const localSpacing = (radialFactor: number) => {
    // Low density (large spacing) near road edge, rising density (smaller spacing) further out
    const t = Math.pow(radialFactor, 0.85) * pass.radialRampStrength;
    return THREE.MathUtils.lerp(effectiveMaxR, effectiveMinR, t);
  };

  const fitsGrid = (cx: number, cz: number, rCandidate: number): boolean => {
    if (cx < xMin || cx > xMax || cz < zMin || cz > zMax) return false;
    if (!isClear(cx, cz, pass.roadClearance, pass.kind === 'grass' ? 0 : 0.8)) {
      return false;
    }

    if (pass.avoidList) {
      for (let i = 0; i < pass.avoidList.length; i++) {
        const av = pass.avoidList[i];
        const dx = cx - av.x;
        const dz = cz - av.z;
        if (dx * dx + dz * dz < av.radius * av.radius) return false;
      }
    }

    const gx = Math.floor((cx - xMin) / cellSize);
    const gz = Math.floor((cz - zMin) / cellSize);
    const minGX = Math.max(0, gx - searchCells);
    const maxGX = Math.min(cols - 1, gx + searchCells);
    const minGZ = Math.max(0, gz - searchCells);
    const maxGZ = Math.min(rows - 1, gz + searchCells);

    for (let rz = minGZ; rz <= maxGZ; rz++) {
      const rowOffset = rz * cols;
      for (let rx = minGX; rx <= maxGX; rx++) {
        const sIdx = grid[rowOffset + rx];
        if (sIdx === -1) continue;
        const other = samples[sIdx];
        const minDist = Math.max(rCandidate, other.r);
        const dx = cx - other.x;
        const dz = cz - other.z;
        if (dx * dx + dz * dz < minDist * minDist) {
          return false;
        }
      }
    }
    return true;
  };

  const insertSample = (x: number, z: number, r: number, radialFactor: number) => {
    const idx = samples.length;
    samples.push({ x, z, r, radialFactor });
    active.push(idx);
    const gx = Math.min(cols - 1, Math.max(0, Math.floor((x - xMin) / cellSize)));
    const gz = Math.min(rows - 1, Math.max(0, Math.floor((z - zMin) / cellSize)));
    grid[gz * cols + gx] = idx;
  };

  // Seed initial points on both left and right sides along the road so Bridson fills both banks evenly
  for (const side of [-1, 1]) {
    for (let z = zMax - 8; z >= zMin + 8; z -= 26) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const x = side * (ENVIRONMENT_CONFIG.road.halfWidth + pass.roadClearance + 2 + rng() * (pass.outerLimit - 14));
        const sz = z + (rng() - 0.5) * 16;
        const rf = getRadialFactor(x, sz);
        const r = localSpacing(rf);
        if (fitsGrid(x, sz, r)) {
          insertSample(x, sz, r, rf);
          break;
        }
      }
    }
  }

  while (active.length > 0) {
    const activePick = Math.floor(rng() * active.length);
    const base = samples[active[activePick]];
    let accepted = false;

    for (let c = 0; c < kCandidates; c++) {
      const angle = rng() * Math.PI * 2;
      const dist = base.r * (1.0 + rng());
      const cx = base.x + Math.cos(angle) * dist;
      const cz = base.z + Math.sin(angle) * dist;
      const rf = getRadialFactor(cx, cz);
      const rCand = localSpacing(rf);

      if (fitsGrid(cx, cz, rCand)) {
        insertSample(cx, cz, rCand, rf);
        accepted = true;
        break;
      }
    }

    if (!accepted) {
      active[activePick] = active[active.length - 1];
      active.pop();
    }
  }

  // Convert Bridson samples into final placements with randomized rotation & scale
  const results: ScatterPlacement[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    // Thin out very near the road edge probabilistically for a soft organic transition
    if (s.radialFactor < 0.12 && rng() < 0.32) continue;

    const [sMin, sMax] = pass.scaleRange;
    const scale = sMin + rng() * (sMax - sMin);
    const tilt = pass.tiltRange;

    results.push({
      kind: pass.kind,
      variantIndex: Math.floor(rng() * pass.variantCount),
      x: s.x,
      y: pass.yOffset,
      z: s.z,
      rotY: rng() * Math.PI * 2,
      rotX: (rng() - 0.5) * tilt,
      rotZ: (rng() - 0.5) * tilt,
      scale,
      color: pass.colorFn(rng, s.radialFactor),
      phase: rng() * Math.PI * 2,
    });
  }

  return results;
}

export function generatePoissonJungleScatter(
  seed: number,
  densityScale: number
): ScatterPlacement[] {
  const isClear = createClearanceChecker();
  const { density, road } = ENVIRONMENT_CONFIG;

  // 1. Tall canopy trees
  const tallTrees = runBridsonPass(
    {
      kind: 'tallTree',
      variantCount: 3,
      minRadius: 5.8,
      maxRadius: 11.2,
      roadClearance: 4.6,
      outerLimit: road.jungleOuterWidth,
      scaleRange: [0.82, 1.38],
      yOffset: -0.22,
      tiltRange: 0.06,
      radialRampStrength: 1.0,
      colorFn: (rng) =>
        new THREE.Color().setHSL(0.24 + (rng() - 0.5) * 0.05, 0.38 + rng() * 0.15, 0.36 + rng() * 0.16),
    },
    density.global * density.tallTree * densityScale,
    seed + 101,
    isClear
  );

  const trunkAvoid = tallTrees.map((t) => ({ x: t.x, z: t.z, radius: 1.95 }));

  // 2. Tropical palms
  const palms = runBridsonPass(
    {
      kind: 'palm',
      variantCount: 2,
      minRadius: 5.6,
      maxRadius: 10.5,
      roadClearance: 3.6,
      outerLimit: road.jungleOuterWidth - 2,
      scaleRange: [0.85, 1.32],
      yOffset: -0.22,
      tiltRange: 0.08,
      radialRampStrength: 0.92,
      avoidList: trunkAvoid,
      colorFn: (rng) =>
        new THREE.Color().setHSL(0.25 + (rng() - 0.5) * 0.04, 0.42 + rng() * 0.14, 0.4 + rng() * 0.14),
    },
    density.global * density.palm * densityScale,
    seed + 202,
    isClear
  );

  const canopyAvoid = [
    ...trunkAvoid,
    ...palms.map((p) => ({ x: p.x, z: p.z, radius: 1.6 })),
  ];

  // 3. Understory bushes
  const bushes = runBridsonPass(
    {
      kind: 'bush',
      variantCount: 3,
      minRadius: 3.4,
      maxRadius: 6.8,
      roadClearance: 2.3,
      outerLimit: road.jungleOuterWidth - 4,
      scaleRange: [0.8, 1.35],
      yOffset: -0.18,
      tiltRange: 0.08,
      radialRampStrength: 0.95,
      avoidList: canopyAvoid,
      colorFn: (rng) =>
        new THREE.Color().setHSL(0.23 + (rng() - 0.5) * 0.06, 0.4 + rng() * 0.16, 0.34 + rng() * 0.15),
    },
    density.global * density.bush * densityScale,
    seed + 303,
    isClear
  );

  // 4. Jungle ferns
  const ferns = runBridsonPass(
    {
      kind: 'fern',
      variantCount: 2,
      minRadius: 2.6,
      maxRadius: 5.4,
      roadClearance: 1.75,
      outerLimit: 34,
      scaleRange: [0.8, 1.35],
      yOffset: -0.1,
      tiltRange: 0.1,
      radialRampStrength: 0.85,
      avoidList: canopyAvoid,
      colorFn: (rng) =>
        new THREE.Color().setHSL(0.26 + (rng() - 0.5) * 0.05, 0.46 + rng() * 0.14, 0.38 + rng() * 0.14),
    },
    density.global * density.fern * densityScale,
    seed + 404,
    isClear
  );

  // 5. Roadside & jungle rocks
  const rocks = runBridsonPass(
    {
      kind: 'rock',
      variantCount: 2,
      minRadius: 4.5,
      maxRadius: 8.6,
      roadClearance: 1.65,
      outerLimit: 32,
      scaleRange: [0.55, 1.65],
      yOffset: -0.18,
      tiltRange: 0.25,
      radialRampStrength: 0.55,
      avoidList: canopyAvoid,
      colorFn: (rng) =>
        new THREE.Color().setHSL(0.08 + rng() * 0.04, 0.08 + rng() * 0.08, 0.78 + rng() * 0.2),
    },
    density.global * density.rock * densityScale,
    seed + 505,
    isClear
  );

  const rockAndTreeAvoid = [
    ...canopyAvoid.map((a) => ({ x: a.x, z: a.z, radius: 1.0 })),
    ...rocks.map((r) => ({ x: r.x, z: r.z, radius: 0.9 * r.scale })),
  ];

  // 6. Grass clumps (dense further out, sparse right along road edge)
  const grass = runBridsonPass(
    {
      kind: 'grass',
      variantCount: 2,
      minRadius: 1.55,
      maxRadius: 3.6,
      roadClearance: 1.45,
      outerLimit: 28,
      scaleRange: [0.75, 1.38],
      yOffset: -0.05,
      tiltRange: 0.14,
      radialRampStrength: 0.95,
      avoidList: rockAndTreeAvoid,
      colorFn: (rng) =>
        new THREE.Color().setHSL(0.24 + (rng() - 0.5) * 0.06, 0.42 + rng() * 0.18, 0.34 + rng() * 0.18),
    },
    density.global * density.grass * densityScale,
    seed + 606,
    isClear
  );

  return [...tallTrees, ...palms, ...bushes, ...ferns, ...rocks, ...grass];
}
