'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';

interface ImageCropperProps {
  imageData: string;
  onCancel: () => void;
  onApply: (croppedImage: string) => void;
}

interface CropSelection {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function ImageCropper({ imageData, onCancel, onApply }: ImageCropperProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [selection, setSelection] = useState<CropSelection | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateFrameSize = () => {
      const image = imageRef.current;
      if (!image?.naturalWidth || !image.naturalHeight) return;
      const scale = Math.min(
        stage.clientWidth / image.naturalWidth,
        stage.clientHeight / image.naturalHeight,
        1,
      );
      setFrameSize({
        width: Math.max(1, Math.round(image.naturalWidth * scale)),
        height: Math.max(1, Math.round(image.naturalHeight * scale)),
      });
    };

    const observer = new ResizeObserver(updateFrameSize);
    observer.observe(stage);
    updateFrameSize();
    return () => observer.disconnect();
  }, [imageData]);

  const pointFromEvent = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    };
  };

  const selectionBetween = (start: { x: number; y: number }, end: { x: number; y: number }): CropSelection => ({
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  });

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    setDragStart(point);
    setSelection({ x: point.x, y: point.y, width: 0, height: 0 });
    setError('');
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    setSelection(selectionBetween(dragStart, pointFromEvent(event)));
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart) setSelection(selectionBetween(dragStart, pointFromEvent(event)));
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragStart(null);
  };

  const applyCrop = () => {
    if (!selection || selection.width < 0.015 || selection.height < 0.015) return;

    const image = new Image();
    image.onload = () => {
      const sx = Math.min(image.naturalWidth - 1, Math.round(selection.x * image.naturalWidth));
      const sy = Math.min(image.naturalHeight - 1, Math.round(selection.y * image.naturalHeight));
      const sw = Math.min(image.naturalWidth - sx, Math.max(1, Math.round(selection.width * image.naturalWidth)));
      const sh = Math.min(image.naturalHeight - sy, Math.max(1, Math.round(selection.height * image.naturalHeight)));
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const context = canvas.getContext('2d');
      if (!context) {
        setError('Could not prepare this crop. Try another image.');
        return;
      }
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, sw, sh);
      context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
      onApply(canvas.toDataURL('image/png'));
    };
    image.onerror = () => setError('Could not read this image. Try uploading it again.');
    image.src = imageData;
  };

  const canApply = !!selection && selection.width >= 0.015 && selection.height >= 0.015;

  return (
    <div className="image-cropper" aria-label="Crop uploaded page">
      <p id="crop-instructions" className="text-sm font-medium text-foreground">
        Drag around the part of the page you want to recognize.
      </p>
      <div className="image-cropper-stage" ref={stageRef}>
        <div
          className="image-cropper-frame"
          style={{ width: frameSize.width, height: frameSize.height }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-describedby="crop-instructions"
          role="group"
          aria-label="Drag to select a crop area"
        >
          <img ref={imageRef} src={imageData} alt="Page to crop" draggable={false} onLoad={() => {
            const stage = stageRef.current;
            const image = imageRef.current;
            if (!stage || !image?.naturalWidth || !image.naturalHeight) return;
            const scale = Math.min(stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight, 1);
            setFrameSize({ width: Math.max(1, Math.round(image.naturalWidth * scale)), height: Math.max(1, Math.round(image.naturalHeight * scale)) });
          }} />
          {selection && (
            <div
              className="image-cropper-selection"
              style={{
                left: `${selection.x * 100}%`,
                top: `${selection.y * 100}%`,
                width: `${selection.width * 100}%`,
                height: `${selection.height * 100}%`,
              }}
            />
          )}
        </div>
      </div>
      <div className="image-cropper-actions">
        <span className="text-xs text-muted-foreground" role="status" aria-live="polite">
          {error || (canApply ? 'Selection ready' : 'Select an area to enable crop')}
        </span>
        <div className="flex shrink-0 gap-2">
          <Button type="button" variant="outline" className="touch-target" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" className="touch-target" disabled={!canApply} onClick={applyCrop}>
            Apply crop
          </Button>
        </div>
      </div>
    </div>
  );
}
