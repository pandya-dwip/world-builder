import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORLD_CONFIG,
  fractionalGridToFreePosition,
  getFootprintBottomCornerWorld,
  getRotatedFootprint,
  getWorldPixelBounds,
  gridToWorld,
  positionToWorld,
  screenToWorld,
  worldToFractionalGrid,
  worldToGrid,
  worldToScreen,
} from '../isoMath';

describe('isoMath', () => {
  it('converts isometric grid coordinates to world pixel coordinates accurately', () => {
    expect(gridToWorld(0, 0)).toEqual({ x: 0, y: 0 });
    expect(gridToWorld(1, 0)).toEqual({ x: 32, y: 16 });
    expect(gridToWorld(0, 1)).toEqual({ x: -32, y: 16 });
    expect(gridToWorld(2, 2)).toEqual({ x: 0, y: 64 });
    expect(gridToWorld(5, 2)).toEqual({ x: 96, y: 112 });
  });

  it('converts world pixel coordinates back to integer isometric grid tiles', () => {
    expect(worldToGrid(0, 0)).toEqual({ gx: 0, gy: 0 });
    expect(worldToGrid(32, 16)).toEqual({ gx: 1, gy: 0 });
    expect(worldToGrid(-32, 16)).toEqual({ gx: 0, gy: 1 });
    // Points inside tile (1, 0) diamond near center
    expect(worldToGrid(38, 17)).toEqual({ gx: 1, gy: 0 });
    expect(worldToGrid(26, 15)).toEqual({ gx: 1, gy: 0 });
  });

  it('maintains round-trip accuracy across the 64x64 world grid', () => {
    for (let gx = 0; gx < 64; gx += 7) {
      for (let gy = 0; gy < 64; gy += 5) {
        const world = gridToWorld(gx, gy);
        const back = worldToGrid(world.x, world.y);
        expect(back).toEqual({ gx, gy });
      }
    }
  });

  it('maintains fractional coordinate round-trip accuracy for free placement', () => {
    const samples = [
      { gx: 10.35, gy: 14.78 },
      { gx: 0.12, gy: 31.91 },
      { gx: 42.5, gy: 19.25 },
    ];

    for (const sample of samples) {
      const freePos = fractionalGridToFreePosition(sample.gx, sample.gy);
      expect(Math.abs(freePos.offsetX ?? 0)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(freePos.offsetY ?? 0)).toBeLessThanOrEqual(0.5);

      const worldPt = positionToWorld(freePos);
      const back = worldToFractionalGrid(worldPt.x, worldPt.y);
      expect(back.gx).toBeCloseTo(sample.gx, 6);
      expect(back.gy).toBeCloseTo(sample.gy, 6);
    }
  });

  it('converts between screen and world space accurately across zoom and scroll', () => {
    const camera = {
      scrollX: 180,
      scrollY: -95,
      zoom: 1.75,
      width: 1280,
      height: 720,
    };
    const originalWorld = { x: 412.5, y: 630.25 };
    const screen = worldToScreen(originalWorld.x, originalWorld.y, camera);
    const roundTrip = screenToWorld(screen.x, screen.y, camera);

    expect(roundTrip.x).toBeCloseTo(originalWorld.x, 6);
    expect(roundTrip.y).toBeCloseTo(originalWorld.y, 6);
  });

  it('rotates footprints and computes ground bottom-corner anchor accurately', () => {
    expect(getRotatedFootprint({ width: 4, height: 3 }, 0)).toEqual({ width: 4, height: 3 });
    expect(getRotatedFootprint({ width: 4, height: 3 }, 90)).toEqual({ width: 3, height: 4 });
    expect(getRotatedFootprint({ width: 4, height: 3 }, 180)).toEqual({ width: 4, height: 3 });
    expect(getRotatedFootprint({ width: 4, height: 3 }, 270)).toEqual({ width: 3, height: 4 });

    const bottom = getFootprintBottomCornerWorld({ gx: 0, gy: 0 }, { width: 2, height: 2 });
    expect(bottom).toEqual(gridToWorld(1.5, 1.5));
  });

  it('computes accurate world pixel bounds for 2x2 chunks', () => {
    const bounds = getWorldPixelBounds(DEFAULT_WORLD_CONFIG);
    // 64x64 grid: width = 64 * 64 = 4096, height = 64 * 32 = 2048
    expect(bounds.width).toBe(4096);
    expect(bounds.height).toBe(2048);
  });
});
