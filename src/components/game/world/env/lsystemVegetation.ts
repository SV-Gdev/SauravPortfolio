import * as THREE from 'three';
import { createSeededRandom } from './environmentConfig';

export type VegetationSpecies = 'tallTree' | 'bush' | 'palm' | 'fern';

export interface SpeciesVariantMeshData {
  species: VegetationSpecies;
  variantIndex: number;
  branchGeometry: THREE.BufferGeometry | null;
  leafGeometry: THREE.BufferGeometry;
  lodGeometry: THREE.BufferGeometry;
  approxHeight: number;
}

interface TurtleState {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  radius: number;
  stepLen: number;
  depth: number;
}

interface GeometryBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  windWeights: number[];
  indices: number[];
  vertexCount: number;
}

function createBuilder(): GeometryBuilder {
  return {
    positions: [],
    normals: [],
    uvs: [],
    windWeights: [],
    indices: [],
    vertexCount: 0,
  };
}

function finalizeBuilder(b: GeometryBuilder): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
  geo.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(b.windWeights, 1));
  geo.setIndex(b.indices);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/**
 * Appends a tapered branch cylinder segment with bark UVs and wind hierarchy weight.
 */
function addTaperedSegment(
  b: GeometryBuilder,
  start: THREE.Vector3,
  end: THREE.Vector3,
  quat: THREE.Quaternion,
  rBottom: number,
  rTop: number,
  radialSegs: number,
  vStart: number,
  vEnd: number,
  windStart: number,
  windEnd: number
) {
  const baseIdx = b.vertexCount;
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  if (len < 0.001) return;

  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize();
  const upDir = dir.clone().normalize();
  const slope = (rBottom - rTop) / len;

  for (let row = 0; row <= 1; row++) {
    const center = row === 0 ? start : end;
    const rad = row === 0 ? rBottom : rTop;
    const vCoord = row === 0 ? vStart : vEnd;
    const windW = row === 0 ? windStart : windEnd;

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const radialDir = new THREE.Vector3()
        .addScaledVector(right, cosT)
        .addScaledVector(forward, sinT);

      const px = center.x + radialDir.x * rad;
      const py = center.y + radialDir.y * rad;
      const pz = center.z + radialDir.z * rad;

      const n = radialDir.clone().addScaledVector(upDir, slope).normalize();

      b.positions.push(px, py, pz);
      b.normals.push(n.x, n.y, n.z);
      b.uvs.push(u, vCoord);
      b.windWeights.push(windW);
      b.vertexCount++;
    }
  }

  const ringStride = radialSegs + 1;
  for (let s = 0; s < radialSegs; s++) {
    const a = baseIdx + s;
    const bIdx = baseIdx + s + 1;
    const c = baseIdx + ringStride + s;
    const d = baseIdx + ringStride + s + 1;
    b.indices.push(a, bIdx, d, a, d, c);
  }
}

/**
 * Adds a 3D crossed-card leaf cluster at a branch tip for volumetric foliage.
 */
function addLeafClusterCards(
  b: GeometryBuilder,
  origin: THREE.Vector3,
  branchQuat: THREE.Quaternion,
  cardWidth: number,
  cardHeight: number,
  cardCount: number,
  baseWind: number,
  rng: () => number
) {
  const localNormal = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const euler = new THREE.Euler();

  for (let c = 0; c < cardCount; c++) {
    const yaw = (c / cardCount) * Math.PI * 2 + (rng() - 0.5) * 0.6;
    const pitch = (rng() - 0.35) * 0.95;
    const roll = (rng() - 0.5) * 0.6;
    euler.set(pitch, yaw, roll, 'YXZ');
    rot.copy(branchQuat).multiply(new THREE.Quaternion().setFromEuler(euler));

    const w = cardWidth * (0.85 + rng() * 0.3);
    const h = cardHeight * (0.85 + rng() * 0.3);
    const baseIdx = b.vertexCount;

    // 4 vertices: bottom attached near stem (baseWind), top tips flutter most (1.0)
    const corners: [number, number, number, number, number][] = [
      [-w * 0.5, 0, 0, 0, baseWind],
      [w * 0.5, 0, 0, 1, baseWind],
      [w * 0.5, h, 0, 1, 1.0],
      [-w * 0.5, h, 0, 0, 1.0],
    ];

    localNormal.set(0, 0.25, 1).normalize().applyQuaternion(rot);

    for (const [lx, ly, u, v, ww] of [
      [-w * 0.5, -h * 0.08, 0, 0, baseWind],
      [w * 0.5, -h * 0.08, 1, 0, baseWind],
      [w * 0.5, h * 0.92, 1, 1, Math.min(1.0, baseWind + 0.38)],
      [-w * 0.5, h * 0.92, 0, 1, Math.min(1.0, baseWind + 0.38)],
    ]) {
      pos.set(lx, ly, 0).applyQuaternion(rot).add(origin);
      b.positions.push(pos.x, pos.y, pos.z);
      b.normals.push(localNormal.x, localNormal.y, localNormal.z);
      b.uvs.push(u, v);
      b.windWeights.push(ww);
      b.vertexCount++;
    }

    void corners;
    b.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }
}

