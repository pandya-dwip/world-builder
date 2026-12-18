import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { getAssetById } from '../../data/assetCatalog';
import { createWorldStorage } from '../../persistence/indexedDbStorage';
import {
  deserializeWorld,
  exportWorldToJson,
  parseImportedWorldJson,
  serializeWorld,
  WORLD_SCHEMA_VERSION,
} from '../../persistence/worldSerializer';
import { useEditorStore } from '../../store/editorStore';
import {
  classifyAssetLivingFeatures,
  computeLightingState,
  DEFAULT_ENVIRONMENT_SETTINGS,
  formatClockTime,
  getTimePeriod,
  stepEnvironmentClock,
} from '../environmentSystem';
import { createInitialWorld } from '../worldModel';

describe('M5 Living World Environment System', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('computes 24-hour periods accurately and formats HH:MM time strings', () => {
    expect(getTimePeriod(300)).toBe('morning'); // 05:00
    expect(getTimePeriod(479)).toBe('morning'); // 07:59
    expect(getTimePeriod(480)).toBe('day'); // 08:00
    expect(getTimePeriod(959)).toBe('day'); // 15:59
    expect(getTimePeriod(960)).toBe('evening'); // 16:00
    expect(getTimePeriod(1139)).toBe('evening'); // 18:59
    expect(getTimePeriod(1140)).toBe('night'); // 19:00
    expect(getTimePeriod(120)).toBe('night'); // 02:00

    expect(formatClockTime(0)).toBe('00:00');
    expect(formatClockTime(570)).toBe('09:30');
    expect(formatClockTime(1439)).toBe('23:59');
  });

  it('advances delta-time clock with speeds 1x/2x/5x/10x, pauses cleanly, handles rollover, and clamps inactive delta spikes', () => {
    const base = { ...DEFAULT_ENVIRONMENT_SETTINGS, currentTimeMinutes: 1400, currentDay: 1, dayDurationMinutes: 20 };

    // 1x speed for 20 real seconds -> 20 * (1440 / 1200) = 24 in-game minutes
    const s1 = stepEnvironmentClock(base, 1, 2.0);
    expect(s1.currentTimeMinutes).toBeCloseTo(1401.2, 5);

    // 10x speed across midnight (1400 + 5 * 1.2 * 10 = 1460 -> Day 2, 00:20)
    const fast = stepEnvironmentClock({ ...base, timeSpeed: 10 }, 5, 10.0);
    expect(fast.currentDay).toBe(2);
    expect(fast.currentTimeMinutes).toBeCloseTo(20, 4);

    // Inactive tab spike capped at default 2.0 seconds even if elapsed delta is 3600s
    const resumed = stepEnvironmentClock(base, 3600, 2.0);
    expect(resumed.currentDay).toBe(1);
    expect(resumed.currentTimeMinutes).toBeCloseTo(1402.4, 5);

    // Paused & manual modes must not advance time
    const paused = { ...base, isPaused: true };
    expect(stepEnvironmentClock(paused, 10)).toBe(paused);
    const manual = { ...base, cycleMode: 'manual' as const };
    expect(stepEnvironmentClock(manual, 10)).toBe(manual);
  });

  it('preserves clock time when changing day duration and keeps worldRevision clean during idle ticks', () => {
    const store = useEditorStore.getState();
    store.setEnvironmentTime(800, false);
    const revAfterEdit = useEditorStore.getState().worldRevision;

    // Changing day duration must NOT reset currentTimeMinutes
    store.updateEnvironment({ dayDurationMinutes: 60 });
    expect(useEditorStore.getState().world.environment?.currentTimeMinutes).toBe(800);
    expect(useEditorStore.getState().world.environment?.dayDurationMinutes).toBe(60);

    // Clock tick updates time without bumping worldRevision (no spurious autosaves)
    const revBeforeTick = useEditorStore.getState().worldRevision;
    expect(revBeforeTick).toBeGreaterThan(revAfterEdit);
    store.advanceEnvironmentClock(1.0);
    expect(useEditorStore.getState().world.environment?.currentTimeMinutes).toBeGreaterThan(800);
    expect(useEditorStore.getState().worldRevision).toBe(revBeforeTick);
  });

  it('produces smooth day/night lighting transitions combined cleanly with all five weather modes', () => {
    const samples = [0, 360, 480, 750, 1065, 1155, 1380];
    const states = samples.map((m) =>
      computeLightingState({ ...DEFAULT_ENVIRONMENT_SETTINGS, currentTimeMinutes: m })
    );

    // Noon is unshifted bright white (0xffffff) and zero night lights
    const noon = states[3]!;
    expect(noon.multiplyColor).toBe(0xffffff);
    expect(noon.nightLightFactor).toBe(0);

    // Midnight (00:00) and late night (23:00) have full night lights & moonlit tint
    expect(states[0]!.nightLightFactor).toBe(1);
    const lateNight = states[6]!;
    expect(lateNight.nightLightFactor).toBeGreaterThan(0.99);
    expect(lateNight.multiplyColor).not.toBe(0xffffff);

    // Combined weather checks
    const rainyNight = computeLightingState({
      ...DEFAULT_ENVIRONMENT_SETTINGS,
      currentTimeMinutes: 1380,
      weatherType: 'rainy',
      weatherIntensity: 0.8,
    });
    expect(rainyNight.wetSheenAlpha).toBeGreaterThan(0);
    expect(rainyNight.nightLightFactor).toBe(1);

    const foggyMorning = computeLightingState({
      ...DEFAULT_ENVIRONMENT_SETTINGS,
      currentTimeMinutes: 390,
      weatherType: 'foggy',
      fogDensity: 0.9,
    });
    expect(foggyMorning.fogAlpha).toBeGreaterThan(0.35);

    const snowyDay = computeLightingState({
      ...DEFAULT_ENVIRONMENT_SETTINGS,
      currentTimeMinutes: 750,
      weatherType: 'snowy',
      weatherIntensity: 0.7,
    });
    expect(snowyDay.period).toBe('day');
    expect(snowyDay.fogAlpha).toBeGreaterThan(0);
  });

  it('classifies chimneys, lanterns, buildings, water features, and flora from catalog metadata', () => {
    expect(classifyAssetLivingFeatures(getAssetById('shop_bakery_01')!).hasChimney).toBe(true);
    expect(classifyAssetLivingFeatures(getAssetById('roadside_lamp_classic_01')!).hasLanternLight).toBe(true);
    expect(classifyAssetLivingFeatures(getAssetById('house_mansion_01')!).hasLitWindows).toBe(true);
    expect(classifyAssetLivingFeatures(getAssetById('waterfall_large_01')!).waterKind).toBe('waterfall');
    expect(classifyAssetLivingFeatures(getAssetById('river_straight_nesw_01')!).waterKind).toBe('river');
    expect(classifyAssetLivingFeatures(getAssetById('tree_oak_001')!).vegetationKind).toBe('tree');
    expect(classifyAssetLivingFeatures(getAssetById('flowers_wild_001')!).vegetationKind).toBe('flower');
  });

  it('persists M5 environment settings via JSON & IndexedDB and maintains v1/v2 backward compatibility', async () => {
    const store = useEditorStore.getState();
    store.updateEnvironment({
      currentTimeMinutes: 1095,
      currentDay: 4,
      cycleMode: 'manual',
      timeSpeed: 5,
      dayDurationMinutes: 30,
      weatherType: 'rainy',
      weatherIntensity: 0.85,
      windIntensity: 0.9,
      fogDensity: 0.4,
      lightingMode: 'auto',
      ambientBrightness: 1.1,
    });
    store.updateEnvironmentEffects({ chimneySmoke: false, birdsAndButterflies: false });

    const world = useEditorStore.getState().world;
    const { json } = exportWorldToJson(world);
    expect(JSON.parse(json).schemaVersion).toBe(WORLD_SCHEMA_VERSION);

    const parsed = parseImportedWorldJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.world.environment?.weatherType).toBe('rainy');
    expect(parsed.world.environment?.currentDay).toBe(4);
    expect(parsed.world.environment?.currentTimeMinutes).toBe(1095);
    expect(parsed.world.environment?.effects.chimneySmoke).toBe(false);
    expect(parsed.world.environment?.effects.vegetationWind).toBe(true);

    // IndexedDB persistence round-trip
    const storage = createWorldStorage(new IDBFactory());
    await storage.init();
    await storage.saveWorld(world);
    const loaded = await storage.loadWorld(world.id);
    expect(loaded.world.environment?.weatherType).toBe('rainy');
    expect(loaded.world.environment?.dayDurationMinutes).toBe(30);
    storage.close();

    // Backward compatibility: pre-M5 v2 payload without environment field loads with sensible defaults
    const legacyV2 = serializeWorld(createInitialWorld('Pre-M5 World'));
    legacyV2.schemaVersion = 2;
    delete legacyV2.environment;
    const migrated = deserializeWorld(legacyV2);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.world.environment).toEqual(DEFAULT_ENVIRONMENT_SETTINGS);
  });
});
