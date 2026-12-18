import React from 'react';
import {
  Copy,
  FlipHorizontal2,
  Layers,
  Lock,
  Move,
  Puzzle,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  getAssetById,
  getCategoryLabel,
  getSubcategoryLabel,
} from '../data/assetCatalog';
import { getRotatedFootprint } from '../engine/isoMath';
import { rotationToIsoDirection } from '../engine/roadSystem';
import { useEditorStore } from '../store/editorStore';
import { AssetThumbnail } from './AssetThumbnail';
import type { WorldObject } from '../types/world';

interface ObjectPropertiesProps {
  object: WorldObject;
}

export const ObjectProperties: React.FC<ObjectPropertiesProps> = ({ object }) => {
  const movingObjectId = useEditorStore((s) => s.movingObjectId);
  const rotateSelectedObject = useEditorStore((s) => s.rotateSelectedObject);
  const flipSelectedObject = useEditorStore((s) => s.flipSelectedObject);
  const setObjectScale = useEditorStore((s) => s.setObjectScale);
  const toggleObjectLock = useEditorStore((s) => s.toggleObjectLock);
  const startMovingObject = useEditorStore((s) => s.startMovingObject);
  const duplicateSelectedObject = useEditorStore((s) => s.duplicateSelectedObject);
  const deleteObject = useEditorStore((s) => s.deleteObject);

  const asset = getAssetById(object.assetId);
  if (!asset) {
    return (
      <div className="p-4 text-xs text-slate-400">
        Asset definition unavailable for <code className="text-slate-200">{object.assetId}</code>.
      </div>
    );
  }

  const effectiveFootprint = getRotatedFootprint(asset.footprint, object.rotation);
  const scale = object.scale ?? 1;
  const isLocked = Boolean(object.locked);
  const isCluster = asset.assetType === 'cluster';
  const isModular = asset.assetType === 'modular';
  const isMoving = movingObjectId === object.id;
  const categoryLabel = asset.subcategory
    ? `${getCategoryLabel(asset.category)} / ${getSubcategoryLabel(asset.subcategory)}`
    : getCategoryLabel(asset.category);

  return (
    <div data-testid="object-properties" className="flex-1 space-y-4 overflow-y-auto p-3.5">
      {/* Header Identity Card */}
      <div className="flex items-start gap-3 rounded-lg border border-[#242b33] bg-[#161b20] p-2.5">
        <div className="bg-asset-thumb flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-[#272f38] p-1.5">
          <AssetThumbnail asset={asset} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xs font-semibold text-slate-100">
            {asset.name}
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-emerald-400">
            {categoryLabel}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 rounded bg-[#222931] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
              {isCluster && <Layers className="h-2.5 w-2.5 text-amber-300" />}
              {isModular && <Puzzle className="h-2.5 w-2.5 text-sky-300" />}
              {isCluster ? 'Cluster' : isModular ? 'Modular' : 'Individual'}
            </span>
            {isLocked && (
              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                <Lock className="h-2.5 w-2.5" />
                Locked
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Placement & Geometry Details */}
      <div className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
          Placement & Footprint
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded border border-[#1f252c] bg-[#161b20] px-2.5 py-1.5">
            <span className="block text-[10px] text-slate-500">Grid Position</span>
            <span className="font-mono text-[11px] font-medium text-slate-200">
              ({object.position.gx}, {object.position.gy})
            </span>
          </div>
          <div className="rounded border border-[#1f252c] bg-[#161b20] px-2.5 py-1.5">
            <span className="block text-[10px] text-slate-500">Footprint</span>
            <span className="font-medium tabular-nums text-slate-200">
              {effectiveFootprint.width}×{effectiveFootprint.height} tiles
            </span>
          </div>
          <div className="rounded border border-[#1f252c] bg-[#161b20] px-2.5 py-1.5">
            <span className="block text-[10px] text-slate-500">Placement</span>
            <span className="font-medium capitalize text-slate-200">
              {object.placementMode}
            </span>
          </div>
          <div className="rounded border border-[#1f252c] bg-[#161b20] px-2.5 py-1.5">
            <span className="block text-[10px] text-slate-500">Ground Anchor</span>
            <span className="font-mono text-[10.5px] text-slate-200">
              {asset.anchorMode === 'center' ? 'Center' : 'Bottom'} ({asset.anchor.x.toFixed(2)},{' '}
              {asset.anchor.y.toFixed(2)})
            </span>
          </div>
        </div>

        {(object.position.offsetX !== undefined || object.position.offsetY !== undefined) && (
          <div className="flex items-center justify-between rounded border border-[#1f252c] bg-[#161b20] px-2.5 py-1.5 text-[11px]">
            <span className="text-slate-400">Sub-tile Offset</span>
            <span className="font-mono text-slate-200">
              dx {(object.position.offsetX ?? 0).toFixed(2)}, dy{' '}
              {(object.position.offsetY ?? 0).toFixed(2)}
            </span>
          </div>
        )}
      </div>

      {/* Transform Controls */}
      <div className="space-y-3 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
          Transform
        </div>

        {/* Scale */}
        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-slate-400">Scale</span>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold tabular-nums text-slate-200">
                {Math.round(scale * 100)}%
              </span>
              {scale !== 1 && !isLocked && (
                <button
                  type="button"
                  onClick={() => setObjectScale(object.id, 1)}
                  title="Reset scale to 100%"
                  aria-label="Reset scale"
                  className="rounded p-0.5 text-slate-400 hover:bg-[#1f262d] hover:text-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.05}
            value={scale}
            disabled={isLocked}
            onChange={(e) => setObjectScale(object.id, Number(e.target.value))}
            aria-label="Object scale"
            className="w-full accent-emerald-500 disabled:opacity-40"
          />
        </div>

        {/* Rotation & Flip */}
        {(asset.rotatable || asset.flippable !== false) && (
          <div className="grid grid-cols-2 gap-1.5">
            {asset.rotatable && (
              <button
                type="button"
                disabled={isLocked}
                onClick={rotateSelectedObject}
                title="Rotate 90° (R)"
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#283038] bg-[#171c21] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-[#20272e] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>
                  {asset.directionTextures
                    ? `Facing ${rotationToIsoDirection(object.rotation)}`
                    : asset.orientationVariants?.length
                      ? 'Cycle Variant (R)'
                      : `Rotate (${object.rotation}°)`}
                </span>
              </button>
            )}

            {asset.flippable !== false && (
              <button
                type="button"
                disabled={isLocked}
                onClick={flipSelectedObject}
                title="Flip Horizontally (F)"
                aria-pressed={Boolean(object.flipX)}
                className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  object.flipX
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#283038] bg-[#171c21] text-slate-200 hover:bg-[#20272e]'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>{object.flipX ? 'Flipped' : 'Flip'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2 rounded-lg border border-[#222930] bg-[#111519] p-3">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
          Actions
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isLocked}
            onClick={() => startMovingObject(isMoving ? null : object.id)}
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isMoving
                ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                : 'border-[#283038] bg-[#171c21] text-slate-200 hover:bg-[#20272e]'
            }`}
          >
            <Move className="h-3.5 w-3.5" />
            <span>{isMoving ? 'Placing...' : 'Move'}</span>
          </button>

          <button
            type="button"
            onClick={duplicateSelectedObject}
            title="Duplicate (Ctrl+D)"
            className="flex items-center justify-center gap-1.5 rounded-md border border-[#283038] bg-[#171c21] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-[#20272e]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Duplicate</span>
          </button>

          <button
            type="button"
            onClick={() => toggleObjectLock(object.id)}
            aria-pressed={isLocked}
            data-testid="inspector-lock-toggle"
            className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
              isLocked
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-[#283038] bg-[#171c21] text-slate-200 hover:bg-[#20272e]'
            }`}
          >
            {isLocked ? (
              <>
                <Unlock className="h-3.5 w-3.5" />
                <span>Unlock</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span>Lock</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isLocked}
            onClick={() => deleteObject(object.id)}
            title="Delete (Del)"
            data-testid="inspector-delete-button"
            className="flex items-center justify-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
};
