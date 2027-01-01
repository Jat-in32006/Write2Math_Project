'use client';

import { useRef, useEffect, useState, useImperativeHandle, forwardRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Eraser, Pen, Undo2, Redo2 } from 'lucide-react';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/hooks/use-toast';

export interface DrawingCanvasRef {
  toDataURL: () => string;
  clear: (undoable?: boolean) => void;
}

interface DrawingCanvasProps {
  onDrawingChange: (isEmpty: boolean) => void;
  onTrySample: () => void;
}

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  width: number;
  erase?: boolean;
}

type NibSize = 'fine' | 'medium';

const NIB_WIDTHS: Record<NibSize, number> = {
  fine: 2.25,
  medium: 4,
};

const INK_COLOR = '#A4161A';

export const DrawingCanvas = forwardRef<DrawingCanvasRef, DrawingCanvasProps>(({ onDrawingChange, onTrySample }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const undoHistoryRef = useRef<Stroke[][]>([[]]);
  const redoHistoryRef = useRef<Stroke[][]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const onDrawingChangeRef = useRef(onDrawingChange);
  const [isEmpty, setIsEmpty] = useState(true);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [eraser, setEraser] = useState(false);
  const [nibSize, setNibSize] = useState<NibSize>('fine');
  const { toast } = useToast();

  useEffect(() => {
    onDrawingChangeRef.current = onDrawingChange;
  }, [onDrawingChange]);

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);

    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = INK_COLOR;
    context.fillStyle = INK_COLOR;

    for (const stroke of strokesRef.current) {
      if (stroke.points.length === 0) continue;
      context.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
      context.lineWidth = stroke.width;
      if (stroke.points.length === 1) {
        context.beginPath();
        context.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      context.beginPath();
      context.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        context.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      context.stroke();
    }
    context.globalCompositeOperation = 'source-over';
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;
    contextRef.current = context;

    redrawCanvas();

    const observer = new ResizeObserver(() => {
      redrawCanvas();
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
    };
  }, [redrawCanvas]);

  const getCoords = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const context = contextRef.current;
    if (!context) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const point = getCoords(e);
    const width = eraser ? 18 : NIB_WIDTHS[nibSize];
    activeStrokeRef.current = { points: [point], width: eraser ? 18 : width, erase: eraser };
    context.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';

    context.fillStyle = INK_COLOR;
    context.strokeStyle = INK_COLOR;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.arc(point.x, point.y, width / 2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(point.x, point.y);

    if (isEmpty) {
      setIsEmpty(false);
      onDrawingChangeRef.current(false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    const context = contextRef.current;
    if (!context) return;

    const point = getCoords(e);
    activeStrokeRef.current.points.push(point);
    context.globalCompositeOperation = activeStrokeRef.current.erase ? 'destination-out' : 'source-over';
    context.lineTo(point.x, point.y);
    context.stroke();
    context.globalCompositeOperation = 'source-over';
  };

  const commitStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointerIdRef.current = null;
    contextRef.current?.closePath();

    if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
      strokesRef.current.push(activeStrokeRef.current);
      undoHistoryRef.current.push([...strokesRef.current]);
      redoHistoryRef.current = [];
      activeStrokeRef.current = null;
      setCanUndo(true);
      setCanRedo(false);
      setIsEmpty(false);
      onDrawingChangeRef.current(false);
    }
  };

  const clearCanvas = useCallback((undoable = true) => {
    if (undoable && strokesRef.current.length === 0) return;
    strokesRef.current = [];
    if (undoable) {
      undoHistoryRef.current.push([]);
    } else {
      undoHistoryRef.current = [[]];
    }
    redoHistoryRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    redrawCanvas();
    setCanUndo(undoHistoryRef.current.length > 1);
    setCanRedo(false);
    setIsEmpty(true);
    onDrawingChangeRef.current(true);
  }, [redrawCanvas]);

  const undoLastStroke = () => {
    if (undoHistoryRef.current.length <= 1) return;
    redoHistoryRef.current.push([...strokesRef.current]);
    undoHistoryRef.current.pop();
    strokesRef.current = [...undoHistoryRef.current[undoHistoryRef.current.length - 1]];
    redrawCanvas();
    const emptyNow = undoHistoryRef.current[undoHistoryRef.current.length - 1].length === 0;
    setCanUndo(undoHistoryRef.current.length > 1);
    setCanRedo(redoHistoryRef.current.length > 0);
    setIsEmpty(emptyNow);
    onDrawingChangeRef.current(emptyNow);
  };

  const redoLastStroke = () => {
    const nextState = redoHistoryRef.current.pop();
    if (!nextState) return;
    strokesRef.current = [...nextState];
    undoHistoryRef.current.push([...nextState]);
    redrawCanvas();
    setCanUndo(undoHistoryRef.current.length > 1);
    setCanRedo(redoHistoryRef.current.length > 0);
    const emptyNow = nextState.length === 0;
    setIsEmpty(emptyNow);
    onDrawingChangeRef.current(emptyNow);
  };

  useImperativeHandle(ref, () => ({
    toDataURL: () => {
      const canvas = canvasRef.current;
      if (!canvas) return '';
      // Export solid white background without CSS drafting dots so OCR sees clean ink
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = canvas.width;
      exportCanvas.height = canvas.height;
      const exportCtx = exportCanvas.getContext('2d');
      if (!exportCtx) return canvas.toDataURL('image/png');
      exportCtx.fillStyle = '#ffffff';
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      exportCtx.drawImage(canvas, 0, 0);
      return exportCanvas.toDataURL('image/png');
    },
    clear: clearCanvas,
  }), [clearCanvas]);

  const clearWithUndo = () => {
    if (isEmpty) return;
    clearCanvas(true);
    toast({
      title: 'Canvas cleared',
      action: (
        <ToastAction altText="Undo clearing the canvas" onClick={undoLastStroke}>
          Undo
        </ToastAction>
      ),
    });
  };

  return (
    <div className="paper-sheet overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-muted">
        <div className="inline-flex items-center gap-1 rounded bg-[#D3D3D3]/70 p-0.5" role="group" aria-label="Nib thickness">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setNibSize('fine')}
            aria-pressed={nibSize === 'fine'}
            className={`h-8 px-3 text-sm touch-target rounded-sm ${
              nibSize === 'fine'
                ? 'bg-white text-[#660708] border-2 border-primary font-semibold shadow-sm hover:bg-white'
                : 'border border-transparent text-foreground font-medium hover:text-foreground'
            }`}
          >
            Fine <span className="pen-width-sample pen-width-sample-fine" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setNibSize('medium')}
            aria-pressed={nibSize === 'medium'}
            className={`h-8 px-3 text-sm touch-target rounded-sm ${
              nibSize === 'medium'
                ? 'bg-white text-[#660708] border-2 border-primary font-semibold shadow-sm hover:bg-white'
                : 'border border-transparent text-foreground font-medium hover:text-foreground'
            }`}
          >
            Medium <span className="pen-width-sample pen-width-sample-medium" aria-hidden="true" />
          </Button>
        </div>

        <div className="inline-flex items-center gap-1.5">
          <Button type="button" variant="ghost" size="sm" onClick={() => setEraser(false)} aria-pressed={!eraser} aria-label="Use pen" className={`tool-toggle h-9 w-9 p-0 text-sm touch-target ${!eraser ? 'is-selected' : ''}`}><Pen className="h-4 w-4" aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setEraser(true)} aria-pressed={eraser} aria-label="Use eraser" className={`tool-toggle h-9 w-9 p-0 text-sm touch-target ${eraser ? 'is-selected' : ''}`}><Eraser className="h-4 w-4" aria-hidden="true" /></Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={undoLastStroke}
            disabled={!canUndo}
            aria-label="Undo last canvas action"
            className="h-8 px-3 text-sm font-medium text-foreground hover:text-foreground disabled:text-foreground disabled:opacity-100 touch-target"
          >
            <Undo2 className="h-4 w-4 mr-1.5" aria-hidden="true" />
            Undo
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={redoLastStroke} disabled={!canRedo} aria-label="Redo last canvas action" className="h-8 px-3 text-sm font-medium text-foreground disabled:text-foreground disabled:opacity-100 touch-target"><Redo2 className="h-4 w-4 mr-1.5" aria-hidden="true" />Redo</Button>
          <span className="canvas-tool-divider" aria-hidden="true" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearWithUndo}
            disabled={isEmpty}
            aria-label="Clear canvas"
            className="h-8 px-3 text-sm font-medium text-foreground hover:text-foreground disabled:text-foreground disabled:opacity-100 touch-target"
          >
            <Eraser className="h-4 w-4 mr-1.5" aria-hidden="true" />
            Clear
          </Button>
        </div>
      </div>

      <div className="relative drafting-grid">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={commitStroke}
          onPointerCancel={commitStroke}
          className="w-full h-[clamp(24rem,55vh,38rem)] block cursor-crosshair touch-none"
          role="img"
          tabIndex={0}
          aria-label="Drawing area for handwritten math. Use a mouse, touch, or stylus to write. To type instead, use the Or type LaTeX directly link."
        >
          Drawing canvas for handwritten math expressions. Use a mouse, touch, or stylus to draw, or switch to the Upload tab to choose an image file.
        </canvas>
        {isEmpty && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none px-4 text-center">
            <div className="canvas-empty-prompt flex flex-col items-center gap-2 text-foreground">
              <span className="text-sm font-semibold">Write an equation here, like x² + 3x = 0</span>
              <button
                type="button"
                className="canvas-sample-link pointer-events-auto text-sm font-semibold text-primary underline underline-offset-4"
                onClick={onTrySample}
              >
                Try a sample
              </button>
              <span className="text-xs text-muted-foreground">Or use the controls above to upload, paste, or drop a page.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

DrawingCanvas.displayName = 'DrawingCanvas';
