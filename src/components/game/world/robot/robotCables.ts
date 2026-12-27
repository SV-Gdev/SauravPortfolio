import * as THREE from 'three';
import { createSeededRandom, ENVIRONMENT_CONFIG } from '../env/environmentConfig';
import { bakeRestPoseAttributes } from './robotSurfaceShader';

export interface RobotCableAttachment {
  /** Target bone node name in RobotExpressive hierarchy */
  boneName: string;
  /** Geometry built in robot-root rest-pose meters (transformed into bone space on attach) */
  geometry: THREE.BufferGeometry;
  materialKind: 'cable' | 'strap';
}

/**
 * Generates a single TubeGeometry with `aWindWeight` attribute (0 at ends/anchors, peak in middle or tail).
 */
function buildWeightedTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radius: number,
  radialSegments: number,
  windProfile: (t: number) => number
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const windWeights = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const t = uv ? uv.getX(i) : 0;
    windWeights[i] = windProfile(t);
  }
  geo.setAttribute('aWindWeight', new THREE.BufferAttribute(windWeights, 1));
  return geo;
}

/**
 * Builds a flat hanging utility strap ribbon with `aWindWeight` (0 at top buckle -> 1 at free tip).
 */
function buildHangingStrapGeometry(
  topOrigin: THREE.Vector3,
  length: number,
  width: number,
  segments: number,
  sagOutZ: number,
  tiltX: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const windWeights: number[] = [];
  const indices: number[] = [];

  const hw = width * 0.5;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = topOrigin.x + tiltX * t;
    const y = topOrigin.y - length * t;
    const z = topOrigin.z + Math.sin(t * Math.PI * 0.75) * sagOutZ;
    const w = Math.pow(t, 1.35);

    positions.push(x - hw, y, z, x + hw, y, z);
    normals.push(0, 0.15, -1, 0, 0.15, -1);
    uvs.push(0, t, 1, t);
    windWeights.push(w, w);
  }

  for (let i = 0; i < segments; i++) {
    const r0 = i * 2;
    const r1 = (i + 1) * 2;
    indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aWindWeight', new THREE.Float32BufferAttribute(windWeights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates seeded stochastic L-system branching cable bundles along the neck and backpack,
 * plus loose hanging cables and utility straps that respond to the shared jungle wind.
 */
export function generateRobotCablesAndStraps(isHighQuality: boolean): RobotCableAttachment[] {
  const rng = createSeededRandom(ENVIRONMENT_CONFIG.seed + 31415);
  const attachments: RobotCableAttachment[] = [];

  const tubSegs = isHighQuality ? 28 : 12;
  const radSegs = isHighQuality ? 10 : 6;

  // Stochastic L-system rewrite for cable bundle branching: C -> F[+B]F[-B]C
  const rewriteCables = (axiom: string, iters: number) => {
    let s = axiom;
    for (let it = 0; it < iters; it++) {
      let next = '';
      for (const ch of s) {
        if (ch === 'C') {
          next += rng() < 0.55 ? 'F[+B]F[-B]C' : 'F[-B]F[+B]C';
        } else if (ch === 'B') {
          next += rng() < 0.5 ? 'F[+B]' : 'F';
        } else {
          next += ch;
        }
      }
      s = next;
    }
    return s;
  };

  // 1. Neck & dorsal collar branching L-system cable bundles (left & right of neck)
  for (const side of [-1, 1]) {
    const lstr = rewriteCables('C', 2);
    const startPt = new THREE.Vector3(side * 0.14, 1.38, -0.14);
    const dir = new THREE.Vector3(side * 0.04, 0.08, -0.02).normalize();
    const stack: { pos: THREE.Vector3; dir: THREE.Vector3; radius: number }[] = [];
    let cursor = startPt.clone();
    let curDir = dir.clone();
    let curR = 0.015;
    let mainPoints: THREE.Vector3[] = [cursor.clone()];

    const flushBranch = (pts: THREE.Vector3[], rad: number, boneName: string, windPeak: number) => {
      if (pts.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = buildWeightedTube(
        curve,
        Math.max(8, Math.round(tubSegs * 0.65)),
        rad,
        radSegs,
        (t) => Math.sin(t * Math.PI) * windPeak
      );
      bakeRestPoseAttributes(geo);
      attachments.push({ boneName, geometry: geo, materialKind: 'cable' });
    };

    for (const ch of lstr) {
      if (ch === 'F') {
        const nextPt = cursor.clone().addScaledVector(curDir, 0.075 + rng() * 0.025);
        // Curve naturally around back of neck toward skull base
        curDir.x += -side * 0.12;
        curDir.y += 0.18;
        curDir.z += 0.08;
        curDir.normalize();
        mainPoints.push(nextPt.clone());
        cursor = nextPt;
      } else if (ch === '+') {
        curDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.35 + rng() * 0.25);
      } else if (ch === '-') {
        curDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), -(0.35 + rng() * 0.25));
      } else if (ch === '[') {
        stack.push({ pos: cursor.clone(), dir: curDir.clone(), radius: curR });
        mainPoints = [cursor.clone()];
        curR = Math.max(0.0075, curR * 0.7);
      } else if (ch === ']') {
        flushBranch(mainPoints, curR, 'Neck', 0.12);
        const pop = stack.pop();
        if (pop) {
          cursor = pop.pos;
          curDir = pop.dir;
          curR = pop.radius;
        }
        mainPoints = [cursor.clone()];
      }
    }
    flushBranch(mainPoints, curR, 'Neck', 0.1);
  }

  // 2. Backpack branching hydraulic/power cable bundles (anchored to Body/Torso, with loose hanging sag!)
  const backpackLoops: {
    start: THREE.Vector3;
    mid1: THREE.Vector3;
    mid2: THREE.Vector3;
    end: THREE.Vector3;
    rad: number;
    windPeak: number;
  }[] = [
    // Left hanging power loop
    {
      start: new THREE.Vector3(0.21, 1.32, -0.34),
      mid1: new THREE.Vector3(0.32, 1.06, -0.46),
      mid2: new THREE.Vector3(0.26, 0.86, -0.39),
      end: new THREE.Vector3(0.16, 0.94, -0.26),
      rad: 0.017,
      windPeak: 0.85,
    },
    // Right hanging power loop
    {
      start: new THREE.Vector3(-0.21, 1.32, -0.34),
      mid1: new THREE.Vector3(-0.32, 1.04, -0.47),
      mid2: new THREE.Vector3(-0.25, 0.84, -0.38),
      end: new THREE.Vector3(-0.16, 0.94, -0.26),
      rad: 0.017,
      windPeak: 0.85,
    },
    // Secondary thin braided sub-cable loops (L-system split)
    {
      start: new THREE.Vector3(0.17, 1.24, -0.37),
      mid1: new THREE.Vector3(0.28, 0.96, -0.48),
      mid2: new THREE.Vector3(0.18, 0.78, -0.36),
      end: new THREE.Vector3(0.12, 0.90, -0.28),
      rad: 0.011,
      windPeak: 0.95,
    },
    {
      start: new THREE.Vector3(-0.17, 1.24, -0.37),
      mid1: new THREE.Vector3(-0.28, 0.95, -0.49),
      mid2: new THREE.Vector3(-0.17, 0.77, -0.35),
      end: new THREE.Vector3(-0.12, 0.90, -0.28),
      rad: 0.011,
      windPeak: 0.95,
    },
  ];

  for (const lp of backpackLoops) {
    const curve = new THREE.CatmullRomCurve3([lp.start, lp.mid1, lp.mid2, lp.end]);
    const geo = buildWeightedTube(
      curve,
      tubSegs,
      lp.rad,
      radSegs,
      (t) => Math.pow(Math.sin(t * Math.PI), 1.2) * lp.windPeak
    );
    bakeRestPoseAttributes(geo);
    attachments.push({ boneName: 'Body', geometry: geo, materialKind: 'cable' });
  }

  // 3. Loose wind-blown utility straps hanging from backpack & waist belt
  const strapDefs = [
    { origin: new THREE.Vector3(0.19, 0.95, -0.34), len: 0.34, w: 0.038, sag: -0.04, tilt: 0.04 },
    { origin: new THREE.Vector3(-0.19, 0.95, -0.34), len: 0.31, w: 0.038, sag: -0.035, tilt: -0.035 },
    { origin: new THREE.Vector3(0.28, 0.80, -0.14), len: 0.28, w: 0.034, sag: -0.03, tilt: 0.05 },
  ];

  for (const st of strapDefs) {
    const geo = buildHangingStrapGeometry(
      st.origin,
      st.len,
      st.w,
      isHighQuality ? 12 : 6,
      st.sag,
      st.tilt
    );
    bakeRestPoseAttributes(geo);
    attachments.push({ boneName: 'Body', geometry: geo, materialKind: 'strap' });
  }

  return attachments;
}
