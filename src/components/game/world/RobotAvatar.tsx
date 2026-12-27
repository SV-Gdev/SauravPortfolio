'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';
import { applyWindToMaterial, createWindUniforms } from './env/windShader';
import {
  bakeRestPoseAttributes,
  createRobotSunsetEnvMap,
  createRobotSurfaceMaterials,
} from './robot/robotSurfaceShader';
import { buildRobotArmorAssembly, RobotPistonSpec } from './robot/robotGeometry';
import { generateRobotCablesAndStraps } from './robot/robotCables';
import {
  createFootprintTexture,
  createSoftShadowTexture,
  RobotFootEffectsController,
  sampleRobotGround,
} from './robot/robotGroundEffects';

interface RobotAvatarProps {
  isRunning: boolean;
  reduceMotion: boolean;
  hasCustomGlb: boolean;
  position?: [number, number, number];
}

interface ActivePistonInstance {
  spec: RobotPistonSpec;
  anchorObjA: THREE.Object3D;
  anchorObjB: THREE.Object3D;
  barrelMesh: THREE.Mesh;
  rodMesh: THREE.Mesh;
}

const ROBOT_SCALE = 0.54;
const WALK_REF_SPEED = 2.6;
const RUN_REF_SPEED = 9.5;

const ORIGINAL_HIDDEN_NODES = new Set([
  'Torso',
  'Head',
  'Shoulder.L',
  'Shoulder.R',
  'Arm.L',
  'Arm.R',
  'Leg.L',
  'Leg.R',
  'LowerLeg.L',
  'LowerLeg.R',
  'Foot.L',
  'Foot.R',
]);

