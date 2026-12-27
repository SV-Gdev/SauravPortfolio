import * as THREE from 'three';
import { ENVIRONMENT_CONFIG } from './environmentConfig';

export type WeatherKind =
  | 'clear'
  | 'cloudy'
  | 'overcast'
  | 'fog'
  | 'rain'
  | 'thunderstorm';

export interface LiveWeatherSnapshot {
  kind: WeatherKind;
  label: string;
  cloudCover: number; // 0..1
  rainMm: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  visibilityM: number;
  humidityPct: number;
  fetchedAt: number;
  isOverride: boolean;
}

export interface WeatherAtmosphereParams {
  kind: WeatherKind;
  cloudDensity: number;
  cloudDarkness: number;
  sunDimming: number;
  fogDensityMultiplier: number;
  fogHazeColor: THREE.Color;
  fogHazeBlend: number;
  rainIntensity: number;
  thunderIntensity: number;
  roadWetness: number;
  puddleLevel: number;
  windStrength: number;
  windDirectionVec: THREE.Vector2;
}

const VALID_WEATHER_OVERRIDES: Set<WeatherKind> = new Set([
  'clear',
  'cloudy',
  'overcast',
  'fog',
  'rain',
  'thunderstorm',
]);

export function getDeveloperWeatherOverride(): WeatherKind | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('weather')?.trim().toLowerCase() as WeatherKind | undefined;
  if (!raw || !VALID_WEATHER_OVERRIDES.has(raw)) return null;
  return raw;
}

export function createDefaultClearWeather(isOverride = false): LiveWeatherSnapshot {
  return {
    kind: 'clear',
    label: 'CLEAR',
    cloudCover: 0.14,
    rainMm: 0,
    windSpeedKmh: 11,
    windDirectionDeg: 250,
    visibilityM: 18000,
    humidityPct: 56,
    fetchedAt: Date.now(),
    isOverride,
  };
}

export function createWeatherOverrideSnapshot(kind: WeatherKind): LiveWeatherSnapshot {
  switch (kind) {
    case 'cloudy':
      return {
        kind: 'cloudy',
        label: 'CLOUDY',
        cloudCover: 0.62,
        rainMm: 0,
        windSpeedKmh: 16,
        windDirectionDeg: 245,
        visibilityM: 14000,
        humidityPct: 68,
        fetchedAt: Date.now(),
        isOverride: true,
      };
    case 'overcast':
      return {
        kind: 'overcast',
        label: 'OVERCAST',
        cloudCover: 0.94,
        rainMm: 0,
        windSpeedKmh: 20,
        windDirectionDeg: 255,
        visibilityM: 9000,
        humidityPct: 78,
        fetchedAt: Date.now(),
        isOverride: true,
      };
    case 'fog':
      return {
        kind: 'fog',
        label: 'FOG',
        cloudCover: 0.72,
        rainMm: 0,
        windSpeedKmh: 6,
        windDirectionDeg: 220,
        visibilityM: 1200,
        humidityPct: 95,
        fetchedAt: Date.now(),
        isOverride: true,
      };
    case 'rain':
      return {
        kind: 'rain',
        label: 'RAIN',
        cloudCover: 0.92,
        rainMm: 4.8,
        windSpeedKmh: 24,
        windDirectionDeg: 240,
        visibilityM: 4200,
        humidityPct: 92,
        fetchedAt: Date.now(),
        isOverride: true,
      };
    case 'thunderstorm':
      return {
        kind: 'thunderstorm',
        label: 'STORM',
        cloudCover: 1.0,
        rainMm: 11.5,
        windSpeedKmh: 38,
        windDirectionDeg: 235,
        visibilityM: 2800,
        humidityPct: 96,
        fetchedAt: Date.now(),
        isOverride: true,
      };
    case 'clear':
    default:
      return createDefaultClearWeather(true);
  }
}

function classifyWmoWeather(
  wmoCode: number,
  cloudCoverPct: number,
  rainMm: number,
  visibilityM: number,
  humidityPct: number
): { kind: WeatherKind; label: string } {
  if (wmoCode >= 95) return { kind: 'thunderstorm', label: 'STORM' };
  if (rainMm >= 0.2 || (wmoCode >= 51 && wmoCode <= 86)) {
    return { kind: 'rain', label: 'RAIN' };
  }
  if (wmoCode === 45 || wmoCode === 48 || visibilityM < 3200 || (humidityPct >= 93 && cloudCoverPct > 45)) {
    return { kind: 'fog', label: 'FOG' };
  }
  if (wmoCode === 3 || cloudCoverPct >= 82) {
    return { kind: 'overcast', label: 'OVERCAST' };
  }
  if (wmoCode === 1 || wmoCode === 2 || cloudCoverPct >= 32) {
    return { kind: 'cloudy', label: 'CLOUDY' };
  }
  return { kind: 'clear', label: 'CLEAR' };
}

export function readCachedWeather(): LiveWeatherSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ENVIRONMENT_CONFIG.weather.cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveWeatherSnapshot;
    if (!parsed || typeof parsed.cloudCover !== 'number') return null;
    return { ...parsed, isOverride: false };
  } catch {
    return null;
  }
}

