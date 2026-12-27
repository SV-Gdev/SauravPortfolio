import * as THREE from 'three';
import { achievements, projects, ROAD_END_Z } from '@/data/portfolio';
import { GraphicsQuality } from '@/store/gameStore';

export interface QualityPreset {
  label: string;
  densityMultiplier: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  parallaxStepsMin: number;
  parallaxStepsMax: number;
  maxVegetationDistance: number;
  lodSwitchDistance: number;
  dustCount: number;
  maxDpr: number;
}

export const ENVIRONMENT_CONFIG = {
  seed: 42197,
  location: {
    city: 'Mumbai',
    latitude: 19.076,
    longitude: 72.878,
    timeZone: 'Asia/Kolkata',
    /** Compass bearing (degrees from North) that the -Z road heads toward (245 = WSW sunset view) */
    roadBearingDeg: 245,
  },
  moon: {
    /** Keeps the moon visible above the road even when the real moon is below the horizon or behind the camera */
    cinematicMoon: false,
    /** ~3x larger than real lunar angular diameter (~0.52 deg -> ~1.6-2.2 deg) for visual presence */
    scaleMultiplier: 3.0,
    distance: 235,
  },
  weather: {
    refreshIntervalMs: 15 * 60 * 1000,
    cacheKey: 'sv_portfolio_live_weather_v1',
  },
  density: {
    global: 1.0,
    tallTree: 1.0,
    bush: 1.0,
    palm: 1.0,
    fern: 1.0,
    grass: 1.0,
    rock: 1.0,
  },
  windStrength: 1.0,
  windDirection: new THREE.Vector2(0.78, 0.62).normalize(),
  rutDepth: 0.085,
  road: {
    halfWidth: 5.5,
    shoulderWidth: 3.2,
    startZ: 24,
    endZ: ROAD_END_Z - 32,
    jungleOuterWidth: 54,
  },
  chunks: {
    sizeZ: 36,
  },
  sun: {
    direction: new THREE.Vector3(-0.28, 0.24, -0.93).normalize(),
    color: '#ffbe7a',
    intensity: 3.1,
    skyColor: '#8eb2df',
    groundColor: '#2d3b22',
    hemisphereIntensity: 0.95,
    ambientColor: '#ffd4ae',
    ambientIntensity: 0.24,
    fogColor: '#c98863',
    fogNear: 48,
    fogFar: 225,
  },
} as const;

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: {
    label: 'LOW',
    densityMultiplier: 0.45,
    shadowsEnabled: false,
    shadowMapSize: 512,
    parallaxStepsMin: 4,
    parallaxStepsMax: 8,
    maxVegetationDistance: 120,
    lodSwitchDistance: 46,
    dustCount: 0,
    maxDpr: 1.25,
  },
  medium: {
    label: 'MEDIUM',
    densityMultiplier: 0.75,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    parallaxStepsMin: 8,
    parallaxStepsMax: 18,
    maxVegetationDistance: 165,
    lodSwitchDistance: 64,
    dustCount: 40,
    maxDpr: 1.5,
  },
  high: {
    label: 'HIGH',
    densityMultiplier: 1.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    parallaxStepsMin: 12,
    parallaxStepsMax: 28,
    maxVegetationDistance: 210,
    lodSwitchDistance: 82,
    dustCount: 80,
    maxDpr: 2,
  },
};

export interface ExclusionZone {
  x: number;
  z: number;
  radius: number;
}

/**
 * Sightline & interaction exclusion zones so vegetation never overlaps
 * billboards, collectibles, or the Contact Portal.
 */
export function getInteractiveExclusionZones(): ExclusionZone[] {
  const zones: ExclusionZone[] = [
    // Spawn & menu camera staging area
    { x: 0, z: 2, radius: 9.5 },
    // Contact gate at road end
    { x: 0, z: ROAD_END_Z, radius: 11.0 },
  ];

  for (const p of projects) {
    const px = p.side === 'right' ? 4.35 : -4.35;
    const pz = p.roadZ ?? -32;
    zones.push({ x: px, z: pz, radius: 6.2 });
    // Clear sightline cone slightly in front of billboard toward road center
    zones.push({ x: px * 0.5, z: pz + 5.5, radius: 5.5 });
  }

  for (const a of achievements) {
    const ax = a.side === 'right' ? 3.1 : -3.1;
    zones.push({ x: ax, z: a.roadZ, radius: 4.8 });
  }

  return zones;
}

/**
 * Road centerline X offset matching SceneController's CatmullRomCurve3 spline.
 */
const ROAD_SPLINE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(-0.35, 0, -45),
  new THREE.Vector3(0.35, 0, -90),
  new THREE.Vector3(-0.25, 0, -135),
  new THREE.Vector3(0, 0, ROAD_END_Z),
]);

export function getRoadCenterX(z: number): number {
  const t = Math.max(0, Math.min(1, Math.abs(Math.min(0, z)) / Math.abs(ROAD_END_Z)));
  return ROAD_SPLINE.getPointAt(t).x;
}

/**
 * Deterministic seeded PRNG (Mulberry32).
 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
