import type {
  AssetDefinition,
  BuildingRotation,
  IsoDirection,
  RoadConnectionPoint,
  ScreenPoint,
  WorldConfig,
  WorldObject,
  WorldPosition,
} from '../types/world';
import { DEFAULT_WORLD_CONFIG, gridToWorld } from './isoMath';

const OPPOSITE_EDGE: Readonly<Record<IsoDirection, IsoDirection>> = {
  NE: 'SW',
  SW: 'NE',
  NW: 'SE',
  SE: 'NW',
};

const DIRECTION_BY_ROTATION: readonly IsoDirection[] = ['SE', 'SW', 'NW', 'NE'];

/**
 * Converts grid rotation (0 / 90 / 180 / 270 clockwise in iso view) to the Pack 03 directional suffix.
 */
export function rotationToIsoDirection(rotation: BuildingRotation): IsoDirection {
  const index = Math.round(((rotation % 360) + 360) / 90) % 4;
  return DIRECTION_BY_ROTATION[index] ?? 'SE';
}

/**
 * Resolves the directional texture key (`assetId` or `<assetId>_<DIR>`) for a given asset & rotation.
 */
export function getDirectionTextureKey(
  asset: Pick<AssetDefinition, 'id' | 'directionTextures'>,
  rotation: BuildingRotation
): string {
  if (!asset.directionTextures) {
    return asset.id;
  }
  const dir = rotationToIsoDirection(rotation);
  if (asset.directionTextures[dir]) {
    return dir === 'SE' ? asset.id : `${asset.id}__${dir}`;
  }
  return asset.id;
}

/**
 * Resolves the image URL for a given directional variant key (`assetId` or `${assetId}__${dir}`).
 */
export function getDirectionTextureUrl(
  asset: Pick<AssetDefinition, 'image' | 'directionTextures'>,
  rotation: BuildingRotation
): string {
  if (!asset.directionTextures) return asset.image;
  const dir = rotationToIsoDirection(rotation);
  return asset.directionTextures[dir] ?? asset.image;
}

/**
 * Cycles an asset that uses explicit `orientationVariants` (e.g. straight / corner / T-junction roads)
 * to the next orientation asset ID, or returns `null` when the asset does not use orientationVariants.
 */
export function getNextOrientationVariantId(
  asset: Pick<AssetDefinition, 'id' | 'orientationVariants'> | undefined
): string | null {
  const variants = asset?.orientationVariants;
  if (!asset || !variants || variants.length <= 1) {
    return null;
  }
  const idx = variants.indexOf(asset.id);
  if (idx === -1) {
    return variants[0] ?? null;
  }
  return variants[(idx + 1) % variants.length] ?? null;
}

/**
 * Computes the world pixel coordinate of a road piece connection point.
 */
export function getRoadConnectionWorldPoint(
  position: WorldPosition,
  conn: RoadConnectionPoint,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG
): ScreenPoint {
  const baseGx = position.gx + (position.offsetX ?? 0);
  const baseGy = position.gy + (position.offsetY ?? 0);
  return gridToWorld(baseGx - 0.5 + conn.u, baseGy - 0.5 + conn.v, config);
}

export interface EvaluatedRoadConnection {
  connection: RoadConnectionPoint;
  worldPoint: ScreenPoint;
  status: 'matched' | 'class_mismatch' | 'open';
  neighborObjectId?: string;
  neighborRoadClass?: string;
}

/**
 * Evaluates each modular connection point of a road piece placed at `candidatePos`
 * against neighboring placed road objects in the world.
 * Never blocks creative free placement — provides purely informational feedback for previews & inspectors.
 */
export function evaluateRoadPlacementConnections(
  candidateAsset: AssetDefinition,
  candidatePos: WorldPosition,
  worldObjects: readonly WorldObject[],
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  config: Pick<WorldConfig, 'tileWidth' | 'tileHeight'> = DEFAULT_WORLD_CONFIG,
  ignoreObjectId?: string
): EvaluatedRoadConnection[] {
  const candidateConns = candidateAsset.roadConnections;
  if (!candidateConns || candidateConns.length === 0) {
    return [];
  }

  const candGx = candidatePos.gx + (candidatePos.offsetX ?? 0);
  const candGy = candidatePos.gy + (candidatePos.offsetY ?? 0);

  // Index placed road connection points globally
  const results: EvaluatedRoadConnection[] = [];

  for (const conn of candidateConns) {
    const absU = candGx + conn.u;
    const absV = candGy + conn.v;
    const expectedEdge = OPPOSITE_EDGE[conn.edge];
    let status: EvaluatedRoadConnection['status'] = 'open';
    let neighborObjectId: string | undefined;
    let neighborRoadClass: string | undefined;

    for (const obj of worldObjects) {
      if (obj.id === ignoreObjectId) continue;
      const otherAsset = assetLookup.get(obj.assetId);
      if (!otherAsset?.roadConnections?.length) continue;

      const otherGx = obj.position.gx + (obj.position.offsetX ?? 0);
      const otherGy = obj.position.gy + (obj.position.offsetY ?? 0);

      for (const otherConn of otherAsset.roadConnections) {
        if (otherConn.edge !== expectedEdge) continue;
        const otherAbsU = otherGx + otherConn.u;
        const otherAbsV = otherGy + otherConn.v;
        if (Math.abs(absU - otherAbsU) < 0.06 && Math.abs(absV - otherAbsV) < 0.06) {
          neighborObjectId = obj.id;
          neighborRoadClass = otherConn.roadClass;
          status =
            conn.roadClass === otherConn.roadClass ? 'matched' : 'class_mismatch';
          break;
        }
      }
      if (status !== 'open') break;
    }

    results.push({
      connection: conn,
      worldPoint: getRoadConnectionWorldPoint(candidatePos, conn, config),
      status,
      neighborObjectId,
      neighborRoadClass,
    });
  }

  return results;
}
