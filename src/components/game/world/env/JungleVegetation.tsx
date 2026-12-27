'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GraphicsQuality, useGameStore } from '@/store/gameStore';
import { ENVIRONMENT_CONFIG, QUALITY_PRESETS } from './environmentConfig';
import { createFoliageTextures } from './foliageTextures';
import { generateAllSpeciesVariants, VegetationSpecies } from './lsystemVegetation';
import { generatePoissonJungleScatter, ScatterKind, ScatterPlacement } from './poissonScatter';
import { createGrassClumpVariants, createRockVariants } from './scatterGeometries';
import { createTriplanarTerrainMaterial } from './triplanarTerrain';
import {
  applyWindToMaterial,
  createWindDepthMaterial,
  createWindUniforms,
} from './windShader';

interface ScatterChunk {
  id: number;
  zMin: number;
  zMax: number;
  centerZ: number;
  bounds: THREE.Box3;
  itemsByVariant: Map<string, ScatterPlacement[]>;
  itemsBySpecies: Map<VegetationSpecies, ScatterPlacement[]>;
}

interface JungleVegetationProps {
  quality: GraphicsQuality;
  reduceMotion?: boolean;
}

const TREE_SPECIES: VegetationSpecies[] = ['tallTree', 'bush', 'palm', 'fern'];

function getVariantKey(kind: ScatterKind, variantIndex: number): string {
  return `${kind}:${variantIndex}`;
}

