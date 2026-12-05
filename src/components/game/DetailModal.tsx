'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  ExternalLink,
  FileDown,
  Award,
  Mail,
  RotateCcw,
  Home,
  Play,
  AlertCircle,
  Monitor,
} from 'lucide-react';
import {
  achievements,
  contactInfo,
  EXTERNAL_LINKS,
  projects,
} from '@/data/portfolio';
import { arcadeAudio } from '@/lib/audio';
import { useGameStore } from '@/store/gameStore';
import ProjectMediaPlayer from '@/components/portfolio/ProjectMediaPlayer';

export default function DetailModal() {
  const {
    activeModal,
    closeModal,
    continueRunning,
    replayRun,
    returnToMenu,
    reduceMotion,
    hasReachedEnd,
  } = useGameStore();

  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        arcadeAudio.playClick();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, closeModal]);

  const project =
    activeModal?.type === 'project'
      ? projects.find((p) => p.id === activeModal.id)
      : undefined;

  const achievement =
    activeModal?.type === 'achievement'
      ? achievements.find((a) => a.id === activeModal.id)
      : undefined;

  return (
    <AnimatePresence>
      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090014]/82 backdrop-blur-md p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={
            project
              ? project.title
              : achievement
              ? achievement.title
              : 'Contact Portal'
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              arcadeAudio.playClick();
              closeModal();
            }
          }}
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-2xl border-2 border-[#00e5ff] bg-[#130028] text-white shadow-[0_0_55px_rgba(0,229,255,0.3)] max-h-[90vh] flex flex-col"
          >
            {/* Retro HUD Top Bar */}
            <div className="flex items-center justify-between gap-4 border-b border-[#ff2bd6]/50 px-5 py-3.5 bg-[#1c0039]">
              <span className="font-arcade text-[10px] sm:text-xs text-[#ffd166] tracking-wider">
                {project
                  ? `DATAFILE // ${project.category.toUpperCase()}`
                  : achievement
                  ? `ACHIEVEMENT // ${achievement.badge.toUpperCase()}`
                  : 'END OF ROAD // CONTACT PORTAL'}
              </span>

              <button
                type="button"
                onClick={() => {
                  arcadeAudio.playClick();
                  closeModal();
                }}
                aria-label="Close detail modal (Escape)"
                className="arcade-focus min-h-[44px] min-w-[44px] px-3 border border-[#00e5ff]/70 text-[#00e5ff] hover:bg-[#00e5ff]/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Content */}
            <div
              className="p-5 sm:p-6 overflow-y-auto space-y-5"
              style={{ touchAction: 'pan-y' }}
            >
              {project && (
                <>
                  <div className="relative w-full aspect-[16/9] border border-[#ff2bd6]/60 bg-[#0b0018] overflow-hidden">
                    <ProjectMediaPlayer
                      fallbackImage={project.image}
                      title={project.title}
                      mediaGallery={project.mediaGallery}
                    />
                    <span className="absolute top-3 right-3 z-20 px-3 py-1 bg-[#120024]/90 border border-[#ff2bd6] font-mono text-xs font-bold text-[#ffd166]">
                      {project.roleBadge}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mb-2">
                      {project.title}
                    </h2>
                    <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                      {project.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {project.techTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 border border-[#00e5ff]/45 bg-[#1b0038] font-mono text-xs text-[#00e5ff]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {project.highlights && project.highlights.length > 0 && (
                    <div className="border border-[#00e5ff]/35 bg-[#170030] p-4 space-y-2">
                      <div className="font-arcade text-[10px] text-[#ffd166]">
                        SYSTEM ARCHITECTURE &amp; FEATURES
                      </div>
                      <ul className="space-y-1.5 text-xs sm:text-sm text-white/85">
                        {project.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span className="text-[#00e5ff] font-bold shrink-0">&gt;</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {project.controls && project.controls.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {project.controls.map((ctrl) => (
                        <div
                          key={ctrl.key}
                          className="border border-white/15 bg-[#120024] px-3 py-2 text-xs font-mono flex items-center justify-between gap-2"
                        >
                          <span className="text-[#ff2bd6] font-bold">{ctrl.key}</span>
                          <span className="text-white/75 text-right">{ctrl.action}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {project.todoNote && (
                    <div className="flex items-start gap-2 border border-[#ffd166]/45 bg-[#221200]/50 px-3 py-2 text-xs font-mono text-[#ffd166]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{project.todoNote}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/15">
                    <div className="flex flex-wrap gap-3">
                      {project.githubUrl && (
                        <a
                          href={project.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="arcade-focus min-h-[44px] px-5 py-2.5 bg-[#00e5ff]/15 border border-[#00e5ff] text-xs font-mono font-bold text-[#00e5ff] hover:bg-[#00e5ff]/25 inline-flex items-center gap-2"
                        >
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          View on GitHub
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        arcadeAudio.playClick();
                        continueRunning();
                      }}
                      className="arcade-focus min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border border-[#ffd166] font-arcade text-[10px] text-white inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      CONTINUE RUN
                    </button>
                  </div>
                </>
              )}

              {achievement && (
                <>
                  <div className="flex items-start gap-3">
                    <div className="p-3 border border-[#ffd166]/70 bg-[#261100]/60 text-[#ffd166]">
                      <Award className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-snug">
                        {achievement.title}
                      </h2>
                      <p className="text-sm font-mono text-[#00e5ff] mt-1">
                        {achievement.subtitle}
                      </p>
                    </div>
                  </div>

                  {achievement.doi && (
                    <div className="border border-[#00e5ff]/40 bg-[#1a0036] p-3 font-mono text-xs space-y-1">
                      <div className="text-[#ffd166]">DOI: {achievement.doi}</div>
                      {achievement.authors && (
                        <div className="text-white/80">{achievement.authors}</div>
                      )}
                      {achievement.affiliation && (
                        <div className="text-white/60">{achievement.affiliation}</div>
                      )}
                    </div>
                  )}

                  <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                    {achievement.description}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {achievement.highlights.map((h) => (
                      <span
                        key={h}
                        className="px-3 py-1 border border-[#ff2bd6]/55 bg-[#1e003b] font-mono text-xs text-white"
                      >
                        {h}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/15">
                    <div className="flex flex-wrap gap-3">
                      {achievement.ieeeUrl && (
                        <a
                          href={achievement.ieeeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="arcade-focus min-h-[44px] px-4 py-2.5 bg-[#00e5ff]/15 border border-[#00e5ff] text-xs font-mono font-bold text-[#00e5ff] hover:bg-[#00e5ff]/25 inline-flex items-center gap-2"
                        >
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          Read on IEEE Xplore
                        </a>
                      )}
                      {achievement.pdfUrl && (
                        <a
                          href={achievement.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="arcade-focus min-h-[44px] px-4 py-2.5 bg-[#ff2bd6]/20 border border-[#ff2bd6] text-xs font-mono font-bold text-white hover:bg-[#ff2bd6]/35 inline-flex items-center gap-2"
                        >
                          <FileDown className="w-4 h-4" aria-hidden="true" />
                          Download PDF
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        arcadeAudio.playClick();
                        continueRunning();
                      }}
                      className="arcade-focus min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border border-[#ffd166] font-arcade text-[10px] text-white inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      CONTINUE RUN
                    </button>
                  </div>
                </>
              )}

              {activeModal.type === 'contact' && (
                <>
                  <div className="text-center space-y-2">
                    <p className="font-arcade text-[10px] text-[#00e5ff]">
                      STAGE COMPLETE
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                      Connect with Saurav Sharma
                    </h2>
                    <p className="text-sm text-white/75 max-w-lg mx-auto">
                      Open to game development roles, team collaborations, indie projects, and internships.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {contactInfo.map((item) => (
                      <div
                        key={item.title}
                        className="border border-[#ff2bd6]/50 bg-[#1a0035] p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="font-display font-bold text-sm text-[#ffd166] mb-1">
                            {item.title}
                          </div>
                          <p className="text-xs text-white/75 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        {item.href ? (
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="arcade-focus min-h-[44px] px-3 py-2 border border-[#00e5ff] bg-[#00e5ff]/15 text-xs font-mono text-[#00e5ff] hover:bg-[#00e5ff]/25 inline-flex items-center justify-center gap-1.5 break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            OPEN
                          </a>
                        ) : (
                          <div className="px-3 py-2 border border-[#ffd166]/40 bg-[#221200]/50 text-[11px] font-mono text-[#ffd166] flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{EXTERNAL_LINKS.email}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-white/15">
                    <button
                      type="button"
                      onClick={() => {
                        arcadeAudio.playStart();
                        replayRun();
                      }}
                      className="arcade-focus min-h-[48px] px-6 py-3 bg-gradient-to-r from-[#ff2bd6] to-[#7928ca] border border-[#ffd166] font-arcade text-xs text-white inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      Replay
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        arcadeAudio.playClick();
                        returnToMenu();
                      }}
                      className="arcade-focus min-h-[48px] px-6 py-3 bg-[#1a0035] border border-[#00e5ff] font-arcade text-xs text-[#00e5ff] hover:bg-[#00e5ff]/15 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Home className="w-4 h-4" aria-hidden="true" />
                      Back to Menu
                    </button>

                    <Link
                      href="/classic"
                      className="arcade-focus min-h-[48px] px-5 py-3 border border-white/30 text-xs font-mono text-white/85 hover:text-[#00e5ff] hover:border-[#00e5ff] inline-flex items-center gap-2"
                    >
                      <Monitor className="w-4 h-4" aria-hidden="true" />
                      Classic View
                    </Link>
                  </div>

                  {hasReachedEnd && (
                    <p className="text-center font-mono text-[11px] text-white/55">
                      Press ESC to close and keep exploring the road.
                    </p>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
