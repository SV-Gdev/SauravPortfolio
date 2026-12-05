'use client';

import { useEffect, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { Project } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';

function BillboardImageScreen({ imageUrl }: { imageUrl: string }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    let loadedTexture: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();

    loader.load(
      imageUrl,
      (tex) => {
        if (!active) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        loadedTexture = tex;
        setTexture(tex);
      },
      undefined,
      () => {
        // Fallback solid dark panel if image fails
      }
    );

    return () => {
      active = false;
      if (loadedTexture) {
        loadedTexture.dispose();
      }
    };
  }, [imageUrl]);

  return (
    <mesh position={[0, 0.22, 0.14]}>
      <planeGeometry args={[3.7, 2.08]} />
      {texture ? (
        <meshBasicMaterial map={texture} toneMapped={false} />
      ) : (
        <meshBasicMaterial color="#240046" />
      )}
    </mesh>
  );
}

interface ProjectBillboardProps {
  project: Project;
  isNear: boolean;
  reduceMotion: boolean;
}

export default function ProjectBillboard({
  project,
  isNear,
  reduceMotion,
}: ProjectBillboardProps) {
  const [hovered, setHovered] = useState(false);
  const frameMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const groupRef = useRef<THREE.Group>(null);
  const { openModal, unlockAudio } = useGameStore();

  const side = project.side ?? 'left';
  const x = side === 'left' ? -4.35 : 4.35;
  const z = project.roadZ ?? -32;
  const rotY = side === 'left' ? 0.36 : -0.36;

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((state) => {
    if (frameMatRef.current) {
      const targetIntensity = hovered ? 2.4 : isNear ? 1.85 : 1.05;
      frameMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        frameMatRef.current.emissiveIntensity,
        targetIntensity,
        0.15
      );
    }
    if (groupRef.current && !reduceMotion) {
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.5 + z) * 0.06;
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
    arcadeAudio.playHover();
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 10) return; // Ignore drags
    unlockAudio();
    arcadeAudio.unlock();
    arcadeAudio.playModalOpen();
    openModal({ type: 'project', id: project.id });
  };

  const borderColor = hovered ? '#ffd166' : isNear ? '#ff2bd6' : '#00e5ff';

  return (
    <group
      ref={groupRef}
      position={[x, 0, z]}
      rotation={[0, rotY, 0]}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {/* Arcade Cabinet Pedestal */}
      <mesh position={[0, 0.8, 0]}>
        <boxGeometry args={[1.1, 1.6, 0.6]} />
        <meshStandardMaterial color="#16002b" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[1.8, 0.16, 1.0]} />
        <meshStandardMaterial color="#120024" emissive="#ff2bd6" emissiveIntensity={0.45} />
      </mesh>

      {/* Holographic Billboard Frame */}
      <group position={[0, 2.75, 0]}>
        <mesh>
          <boxGeometry args={[4.15, 3.05, 0.22]} />
          <meshStandardMaterial color="#0e001f" metalness={0.6} roughness={0.25} />
        </mesh>

        {/* Glowing Neon Outline Rim */}
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[4.3, 3.2, 0.16]} />
          <meshStandardMaterial
            ref={frameMatRef}
            color={borderColor}
            emissive={borderColor}
            emissiveIntensity={1.1}
          />
        </mesh>

        {/* Project Cover Image */}
        <BillboardImageScreen imageUrl={project.image} />

        {/* Always-visible label (no hover-only info) */}
        <Text
          position={[-1.78, -1.04, 0.15]}
          anchorX="left"
          anchorY="middle"
          fontSize={0.22}
          maxWidth={2.7}
          color="#ffffff"
        >
          {project.title.toUpperCase()}
        </Text>

        <Text
          position={[1.78, -1.04, 0.15]}
          anchorX="right"
          anchorY="middle"
          fontSize={0.14}
          color="#ffd166"
        >
          {hovered ? '[ OPEN ]' : 'TAP / CLICK'}
        </Text>

        <Text
          position={[-1.78, -1.28, 0.15]}
          anchorX="left"
          anchorY="middle"
          fontSize={0.13}
          color="#00e5ff"
        >
          {`${project.roleBadge} • ${project.category}`}
        </Text>
      </group>
    </group>
  );
}
