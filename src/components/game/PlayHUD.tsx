'use client';

import { useEffect } from 'react';
import { Pause, Play, SkipForward, Trophy, Mail, RotateCcw, Home, Sparkles } from 'lucide-react';
import { ROAD_STOPS, useGameStore } from '@/store/gameStore';
import { projects, ROAD_END_Z } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';

export default function PlayHUD() {
  const {
    screen,
    robotZ,
    isRunning,
    stoppedAtId,
    activeStopIndex,
    collectedAchievements,
    activeModal,
    hasReachedEnd,
    quality,
    hudCity,
    hudTimeIst,
    hudWeatherLabel,
    pauseGame,
    continueRunning,
    jumpToStop,
    openModal,
    replayRun,
    returnToMenu,
    setQuality,
  } = useGameStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'playing') return;
      if (e.key === 'Escape') {
        if (activeModal) {
          e.preventDefault();
          arcadeAudio.playClick();
          useGameStore.getState().closeModal();
        } else {
          e.preventDefault();
          arcadeAudio.playClick();
          pauseGame();
        }
      } else if (e.key === ' ' && !activeModal && !isRunning && stoppedAtId) {
        e.preventDefault();
        arcadeAudio.playClick();
        continueRunning();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, activeModal, isRunning, stoppedAtId, pauseGame, continueRunning]);

  // Compute current PROJECT X/3 indicator
  const passedProjects = projects.filter((p) => robotZ <= (p.roadZ ?? 0) + 10).length;
  const projectDisplayIndex = Math.max(1, Math.min(projects.length, passedProjects || 1));
  const roadPct = Math.max(0, Math.min(100, Math.round((Math.abs(robotZ) / Math.abs(ROAD_END_Z)) * 100)));
  const currentStop = activeStopIndex >= 0 ? ROAD_STOPS[activeStopIndex] : null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-6">
      {/* Top HUD Bar */}
      <div className="flex items-start justify-between gap-2 pointer-events-auto">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="border border-[#00e5ff]/70 bg-[#120024]/85 backdrop-blur-md px-3 py-2 shadow-[0_0_16px_rgba(0,229,255,0.22)]">
            <div className="font-arcade text-[10px] sm:text-xs text-[#ffd166]">
              PROJECT {projectDisplayIndex}/{projects.length}
            </div>
            <div className="mt-1.5 h-1.5 w-32 sm:w-44 bg-[#250047] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#ff2bd6] to-[#00e5ff] transition-all duration-150"
                style={{ width: `${roadPct}%` }}
              />
            </div>
          </div>

          <div className="border border-[#ff2bd6]/60 bg-[#120024]/85 backdrop-blur-md px-3 py-2 flex items-center gap-2 font-mono text-xs text-white">
            <Trophy className="w-4 h-4 text-[#ffd166]" aria-hidden="true" />
            <span>
              {collectedAchievements.length}/3
            </span>
          </div>

          <div
            className="border border-[#00e5ff]/55 bg-[#120024]/85 backdrop-blur-md px-3 py-2 font-mono text-[11px] sm:text-xs text-[#00e5ff] tracking-wide"
            aria-label="Local India time and live weather"
          >
            {hudCity} {'//'} {hudTimeIst} IST {'//'}{' '}
            <span className="text-[#ffd166] font-bold">{hudWeatherLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              setQuality(quality === 'low' ? 'high' : 'low');
            }}
            aria-label={`Toggle graphics quality (current ${quality.toUpperCase()})`}
            className="arcade-focus min-h-[44px] px-3 py-2 border border-[#ffd166]/70 bg-[#120024]/88 text-[#ffd166] font-mono text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#ffd166]/15 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{quality === 'low' ? 'GFX: LOW' : 'GFX: HIGH'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              arcadeAudio.playClick();
              pauseGame();
            }}
            aria-label="Pause game (Escape)"
            className="arcade-focus min-h-[44px] min-w-[44px] px-4 py-2 border-2 border-[#00e5ff] bg-[#120024]/88 text-[#00e5ff] font-arcade text-[10px] sm:text-xs flex items-center gap-2 hover:bg-[#00e5ff]/20 cursor-pointer"
          >
            <Pause className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">PAUSE</span>
          </button>
        </div>
      </div>

      {/* Bottom Checkpoint Controls & Action Prompt */}
      <div className="flex flex-col items-center gap-2 pointer-events-auto">
        {!isRunning && currentStop && !activeModal && (
          <div className="border-2 border-[#ff2bd6] bg-[#14002a]/92 backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-center gap-3 shadow-[0_0_25px_rgba(255,43,214,0.35)]">
            <span className="font-mono text-xs sm:text-sm text-white">
              CHECKPOINT: <strong className="text-[#ffd166]">{currentStop.label}</strong>
            </span>

            {currentStop.kind !== 'contact' ? (
              <button
                type="button"
                onClick={() => {
                  arcadeAudio.playModalOpen();
                  openModal({ type: currentStop.kind, id: currentStop.id });
                }}
                className="arcade-focus min-h-[44px] px-4 py-2 bg-[#00e5ff]/20 border border-[#00e5ff] font-arcade text-[10px] text-[#00e5ff] hover:bg-[#00e5ff]/30 cursor-pointer"
              >
                INSPECT
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  arcadeAudio.playModalOpen();
                  openModal({ type: 'contact' });
                }}
                className="arcade-focus min-h-[44px] px-4 py-2 bg-[#00e5ff]/20 border border-[#00e5ff] font-arcade text-[10px] text-[#00e5ff] flex items-center gap-2 hover:bg-[#00e5ff]/30 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                OPEN CONTACT
              </button>
            )}

            {activeStopIndex < ROAD_STOPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  arcadeAudio.playClick();
                  continueRunning();
                }}
                className="arcade-focus min-h-[44px] px-4 py-2 bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border border-[#ffd166] font-arcade text-[10px] text-white flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                KEEP RUNNING
              </button>
            ) : (
              hasReachedEnd && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      arcadeAudio.playStart();
                      replayRun();
                    }}
                    className="arcade-focus min-h-[44px] px-4 py-2 bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border border-[#ffd166] font-arcade text-[10px] text-white flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Replay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      arcadeAudio.playClick();
                      returnToMenu();
                    }}
                    className="arcade-focus min-h-[44px] px-4 py-2 bg-[#1a0036] border border-[#00e5ff] font-arcade text-[10px] text-[#00e5ff] flex items-center gap-2 cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5" aria-hidden="true" />
                    Back to Menu
                  </button>
                </>
              )
            )}
          </div>
        )}

        {/* Quick Checkpoint Jumper Strip for Touch & Recruiter Convenience */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 bg-[#120024]/80 border border-white/15 px-2.5 py-1.5 backdrop-blur-md">
          {ROAD_STOPS.map((stop, idx) => {
            const isActive = idx === activeStopIndex;
            return (
              <button
                key={stop.id}
                type="button"
                onClick={() => {
                  arcadeAudio.playClick();
                  jumpToStop(idx);
                }}
                aria-label={`Jump to ${stop.label}`}
                className={`arcade-focus min-h-[44px] px-2.5 py-1 font-mono text-[11px] border cursor-pointer transition-colors ${
                  isActive
                    ? 'border-[#ffd166] bg-[#ff2bd6]/25 text-[#ffd166]'
                    : 'border-white/15 bg-transparent text-white/70 hover:border-[#00e5ff] hover:text-[#00e5ff]'
                }`}
              >
                {stop.kind === 'project'
                  ? `P${stop.projectIndex}`
                  : stop.kind === 'achievement'
                  ? '★'
                  : 'END'}
              </button>
            );
          })}
          {isRunning && (
            <button
              type="button"
              onClick={() => {
                arcadeAudio.playClick();
                const nextIdx = Math.min(ROAD_STOPS.length - 1, activeStopIndex + 1);
                jumpToStop(nextIdx);
              }}
              aria-label="Skip to next checkpoint"
              className="arcade-focus min-h-[44px] px-2.5 py-1 font-mono text-[11px] border border-[#00e5ff]/50 text-[#00e5ff] hover:bg-[#00e5ff]/15 inline-flex items-center gap-1 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              NEXT
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
