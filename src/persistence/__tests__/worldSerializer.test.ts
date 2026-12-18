import { describe, expect, it } from 'vitest';
import { ASSET_MAP } from '../../data/assetCatalog';
import {
  createInitialWorld,
  getTerrainAt,
  getTerrainTileAt,
  paintTerrainBrush,
} from '../../engine/worldModel';
import {
  buildExportFilename,
  deserializeWorld,
  exportWorldToJson,
  parseImportedWorldJson,
  serializeWorld,
  WORLD_SCHEMA_VERSION,
} from '../worldSerializer';

describe('worldSerializer', () => {
  it('repairs grass patches the old terrain eraser left in uniform-grass worlds on load', () => {
    const world = createInitialWorld();
    for (const chunk of Object.values(world.chunks)) for (const t of chunk.tiles) t.grassVariant = 'fresh';
    // Old eraser: painted dirt, then erased back to auto-varied grass (the visible "marks")
    let marked = paintTerrainBrush(world, 20, 20, 5, 'dirt').world;
    marked = paintTerrainBrush(marked, 20, 20, 5, 'grass', { grassVariationMode: 'auto' }).world;
    // A variant painted on purpose with the manual grass brush must survive
    marked = paintTerrainBrush(marked, 40, 40, 1, 'grass', { grassVariationMode: 'manual', grassVariant: 'mossy' }).world;
    const before = new Set<string | undefined>();
    for (let gx = 18; gx <= 22; gx++) for (let gy = 18; gy <= 22; gy++) before.add(getTerrainTileAt(marked, gx, gy)!.grassVariant);
    expect(before.size).toBeGreaterThan(1);

    const loaded = deserializeWorld(serializeWorld(marked), ASSET_MAP);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    for (let gx = 18; gx <= 22; gx++)
      for (let gy = 18; gy <= 22; gy++) expect(getTerrainTileAt(loaded.world, gx, gy)!.grassVariant).toBe('fresh');
    expect(getTerrainTileAt(loaded.world, 40, 40)!.grassVariant).toBe('mossy');
  });

  it('leaves auto-varied grass untouched on load', () => {
    const world = createInitialWorld();
    const loaded = deserializeWorld(serializeWorld(world), ASSET_MAP);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const variants = (w: typeof world) =>
      Object.values(w.chunks).flatMap((c) => c.tiles.map((t) => t.grassVariant));
    expect(variants(loaded.world)).toEqual(variants(world));
  });

  it('serializes and deserializes a world with terrain, transitions, and grid/free buildings accurately', () => {
    let world = createInitialWorld('Sakura Valley');
    world.id = 'world_sakura';

    // Paint multiple terrain types across chunk boundary
    world = paintTerrainBrush(world, 31, 10, 2, 'sand').world;
    world = paintTerrainBrush(world, 5, 5, 3, 'stone').world;
    world = paintTerrainBrush(world, 12, 12, 1, 'dirt').world;

    // Place grid and free buildings
    world = {
      ...world,
      objects: [
        {
          id: 'obj_1',
          assetId: 'house_001',
          position: { gx: 15, gy: 15 },
          placementMode: 'grid',
          rotation: 90,
          createdAt: 1700000000000,
        },
        {
          id: 'obj_2',
          assetId: 'house_003',
          position: { gx: 22, gy: 24, offsetX: 0.35, offsetY: -0.2 },
          placementMode: 'free',
          rotation: 180,
          createdAt: 1700000005000,
        },
      ],
    };

    const serialized = serializeWorld(world);
    expect(serialized.schemaVersion).toBe(WORLD_SCHEMA_VERSION);
    expect(serialized.chunks).toHaveLength(4);
    expect(serialized.objects).toHaveLength(2);
    expect(serialized.objects[1]?.footprint).toEqual({ width: 4, height: 3 });

    const deserialized = deserializeWorld(serialized, ASSET_MAP);
    expect(deserialized.ok).toBe(true);
    if (!deserialized.ok) return;

    const restored = deserialized.world;
    expect(restored.id).toBe('world_sakura');
    expect(restored.name).toBe('Sakura Valley');
    expect(getTerrainAt(restored, 31, 10)).toBe('sand');
    expect(getTerrainAt(restored, 32, 10)).toBe('sand');
    expect(getTerrainAt(restored, 5, 5)).toBe('stone');
    expect(getTerrainAt(restored, 12, 12)).toBe('dirt');
    expect(getTerrainTileAt(restored, 12, 12)?.transitions).toBeDefined();

    expect(restored.objects).toHaveLength(2);
    expect(restored.objects[0]).toMatchObject({
      id: 'obj_1',
      assetId: 'house_001',
      rotation: 90,
      placementMode: 'grid',
      position: { gx: 15, gy: 15 },
    });
    expect(restored.objects[1]).toMatchObject({
      id: 'obj_2',
      assetId: 'house_003',
      rotation: 180,
      placementMode: 'free',
      position: { gx: 22, gy: 24, offsetX: 0.35, offsetY: -0.2 },
    });
  });

  it('exports formatted JSON with metadata, schemaVersion, timestamp, and clean filename', () => {
    const world = createInitialWorld('My First Village!');
    const { json, filename } = exportWorldToJson(world);

    expect(filename).toBe('my-first-village-world.json');
    expect(buildExportFilename('   ')).toBe('world-world.json');

    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed.schemaVersion).toBe(WORLD_SCHEMA_VERSION);
    expect(typeof parsed.exportedAt).toBe('string');
    expect(parsed.metadata).toMatchObject({
      app: 'Isometric World Builder',
      tileCount: 4096,
      objectCount: 0,
    });

    const imported = parseImportedWorldJson(json);
    expect(imported.ok).toBe(true);
  });

  it('rejects malformed JSON and invalid structures without throwing', () => {
    const badSyntax = parseImportedWorldJson('{ not valid json');
    expect(badSyntax).toMatchObject({ ok: false, code: 'invalid_json' });

    const notObject = deserializeWorld(['bad']);
    expect(notObject).toMatchObject({ ok: false, code: 'invalid_structure' });

    const missingChunks = deserializeWorld({
      schemaVersion: WORLD_SCHEMA_VERSION,
      id: 'w1',
      name: 'Broken',
      config: { tileWidth: 64, tileHeight: 32, chunkSize: 32, chunksX: 2, chunksY: 2 },
      chunks: [],
      objects: [],
    });
    expect(missingChunks).toMatchObject({ ok: false, code: 'invalid_structure' });
  });

  it('rejects incompatible schema versions cleanly', () => {
    const world = createInitialWorld();
    const exported = serializeWorld(world);
    const futureSchema = { ...exported, schemaVersion: 99 };

    const res = deserializeWorld(futureSchema);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('unsupported_schema');
      expect(res.error).toContain('99');
    }
  });

  it('rejects invalid terrain types and invalid or out-of-bounds objects', () => {
    const world = createInitialWorld();

    // Invalid terrain type
    const badTerrain = serializeWorld(world);
    (badTerrain.chunks[0]!.tiles[0] as unknown as { type: string }).type = 'lava';
    expect(deserializeWorld(badTerrain)).toMatchObject({
      ok: false,
      code: 'invalid_terrain',
    });

    // Unknown assetId
    const badAsset = serializeWorld(world);
    badAsset.objects.push({
      id: 'bad_1',
      assetId: 'castle_999',
      position: { gx: 10, gy: 10 },
      placementMode: 'grid',
      rotation: 0,
      footprint: { width: 2, height: 2 },
      createdAt: 1,
    });
    expect(deserializeWorld(badAsset)).toMatchObject({
      ok: false,
      code: 'invalid_object',
    });

    // Out-of-bounds building
    const oobObject = serializeWorld(world);
    oobObject.objects.push({
      id: 'oob_1',
      assetId: 'house_002', // 3x3 at (63, 63) overflows 64x64
      position: { gx: 63, gy: 63 },
      placementMode: 'grid',
      rotation: 0,
      footprint: { width: 3, height: 3 },
      createdAt: 1,
    });
    expect(deserializeWorld(oobObject)).toMatchObject({
      ok: false,
      code: 'invalid_object',
    });
  });

  it('migrates legacy schemaVersion 1 worlds safely and preserves v2 grass/stone-step variations', () => {
    const world = createInitialWorld('Legacy Village');
    const serialized = serializeWorld(world);

    // Simulate legacy schemaVersion 1 payload missing grassVariant / stoneStep / seed / variationSettings
    const legacyPayload = {
      ...serialized,
      schemaVersion: 1,
      seed: undefined,
      variationSettings: undefined,
      chunks: serialized.chunks.map((c) => ({
        ...c,
        tiles: c.tiles.map((t) => ({
          type: t.type,
          variation: t.variation,
          gx: t.gx,
          gy: t.gy,
        })),
      })),
    };

    const migrated = deserializeWorld(legacyPayload, ASSET_MAP);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(getTerrainTileAt(migrated.world, 0, 0)?.grassVariant).toBe('fresh');
    expect(migrated.world.variationSettings?.grassMode).toBe('auto');

    // Now test full v2 round-trip with manual grass variant, stone steps, and variationSettings
    let enhanced = createInitialWorld('Garden Path');
    enhanced.variationSettings = {
      grassMode: 'manual',
      grassVariant: 'mossy',
      stoneStepMode: 'manual',
      stoneStepVariant: 'curved_path',
    };
    enhanced = paintTerrainBrush(enhanced, 6, 6, 1, 'grass', {
      paintStoneSteps: true,
      grassVariationMode: 'manual',
      grassVariant: 'flowering',
      stoneStepMode: 'manual',
      stoneStepVariant: 'curved_path',
    }).world;

    const { json } = exportWorldToJson(enhanced);
    const reimported = parseImportedWorldJson(json, ASSET_MAP);
    expect(reimported.ok).toBe(true);
    if (!reimported.ok) return;

    const tile = getTerrainTileAt(reimported.world, 6, 6);
    expect(tile?.type).toBe('grass');
    expect(tile?.grassVariant).toBe('flowering');
    expect(tile?.stoneStep).toBe('curved_path');
    expect(tile?.stoneStepMode).toBe('manual');
    expect(reimported.world.variationSettings).toEqual({
      grassMode: 'manual',
      grassVariant: 'mossy',
      stoneStepMode: 'manual',
      stoneStepVariant: 'curved_path',
    });
  });
});
