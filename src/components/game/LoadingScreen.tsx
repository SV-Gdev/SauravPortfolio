'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { projects } from '@/data/portfolio';
import { useGameStore } from '@/store/gameStore';

export default function LoadingScreen() {
  const { loadProgress, isSceneReady, setLoadProgress, finishLoading } = useGameStore();

  useEffect(() => {
    let cancelled = false;
    const totalAssets = projects.length + 1; // 3 project textures + robot model check
    let loadedCount = 0;

    const bump = () => {
      loadedCount += 1;
      if (!cancelled) {
        const assetPct = Math.round((loadedCount / totalAssets) * 70);
        setLoadProgress(Math.min(90, 20 + assetPct));
      }
    };

    // Real preload of project cover images
    projects.forEach((proj) => {
      const img = new Image();
      img.onload = bump;
      img.onerror = bump;
      img.src = proj.image;
    });

    // Real check for optional /models/robot.glb
    fetch('/models/robot.glb', { method: 'HEAD' })
      .catch(() => null)
      .finally(bump);

    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) {
        setLoadProgress(100);
        finishLoading();
      }
    }, 2400);

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
    };
  }, [setLoadProgress, finishLoading]);

  useEffect(() => {
    if (loadProgress >= 90 && isSceneReady) {
      setLoadProgress(100);
      const t = window.setTimeout(() => finishLoading(), 320);
      return () => window.clearTimeout(t);
    }
  }, [loadProgress, isSceneReady, setLoadProgress, finishLoading]);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#120024] px-6 text-white select-none"
      role="status"
      aria-label="Loading arcade portfolio"
    >
      {/* Subtle grid backdrop */}
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,43,214,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,229,255,0.35) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md border-2 border-[#00e5ff] bg-[#16002e]/95 p-8 shadow-[0_0_40px_rgba(255,43,214,0.35)]"
      >
        <div className="mb-3 flex items-center justify-between text-[11px] font-arcade text-[#ffd166]">
          <span>BOOT // SV-ARCADE</span>
          <span>{loadProgress}%</span>
        </div>

        <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white mb-6">
          SAURAV SHARMA
        </h1>

        {/* Segmented Arcade Progress Bar */}
        <div
          className="h-6 w-full border-2 border-[#ff2bd6] bg-[#0a0016] p-1"
          role="progressbar"
          aria-valuenow={loadProgress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-gradient-to-r from-[#ff2bd6] via-[#ffd166] to-[#00e5ff] transition-all duration-200"
            style={{ width: `${loadProgress}%` }}
          />
        </div>

        <div className="mt-5 flex items-center justify-between text-xs font-mono text-[#00e5ff]">
          <span className="animate-pulse font-arcade text-[10px] tracking-widest text-[#ff2bd6]">
            INSERT COIN
          </span>
          <span className="text-white/70">INITIALIZING WEBGL...</span>
        </div>
      </motion.div>
    </div>
  );
}
