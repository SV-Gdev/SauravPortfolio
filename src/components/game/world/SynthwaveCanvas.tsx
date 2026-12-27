'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { achievements, projects, ROAD_END_Z } from '@/data/portfolio';
import { ROAD_STOPS, useGameStore } from '@/store/gameStore';
import { QUALITY_PRESETS } from './env/environmentConfig';
import SynthwaveEnvironment from './SynthwaveEnvironment';
import RobotAvatar from './RobotAvatar';
import ProjectBillboard from './ProjectBillboard';
import AchievementCollectible from './AchievementCollectible';
import ContactGate from './ContactGate';

interface SceneControllerProps {
  hasCustomGlb: boolean;
  lookOffsetRef: React.MutableRefObject<{ yaw: number; pitch: number; dragging: boolean }>;
}

function SceneController({ hasCustomGlb, lookOffsetRef }: SceneControllerProps) {
  const {
    screen,
    robotZ,
    isRunning,
    stoppedAtId,
    visitedStops,
    collectedAchievements,
    quality,
    reduceMotion,
    activeModal,
    setRobotZ,
    arriveAtStop,
  } = useGameStore();

  const { camera, gl, invalidate } = useThree();
  const perfRef = useRef({ frames: 0, lastTime: performance.now(), fps: 60 });

  // Gentle spline along highway from Z=0 to ROAD_END_Z
  const roadSpline = useMemo(() => {
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.35, 0, -45),
      new THREE.Vector3(0.35, 0, -90),
      new THREE.Vector3(-0.25, 0, -135),
      new THREE.Vector3(0, 0, ROAD_END_Z),
    ]);
  }, []);

  const getXOnSpline = (z: number) => {
    const t = Math.max(0, Math.min(1, Math.abs(z) / Math.abs(ROAD_END_Z)));
    return roadSpline.getPointAt(t).x;
  };

  const robotX = getXOnSpline(robotZ);

  // Trigger render on store updates when frameloop is 'demand'
  useEffect(() => {
    invalidate();
  }, [screen, robotZ, activeModal, quality, reduceMotion, invalidate]);

  useFrame((state, delta) => {
    const safeDelta = Math.min(delta, 0.05);

    // Lightweight FPS & draw-call telemetry for runtime verification
    perfRef.current.frames += 1;
    const now = performance.now();
    const elapsed = now - perfRef.current.lastTime;
    if (elapsed >= 500) {
      perfRef.current.fps = Math.round((perfRef.current.frames * 1000) / elapsed);
      perfRef.current.frames = 0;
      perfRef.current.lastTime = now;
      if (typeof window !== 'undefined') {
        (window as unknown as Record<string, unknown>).__PORTFOLIO_PERF__ = {
          fps: perfRef.current.fps,
          drawCalls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          quality,
        };
      }
    }

    // Advance robot along auto-run spline when playing & running & no modal open
    if (screen === 'playing' && isRunning && !activeModal) {
      const speed = reduceMotion ? 16 : 9.5;
      const nextZ = Math.max(ROAD_END_Z, robotZ - speed * safeDelta);

      // Check if we reached the next unvisited checkpoint stop
      const nextStopIdx = ROAD_STOPS.findIndex(
        (stop) => !visitedStops.includes(stop.id) && nextZ <= stop.z + 7
      );

      if (nextStopIdx !== -1) {
        const stop = ROAD_STOPS[nextStopIdx];
        setRobotZ(stop.z + 7);
        arriveAtStop(stop.id, nextStopIdx);
      } else {
        setRobotZ(nextZ);
      }
    }

    // Spring look offset back gently when not dragging
    if (!lookOffsetRef.current.dragging) {
      lookOffsetRef.current.yaw = THREE.MathUtils.lerp(lookOffsetRef.current.yaw, 0, 0.06);
      lookOffsetRef.current.pitch = THREE.MathUtils.lerp(lookOffsetRef.current.pitch, 0, 0.06);
    }

    // Camera transition between Menu/Loading (front-3/4 view) and Playing (behind robot)
    if (screen === 'playing' || screen === 'paused') {
      const targetPos = new THREE.Vector3(
        robotX + lookOffsetRef.current.yaw * 2.4,
        2.75 + lookOffsetRef.current.pitch * 1.1,
        robotZ + 6.4
      );
      const lookTarget = new THREE.Vector3(
        robotX + lookOffsetRef.current.yaw * 3.5,
        1.45 + lookOffsetRef.current.pitch * 1.2,
        robotZ - 11
      );
      camera.position.lerp(targetPos, reduceMotion ? 1 : 0.09);
      camera.lookAt(lookTarget);
    } else {
      const t = state.clock.elapsedTime;
      const driftX = reduceMotion ? 0 : Math.sin(t * 0.35) * 0.45;
      const targetPos = new THREE.Vector3(3.1 + driftX, 2.15, 5.1);
      const lookTarget = new THREE.Vector3(0, 1.25, -4);
      camera.position.lerp(targetPos, 0.07);
      camera.lookAt(lookTarget);
    }
  });

  return (
    <>
      <SynthwaveEnvironment
        robotZ={robotZ}
        isRunning={screen === 'playing' && isRunning && !activeModal}
        quality={quality}
        reduceMotion={reduceMotion}
      />

      <RobotAvatar
        position={[robotX, 0, robotZ]}
        isRunning={screen === 'playing' && isRunning && !activeModal}
        reduceMotion={reduceMotion}
        hasCustomGlb={hasCustomGlb}
      />

      {projects.map((project) => (
        <ProjectBillboard
          key={project.id}
          project={project}
          isNear={stoppedAtId === project.id}
          reduceMotion={reduceMotion}
        />
      ))}

      {achievements.map((achievement) => (
        <AchievementCollectible
          key={achievement.id}
          achievement={achievement}
          isCollected={collectedAchievements.includes(achievement.id)}
          isNear={stoppedAtId === achievement.id}
          reduceMotion={reduceMotion}
        />
      ))}

      <ContactGate reduceMotion={reduceMotion} />
    </>
  );
}

