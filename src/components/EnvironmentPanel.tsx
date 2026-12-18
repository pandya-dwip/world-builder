import React from 'react';
import {
  Cloud,
  CloudFog,
  CloudRain,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import {
  DAY_DURATION_PRESETS,
  DEFAULT_ENVIRONMENT_SETTINGS,
  formatClockTime,
  getTimePeriod,
  getTimePeriodLabel,
  TIME_SPEED_OPTIONS,
  WEATHER_DEFINITIONS,
} from '../engine/environmentSystem';
import { useEditorStore } from '../store/editorStore';
import type { WeatherType } from '../types/world';

const WEATHER_ORDER: WeatherType[] = ['sunny', 'cloudy', 'rainy', 'foggy', 'snowy'];

const WEATHER_ICONS: Record<WeatherType, React.ComponentType<{ className?: string }>> = {
  sunny: Sun,
  cloudy: Cloud,
  rainy: CloudRain,
  foggy: CloudFog,
  snowy: Snowflake,
};

const TIME_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: '06:30 Dawn', minutes: 390 },
  { label: '12:30 Noon', minutes: 750 },
  { label: '17:45 Golden', minutes: 1065 },
  { label: '23:00 Night', minutes: 1380 },
];

export const EnvironmentPanel: React.FC = () => {
  const env = useEditorStore((s) => s.world.environment ?? DEFAULT_ENVIRONMENT_SETTINGS);
  const updateEnvironment = useEditorStore((s) => s.updateEnvironment);
  const updateEnvironmentEffects = useEditorStore((s) => s.updateEnvironmentEffects);
  const setEnvironmentTime = useEditorStore((s) => s.setEnvironmentTime);
  const clearWeather = useEditorStore((s) => s.clearWeather);

  const period = getTimePeriod(env.currentTimeMinutes);
  const PeriodIcon =
    period === 'morning'
      ? Sunrise
      : period === 'day'
        ? Sun
        : period === 'evening'
          ? Sunset
          : Moon;

  return (
    <div
      data-testid="environment-panel"
      className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-slate-200"
    >
      {/* A. Time & Cycle */}
      <section className="space-y-2.5 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PeriodIcon className="h-4 w-4 text-amber-300" />
            <div>
              <div
                data-testid="env-clock-display"
                className="font-mono text-sm font-semibold tabular-nums text-slate-100"
              >
                {formatClockTime(env.currentTimeMinutes)}
              </div>
              <div className="text-[10.5px] text-slate-400">
                Day {env.currentDay} • {getTimePeriodLabel(period)}
              </div>
            </div>
          </div>

          {/* Automatic vs Manual */}
          <div className="flex rounded-md border border-[#262e36] bg-[#161b20] p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => updateEnvironment({ cycleMode: 'auto' })}
              data-testid="env-mode-auto"
              className={`rounded px-2 py-1 font-medium transition ${
                env.cycleMode === 'auto'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              onClick={() => updateEnvironment({ cycleMode: 'manual' })}
              data-testid="env-mode-manual"
              className={`rounded px-2 py-1 font-medium transition ${
                env.cycleMode === 'manual'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Manual
            </button>
          </div>
        </div>

        {/* 24-hour Slider */}
        <div>
          <input
            type="range"
            min={0}
            max={1439}
            step={5}
            value={Math.floor(env.currentTimeMinutes)}
            aria-label="In-game time of day"
            data-testid="env-time-slider"
            onChange={(e) => setEnvironmentTime(Number(e.target.value), true)}
            className="w-full accent-amber-400"
          />
          <div className="mt-1 grid grid-cols-4 gap-1">
            {TIME_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setEnvironmentTime(p.minutes, true)}
                className="rounded border border-[#252d35] bg-[#171c21] px-1 py-1 text-[10px] font-medium text-slate-300 transition hover:bg-[#1f262e] hover:text-white"
              >
                {p.label.split(' ')[1]}
              </button>
            ))}
          </div>
        </div>

        {/* Pause & Speed */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => updateEnvironment({ isPaused: !env.isPaused })}
            data-testid="env-play-pause"
            aria-label={env.isPaused ? 'Resume day cycle' : 'Pause day cycle'}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              env.isPaused
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-[#262e36] bg-[#171c21] text-slate-200 hover:bg-[#20272f]'
            }`}
          >
            {env.isPaused ? (
              <>
                <Play className="h-3 w-3" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" />
                <span>Pause</span>
              </>
            )}
          </button>

          <div className="flex flex-1 items-center justify-end gap-1">
            {TIME_SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => updateEnvironment({ timeSpeed: spd, cycleMode: 'auto', isPaused: false })}
                data-testid={`env-speed-${spd}x`}
                className={`rounded border px-1.5 py-1 text-[10.5px] font-semibold tabular-nums transition ${
                  env.timeSpeed === spd && !env.isPaused && env.cycleMode === 'auto'
                    ? 'border-emerald-500/45 bg-emerald-500/20 text-emerald-300'
                    : 'border-[#262e36] bg-[#171c21] text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>

        {/* Day Duration */}
        <div className="border-t border-[#1e242b] pt-2">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Day Length (real min)</span>
            <span className="font-semibold tabular-nums text-slate-200">
              {env.dayDurationMinutes}m
            </span>
          </div>
          <div className="flex items-center gap-1">
            {DAY_DURATION_PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => updateEnvironment({ dayDurationMinutes: mins })}
                className={`flex-1 rounded border py-1 text-[10.5px] font-medium tabular-nums transition ${
                  env.dayDurationMinutes === mins
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#262e36] bg-[#171c21] text-slate-400 hover:text-slate-200'
                }`}
              >
                {mins}m
              </button>
            ))}
            <input
              type="number"
              min={1}
              max={240}
              value={env.dayDurationMinutes}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1) {
                  updateEnvironment({ dayDurationMinutes: v });
                }
              }}
              aria-label="Custom day duration in minutes"
              title="Custom minutes per 24h day (1-240)"
              className="w-12 rounded border border-[#262e36] bg-[#161b20] px-1.5 py-1 text-center text-[10.5px] tabular-nums text-slate-200 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* B. Weather */}
      <section className="space-y-2.5 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Weather
          </span>
          {env.weatherType !== 'sunny' && (
            <button
              type="button"
              onClick={clearWeather}
              data-testid="env-clear-weather"
              className="inline-flex items-center gap-1 rounded border border-[#283038] bg-[#171c21] px-2 py-0.5 text-[10.5px] font-medium text-slate-300 hover:bg-[#20272e]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {WEATHER_ORDER.map((type) => {
            const Icon = WEATHER_ICONS[type];
            const active = env.weatherType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => updateEnvironment({ weatherType: type })}
                data-testid={`env-weather-${type}`}
                title={WEATHER_DEFINITIONS[type].description}
                className={`flex items-center justify-center gap-1 rounded-md border py-1.5 text-[11px] font-medium transition ${
                  active
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                    : 'border-[#252d35] bg-[#171c21] text-slate-300 hover:bg-[#1f262e]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{WEATHER_DEFINITIONS[type].label}</span>
              </button>
            );
          })}
        </div>

        {env.weatherType !== 'sunny' && env.weatherType !== 'foggy' && (
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Weather Intensity</span>
              <span className="font-semibold tabular-nums text-slate-200">
                {Math.round(env.weatherIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={env.weatherIntensity}
              onChange={(e) => updateEnvironment({ weatherIntensity: Number(e.target.value) })}
              aria-label="Weather intensity"
              className="w-full accent-sky-400"
            />
          </div>
        )}

        {(env.weatherType === 'foggy' || env.weatherType === 'rainy') && (
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Fog Density</span>
              <span className="font-semibold tabular-nums text-slate-200">
                {Math.round(env.fogDensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={env.fogDensity}
              onChange={(e) => updateEnvironment({ fogDensity: Number(e.target.value) })}
              aria-label="Fog density"
              className="w-full accent-slate-300"
            />
          </div>
        )}
      </section>

      {/* C. Lighting */}
      <section className="space-y-2.5 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Lighting
          </span>
          <div className="flex rounded-md border border-[#262e36] bg-[#161b20] p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => updateEnvironment({ lightingMode: 'auto' })}
              className={`rounded px-2 py-0.5 font-medium transition ${
                env.lightingMode === 'auto'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              onClick={() => updateEnvironment({ lightingMode: 'manual' })}
              className={`rounded px-2 py-0.5 font-medium transition ${
                env.lightingMode === 'manual'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Manual
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Ambient Brightness</span>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold tabular-nums text-slate-200">
                {Math.round(env.ambientBrightness * 100)}%
              </span>
              {env.ambientBrightness !== 1 && (
                <button
                  type="button"
                  onClick={() => updateEnvironment({ ambientBrightness: 1 })}
                  title="Reset brightness to 100%"
                  className="text-[10px] text-emerald-400 hover:text-emerald-300"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.35}
            step={0.05}
            value={env.ambientBrightness}
            onChange={(e) => updateEnvironment({ ambientBrightness: Number(e.target.value) })}
            aria-label="Ambient brightness"
            className="w-full accent-amber-400"
          />
        </div>
      </section>

      {/* D. Environmental Effects */}
      <section className="space-y-2.5 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>Effects</span>
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-200">
            <span>All</span>
            <input
              type="checkbox"
              checked={env.effects.enabled}
              onChange={(e) => updateEnvironmentEffects({ enabled: e.target.checked })}
              data-testid="env-effects-master"
              className="h-3.5 w-3.5 accent-emerald-500"
            />
          </label>
        </div>

        {/* Wind Intensity */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Wind className="h-3 w-3" />
              Wind Strength
            </span>
            <span className="font-semibold tabular-nums text-slate-200">
              {Math.round(env.windIntensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={env.windIntensity}
            disabled={!env.effects.enabled}
            onChange={(e) => updateEnvironment({ windIntensity: Number(e.target.value) })}
            aria-label="Wind strength"
            className="w-full accent-emerald-500 disabled:opacity-40"
          />
        </div>

        <div className="space-y-1.5 border-t border-[#1e242b] pt-2 text-xs">
          {(
            [
              ['vegetationWind', 'Vegetation Sway'],
              ['waterAnimation', 'Water & Waterfall Mist'],
              ['chimneySmoke', 'Chimney & Hearth Smoke'],
              ['birdsAndButterflies', 'Birds & Butterflies'],
              ['nightLights', 'Night Lanterns & Windows'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className={`flex cursor-pointer items-center justify-between ${
                env.effects.enabled ? 'text-slate-300' : 'opacity-45'
              }`}
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={env.effects[key]}
                disabled={!env.effects.enabled}
                onChange={(e) => updateEnvironmentEffects({ [key]: e.target.checked })}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
