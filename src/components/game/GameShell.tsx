'use client';

import { useEffect } from 'react';
import { useGameStore } from '@/store/gameStore';
import { arcadeAudio } from '@/lib/audio';
import LoadingScreen from './LoadingScreen';
import MainMenu from './MainMenu';
import SettingsModal from './SettingsModal';
import PauseMenu from './PauseMenu';
import PlayHUD from './PlayHUD';
import { QuitConfirmDialog, QuitGoodbyeScreen } from './QuitDialog';
import DetailModal from './DetailModal';
import DynamicSynthwaveScene from './world/DynamicSynthwaveScene';

export default function GameShell() {
  const {
    screen,
    crtOverlay,
    reduceMotion,
    soundEnabled,
    audioUnlocked,
    activeModal,
    rainIntensity,
    initDevicePreferences,
    setTabHidden,
  } = useGameStore();

  useEffect(() => {
    initDevicePreferences();
  }, [initDevicePreferences]);

  useEffect(() => {
    const handleVisibility = () => {
      const hidden = document.hidden;
      setTabHidden(hidden);
      if (hidden) {
        arcadeAudio.stopMusic();
      } else if (
        soundEnabled &&
        audioUnlocked &&
        (screen === 'playing' || screen === 'menu')
      ) {
        arcadeAudio.startMusic();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [setTabHidden, soundEnabled, audioUnlocked, screen]);

  // Pause music when paused or modal open? Keep subtle or pause on pause screen
  useEffect(() => {
    if (!soundEnabled || !audioUnlocked) {
      arcadeAudio.stopMusic();
      return;
    }
    if (screen === 'paused' || screen === 'quit-goodbye') {
      arcadeAudio.stopMusic();
    } else if (screen === 'playing' && !activeModal) {
      arcadeAudio.startMusic();
    }
  }, [screen, soundEnabled, audioUnlocked, activeModal]);

  // Sync procedural rain audio with live weather
  useEffect(() => {
    if (!soundEnabled || !audioUnlocked || screen === 'paused' || screen === 'quit-goodbye') {
      arcadeAudio.setRainIntensity(0);
      return;
    }
    arcadeAudio.setRainIntensity(rainIntensity);
  }, [rainIntensity, soundEnabled, audioUnlocked, screen]);

  return (
    <div
      className="relative w-full h-screen overflow-hidden bg-[#120024] text-white select-none"
      style={{ touchAction: 'none' }}
    >
      {/* Dynamic WebGL Synthwave 3D Scene (ssr: false) */}
      <DynamicSynthwaveScene />

      {/* Light CRT Scanline Overlay (toggleable in Settings) */}
      {crtOverlay && !reduceMotion && (
        <div
          className="crt-scanlines fixed inset-0 z-[60] pointer-events-none opacity-45"
          aria-hidden="true"
        />
      )}

      {screen === 'loading' && <LoadingScreen />}
      {screen === 'menu' && <MainMenu />}
      {screen === 'playing' && <PlayHUD />}
      {screen === 'paused' && <PauseMenu />}
      {screen === 'settings' && <SettingsModal />}
      {screen === 'quit-confirm' && <QuitConfirmDialog />}
      {screen === 'quit-goodbye' && <QuitGoodbyeScreen />}
      <DetailModal />
    </div>
  );
}