export default function SynthwaveCanvas() {
  const { screen, activeModal, isTabHidden, quality, reduceMotion, setSceneReady } =
    useGameStore();
  const [hasCustomGlb, setHasCustomGlb] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const lookOffsetRef = useRef({ yaw: 0, pitch: 0, dragging: false });
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setIsMobile(
      window.innerWidth < 768 ||
        /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent)
    );

    fetch('/models/robot.glb', { method: 'HEAD' })
      .then((res) => {
        if (res.ok) setHasCustomGlb(true);
      })
      .catch(() => {});
  }, []);

  const frameloop: 'always' | 'demand' | 'never' = isTabHidden
    ? 'never'
    : screen === 'paused' || Boolean(activeModal) || (screen === 'menu' && reduceMotion)
    ? 'demand'
    : 'always';

  const preset = QUALITY_PRESETS[quality];
  const maxDpr = isMobile ? Math.min(1.5, preset.maxDpr) : preset.maxDpr;

  return (
    <div
      className="fixed inset-0 z-0"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        dragStartRef.current = { x: e.clientX, y: e.clientY };
        lookOffsetRef.current.dragging = true;
      }}
      onPointerMove={(e) => {
        if (!dragStartRef.current || !lookOffsetRef.current.dragging) return;
        const dx = (e.clientX - dragStartRef.current.x) / Math.max(window.innerWidth, 1);
        const dy = (e.clientY - dragStartRef.current.y) / Math.max(window.innerHeight, 1);
        lookOffsetRef.current.yaw = THREE.MathUtils.clamp(-dx * 2.2, -1.1, 1.1);
        lookOffsetRef.current.pitch = THREE.MathUtils.clamp(dy * 1.4, -0.5, 0.7);
      }}
      onPointerUp={() => {
        dragStartRef.current = null;
        lookOffsetRef.current.dragging = false;
      }}
      onPointerCancel={() => {
        dragStartRef.current = null;
        lookOffsetRef.current.dragging = false;
      }}
    >
      <Canvas
        dpr={[1, maxDpr]}
        frameloop={frameloop}
        shadows={preset.shadowsEnabled}
        camera={{ position: [3.1, 2.15, 5.1], fov: 55, near: 0.1, far: 420 }}
        gl={{
          antialias: quality !== 'low',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
        }}
        onCreated={() => setSceneReady(true)}
      >
        <SceneController hasCustomGlb={hasCustomGlb} lookOffsetRef={lookOffsetRef} />
        {quality !== 'low' && (
          <EffectComposer multisampling={0}>
            <Bloom
              mipmapBlur
              luminanceThreshold={1.04}
              luminanceSmoothing={0.3}
              intensity={0.36}
            />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
