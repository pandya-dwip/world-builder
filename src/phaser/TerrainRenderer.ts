import Phaser from 'phaser';
import { gridToWorld } from '../engine/isoMath';
import { chunkKey } from '../engine/worldModel';
import type { TerrainType, WorldChunk, WorldConfig, WorldData } from '../types/world';

export interface ITerrainRenderer {
  syncWorld(world: WorldData): void;
  updateChunk(chunk: WorldChunk, config: WorldConfig): void;
  destroy(): void;
}

/**
 * Renders chunked isometric terrain onto per-chunk CanvasTextures so that
 * rendering a 2x2 chunk (4,096 tiles) grass landscape requires only 4 sprites
 * and supports future chunk additions and localized terrain painting.
 */
export class ChunkedTerrainRenderer implements ITerrainRenderer {
  private scene: Phaser.Scene;
  private chunkImages = new Map<string, Phaser.GameObjects.Image>();
  private baseDepth: number;

  constructor(scene: Phaser.Scene, baseDepth = 0) {
    this.scene = scene;
    this.baseDepth = baseDepth;
  }

  syncWorld(world: WorldData): void {
    const activeKeys = new Set<string>();

    for (const [key, chunk] of Object.entries(world.chunks)) {
      activeKeys.add(key);
      if (!this.chunkImages.has(key)) {
        this.renderChunk(chunk, world.config);
      }
    }

    for (const [key, image] of this.chunkImages.entries()) {
      if (!activeKeys.has(key)) {
        image.destroy();
        const texKey = this.textureKey(key);
        if (this.scene.textures.exists(texKey)) {
          this.scene.textures.remove(texKey);
        }
        this.chunkImages.delete(key);
      }
    }
  }

  updateChunk(chunk: WorldChunk, config: WorldConfig): void {
    this.renderChunk(chunk, config);
  }

  destroy(): void {
    for (const [key, image] of this.chunkImages.entries()) {
      image.destroy();
      const texKey = this.textureKey(key);
      if (this.scene.textures.exists(texKey)) {
        this.scene.textures.remove(texKey);
      }
    }
    this.chunkImages.clear();
  }

  private textureKey(key: string): string {
    return `terrain_chunk_${key}`;
  }

  private renderChunk(chunk: WorldChunk, config: WorldConfig): void {
    const key = chunkKey(chunk.cx, chunk.cy);
    const texKey = this.textureKey(key);
    const { tileWidth, tileHeight } = config;
    const halfW = tileWidth / 2;
    const halfH = tileHeight / 2;
    const canvasW = chunk.size * tileWidth;
    const canvasH = chunk.size * tileHeight;

    let canvasTexture: Phaser.Textures.CanvasTexture | null = null;
    if (this.scene.textures.exists(texKey)) {
      canvasTexture = this.scene.textures.get(texKey) as Phaser.Textures.CanvasTexture;
    } else {
      canvasTexture = this.scene.textures.createCanvas(texKey, canvasW, canvasH);
    }

    if (!canvasTexture) return;

    const ctx = canvasTexture.getContext();
    ctx.clearRect(0, 0, canvasW, canvasH);

    for (let ly = 0; ly < chunk.size; ly++) {
      for (let lx = 0; lx < chunk.size; lx++) {
        const terrain = chunk.terrain[ly * chunk.size + lx] ?? 'grass';
        const gx = chunk.cx * chunk.size + lx;
        const gy = chunk.cy * chunk.size + ly;

        const cxPos = (chunk.size * tileWidth) / 2 + (lx - ly) * halfW;
        const cyPos = (lx + ly + 1) * halfH;

        this.drawGrassTile(ctx, cxPos, cyPos, halfW, halfH, gx, gy, terrain);
      }
    }

    canvasTexture.refresh();

    const topCornerWorld = gridToWorld(
      chunk.cx * chunk.size - 0.5,
      chunk.cy * chunk.size - 0.5,
      config
    );

    let image = this.chunkImages.get(key);
    if (!image) {
      image = this.scene.add
        .image(topCornerWorld.x, topCornerWorld.y, texKey)
        .setOrigin(0.5, 0)
        .setDepth(this.baseDepth + (chunk.cx + chunk.cy) * 0.01);
      this.chunkImages.set(key, image);
    } else {
      image.setPosition(topCornerWorld.x, topCornerWorld.y);
      image.setTexture(texKey);
    }
  }

  private drawGrassTile(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    gx: number,
    gy: number,
    terrain: TerrainType
  ): void {
    // Smooth, organic noise to break up repetition without visible tile grid seams
    const noise = hash2D(gx, gy);
    const wave =
      Math.sin(gx * 0.18 + gy * 0.11) * 0.5 +
      Math.cos(gx * 0.07 - gy * 0.21) * 0.5;

    let r = 104;
    let g = 156;
    let b = 78;

    if (terrain === 'grass_meadow') {
      r = 112;
      g = 166;
      b = 83;
    }

    const shift = Math.round(wave * 6 + (noise - 0.5) * 6);
    const fill = `rgb(${clampByte(r + shift)}, ${clampByte(g + shift)}, ${clampByte(b + Math.round(shift * 0.6))})`;

    ctx.beginPath();
    ctx.moveTo(cx, cy - halfH);
    ctx.lineTo(cx + halfW, cy);
    ctx.lineTo(cx, cy + halfH);
    ctx.lineTo(cx - halfW, cy);
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    // Same-color 0.75px stroke avoids WebGL/Canvas subpixel seam lines between tiles
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Soft natural grass blades and occasional meadow blossoms
    if (noise > 0.78) {
      const bx = cx + (noise - 0.85) * 26;
      const by = cy + (hash2D(gx + 17, gy + 31) - 0.5) * 10;
      ctx.strokeStyle = 'rgba(154, 206, 114, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx - 2, by + 2);
      ctx.lineTo(bx - 1, by - 2);
      ctx.moveTo(bx + 1, by + 2);
      ctx.lineTo(bx + 2.5, by - 1.5);
      ctx.stroke();
    }

    if (terrain === 'grass_meadow' && noise > 0.91) {
      const fx = cx + (hash2D(gx + 5, gy + 9) - 0.5) * 20;
      const fy = cy + (hash2D(gx + 11, gy + 3) - 0.5) * 8;
      ctx.fillStyle = noise > 0.96 ? 'rgba(248, 239, 173, 0.8)' : 'rgba(240, 245, 224, 0.75)';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, n));
}
