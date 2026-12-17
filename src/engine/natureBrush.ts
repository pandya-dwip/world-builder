import { ASSET_MAP, NATURE_BRUSH_PALETTES } from '../data/assetCatalog';
import type {
  AssetDefinition,
  BuildingRotation,
  NatureBrushConfig,
  WorldData,
  WorldObject,
  WorldPosition,
} from '../types/world';
import {
  fractionalGridToFreePosition,
  getRotatedFootprint,
} from './isoMath';
import { computeWorldSeed } from './terrainSystem';
import { validatePlacement } from './worldModel';

export const DEFAULT_NATURE_BRUSH_CONFIG: NatureBrushConfig = {
  palette: 'mixed',
  mode: 'paint',
  radius: 2,
  density: 5,
  minSpacing: 1.0,
  randomRotation: true,
  randomScale: true,
  randomFlip: true,
};

const ROTATIONS: readonly BuildingRotation[] = [0, 90, 180, 270];

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getObjectGroundCenter(
  obj: WorldObject,
  assetLookup: ReadonlyMap<string, AssetDefinition>
): { gx: number; gy: number } {
  const asset = assetLookup.get(obj.assetId);
  const fp = asset
    ? getRotatedFootprint(asset.footprint, obj.rotation)
    : { width: 1, height: 1 };
  return {
    gx: obj.position.gx + (obj.position.offsetX ?? 0) + (fp.width - 1) / 2,
    gy: obj.position.gy + (obj.position.offsetY ?? 0) + (fp.height - 1) / 2,
  };
}

/**
 * Generates individual nature objects within a brush radius using deterministic
 * jittered sampling, minimum spacing enforcement, and placement validation.
 */
export function generateNatureBrushObjects(
  world: WorldData,
  centerGx: number,
  centerGy: number,
  config: NatureBrushConfig,
  options: {
    strokeStep?: number;
    assetLookup?: ReadonlyMap<string, AssetDefinition>;
    idFactory?: (index: number) => string;
  } = {}
): WorldObject[] {
  const assetLookup = options.assetLookup ?? ASSET_MAP;
  const paletteDef = NATURE_BRUSH_PALETTES[config.palette];
  const candidateAssets = paletteDef.assetIds
    .map((id) => assetLookup.get(id))
    .filter((a): a is AssetDefinition => Boolean(a));

  if (candidateAssets.length === 0) return [];

  const worldSeed = world.seed ?? computeWorldSeed(world.id);
  const strokeSeed =
    (worldSeed * 31 +
      Math.round(centerGx * 100) * 73856093 +
      Math.round(centerGy * 100) * 19349663 +
      (options.strokeStep ?? 0) * 83492791) >>>
    0;
  const rng = createSeededRng(strokeSeed);

  const areaFactor = Math.max(1, config.radius * config.radius);
  const targetCount = Math.min(
    18,
    Math.max(1, Math.round((areaFactor * config.density) / 4))
  );
  const maxAttempts = targetCount * 6;

  // Build initial list of existing object centers for spacing checks
  const existingCenters = world.objects.map((o) =>
    getObjectGroundCenter(o, assetLookup)
  );

  // Also keep a working world copy so newly added objects participate in footprint collision checks
  let workingWorld: WorldData = {
    ...world,
    objects: [...world.objects],
  };

  const generated: WorldObject[] = [];
  const minSpacingSq = config.minSpacing * config.minSpacing;
  const now = Date.now();

  for (let attempt = 0; attempt < maxAttempts && generated.length < targetCount; attempt++) {
    const asset = candidateAssets[Math.floor(rng() * candidateAssets.length)]!;
    const rotation: BuildingRotation =
      config.randomRotation && asset.rotatable
        ? ROTATIONS[Math.floor(rng() * ROTATIONS.length)]!
        : (asset.defaultRotation ?? 0);
    const flipX =
      config.randomFlip && (asset.flippable ?? true) ? rng() >= 0.5 : false;
    const scale = config.randomScale
      ? Number((0.86 + rng() * 0.3).toFixed(2))
      : 1;

    // Polar sampling with sqrt(r) for uniform area distribution + jitter
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * config.radius;
    const rawCenterGx = centerGx + Math.cos(angle) * dist;
    const rawCenterGy = centerGy + Math.sin(angle) * dist;

    const fp = getRotatedFootprint(asset.footprint, rotation);
    const offsetCenterX = (fp.width - 1) / 2;
    const offsetCenterY = (fp.height - 1) / 2;

    const position: WorldPosition =
      asset.placement === 'free'
        ? fractionalGridToFreePosition(
            rawCenterGx - offsetCenterX,
            rawCenterGy - offsetCenterY
          )
        : {
            gx: Math.round(rawCenterGx - offsetCenterX),
            gy: Math.round(rawCenterGy - offsetCenterY),
          };

    const validation = validatePlacement(
      workingWorld,
      asset,
      position,
      rotation,
      asset.placement,
      assetLookup
    );
    if (!validation.valid) continue;

    const actualCenterX =
      position.gx + (position.offsetX ?? 0) + offsetCenterX;
    const actualCenterY =
      position.gy + (position.offsetY ?? 0) + offsetCenterY;

    // Enforce minimum spacing against existing and newly spawned objects
    let tooClose = false;
    if (config.minSpacing > 0) {
      for (const pt of existingCenters) {
        const dx = pt.gx - actualCenterX;
        const dy = pt.gy - actualCenterY;
        if (dx * dx + dy * dy < minSpacingSq) {
          tooClose = true;
          break;
        }
      }
    }
    if (tooClose) continue;

    const objId = options.idFactory
      ? options.idFactory(generated.length)
      : `nat_${strokeSeed.toString(36)}_${generated.length}_${Math.floor(rng() * 1e5).toString(36)}`;

    const newObj: WorldObject = {
      id: objId,
      assetId: asset.id,
      assetType: asset.assetType ?? 'individual',
      position,
      placementMode: asset.placement,
      rotation,
      flipX,
      scale,
      createdAt: now + generated.length,
    };

    generated.push(newObj);
    existingCenters.push({ gx: actualCenterX, gy: actualCenterY });
    workingWorld = {
      ...workingWorld,
      objects: [...workingWorld.objects, newObj],
    };
  }

  return generated;
}

/**
 * Returns IDs of objects whose ground center lies within `radius` grid tiles of `(centerGx, centerGy)`.
 */
export function findObjectsInBrushRadius(
  objects: readonly WorldObject[],
  centerGx: number,
  centerGy: number,
  radius: number,
  assetLookup: ReadonlyMap<string, AssetDefinition> = ASSET_MAP
): string[] {
  const rSq = radius * radius;
  const matched: string[] = [];

  for (const obj of objects) {
    const center = getObjectGroundCenter(obj, assetLookup);
    const dx = center.gx - centerGx;
    const dy = center.gy - centerGy;
    if (dx * dx + dy * dy <= rSq) {
      matched.push(obj.id);
    }
  }
  return matched;
}
