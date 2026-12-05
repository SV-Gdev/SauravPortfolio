'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Play, Settings, Power, Monitor } from 'lucide-react';
import { PROFILE } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';

export default function MainMenu() {
  const { startGame, openSettings, openQuitConfirm, unlockAudio, reduceMotion } = useGameStore();
  const [focusedIndex, setFocusedIndex] = useState(0);
  const buttonRefs = useRef<Array<HTMLButtonElement | HTMLAnchorElement | null>>([]);

  const items = [
    {
      id: 'play',
      label: 'PLAY',
      hint: 'START ROAD RUN',
      icon: Play,
      primary: true,
      action: () => {
        unlockAudio();
        arcadeAudio.unlock();
        arcadeAudio.playStart();
        arcadeAudio.startMusic();
        startGame();
      },
    },
    {
      id: 'settings',
      label: 'SETTINGS',
      hint: 'AUDIO / GFX / ABOUT ME',
      icon: Settings,
      primary: false,
      action: () => {
        unlockAudio();
        arcadeAudio.unlock();
        arcadeAudio.playClick();
        openSettings('menu');
      },
    },
    {
      id: 'quit',
      label: 'QUIT',
      hint: 'EXIT TO GITHUB',
      icon: Power,
      primary: false,
      action: () => {
        unlockAudio();
        arcadeAudio.unlock();
        arcadeAudio.playClick();
        openQuitConfirm('menu');
      },
    },
    {
      id: 'classic',
      label: 'Classic View',
      hint: 'ACCESSIBLE STATIC SITE',
      icon: Monitor,
      href: '/classic',
      primary: false,
    },
  ];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = (prev + 1) % items.length;
          buttonRefs.current[next]?.focus();
          arcadeAudio.playHover();
          return next;
        });
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = (prev - 1 + items.length) % items.length;
          buttonRefs.current[next]?.focus();
          arcadeAudio.playHover();
          return next;
        });
      } else if (e.key === 'Enter' || e.key === ' ') {
        const activeEl = document.activeElement;
        const idx = buttonRefs.current.findIndex((el) => el === activeEl);
        const targetIdx = idx >= 0 ? idx : focusedIndex;
        const target = items[targetIdx];
        if (target && !('href' in target && target.href)) {
          e.preventDefault();
          target.action?.();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-10 pointer-events-none">
      {/* Top arcade status strip */}
      <header className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="px-3 py-2 border border-[#00e5ff]/50 bg-[#120024]/80 backdrop-blur-md text-[10px] sm:text-xs font-arcade text-[#00e5ff] tracking-wider">
          1UP // SV-GDEV
        </div>
        <div className="px-3 py-2 border border-[#ff2bd6]/50 bg-[#120024]/80 backdrop-blur-md text-[10px] sm:text-xs font-arcade text-[#ffd166]">
          CREDIT 01
        </div>
      </header>

      {/* Center-left menu stack so robot idling remains visible */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="my-auto w-full max-w-xl pointer-events-auto"
      >
        <div className="border-2 border-[#ff2bd6]/70 bg-[#120024]/82 backdrop-blur-md p-6 sm:p-8 shadow-[0_0_50px_rgba(18,0,36,0.95),0_0_24px_rgba(255,43,214,0.28)]">
          <p className="font-arcade text-[10px] sm:text-[11px] tracking-[0.2em] text-[#00e5ff] mb-3">
            SYNTHWAVE PORTFOLIO EDITION
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-black tracking-wide leading-tight text-white drop-shadow-[0_0_14px_rgba(255,43,214,0.65)] mb-2">
            {PROFILE.gameTitle}
          </h1>
          <p className="text-sm sm:text-base text-white/80 mb-6 max-w-md leading-relaxed">
            Unity &amp; Unreal Engine gameplay systems, interactive projects, and IEEE published research along the neon highway.
          </p>

          <nav aria-label="Main game menu" className="flex flex-col gap-3">
            {items.slice(0, 3).map((item, idx) => {
              const Icon = item.icon;
              const isSelected = focusedIndex === idx;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    buttonRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={item.action}
                  onMouseEnter={() => {
                    setFocusedIndex(idx);
                    arcadeAudio.playHover();
                  }}
                  onFocus={() => setFocusedIndex(idx)}
                  aria-label={`${item.label} - ${item.hint}`}
                  className={`arcade-focus group min-h-[52px] w-full px-5 py-3 flex items-center justify-between border-2 transition-all cursor-pointer text-left ${
                    item.primary
                      ? 'bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border-[#ffd166] text-white shadow-[0_0_24px_rgba(255,43,214,0.5)] hover:brightness-110'
                      : isSelected
                      ? 'bg-[#210042] border-[#00e5ff] text-white shadow-[0_0_16px_rgba(0,229,255,0.35)]'
                      : 'bg-[#170030]/90 border-[#ff2bd6]/45 text-white/90 hover:border-[#00e5ff] hover:bg-[#210042]'
                  }`}
                >
                  <span className="flex items-center gap-3 font-arcade text-xs sm:text-sm tracking-wider">
                    <Icon className="w-4 h-4 text-[#ffd166]" aria-hidden="true" />
                    {item.label}
                  </span>
                  <span className="font-mono text-[11px] text-[#00e5ff] hidden sm:inline">
                    {isSelected ? `> ${item.hint}` : item.hint}
                  </span>
                </button>
              );
            })}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <Link
                ref={(el) => {
                  buttonRefs.current[3] = el;
                }}
                href="/classic"
                onClick={() => {
                  unlockAudio();
                  arcadeAudio.unlock();
                  arcadeAudio.playClick();
                }}
                onMouseEnter={() => {
                  setFocusedIndex(3);
                  arcadeAudio.playHover();
                }}
                onFocus={() => setFocusedIndex(3)}
                aria-label="Open Classic View portfolio"
                className="arcade-focus min-h-[44px] inline-flex items-center gap-2 px-4 py-2 border border-[#00e5ff]/60 bg-[#120024]/90 text-xs font-mono text-[#00e5ff] hover:bg-[#00e5ff]/15 transition-colors"
              >
                <Monitor className="w-4 h-4" aria-hidden="true" />
                Classic View
              </Link>

              <span className="text-[11px] font-mono text-white/60">
                ARROWS + ENTER TO NAVIGATE
              </span>
            </div>
          </nav>
        </div>
      </motion.div>

      {/* Bottom strip */}
      <footer className="flex items-center justify-between text-[11px] font-mono text-white/65 pointer-events-auto">
        <span>SELECT PLAY TO START AUTO-RUN</span>
        <span className="hidden sm:inline text-[#00e5ff]">UNITY · UNREAL · C# · C++</span>
      </footer>
    </div>
  );
}
