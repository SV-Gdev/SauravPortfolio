import * as THREE from 'three';
import * as SunCalc from 'suncalc';
import { ENVIRONMENT_CONFIG } from './environmentConfig';

export type DayPhaseName =
  | 'night'
  | 'dawn'
  | 'morning'
  | 'noon'
  | 'afternoon'
  | 'goldenHour'
  | 'sunset'
  | 'dusk';

export interface AstronomyState {
  phaseName: DayPhaseName;
  istTimeLabel: string;
  istDate: Date;
  sunAltitudeDeg: number;
  sunAzimuthDeg: number;
  sunDirection: THREE.Vector3;
  moonAltitudeDeg: number;
  moonAzimuthDeg: number;
  moonDirection: THREE.Vector3;
  /** Sun direction relative to the displayed moon so lunar phase matches SunCalc even in cinematicMoon mode */
  moonSunDirection: THREE.Vector3;
  moonVisibility: number;
  moonPhase: number;
  moonFraction: number;
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  moonColor: THREE.Color;
  moonIntensity: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  exposure: number;
  starOpacity: number;
  nightGlowFactor: number;
  /** Shadow-casting directional light direction & intensity (sun by day, moon by night) */
  shadowLightDir: THREE.Vector3;
  shadowLightColor: THREE.Color;
  shadowLightIntensity: number;
}

interface DayKeyframe {
  name: DayPhaseName;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunIntensity: number;
  moonIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  exposure: number;
  starOpacity: number;
  nightGlowFactor: number;
}

const KEYFRAMES: Record<DayPhaseName, DayKeyframe> = {
  night: {
    name: 'night',
    skyZenith: '#070d1c',
    skyMid: '#101d38',
    skyHorizon: '#1c2b48',
    sunColor: '#ff7a3d',
    sunIntensity: 0.0,
    moonIntensity: 0.78,
    ambientColor: '#4c6799',
    ambientIntensity: 0.42,
    hemiSkyColor: '#3a5485',
    hemiGroundColor: '#1a2319',
    hemiIntensity: 0.62,
    fogColor: '#18243a',
    fogNear: 52,
    fogFar: 235,
    exposure: 1.15,
    starOpacity: 1.0,
    nightGlowFactor: 1.0,
  },
  dawn: {
    name: 'dawn',
    skyZenith: '#18264b',
    skyMid: '#5a4361',
    skyHorizon: '#e0895c',
    sunColor: '#ff9657',
    sunIntensity: 0.95,
    moonIntensity: 0.18,
    ambientColor: '#8d7894',
    ambientIntensity: 0.34,
    hemiSkyColor: '#7582ad',
    hemiGroundColor: '#252d1f',
    hemiIntensity: 0.78,
    fogColor: '#a67668',
    fogNear: 50,
    fogFar: 225,
    exposure: 1.05,
    starOpacity: 0.2,
    nightGlowFactor: 0.45,
  },
  morning: {
    name: 'morning',
    skyZenith: '#215499',
    skyMid: '#588fd1',
    skyHorizon: '#b9d6eb',
    sunColor: '#fff0d4',
    sunIntensity: 2.85,
    moonIntensity: 0.0,
    ambientColor: '#cde2f5',
    ambientIntensity: 0.32,
    hemiSkyColor: '#8ec4f0',
    hemiGroundColor: '#374a28',
    hemiIntensity: 0.95,
    fogColor: '#b3cde0',
    fogNear: 60,
    fogFar: 245,
    exposure: 0.98,
    starOpacity: 0.0,
    nightGlowFactor: 0.0,
  },
  noon: {
    name: 'noon',
    skyZenith: '#1c5eb8',
    skyMid: '#5598de',
    skyHorizon: '#c2def2',
    sunColor: '#fff9eb',
    sunIntensity: 3.45,
    moonIntensity: 0.0,
    ambientColor: '#d8ebff',
    ambientIntensity: 0.36,
    hemiSkyColor: '#a2d4ff',
    hemiGroundColor: '#3c522c',
    hemiIntensity: 1.05,
    fogColor: '#bdd6ea',
    fogNear: 68,
    fogFar: 260,
    exposure: 0.95,
    starOpacity: 0.0,
    nightGlowFactor: 0.0,
  },
  afternoon: {
    name: 'afternoon',
    skyZenith: '#2156a3',
    skyMid: '#5d91cf',
    skyHorizon: '#d6d4c5',
    sunColor: '#ffe7bd',
    sunIntensity: 3.15,
    moonIntensity: 0.0,
    ambientColor: '#e8d8c8',
    ambientIntensity: 0.32,
    hemiSkyColor: '#98bfe6',
    hemiGroundColor: '#384a26',
    hemiIntensity: 0.98,
    fogColor: '#cbbda8',
    fogNear: 60,
    fogFar: 245,
    exposure: 0.98,
    starOpacity: 0.0,
    nightGlowFactor: 0.0,
  },
  goldenHour: {
    name: 'goldenHour',
    skyZenith: '#1d3769',
    skyMid: '#7d5b72',
    skyHorizon: '#f2a463',
    sunColor: '#ffbe7a',
    sunIntensity: 2.95,
    moonIntensity: 0.0,
    ambientColor: '#ffd4ae',
    ambientIntensity: 0.28,
    hemiSkyColor: '#8eb2df',
    hemiGroundColor: '#2d3b22',
    hemiIntensity: 0.92,
    fogColor: '#cf8e63',
    fogNear: 50,
    fogFar: 225,
    exposure: 1.02,
    starOpacity: 0.0,
    nightGlowFactor: 0.15,
  },
  sunset: {
    name: 'sunset',
    skyZenith: '#182b57',
    skyMid: '#8a525e',
    skyHorizon: '#f59256',
    sunColor: '#ff964f',
    sunIntensity: 2.15,
    moonIntensity: 0.05,
    ambientColor: '#e8a88b',
    ambientIntensity: 0.28,
    hemiSkyColor: '#7b80b5',
    hemiGroundColor: '#27311e',
    hemiIntensity: 0.85,
    fogColor: '#c47558',
    fogNear: 48,
    fogFar: 220,
    exposure: 1.04,
    starOpacity: 0.12,
    nightGlowFactor: 0.5,
  },
  dusk: {
    name: 'dusk',
    skyZenith: '#0c1633',
    skyMid: '#2f3259',
    skyHorizon: '#784c5c',
    sunColor: '#ff7040',
    sunIntensity: 0.25,
    moonIntensity: 0.52,
    ambientColor: '#6d75a8',
    ambientIntensity: 0.36,
    hemiSkyColor: '#4c5e94',
    hemiGroundColor: '#1b2419',
    hemiIntensity: 0.68,
    fogColor: '#3c3852',
    fogNear: 48,
    fogFar: 225,
    exposure: 1.12,
    starOpacity: 0.65,
    nightGlowFactor: 0.88,
  },
};

