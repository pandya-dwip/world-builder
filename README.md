# Isometric World Builder

A browser-based isometric world-building sandbox built with React, TypeScript, Vite, Phaser 4.3.0, Tailwind CSS, and Zustand.

## Features (Milestone 01)

- Chunk-based isometric grass world (`2 × 2` chunks of `32 × 32` tiles, `64 × 32` px per tile)
- Camera pan (right-drag, middle-drag, Space + left-drag, Move/Pan tool) and cursor-anchored mouse wheel zoom
- Hybrid building placement (Grid Snap and Free sub-tile modes) with valid/invalid previews and footprint collision checks
- Building selection, drag/button move, 90° rotation, deletion, and Undo/Redo history
- Topological isometric depth sorting and JSON-driven Residential asset library

## Scripts

```bash
npm install
npm run dev
npm test
npm run build
```
