'use client';

import { create } from 'zustand';
import { achievements, projects, ROAD_END_Z } from '@/data/portfolio';

export type GameScreen =
  | 'loading'
  | 'menu'
  | 'playing'
  | 'paused'
  | 'settings'
  | 'quit-confirm'
  | 'quit-goodbye';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type ActiveModal =
  | { type: 'project'; id: string }
  | { type: 'achievement'; id: string }
  | { type: 'contact' }
  | null;

export interface CheckpointStop {
  id: string;
  kind: 'project' | 'achievement' | 'contact';
  label: string;
  z: number;
  projectIndex?: number;
}

export const ROAD_STOPS: CheckpointStop[] = [
  ...projects.map((p, idx) => ({
    id: p.id,
    kind: 'project' as const,
    label: p.title,
    z: p.roadZ ?? -32 - idx * 44,
    projectIndex: idx + 1,
  })),
  ...achievements.map((a) => ({
    id: a.id,
    kind: 'achievement' as const,
    label: a.title,
    z: a.roadZ,
  })),
  {
    id: 'contact-gate',
    kind: 'contact' as const,
    label: 'Contact Portal',
    z: ROAD_END_Z,
  },
].sort((a, b) => b.z - a.z); // Descending Z (from 0 toward ROAD_END_Z)

function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  const isMobile =
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if (isMobile) {
    return cores <= 4 ? 'low' : 'medium';
  }
  return cores <= 2 ? 'medium' : 'high';
}

function detectPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface GameState {
  screen: GameScreen;
  previousScreen: 'menu' | 'paused' | 'playing';
  quitReturnScreen: 'menu' | 'paused';
  loadProgress: number;
  isSceneReady: boolean;

  // Player & World state
  robotZ: number;
  isRunning: boolean;
  stoppedAtId: string | null;
  activeStopIndex: number;
  visitedStops: string[];
  collectedAchievements: string[];
  activeModal: ActiveModal;
  hasReachedEnd: boolean;

  // Settings
  soundEnabled: boolean;
  audioUnlocked: boolean;
  volume: number;
  quality: GraphicsQuality;
  reduceMotion: boolean;
  crtOverlay: boolean;
  isTabHidden: boolean;

  // Live India Time & Weather Telemetry
  hudCity: string;
  hudTimeIst: string;
  hudWeatherLabel: string;
  nightGlowFactor: number;
  liveWindStrength: number;
  liveWindDir: [number, number];
  rainIntensity: number;

  // Actions
  setLoadProgress: (progress: number) => void;
  setSceneReady: (ready: boolean) => void;
  finishLoading: () => void;
  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  openSettings: (from: 'menu' | 'paused') => void;
  closeSettings: () => void;
  openQuitConfirm: (from: 'menu' | 'paused') => void;
  cancelQuit: () => void;
  confirmQuit: () => void;
  returnToMenu: () => void;
  replayRun: () => void;

  setRobotZ: (z: number) => void;
  setIsRunning: (running: boolean) => void;
  arriveAtStop: (stopId: string, stopIndex: number) => void;
  continueRunning: () => void;
  jumpToStop: (stopIndex: number) => void;

  openModal: (modal: ActiveModal) => void;
  closeModal: () => void;
  collectAchievement: (id: string) => void;

  setSoundEnabled: (enabled: boolean) => void;
  unlockAudio: () => void;
  setVolume: (volume: number) => void;
  setQuality: (quality: GraphicsQuality) => void;
  setReduceMotion: (reduce: boolean) => void;
  setCrtOverlay: (crt: boolean) => void;
  setTabHidden: (hidden: boolean) => void;
  initDevicePreferences: () => void;
  setAtmosphereHud: (data: {
    hudCity: string;
    hudTimeIst: string;
    hudWeatherLabel: string;
    nightGlowFactor: number;
    liveWindStrength: number;
    liveWindDir: [number, number];
    rainIntensity: number;
  }) => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'loading',
  previousScreen: 'menu',
  quitReturnScreen: 'menu',
  loadProgress: 12,
  isSceneReady: false,

  robotZ: 0,
  isRunning: false,
  stoppedAtId: null,
  activeStopIndex: -1,
  visitedStops: [],
  collectedAchievements: [],
  activeModal: null,
  hasReachedEnd: false,

  soundEnabled: true,
  audioUnlocked: false,
  volume: 0.6,
  quality: 'medium',
  reduceMotion: false,
  crtOverlay: true,
  isTabHidden: false,

  hudCity: 'MUMBAI',
  hudTimeIst: '--:--',
  hudWeatherLabel: 'CLEAR',
  nightGlowFactor: 0.25,
  liveWindStrength: 1.0,
  liveWindDir: [0.78, 0.62],
  rainIntensity: 0,

  setLoadProgress: (loadProgress) => set({ loadProgress }),
  setSceneReady: (isSceneReady) => set({ isSceneReady }),
  finishLoading: () => set({ loadProgress: 100, screen: 'menu' }),

  startGame: () =>
    set({
      screen: 'playing',
      robotZ: 0,
      isRunning: true,
      stoppedAtId: null,
      activeStopIndex: -1,
      visitedStops: [],
      activeModal: null,
      hasReachedEnd: false,
    }),

  pauseGame: () => {
    const { screen } = get();
    if (screen === 'playing') {
      set({ screen: 'paused' });
    }
  },

  resumeGame: () => set({ screen: 'playing' }),

  openSettings: (from) =>
    set({
      previousScreen: from,
      screen: 'settings',
    }),

  closeSettings: () => {
    const { previousScreen } = get();
    set({ screen: previousScreen === 'paused' ? 'paused' : 'menu' });
  },

  openQuitConfirm: (from) =>
    set({
      quitReturnScreen: from,
      screen: 'quit-confirm',
    }),

  cancelQuit: () => {
    const { quitReturnScreen } = get();
    set({ screen: quitReturnScreen });
  },

  confirmQuit: () =>
    set({
      screen: 'quit-goodbye',
      activeModal: null,
      isRunning: false,
    }),

  returnToMenu: () =>
    set({
      screen: 'menu',
      robotZ: 0,
      isRunning: false,
      stoppedAtId: null,
      activeStopIndex: -1,
      activeModal: null,
      hasReachedEnd: false,
    }),

  replayRun: () =>
    set({
      screen: 'playing',
      robotZ: 0,
      isRunning: true,
      stoppedAtId: null,
      activeStopIndex: -1,
      visitedStops: [],
      activeModal: null,
      hasReachedEnd: false,
    }),

  setRobotZ: (robotZ) => set({ robotZ }),
  setIsRunning: (isRunning) => set({ isRunning }),

  arriveAtStop: (stopId, stopIndex) =>
    set((state) => {
      const nextVisited = state.visitedStops.includes(stopId)
        ? state.visitedStops
        : [...state.visitedStops, stopId];
      const stop = ROAD_STOPS[stopIndex];
      const isContact = stop?.kind === 'contact';
      return {
        isRunning: false,
        stoppedAtId: stopId,
        activeStopIndex: stopIndex,
        visitedStops: nextVisited,
        hasReachedEnd: isContact ? true : state.hasReachedEnd,
        activeModal: isContact ? { type: 'contact' } : state.activeModal,
      };
    }),

  continueRunning: () => {
    const { activeStopIndex } = get();
    if (activeStopIndex >= ROAD_STOPS.length - 1) {
      set({ activeModal: { type: 'contact' }, isRunning: false, hasReachedEnd: true });
      return;
    }
    set({
      isRunning: true,
      stoppedAtId: null,
      activeModal: null,
    });
  },

  jumpToStop: (stopIndex) => {
    const target = ROAD_STOPS[stopIndex];
    if (!target) return;
    const stopZ = target.z + 7; // Stand right in front of the stop
    set((state) => ({
      robotZ: stopZ,
      isRunning: false,
      stoppedAtId: target.id,
      activeStopIndex: stopIndex,
      visitedStops: state.visitedStops.includes(target.id)
        ? state.visitedStops
        : [...state.visitedStops, target.id],
      hasReachedEnd: target.kind === 'contact' ? true : state.hasReachedEnd,
    }));
  },

  openModal: (activeModal) =>
    set((state) => {
      const nextCollected =
        activeModal?.type === 'achievement' &&
        !state.collectedAchievements.includes(activeModal.id)
          ? [...state.collectedAchievements, activeModal.id]
          : state.collectedAchievements;
      return {
        activeModal,
        collectedAchievements: nextCollected,
      };
    }),

  closeModal: () => set({ activeModal: null }),

  collectAchievement: (id) =>
    set((state) => ({
      collectedAchievements: state.collectedAchievements.includes(id)
        ? state.collectedAchievements
        : [...state.collectedAchievements, id],
    })),

  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  unlockAudio: () => set({ audioUnlocked: true }),
  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)) }),
  setQuality: (quality) => set({ quality }),
  setReduceMotion: (reduceMotion) =>
    set({
      reduceMotion,
      crtOverlay: reduceMotion ? false : get().crtOverlay,
    }),
  setCrtOverlay: (crtOverlay) => set({ crtOverlay }),
  setTabHidden: (isTabHidden) => set({ isTabHidden }),
  setAtmosphereHud: (data) => set(data),

  initDevicePreferences: () => {
    const quality = detectDefaultQuality();
    const reduceMotion = detectPrefersReducedMotion();
    set({
      quality,
      reduceMotion,
      crtOverlay: !reduceMotion,
    });
  },
}));