/**
 * Parses `?time=HH:MM` developer override if present in the current URL.
 */
export function getDeveloperTimeOverride(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('time');
  if (!raw) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function isCinematicMoonEnabled(): boolean {
  if (typeof window !== 'undefined') {
    const raw = new URLSearchParams(window.location.search).get('cinematicMoon');
    if (raw === '1' || raw === 'true') return true;
    if (raw === '0' || raw === 'false') return false;
  }
  return ENVIRONMENT_CONFIG.moon.cinematicMoon;
}

/**
 * Resolves the current India Standard Time (Asia/Kolkata) instant and `HH:mm` label,
 * applying any `?time=HH:MM` override onto today's IST calendar date.
 */
export function getIndiaTimeSnapshot(now = new Date()): {
  istDate: Date;
  istTimeLabel: string;
  isOverride: boolean;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ENVIRONMENT_CONFIG.location.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const y = getPart('year');
  const m = getPart('month');
  const d = getPart('day');
  const realHH = getPart('hour') === '24' ? '00' : getPart('hour');
  const realMM = getPart('minute');

  const override = getDeveloperTimeOverride();
  if (override) {
    return {
      istDate: new Date(`${y}-${m}-${d}T${override}:00+05:30`),
      istTimeLabel: override,
      isOverride: true,
    };
  }

  return {
    istDate: now,
    istTimeLabel: `${realHH}:${realMM}`,
    isOverride: false,
  };
}

/**
 * Converts SunCalc v2.1.4 angles (degrees: azimuth clockwise from North 0=N, 90=E, 180=S, 270=W;
 * altitude above horizon) into Three.js world-space unit vector where -Z aligns with `roadBearingDeg`.
 */
export function sunCalcAnglesToWorldVec(
  azimuthDeg: number,
  altitudeDeg: number,
  roadBearingDeg = ENVIRONMENT_CONFIG.location.roadBearingDeg
): THREE.Vector3 {
  const relAzRad = THREE.MathUtils.degToRad(azimuthDeg - roadBearingDeg);
  const altRad = THREE.MathUtils.degToRad(altitudeDeg);
  const cosAlt = Math.cos(altRad);
  return new THREE.Vector3(
    Math.sin(relAzRad) * cosAlt,
    Math.sin(altRad),
    -Math.cos(relAzRad) * cosAlt
  ).normalize();
}

function lerpKeyframes(a: DayKeyframe, b: DayKeyframe, t: number, phaseName: DayPhaseName) {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  const smooth = clamped * clamped * (3 - 2 * clamped);
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const lerpCol = (hexA: string, hexB: string) =>
    cA.set(hexA).lerp(cB.set(hexB), smooth).clone();

  return {
    phaseName,
    skyZenith: lerpCol(a.skyZenith, b.skyZenith),
    skyMid: lerpCol(a.skyMid, b.skyMid),
    skyHorizon: lerpCol(a.skyHorizon, b.skyHorizon),
    sunColor: lerpCol(a.sunColor, b.sunColor),
    sunIntensity: THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, smooth),
    moonIntensity: THREE.MathUtils.lerp(a.moonIntensity, b.moonIntensity, smooth),
    ambientColor: lerpCol(a.ambientColor, b.ambientColor),
    ambientIntensity: THREE.MathUtils.lerp(a.ambientIntensity, b.ambientIntensity, smooth),
    hemiSkyColor: lerpCol(a.hemiSkyColor, b.hemiSkyColor),
    hemiGroundColor: lerpCol(a.hemiGroundColor, b.hemiGroundColor),
    hemiIntensity: THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, smooth),
    fogColor: lerpCol(a.fogColor, b.fogColor),
    fogNear: THREE.MathUtils.lerp(a.fogNear, b.fogNear, smooth),
    fogFar: THREE.MathUtils.lerp(a.fogFar, b.fogFar, smooth),
    exposure: THREE.MathUtils.lerp(a.exposure, b.exposure, smooth),
    starOpacity: THREE.MathUtils.lerp(a.starOpacity, b.starOpacity, smooth),
    nightGlowFactor: THREE.MathUtils.lerp(a.nightGlowFactor, b.nightGlowFactor, smooth),
  };
}

