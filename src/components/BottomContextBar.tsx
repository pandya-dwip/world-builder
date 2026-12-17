import React from 'react';
import {
  AlertCircle,
  Copy,
  Eraser,
  FlipHorizontal2,
  Grid3x3,
  Move,
  Paintbrush,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { getAssetById, NATURE_BRUSH_PALETTES } from '../data/assetCatalog';
import { getGrassVariantMeta, getStoneStepMeta } from '../data/terrainCatalog';
import { TERRAIN_BRUSH_SIZES, TERRAIN_DEFINITIONS } from '../engine/terrainSystem';
import { useEditorStore } from '../store/editorStore';

export const BottomContextBar: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectedAssetId = useEditorStore((s) => s.selectedAssetId);
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId);
  const movingObjectId = useEditorStore((s) => s.movingObjectId);
  const objects = useEditorStore((s) => s.world.objects);
  const gridSnapping = useEditorStore((s) => s.gridSnapping);
  const placementMode = useEditorStore((s) => s.placementMode);
  const previewRotation = useEditorStore((s) => s.previewRotation);
  const previewFlipX = useEditorStore((s) => s.previewFlipX);
  const lastError = useEditorStore((s) => s.lastError);
  const natureBrush = useEditorStore((s) => s.natureBrush);
  const selectedTerrain = useEditorStore((s) => s.selectedTerrain);
  const terrainBrushCategory = useEditorStore((s) => s.terrainBrushCategory);
  const terrainBrushSize = useEditorStore((s) => s.terrainBrushSize);
  const terrainPaintMode = useEditorStore((s) => s.terrainPaintMode);
  const grassVariationMode = useEditorStore((s) => s.grassVariationMode);
  const selectedGrassVariant = useEditorStore((s) => s.selectedGrassVariant);
  const stoneStepVariationMode = useEditorStore((s) => s.stoneStepVariationMode);
  const selectedStoneStepVariant = useEditorStore((s) => s.selectedStoneStepVariant);

  const toggleGridSnapping = useEditorStore((s) => s.toggleGridSnapping);
  const rotatePreview = useEditorStore((s) => s.rotatePreview);
  const togglePreviewFlip = useEditorStore((s) => s.togglePreviewFlip);
  const rotateSelectedObject = useEditorStore((s) => s.rotateSelectedObject);
  const flipSelectedObject = useEditorStore((s) => s.flipSelectedObject);
  const duplicateSelectedObject = useEditorStore((s) => s.duplicateSelectedObject);
  const startMovingObject = useEditorStore((s) => s.startMovingObject);
  const deleteObject = useEditorStore((s) => s.deleteObject);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setNatureBrushConfig = useEditorStore((s) => s.setNatureBrushConfig);
  const setTerrainBrushSize = useEditorStore((s) => s.setTerrainBrushSize);
  const setTerrainPaintMode = useEditorStore((s) => s.setTerrainPaintMode);
  const clearError = useEditorStore((s) => s.clearError);

  const selectedObject = selectedObjectId
    ? objects.find((o) => o.id === selectedObjectId)
    : undefined;
  const selectedObjectAsset = selectedObject
    ? getAssetById(selectedObject.assetId)
    : undefined;
  const buildAsset = getAssetById(selectedAssetId);

  const isMoving = Boolean(movingObjectId);
  const isBuilding = activeTool === 'build' && Boolean(buildAsset);
  const isTerrain = activeTool === 'terrain';
  const isNatureBrush = activeTool === 'decorate';
  const grassMeta = getGrassVariantMeta(selectedGrassVariant);
  const stepMeta = getStoneStepMeta(selectedStoneStepVariant);
  const terrainLabel =
    terrainPaintMode === 'erase'
      ? terrainBrushCategory === 'grass_steps'
        ? 'Erase Stone Steps'
        : 'Terrain Erase (Grass)'
      : terrainBrushCategory === 'grass_steps'
        ? stoneStepVariationMode === 'auto'
          ? 'Grass + Auto Stone Steps'
          : `Grass + ${stepMeta.shortName}`
        : terrainBrushCategory === 'grass'
          ? grassVariationMode === 'auto'
            ? 'Terrain: Auto Grass'
            : `Terrain: ${grassMeta.name}`
          : `Terrain: ${TERRAIN_DEFINITIONS[selectedTerrain].label}`;
  const terrainSwatch =
    terrainPaintMode === 'erase'
      ? TERRAIN_DEFINITIONS.grass.swatchHex
      : terrainBrushCategory === 'grass' || terrainBrushCategory === 'grass_steps'
        ? grassMeta.swatchHex
        : TERRAIN_DEFINITIONS[selectedTerrain].swatchHex;

  return (
    <div className="pointer-events-none absolute right-0 bottom-4 left-0 z-10 flex flex-col items-center gap-2 px-4">
      {lastError && (
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-950/90 px-3.5 py-1.5 text-xs font-medium text-rose-200 shadow-lg backdrop-blur-md"
        >
          <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
          <span>{lastError}</span>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss error"
            className="rounded-full p-0.5 hover:bg-white/10"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#171e1a]/92 px-3 py-2 text-xs text-stone-200 shadow-2xl backdrop-blur-md">
        {/* Placement or Move Mode Controls */}
        {(isBuilding || isMoving) && (
          <>
            <div className="flex items-center gap-2 pr-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="font-semibold text-stone-100">
                {isMoving
                  ? `Moving: ${selectedObjectAsset?.name ?? 'Building'}`
                  : buildAsset?.name}
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-stone-300">
                {previewRotation}°
              </span>
            </div>

            <div className="h-4 w-px bg-white/10" />

            <button
              type="button"
              onClick={toggleGridSnapping}
              title="Toggle Grid Snapping (G)"
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                gridSnapping
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/40'
              }`}
            >
              <Grid3x3 className="h-3.5 w-3.5" />
              <span>{placementMode === 'grid' ? 'Grid Snap' : 'Free Mode'}</span>
            </button>

            {(isMoving ? selectedObjectAsset?.rotatable : buildAsset?.rotatable) && (
              <button
                type="button"
                onClick={rotatePreview}
                title="Rotate 90° (R)"
                className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 font-medium text-stone-200 transition hover:bg-white/10"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>Rotate</span>
              </button>
            )}

            {(isMoving ? selectedObjectAsset?.flippable !== false : buildAsset?.flippable !== false) && (
              <button
                type="button"
                onClick={togglePreviewFlip}
                title="Flip Horizontally (F)"
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  previewFlipX
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'bg-white/5 text-stone-200 hover:bg-white/10'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>Flip</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                isMoving ? startMovingObject(null) : setActiveTool('select')
              }
              title="Cancel (Esc)"
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-stone-400 transition hover:bg-white/10 hover:text-stone-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>Done</span>
            </button>
          </>
        )}

        {/* Nature Brush Controls */}
        {isNatureBrush && (
          <>
            <div className="flex items-center gap-2 pr-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="font-semibold text-stone-100">
                {natureBrush.mode === 'erase'
                  ? 'Nature Erase'
                  : `Nature: ${NATURE_BRUSH_PALETTES[natureBrush.palette].label}`}
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-stone-300 tabular-nums">
                R:{natureBrush.radius} • D:{natureBrush.density}
              </span>
            </div>

            <div className="h-4 w-px bg-white/10" />

            <button
              type="button"
              onClick={() =>
                setNatureBrushConfig({
                  mode: natureBrush.mode === 'paint' ? 'erase' : 'paint',
                })
              }
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                natureBrush.mode === 'erase'
                  ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
              }`}
            >
              {natureBrush.mode === 'erase' ? 'Erase Mode' : 'Scatter Mode'}
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('select')}
              title="Done (Esc)"
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-stone-400 transition hover:bg-white/10 hover:text-stone-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>Done</span>
            </button>
          </>
        )}

        {/* Terrain Painting Controls */}
        {isTerrain && (
          <>
            <div className="flex items-center gap-2 pr-1">
              <span
                className="h-3 w-3 rounded-full ring-1 ring-white/30"
                style={{ backgroundColor: terrainSwatch }}
              />
              <span className="font-semibold text-stone-100">
                {terrainLabel}
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-stone-300 tabular-nums">
                {terrainBrushSize}×{terrainBrushSize}
              </span>
            </div>

            <div className="h-4 w-px bg-white/10" />

            <button
              type="button"
              onClick={() =>
                setTerrainPaintMode(terrainPaintMode === 'paint' ? 'erase' : 'paint')
              }
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                terrainPaintMode === 'erase'
                  ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
              }`}
            >
              {terrainPaintMode === 'erase' ? (
                <>
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Erase Mode</span>
                </>
              ) : (
                <>
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>Paint Mode</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1">
              {TERRAIN_BRUSH_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setTerrainBrushSize(size)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums transition ${
                    terrainBrushSize === size
                      ? 'bg-white/15 text-white'
                      : 'bg-white/5 text-stone-400 hover:bg-white/10 hover:text-stone-200'
                  }`}
                >
                  {size}×{size}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveTool('select')}
              title="Done (Esc)"
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-stone-400 transition hover:bg-white/10 hover:text-stone-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>Done</span>
            </button>
          </>
        )}

        {/* Selected Object Controls */}
        {!isBuilding && !isMoving && !isTerrain && !isNatureBrush && selectedObject && selectedObjectAsset && (
          <>
            <div className="flex items-center gap-2 pr-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="font-semibold text-stone-100">
                {selectedObjectAsset.name}
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-stone-400 tabular-nums">
                ({selectedObject.position.gx}, {selectedObject.position.gy})
              </span>
            </div>

            <div className="h-4 w-px bg-white/10" />

            <button
              type="button"
              onClick={() => startMovingObject(selectedObject.id)}
              title="Move building"
              className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 font-medium text-stone-200 transition hover:bg-white/10"
            >
              <Move className="h-3.5 w-3.5" />
              <span>Move</span>
            </button>

            {selectedObjectAsset.rotatable && (
              <button
                type="button"
                onClick={rotateSelectedObject}
                title="Rotate 90° (R)"
                className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 font-medium text-stone-200 transition hover:bg-white/10"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>Rotate</span>
              </button>
            )}

            {selectedObjectAsset.flippable !== false && (
              <button
                type="button"
                onClick={flipSelectedObject}
                title="Flip Horizontally (F)"
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  selectedObject.flipX
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                    : 'bg-white/5 text-stone-200 hover:bg-white/10'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>Flip</span>
              </button>
            )}

            <button
              type="button"
              onClick={duplicateSelectedObject}
              title="Duplicate (Ctrl+D)"
              className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 font-medium text-stone-200 transition hover:bg-white/10"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicate</span>
            </button>

            <button
              type="button"
              onClick={() => deleteObject(selectedObject.id)}
              title="Delete object (Del)"
              className="flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-2.5 py-1 font-medium text-rose-300 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </>
        )}

        {/* Default Idle / Pan / Erase Context Hint */}
        {!isBuilding && !isMoving && !isTerrain && !isNatureBrush && !selectedObject && (
          <>
            <span className="text-stone-400">
              {activeTool === 'erase'
                ? 'Eraser active: click any building to remove it'
                : activeTool === 'move'
                  ? 'Pan active: drag to move camera, wheel to zoom'
                  : 'Click a building to select/drag • Right-drag or Space+drag to pan'}
            </span>
            <div className="h-4 w-px bg-white/10" />
            <button
              type="button"
              onClick={toggleGridSnapping}
              title="Toggle Grid Snapping (G)"
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                gridSnapping
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <Grid3x3 className="h-3.5 w-3.5" />
              <span>{placementMode === 'grid' ? 'Grid Snap' : 'Free Mode'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