/**
 * Adds a V-folded curved arching frond strip (for palms and ferns) so fronds have real 3D curvature.
 */
function addArchingFrond(
  b: GeometryBuilder,
  origin: THREE.Vector3,
  initialQuat: THREE.Quaternion,
  length: number,
  width: number,
  archDrop: number,
  segments: number,
  baseWind: number
) {
  const baseIdx = b.vertexCount;
  const cursor = origin.clone();
  const q = initialQuat.clone();
  const segLen = length / segments;
  const pitchStep = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const w = width * (0.45 + Math.sin(t * Math.PI * 0.85 + 0.25) * 0.55);
    const vFold = w * 0.14;
    const windW = THREE.MathUtils.lerp(baseWind, 1.0, t);

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q);

    // 3 verts per cross-section (left edge, center spine, right edge) for V-fold depth
    const leftPt = cursor.clone().addScaledVector(right, -w * 0.5).addScaledVector(up, vFold);
    const midPt = cursor.clone();
    const rightPt = cursor.clone().addScaledVector(right, w * 0.5).addScaledVector(up, vFold);

    const nLeft = up.clone().addScaledVector(right, -0.22).normalize();
    const nMid = up.clone().normalize();
    const nRight = up.clone().addScaledVector(right, 0.22).normalize();

    b.positions.push(
      leftPt.x, leftPt.y, leftPt.z,
      midPt.x, midPt.y, midPt.z,
      rightPt.x, rightPt.y, rightPt.z
    );
    b.normals.push(
      nLeft.x, nLeft.y, nLeft.z,
      nMid.x, nMid.y, nMid.z,
      nRight.x, nRight.y, nRight.z
    );
    b.uvs.push(0, t, 0.5, t, 1, t);
    b.windWeights.push(windW, windW, windW);
    b.vertexCount += 3;

    if (i < segments) {
      const fwd = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      cursor.addScaledVector(fwd, segLen);
      pitchStep.setFromAxisAngle(xAxis, archDrop / segments);
      q.multiply(pitchStep);
    }
  }

  for (let i = 0; i < segments; i++) {
    const r0 = baseIdx + i * 3;
    const r1 = baseIdx + (i + 1) * 3;
    // Left half quad
    b.indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    // Right half quad
    b.indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
  }
}

/**
 * Stochastic L-system string rewriter with weighted production rules.
 */
function expandLSystem(
  axiom: string,
  rules: Record<string, { weight: number; out: string }[]>,
  iterations: number,
  rng: () => number
): string {
  let current = axiom;
  for (let iter = 0; iter < iterations; iter++) {
    let next = '';
    for (let i = 0; i < current.length; i++) {
      const ch = current[i];
      const options = rules[ch];
      if (!options) {
        next += ch;
        continue;
      }
      const totalW = options.reduce((acc, o) => acc + o.weight, 0);
      let roll = rng() * totalW;
      let picked = options[0].out;
      for (const opt of options) {
        roll -= opt.weight;
        if (roll <= 0) {
          picked = opt.out;
          break;
        }
      }
      next += picked;
    }
    current = next;
  }
  return current;
}

function createCrossCardLod(width: number, height: number): THREE.BufferGeometry {
  const b = createBuilder();
  const planes = [0, Math.PI / 2];
  for (const yaw of planes) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const hw = width * 0.5;
    const baseIdx = b.vertexCount;
    b.positions.push(
      -hw * c, 0, -hw * s,
      hw * c, 0, hw * s,
      hw * c, height, hw * s,
      -hw * c, height, -hw * s
    );
    const nx = -s;
    const nz = c;
    b.normals.push(nx, 0.2, nz, nx, 0.2, nz, nx, 0.2, nz, nx, 0.2, nz);
    b.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    b.windWeights.push(0, 0, 0.5, 0.5);
    b.vertexCount += 4;
    b.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }
  return finalizeBuilder(b);
}

