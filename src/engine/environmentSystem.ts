import type {
  AssetDefinition,
  EnvironmentEffectsConfig,
  EnvironmentSettings,
  TimePeriod,
  TimeSpeed,
  WeatherType,
} from '../types/world';

export const MINUTES_PER_DAY = 1440;
export const DEFAULT_DAY_DURATION_MINUTES = 20;
export const DAY_DURATION_PRESETS: readonly number[] = [10, 20, 30, 60];
export const TIME_SPEED_OPTIONS: readonly TimeSpeed[] = [1, 2, 5, 10];

export const WEATHER_DEFINITIONS: Readonly<
  Record<
    WeatherType,
    {
      id: WeatherType;
      label: string;
      description: string;
    }
  >
> = {
  sunny: {
    id: 'sunny',
    label: 'Sunny',
    description: 'Clear sky, crisp daylight & natural shadows',
  },
  cloudy: {
    id: 'cloudy',
    label: 'Cloudy',
    description: 'Overcast sky, softer shadows & cooler tones',
  },
  rainy: {
    id: 'rainy',
    label: 'Rainy',
    description: 'Wind-driven rainfall, mist & wet ground sheen',
  },
  foggy: {
    id: 'foggy',
    label: 'Foggy',
    description: 'Drifting atmospheric mist with adjustable depth',
  },
  snowy: {
    id: 'snowy',
    label: 'Snowy',
    description: 'Wind-guided snowfall with cool winter light',
  },
};

export const DEFAULT_ENVIRONMENT_EFFECTS: EnvironmentEffectsConfig = {
  enabled: true,
  vegetationWind: true,
  waterAnimation: true,
  chimneySmoke: true,
  birdsAndButterflies: true,
  nightLights: true,
};

export const DEFAULT_ENVIRONMENT_SETTINGS: EnvironmentSettings = {
  currentTimeMinutes: 570, // 09:30 Day
  currentDay: 1,
  cycleMode: 'auto',
  isPaused: false,
  timeSpeed: 1,
  dayDurationMinutes: DEFAULT_DAY_DURATION_MINUTES,
  weatherType: 'sunny',
  weatherIntensity: 0.65,
  fogDensity: 0.55,
  windIntensity: 0.45,
  lightingMode: 'auto',
  ambientBrightness: 1.0,
  effects: { ...DEFAULT_ENVIRONMENT_EFFECTS },
};

export function cloneEnvironmentSettings(
  env?: Partial<EnvironmentSettings> | null
): EnvironmentSettings {
  const base = DEFAULT_ENVIRONMENT_SETTINGS;
  return {
    currentTimeMinutes: normalizeTimeMinutes(env?.currentTimeMinutes ?? base.currentTimeMinutes),
    currentDay:
      typeof env?.currentDay === 'number' && Number.isFinite(env.currentDay) && env.currentDay >= 1
        ? Math.floor(env.currentDay)
        : base.currentDay,
    cycleMode: env?.cycleMode === 'manual' ? 'manual' : 'auto',
    isPaused: Boolean(env?.isPaused),
    timeSpeed: isValidTimeSpeed(env?.timeSpeed) ? env.timeSpeed : base.timeSpeed,
    dayDurationMinutes: clampNumber(
      env?.dayDurationMinutes ?? base.dayDurationMinutes,
      1,
      240
    ),
    weatherType: isValidWeatherType(env?.weatherType) ? env.weatherType : base.weatherType,
    weatherIntensity: clampNumber(env?.weatherIntensity ?? base.weatherIntensity, 0.1, 1),
    fogDensity: clampNumber(env?.fogDensity ?? base.fogDensity, 0.05, 1),
    windIntensity: clampNumber(env?.windIntensity ?? base.windIntensity, 0, 1),
    lightingMode: env?.lightingMode === 'manual' ? 'manual' : 'auto',
    ambientBrightness: clampNumber(env?.ambientBrightness ?? base.ambientBrightness, 0.45, 1.35),
    effects: {
      enabled: env?.effects?.enabled ?? DEFAULT_ENVIRONMENT_EFFECTS.enabled,
      vegetationWind: env?.effects?.vegetationWind ?? DEFAULT_ENVIRONMENT_EFFECTS.vegetationWind,
      waterAnimation: env?.effects?.waterAnimation ?? DEFAULT_ENVIRONMENT_EFFECTS.waterAnimation,
      chimneySmoke: env?.effects?.chimneySmoke ?? DEFAULT_ENVIRONMENT_EFFECTS.chimneySmoke,
      birdsAndButterflies:
        env?.effects?.birdsAndButterflies ?? DEFAULT_ENVIRONMENT_EFFECTS.birdsAndButterflies,
      nightLights: env?.effects?.nightLights ?? DEFAULT_ENVIRONMENT_EFFECTS.nightLights,
    },
  };
}

