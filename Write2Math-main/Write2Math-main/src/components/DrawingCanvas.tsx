'use client';

import { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { Button } from '@/components/ui/button';
import { Eraser, Pen } from 'lucide-react';

export interface DrawingCanvasRef {
  toDataURL: () => string;
  clear: () => void;
}

interface DrawingCanvasProps {
  onDrawingChange: (isEmpty: boolean) => void;
}

export const DrawingCanvas = forwardRef<DrawingCanvasRef, DrawingCanvasProps>(({ onDrawingChange }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isEmpty, setIsEmpty] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // For high-DPI displays
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.offsetWidth * dpr;
    canvas.height = canvas.offsetHeight * dpr;

    const context = canvas.getContext('2d');
    if (!context) return;
    
    context.scale(dpr, dpr);
    context.lineCap = 'round';
    context.strokeStyle = '#000'; // Black ink
    context.lineWidth = 2.5;
    contextRef.current = context;

    // Set a white background
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    onDrawingChange(true);
  }, [onDrawingChange]);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const { offsetX, offsetY } = getCoords(e);
    contextRef.current?.beginPath();
    contextRef.current?.moveTo(offsetX, offsetY);
    setIsDrawing(true);
    if (isEmpty) {
      setIsEmpty(false);
      onDrawingChange(false);
    }
  };

  const finishDrawing = () => {
    contextRef.current?.closePath();
    setIsDrawing(false);
    if(isEmpty) {
        setIsEmpty(false);
        onDrawingChange(false);
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const { offsetX, offsetY } = getCoords(e);
    contextRef.current?.lineTo(offsetX, offsetY);
    contextRef.current?.stroke();
    if (isEmpty) {
      setIsEmpty(false);
      onDrawingChange(false);
    }
  };

  const getCoords = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { offsetX: 0, offsetY: 0 };
    const rect = canvas.getBoundingClientRect();
    // Mouse
    if ('clientX' in event) {
      const me = event as React.MouseEvent<HTMLCanvasElement>;
      return { offsetX: me.clientX - rect.left, offsetY: me.clientY - rect.top };
    }
    // Touch
    const te = event as React.TouchEvent<HTMLCanvasElement>;
    const t = te.touches[0] ?? te.changedTouches[0];
    return { offsetX: t.clientX - rect.left, offsetY: t.clientY - rect.top };
  }

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (canvas && context) {
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      setIsEmpty(true);
      onDrawingChange(true);
    }
  };

  useImperativeHandle(ref, () => ({
    toDataURL: () => {
      return canvasRef.current?.toDataURL('image/png') || '';
    },
    clear: clearCanvas,
  }));

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        onMouseDown={startDrawing}
        onMouseUp={finishDrawing}
        onMouseMove={draw}
        onMouseLeave={finishDrawing}
        onTouchStart={startDrawing}
        onTouchEnd={finishDrawing}
        onTouchMove={draw}
        className="w-full h-80 bg-white rounded-lg border cursor-crosshair touch-none"
      />
      {isEmpty && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center text-muted-foreground pointer-events-none">
          <Pen className="mr-2 h-5 w-5" />
          <span>Draw your equation here</span>
        </div>
      )}
      <Button variant="ghost" size="icon" onClick={clearCanvas} className="absolute top-2 right-2">
        <Eraser className="h-5 w-5" />
        <span className="sr-only">Clear canvas</span>
      </Button>
    </div>
  );
});

DrawingCanvas.displayName = 'DrawingCanvas';