function generateTallTreeVariant(
  variantIndex: number,
  rng: () => number
): SpeciesVariantMeshData {
  const rules: Record<string, { weight: number; out: string }[]> = {
    A: [
      { weight: 0.38, out: 'F[&+FLB][&-FLB][/^^FA]' },
      { weight: 0.34, out: 'F[&+FA][\\-FB][^+FLB]' },
      { weight: 0.28, out: 'F[/&FA][\\+FLB][^-FA]' },
    ],
    B: [
      { weight: 0.5, out: 'F[+FL][-FL]^FL' },
      { weight: 0.5, out: 'F[&FL][^FL][+L][-L]' },
    ],
  };

  const lstr = expandLSystem('FFA', rules, 3, rng);
  const branches = createBuilder();
  const leaves = createBuilder();

  const stack: TurtleState[] = [];
  let state: TurtleState = {
    pos: new THREE.Vector3(0, 0, 0),
    quat: new THREE.Quaternion(),
    radius: 0.34 + rng() * 0.08,
    stepLen: 1.75 + rng() * 0.35,
    depth: 0,
  };

  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);
  const rotQ = new THREE.Quaternion();
  let maxY = 0;

  for (let i = 0; i < lstr.length; i++) {
    const ch = lstr[i];
    const jitter = () => 0.78 + rng() * 0.44;

    if (ch === 'F') {
      const nextPos = state.pos.clone();
      const forward = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quat);
      const len = state.stepLen * (state.depth === 0 ? 1.15 : 0.88 + rng() * 0.22);
      nextPos.addScaledVector(forward, len);

      const rNext = Math.max(0.035, state.radius * (state.depth === 0 ? 0.82 : 0.7));
      const radialSegs = state.depth <= 1 ? 7 : state.depth === 2 ? 5 : 4;
      const w0 = Math.min(0.45, Math.max(0, state.pos.y / 13) * 0.42);
      const w1 = Math.min(0.55, Math.max(0, nextPos.y / 13) * 0.48 + state.depth * 0.05);

      addTaperedSegment(
        branches,
        state.pos,
        nextPos,
        state.quat,
        state.radius * (state.pos.y < 0.05 ? 1.32 : 1.0),
        rNext,
        radialSegs,
        state.pos.y * 0.6,
        nextPos.y * 0.6,
        w0,
        w1
      );

      state.pos.copy(nextPos);
      state.radius = rNext;
      state.stepLen *= 0.83;
      state.depth++;
      if (nextPos.y > maxY) maxY = nextPos.y;

      // Natural slight organic bend upward/outward
      rotQ.setFromAxisAngle(axisX, (rng() - 0.5) * 0.14);
      state.quat.multiply(rotQ);
    } else if (ch === '+') {
      rotQ.setFromAxisAngle(axisZ, (0.48 + rng() * 0.25) * jitter());
      state.quat.multiply(rotQ);
    } else if (ch === '-') {
      rotQ.setFromAxisAngle(axisZ, -(0.48 + rng() * 0.25) * jitter());
      state.quat.multiply(rotQ);
    } else if (ch === '&') {
      rotQ.setFromAxisAngle(axisX, (0.46 + rng() * 0.26) * jitter());
      state.quat.multiply(rotQ);
    } else if (ch === '^') {
      rotQ.setFromAxisAngle(axisX, -(0.35 + rng() * 0.22) * jitter());
      state.quat.multiply(rotQ);
    } else if (ch === '/') {
      rotQ.setFromAxisAngle(axisY, (1.1 + rng() * 0.8) * jitter());
      state.quat.multiply(rotQ);
    } else if (ch === '\\') {
      rotQ.setFromAxisAngle(axisY, -(1.1 + rng() * 0.8) * jitter());
      state.quat.multiply(rotQ);
    } else if (ch === '[') {
      stack.push({
        pos: state.pos.clone(),
        quat: state.quat.clone(),
        radius: state.radius,
        stepLen: state.stepLen,
        depth: state.depth,
      });
    } else if (ch === ']') {
      const popped = stack.pop();
      if (popped) state = popped;
    } else if (ch === 'L') {
      const baseWind = Math.min(0.65, Math.max(0.25, state.pos.y / 11) * 0.55);
      addLeafClusterCards(
        leaves,
        state.pos,
        state.quat,
        2.15 + rng() * 0.65,
        2.15 + rng() * 0.65,
        3,
        baseWind,
        rng
      );
    }
  }

  return {
    species: 'tallTree',
    variantIndex,
    branchGeometry: finalizeBuilder(branches),
    leafGeometry: finalizeBuilder(leaves),
    lodGeometry: createCrossCardLod(5.8, Math.max(8.5, maxY + 1.5)),
    approxHeight: Math.max(8.5, maxY + 1.2),
  };
}

