/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { ASSET_CATALOG, getAssetById } from '../../data/assetCatalog';
import type { BuildingRotation } from '../../types/world';
import { getAssetAnchorWorld, getRotatedFootprint, worldToFractionalGrid } from '../isoMath';

const SVG_SOURCES = import.meta.glob<string>('/public/assets/nature-pack-*/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

type Px = [number, number];

/** Left, front and right ground corners of the drawn walls, in source-artwork pixels. */
const WALL_CORNERS: [id: string, left: Px, front: Px, right: Px][] = [
  ['house_tudor_01', [26, 139], [102, 177], [170, 143]],
  ['shop_antique_01', [18, 145], [82, 177], [146, 145]],
  ['house_cottage_countryside_01', [27, 137], [140, 193], [224, 151]],
  ['mansion_chateau_01', [-12, 211], [242, 338], [378, 270]],
  ['mansion_english_country_01', [28, 189], [300, 325], [448, 251]],
  ['palace_residence_01', [20, 136], [452, 352], [548, 304]],
  ['castle_tower_square_01', [36, 177], [84, 201], [132, 177]],
  ['house_mansion_01', [12, 177], [288, 316], [436, 241]],
];

/** Left, front, right and back corners of baked-in ground slabs, in source-artwork pixels. */
const SLAB_CORNERS: [id: string, ...corners: Px[]][] = [
  ['lakeside_rocks_01', [7, 65], [120, 122], [233, 65], [120, 9]],
  ['fishing_platform_01', [9, 95], [130, 156], [249, 96], [128, 36]],
  ['island_small_01', [6, 117], [141, 184], [271, 119], [136, 52]],
];

/** Footprint-relative grid coords (0..width, 0..height) of artwork pixels, as WorldScene renders them. */
function artToFootprint(id: string, rotation: BuildingRotation, corners: Px[]) {
  const asset = getAssetById(id)!;
  const fp = getRotatedFootprint(asset.footprint, rotation);
  const anchor = getAssetAnchorWorld({ gx: 0, gy: 0 }, fp, asset.anchorMode);
  const mirror = rotation === 90 || rotation === 270 ? -1 : 1;
  const grid = corners.map(([px, py]) =>
    worldToFractionalGrid(
      anchor.x + mirror * (px - asset.anchor.x * asset.spriteSize.width) * asset.renderScale!,
      anchor.y + (py - asset.anchor.y * asset.spriteSize.height) * asset.renderScale!
    )
  );
  return { fp, gxs: grid.map((g) => g.gx + 0.5), gys: grid.map((g) => g.gy + 0.5) };
}

const ROTATIONS = [0, 90, 180, 270] as BuildingRotation[];

describe('Ground integration', () => {
  it('ships no SVG with a baked-in grass tile under its artwork', () => {
    expect(Object.keys(SVG_SOURCES).length).toBeGreaterThan(150);
    const bakedGrass =
      /<rect x="0" y="0" width="(64|128)" height="(64|128)" fill="#(8cb455|5f8f3e|93a463|8fba57|86b552|3f7f34)"/;
    const offenders = Object.keys(SVG_SOURCES).filter((path) => bakedGrass.test(SVG_SOURCES[path]!));
    expect(offenders).toEqual([]);
  });

  it('keeps the roadside plants drawn on path tiles', () => {
    const village = Object.entries(SVG_SOURCES).find(([p]) =>
      p.endsWith('path_village_straight_nesw_01.svg')
    )![1];
    expect(village.match(/<(circle|ellipse)/g)!.length).toBe(43);
  });

  it.each(WALL_CORNERS)('%s walls stay inside the footprint and span it along at least one axis', (id, ...corners) => {
    for (const rotation of ROTATIONS) {
      const { fp, gxs, gys } = artToFootprint(id, rotation, corners);
      const tol = 0.06;
      expect(Math.min(...gxs)).toBeGreaterThan(-tol);
      expect(Math.min(...gys)).toBeGreaterThan(-tol);
      expect(Math.max(...gxs)).toBeLessThan(fp.width + tol);
      expect(Math.max(...gys)).toBeLessThan(fp.height + tol);

      // At least one axis is completely covered (uniform scale, never stretched)
      const coverage = Math.max(
        (Math.max(...gxs) - Math.min(...gxs)) / fp.width,
        (Math.max(...gys) - Math.min(...gys)) / fp.height
      );
      expect(coverage).toBeGreaterThan(0.95);
    }
  });

  it.each(SLAB_CORNERS)('%s ground slab fills its footprint so neighbours meet without a gap', (id, ...corners) => {
    for (const rotation of ROTATIONS) {
      const { fp, gxs, gys } = artToFootprint(id, rotation, corners);
      for (const [lo, hi, size] of <[number, number, number][]>[
        [Math.min(...gxs), Math.max(...gxs), fp.width],
        [Math.min(...gys), Math.max(...gys), fp.height],
      ]) {
        expect(Math.abs(lo)).toBeLessThan(0.06);
        expect(Math.abs(hi - size)).toBeLessThan(0.06);
      }
    }
  });

  it('keeps every sprite origin on its artwork', () => {
    for (const { id, anchor } of ASSET_CATALOG) {
      expect(anchor.x > 0 && anchor.x < 1 && anchor.y > 0 && anchor.y < 1, id).toBe(true);
    }
  });
});
