import rawTerrainAssets from './terrainAssets.json';
import type { GrassVariantId, StoneStepVariantId } from '../types/world';

export interface GrassVariantDefinition {
  id: GrassVariantId;
  name: string;
  shortName: string;
  description: string;
  image: string;
  swatchHex: string;
  baseRgb: readonly [number, number, number];
  altRgb: readonly [number, number, number];
  autoWeight: number;
}

export interface StoneStepVariantDefinition {
  id: StoneStepVariantId;
  name: string;
  shortName: string;
  image: string;
}

export interface StoneTerrainAsset {
  id: string;
  name: string;
  image: string;
}

export const GRASS_VARIANTS: readonly GrassVariantDefinition[] =
  rawTerrainAssets.grassVariants as unknown as GrassVariantDefinition[];

export const STONE_STEP_VARIANTS: readonly StoneStepVariantDefinition[] =
  rawTerrainAssets.stoneStepVariants as unknown as StoneStepVariantDefinition[];

export const STONE_TERRAIN_ASSETS: readonly StoneTerrainAsset[] =
  rawTerrainAssets.stoneAssets as StoneTerrainAsset[];

export const GRASS_VARIANT_MAP: ReadonlyMap<GrassVariantId, GrassVariantDefinition> =
  new Map(GRASS_VARIANTS.map((v) => [v.id, v]));

export const STONE_STEP_MAP: ReadonlyMap<StoneStepVariantId, StoneStepVariantDefinition> =
  new Map(STONE_STEP_VARIANTS.map((v) => [v.id, v]));

export function getGrassVariantMeta(id: GrassVariantId | undefined): GrassVariantDefinition {
  return (id && GRASS_VARIANT_MAP.get(id)) || GRASS_VARIANTS[0]!;
}

export function getStoneStepMeta(
  id: StoneStepVariantId | undefined
): StoneStepVariantDefinition {
  return (id && STONE_STEP_MAP.get(id)) || STONE_STEP_VARIANTS[0]!;
}

export function grassTextureKey(id: GrassVariantId): string {
  return `terrain_grass_${id}`;
}

export function stoneStepTextureKey(id: StoneStepVariantId): string {
  return `terrain_step_${id}`;
}