export function isValidTimeSpeed(value: unknown): value is TimeSpeed {
  return value === 1 || value === 2 || value === 5 || value === 10;
}

export function isValidWeatherType(value: unknown): value is WeatherType {
  return (
    value === 'sunny' ||
    value === 'cloudy' ||
    value === 'rainy' ||
    value === 'foggy' ||
    value === 'snowy'
  );
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function normalizeTimeMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_ENVIRONMENT_SETTINGS.currentTimeMinutes;
  const mod = minutes % MINUTES_PER_DAY;
  return mod < 0 ? mod + MINUTES_PER_DAY : mod;
}

/**
 * Returns the time-of-day period using the 24h schedule:
 * - 05:00-08:00: Morning
 * - 08:00-16:00: Day
 * - 16:00-19:00: Evening
 * - 19:00-05:00: Night
 */
export function getTimePeriod(timeMinutes: number): TimePeriod {
  const m = normalizeTimeMinutes(timeMinutes);
  if (m >= 300 && m < 480) return 'morning';
  if (m >= 480 && m < 960) return 'day';
  if (m >= 960 && m < 1140) return 'evening';
  return 'night';
}

export function getTimePeriodLabel(period: TimePeriod): string {
  switch (period) {
    case 'morning':
      return 'Morning';
    case 'day':
      return 'Day';
    case 'evening':
      return 'Evening';
    case 'night':
      return 'Night';
  }
}

