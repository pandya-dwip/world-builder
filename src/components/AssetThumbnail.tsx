import React from 'react';
import type { AssetDefinition } from '../types/world';

interface AssetThumbnailProps {
  asset: AssetDefinition;
  className?: string;
  imageClassName?: string;
}

/**
 * Renders any catalog asset cleanly at its original aspect ratio with transparent support,
 * compositing attached road markings overlays and slicing walking-cycle sprite strips to frame 0.
 */
export const AssetThumbnail: React.FC<AssetThumbnailProps> = ({
  asset,
  className = '',
  imageClassName = '',
}) => {
  if (asset.animation && asset.animation.frames > 1) {
    const frames = asset.animation.frames;
    const aspectRatio = `${asset.animation.frameWidth} / ${asset.animation.frameHeight}`;
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center ${className}`}
      >
        <div
          role="img"
          aria-label={asset.name}
          className={`max-h-full max-w-full shrink-0 bg-no-repeat ${imageClassName}`}
          style={{
            aspectRatio,
            height: '100%',
            width: 'auto',
            backgroundImage: `url("${asset.image}")`,
            backgroundSize: `${frames * 100}% 100%`,
            backgroundPosition: '0% 0%',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center ${className}`}
    >
      <img
        src={asset.image}
        alt={asset.name}
        loading="lazy"
        className={`max-h-full max-w-full object-contain ${imageClassName}`}
        draggable={false}
      />
      {asset.markingsOverlay && (
        <img
          src={asset.markingsOverlay}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className={`pointer-events-none absolute inset-0 m-auto max-h-full max-w-full object-contain ${imageClassName}`}
          draggable={false}
        />
      )}
    </div>
  );
};
