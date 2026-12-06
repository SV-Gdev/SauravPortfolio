'use client';

/**
 * RobotAvatar
 * -----------
 * To swap in a custom rigged 3D character:
 * 1. Place your model at: /public/models/robot.glb
 * 2. Ensure it contains animation clips named "Idle" and "Run"
 * 3. The component checks for /models/robot.glb automatically and uses AnimationMixer
 *    to crossfade between Idle and Run. Otherwise it renders the procedural synthwave robot.
 */

import { Suspense, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { arcadeAudio } from '@/lib/audio';

interface RobotAvatarProps {
  isRunning: boolean;
  reduceMotion: boolean;
  hasCustomGlb: boolean;
  position?: [number, number, number];
}

function GlbRobot({ isRunning }: { isRunning: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF('/models/robot.glb');
  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    const idleAction = actions?.Idle || actions?.idle || Object.values(actions || {})[0];
    const runAction = actions?.Run || actions?.run || Object.values(actions || {})[1] || idleAction;

    if (isRunning && runAction) {
      idleAction?.fadeOut(0.2);
      runAction.reset().fadeIn(0.2).play();
    } else if (idleAction) {
      runAction?.fadeOut(0.2);
      idleAction.reset().fadeIn(0.2).play();
    }
  }, [actions, isRunning]);

  return (
    <group ref={groupRef} rotation={[0, Math.PI, 0]}>
      <primitive object={scene} />
    </group>
  );
}