export default function RobotAvatar({
  isRunning,
  reduceMotion,
  hasCustomGlb,
  position = [0, 0, 0],
}: RobotAvatarProps) {
  void hasCustomGlb;

  const { gl } = useThree();
  const quality = useGameStore((s) => s.quality);
  const isHighQuality = quality !== 'low';

  const robotContainerRef = useRef<THREE.Group>(null);
  const rigWrapperRef = useRef<THREE.Group>(null);
  const rimLightRef = useRef<THREE.SpotLight>(null);
  const rimTargetRef = useRef<THREE.Object3D>(null);
  const fillLightRef = useRef<THREE.PointLight>(null);

  const shadowLeftRef = useRef<THREE.Mesh>(null);
  const shadowRightRef = useRef<THREE.Mesh>(null);
  const footprintInstRef = useRef<THREE.InstancedMesh>(null);
  const splashInstRef = useRef<THREE.InstancedMesh>(null);

  const [gltfAsset, setGltfAsset] = useState<GLTF | null>(null);

  // Shared wind uniforms matching the jungle wind direction & gusts
  const windUniforms = useMemo(() => createWindUniforms(), []);
  const windUniformsRef = useRef(windUniforms);
  useEffect(() => {
    windUniformsRef.current = windUniforms;
  }, [windUniforms]);

  // Procedural sunset PMREM environment map for metallic & visor glass reflections
  const envMap = useMemo(() => createRobotSunsetEnvMap(gl), [gl]);

  // PBR + rest-pose triplanar + plate POM surface materials
  const materials = useMemo(
    () => createRobotSurfaceMaterials(envMap, isHighQuality),
    [envMap, isHighQuality]
  );

  // Wind-driven cable sheath & utility strap materials
  const windCableMat = useMemo(() => {
    const mat = materials.cableSheath.clone();
    return applyWindToMaterial(mat, windUniforms, 0.45, 'robot-cable');
  }, [materials.cableSheath, windUniforms]);

  const windStrapMat = useMemo(() => {
    const mat = materials.strapFabric.clone();
    return applyWindToMaterial(mat, windUniforms, 0.95, 'robot-strap');
  }, [materials.strapFabric, windUniforms]);

  const shadowTex = useMemo(() => createSoftShadowTexture(), []);
  const footprintTex = useMemo(() => createFootprintTexture(), []);
  const footEffects = useMemo(() => new RobotFootEffectsController(), []);

  useEffect(() => {
    return () => {
      envMap.dispose();
      materials.dispose();
      windCableMat.dispose();
      windStrapMat.dispose();
      shadowTex.dispose();
      footprintTex.dispose();
    };
  }, [envMap, materials, windCableMat, windStrapMat, shadowTex, footprintTex]);

  // Load compressed /models/robot.glb with Draco, Meshopt & KTX2 support
  useEffect(() => {
    let active = true;
    const loader = new GLTFLoader();

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    loader.setDRACOLoader(dracoLoader);

    const ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath('/basis/');
    ktx2Loader.detectSupport(gl);
    loader.setKTX2Loader(ktx2Loader);

    loader.setMeshoptDecoder(MeshoptDecoder);

    loader.load(
      '/models/robot.glb',
      (loaded) => {
        if (active) setGltfAsset(loaded);
      },
      undefined,
      () => {}
    );

    return () => {
      active = false;
      dracoLoader.dispose();
      ktx2Loader.dispose();
    };
  }, [gl]);

  // Build quality-tiered high-detail armor, joints, pistons, and L-system cables on skeleton
  const assemblyRef = useRef<{
    rigRoot: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    idleAction: THREE.AnimationAction | null;
    walkAction: THREE.AnimationAction | null;
    runAction: THREE.AnimationAction | null;
    bones: {
      hips: THREE.Object3D | null;
      footL: THREE.Object3D | null;
      footR: THREE.Object3D | null;
      lowerLegL: THREE.Object3D | null;
      lowerLegR: THREE.Object3D | null;
    };
    pistons: ActivePistonInstance[];
    dispose: () => void;
  } | null>(null);

  useEffect(() => {
    const wrapper = rigWrapperRef.current;
    if (!gltfAsset || !wrapper) return;

    // Clear previous rig if quality toggled
    while (wrapper.children.length > 0) {
      wrapper.remove(wrapper.children[0]);
    }

    const rigRoot = gltfAsset.scene;
    rigRoot.scale.setScalar(ROBOT_SCALE);
    rigRoot.position.set(0, 0, 0);
    rigRoot.rotation.set(0, 0, 0);
    rigRoot.updateMatrixWorld(true);
    wrapper.add(rigRoot);

    const boneMap = new Map<string, THREE.Object3D>();
    const createdGeos: THREE.BufferGeometry[] = [];
    const createdObjs: THREE.Object3D[] = [];

    rigRoot.traverse((obj) => {
      // Keep first bone node for each name (RobotExpressive names both bone and child mesh identically)
      if (!boneMap.has(obj.name) && !(obj as THREE.Mesh).isMesh) {
        boneMap.set(obj.name, obj);
      }

      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      if (ORIGINAL_HIDDEN_NODES.has(mesh.name)) {
        mesh.visible = false;
      } else {
        // Keep skinned Hands visible and upgrade them with rest-pose triplanar PBR armor
        mesh.visible = true;
        mesh.castShadow = isHighQuality;
        mesh.receiveShadow = isHighQuality;
        const mMat = mesh.material;
        const invToRoot = rigRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
        bakeRestPoseAttributes(mesh.geometry, invToRoot);
        if (Array.isArray(mMat)) {
          mesh.material = mMat.map((sub) =>
            sub.name === 'Black' || sub.name === 'Grey'
              ? materials.bareMetal
              : materials.paintedArmor
          );
        } else {
          mesh.material = materials.paintedArmor;
        }
      }
    });

    const rigRootWorldInv = rigRoot.matrixWorld.clone().invert();
    const attachGeoToBone = (
      boneName: string,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      cast = isHighQuality
    ): THREE.Mesh | null => {
      const bone = boneMap.get(boneName);
      if (!bone) return null;

      // Transform meter-space geometry (in rigRoot space) into target bone's local space
      const toBone = bone.matrixWorld.clone().invert().multiply(rigRoot.matrixWorld);
      geo.applyMatrix4(toBone);

      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = isHighQuality;
      bone.add(m);
      createdObjs.push(m);
      createdGeos.push(geo);
      return m;
    };

    // 1. High/Low-poly bevelled armor plates, rubber joints, visor & backpack
    const armorAssembly = buildRobotArmorAssembly(isHighQuality);
    for (const part of armorAssembly.parts) {
      const mat = materials[part.materialKey];
      attachGeoToBone(
        part.boneName,
        part.geometry,
        mat,
        part.materialKey !== 'visorGlass' && isHighQuality
      );
    }

    // 2. L-system neck/backpack cable bundles & wind-driven loose straps
    const cables = generateRobotCablesAndStraps(isHighQuality);
    for (const cb of cables) {
      attachGeoToBone(
        cb.boneName,
        cb.geometry,
        cb.materialKind === 'strap' ? windStrapMat : windCableMat,
        isHighQuality
      );
    }

    // 3. Telescoping hydraulic pistons bridged between bone pairs
    const activePistons: ActivePistonInstance[] = [];
    for (const pSpec of armorAssembly.pistons) {
      const boneA = boneMap.get(pSpec.boneA);
      const boneB = boneMap.get(pSpec.boneB);
      if (!boneA || !boneB) {
        pSpec.barrelGeo.dispose();
        pSpec.rodGeo.dispose();
        continue;
      }

      const invA = boneA.matrixWorld.clone().invert().multiply(rigRoot.matrixWorld);
      const invB = boneB.matrixWorld.clone().invert().multiply(rigRoot.matrixWorld);

      const anchorObjA = new THREE.Object3D();
      anchorObjA.position.copy(pSpec.anchorA).applyMatrix4(invA);
      boneA.add(anchorObjA);

      const anchorObjB = new THREE.Object3D();
      anchorObjB.position.copy(pSpec.anchorB).applyMatrix4(invB);
      boneB.add(anchorObjB);

      const barrelMesh = new THREE.Mesh(pSpec.barrelGeo, materials.rubberJoint);
      barrelMesh.castShadow = isHighQuality;
      const rodMesh = new THREE.Mesh(pSpec.rodGeo, materials.bareMetal);
      rodMesh.castShadow = isHighQuality;

      // Scale piston meshes by 1/ROBOT_SCALE? Wait: placed in wrapper (world meter scale), so 1:1 meters!
      wrapper.add(barrelMesh);
      wrapper.add(rodMesh);

      createdObjs.push(anchorObjA, anchorObjB, barrelMesh, rodMesh);
      createdGeos.push(pSpec.barrelGeo, pSpec.rodGeo);

      activePistons.push({
        spec: pSpec,
        anchorObjA,
        anchorObjB,
        barrelMesh,
        rodMesh,
      });
    }

    // Animation Mixer for Idle, Walking, Running
    const mixer = new THREE.AnimationMixer(rigRoot);
    const findClip = (name: string) =>
      gltfAsset.animations.find((a) => a.name.toLowerCase() === name.toLowerCase());

    const idleClip = findClip('Idle') ?? gltfAsset.animations[0];
    const walkClip = findClip('Walking') ?? idleClip;
    const runClip = findClip('Running') ?? walkClip;

    const idleAction = idleClip ? mixer.clipAction(idleClip) : null;
    const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
    const runAction = runClip ? mixer.clipAction(runClip) : null;

    if (idleAction) {
      idleAction.enabled = true;
      idleAction.setEffectiveWeight(1);
      idleAction.play();
    }
    if (walkAction && walkAction !== idleAction) {
      walkAction.enabled = true;
      walkAction.setEffectiveWeight(0);
      walkAction.play();
    }
    if (runAction && runAction !== walkAction) {
      runAction.enabled = true;
      runAction.setEffectiveWeight(0);
      runAction.play();
    }

    void rigRootWorldInv;

    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__ROBOT_TRIANGLES__ =
        armorAssembly.triangleCount;
    }

    assemblyRef.current = {
      rigRoot,
      mixer,
      idleAction,
      walkAction,
      runAction,
      bones: {
        hips: boneMap.get('Hips') ?? boneMap.get('Body') ?? null,
        footL: boneMap.get('Foot.L') ?? null,
        footR: boneMap.get('Foot.R') ?? null,
        lowerLegL: boneMap.get('LowerLeg.L') ?? null,
        lowerLegR: boneMap.get('LowerLeg.R') ?? null,
      },
      pistons: activePistons,
      dispose: () => {
        mixer.stopAllAction();
        createdObjs.forEach((o) => o.parent?.remove(o));
        createdGeos.forEach((g) => g.dispose());
      },
    };

    return () => {
      assemblyRef.current?.dispose();
      assemblyRef.current = null;
    };
  }, [gltfAsset, isHighQuality, materials, windCableMat, windStrapMat]);

  // Animation, Speed-Synced Blending, Foot IK, Pistons, Shadows & Ground Effects
  const animStateRef = useRef({
    prevZ: position[2],
    smoothSpeed: 0,
    prevFootLDown: true,
    prevFootRDown: true,
    pelvisOffsetY: 0,
  });

  const tmpVecA = useMemo(() => new THREE.Vector3(), []);
  const tmpVecB = useMemo(() => new THREE.Vector3(), []);
  const tmpInvMat = useMemo(() => new THREE.Matrix4(), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    // Sync shared wind uniforms with live India weather
    const storeState = useGameStore.getState();
    windUniformsRef.current.uWindStrength.value = reduceMotion
      ? 0.12
      : storeState.liveWindStrength;
    windUniformsRef.current.uWindDir.value.set(
      storeState.liveWindDir[0],
      storeState.liveWindDir[1]
    );
    if (!reduceMotion) {
      windUniformsRef.current.uWindTime.value += dt;
    }

    // Update rim & cool fill lights to track robot cleanly against sunset
    if (rimLightRef.current && rimTargetRef.current) {
      rimLightRef.current.position.set(position[0] - 2.4, 3.6, position[2] - 4.2);
      rimTargetRef.current.position.set(position[0], 1.25, position[2]);
      rimTargetRef.current.updateMatrixWorld();
      rimLightRef.current.target = rimTargetRef.current;
    }
    if (fillLightRef.current) {
      fillLightRef.current.position.set(position[0] + 2.2, 2.5, position[2] + 3.4);
    }

    const asm = assemblyRef.current;
    if (!asm || !rigWrapperRef.current) {
      footEffects.update(dt, footprintInstRef.current, splashInstRef.current);
      return;
    }

    // Compute actual ground speed from robotZ delta so Idle/Walk/Run match velocity without foot sliding
    const dz = Math.abs(position[2] - animStateRef.current.prevZ);
    animStateRef.current.prevZ = position[2];
    const instantSpeed = dt > 0.0005 ? dz / dt : 0;
    const targetSpeed = isRunning ? Math.max(instantSpeed, reduceMotion ? 16 : 9.5) : instantSpeed;
    animStateRef.current.smoothSpeed = THREE.MathUtils.lerp(
      animStateRef.current.smoothSpeed,
      targetSpeed,
      0.18
    );
    const spd = animStateRef.current.smoothSpeed;

    const walkBlend = THREE.MathUtils.clamp(spd / WALK_REF_SPEED, 0, 1);
    const runBlend = THREE.MathUtils.clamp(
      (spd - WALK_REF_SPEED) / (RUN_REF_SPEED - WALK_REF_SPEED),
      0,
      1
    );

    const wIdle = 1 - walkBlend;
    const wWalk = walkBlend * (1 - runBlend);
    const wRun = walkBlend * runBlend;

    if (asm.idleAction) asm.idleAction.setEffectiveWeight(wIdle);
    if (asm.walkAction && asm.walkAction !== asm.idleAction) {
      asm.walkAction.setEffectiveWeight(wWalk);
      asm.walkAction.timeScale = Math.max(0.6, spd / WALK_REF_SPEED);
    }
    if (asm.runAction && asm.runAction !== asm.walkAction) {
      asm.runAction.setEffectiveWeight(wRun);
      asm.runAction.timeScale = Math.max(0.75, spd / RUN_REF_SPEED);
    }

    asm.mixer.update(reduceMotion && !isRunning ? 0 : dt);

    // Update rig world matrices for Foot IK & piston articulation
    rigWrapperRef.current.position.y = 0;
    rigWrapperRef.current.updateMatrixWorld(true);

    // Foot IK: evaluate world positions of Foot.L and Foot.R and ground-snap lowest stance foot
    const { footL, footR, lowerLegL, lowerLegR } = asm.bones;
    let footLY = 0.05;
    let footRY = 0.05;

    if (footL && footR) {
      footL.getWorldPosition(tmpVecA);
      footR.getWorldPosition(tmpVecB);

      const gL = sampleRobotGround(tmpVecA.x, tmpVecA.z).height;
      const gR = sampleRobotGround(tmpVecB.x, tmpVecB.z).height;
      const minOffset = Math.min(tmpVecA.y - gL, tmpVecB.y - gR);

      const targetPelvisOffset = THREE.MathUtils.clamp(-minOffset + 0.015, -0.14, 0.14);
      animStateRef.current.pelvisOffsetY = THREE.MathUtils.lerp(
        animStateRef.current.pelvisOffsetY,
        targetPelvisOffset,
        0.35
      );
      rigWrapperRef.current.position.y = animStateRef.current.pelvisOffsetY;
      rigWrapperRef.current.updateMatrixWorld(true);

      footL.getWorldPosition(tmpVecA);
      footR.getWorldPosition(tmpVecB);
      footLY = Math.max(0, tmpVecA.y - gL);
      footRY = Math.max(0, tmpVecB.y - gR);

      // Subtle knee flexion compensation if terrain difference between left/right feet exists
      const heightDiff = (tmpVecA.y - gL) - (tmpVecB.y - gR);
      if (lowerLegL && lowerLegR && Math.abs(heightDiff) > 0.02) {
        lowerLegL.rotation.x += THREE.MathUtils.clamp(heightDiff * 0.25, -0.12, 0.12);
        lowerLegR.rotation.x += THREE.MathUtils.clamp(-heightDiff * 0.25, -0.12, 0.12);
      }

      // Soft contact shadow decals under each foot
      if (shadowLeftRef.current) {
        shadowLeftRef.current.position.set(tmpVecA.x, gL + 0.018, tmpVecA.z);
        const sL = 0.42 + footLY * 0.45;
        shadowLeftRef.current.scale.set(sL, sL * 1.25, 1);
        (shadowLeftRef.current.material as THREE.MeshBasicMaterial).opacity =
          THREE.MathUtils.clamp(0.75 - footLY * 1.4, 0.12, 0.75);
      }
      if (shadowRightRef.current) {
        shadowRightRef.current.position.set(tmpVecB.x, gR + 0.018, tmpVecB.z);
        const sR = 0.42 + footRY * 0.45;
        shadowRightRef.current.scale.set(sR, sR * 1.25, 1);
        (shadowRightRef.current.material as THREE.MeshBasicMaterial).opacity =
          THREE.MathUtils.clamp(0.75 - footRY * 1.4, 0.12, 0.75);
      }

      // Footfall detection -> footprints + mud/dust splashes + footstep SFX
      const isLeftDown = footLY < 0.085;
      const isRightDown = footRY < 0.085;
      if (spd > 0.4) {
        const speedNorm = THREE.MathUtils.clamp(spd / RUN_REF_SPEED, 0.2, 1.2);
        if (isLeftDown && !animStateRef.current.prevFootLDown) {
          footEffects.emitFootfall(tmpVecA.x, tmpVecA.z, 0, 1, speedNorm);
          arcadeAudio.playFootstep();
        }
        if (isRightDown && !animStateRef.current.prevFootRDown) {
          footEffects.emitFootfall(tmpVecB.x, tmpVecB.z, 0, -1, speedNorm);
          arcadeAudio.playFootstep();
        }
      }
      animStateRef.current.prevFootLDown = isLeftDown;
      animStateRef.current.prevFootRDown = isRightDown;
    }

    // Articulate telescoping hydraulic pistons in rigWrapper-local coordinates
    tmpInvMat.copy(rigWrapperRef.current.matrixWorld).invert();
    for (let i = 0; i < asm.pistons.length; i++) {
      const p = asm.pistons[i];
      p.anchorObjA.getWorldPosition(tmpVecA);
      p.anchorObjB.getWorldPosition(tmpVecB);

      const worldTargetB = tmpVecB.clone();
      const worldTargetA = tmpVecA.clone();

      tmpVecA.applyMatrix4(tmpInvMat);
      tmpVecB.applyMatrix4(tmpInvMat);

      p.barrelMesh.position.copy(tmpVecA);
      p.barrelMesh.lookAt(worldTargetB);
      p.rodMesh.position.copy(tmpVecB);
      p.rodMesh.lookAt(worldTargetA);
    }

    footEffects.update(dt, footprintInstRef.current, splashInstRef.current);
  });

  return (
    <group ref={robotContainerRef}>
      {/* Character Rim & Cool Fill Lights (keep bevels, pistons & cables readable against sunset) */}
      <object3D ref={rimTargetRef} />
      <spotLight
        ref={rimLightRef}
        color="#ffad5c"
        intensity={18}
        distance={14}
        angle={0.75}
        penumbra={0.65}
        decay={1.4}
      />
      <pointLight
        ref={fillLightRef}
        color="#7ab8ff"
        intensity={4.2}
        distance={10}
        decay={1.5}
      />

      {/* Robot Rigged Assembly facing -Z */}
      <group position={position}>
        <group ref={rigWrapperRef} rotation={[0, Math.PI, 0]} />
      </group>

      {/* Soft Foot Contact Shadows (world space) */}
      <mesh ref={shadowLeftRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          depthWrite={false}
          opacity={0.65}
        />
      </mesh>
      <mesh ref={shadowRightRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          depthWrite={false}
          opacity={0.65}
        />
      </mesh>

      {/* Muddy Footprints Ring Buffer */}
      <instancedMesh
        ref={footprintInstRef}
        args={[undefined, undefined, footEffects.maxFootprints]}
        frustumCulled={false}
        renderOrder={1}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={footprintTex}
          transparent
          depthWrite={false}
          opacity={0.85}
        />
      </instancedMesh>

      {/* Mud / Dust Splash Particles */}
      <instancedMesh
        ref={splashInstRef}
        args={[undefined, undefined, footEffects.maxSplashes]}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#4a3723" roughness={0.75} metalness={0.05} />
      </instancedMesh>
    </group>
  );
}
