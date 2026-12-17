import Phaser from 'phaser';
import {
  getGrassVariantMeta,
  grassTextureKey,
  stoneStepTextureKey,
} from '../data/terrainCatalog';
import { gridToWorld } from '../engine/isoMath';
import { TERRAIN_DEFINITIONS } from '../engine/terrainSystem';
import { chunkKey } from '../engine/worldModel';
import type {
  TerrainTile,
  TerrainTransitionEdges,
  TerrainType,
  WorldChunk,
  WorldConfig,
  WorldData,
} from '../types/world';

export interface ITerrainRenderer {
  syncWorld(world: WorldData): void;
  updateChunk(chunk: WorldChunk, config: WorldConfig): void;
  getRenderedChunkCount(): number;
  destroy(): void;
}

/**
 * Renders chunked isometric terrain onto per-chunk CanvasTextures so that
 * rendering a 2x2 chunk (4,096 tiles) landscape requires only 4 sprites and
 * re-renders ONLY chunks whose revision or tile array reference changed.
 */
export class ChunkedTerrainRenderer implements ITerrainRenderer {
  private scene: Phaser.Scene;
  private chunkImages = new Map<string, Phaser.GameObjects.Image>();
  private renderedRevisions = new Map<string, number>();
  private renderedTilesRefs = new Map<string, TerrainTile[]>();
  private baseDepth: number;

  constructor(scene: Phaser.Scene, baseDepth = 0) {
    this.scene = scene;
    this.baseDepth = baseDepth;
  }

  syncWorld(world: WorldData): void {
    const activeKeys = new Set<string>();

    for (const [key, chunk] of Object.entries(world.chunks)) {
      activeKeys.add(key);
      const renderedRev = this.renderedRevisions.get(key);
      const renderedTiles = this.renderedTilesRefs.get(key);
      if (
        !this.chunkImages.has(key) ||
        renderedRev !== chunk.revision ||
        renderedTiles !== chunk.tiles
      ) {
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
        this.renderedRevisions.delete(key);
        this.renderedTilesRefs.delete(key);
      }
    }
  }

  updateChunk(chunk: WorldChunk, config: WorldConfig): void {
    this.renderChunk(chunk, config);
  }

  getRenderedChunkCount(): number {
    return this.chunkImages.size;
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
    this.renderedRevisions.clear();
    this.renderedTilesRefs.clear();
  }

  private textureKey(key: string): string {
    return `terrain_chunk_${key}`;
  }

