'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Play, Settings, Power, Monitor } from 'lucide-react';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';

export default function PauseMenu() {
  const { resumeGame, openSettings, openQuitConfirm, reduceMotion } = useGameStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        arcadeAudio.playClick();
        resumeGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resumeGame]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a0018]/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game paused"
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-sm border-2 border-[#00e5ff] bg-[#14002b] p-6 sm:p-8 shadow-[0_0_40px_rgba(0,229,255,0.3)]"
      >
        <p className="font-arcade text-[10px] text-[#ff2bd6] text-center mb-2">GAME PAUSED</p>
        <h2 className="font-display text-2xl font-extrabold text-center text-white mb-6">
          PAUSE MENU
        </h2>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              resumeGame();
            }}
            className="arcade-focus min-h-[48px] w-full px-5 py-3 bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border border-[#ffd166] font-arcade text-xs text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            RESUME
          </button>

          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              openSettings('paused');
            }}
            className="arcade-focus min-h-[48px] w-full px-5 py-3 bg-[#1a0036] border border-[#00e5ff] font-arcade text-xs text-[#00e5ff] hover:bg-[#00e5ff]/15 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            SETTINGS
          </button>

          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              openQuitConfirm('paused');
            }}
            className="arcade-focus min-h-[48px] w-full px-5 py-3 bg-[#1a0036] border border-[#ff2bd6]/70 font-arcade text-xs text-[#ff2bd6] hover:bg-[#ff2bd6]/15 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4" aria-hidden="true" />
            QUIT
          </button>

          <Link
            href="/classic"
            className="arcade-focus min-h-[44px] w-full px-4 py-2 border border-white/25 text-xs font-mono text-white/80 hover:text-[#00e5ff] hover:border-[#00e5ff] flex items-center justify-center gap-2 mt-1"
          >
            <Monitor className="w-4 h-4" aria-hidden="true" />
            Classic View
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