export async function fetchOpenMeteoWeather(): Promise<LiveWeatherSnapshot> {
  const override = getDeveloperWeatherOverride();
  if (override) {
    return createWeatherOverrideSnapshot(override);
  }

  const { latitude, longitude, timeZone } = ENVIRONMENT_CONFIG.location;
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${latitude}&longitude=${longitude}` +
    `&current=weather_code,cloud_cover,rain,wind_speed_10m,wind_direction_10m,visibility,relative_humidity_2m` +
    `&timezone=${encodeURIComponent(timeZone)}`;

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cur = data?.current;
    if (!cur) throw new Error('Missing current weather payload');

    const wmoCode = Number(cur.weather_code ?? 0);
    const cloudCoverPct = Number(cur.cloud_cover ?? 15);
    const rainMm = Number(cur.rain ?? 0);
    const windSpeedKmh = Number(cur.wind_speed_10m ?? 10);
    const windDirectionDeg = Number(cur.wind_direction_10m ?? 245);
    const visibilityM = Number(cur.visibility ?? 16000);
    const humidityPct = Number(cur.relative_humidity_2m ?? 60);

    const { kind, label } = classifyWmoWeather(
      wmoCode,
      cloudCoverPct,
      rainMm,
      visibilityM,
      humidityPct
    );

    const snapshot: LiveWeatherSnapshot = {
      kind,
      label,
      cloudCover: THREE.MathUtils.clamp(cloudCoverPct / 100, 0, 1),
      rainMm: Math.max(0, rainMm),
      windSpeedKmh: Math.max(0, windSpeedKmh),
      windDirectionDeg,
      visibilityM,
      humidityPct,
      fetchedAt: Date.now(),
      isOverride: false,
    };

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          ENVIRONMENT_CONFIG.weather.cacheKey,
          JSON.stringify(snapshot)
        );
      } catch {}
    }

    return snapshot;
  } catch {
    return readCachedWeather() ?? createDefaultClearWeather(false);
  }
}

export function snapshotToAtmosphereTarget(
  snap: LiveWeatherSnapshot
): WeatherAtmosphereParams {
  const relWindRad = THREE.MathUtils.degToRad(
    snap.windDirectionDeg - ENVIRONMENT_CONFIG.location.roadBearingDeg
  );
  // Wind blowing FROM windDirectionDeg pushes foliage in the opposite (+180deg) vector
  const windDirectionVec = new THREE.Vector2(
    -Math.sin(relWindRad),
    Math.cos(relWindRad)
  ).normalize();

  const windStrength = THREE.MathUtils.clamp(0.45 + snap.windSpeedKmh / 22, 0.35, 2.25);

  const isRain = snap.kind === 'rain';
  const isStorm = snap.kind === 'thunderstorm';
  const isFog = snap.kind === 'fog';
  const isOvercast = snap.kind === 'overcast';

  const cloudDensity = THREE.MathUtils.clamp(
    snap.cloudCover * 0.92 + (isRain || isStorm ? 0.15 : 0),
    0.08,
    1.0
  );
  const cloudDarkness = isStorm ? 0.78 : isRain ? 0.62 : isOvercast ? 0.45 : isFog ? 0.32 : snap.cloudCover * 0.25;
  const sunDimming = THREE.MathUtils.clamp(
    1.0 - cloudDensity * 0.68 - (isFog ? 0.25 : 0) - (isStorm ? 0.15 : 0),
    0.16,
    1.0
  );

  const visibilityFactor = THREE.MathUtils.clamp(1 - (snap.visibilityM - 1000) / 14000, 0, 1);
  const fogDensityMultiplier = isFog
    ? 0.24
    : isStorm
    ? 0.42
    : isRain
    ? 0.54
    : isOvercast
    ? 0.72
    : THREE.MathUtils.lerp(1.0, 0.78, visibilityFactor * 0.4);

  const fogHazeColor = new THREE.Color(
    isStorm ? '#3c4554' : isRain ? '#6b7785' : isFog ? '#b9c2c9' : '#8b949e'
  );
  const fogHazeBlend = isFog ? 0.78 : isStorm ? 0.68 : isRain ? 0.58 : isOvercast ? 0.4 : snap.cloudCover * 0.18;

  const rainIntensity = isStorm ? 1.0 : isRain ? THREE.MathUtils.clamp(0.55 + snap.rainMm * 0.08, 0.55, 0.95) : 0.0;
  const roadWetness = isStorm ? 1.0 : isRain ? 0.92 : isFog ? 0.35 : 0.0;
  const puddleLevel = isStorm ? 1.0 : isRain ? 0.9 : 0.25;

  return {
    kind: snap.kind,
    cloudDensity,
    cloudDarkness,
    sunDimming,
    fogDensityMultiplier,
    fogHazeColor,
    fogHazeBlend,
    rainIntensity,
    thunderIntensity: isStorm ? 1.0 : 0.0,
    roadWetness,
    puddleLevel,
    windStrength,
    windDirectionVec,
  };
}
