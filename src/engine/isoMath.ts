import type {
  AnchorMode,
  BuildingRotation,
  GridFootprint,
  GridPoint,
  ScreenPoint,
  WorldConfig,
  WorldPosition,
} from '../types/world';

export const DEFAULT_WORLD_CONFIG: WorldConfig = {
  tileWidth: 64,
  tileHeight: 32,
  chunkSize: 32,
  chunksX: 2,
  chunksY: 2,
};

/**
 * Converts isometric grid coordinates (gx, gy) into 2D world pixel coordinates.
 * Integer (gx, gy) corresponds to the center of tile (gx, gy).
 */
export function gridToWorld(
  gx: number,
  gy: number,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  const halfW = config.tileWidth / 2;
  const halfH = config.tileHeight / 2;
  return {
    x: (gx - gy) * halfW,
    y: (gx + gy) * halfH,
  };
}

/**
 * Converts 2D world pixel coordinates into continuous (fractional) isometric grid coordinates.
 */
export function worldToFractionalGrid(
  wx: number,
  wy: number,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): GridPoint {
  const halfW = config.tileWidth / 2;
  const halfH = config.tileHeight / 2;
  const nx = wx / halfW;
  const ny = wy / halfH;
  return {
    gx: (nx + ny) / 2,
    gy: (ny - nx) / 2,
  };
}

/**
 * Converts 2D world pixel coordinates into snapped integer grid coordinates.
 * Uses Math.floor(v + 0.5) so tile centers (integer gx, gy) own [-0.5, +0.5) diamond cells.
 */
export function worldToGrid(
  wx: number,
  wy: number,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): GridPoint {
  const fractional = worldToFractionalGrid(wx, wy, config);
  return {
    gx: normalizeZero(Math.floor(fractional.gx + 0.5)),
    gy: normalizeZero(Math.floor(fractional.gy + 0.5)),
  };
}

/**
 * Converts a WorldPosition (integer grid anchor + optional sub-tile offset) to world pixels.
 */
export function positionToWorld(
  position: WorldPosition,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  const gx = position.gx + (position.offsetX ?? 0);
  const gy = position.gy + (position.offsetY ?? 0);
  return gridToWorld(gx, gy, config);
}

/**
 * Converts a continuous grid point into a WorldPosition with integer anchor and sub-tile offset in [-0.5, 0.5).
 */
export function fractionalGridToFreePosition(gx: number, gy: number): WorldPosition {
  const anchorGx = normalizeZero(Math.floor(gx + 0.5));
  const anchorGy = normalizeZero(Math.floor(gy + 0.5));
  return {
    gx: anchorGx,
    gy: anchorGy,
    offsetX: gx - anchorGx,
    offsetY: gy - anchorGy,
  };
}

/**
 * Converts screen-space coordinates (relative to the canvas) to world-space coordinates
 * given the camera scroll, zoom, and viewport dimensions.
 */
export function screenToWorld(
  screenX: number,
  screenY: number,
  camera: { scrollX: number; scrollY: number; zoom: number; width: number; height: number }
): ScreenPoint {
  const cx = camera.width / 2;
  const cy = camera.height / 2;
  return {
    x: (screenX - cx) / camera.zoom + camera.scrollX + cx,
    y: (screenY - cy) / camera.zoom + camera.scrollY + cy,
  };
}

/**
 * Converts world-space coordinates into screen-space coordinates (relative to the canvas)
 * given the camera scroll, zoom, and viewport dimensions.
 */
export function worldToScreen(
  worldX: number,
  worldY: number,
  camera: { scrollX: number; scrollY: number; zoom: number; width: number; height: number }
): ScreenPoint {
  const cx = camera.width / 2;
  const cy = camera.height / 2;
  return {
    x: (worldX - camera.scrollX - cx) * camera.zoom + cx,
    y: (worldY - camera.scrollY - cy) * camera.zoom + cy,
  };
}

/**
 * Returns the effective footprint dimensions after applying 90-degree rotations.
 */
export function getRotatedFootprint(
  footprint: GridFootprint,
  rotation: BuildingRotation
): GridFootprint {
  if (rotation === 90 || rotation === 270) {
    return { width: footprint.height, height: footprint.width };
  }
  return { width: footprint.width, height: footprint.height };
}