function ProceduralRobot({
  isRunning,
  reduceMotion,
}: {
  isRunning: boolean;
  reduceMotion: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const lastStepSign = useRef<number>(1);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!rootRef.current || !torsoRef.current) return;

    if (isRunning && !reduceMotion) {
      const cycle = t * 10.5;
      const swing = Math.sin(cycle);
      const bob = Math.abs(Math.cos(cycle)) * 0.11;

      rootRef.current.position.y = bob;
      torsoRef.current.rotation.x = -0.14; // Forward sprint lean
      torsoRef.current.rotation.y = swing * 0.08;

      if (leftArmRef.current) leftArmRef.current.rotation.x = swing * 0.78;
      if (rightArmRef.current) rightArmRef.current.rotation.x = -swing * 0.78;
      if (leftLegRef.current) leftLegRef.current.rotation.x = -swing * 0.85;
      if (rightLegRef.current) rightLegRef.current.rotation.x = swing * 0.85;
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 2) * 0.05;
        headRef.current.rotation.x = 0.08;
      }

      // Trigger crisp footstep tick at each stride peak
      const sign = swing >= 0 ? 1 : -1;
      if (sign !== lastStepSign.current) {
        lastStepSign.current = sign;
        arcadeAudio.playFootstep();
      }
    } else {
      // Idle breathing & subtle scan
      const breathe = reduceMotion ? 0 : Math.sin(t * 2.2) * 0.035;
      rootRef.current.position.y = breathe;
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, 0, 0.15);
      torsoRef.current.rotation.y = THREE.MathUtils.lerp(torsoRef.current.rotation.y, 0, 0.15);

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
          leftArmRef.current.rotation.x,
          Math.sin(t * 1.8) * 0.06,
          0.15
        );
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.x,
          -Math.sin(t * 1.8) * 0.06,
          0.15
        );
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, 0, 0.18);
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, 0, 0.18);
      }
      if (headRef.current) {
        headRef.current.rotation.y = reduceMotion ? 0 : Math.sin(t * 1.1) * 0.18;
        headRef.current.rotation.x = 0;
      }
    }

    if (coreRef.current) {
      const mat = coreRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.6 + Math.sin(t * 4) * 0.45;
    }
  });

  // Robot faces -Z (down the synthwave highway)
  return (
    <group ref={rootRef}>
      {/* Torso Group */}
      <group ref={torsoRef} position={[0, 1.32, 0]}>
        {/* Main Armored Chest - Light grey with subtle rust */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.72, 0.82, 0.46]} />
          <meshStandardMaterial
            color="#a8a8ac"
            metalness={0.75}
            roughness={0.4}
          />
        </mesh>

        {/* Chest Core (front) - Faint amber glow */}
        <mesh ref={coreRef} position={[0, 0.08, -0.25]}>
          <octahedronGeometry args={[0.16, 0]} />
          <meshStandardMaterial
            color="#5d4a2a"
            emissive="#a0522d"
            emissiveIntensity={1.0}
            metalness={0.7}
            roughness={0.3}
          />
        </mesh>

        {/* Jetpack / Rear Thruster Core */}
        <mesh position={[0, 0.06, 0.27]}>
          <boxGeometry args={[0.44, 0.52, 0.16]} />
          <meshStandardMaterial
            color="#9a9a9e"
            metalness={0.8}
            roughness={0.35}
          />
        </mesh>
        <mesh position={[-0.12, -0.05, 0.36]}>
          <cylinderGeometry args={[0.07, 0.09, 0.18, 12]} />
          <meshStandardMaterial
            color="#8a8a8e"
            emissive="#8b5a2a"
            emissiveIntensity={0.6}
            metalness={0.8}
            roughness={0.4}
          />
        </mesh>
        <mesh position={[0.12, -0.05, 0.36]}>
          <cylinderGeometry args={[0.07, 0.09, 0.18, 12]} />
          <meshStandardMaterial
            color="#8a8a8e"
            emissive="#8b5a2a"
            emissiveIntensity={0.6}
            metalness={0.8}
            roughness={0.4}
          />
        </mesh>

        {/* Shoulder Pauldrons - Light steel with rust edges */}
        <mesh position={[-0.46, 0.3, 0]}>
          <boxGeometry args={[0.24, 0.22, 0.42]} />
          <meshStandardMaterial
            color="#a0a0a4"
            metalness={0.75}
            roughness={0.45}
          />
        </mesh>
        <mesh position={[0.46, 0.3, 0]}>
          <boxGeometry args={[0.24, 0.22, 0.42]} />
          <meshStandardMaterial
            color="#a0a0a4"
            metalness={0.75}
            roughness={0.45}
          />
        </mesh>

        {/* Head - Light gunmetal grey with weathered plating */}
        <group ref={headRef} position={[0, 0.68, 0]}>
          <mesh>
            <boxGeometry args={[0.46, 0.4, 0.42]} />
            <meshStandardMaterial
              color="#b0b0b4"
              metalness={0.75}
              roughness={0.4}
            />
          </mesh>
          {/* Visor - Dim amber/orange */}
          <mesh position={[0, 0.03, -0.22]}>
            <boxGeometry args={[0.38, 0.13, 0.04]} />
            <meshStandardMaterial
              color="#5a4520"
              emissive="#cc6600"
              emissiveIntensity={1.3}
              metalness={0.5}
              roughness={0.2}
            />
          </mesh>
          {/* Rear Helmet Strip - Rusty metal */}
          <mesh position={[0, 0.04, 0.22]}>
            <boxGeometry args={[0.3, 0.07, 0.03]} />
            <meshStandardMaterial
              color="#5a3a1a"
              emissive="#8b4513"
              emissiveIntensity={0.5}
              metalness={0.7}
              roughness={0.4}
            />
          </mesh>
          {/* Antenna - Light weathered metal */}
          <mesh position={[0.16, 0.3, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.22, 8]} />
            <meshStandardMaterial
              color="#9a9a9d"
              metalness={0.85}
              roughness={0.35}
            />
          </mesh>
        </group>

        {/* Left Arm - Light aged iron texture with darker joints */}
        <group ref={leftArmRef} position={[-0.48, 0.2, 0]}>
          <mesh position={[0, -0.28, 0]}>
            <boxGeometry args={[0.18, 0.56, 0.2]} />
            <meshStandardMaterial
              color="#a8a8ab"
              metalness={0.75}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, -0.58, 0]}>
            <boxGeometry args={[0.16, 0.14, 0.18]} />
            <meshStandardMaterial
              color="#5a3a1a"
              emissive="#8b4a1a"
              emissiveIntensity={0.4}
              metalness={0.7}
              roughness={0.45}
            />
          </mesh>
        </group>

        {/* Right Arm - Light aged iron texture with darker joints */}
        <group ref={rightArmRef} position={[0.48, 0.2, 0]}>
          <mesh position={[0, -0.28, 0]}>
            <boxGeometry args={[0.18, 0.56, 0.2]} />
            <meshStandardMaterial
              color="#a8a8ab"
              metalness={0.75}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, -0.58, 0]}>
            <boxGeometry args={[0.16, 0.14, 0.18]} />
            <meshStandardMaterial
              color="#5a3a1a"
              emissive="#8b4a1a"
              emissiveIntensity={0.4}
              metalness={0.7}
              roughness={0.45}
            />
          </mesh>
        </group>
      </group>

      {/* Waist - Light charcoal metal */}
      <mesh position={[0, 0.85, 0]}>
        <boxGeometry args={[0.52, 0.16, 0.36]} />
        <meshStandardMaterial
          color="#9a9a9d"
          metalness={0.8}
          roughness={0.45}
        />
      </mesh>

      {/* Left Leg - Light grey with scratches and rust patches at joints */}
      <group ref={leftLegRef} position={[-0.19, 0.78, 0]}>
        <mesh position={[0, -0.34, 0]}>
          <boxGeometry args={[0.22, 0.64, 0.24]} />
          <meshStandardMaterial
            color="#a0a0a3"
            metalness={0.75}
            roughness={0.45}
          />
        </mesh>
        <mesh position={[0, -0.7, -0.05]}>
          <boxGeometry args={[0.24, 0.16, 0.34]} />
          <meshStandardMaterial
            color="#5a3a1a"
            emissive="#8b4a1a"
            emissiveIntensity={0.3}
            metalness={0.7}
            roughness={0.45}
          />
        </mesh>
      </group>

      {/* Right Leg - Light grey with scratches and rust patches at joints */}
      <group ref={rightLegRef} position={[0.19, 0.78, 0]}>
        <mesh position={[0, -0.34, 0]}>
          <boxGeometry args={[0.22, 0.64, 0.24]} />
          <meshStandardMaterial
            color="#a0a0a3"
            metalness={0.75}
            roughness={0.45}
          />
        </mesh>
        <mesh position={[0, -0.7, -0.05]}>
          <boxGeometry args={[0.24, 0.16, 0.34]} />
          <meshStandardMaterial
            color="#5a3a1a"
            emissive="#8b4a1a"
            emissiveIntensity={0.3}
            metalness={0.7}
            roughness={0.45}
          />
        </mesh>
      </group>
    </group>
  );
}

export default function RobotAvatar({
  isRunning,
  reduceMotion,
  hasCustomGlb,
  position = [0, 0, 0],
}: RobotAvatarProps) {
  return (
    <group position={position}>
      {/* Ground shadow ring - subtle light ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.52, 0.78, 24]} />
        <meshBasicMaterial color="#888888" transparent opacity={0.25} />
      </mesh>

      {hasCustomGlb ? (
        <Suspense fallback={<ProceduralRobot isRunning={isRunning} reduceMotion={reduceMotion} />}>
          <GlbRobot isRunning={isRunning} />
        </Suspense>
      ) : (
        <ProceduralRobot isRunning={isRunning} reduceMotion={reduceMotion} />
      )}
    </group>
  );
}