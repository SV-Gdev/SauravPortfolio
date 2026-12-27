'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Volume2, VolumeX, Sparkles, User, Sliders } from 'lucide-react';
import { PROFILE } from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { GraphicsQuality, useGameStore } from '@/store/gameStore';

export default function SettingsModal() {
  const {
    soundEnabled,
    volume,
    quality,
    reduceMotion,
    crtOverlay,
    setSoundEnabled,
    setVolume,
    setQuality,
    setReduceMotion,
    setCrtOverlay,
    closeSettings,
    unlockAudio,
  } = useGameStore();

  const [activeTab, setActiveTab] = useState<'controls' | 'about'>('controls');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        arcadeAudio.playClick();
        closeSettings();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeSettings]);

  const qualities: { value: GraphicsQuality; label: string; desc: string }[] = [
    { value: 'low', label: 'LOW', desc: 'Reduced density, no shadows, light parallax' },
    { value: 'medium', label: 'MEDIUM', desc: 'Balanced foliage, 1K shadows' },
    { value: 'high', label: 'HIGH', desc: 'Full jungle density, 2K soft shadows' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090014]/85 backdrop-blur-md p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings and About Me"
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-2xl border-2 border-[#00e5ff] bg-[#140029] text-white shadow-[0_0_50px_rgba(0,229,255,0.28)] max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#ff2bd6]/50 px-5 py-4 bg-[#1c0038]">
          <h2 className="font-arcade text-xs sm:text-sm text-[#ffd166] tracking-wider">
            SYSTEM SETTINGS
          </h2>
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              arcadeAudio.unlock();
              arcadeAudio.playClick();
              closeSettings();
            }}
            aria-label="Back to previous screen"
            className="arcade-focus min-h-[44px] min-w-[44px] px-4 py-2 border border-[#00e5ff] text-xs font-mono text-[#00e5ff] hover:bg-[#00e5ff]/15 inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            BACK
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#ff2bd6]/35 bg-[#100020]" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'controls'}
            onClick={() => {
              arcadeAudio.playClick();
              setActiveTab('controls');
            }}
            className={`arcade-focus flex-1 min-h-[48px] px-4 py-3 font-mono text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'controls'
                ? 'bg-[#26004b] text-[#00e5ff] border-b-2 border-[#00e5ff]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            <Sliders className="w-4 h-4" aria-hidden="true" />
            AUDIO &amp; GRAPHICS
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'about'}
            onClick={() => {
              arcadeAudio.playClick();
              setActiveTab('about');
            }}
            className={`arcade-focus flex-1 min-h-[48px] px-4 py-3 font-mono text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'about'
                ? 'bg-[#26004b] text-[#ff2bd6] border-b-2 border-[#ff2bd6]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            <User className="w-4 h-4" aria-hidden="true" />
            ABOUT ME
          </button>
        </div>

        {/* Body */}
        <div
          className="p-5 sm:p-6 overflow-y-auto space-y-6"
          style={{ touchAction: 'pan-y' }}
        >
          {activeTab === 'controls' ? (
            <>
              {/* Sound Toggle + Volume */}
              <div className="border border-[#ff2bd6]/40 bg-[#1a0033] p-4 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-display font-bold text-sm text-white">SOUND SYNTH</div>
                    <div className="text-xs text-white/65">
                      Procedural Web Audio SFX &amp; synthwave loop
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      arcadeAudio.unlock();
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      arcadeAudio.setEnabled(next);
                      if (next) arcadeAudio.playClick();
                    }}
                    aria-pressed={soundEnabled}
                    className={`arcade-focus min-h-[44px] px-4 py-2 border font-mono text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                      soundEnabled
                        ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#00e5ff]'
                        : 'border-white/30 bg-white/5 text-white/60'
                    }`}
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-4 h-4" aria-hidden="true" />
                    )}
                    {soundEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-mono mb-2">
                    <span className="text-white/75">MASTER VOLUME</span>
                    <span className="text-[#00e5ff]">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    aria-label="Master audio volume"
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setVolume(val);
                      arcadeAudio.setVolume(val);
                    }}
                    className="w-full h-3 accent-[#ff2bd6] cursor-pointer"
                  />
                </div>
              </div>

              {/* Graphics Quality */}
              <div className="border border-[#ff2bd6]/40 bg-[#1a0033] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#ffd166]" aria-hidden="true" />
                  <span className="font-display font-bold text-sm">GRAPHICS QUALITY</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {qualities.map((q) => (
                    <button
                      key={q.value}
                      type="button"
                      onClick={() => {
                        arcadeAudio.playClick();
                        setQuality(q.value);
                      }}
                      aria-pressed={quality === q.value}
                      className={`arcade-focus min-h-[48px] p-3 border text-left cursor-pointer transition-all ${
                        quality === q.value
                          ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-white'
                          : 'border-white/20 bg-[#120024] text-white/70 hover:border-[#ff2bd6]'
                      }`}
                    >
                      <div className="font-arcade text-[10px] text-[#ffd166] mb-1">
                        {q.label}
                      </div>
                      <div className="text-[11px] font-mono text-white/75">{q.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Accessibility / Motion & CRT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    arcadeAudio.playClick();
                    setReduceMotion(!reduceMotion);
                  }}
                  aria-pressed={reduceMotion}
                  className={`arcade-focus min-h-[56px] p-4 border text-left flex items-center justify-between gap-3 cursor-pointer ${
                    reduceMotion
                      ? 'border-[#00e5ff] bg-[#00e5ff]/15'
                      : 'border-white/20 bg-[#1a0033]'
                  }`}
                >
                  <div>
                    <div className="font-display font-bold text-xs">REDUCE MOTION</div>
                    <div className="text-[11px] text-white/65">Respects system motion setting</div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#00e5ff]">
                    {reduceMotion ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    arcadeAudio.playClick();
                    setCrtOverlay(!crtOverlay);
                  }}
                  aria-pressed={crtOverlay}
                  className={`arcade-focus min-h-[56px] p-4 border text-left flex items-center justify-between gap-3 cursor-pointer ${
                    crtOverlay
                      ? 'border-[#ff2bd6] bg-[#ff2bd6]/15'
                      : 'border-white/20 bg-[#1a0033]'
                  }`}
                >
                  <div>
                    <div className="font-display font-bold text-xs">CRT SCANLINES</div>
                    <div className="text-[11px] text-white/65">Light retro monitor filter</div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#ff2bd6]">
                    {crtOverlay ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="font-arcade text-[10px] text-[#00e5ff] mb-2">
                  PLAYER BIO // {PROFILE.roleHeadline}
                </div>
                <h3 className="font-display text-xl font-bold text-white mb-3">
                  {PROFILE.name}
                </h3>
                <div className="space-y-3 text-sm text-white/85 leading-relaxed">
                  {PROFILE.bioParagraphs.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </div>

              <div className="border-l-4 border-[#ff2bd6] bg-[#1e003d] p-4">
                <div className="font-mono text-xs font-bold text-[#ffd166] mb-1">
                  CURRENTLY OPEN TO
                </div>
                <p className="text-sm text-white/85">{PROFILE.openTo}</p>
              </div>

              <div>
                <div className="font-mono text-xs text-[#00e5ff] mb-2">CORE STACK</div>
                <div className="flex flex-wrap gap-2">
                  {PROFILE.techStack.map((t) => (
                    <span
                      key={t}
                      className="px-3 py-1 border border-[#00e5ff]/45 bg-[#120024] font-mono text-xs text-white"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="border border-white/15 bg-[#120024]/90 p-3.5 text-[11px] font-mono text-white/75 space-y-1">
                <div className="text-[#ffd166] font-bold">3D ASSET CREDITS</div>
                <p>
                  Robot Base Rig: &ldquo;RobotExpressive&rdquo; by Tomás Laulhé (Quaternius),
                  modified by Don McCurdy (CC0 1.0 Public Domain).
                </p>
                <p>
                  PBR Surface Textures (Metal, Rubber, Bark, Rock, Mud, Asphalt, Grass):
                  Poly Haven (CC0 1.0).
                </p>
                <p>
                  Moon Color &amp; Elevation Maps: NASA&apos;s Scientific Visualization Studio /
                  Ernie Wright (LRO LROC &amp; LOLA CGI Moon Kit).
                </p>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