/**
 * Computes the world pixel position for rendering a footprint sprite whose origin is (anchor.x, anchor.y).
 * The sprite's visual base aligns with the bottom-most diamond corner of the footprint so that
 * tall roofs extend upward while the ground footprint stays anchored cleanly.
 */
export function getFootprintGroundCenterWorld(
  position: WorldPosition,
  footprint: GridFootprint,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  const effectiveGx = position.gx + (position.offsetX ?? 0);
  const effectiveGy = position.gy + (position.offsetY ?? 0);
  return gridToWorld(
    effectiveGx + (footprint.width - 1) / 2,
    effectiveGy + (footprint.height - 1) / 2,
    config
  );
}

/**
 * Returns the bottom-most vertex of a footprint in world pixel coordinates.
 * This point is ideal as the vertical ground-anchor reference (sprite origin y ~ 0.9-1.0).
 */
export function getFootprintBottomCornerWorld(
  position: WorldPosition,
  footprint: GridFootprint,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  const effectiveGx = position.gx + (position.offsetX ?? 0);
  const effectiveGy = position.gy + (position.offsetY ?? 0);
  return gridToWorld(
    effectiveGx + footprint.width - 0.5,
    effectiveGy + footprint.height - 0.5,
    config
  );
}

/**
 * Returns the north (top-most) diamond corner `(u=0, v=0)` of a footprint in world pixel space.
 * Used by modular road tiles, ground plates, and road markings that anchor at their north corner.
 */
export function getFootprintNorthCornerWorld(
  position: WorldPosition,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  const effectiveGx = position.gx + (position.offsetX ?? 0);
  const effectiveGy = position.gy + (position.offsetY ?? 0);
  return gridToWorld(effectiveGx - 0.5, effectiveGy - 0.5, config);
}

/**
 * Resolves the world pixel anchor point for a sprite based on its `anchorMode`:
 * - `'north'`: north corner `(u=0, v=0)` of the isometric footprint diamond (roads, markings, plates)
 * - `'center'`: center of the isometric ground footprint diamond (nature, vehicles, pedestrians, props)
 * - `'bottom'`: bottom-most corner of the footprint diamond (used by buildings)
 */
export function getAssetAnchorWorld(
  position: WorldPosition,
  footprint: GridFootprint,
  anchorMode: AnchorMode = 'bottom',
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  if (anchorMode === 'north') {
    return getFootprintNorthCornerWorld(position, config);
  }
  if (anchorMode === 'center') {
    return getFootprintGroundCenterWorld(position, footprint, config);
  }
  return getFootprintBottomCornerWorld(position, footprint, config);
}

/**
 * Returns the 4 diamond corner points (Top, Right, Bottom, Left) of a footprint in world pixel space.
 */
export function getFootprintDiamondCorners(
  position: WorldPosition,
  footprint: GridFootprint,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] {
  const gx = position.gx + (position.offsetX ?? 0);
  const gy = position.gy + (position.offsetY ?? 0);
  const top = gridToWorld(gx - 0.5, gy - 0.5, config);
  const right = gridToWorld(gx + footprint.width - 0.5, gy - 0.5, config);
  const bottom = gridToWorld(gx + footprint.width - 0.5, gy + footprint.height - 0.5, config);
  const left = gridToWorld(gx - 0.5, gy + footprint.height - 0.5, config);
  return [top, right, bottom, left];
}

/**
 * Computes the axis-aligned bounding rectangle in world pixels that encloses the entire tile map.
 */
export function getWorldPixelBounds(
  config: WorldConfig
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
  const totalTilesX = config.chunksX * config.chunkSize;
  const totalTilesY = config.chunksY * config.chunkSize;

  const top = gridToWorld(-0.5, -0.5, config);
  const right = gridToWorld(totalTilesX - 0.5, -0.5, config);
  const bottom = gridToWorld(totalTilesX - 0.5, totalTilesY - 0.5, config);
  const left = gridToWorld(-0.5, totalTilesY - 0.5, config);

  const minX = left.x;
  const maxX = right.x;
  const minY = top.y;
  const maxY = bottom.y;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Returns the world center pixel coordinate of the entire map.
 */
export function getWorldCenterPixel(config: WorldConfig): ScreenPoint {
  const totalTilesX = config.chunksX * config.chunkSize;
  const totalTilesY = config.chunksY * config.chunkSize;
  return gridToWorld((totalTilesX - 1) / 2, (totalTilesY - 1) / 2, config);
}

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}
