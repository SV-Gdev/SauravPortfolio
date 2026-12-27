'use client';

import { useEffect, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { Achievement } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';

interface AchievementCollectibleProps {
  achievement: Achievement;
  isCollected: boolean;
  isNear: boolean;
  reduceMotion: boolean;
}

export default function AchievementCollectible({
  achievement,
  isCollected,
  isNear,
  reduceMotion,
}: AchievementCollectibleProps) {
  const [hovered, setHovered] = useState(false);
  const spinnerRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const { openModal, unlockAudio } = useGameStore();

  const x = achievement.side === 'left' ? -3.1 : 3.1;
  const isIeee = achievement.id === 'ieee-ic3et-2025';

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((state, delta) => {
    if (spinnerRef.current && !reduceMotion) {
      spinnerRef.current.rotation.y += delta * (hovered ? 2.6 : 1.25);
      spinnerRef.current.position.y =
        2.05 + Math.sin(state.clock.elapsedTime * 2.4 + achievement.roadZ) * 0.16;
    }
    if (ringRef.current && !reduceMotion) {
      ringRef.current.rotation.z -= delta * 0.9;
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
    if (e.delta > 10) return;
    unlockAudio();
    arcadeAudio.unlock();
    arcadeAudio.playCollect();
    openModal({ type: 'achievement', id: achievement.id });
  };

  const nightGlowFactor = useGameStore((s) => s.nightGlowFactor);
  const primaryColor = isCollected ? '#00e5ff' : isIeee ? '#ffd166' : '#ff2bd6';
  const glowIntensity = (hovered ? 2.4 : isNear ? 1.9 : 1.25) + nightGlowFactor * 0.9;

  return (
    <group
      position={[x, 0, achievement.roadZ]}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {/* Checkpoint Pedestal */}
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.75, 0.95, 0.5, 16]} />
        <meshStandardMaterial color="#180033" metalness={0.75} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.58, 0.78, 24]} />
        <meshBasicMaterial color={primaryColor} />
      </mesh>

      {/* Floating Trophy / Arcade Coin Collectible */}
      <group ref={spinnerRef} position={[0, 2.05, 0]}>
        {isIeee ? (
          <>
            {/* IEEE Golden/Cyan Trophy Crystal */}
            <mesh>
              <octahedronGeometry args={[0.62, 0]} />
              <meshStandardMaterial
                color={primaryColor}
                emissive={primaryColor}
                emissiveIntensity={glowIntensity}
                metalness={0.5}
                roughness={0.2}
              />
            </mesh>
            <mesh ref={ringRef} rotation={[Math.PI / 3, 0, 0]}>
              <torusGeometry args={[0.92, 0.055, 12, 32]} />
              <meshStandardMaterial
                color="#00e5ff"
                emissive="#00e5ff"
                emissiveIntensity={1.6}
              />
            </mesh>
          </>
        ) : (
          <>
            {/* Floating Arcade Coin / Medal */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.62, 0.62, 0.16, 20]} />
              <meshStandardMaterial
                color={primaryColor}
                emissive={primaryColor}
                emissiveIntensity={glowIntensity}
                metalness={0.7}
                roughness={0.2}
              />
            </mesh>
            <mesh ref={ringRef}>
              <torusGeometry args={[0.85, 0.04, 10, 28]} />
              <meshStandardMaterial
                color="#ffd166"
                emissive="#ffd166"
                emissiveIntensity={1.3}
              />
            </mesh>
          </>
        )}
      </group>

      {/* Always-visible Label */}
      <Text
        position={[0, 3.35, 0]}
        anchorX="center"
        anchorY="middle"
        fontSize={0.2}
        maxWidth={3.2}
        textAlign="center"
        color="#ffffff"
      >
        {isIeee ? 'IEEE IC3ET 2025' : achievement.badge.toUpperCase()}
      </Text>
      <Text
        position={[0, 3.05, 0]}
        anchorX="center"
        anchorY="middle"
        fontSize={0.14}
        color={isCollected ? '#00e5ff' : '#ffd166'}
      >
        {isCollected ? 'COLLECTED • TAP TO VIEW' : 'TAP TO COLLECT'}
      </Text>
    </group>
  );
}