/**
 * Evaluates full SunCalc astronomy & smooth elevation-based day-cycle lighting for India time.
 */
export function computeIndiaAstronomyState(now = new Date()): AstronomyState {
  const { istDate, istTimeLabel } = getIndiaTimeSnapshot(now);
  const { latitude, longitude, roadBearingDeg } = ENVIRONMENT_CONFIG.location;

  // SunCalc v2 returns azimuth (deg clockwise from North) & altitude (deg above horizon)
  const sunPos = SunCalc.getPosition(istDate, latitude, longitude);
  const moonPos = SunCalc.getMoonPosition(istDate, latitude, longitude);
  const moonIllum = SunCalc.getMoonIllumination(istDate);

  const sunDirection = sunCalcAnglesToWorldVec(sunPos.azimuth, sunPos.altitude, roadBearingDeg);
  const realMoonDirection = sunCalcAnglesToWorldVec(moonPos.azimuth, moonPos.altitude, roadBearingDeg);

  // Optional "cinematic moon" mode keeps the moon visible above the road ahead
  // while rotating sunDirection identically so the true SunCalc lunar phase is preserved.
  const cinematic = isCinematicMoonEnabled();
  const needsCinematicLift =
    cinematic && (moonPos.altitude < 6 || realMoonDirection.z > -0.35);

  const moonDirection = needsCinematicLift
    ? new THREE.Vector3(0.28, 0.31, -0.91).normalize()
    : realMoonDirection.clone();

  const effectiveMoonAltDeg = needsCinematicLift ? 18.0 : moonPos.altitude;
  const moonSunDirection = sunDirection.clone();
  if (needsCinematicLift) {
    const phaseRot = new THREE.Quaternion().setFromUnitVectors(realMoonDirection, moonDirection);
    moonSunDirection.applyQuaternion(phaseRot).normalize();
  }

  const alt = sunPos.altitude;
  const isMorning = sunPos.azimuth < 180;

  // Smooth elevation transitions across all 8 day-cycle stages (no hardcoded clock hours)
  let blended;
  if (alt <= -12) {
    blended = lerpKeyframes(KEYFRAMES.night, KEYFRAMES.night, 0, 'night');
  } else if (isMorning) {
    if (alt < -4) {
      blended = lerpKeyframes(KEYFRAMES.night, KEYFRAMES.dawn, (alt + 12) / 8, 'dawn');
    } else if (alt < 7) {
      blended = lerpKeyframes(KEYFRAMES.dawn, KEYFRAMES.goldenHour, (alt + 4) / 11, 'dawn');
    } else if (alt < 22) {
      blended = lerpKeyframes(KEYFRAMES.goldenHour, KEYFRAMES.morning, (alt - 7) / 15, 'morning');
    } else {
      blended = lerpKeyframes(KEYFRAMES.morning, KEYFRAMES.noon, (alt - 22) / 22, 'noon');
    }
  } else {
    if (alt >= 34) {
      blended = lerpKeyframes(KEYFRAMES.afternoon, KEYFRAMES.noon, (alt - 34) / 14, 'noon');
    } else if (alt >= 14) {
      blended = lerpKeyframes(KEYFRAMES.goldenHour, KEYFRAMES.afternoon, (alt - 14) / 20, 'afternoon');
    } else if (alt >= 3) {
      blended = lerpKeyframes(KEYFRAMES.sunset, KEYFRAMES.goldenHour, (alt - 3) / 11, 'goldenHour');
    } else if (alt >= -4) {
      blended = lerpKeyframes(KEYFRAMES.dusk, KEYFRAMES.sunset, (alt + 4) / 7, 'sunset');
    } else {
      blended = lerpKeyframes(KEYFRAMES.night, KEYFRAMES.dusk, (alt + 12) / 8, 'dusk');
    }
  }

  const moonColor = new THREE.Color('#b6ccff');
  const moonHorizonFade = THREE.MathUtils.smoothstep(effectiveMoonAltDeg, -1.5, 6.0);
  const moonDayFade = THREE.MathUtils.smoothstep(alt, 5.0, -4.0);
  const moonVisibility = moonHorizonFade * moonDayFade;
  const moonHeightScale = THREE.MathUtils.smoothstep(effectiveMoonAltDeg, 0, 26);
  const moonPhaseScale = 0.25 + moonIllum.fraction * 0.75;

  const useSunShadow = alt > -2.5;
  const rawDir = useSunShadow
    ? sunDirection.clone()
    : effectiveMoonAltDeg > 2
    ? moonDirection.clone()
    : new THREE.Vector3(-0.32, 0.45, -0.82).normalize();

  // Keep shadow elevation >= 0.14 so low-horizon sun/moon shadows stay crisp without extreme stretching
  if (rawDir.y < 0.14) {
    rawDir.y = 0.14;
    rawDir.normalize();
  }

  const shadowLightColor = useSunShadow ? blended.sunColor.clone() : moonColor.clone();
  const shadowLightIntensity = useSunShadow
    ? Math.max(0.25, blended.sunIntensity)
    : Math.max(0.18, blended.moonIntensity * moonPhaseScale * (0.28 + moonHeightScale * 0.72));

  return {
    ...blended,
    istTimeLabel,
    istDate,
    sunAltitudeDeg: sunPos.altitude,
    sunAzimuthDeg: sunPos.azimuth,
    sunDirection,
    moonAltitudeDeg: effectiveMoonAltDeg,
    moonAzimuthDeg: moonPos.azimuth,
    moonDirection,
    moonSunDirection,
    moonVisibility,
    moonPhase: moonIllum.phase,
    moonFraction: moonIllum.fraction,
    moonColor,
    shadowLightDir: rawDir,
    shadowLightColor,
    shadowLightIntensity,
  };
}