function generateBushVariant(
  variantIndex: number,
  rng: () => number
): SpeciesVariantMeshData {
  const rules: Record<string, { weight: number; out: string }[]> = {
    B: [
      { weight: 0.55, out: 'F[+FL][-FL][^FL]' },
      { weight: 0.45, out: 'F[/+FL][\\-FL]FB' },
    ],
  };

  const lstr = expandLSystem('[&+B][/&-B][\\++&B][--&B][&B]', rules, 2, rng);
  const branches = createBuilder();
  const leaves = createBuilder();
  const stack: TurtleState[] = [];

  let state: TurtleState = {
    pos: new THREE.Vector3(0, 0, 0),
    quat: new THREE.Quaternion(),
    radius: 0.085,
    stepLen: 0.58 + rng() * 0.14,
    depth: 0,
  };

  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);
  const rotQ = new THREE.Quaternion();
  let maxY = 1.6;

  for (let i = 0; i < lstr.length; i++) {
    const ch = lstr[i];
    if (ch === 'F') {
      const nextPos = state.pos.clone();
      const fwd = new THREE.Vector3(0, 1, 0).applyQuaternion(state.quat);
      nextPos.addScaledVector(fwd, state.stepLen);
      const rNext = Math.max(0.018, state.radius * 0.68);
      addTaperedSegment(
        branches,
        state.pos,
        nextPos,
        state.quat,
        state.radius,
        rNext,
        5,
        state.pos.y,
        nextPos.y,
        Math.min(0.35, state.pos.y * 0.18),
        Math.min(0.5, nextPos.y * 0.25)
      );
      state.pos.copy(nextPos);
      state.radius = rNext;
      state.stepLen *= 0.84;
      state.depth++;
      if (nextPos.y > maxY) maxY = nextPos.y;
    } else if (ch === '+') {
      rotQ.setFromAxisAngle(axisZ, 0.55 + rng() * 0.35);
      state.quat.multiply(rotQ);
    } else if (ch === '-') {
      rotQ.setFromAxisAngle(axisZ, -(0.55 + rng() * 0.35));
      state.quat.multiply(rotQ);
    } else if (ch === '&') {
      rotQ.setFromAxisAngle(axisX, 0.52 + rng() * 0.32);
      state.quat.multiply(rotQ);
    } else if (ch === '^') {
      rotQ.setFromAxisAngle(axisX, -(0.3 + rng() * 0.25));
      state.quat.multiply(rotQ);
    } else if (ch === '/') {
      rotQ.setFromAxisAngle(axisY, 1.3 + rng() * 0.9);
      state.quat.multiply(rotQ);
    } else if (ch === '\\') {
      rotQ.setFromAxisAngle(axisY, -(1.3 + rng() * 0.9));
      state.quat.multiply(rotQ);
    } else if (ch === '[') {
      stack.push({
        pos: state.pos.clone(),
        quat: state.quat.clone(),
        radius: state.radius,
        stepLen: state.stepLen,
        depth: state.depth,
      });
    } else if (ch === ']') {
      const popped = stack.pop();
      if (popped) state = popped;
    } else if (ch === 'L') {
      addLeafClusterCards(
        leaves,
        state.pos,
        state.quat,
        1.15 + rng() * 0.35,
        1.15 + rng() * 0.35,
        3,
        0.55,
        rng
      );
    }
  }

  return {
    species: 'bush',
    variantIndex,
    branchGeometry: finalizeBuilder(branches),
    leafGeometry: finalizeBuilder(leaves),
    lodGeometry: createCrossCardLod(2.2, maxY + 0.5),
    approxHeight: maxY + 0.4,
  };
}

