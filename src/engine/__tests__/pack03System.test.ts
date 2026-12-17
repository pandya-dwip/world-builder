import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  ASSET_MAP,
  detectAssetFormat,
  getAssetById,
  getAssetsByCategory,
  getSubcategoriesForCategory,
} from '../../data/assetCatalog';
import { createWorldStorage } from '../../persistence/indexedDbStorage';
import { exportWorldToJson, parseImportedWorldJson } from '../../persistence/worldSerializer';
import { useEditorStore } from '../../store/editorStore';
import { computeDepthOrder } from '../depthSort';
import { createInitialWorld, validatePlacement } from '../worldModel';

describe('Nature_Asset_Pack_03 Architectural Expansion Integration', () => {
  beforeEach(() => {
    useEditorStore.getState().resetStoreForTesting();
  });

  it('integrates all 109 Pack 03 assets uniquely into Residential, Commercial, Decorations, and Environments', () => {
    const pack03 = ASSET_CATALOG.filter((a) => a.image.startsWith('/assets/nature-pack-03/'));
    expect(pack03).toHaveLength(109);
    expect(pack03.filter((a) => detectAssetFormat(a) === 'png')).toHaveLength(83);
    expect(pack03.filter((a) => detectAssetFormat(a) === 'svg')).toHaveLength(26);

    // Residential subcategories include Pack 03 Old-World, Traditional, Medieval, and Mansions & Estates
    const resSubs = getSubcategoriesForCategory('residential').map((s) => s.id);
    expect(resSubs).toContain('old_world');
    expect(resSubs).toContain('traditional');
    expect(resSubs).toContain('medieval');
    expect(resSubs).toContain('mansions_estates');

    expect(getAssetsByCategory('residential', '', 'all', 'medieval')).toHaveLength(18);
    expect(getAssetsByCategory('residential', '', 'all', 'old_world')).toHaveLength(18); // 5 Pack 02 + 13 Pack 03
    expect(getAssetsByCategory('residential', '', 'all', 'traditional')).toHaveLength(15); // 3 M1 + 5 Pack 02 + 7 Pack 03
    expect(getAssetsByCategory('residential', '', 'all', 'mansions_estates')).toHaveLength(19); // 2 Pack 02 + 12 Mansions + 5 Estates

    expect(getAssetsByCategory('commercial', '', 'all', 'traditional_shops')).toHaveLength(15);
    expect(getAssetsByCategory('decorations', '', 'all', 'architectural_details')).toHaveLength(31);
    expect(getAssetsByCategory('environments', '', 'all', 'residential_compositions')).toHaveLength(8);
  });

  it('exposes linear modular fence/wall metadata and validates 9x8 estate & composition footprints', () => {
    const stoneWall = getAssetById('wall_estate_stone_nwse_01')!;
    expect(stoneWall.assetType).toBe('modular');
    expect(stoneWall.connections?.type).toBe('linear');
    expect(stoneWall.connections?.axis).toBe('NW-SE');
    expect(stoneWall.rotatable).toBe(true);

    const countryEstate = getAssetById('res_comp_country_estate_greenery_01')!;
    expect(countryEstate.assetType).toBe('cluster');
    expect(countryEstate.footprint).toEqual({ width: 9, height: 8 });
    expect(countryEstate.renderScale).toBe(0.5);

    const world = createInitialWorld('Pack 03 Estate Check');
    expect(
      validatePlacement(world, countryEstate, { gx: 28, gy: 28 }, 0, 'grid', ASSET_MAP).valid
    ).toBe(true);
    expect(
      validatePlacement(world, countryEstate, { gx: 58, gy: 58 }, 0, 'grid', ASSET_MAP).reason
    ).toBe('out_of_bounds');
  });

  it('depth-sorts Pack 03 mansions, medieval towers, traditional shops, and details accurately and round-trips persistence', async () => {
    const store = useEditorStore.getState();

    const chateau = store.placeObject('mansion_chateau_01', { gx: 6, gy: 6 }, 0, 'grid');
    const blacksmith = store.placeObject('blacksmith_shop_old_01', { gx: 14, gy: 12 }, 0, 'grid');
    const fountain = store.placeObject('fountain_garden_classical_01', { gx: 10, gy: 14 }, 0, 'grid');
    const composition = store.placeObject('res_comp_european_village_street_01', { gx: 22, gy: 16 }, 0, 'grid');

    expect(chateau && blacksmith && fountain && composition).toBeTruthy();

    const objects = useEditorStore.getState().world.objects;
    const depth = computeDepthOrder(objects, ASSET_MAP, 6000, 10);
    expect(depth.get(chateau!.id)!).toBeLessThan(depth.get(fountain!.id)!);
    expect(depth.get(fountain!.id)!).toBeLessThan(depth.get(composition!.id)!);

    // JSON & IndexedDB persistence check
    const world = useEditorStore.getState().world;
    const { json } = exportWorldToJson(world);
    const parsed = parseImportedWorldJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.world.objects).toHaveLength(objects.length);

    const storage = createWorldStorage(new IDBFactory());
    await storage.init();
    await storage.saveWorld(world);
    const loaded = await storage.loadWorld(world.id);
    expect(loaded.world.objects).toHaveLength(objects.length);
    storage.close();
  });
});