  private getCanvasImageSource(key: string): CanvasImageSource | null {
    if (!this.scene.textures.exists(key)) return null;
    const tex = this.scene.textures.get(key);
    const src = tex.getSourceImage();
    if (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement) {
      return src;
    }
    return null;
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
        const tile = chunk.tiles[ly * chunk.size + lx];
        if (!tile) continue;

        const cxPos = (chunk.size * tileWidth) / 2 + (lx - ly) * halfW;
        const cyPos = (lx + ly + 1) * halfH;

        this.drawTerrainTile(ctx, cxPos, cyPos, halfW, halfH, tileWidth, tileHeight, tile);
      }
    }

    canvasTexture.refresh();
    this.renderedRevisions.set(key, chunk.revision);
    this.renderedTilesRefs.set(key, chunk.tiles);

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

  private drawTerrainTile(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    tileWidth: number,
    tileHeight: number,
    tile: TerrainTile
  ): void {
    const { gx, gy, type, variation, transitions, grassVariant, stoneStep } = tile;
    const noise = hash2D(gx, gy);
    const wave =
      Math.sin(gx * 0.18 + gy * 0.11) * 0.5 +
      Math.cos(gx * 0.07 - gy * 0.21) * 0.5;

    const fill = computeTileFillColor(tile, noise, wave);

    // 1. Base isometric diamond + 0.75px same-color stroke prevents subpixel seams
    ctx.beginPath();
    ctx.moveTo(cx, cy - halfH);
    ctx.lineTo(cx + halfW, cy);
    ctx.lineTo(cx, cy + halfH);
    ctx.lineTo(cx - halfW, cy);
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // 2. Render independent SVG asset texture for grass variants (or stone) when loaded
    if (type === 'grass') {
      const grassImg = this.getCanvasImageSource(grassTextureKey(grassVariant ?? 'fresh'));
      if (grassImg) {
        ctx.drawImage(grassImg, cx - halfW, cy - halfH, tileWidth, tileHeight);
      } else {
        this.drawFallbackGrassDetails(ctx, cx, cy, tile, noise, gx, gy);
      }
    } else {
      this.drawNonGrassDetails(ctx, cx, cy, type, variation, noise, gx, gy);
    }

    // 3. Smooth organic neighbor edge transitions
    if (transitions) {
      this.drawTileTransitions(ctx, cx, cy, halfW, halfH, transitions, gx, gy);
    }

    // 4. Embedded decorative stone steps on grass base (surface layer, below buildings)
    if (type === 'grass' && stoneStep) {
      const stepImg = this.getCanvasImageSource(stoneStepTextureKey(stoneStep));
      if (stepImg) {
        ctx.drawImage(stepImg, cx - halfW, cy - halfH, tileWidth, tileHeight);
      } else {
        // Fallback slate stepping stone diamond if SVG not loaded
        ctx.fillStyle = '#929a9e';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5);
        ctx.lineTo(cx + 10, cy);
        ctx.lineTo(cx, cy + 5);
        ctx.lineTo(cx - 10, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawFallbackGrassDetails(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    tile: TerrainTile,
    noise: number,
    gx: number,
    gy: number
  ): void {
    const dx = (hash2D(gx + 17, gy + 31) - 0.5) * 20;
    const dy = (hash2D(gx + 5, gy + 9) - 0.5) * 8;

    if (noise > 0.72) {
      const bx = cx + (noise - 0.85) * 24;
      const by = cy + dy;
      ctx.strokeStyle =
        tile.grassVariant === 'dry'
          ? 'rgba(202, 208, 126, 0.6)'
          : 'rgba(154, 206, 114, 0.58)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx - 2, by + 2);
      ctx.lineTo(bx - 1, by - 2);
      ctx.moveTo(bx + 1, by + 2);
      ctx.lineTo(bx + 2.5, by - 1.5);
      ctx.stroke();
    }

    if (tile.grassVariant === 'flowering' || (tile.variation === 3 && noise > 0.88)) {
      ctx.fillStyle = noise > 0.94 ? 'rgba(248, 239, 173, 0.85)' : 'rgba(240, 245, 224, 0.8)';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawNonGrassDetails(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    type: Exclude<TerrainType, 'grass'>,
    variation: number,
    noise: number,
    gx: number,
    gy: number
  ): void {
    const dx = (hash2D(gx + 17, gy + 31) - 0.5) * 20;
    const dy = (hash2D(gx + 5, gy + 9) - 0.5) * 8;

    if (type === 'dirt') {
      ctx.fillStyle = 'rgba(98, 70, 44, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx + dx * 0.7, cy + dy * 0.6, 2.2, 1.1, 0.2, 0, Math.PI * 2);
      ctx.fill();
      if (variation >= 2) {
        ctx.fillStyle = 'rgba(176, 140, 102, 0.35)';
        ctx.beginPath();
        ctx.arc(cx - dx * 0.5, cy - dy * 0.5, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (type === 'sand') {
      if (variation >= 1) {
        ctx.strokeStyle = 'rgba(240, 222, 168, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 8 + dx * 0.3, cy + dy * 0.4);
        ctx.quadraticCurveTo(
          cx + dx * 0.3,
          cy - 2 + dy * 0.4,
          cx + 8 + dx * 0.3,
          cy + 1 + dy * 0.4
        );
        ctx.stroke();
      }
      if (noise > 0.65) {
        ctx.fillStyle = 'rgba(182, 152, 92, 0.4)';
        ctx.beginPath();
        ctx.arc(cx - dx * 0.6, cy + dy * 0.5, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (type === 'stone') {
      const stoneImg = this.getCanvasImageSource('terrain_stone_001');
      if (stoneImg) {
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.drawImage(stoneImg, cx - 32, cy - 16, 64, 32);
        ctx.restore();
        return;
      }

      const w = 8 + variation * 1.5;
      const h = 4 + (variation % 2);
      ctx.fillStyle = 'rgba(104, 111, 115, 0.45)';
      ctx.beginPath();
      ctx.moveTo(cx + dx * 0.4, cy + dy * 0.4 - h * 0.5);
      ctx.lineTo(cx + dx * 0.4 + w * 0.5, cy + dy * 0.4);
      ctx.lineTo(cx + dx * 0.4, cy + dy * 0.4 + h * 0.5);
      ctx.lineTo(cx + dx * 0.4 - w * 0.5, cy + dy * 0.4);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawTileTransitions(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    transitions: TerrainTransitionEdges,
    gx: number,
    gy: number
  ): void {
    const top = { x: cx, y: cy - halfH };
    const right = { x: cx + halfW, y: cy };
    const bottom = { x: cx, y: cy + halfH };
    const left = { x: cx - halfW, y: cy };

    if (transitions.north) {
      this.drawEdgeFeather(ctx, top, right, cx, cy, transitions.north, gx * 7 + gy);
    }
    if (transitions.east) {
      this.drawEdgeFeather(ctx, right, bottom, cx, cy, transitions.east, gx * 11 + gy);
    }
    if (transitions.south) {
      this.drawEdgeFeather(ctx, bottom, left, cx, cy, transitions.south, gx * 13 + gy);
    }
    if (transitions.west) {
      this.drawEdgeFeather(ctx, left, top, cx, cy, transitions.west, gx * 17 + gy);
    }
  }

  private drawEdgeFeather(
    ctx: CanvasRenderingContext2D,
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    cx: number,
    cy: number,
    neighborType: TerrainType,
    seed: number
  ): void {
    const meta = TERRAIN_DEFINITIONS[neighborType];
    const [r, g, b] = meta.baseRgb;

    const steps = 4;
    const inwardBase = 0.24;

    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.42)`;
    this.traceScallopedEdge(ctx, p1, p2, cx, cy, steps, inwardBase + 0.08, seed);
    ctx.fill();

    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.88)`;
    this.traceScallopedEdge(ctx, p1, p2, cx, cy, steps, inwardBase, seed + 3);
    ctx.fill();
  }

  private traceScallopedEdge(
    ctx: CanvasRenderingContext2D,
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    cx: number,
    cy: number,
    steps: number,
    inwardFactor: number,
    seed: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);

    for (let i = steps; i >= 1; i--) {
      const tEnd = i / steps;
      const tStart = (i - 1) / steps;
      const tMid = (tStart + tEnd) * 0.5;

      const ex = p1.x + (p2.x - p1.x) * tStart;
      const ey = p1.y + (p2.y - p1.y) * tStart;

      const mx = p1.x + (p2.x - p1.x) * tMid;
      const my = p1.y + (p2.y - p1.y) * tMid;

      const jitter = 0.8 + hash2D(seed + i, seed * 3 - i) * 0.45;
      const depth = inwardFactor * jitter;
      const qx = mx + (cx - mx) * depth;
      const qy = my + (cy - my) * depth;

      const vx = ex + (cx - ex) * (depth * 0.45);
      const vy = ey + (cy - ey) * (depth * 0.45);

      ctx.quadraticCurveTo(qx, qy, i === 1 ? p1.x : vx, i === 1 ? p1.y : vy);
    }

    ctx.closePath();
  }
}

function computeTileFillColor(
  tile: TerrainTile,
  noise: number,
  wave: number
): string {
  if (tile.type === 'grass') {
    const grassMeta = getGrassVariantMeta(tile.grassVariant);
    const [r, g, b] = tile.variation >= 2 ? grassMeta.altRgb : grassMeta.baseRgb;
    const shift = Math.round(wave * 3 + (noise - 0.5) * 4);
    return `rgb(${clampByte(r + shift)}, ${clampByte(g + shift)}, ${clampByte(b + Math.round(shift * 0.6))})`;
  }

  const meta = TERRAIN_DEFINITIONS[tile.type];
  const [r, g, b] = tile.variation >= 2 ? meta.altRgb : meta.baseRgb;
  const shift = Math.round(wave * 5 + (noise - 0.5) * 6);
  return `rgb(${clampByte(r + shift)}, ${clampByte(g + shift)}, ${clampByte(b + Math.round(shift * 0.6))})`;
}

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, n));
}