export function formatClockTime(timeMinutes: number): string {
  const m = Math.floor(normalizeTimeMinutes(timeMinutes));
  const hours = Math.floor(m / 60) % 24;
  const mins = m % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/**
 * Advances the in-game clock deterministically using elapsed real seconds.
 * Clamps large inactive-tab delta spikes to `maxDeltaSeconds` so resuming
 * after backgrounding never causes jarring multi-day jumps.
 */
export function stepEnvironmentClock(
  env: EnvironmentSettings,
  deltaSeconds: number,
  maxDeltaSeconds = 2.0
): EnvironmentSettings {
  if (env.cycleMode !== 'auto' || env.isPaused || deltaSeconds <= 0) {
    return env;
  }

  const clampedDelta = Math.min(deltaSeconds, maxDeltaSeconds);
  const safeDurationMinutes = Math.max(1, env.dayDurationMinutes);
  const inGameMinutesPerRealSecond = MINUTES_PER_DAY / (safeDurationMinutes * 60);
  const addedMinutes = clampedDelta * inGameMinutesPerRealSecond * env.timeSpeed;

  const rawTotal = env.currentTimeMinutes + addedMinutes;
  const daysElapsed = Math.floor(rawTotal / MINUTES_PER_DAY);
  const nextMinutes = rawTotal - daysElapsed * MINUTES_PER_DAY;

  return {
    ...env,
    currentTimeMinutes: nextMinutes,
    currentDay: env.currentDay + Math.max(0, daysElapsed),
  };
}

export interface ComputedLightingState {
  period: TimePeriod;
  /** Multiply color tint applied across world viewport (0xffffff = unshifted daylight) */
  multiplyColor: number;
  /** Subtle atmospheric screen wash color */
  washColor: number;
  /** Screen wash alpha 0..0.45 */
  washAlpha: number;
  /** Intensity of nighttime lanterns, torches & warm lit windows (0..1) */
  nightLightFactor: number;
  /** Ground shadow strength (0.05..0.34) */
  shadowAlpha: number;
  /** Ground shadow horizontal offset factor (-1.5..+1.5) */
  shadowOffsetX: number;
  /** Ground shadow vertical offset factor (0.2..1.0) */
  shadowOffsetY: number;
  /** Atmospheric fog alpha 0..0.55 */
  fogAlpha: number;
  /** Wet rain surface sheen alpha 0..0.2 */
  wetSheenAlpha: number;
}

interface ColorStop {
  minute: number;
  multiply: [number, number, number];
  wash: [number, number, number];
  washAlpha: number;
  nightLight: number;
  shadowAlpha: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
}

const KEYFRAMES: readonly ColorStop[] = [
  // Midnight (00:00) -> Moonlit deep blue, readable artwork
  {
    minute: 0,
    multiply: [98, 122, 178],
    wash: [18, 30, 68],
    washAlpha: 0.22,
    nightLight: 1.0,
    shadowAlpha: 0.14,
    shadowOffsetX: -0.35,
    shadowOffsetY: 0.35,
  },
  // Pre-dawn (04:30)
  {
    minute: 270,
    multiply: [108, 128, 182],
    wash: [24, 34, 72],
    washAlpha: 0.2,
    nightLight: 0.95,
    shadowAlpha: 0.15,
    shadowOffsetX: 0.9,
    shadowOffsetY: 0.45,
  },
  // Dawn / Early Morning (06:00) -> soft warm peach glow, long shadows
  {
    minute: 360,
    multiply: [252, 212, 176],
    wash: [255, 168, 108],
    washAlpha: 0.14,
    nightLight: 0.45,
    shadowAlpha: 0.25,
    shadowOffsetX: 1.35,
    shadowOffsetY: 0.5,
  },
  // Late Morning (08:00)
  {
    minute: 480,
    multiply: [255, 248, 236],
    wash: [255, 238, 200],
    washAlpha: 0.04,
    nightLight: 0.0,
    shadowAlpha: 0.26,
    shadowOffsetX: 0.7,
    shadowOffsetY: 0.38,
  },
  // Noon / Afternoon (12:30) -> bright neutral sunlight, short shadows
  {
    minute: 750,
    multiply: [255, 255, 255],
    wash: [255, 255, 255],
    washAlpha: 0.0,
    nightLight: 0.0,
    shadowAlpha: 0.24,
    shadowOffsetX: 0.1,
    shadowOffsetY: 0.22,
  },
  // Late Afternoon (15:45)
  {
    minute: 945,
    multiply: [255, 248, 236],
    wash: [255, 224, 172],
    washAlpha: 0.03,
    nightLight: 0.0,
    shadowAlpha: 0.26,
    shadowOffsetX: -0.65,
    shadowOffsetY: 0.38,
  },
  // Golden Hour / Sunset (17:45) -> warm orange sunset, longer shadows
  {
    minute: 1065,
    multiply: [252, 192, 134],
    wash: [244, 128, 56],
    washAlpha: 0.17,
    nightLight: 0.65,
    shadowAlpha: 0.28,
    shadowOffsetX: -1.3,
    shadowOffsetY: 0.55,
  },
  // Dusk (19:15)
  {
    minute: 1155,
    multiply: [132, 146, 196],
    wash: [48, 46, 98],
    washAlpha: 0.22,
    nightLight: 0.95,
    shadowAlpha: 0.16,
    shadowOffsetX: -0.8,
    shadowOffsetY: 0.42,
  },
  // Late Night wrap (24:00)
  {
    minute: 1440,
    multiply: [98, 122, 178],
    wash: [18, 30, 68],
    washAlpha: 0.22,
    nightLight: 1.0,
    shadowAlpha: 0.14,
    shadowOffsetX: -0.35,
    shadowOffsetY: 0.35,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clampNumber(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function rgbToHex(r: number, g: number, b: number): number {
  const cr = Math.round(clampNumber(r, 0, 255));
  const cg = Math.round(clampNumber(g, 0, 255));
  const cb = Math.round(clampNumber(b, 0, 255));
  return (cr << 16) | (cg << 8) | cb;
}

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Computes combined smooth day/night lighting + weather atmospheric modulation.
 */
export function computeLightingState(env: EnvironmentSettings): ComputedLightingState {
  const minute = normalizeTimeMinutes(env.currentTimeMinutes);
  const period = getTimePeriod(minute);

  let prev = KEYFRAMES[0]!;
  let next = KEYFRAMES[KEYFRAMES.length - 1]!;
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i]!;
    const b = KEYFRAMES[i + 1]!;
    if (minute >= a.minute && minute <= b.minute) {
      prev = a;
      next = b;
      break;
    }
  }

  const span = Math.max(1, next.minute - prev.minute);
  const t = smoothstep((minute - prev.minute) / span);

  let mult = lerpRgb(prev.multiply, next.multiply, t);
  let wash = lerpRgb(prev.wash, next.wash, t);
  let washAlpha = lerp(prev.washAlpha, next.washAlpha, t);
  let nightLightFactor = lerp(prev.nightLight, next.nightLight, t);
  let shadowAlpha = lerp(prev.shadowAlpha, next.shadowAlpha, t);
  const shadowOffsetX = lerp(prev.shadowOffsetX, next.shadowOffsetX, t);
  const shadowOffsetY = lerp(prev.shadowOffsetY, next.shadowOffsetY, t);

  // Manual lighting neutralizes diurnal hue shift while respecting brightness & weather
  if (env.lightingMode === 'manual') {
    mult = [255, 255, 255];
    wash = [255, 255, 255];
    washAlpha = 0;
  }

  const wIntensity = clampNumber(env.weatherIntensity, 0, 1);
  let fogAlpha = 0;
  let wetSheenAlpha = 0;

  if (env.weatherType === 'cloudy') {
    const factor = 0.25 + wIntensity * 0.35;
    mult = lerpRgb(mult, [mult[0] * 0.84, mult[1] * 0.88, mult[2] * 0.96], factor);
    shadowAlpha *= 1 - 0.5 * factor;
    fogAlpha = 0.05 * wIntensity;
  } else if (env.weatherType === 'rainy') {
    const factor = 0.35 + wIntensity * 0.45;
    mult = lerpRgb(mult, [mult[0] * 0.72, mult[1] * 0.78, mult[2] * 0.92], factor);
    wash = lerpRgb(wash, [52, 74, 108], 0.55);
    washAlpha = Math.max(washAlpha, 0.09 + wIntensity * 0.12);
    shadowAlpha *= 0.35;
    nightLightFactor = Math.max(nightLightFactor, period === 'night' ? 1 : 0.22 * wIntensity);
    wetSheenAlpha = 0.07 + wIntensity * 0.1;
    fogAlpha = 0.08 + wIntensity * 0.12;
  } else if (env.weatherType === 'foggy') {
    const density = clampNumber(env.fogDensity, 0.05, 1);
    mult = lerpRgb(mult, [mult[0] * 0.9, mult[1] * 0.92, mult[2] * 0.94], density * 0.5);
    wash = lerpRgb(wash, [202, 214, 224], 0.75);
    washAlpha = Math.max(washAlpha * 0.6, 0.08 + density * 0.16);
    shadowAlpha *= 1 - density * 0.65;
    fogAlpha = 0.16 + density * 0.36;
  } else if (env.weatherType === 'snowy') {
    const factor = 0.3 + wIntensity * 0.4;
    mult = lerpRgb(mult, [mult[0] * 0.9, mult[1] * 0.94, Math.min(255, mult[2] * 1.04)], factor);
    wash = lerpRgb(wash, [195, 218, 246], 0.6);
    washAlpha = Math.max(washAlpha * 0.7, 0.07 + wIntensity * 0.1);
    shadowAlpha *= 0.55;
    fogAlpha = 0.06 + wIntensity * 0.12;
  }

  // Apply user ambientBrightness cleanly while preventing pure blackcrush
  const brightness = clampNumber(env.ambientBrightness, 0.45, 1.35);
  mult = [
    clampNumber(mult[0] * brightness, 55, 255),
    clampNumber(mult[1] * brightness, 65, 255),
    clampNumber(mult[2] * brightness, 90, 255),
  ];
  if (brightness < 0.95) {
    washAlpha = Math.min(0.42, washAlpha + (0.95 - brightness) * 0.25);
  }

  return {
    period,
    multiplyColor: rgbToHex(mult[0], mult[1], mult[2]),
    washColor: rgbToHex(wash[0], wash[1], wash[2]),
    washAlpha,
    nightLightFactor: clampNumber(nightLightFactor, 0, 1),
    shadowAlpha: clampNumber(shadowAlpha, 0.04, 0.35),
    shadowOffsetX,
    shadowOffsetY,
    fogAlpha: clampNumber(fogAlpha, 0, 0.54),
    wetSheenAlpha: clampNumber(wetSheenAlpha, 0, 0.2),
  };
}

export type LivingWaterKind = 'waterfall' | 'river' | 'pond' | null;
export type LivingVegetationKind = 'tree' | 'bush' | 'flower' | 'cluster' | null;

export interface AssetLivingFeatures {
  hasChimney: boolean;
  hasLanternLight: boolean;
  hasLitWindows: boolean;
  waterKind: LivingWaterKind;
  vegetationKind: LivingVegetationKind;
}

const LIVING_FEATURES_CACHE = new Map<string, AssetLivingFeatures>();

/**
 * Classifies an asset's environmental behavior (chimney smoke, lights, water,
 * vegetation sway) purely from its catalog metadata without hardcoding every asset.
 */
export function classifyAssetLivingFeatures(
  asset: Pick<
    AssetDefinition,
    'id' | 'name' | 'category' | 'subcategory' | 'assetType' | 'description' | 'tags'
  >
): AssetLivingFeatures {
  const cached = LIVING_FEATURES_CACHE.get(asset.id);
  if (cached) return cached;

  const text = `${asset.id} ${asset.name} ${asset.description ?? ''} ${(asset.tags ?? []).join(' ')}`.toLowerCase();
  const tags = new Set((asset.tags ?? []).map((t) => t.toLowerCase()));

  const hasChimney =
    text.includes('chimney') ||
    text.includes('hearth') ||
    text.includes('fireplace') ||
    text.includes('blacksmith') ||
    text.includes('forge') ||
    tags.has('bakery') ||
    text.includes('bakery');

  const hasLanternLight =
    text.includes('lantern') ||
    text.includes('lamp') ||
    text.includes('torch') ||
    text.includes('streetlight') ||
    text.includes('lighthouse') ||
    text.includes('clock tower') ||
    text.includes('string lights') ||
    text.includes('bollard light');

  const isHabitableBuilding =
    asset.category === 'residential' ||
    asset.category === 'commercial' ||
    asset.category === 'public' ||
    asset.category === 'landmarks' ||
    tags.has('building') ||
    tags.has('farmhouse') ||
    tags.has('barn') ||
    tags.has('watermill');

  const hasLitWindows =
    isHabitableBuilding &&
    !text.includes('ruin') &&
    !text.includes('statue') &&
    !text.includes('obelisk') &&
    !text.includes('arch') &&
    !text.includes('fountain') &&
    !text.includes('bridge') &&
    !text.includes('gazebo');

  let waterKind: LivingWaterKind = null;
  if (text.includes('waterfall') || asset.subcategory === 'waterfalls') {
    waterKind = 'waterfall';
  } else if (
    asset.subcategory === 'rivers' ||
    text.includes('stream') ||
    text.includes('rapids') ||
    text.includes('watermill')
  ) {
    waterKind = 'river';
  } else if (
    asset.category === 'water' ||
    text.includes('fountain') ||
    text.includes('pond') ||
    text.includes('lake') ||
    text.includes('pool')
  ) {
    waterKind = 'pond';
  }

  let vegetationKind: LivingVegetationKind = null;
  if (
    asset.assetType === 'cluster' &&
    (asset.category === 'nature' ||
      asset.category === 'jungle' ||
      asset.category === 'environments')
  ) {
    vegetationKind = 'cluster';
  } else if (asset.subcategory === 'trees' || tags.has('tree') || tags.has('palm') || tags.has('bamboo')) {
    vegetationKind = 'tree';
  } else if (
    asset.subcategory === 'flowers' ||
    tags.has('flower') ||
    tags.has('flowers') ||
    tags.has('wildflower') ||
    text.includes('flower bed')
  ) {
    vegetationKind = 'flower';
  } else if (
    asset.subcategory === 'bushes_plants' ||
    tags.has('bush') ||
    tags.has('shrub') ||
    tags.has('fern') ||
    tags.has('crops') ||
    text.includes('crop field') ||
    text.includes('orchard')
  ) {
    vegetationKind = 'bush';
  }

  const result: AssetLivingFeatures = {
    hasChimney,
    hasLanternLight,
    hasLitWindows,
    waterKind,
    vegetationKind,
  };
  LIVING_FEATURES_CACHE.set(asset.id, result);
  return result;
}
