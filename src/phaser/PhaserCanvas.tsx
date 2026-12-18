import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { useEditorStore } from '../store/editorStore';
import { WorldScene } from './WorldScene';

export const PhaserCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeTool = useEditorStore((s) => s.activeTool);
  const movingObjectId = useEditorStore((s) => s.movingObjectId);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: container,
      backgroundColor: '#111518',
      scale: {
        mode: Phaser.Scale.NONE,
        width: container.clientWidth || window.innerWidth,
        height: container.clientHeight || window.innerHeight,
      },
      render: {
        antialias: true,
        pixelArt: false,
      },
      scene: [WorldScene],
    };

    const game = new Phaser.Game(config);

    const syncCanvasSize = () => {
      if (!container) return;
      const w = Math.floor(container.clientWidth);
      const h = Math.floor(container.clientHeight);
      if (w > 0 && h > 0 && game.scale) {
        if (game.scale.width !== w || game.scale.height !== h) {
          game.scale.resize(w, h);
        }
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(syncCanvasSize);
    });
    resizeObserver.observe(container);
    syncCanvasSize();

    return () => {
      resizeObserver.disconnect();
      game.destroy(true);
    };
  }, []);

  const cursorClass =
    activeTool === 'move'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'build' || activeTool === 'terrain' || activeTool === 'decorate' || movingObjectId
        ? 'cursor-cell'
        : activeTool === 'erase' || activeTool === 'bulkErase'
          ? 'cursor-crosshair'
          : 'cursor-default';

  return (
    <div
      ref={containerRef}
      data-testid="phaser-canvas-container"
      className={`relative h-full w-full overflow-hidden select-none ${cursorClass}`}
    />
  );
};
