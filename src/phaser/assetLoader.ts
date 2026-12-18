import Phaser from 'phaser';
import { detectAssetFormat } from '../data/assetCatalog';
import type { AssetDefinition } from '../types/world';

export { detectAssetFormat };

export function parseVariantTextureKey(textureKey: string): {
  assetId: string;
  suffix: string | null;
} {
  const sep = textureKey.lastIndexOf('__');
  if (sep === -1) {
    return { assetId: textureKey, suffix: null };
  }
  return {
    assetId: textureKey.slice(0, sep),
    suffix: textureKey.slice(sep + 2),
  };
}

export function resolveTextureUrlForKey(
  asset: AssetDefinition,
  textureKey: string
): string {
  const { suffix } = parseVariantTextureKey(textureKey);
  if (!suffix) return asset.image;
  if (suffix === 'markings' && asset.markingsOverlay) {
    return asset.markingsOverlay;
  }
  if (suffix === 'wet' && asset.weatherOverlays?.wet) {
    return asset.weatherOverlays.wet;
  }
  if (suffix === 'snow' && asset.weatherOverlays?.snow) {
    return asset.weatherOverlays.snow;
  }
  if (
    (suffix === 'NE' || suffix === 'SE' || suffix === 'SW' || suffix === 'NW') &&
    asset.directionTextures?.[suffix]
  ) {
    return asset.directionTextures[suffix] ?? asset.image;
  }
  return asset.image;
}

/**
 * Queues an asset texture (or directional / overlay variant key) into Phaser's loader
 * supporting PNG, WebP, SVG, and horizontal walking-cycle sprite sheets.
 */
export function queueAssetTextureLoad(
  scene: Phaser.Scene,
  asset: AssetDefinition,
  textureKey = asset.id
): boolean {
  if (scene.textures.exists(textureKey)) {
    return false;
  }

  const { suffix } = parseVariantTextureKey(textureKey);
  const url = resolveTextureUrlForKey(asset, textureKey);
  const isOverlayVariant = suffix === 'markings' || suffix === 'wet' || suffix === 'snow';

  if (asset.animation && asset.animation.frames > 1 && !isOverlayVariant) {
    scene.load.spritesheet(textureKey, url, {
      frameWidth: asset.animation.frameWidth,
      frameHeight: asset.animation.frameHeight,
    });
    return true;
  }

  const lower = url.toLowerCase();
  const format =
    lower.endsWith('.png')
      ? 'png'
      : lower.endsWith('.webp')
        ? 'webp'
        : lower.endsWith('.svg')
          ? 'svg'
          : detectAssetFormat(asset);

  if (format === 'png' || format === 'webp') {
    scene.load.image(textureKey, url);
    return true;
  }

  const loadMultiplier = asset.renderScale === 0.5 ? 2 : 1;
  scene.load.svg(textureKey, url, {
    width: Math.round(asset.spriteSize.width * loadMultiplier),
    height: Math.round(asset.spriteSize.height * loadMultiplier),
  });
  return true;
}

/**
 * Registers (if needed) and returns the walking-cycle animation key for a spritesheet texture.
 */
export function ensureWalkingAnimation(
  scene: Phaser.Scene,
  textureKey: string,
  asset: AssetDefinition
): string | null {
  if (!asset.animation || asset.animation.frames <= 1 || !scene.textures.exists(textureKey)) {
    return null;
  }
  const animKey = `walk:${textureKey}`;
  if (!scene.anims.exists(animKey)) {
    const tex = scene.textures.get(textureKey);
    const maxFrame = Math.max(0, Math.min(asset.animation.frames - 1, tex.frameTotal - 2));
    if (maxFrame <= 0) {
      return null;
    }
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(textureKey, {
        start: 0,
        end: maxFrame,
      }),
      frameRate: asset.animation.suggestedFps ?? 6,
      repeat: asset.animation.loop === false ? 0 : -1,
    });
  }
  return animKey;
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
