'use client';

import { useState, type PointerEvent } from 'react';

export function ImageMagnifier({ imageData }: { imageData: string }) {
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);

  const updatePoint = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    setPoint({
      x: Math.min(100, Math.max(0, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.min(100, Math.max(0, ((event.clientY - bounds.top) / bounds.height) * 100)),
    });
  };

  return (
    <div
      className="image-magnifier-stage"
      role="region"
      onPointerMove={updatePoint}
      onPointerLeave={() => setPoint(null)}
      aria-label="Move the pointer over the page to magnify handwriting"
    >
      <img src={imageData} alt="Original handwriting for inspection" />
      {point && (
        <span
          className="image-magnifier-lens"
          aria-hidden="true"
          style={{
            left: `${point.x}%`,
            top: `${point.y}%`,
            backgroundImage: `url("${imageData}")`,
            backgroundPosition: `${point.x}% ${point.y}%`,
          }}
        />
      )}
    </div>
  );
}
