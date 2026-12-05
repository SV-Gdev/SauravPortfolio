'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { EXTERNAL_LINKS } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';

export function QuitConfirmDialog() {
  const { cancelQuit, confirmQuit, reduceMotion } = useGameStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'y' || e.key === 'Enter') {
        e.preventDefault();
        arcadeAudio.playClick();
        arcadeAudio.stopMusic();
        confirmQuit();
      } else if (k === 'n' || e.key === 'Escape') {
        e.preventDefault();
        arcadeAudio.playClick();
        cancelQuit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelQuit, confirmQuit]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090014]/88 backdrop-blur-md p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="quit-dialog-title"
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md border-2 border-[#ff2bd6] bg-[#15002b] p-6 sm:p-8 text-center shadow-[0_0_45px_rgba(255,43,214,0.4)]"
      >
        <p className="font-arcade text-[10px] text-[#ffd166] mb-3">EXIT CONFIRMATION</p>
        <h2
          id="quit-dialog-title"
          className="font-display text-xl sm:text-2xl font-bold text-white mb-3"
        >
          Quit game? Y/N
        </h2>
        <p className="text-sm text-white/75 mb-6">
          Confirming will redirect you to Saurav&apos;s GitHub profile.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              arcadeAudio.stopMusic();
              confirmQuit();
            }}
            className="arcade-focus min-h-[48px] min-w-[120px] px-6 py-3 bg-[#ff2bd6] border-2 border-[#ffd166] font-arcade text-xs text-white hover:brightness-110 cursor-pointer"
          >
            YES (Y)
          </button>
          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              cancelQuit();
            }}
            className="arcade-focus min-h-[48px] min-w-[120px] px-6 py-3 bg-[#1b0038] border-2 border-[#00e5ff] font-arcade text-xs text-[#00e5ff] hover:bg-[#00e5ff]/15 cursor-pointer"
          >
            NO (N)
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function QuitGoodbyeScreen() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.location.href = EXTERNAL_LINKS.github;
    }, 1250);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45 }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black text-center px-6"
    >
      <p className="font-arcade text-base sm:text-2xl text-[#ffd166] tracking-widest mb-4">
        THANKS FOR PLAYING
      </p>
      <p className="font-mono text-xs sm:text-sm text-[#00e5ff]">
        Redirecting to {EXTERNAL_LINKS.github} ...
      </p>
    </motion.div>
  );
}