export default function JungleVegetation({
  quality,
  reduceMotion = false,
}: JungleVegetationProps) {
  const { camera } = useThree();
  const preset = QUALITY_PRESETS[quality];
  const windUniforms = useMemo(() => createWindUniforms(), []);
  const windUniformsRef = useRef(windUniforms);

  useEffect(() => {
    windUniformsRef.current = windUniforms;
  }, [windUniforms]);

  const variantData = useMemo(
    () => generateAllSpeciesVariants(ENVIRONMENT_CONFIG.seed),
    []
  );
  const grassVariants = useMemo(
    () => createGrassClumpVariants(ENVIRONMENT_CONFIG.seed),
    []
  );
  const rockVariants = useMemo(
    () => createRockVariants(ENVIRONMENT_CONFIG.seed),
    []
  );

  const foliageTextures = useMemo(
    () => createFoliageTextures(ENVIRONMENT_CONFIG.seed),
    []
  );

  // Load CC0 Poly Haven bark & rock PBR maps
  const pbrTextures = useMemo(() => {
    const loader = new THREE.TextureLoader();

    const loadMap = (url: string, isColor: boolean, repeatX = 1, repeatY = 2) => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = 4;
      return tex;
    };

    const treeDiff = loadMap('/textures/bark/bark_brown_02_diff_1k.jpg', true, 1, 2);
    const treeNorm = loadMap('/textures/bark/bark_brown_02_nor_gl_1k.jpg', false, 1, 2);
    const treeRough = loadMap('/textures/bark/bark_brown_02_rough_1k.jpg', false, 1, 2);

    const palmDiff = loadMap('/textures/bark/palm_bark_diff_1k.jpg', true, 1, 3);
    const palmNorm = loadMap('/textures/bark/palm_bark_nor_gl_1k.jpg', false, 1, 3);
    const palmRough = loadMap('/textures/bark/palm_bark_rough_1k.jpg', false, 1, 3);

    return {
      treeDiff,
      treeNorm,
      treeRough,
      palmDiff,
      palmNorm,
      palmRough,
      dispose: () => {
        treeDiff.dispose();
        treeNorm.dispose();
        treeRough.dispose();
        palmDiff.dispose();
        palmNorm.dispose();
        palmRough.dispose();
      },
    };
  }, []);

  // Step 5: World-space triplanar rock + moss material for scattered boulders
  const rockTriplanar = useMemo(
    () =>
      createTriplanarTerrainMaterial({
        scale: 0.52,
        mossBias: 0.08,
        rockTint: '#e2ddd6',
        mossTint: '#a6c478',
      }),
    []
  );

  const materials = useMemo(() => {
    const treeBarkMat = applyWindToMaterial(
      new THREE.MeshStandardMaterial({
        map: pbrTextures.treeDiff,
        normalMap: pbrTextures.treeNorm,
        roughnessMap: pbrTextures.treeRough,
        roughness: 0.92,
        metalness: 0.0,
      }),
      windUniforms,
      0.0,
      'tree-bark'
    );

    const palmBarkMat = applyWindToMaterial(
      new THREE.MeshStandardMaterial({
        map: pbrTextures.palmDiff,
        normalMap: pbrTextures.palmNorm,
        roughnessMap: pbrTextures.palmRough,
        roughness: 0.9,
        metalness: 0.0,
      }),
      windUniforms,
      0.0,
      'palm-bark'
    );

    const grassMat = applyWindToMaterial(
      new THREE.MeshStandardMaterial({
        color: '#5c7c32',
        roughness: 0.72,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
      windUniforms,
      1.15,
      'grass'
    );

    const makeLeafMat = (map: THREE.CanvasTexture, flutter: number, tag: string) =>
      applyWindToMaterial(
        new THREE.MeshStandardMaterial({
          map,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.68,
          metalness: 0.02,
        }),
        windUniforms,
        flutter,
        tag
      );

    const broadleafMat = makeLeafMat(foliageTextures.broadleafMap, 1.0, 'broadleaf');
    const bushLeafMat = makeLeafMat(foliageTextures.bushLeafMap, 0.95, 'bush');
    const palmFrondMat = makeLeafMat(foliageTextures.palmFrondMap, 0.85, 'palm');
    const fernFrondMat = makeLeafMat(foliageTextures.fernFrondMap, 0.9, 'fern');
    const lodMat = makeLeafMat(foliageTextures.lodTreeMap, 0.25, 'lod');

    // Animated depth materials so cast shadows follow the wind-displaced branches & leaves
    const barkDepthMat = createWindDepthMaterial(windUniforms, 0.0);
    const broadleafDepthMat = createWindDepthMaterial(
      windUniforms,
      1.0,
      foliageTextures.broadleafMap,
      0.42
    );
    const bushDepthMat = createWindDepthMaterial(
      windUniforms,
      0.95,
      foliageTextures.bushLeafMap,
      0.42
    );
    const palmDepthMat = createWindDepthMaterial(
      windUniforms,
      0.85,
      foliageTextures.palmFrondMap,
      0.42
    );
    const fernDepthMat = createWindDepthMaterial(
      windUniforms,
      0.9,
      foliageTextures.fernFrondMap,
      0.42
    );

    return {
      treeBarkMat,
      palmBarkMat,
      grassMat,
      broadleafMat,
      bushLeafMat,
      palmFrondMat,
      fernFrondMat,
      lodMat,
      barkDepthMat,
      broadleafDepthMat,
      bushDepthMat,
      palmDepthMat,
      fernDepthMat,
      dispose: () => {
        treeBarkMat.dispose();
        palmBarkMat.dispose();
        grassMat.dispose();
        broadleafMat.dispose();
        bushLeafMat.dispose();
        palmFrondMat.dispose();
        fernFrondMat.dispose();
        lodMat.dispose();
        barkDepthMat.dispose();
        broadleafDepthMat.dispose();
        bushDepthMat.dispose();
        palmDepthMat.dispose();
        fernDepthMat.dispose();
      },
    };
  }, [pbrTextures, foliageTextures, windUniforms]);

  useEffect(() => {
    return () => {
      for (const s of TREE_SPECIES) {
        for (const v of variantData[s]) {
          v.branchGeometry?.dispose();
          v.leafGeometry.dispose();
          v.lodGeometry.dispose();
        }
      }
      for (const g of grassVariants) g.dispose();
      for (const r of rockVariants) r.dispose();
      foliageTextures.dispose();
      pbrTextures.dispose();
      materials.dispose();
      rockTriplanar.dispose();
    };
  }, [variantData, grassVariants, rockVariants, foliageTextures, pbrTextures, materials, rockTriplanar]);

  // Step 2: Bridson's Poisson disk scatter partitioned into Z-chunks
  const { chunks, maxPerVariant, maxPerSpecies } = useMemo(() => {
    const placements = generatePoissonJungleScatter(
      ENVIRONMENT_CONFIG.seed,
      preset.densityMultiplier
    );

    const chunkSize = ENVIRONMENT_CONFIG.chunks.sizeZ;
    const zTop = ENVIRONMENT_CONFIG.road.startZ + 4;
    const zBottom = ENVIRONMENT_CONFIG.road.endZ - 8;
    const chunkList: ScatterChunk[] = [];

    for (let zMax = zTop; zMax > zBottom; zMax -= chunkSize) {
      const zMin = zMax - chunkSize;
      chunkList.push({
        id: chunkList.length,
        zMin,
        zMax,
        centerZ: (zMin + zMax) * 0.5,
        bounds: new THREE.Box3(
          new THREE.Vector3(-58, -1, zMin - 4),
          new THREE.Vector3(58, 18, zMax + 4)
        ),
        itemsByVariant: new Map(),
        itemsBySpecies: new Map(),
      });
    }

    const totalVariantCounts = new Map<string, number>();
    const totalSpeciesCounts = new Map<VegetationSpecies, number>();

    for (const item of placements) {
      const chunkIdx = Math.min(
        chunkList.length - 1,
        Math.max(0, Math.floor((zTop - item.z) / chunkSize))
      );
      const chunk = chunkList[chunkIdx];
      const vKey = getVariantKey(item.kind, item.variantIndex);
      const vArr = chunk.itemsByVariant.get(vKey) ?? [];
      vArr.push(item);
      chunk.itemsByVariant.set(vKey, vArr);

      if (
        item.kind === 'tallTree' ||
        item.kind === 'bush' ||
        item.kind === 'palm' ||
        item.kind === 'fern'
      ) {
        const sArr = chunk.itemsBySpecies.get(item.kind) ?? [];
        sArr.push(item);
        chunk.itemsBySpecies.set(item.kind, sArr);
        totalSpeciesCounts.set(item.kind, (totalSpeciesCounts.get(item.kind) ?? 0) + 1);
      }

      totalVariantCounts.set(vKey, (totalVariantCounts.get(vKey) ?? 0) + 1);
    }

    return {
      chunks: chunkList,
      maxPerVariant: totalVariantCounts,
      maxPerSpecies: totalSpeciesCounts,
    };
  }, [preset.densityMultiplier]);

  const branchMeshRefs = useRef<Map<string, THREE.InstancedMesh>>(new Map());
  const leafMeshRefs = useRef<Map<string, THREE.InstancedMesh>>(new Map());
  const lodMeshRefs = useRef<Map<VegetationSpecies, THREE.InstancedMesh>>(new Map());
  const grassMeshRefs = useRef<Map<string, THREE.InstancedMesh>>(new Map());
  const rockMeshRefs = useRef<Map<string, THREE.InstancedMesh>>(new Map());
  const phaseAttrsRef = useRef<Map<string, THREE.InstancedBufferAttribute>>(new Map());

  const ensurePhaseAttr = (
    mesh: THREE.InstancedMesh | null,
    attrKey: string,
    capacity: number
  ): THREE.InstancedBufferAttribute | null => {
    if (!mesh) return null;
    let attr = phaseAttrsRef.current.get(attrKey);
    if (!attr || attr.count < capacity) {
      attr = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
      attr.setUsage(THREE.DynamicDrawUsage);
      phaseAttrsRef.current.set(attrKey, attr);
    }
    if (mesh.geometry.getAttribute('aInstancePhase') !== attr) {
      mesh.geometry.setAttribute('aInstancePhase', attr);
    }
    return attr;
  };

  const frustum = useMemo(() => new THREE.Frustum(), []);
  const projScreenMatrix = useMemo(() => new THREE.Matrix4(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lastChunkSignatureRef = useRef<string>('');

  useEffect(() => {
    lastChunkSignatureRef.current = '';
  }, [chunks, quality]);

  useFrame((_, delta) => {
    const store = useGameStore.getState();
    windUniformsRef.current.uWindStrength.value = reduceMotion
      ? 0.15
      : store.liveWindStrength;
    windUniformsRef.current.uWindDir.value.set(
      store.liveWindDir[0],
      store.liveWindDir[1]
    );
    if (!reduceMotion) {
      windUniformsRef.current.uWindTime.value += Math.min(delta, 0.05);
    }

    camera.updateMatrixWorld();
    projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    const camZ = camera.position.z;
    const lodDist = preset.lodSwitchDistance;
    const maxDist = preset.maxVegetationDistance;

    const activeChunks: { chunk: ScatterChunk; useLod: boolean }[] = [];
    let signature = '';

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const dz = Math.abs(chunk.centerZ - camZ);
      if (dz > maxDist + ENVIRONMENT_CONFIG.chunks.sizeZ * 0.6) continue;
      if (!frustum.intersectsBox(chunk.bounds)) continue;

      const useLod = dz > lodDist;
      activeChunks.push({ chunk, useLod });
      signature += `${chunk.id}:${useLod ? 1 : 0};`;
    }

    if (signature === lastChunkSignatureRef.current) return;
    lastChunkSignatureRef.current = signature;

    // 1. L-system vegetation species
    for (const species of TREE_SPECIES) {
      const variants = variantData[species];
      for (const variant of variants) {
        const vKey = getVariantKey(species, variant.variantIndex);
        const branchMesh = branchMeshRefs.current.get(vKey);
        const leafMesh = leafMeshRefs.current.get(vKey);
        const cap = Math.max(1, maxPerVariant.get(vKey) ?? 1);
        const branchPhaseAttr = ensurePhaseAttr(branchMesh ?? null, `b:${vKey}`, cap);
        const leafPhaseAttr = ensurePhaseAttr(leafMesh ?? null, `l:${vKey}`, cap);
        let idx = 0;

        for (const { chunk, useLod } of activeChunks) {
          if (useLod) continue;
          const items = chunk.itemsByVariant.get(vKey);
          if (!items) continue;

          for (let j = 0; j < items.length; j++) {
            const p = items[j];
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
            dummy.scale.setScalar(p.scale);
            dummy.updateMatrix();

            if (branchMesh) {
              branchMesh.setMatrixAt(idx, dummy.matrix);
              branchPhaseAttr?.setX(idx, p.phase);
            }
            if (leafMesh) {
              leafMesh.setMatrixAt(idx, dummy.matrix);
              leafMesh.setColorAt(idx, p.color);
              leafPhaseAttr?.setX(idx, p.phase);
            }
            idx++;
          }
        }

        if (branchMesh) {
          branchMesh.count = idx;
          branchMesh.instanceMatrix.needsUpdate = true;
          if (branchPhaseAttr) branchPhaseAttr.needsUpdate = true;
        }
        if (leafMesh) {
          leafMesh.count = idx;
          leafMesh.instanceMatrix.needsUpdate = true;
          if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
          if (leafPhaseAttr) leafPhaseAttr.needsUpdate = true;
        }
      }

      const lodMesh = lodMeshRefs.current.get(species);
      if (lodMesh) {
        const lodCap = Math.max(1, maxPerSpecies.get(species) ?? 1);
        const lodPhaseAttr = ensurePhaseAttr(lodMesh, `lod:${species}`, lodCap);
        let lodIdx = 0;
        for (const { chunk, useLod } of activeChunks) {
          if (!useLod) continue;
          const items = chunk.itemsBySpecies.get(species);
          if (!items) continue;

          for (let j = 0; j < items.length; j++) {
            const p = items[j];
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(0, p.rotY, 0);
            dummy.scale.setScalar(p.scale);
            dummy.updateMatrix();
            lodMesh.setMatrixAt(lodIdx, dummy.matrix);
            lodMesh.setColorAt(lodIdx, p.color);
            lodPhaseAttr?.setX(lodIdx, p.phase);
            lodIdx++;
          }
        }
        lodMesh.count = lodIdx;
        lodMesh.instanceMatrix.needsUpdate = true;
        if (lodMesh.instanceColor) lodMesh.instanceColor.needsUpdate = true;
        if (lodPhaseAttr) lodPhaseAttr.needsUpdate = true;
      }
    }

    // 2. Grass tufts (near/mid chunks only for performance)
    for (let v = 0; v < grassVariants.length; v++) {
      const vKey = getVariantKey('grass', v);
      const grassMesh = grassMeshRefs.current.get(vKey);
      if (!grassMesh) continue;
      const gCap = Math.max(1, maxPerVariant.get(vKey) ?? 1);
      const grassPhaseAttr = ensurePhaseAttr(grassMesh, `g:${vKey}`, gCap);

      let gIdx = 0;
      for (const { chunk, useLod } of activeChunks) {
        if (useLod) continue;
        const items = chunk.itemsByVariant.get(vKey);
        if (!items) continue;
        for (let j = 0; j < items.length; j++) {
          const p = items[j];
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          grassMesh.setMatrixAt(gIdx, dummy.matrix);
          grassMesh.setColorAt(gIdx, p.color);
          grassPhaseAttr?.setX(gIdx, p.phase);
          gIdx++;
        }
      }
      grassMesh.count = gIdx;
      grassMesh.instanceMatrix.needsUpdate = true;
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      if (grassPhaseAttr) grassPhaseAttr.needsUpdate = true;
    }

    // 3. Rocks (visible across all active chunks)
    for (let v = 0; v < rockVariants.length; v++) {
      const vKey = getVariantKey('rock', v);
      const rockMesh = rockMeshRefs.current.get(vKey);
      if (!rockMesh) continue;

      let rIdx = 0;
      for (const { chunk } of activeChunks) {
        const items = chunk.itemsByVariant.get(vKey);
        if (!items) continue;
        for (let j = 0; j < items.length; j++) {
          const p = items[j];
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          rockMesh.setMatrixAt(rIdx, dummy.matrix);
          rockMesh.setColorAt(rIdx, p.color);
          rIdx++;
        }
      }
      rockMesh.count = rIdx;
      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    }
  });

  const getLeafMaterial = (species: VegetationSpecies) => {
    switch (species) {
      case 'tallTree':
        return materials.broadleafMat;
      case 'bush':
        return materials.bushLeafMat;
      case 'palm':
        return materials.palmFrondMat;
      case 'fern':
        return materials.fernFrondMat;
    }
  };

  const getLeafDepthMaterial = (species: VegetationSpecies) => {
    switch (species) {
      case 'tallTree':
        return materials.broadleafDepthMat;
      case 'bush':
        return materials.bushDepthMat;
      case 'palm':
        return materials.palmDepthMat;
      case 'fern':
        return materials.fernDepthMat;
    }
  };

  const getBarkMaterial = (species: VegetationSpecies) =>
    species === 'palm' ? materials.palmBarkMat : materials.treeBarkMat;

  return (
    <group name="jungle-vegetation">
      {TREE_SPECIES.map((species) => {
        const variants = variantData[species];
        const lodCapacity = Math.max(1, maxPerSpecies.get(species) ?? 1);
        const lodGeo = variants[0].lodGeometry;

        return (
          <group key={species}>
            {variants.map((variant) => {
              const vKey = getVariantKey(species, variant.variantIndex);
              const capacity = Math.max(1, maxPerVariant.get(vKey) ?? 1);

              return (
                <group key={vKey}>
                  {variant.branchGeometry && (
                    <instancedMesh
                      ref={(mesh) => {
                        if (mesh) branchMeshRefs.current.set(vKey, mesh);
                        else branchMeshRefs.current.delete(vKey);
                      }}
                      args={[variant.branchGeometry, getBarkMaterial(species), capacity]}
                      customDepthMaterial={materials.barkDepthMat}
                      frustumCulled={false}
                      castShadow={preset.shadowsEnabled}
                      receiveShadow={preset.shadowsEnabled}
                    />
                  )}
                  <instancedMesh
                    ref={(mesh) => {
                      if (mesh) leafMeshRefs.current.set(vKey, mesh);
                      else leafMeshRefs.current.delete(vKey);
                    }}
                    args={[variant.leafGeometry, getLeafMaterial(species), capacity]}
                    customDepthMaterial={getLeafDepthMaterial(species)}
                    frustumCulled={false}
                    castShadow={preset.shadowsEnabled}
                    receiveShadow={preset.shadowsEnabled}
                  />
                </group>
              );
            })}

            <instancedMesh
              ref={(mesh) => {
                if (mesh) lodMeshRefs.current.set(species, mesh);
                else lodMeshRefs.current.delete(species);
              }}
              args={[lodGeo, materials.lodMat, lodCapacity]}
              frustumCulled={false}
              castShadow={false}
              receiveShadow={false}
            />
          </group>
        );
      })}

      {/* Scattered Grass Tufts */}
      {grassVariants.map((geo, v) => {
        const vKey = getVariantKey('grass', v);
        const capacity = Math.max(1, maxPerVariant.get(vKey) ?? 1);
        return (
          <instancedMesh
            key={vKey}
            ref={(mesh) => {
              if (mesh) grassMeshRefs.current.set(vKey, mesh);
              else grassMeshRefs.current.delete(vKey);
            }}
            args={[geo, materials.grassMat, capacity]}
            frustumCulled={false}
            castShadow={false}
            receiveShadow={preset.shadowsEnabled}
          />
        );
      })}

      {/* Scattered Jungle & Roadside Rocks */}
      {rockVariants.map((geo, v) => {
        const vKey = getVariantKey('rock', v);
        const capacity = Math.max(1, maxPerVariant.get(vKey) ?? 1);
        return (
          <instancedMesh
            key={vKey}
            ref={(mesh) => {
              if (mesh) rockMeshRefs.current.set(vKey, mesh);
              else rockMeshRefs.current.delete(vKey);
            }}
            args={[geo, rockTriplanar.material, capacity]}
            frustumCulled={false}
            castShadow={preset.shadowsEnabled}
            receiveShadow={preset.shadowsEnabled}
          />
        );
      })}
    </group>
  );
}
