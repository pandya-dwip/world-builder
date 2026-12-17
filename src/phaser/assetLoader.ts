import Phaser from 'phaser';
import { detectAssetFormat } from '../data/assetCatalog';
import type { AssetDefinition } from '../types/world';

export { detectAssetFormat };

/**
 * Queues an asset texture into Phaser's loader supporting SVG, PNG, and WebP while
 * caching already-loaded textures and loading 2x SVGs when `renderScale === 0.5`.
 */
export function queueAssetTextureLoad(
  scene: Phaser.Scene,
  asset: AssetDefinition
): boolean {
  if (scene.textures.exists(asset.id)) {
    return false;
  }

  const format = detectAssetFormat(asset);
  if (format === 'png' || format === 'webp') {
    scene.load.image(asset.id, asset.image);
    return true;
  }

  const loadMultiplier = asset.renderScale === 0.5 ? 2 : 1;
  scene.load.svg(asset.id, asset.image, {
    width: Math.round(asset.spriteSize.width * loadMultiplier),
    height: Math.round(asset.spriteSize.height * loadMultiplier),
  });
  return true;
}

/**
 * Applies smooth linear texture filtering to loaded asset textures so raster
 * and 2x-rasterized SVG sprites scale cleanly without distortion.
 */
export function applyCrispAssetTextureFilter(
  scene: Phaser.Scene,
  textureKey: string
): void {
  if (!scene.textures.exists(textureKey)) return;
  const tex = scene.textures.get(textureKey);
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
}