function generatePalmVariant(
  variantIndex: number,
  rng: () => number
): SpeciesVariantMeshData {
  const trunk = createBuilder();
  const fronds = createBuilder();

  // Stochastic curved L-system trunk: T -> F T
  const segCount = 7;
  const totalHeight = 6.4 + rng() * 2.2;
  const segLen = totalHeight / segCount;
  let pos = new THREE.Vector3(0, 0, 0);
  let quat = new THREE.Quaternion();
  const bendAxis = new THREE.Vector3(rng() - 0.5, 0, rng() - 0.5).normalize();
  if (bendAxis.lengthSq() < 0.01) bendAxis.set(1, 0, 0);
  const bendRate = 0.035 + rng() * 0.045;
  const qStep = new THREE.Quaternion();

  let r = 0.24 + rng() * 0.05;
  for (let i = 0; i < segCount; i++) {
    const fwd = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    const nextPos = pos.clone().addScaledVector(fwd, segLen);
    const rNext = Math.max(0.11, r * 0.9);
    addTaperedSegment(
      trunk,
      pos,
      nextPos,
      quat,
      i === 0 ? r * 1.25 : r,
      rNext,
      7,
      i * 0.9,
      (i + 1) * 0.9,
      (i / segCount) * 0.35,
      ((i + 1) / segCount) * 0.45
    );
    pos = nextPos;
    r = rNext;
    qStep.setFromAxisAngle(bendAxis, bendRate * (0.7 + rng() * 0.6));
    quat = quat.clone().multiply(qStep);
  }

  // Crown of phyllotaxis-spiraled arching palm fronds
  const frondCount = 11 + Math.floor(rng() * 3);
  const goldenAngle = 2.399963;
  const euler = new THREE.Euler();
  for (let f = 0; f < frondCount; f++) {
    const tier = f / frondCount;
    const yaw = f * goldenAngle + (rng() - 0.5) * 0.2;
    const tilt = 0.42 + tier * 0.65 + (rng() - 0.5) * 0.14;
    euler.set(tilt, yaw, 0, 'YXZ');
    const frondQuat = quat.clone().multiply(new THREE.Quaternion().setFromEuler(euler));

    addArchingFrond(
      fronds,
      pos,
      frondQuat,
      2.65 + rng() * 0.65,
      1.35 + rng() * 0.25,
      1.25 + tier * 0.55,
      5,
      0.52
    );
  }

  return {
    species: 'palm',
    variantIndex,
    branchGeometry: finalizeBuilder(trunk),
    leafGeometry: finalizeBuilder(fronds),
    lodGeometry: createCrossCardLod(4.2, totalHeight + 1.2),
    approxHeight: totalHeight + 1.0,
  };
}

function generateFernVariant(
  variantIndex: number,
  rng: () => number
): SpeciesVariantMeshData {
  const fronds = createBuilder();
  const frondCount = 8 + Math.floor(rng() * 3);
  const baseOrigin = new THREE.Vector3(0, 0.04, 0);
  const euler = new THREE.Euler();

  for (let f = 0; f < frondCount; f++) {
    const ring = f < 4 ? 0 : 1;
    const yaw = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const tilt = ring === 0 ? 0.48 + rng() * 0.22 : 0.88 + rng() * 0.28;
    euler.set(tilt, yaw, (rng() - 0.5) * 0.2, 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(euler);

    addArchingFrond(
      fronds,
      baseOrigin,
      q,
      1.15 + rng() * 0.4,
      0.64 + rng() * 0.16,
      0.75 + ring * 0.35,
      4,
      0.22
    );
  }

  return {
    species: 'fern',
    variantIndex,
    branchGeometry: null,
    leafGeometry: finalizeBuilder(fronds),
    lodGeometry: createCrossCardLod(1.6, 1.1),
    approxHeight: 1.1,
  };
}

export function generateAllSpeciesVariants(seed: number): Record<VegetationSpecies, SpeciesVariantMeshData[]> {
  const rng = createSeededRandom(seed);
  const tallTree: SpeciesVariantMeshData[] = [];
  const bush: SpeciesVariantMeshData[] = [];
  const palm: SpeciesVariantMeshData[] = [];
  const fern: SpeciesVariantMeshData[] = [];

  for (let v = 0; v < 3; v++) tallTree.push(generateTallTreeVariant(v, rng));
  for (let v = 0; v < 3; v++) bush.push(generateBushVariant(v, rng));
  for (let v = 0; v < 2; v++) palm.push(generatePalmVariant(v, rng));
  for (let v = 0; v < 2; v++) fern.push(generateFernVariant(v, rng));

  return { tallTree, bush, palm, fern };
}
