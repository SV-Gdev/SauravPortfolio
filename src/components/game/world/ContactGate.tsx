'use client';

import { useEffect, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { ROAD_END_Z } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';

export default function ContactGate({ reduceMotion }: { reduceMotion: boolean }) {
  const [hovered, setHovered] = useState(false);
  const ringRef = useRef<THREE.Mesh>(null);
  const { openModal, unlockAudio } = useGameStore();

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((_, delta) => {
    if (ringRef.current && !reduceMotion) {
      ringRef.current.rotation.z += delta * (hovered ? 1.5 : 0.6);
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
    arcadeAudio.playModalOpen();
    openModal({ type: 'contact' });
  };

  const nightGlowFactor = useGameStore((s) => s.nightGlowFactor);
  const portalColor = hovered ? '#ffd166' : '#00e5ff';
  const pillarGlow = 0.85 + nightGlowFactor * 0.75;
  const beamGlow = 1.2 + nightGlowFactor * 0.85;

  return (
    <group
      position={[0, 0, ROAD_END_Z]}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {/* Left & Right Gate Pillars */}
      <mesh position={[-4.2, 2.8, 0]}>
        <boxGeometry args={[0.7, 5.6, 0.7]} />
        <meshStandardMaterial color="#180036" emissive="#ff2bd6" emissiveIntensity={pillarGlow} />
      </mesh>
      <mesh position={[4.2, 2.8, 0]}>
        <boxGeometry args={[0.7, 5.6, 0.7]} />
        <meshStandardMaterial color="#180036" emissive="#ff2bd6" emissiveIntensity={pillarGlow} />
      </mesh>

      {/* Top Crossbeam */}
      <mesh position={[0, 5.7, 0]}>
        <boxGeometry args={[9.2, 0.75, 0.8]} />
        <meshStandardMaterial color="#120024" emissive={portalColor} emissiveIntensity={beamGlow} />
      </mesh>

      {/* Swirling Portal Ring & Translucent Energy Field */}
      <mesh ref={ringRef} position={[0, 2.8, 0]}>
        <torusGeometry args={[2.5, 0.12, 14, 48]} />
        <meshStandardMaterial
          color={portalColor}
          emissive={portalColor}
          emissiveIntensity={hovered ? 2.4 : 1.6}
        />
      </mesh>

      <mesh position={[0, 2.8, 0]}>
        <circleGeometry args={[2.35, 36]} />
        <meshBasicMaterial
          color="#ff2bd6"
          transparent
          opacity={hovered ? 0.38 : 0.22}
          side={THREE.DoubleSide}
        />
      </mesh>

      <Text
        position={[0, 5.72, 0.45]}
        anchorX="center"
        anchorY="middle"
        fontSize={0.44}
        color="#ffffff"
      >
        CONTACT PORTAL
      </Text>
      <Text
        position={[0, 2.8, 0.2]}
        anchorX="center"
        anchorY="middle"
        fontSize={0.26}
        color="#ffd166"
      >
        TAP TO CONNECT
      </Text>
    </group>
  );
}
