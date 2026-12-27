import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSeededRandom, ENVIRONMENT_CONFIG } from '../env/environmentConfig';
import { bakeRestPoseAttributes } from './robotSurfaceShader';

export type RobotMaterialKey =
  | 'paintedArmor'
  | 'bareMetal'
  | 'rubberJoint'
  | 'visorGlass'
  | 'visorEmissive'
  | 'coreEmissive';

export interface RobotArmorPart {
  boneName: string;
  materialKey: RobotMaterialKey;
  geometry: THREE.BufferGeometry;
}

export interface RobotPistonSpec {
  id: string;
  boneA: string;
  anchorA: THREE.Vector3;
  boneB: string;
  anchorB: THREE.Vector3;
  barrelGeo: THREE.BufferGeometry;
  rodGeo: THREE.BufferGeometry;
}

export interface RobotAssemblyData {
  parts: RobotArmorPart[];
  pistons: RobotPistonSpec[];
  triangleCount: number;
}

interface QualityDetailProfile {
  bevelSegments: number;
  curveSegments: number;
  radialSegments: number;
  sphereSegments: number;
  rivetRows: number;
  rivetRadial: number;
  bellowsRings: number;
}

const HIGH_PROFILE: QualityDetailProfile = {
  bevelSegments: 5,
  curveSegments: 16,
  radialSegments: 24,
  sphereSegments: 20,
  rivetRows: 12,
  rivetRadial: 10,
  bellowsRings: 8,
};

const LOW_PROFILE: QualityDetailProfile = {
  bevelSegments: 3,
  curveSegments: 10,
  radialSegments: 15,
  sphereSegments: 12,
  rivetRows: 5,
  rivetRadial: 7,
  bellowsRings: 5,
};

function countGeoTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.round(geo.index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.round(pos.count / 3) : 0;
}

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  if (!nonIndexed.getAttribute('uv')) {
    const count = nonIndexed.getAttribute('position').count;
    nonIndexed.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only position, normal, uv so mergeGeometries never fails on mismatched attributes
  for (const attrName of Object.keys(nonIndexed.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      nonIndexed.deleteAttribute(attrName);
    }
  }
  return nonIndexed;
}

function createBevelledPlateGeometry(
  w: number,
  h: number,
  depth: number,
  chamfer: number,
  bevelSize: number,
  profile: QualityDetailProfile
): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const c = Math.min(chamfer, hw * 0.45, hh * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hh);
  shape.lineTo(hw - c, -hh);
  shape.lineTo(hw, -hh + c);
  shape.lineTo(hw, hh - c);
  shape.lineTo(hw - c, hh);
  shape.lineTo(-hw + c, hh);
  shape.lineTo(-hw, hh - c);
  shape.lineTo(-hw, -hh + c);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize,
    bevelSegments: profile.bevelSegments,
    curveSegments: profile.curveSegments,
  });
  geo.center();
  return normalizeForMerge(geo);
}

function transformGeo(
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
  m.compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    q,
    new THREE.Vector3(scale[0], scale[1], scale[2])
  );
  const g = normalizeForMerge(geo);
  g.applyMatrix4(m);
  return g;
}

/**
 * Generates ribbed rubber bellows along a segment from p0 to p1.
 */
