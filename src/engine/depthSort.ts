import type { AssetDefinition, WorldObject } from '../types/world';
import { getRotatedFootprint } from './isoMath';

interface IsoBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Center depth key (gx + gy), used for tie-breaking and cycle fallback */
  centerDepth: number;
  createdAt: number;
}

const EPS = 1e-4;

/**
 * Computes a deterministic isometric rendering order (back-to-front) for all placed objects.
 * Uses each object's ground footprint bounds and isometric painter's ordering so tall
 * buildings of varying footprint sizes (e.g. 4x3, 8x8, 2x3, 1x1) never overlap incorrectly.
 *
 * Flat ground-surface tiles (roads, paths, rivers) sort in a dedicated lower depth tier
 * (`groundBaseDepth`) strictly beneath bridges, buildings, trees, and mountains.
 */
export function computeDepthOrder(
  objects: readonly WorldObject[],
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  baseDepth = 100,
  groundBaseDepth = 10,
  groundOverlayBaseDepth = 2500,
  groundDecalBaseDepth = 3800
): Map<string, number> {
  const depthMap = new Map<string, number>();
  if (objects.length === 0) {
    return depthMap;
  }

  const groundObjects: WorldObject[] = [];
  const overlayObjects: WorldObject[] = [];
  const decalObjects: WorldObject[] = [];
  const structureObjects: WorldObject[] = [];

  for (const obj of objects) {
    const asset = assetLookup.get(obj.assetId);
    if (asset?.surfaceLayer === 'ground') {
      groundObjects.push(obj);
    } else if (asset?.surfaceLayer === 'ground-overlay') {
      overlayObjects.push(obj);
    } else if (asset?.surfaceLayer === 'ground-decal') {
      decalObjects.push(obj);
    } else {
      structureObjects.push(obj);
    }
  }

  const groundSpan = Math.max(100, groundOverlayBaseDepth - groundBaseDepth - 50);
  const overlaySpan = Math.max(100, groundDecalBaseDepth - groundOverlayBaseDepth - 50);
  const decalSpan = 1000;

  sortGroupPainterOrder(groundObjects, assetLookup, groundBaseDepth, depthMap, groundSpan);
  sortGroupPainterOrder(overlayObjects, assetLookup, groundOverlayBaseDepth, depthMap, overlaySpan);
  sortGroupPainterOrder(decalObjects, assetLookup, groundDecalBaseDepth, depthMap, decalSpan);
  sortGroupPainterOrder(structureObjects, assetLookup, baseDepth, depthMap, 80000);

  return depthMap;
}

function sortGroupPainterOrder(
  objects: readonly WorldObject[],
  assetLookup: ReadonlyMap<string, AssetDefinition>,
  baseDepth: number,
  depthMap: Map<string, number>,
  tierSpan = 50000
): void {
  if (objects.length === 0) return;

  const boxes: IsoBox[] = objects.map((obj) => {
    const asset = assetLookup.get(obj.assetId);
    const rawFootprint = asset?.footprint ?? { width: 1, height: 1 };
    const fp = getRotatedFootprint(rawFootprint, obj.rotation);
    const minX = obj.position.gx + (obj.position.offsetX ?? 0);
    const minY = obj.position.gy + (obj.position.offsetY ?? 0);
    const maxX = minX + fp.width;
    const maxY = minY + fp.height;
    return {
      id: obj.id,
      minX,
      maxX,
      minY,
      maxY,
      centerDepth: (minX + maxX) / 2 + (minY + maxY) / 2,
      createdAt: obj.createdAt,
    };
  });

  // Sort initially by centerDepth so independent objects maintain clean back-to-front order
  boxes.sort((a, b) => {
    if (Math.abs(a.centerDepth - b.centerDepth) > EPS) {
      return a.centerDepth - b.centerDepth;
    }
    return a.createdAt - b.createdAt;
  });

  const n = boxes.length;
  const adjacency: number[][] = Array.from({ length: n }, () => []);
  const inDegree = new Int32Array(n);

  for (let i = 0; i < n; i++) {
    const a = boxes[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = boxes[j]!;
      const rel = compareIsoRelation(a, b);
      if (rel < 0) {
        adjacency[i]!.push(j);
        inDegree[j] = (inDegree[j] ?? 0) + 1;
      } else if (rel > 0) {
        adjacency[j]!.push(i);
        inDegree[i] = (inDegree[i] ?? 0) + 1;
      }
    }
  }

  // Kahn's topological sort, always picking the lowest centerDepth available node
  const placed = new Uint8Array(n);
  const orderedIndices: number[] = [];

  for (let step = 0; step < n; step++) {
    let bestIdx = -1;
    for (let i = 0; i < n; i++) {
      if (placed[i] === 0 && (inDegree[i] ?? 0) === 0) {
        bestIdx = i;
        break; // boxes is already sorted by centerDepth ascending
      }
    }

    // Cycle fallback (e.g. overlapping free-placed decorations): pick lowest centerDepth unplaced
    if (bestIdx === -1) {
      for (let i = 0; i < n; i++) {
        if (placed[i] === 0) {
          bestIdx = i;
          break;
        }
      }
    }

    if (bestIdx === -1) break;
    placed[bestIdx] = 1;
    orderedIndices.push(bestIdx);

    for (const neighbor of adjacency[bestIdx]!) {
      inDegree[neighbor] = Math.max(0, (inDegree[neighbor] ?? 0) - 1);
    }
  }

  const step = orderedIndices.length > 0 ? Math.min(1, tierSpan / orderedIndices.length) : 1;
  for (let rank = 0; rank < orderedIndices.length; rank++) {
    const box = boxes[orderedIndices[rank]!]!;
    depthMap.set(box.id, baseDepth + rank * step);
  }
}

/**
 * Returns -1 if `a` must be drawn before `b` (`a` is behind `b`),
 * +1 if `b` must be drawn before `a`, or 0 if neither strictly occludes the other.
 */
function compareIsoRelation(a: IsoBox, b: IsoBox): -1 | 0 | 1 {
  const aBehindX = a.maxX <= b.minX + EPS;
  const bBehindX = b.maxX <= a.minX + EPS;
  const aBehindY = a.maxY <= b.minY + EPS;
  const bBehindY = b.maxY <= a.minY + EPS;

  const aBehind = (aBehindX && !bBehindY) || (aBehindY && !bBehindX);
  const bBehind = (bBehindX && !aBehindY) || (bBehindY && !aBehindX);

  if (aBehind && !bBehind) return -1;
  if (bBehind && !aBehind) return 1;
  return 0;
}