function buildRibbedJointBellows(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  radius: number,
  profile: QualityDetailProfile
): THREE.BufferGeometry {
  const len = p0.distanceTo(p1);
  const rings = profile.bellowsRings;
  const parts: THREE.BufferGeometry[] = [];
  const dir = new THREE.Vector3().subVectors(p1, p0).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

  for (let i = 0; i < rings; i++) {
    const t = (i + 0.5) / rings;
    const center = p0.clone().lerp(p1, t);
    const r = radius * (i % 2 === 0 ? 1.04 : 0.86);
    const tor = new THREE.TorusGeometry(r, radius * 0.24, profile.rivetRadial, profile.radialSegments);
    tor.rotateX(Math.PI / 2);
    tor.applyQuaternion(q);
    tor.translate(center.x, center.y, center.z);
    parts.push(normalizeForMerge(tor));
  }

  const core = new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, len, profile.radialSegments);
  core.applyQuaternion(q);
  core.translate((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, (p0.z + p1.z) * 0.5);
  parts.push(normalizeForMerge(core));

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Generates a segment armor shell oriented along vector p0 -> p1 with bevelled plates & collar.
 */
function buildLimbArmorShell(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  radiusTop: number,
  radiusBot: number,
  plateWidth: number,
  plateDepth: number,
  profile: QualityDetailProfile,
  rng: () => number
): { armor: THREE.BufferGeometry; frame: THREE.BufferGeometry; rivets: THREE.BufferGeometry } {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const mid = p0.clone().lerp(p1, 0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());

  const armorParts: THREE.BufferGeometry[] = [];
  const frameParts: THREE.BufferGeometry[] = [];
  const rivetParts: THREE.BufferGeometry[] = [];

  // Inner machined steel chassis sleeve
  const sleeve = new THREE.CylinderGeometry(
    radiusTop * 0.86,
    radiusBot * 0.86,
    len * 0.94,
    profile.radialSegments
  );
  sleeve.applyQuaternion(q);
  sleeve.translate(mid.x, mid.y, mid.z);
  frameParts.push(normalizeForMerge(sleeve));

  // Front & rear bevelled armor plates wrapped around limb axis
  const plateLen = len * 0.78;
  for (const sideZ of [-1, 1]) {
    const plate = createBevelledPlateGeometry(
      plateWidth,
      plateLen,
      plateDepth,
      plateWidth * 0.24,
      0.012,
      profile
    );
    const localOffset = new THREE.Vector3(0, 0, sideZ * (radiusTop * 0.72));
    localOffset.applyQuaternion(q);
    plate.applyQuaternion(q);
    plate.translate(mid.x + localOffset.x, mid.y + localOffset.y, mid.z + localOffset.z);
    armorParts.push(plate);
  }

  // Side flank bevelled guard plates
  for (const sideX of [-1, 1]) {
    const sidePlate = createBevelledPlateGeometry(
      plateDepth * 1.4,
      plateLen * 0.82,
      plateWidth * 0.55,
      0.015,
      0.01,
      profile
    );
    const localOffset = new THREE.Vector3(sideX * (radiusTop * 0.78), 0, 0);
    localOffset.applyQuaternion(q);
    sidePlate.applyQuaternion(q);
    sidePlate.translate(mid.x + localOffset.x, mid.y + localOffset.y, mid.z + localOffset.z);
    armorParts.push(sidePlate);
  }

  // Machined joint rings at top & bottom collars
  for (const [pt, rad] of [
    [p0.clone().lerp(p1, 0.1), radiusTop * 0.95],
    [p0.clone().lerp(p1, 0.9), radiusBot * 0.95],
  ] as [THREE.Vector3, number][]) {
    const ring = new THREE.TorusGeometry(rad, 0.016, profile.rivetRadial, profile.radialSegments);
    ring.rotateX(Math.PI / 2);
    ring.applyQuaternion(q);
    ring.translate(pt.x, pt.y, pt.z);
    frameParts.push(normalizeForMerge(ring));
  }

  // Poisson-spaced 3D dome rivets along front/back armor seams
  const rivetCount = Math.max(2, Math.round(profile.rivetRows * 0.65));
  for (let r = 0; r < rivetCount; r++) {
    const ty = -0.35 + (r / Math.max(1, rivetCount - 1)) * 0.7;
    for (const sx of [-1, 1]) {
      const jitter = (rng() - 0.5) * 0.012;
      const dome = new THREE.SphereGeometry(0.011, profile.rivetRadial, Math.max(4, Math.floor(profile.rivetRadial * 0.6)));
      const localPt = new THREE.Vector3(
        sx * (plateWidth * 0.34),
        ty * plateLen + jitter,
        radiusTop * 0.72 + plateDepth * 0.5
      ).applyQuaternion(q);
      dome.translate(mid.x + localPt.x, mid.y + localPt.y, mid.z + localPt.z);
      rivetParts.push(normalizeForMerge(dome));
    }
  }

  const armor = mergeGeometries(armorParts, false);
  const frame = mergeGeometries(frameParts, false);
  const rivets = mergeGeometries(rivetParts, false);
  armorParts.forEach((g) => g.dispose());
  frameParts.forEach((g) => g.dispose());
  rivetParts.forEach((g) => g.dispose());

  return { armor, frame, rivets };
}

/**
 * Generates a complete high-detail (High ~65k tris / Low ~20k tris) rigged armor assembly
 * aligned precisely to RobotExpressive.glb's bone hierarchy in meter coordinates.
 */
export function buildRobotArmorAssembly(isHighQuality: boolean): RobotAssemblyData {
  const profile = isHighQuality ? HIGH_PROFILE : LOW_PROFILE;
  const rng = createSeededRandom(ENVIRONMENT_CONFIG.seed + 9091);
  const parts: RobotArmorPart[] = [];
  const pistons: RobotPistonSpec[] = [];

  const pushPart = (boneName: string, materialKey: RobotMaterialKey, geo: THREE.BufferGeometry) => {
    bakeRestPoseAttributes(geo);
    parts.push({ boneName, materialKey, geometry: geo });
  };

  // ============================================================================
  // 1. TORSO ARMOR, CHEST REACTOR CORE & TWIN-THRUSTER BACKPACK (Bone: Body)
  //    In RobotExpressive (+Z is forward), torso spans Y: [0.74 .. 1.46], X: [-0.32 .. 0.32]
  // ============================================================================
  {
    const torsoArmor: THREE.BufferGeometry[] = [];
    const torsoBare: THREE.BufferGeometry[] = [];
    const torsoRubber: THREE.BufferGeometry[] = [];

    // Main sculpted front breastplate (split left/right pectoral bevelled plates + sternum)
    for (const sx of [-1, 1]) {
      torsoArmor.push(
        transformGeo(
          createBevelledPlateGeometry(0.24, 0.42, 0.14, 0.045, 0.022, profile),
          [sx * 0.145, 1.19, 0.21],
          [-0.08, sx * -0.18, sx * -0.06]
        )
      );
      // Ribcage side armor plates
      torsoArmor.push(
        transformGeo(
          createBevelledPlateGeometry(0.18, 0.34, 0.26, 0.04, 0.018, profile),
          [sx * 0.26, 1.12, 0.02],
          [0, sx * 0.14, sx * 0.08]
        )
      );
    }

    // Upper clavicle collar guard
    torsoArmor.push(
      transformGeo(
        createBevelledPlateGeometry(0.46, 0.14, 0.24, 0.04, 0.018, profile),
        [0, 1.38, 0.07],
        [0.18, 0, 0]
      )
    );

    // Abdominal segmented armor plates & waist belt
    for (let seg = 0; seg < 3; seg++) {
      torsoArmor.push(
        transformGeo(
          createBevelledPlateGeometry(0.38 - seg * 0.02, 0.11, 0.30, 0.035, 0.014, profile),
          [0, 0.96 - seg * 0.09, 0.04],
          [0.05, 0, 0]
        )
      );
    }

    // Pelvis / hip tasset side plates
    for (const sx of [-1, 1]) {
      torsoArmor.push(
        transformGeo(
          createBevelledPlateGeometry(0.14, 0.22, 0.26, 0.03, 0.014, profile),
          [sx * 0.25, 0.78, 0.0],
          [0, 0, sx * -0.12]
        )
      );
    }

    // Inner bare-steel spine & waist mechanical core
    torsoBare.push(
      transformGeo(
        new THREE.CylinderGeometry(0.16, 0.18, 0.62, profile.radialSegments),
        [0, 1.06, 0.0]
      )
    );
    torsoRubber.push(buildRibbedJointBellows(new THREE.Vector3(0, 0.74, 0.02), new THREE.Vector3(0, 0.96, 0.02), 0.175, profile));

    // Chest reactor housing & glowing orange octahedron core (+Z front)
    torsoBare.push(
      transformGeo(
        new THREE.TorusGeometry(0.105, 0.022, profile.rivetRadial, profile.radialSegments),
        [0, 1.21, 0.28]
      )
    );
    pushPart(
      'Body',
      'coreEmissive',
      transformGeo(new THREE.OctahedronGeometry(0.082, isHighQuality ? 1 : 0), [0, 1.21, 0.285])
    );

    // Rear Twin-Thruster Backpack (-Z back)
    torsoArmor.push(
      transformGeo(
        createBevelledPlateGeometry(0.42, 0.48, 0.22, 0.05, 0.022, profile),
        [0, 1.15, -0.25],
        [0.06, 0, 0]
      )
    );
    // Upper backpack cowling & heat-sink fins
    torsoArmor.push(
      transformGeo(
        createBevelledPlateGeometry(0.32, 0.18, 0.14, 0.03, 0.015, profile),
        [0, 1.38, -0.32],
        [-0.22, 0, 0]
      )
    );
    const finCount = isHighQuality ? 7 : 4;
    for (let f = 0; f < finCount; f++) {
      const fx = -0.14 + (f / (finCount - 1)) * 0.28;
      torsoBare.push(
        transformGeo(
          createBevelledPlateGeometry(0.016, 0.26, 0.08, 0.004, 0.003, profile),
          [fx, 1.18, -0.37]
        )
      );
    }
    // Twin thruster nozzles & glowing cores
    const thrusterCones: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      torsoBare.push(
        transformGeo(
          new THREE.CylinderGeometry(0.058, 0.084, 0.18, profile.radialSegments),
          [sx * 0.125, 0.94, -0.34],
          [-0.24, 0, 0]
        )
      );
      torsoBare.push(
        transformGeo(
          new THREE.CylinderGeometry(0.045, 0.045, 0.34, profile.radialSegments),
          [sx * 0.19, 1.14, -0.34]
        )
      );
      thrusterCones.push(
        transformGeo(
          new THREE.CylinderGeometry(0.042, 0.062, 0.05, profile.radialSegments),
          [sx * 0.125, 0.87, -0.36],
          [-0.24, 0, 0]
        )
      );
    }
    const mergedThrusters = mergeGeometries(thrusterCones, false);
    thrusterCones.forEach((g) => g.dispose());
    pushPart('Body', 'coreEmissive', mergedThrusters);

    // Poisson-sampled 3D dome rivets across chest & backpack plates
    for (let i = 0; i < profile.rivetRows * 2; i++) {
      const rx = (rng() - 0.5) * 0.34;
      const ry = 1.0 + rng() * 0.36;
      const isFront = rng() > 0.45;
      const rz = isFront ? 0.28 : -0.36;
      torsoBare.push(
        transformGeo(
          new THREE.SphereGeometry(0.012, profile.rivetRadial, Math.max(4, Math.floor(profile.rivetRadial * 0.6))),
          [rx, ry, rz]
        )
      );
    }

    const mTorsoArmor = mergeGeometries(torsoArmor, false);
    const mTorsoBare = mergeGeometries(torsoBare, false);
    const mTorsoRubber = mergeGeometries(torsoRubber, false);
    torsoArmor.forEach((g) => g.dispose());
    torsoBare.forEach((g) => g.dispose());
    torsoRubber.forEach((g) => g.dispose());

    pushPart('Body', 'paintedArmor', mTorsoArmor);
    pushPart('Body', 'bareMetal', mTorsoBare);
    pushPart('Body', 'rubberJoint', mTorsoRubber);
  }

  // ============================================================================
  // 2. NECK Bellows & HELMET + GLOWING ORANGE GLASS VISOR (Bones: Neck, Head)
  // ============================================================================
  {
    pushPart(
      'Neck',
      'rubberJoint',
      buildRibbedJointBellows(new THREE.Vector3(0, 1.43, -0.01), new THREE.Vector3(0, 1.62, -0.01), 0.115, profile)
    );

    const headArmor: THREE.BufferGeometry[] = [];
    const headBare: THREE.BufferGeometry[] = [];

    // Main sculpted armored cranium (sleek tactical combat helmet)
    headArmor.push(
      transformGeo(
        createBevelledPlateGeometry(0.42, 0.36, 0.42, 0.08, 0.032, profile),
        [0, 1.84, -0.01]
      )
    );
    // Brow armor crest & cheek plates
    headArmor.push(
      transformGeo(
        createBevelledPlateGeometry(0.40, 0.11, 0.18, 0.04, 0.018, profile),
        [0, 1.97, 0.17],
        [0.24, 0, 0]
      )
    );
    headArmor.push(
      transformGeo(
        createBevelledPlateGeometry(0.36, 0.11, 0.22, 0.04, 0.016, profile),
        [0, 1.69, 0.14],
        [-0.12, 0, 0]
      )
    );
    for (const sx of [-1, 1]) {
      headArmor.push(
        transformGeo(
          createBevelledPlateGeometry(0.08, 0.24, 0.30, 0.025, 0.014, profile),
          [sx * 0.22, 1.82, 0.02],
          [0, sx * 0.15, 0]
        )
      );
      // Ear sensor pods
      headBare.push(
        transformGeo(
          new THREE.CylinderGeometry(0.075, 0.075, 0.07, profile.radialSegments),
          [sx * 0.24, 1.84, -0.01],
          [0, 0, Math.PI / 2]
        )
      );
    }

    // Comm antenna on right-side helmet mount (preserving original silhouette)
    headBare.push(
      transformGeo(
        new THREE.CylinderGeometry(0.011, 0.018, 0.24, profile.rivetRadial),
        [-0.19, 2.09, -0.05],
        [0.08, 0, 0.08]
      )
    );
    headBare.push(
      transformGeo(
        new THREE.SphereGeometry(0.022, profile.rivetRadial, profile.rivetRadial),
        [-0.20, 2.21, -0.06]
      )
    );

    // Rear helmet warning strip
    pushPart(
      'Head',
      'coreEmissive',
      transformGeo(
        createBevelledPlateGeometry(0.24, 0.055, 0.03, 0.01, 0.006, profile),
        [0, 1.85, -0.225]
      )
    );

    // Inner glowing orange optical visor array + outer smoked glass lens
    pushPart(
      'Head',
      'visorEmissive',
      transformGeo(
        createBevelledPlateGeometry(0.34, 0.115, 0.04, 0.025, 0.008, profile),
        [0, 1.84, 0.195]
      )
    );
    pushPart(
      'Head',
      'visorGlass',
      transformGeo(
        createBevelledPlateGeometry(0.37, 0.14, 0.04, 0.03, 0.012, profile),
        [0, 1.84, 0.215]
      )
    );

    const mHeadArmor = mergeGeometries(headArmor, false);
    const mHeadBare = mergeGeometries(headBare, false);
    headArmor.forEach((g) => g.dispose());
    headBare.forEach((g) => g.dispose());

    pushPart('Head', 'paintedArmor', mHeadArmor);
    pushPart('Head', 'bareMetal', mHeadBare);
  }

  // ============================================================================
  // 3. SHOULDER PAULDRONS, ARMS, LEGS, BOOTS & VISIBLE JOINTS
  // ============================================================================
  for (const side of ['L', 'R'] as const) {
    const sx = side === 'L' ? 1 : -1;

    // Shoulder pauldron + ball-and-socket rubber seal
    const shPos = side === 'L' ? new THREE.Vector3(0.315, 1.281, -0.009) : new THREE.Vector3(-0.344, 1.281, -0.009);
    const uaTop = side === 'L' ? new THREE.Vector3(0.333, 1.239, -0.009) : new THREE.Vector3(-0.368, 1.231, -0.009);
    const elbow = side === 'L' ? new THREE.Vector3(0.485, 0.924, -0.071) : new THREE.Vector3(-0.504, 0.955, 0.036);
    const wrist = side === 'L' ? new THREE.Vector3(0.70, 0.54, 0.39) : new THREE.Vector3(-0.66, 0.47, 0.43);

    const pauldronParts = [
      transformGeo(
        createBevelledPlateGeometry(0.24, 0.21, 0.29, 0.045, 0.02, profile),
        [shPos.x + sx * 0.06, shPos.y + 0.06, shPos.z],
        [0, 0, sx * -0.28]
      ),
      transformGeo(
        createBevelledPlateGeometry(0.18, 0.12, 0.24, 0.03, 0.015, profile),
        [shPos.x + sx * 0.11, shPos.y - 0.03, shPos.z],
        [0, 0, sx * -0.55]
      ),
    ];
    const mPauldron = mergeGeometries(pauldronParts, false);
    pauldronParts.forEach((g) => g.dispose());
    pushPart(`Shoulder.${side}`, 'paintedArmor', mPauldron);

    pushPart(
      `Shoulder.${side}`,
      'rubberJoint',
      transformGeo(
        new THREE.SphereGeometry(0.10, profile.sphereSegments, profile.sphereSegments),
        [shPos.x, shPos.y, shPos.z]
      )
    );

    // Upper Arm Armor
    const upperArmShell = buildLimbArmorShell(uaTop, elbow, 0.095, 0.082, 0.15, 0.045, profile, rng);
    pushPart(`UpperArm.${side}`, 'paintedArmor', upperArmShell.armor);
    pushPart(`UpperArm.${side}`, 'bareMetal', mergeGeometries([upperArmShell.frame, upperArmShell.rivets], false));
    upperArmShell.frame.dispose();
    upperArmShell.rivets.dispose();

    // Elbow rubber bellows & steel hinge drum
    pushPart(
      `LowerArm.${side}`,
      'rubberJoint',
      transformGeo(
        new THREE.SphereGeometry(0.082, profile.sphereSegments, profile.sphereSegments),
        [elbow.x, elbow.y, elbow.z]
      )
    );
    pushPart(
      `LowerArm.${side}`,
      'bareMetal',
      transformGeo(
        new THREE.CylinderGeometry(0.072, 0.072, 0.16, profile.radialSegments),
        [elbow.x, elbow.y, elbow.z],
        [0, 0, Math.PI / 2]
      )
    );

    // Forearm Gauntlet Armor
    const forearmShell = buildLimbArmorShell(elbow, wrist, 0.09, 0.072, 0.14, 0.04, profile, rng);
    pushPart(`LowerArm.${side}`, 'paintedArmor', forearmShell.armor);
    pushPart(`LowerArm.${side}`, 'bareMetal', mergeGeometries([forearmShell.frame, forearmShell.rivets], false));
    forearmShell.frame.dispose();
    forearmShell.rivets.dispose();

    // Hip, Knee & Ankle Positions
    const hip = side === 'L' ? new THREE.Vector3(0.340, 0.793, -0.038) : new THREE.Vector3(-0.347, 0.793, -0.038);
    const knee = side === 'L' ? new THREE.Vector3(0.365, 0.488, 0.085) : new THREE.Vector3(-0.385, 0.488, 0.082);
    const ankle = side === 'L' ? new THREE.Vector3(0.342, 0.11, -0.02) : new THREE.Vector3(-0.346, 0.11, -0.02);

    // Hip rubber joint
    pushPart(
      `UpperLeg.${side}`,
      'rubberJoint',
      transformGeo(
        new THREE.SphereGeometry(0.11, profile.sphereSegments, profile.sphereSegments),
        [hip.x, hip.y, hip.z]
      )
    );

    // Thigh Armor
    const thighShell = buildLimbArmorShell(hip, knee, 0.125, 0.105, 0.21, 0.055, profile, rng);
    pushPart(`UpperLeg.${side}`, 'paintedArmor', thighShell.armor);
    pushPart(`UpperLeg.${side}`, 'bareMetal', mergeGeometries([thighShell.frame, thighShell.rivets], false));
    thighShell.frame.dispose();
    thighShell.rivets.dispose();

    // Knee cap plate + rubber joint + steel hinge axle
    pushPart(
      `LowerLeg.${side}`,
      'rubberJoint',
      transformGeo(
        new THREE.SphereGeometry(0.105, profile.sphereSegments, profile.sphereSegments),
        [knee.x, knee.y, knee.z]
      )
    );
    pushPart(
      `LowerLeg.${side}`,
      'paintedArmor',
      transformGeo(
        createBevelledPlateGeometry(0.16, 0.15, 0.10, 0.035, 0.016, profile),
        [knee.x, knee.y + 0.01, knee.z + 0.11]
      )
    );
    pushPart(
      `LowerLeg.${side}`,
      'bareMetal',
      transformGeo(
        new THREE.CylinderGeometry(0.082, 0.082, 0.21, profile.radialSegments),
        [knee.x, knee.y, knee.z],
        [0, 0, Math.PI / 2]
      )
    );

    // Shin Greaves Armor
    const shinShell = buildLimbArmorShell(knee, ankle, 0.115, 0.092, 0.19, 0.052, profile, rng);
    pushPart(`LowerLeg.${side}`, 'paintedArmor', shinShell.armor);
    pushPart(`LowerLeg.${side}`, 'bareMetal', mergeGeometries([shinShell.frame, shinShell.rivets], false));
    shinShell.frame.dispose();
    shinShell.rivets.dispose();

    // Armored Boot Shell + Steel Toe Cap + Sole Tread
    const footCenter = side === 'L' ? new THREE.Vector3(0.337, 0.055, 0.11) : new THREE.Vector3(-0.344, 0.055, 0.11);
    const bootArmorParts = [
      transformGeo(
        createBevelledPlateGeometry(0.24, 0.11, 0.42, 0.045, 0.018, profile),
        [footCenter.x, footCenter.y + 0.01, footCenter.z + 0.01]
      ),
      transformGeo(
        createBevelledPlateGeometry(0.22, 0.08, 0.18, 0.04, 0.014, profile),
        [footCenter.x, footCenter.y + 0.025, footCenter.z + 0.15],
        [0.18, 0, 0]
      ),
    ];
    const mBootArmor = mergeGeometries(bootArmorParts, false);
    bootArmorParts.forEach((g) => g.dispose());
    pushPart(`Foot.${side}`, 'paintedArmor', mBootArmor);

    pushPart(
      `Foot.${side}`,
      'rubberJoint',
      transformGeo(
        createBevelledPlateGeometry(0.25, 0.036, 0.46, 0.04, 0.008, profile),
        [footCenter.x, 0.018, footCenter.z + 0.01]
      )
    );

    // ============================================================================
    // 4. ANIMATED TELESCOPING HYDRAULIC PISTONS (Torso<->Arm, Thigh<->Shin)
    // ============================================================================
    const buildPistonGeo = (rBarrel: number, lenBarrel: number, rRod: number, lenRod: number) => {
      const barrel = new THREE.CylinderGeometry(rBarrel, rBarrel * 1.08, lenBarrel, profile.radialSegments);
      barrel.rotateX(Math.PI / 2);
      barrel.translate(0, 0, lenBarrel * 0.5);
      const rod = new THREE.CylinderGeometry(rRod, rRod, lenRod, profile.radialSegments);
      rod.rotateX(Math.PI / 2);
      rod.translate(0, 0, lenRod * 0.5);
      return {
        barrelGeo: bakeRestPoseAttributes(normalizeForMerge(barrel)),
        rodGeo: bakeRestPoseAttributes(normalizeForMerge(rod)),
      };
    };

    const armPiston = buildPistonGeo(0.022, 0.22, 0.012, 0.22);
    pistons.push({
      id: `shoulder-piston-${side}`,
      boneA: 'Body',
      anchorA: new THREE.Vector3(sx * 0.24, 1.08, -0.14),
      boneB: `UpperArm.${side}`,
      anchorB: new THREE.Vector3(uaTop.x + sx * 0.06, uaTop.y - 0.16, uaTop.z - 0.05),
      ...armPiston,
    });

    const calfPiston = buildPistonGeo(0.024, 0.24, 0.013, 0.24);
    pistons.push({
      id: `knee-piston-${side}`,
      boneA: `UpperLeg.${side}`,
      anchorA: new THREE.Vector3(hip.x, hip.y - 0.15, hip.z - 0.09),
      boneB: `LowerLeg.${side}`,
      anchorB: new THREE.Vector3(knee.x, knee.y - 0.18, knee.z - 0.10),
      ...calfPiston,
    });
  }

  let triangleCount = 0;
  for (const p of parts) {
    triangleCount += countGeoTriangles(p.geometry);
  }
  for (const pis of pistons) {
    triangleCount += countGeoTriangles(pis.barrelGeo) + countGeoTriangles(pis.rodGeo);
  }

  return { parts, pistons, triangleCount };
}
