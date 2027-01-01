'use client';

import { useState, useRef, useTransition, useCallback, ChangeEvent, DragEvent, ClipboardEvent } from 'react';
import type { ActionState } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DrawingCanvas, type DrawingCanvasRef } from '@/components/DrawingCanvas';
import { MathOutput } from '@/components/MathOutput';
import { AlertCircle, Check, Crop, FileImage, LoaderCircle, PenLine, Upload, X, RotateCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { ImageCropper } from './ImageCropper';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type InputMode = 'upload' | 'draw';

export function Write2MathClient() {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionState | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('draw');
  const [imageData, setImageData] = useState<string | null>(null);
  const [originalImageData, setOriginalImageData] = useState<string | null>(null);
  const [isCropping, setIsCropping] = useState(false);
  const [flatImage, setFlatImage] = useState(false);
  const [drawingData, setDrawingData] = useState<string | null>(null);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [lastConvertedImageData, setLastConvertedImageData] = useState<string | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const canvasRef = useRef<DrawingCanvasRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasSuccessfulResultRef = useRef(false);
  const lastSuccessfulResultRef = useRef<ActionState | null>(null);
  const inputVersionRef = useRef(0);

  const markInputChanged = useCallback(() => {
    inputVersionRef.current += 1;
    if (hasSuccessfulResultRef.current) {
      setIsStale(true);
      setResult((current) => current?.data ? { ...current, error: null } : current);
    } else {
      setResult(null);
      setIsStale(false);
    }
  }, []);

  const loadImageFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = e.target?.result as string;
      markInputChanged();
      setInputMode('upload');
      setImageData(data);
      setOriginalImageData(data);
      setFlatImage(false);
      setIsCropping(false);
      setDrawingData(null);
      setHasDrawing(false);
      canvasRef.current?.clear(false);
    };
    reader.readAsDataURL(file);
  }, [markInputChanged]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      loadImageFile(file);
    }
    if (event.target) {
      event.target.value = '';
    }
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      loadImageFile(file);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLElement>) => {
    const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith('image/'));
    if (file) {
      loadImageFile(file);
    }
  };

  const onDrawingChange = useCallback((isEmpty: boolean) => {
    markInputChanged();
    setHasDrawing(!isEmpty);
    if (isEmpty) {
      setDrawingData(null);
    } else {
      const currentDrawingData = canvasRef.current?.toDataURL() ?? null;
      setDrawingData(currentDrawingData);
      setImageData(null);
    }
  }, [markInputChanged]);

  const handleRemoveImage = () => {
    markInputChanged();
    setImageData(null);
    setOriginalImageData(null);
    setIsCropping(false);
  };

  const loadExample = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="220" viewBox="0 0 640 220"><rect width="100%" height="100%" fill="white"/><g fill="none" stroke="#A4161A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M58 60 L72 104 L98 104 L112 60"/><path d="M112 60 L104 112 L92 152 L76 172"/><path d="M160 96 H196 M160 128 H196"/><path d="M240 62 L286 138 M286 62 L240 138"/><path d="M296 58 L312 46 L326 58 L322 78 L298 100 L298 104 L332 104"/><path d="M386 114 H430 M408 92 V136"/><path d="M462 68 L478 52 V140"/></g></svg>`;
    markInputChanged();
    setInputMode('upload');
    const sampleImage = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    setImageData(sampleImage);
    setOriginalImageData(sampleImage);
    setFlatImage(false);
    setIsCropping(false);
    setDrawingData(null);
    setHasDrawing(false);
    canvasRef.current?.clear(false);
  };

  const downscaleDataUri = async (dataUri: string, maxDim = 1024): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const { width, height } = img;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const w = Math.round(width * scale);
        const h = Math.round(height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUri);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(dataUri);
      img.src = dataUri;
    });
  };

  const handleConversion = () => {
    let dataUri: string | null = null;

    if (inputMode === 'draw') {
      dataUri = canvasRef.current?.toDataURL() ?? null;
      setDrawingData(dataUri);
    } else if (inputMode === 'upload' && imageData) {
      dataUri = imageData;
    }

    if (dataUri) {
      const current = dataUri;
      const requestedInputVersion = inputVersionRef.current;
      const requestWasStale = isStale;
      setResult((previous) => previous?.data ? { ...previous, error: null } : previous);
      startTransition(async () => {
        try {
          const resized = await downscaleDataUri(current, 1024);
          const response = await fetch('/api/recognize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ photoDataUri: resized }),
          });
          const res: ActionState = await response.json().catch(() => ({
            data: null,
            error: `Server returned ${response.status}. Try again in a moment.`,
          }));
          const inputChangedDuringRequest = requestedInputVersion !== inputVersionRef.current;
          if (res.data) {
            hasSuccessfulResultRef.current = true;
            lastSuccessfulResultRef.current = res;
            setLastConvertedImageData(current);
            setIsStale(inputChangedDuringRequest);
            setResult(res);
          } else if (!inputChangedDuringRequest) {
            const lastSuccess = lastSuccessfulResultRef.current;
            if (lastSuccess?.data) {
              hasSuccessfulResultRef.current = true;
              setIsStale(requestWasStale);
              setResult({ ...lastSuccess, error: res.error });
            } else {
              hasSuccessfulResultRef.current = false;
              setIsStale(false);
              setResult(res);
            }
          } else if (lastSuccessfulResultRef.current?.data) {
            hasSuccessfulResultRef.current = true;
            setIsStale(true);
            setResult({ ...lastSuccessfulResultRef.current, error: res.error });
          }
        } catch {
          const lastSuccess = lastSuccessfulResultRef.current;
          if (lastSuccess?.data) {
            hasSuccessfulResultRef.current = true;
            setIsStale(requestWasStale || requestedInputVersion !== inputVersionRef.current);
            setResult({
              ...lastSuccess,
              error: "Couldn't reach the recognition server. Check your connection and try again.",
            });
          } else if (requestedInputVersion === inputVersionRef.current) {
            hasSuccessfulResultRef.current = false;
            setIsStale(false);
            setResult({
              data: null,
              error: "Couldn't reach the recognition server. Check your connection and try again.",
            });
          }
        }
      });
    }
  };

  const handleTabChange = (value: string) => {
    if (value === inputMode) return;
    markInputChanged();
    setInputMode(value as InputMode);
  };

  const isEmptyInput = (inputMode === 'upload' && !imageData) || (inputMode === 'draw' && !hasDrawing);
  const isConvertDisabled = isPending || isEmptyInput;
  const flowStep = isPending ? 1 : result?.data && !isStale ? 2 : 0;
  const currentImageDataForOutput = result?.data ? lastConvertedImageData : null;

  return (
    <>
      <ol className="workflow-steps mb-5 sm:mb-7" aria-label="Conversion progress">
        {['Write or upload', 'Convert', 'Review and copy'].map((label, index) => (
          <li
            key={label}
            data-active={flowStep === index}
            data-complete={flowStep > index}
            aria-current={flowStep === index ? 'step' : undefined}
          >
            <span>{flowStep > index ? <Check aria-hidden="true" /> : `0${index + 1}`}</span>{label}
          </li>
        ))}
      </ol>
      <div className="workspace-grid grid grid-cols-1 xl:grid-cols-12 gap-6 xl:gap-8 items-stretch">
      <section
        aria-labelledby="input-heading"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onPaste={handlePaste}
        className={`workspace-input xl:col-span-7 flex flex-col transition-colors ${
          isDragging ? 'border-primary ring-2 ring-primary/20' : 'border-border'
        } ${isPending ? 'is-converting' : ''}`}
      >
        <Tabs value={inputMode} onValueChange={handleTabChange} className="w-full flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-1.5">
            <div className="flex items-center gap-3">
              <div>
              <h2 id="input-heading" className="text-base font-semibold tracking-tight text-foreground">
                {inputMode === 'upload' ? 'Scan a page' : 'Write your math'}
              </h2>
              </div>
            </div>
            <TabsList className="h-9 p-1 bg-secondary/75 border border-border rounded">
              <TabsTrigger
                value="draw"
                className="h-7 px-3 text-sm rounded-sm touch-target text-foreground font-medium data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:border data-[state=active]:border-border data-[state=active]:font-semibold data-[state=active]:shadow-sm"
              >
                <PenLine className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Draw
              </TabsTrigger>
              <TabsTrigger
                value="upload"
                className="h-7 px-3 text-sm rounded-sm touch-target text-foreground font-medium data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:border data-[state=active]:border-border data-[state=active]:font-semibold data-[state=active]:shadow-sm"
              >
                <FileImage className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Upload
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="px-1 pt-2 flex-1 flex flex-col justify-between gap-4">
            <TabsContent value="draw" className="mt-0 flex-1">
              <DrawingCanvas ref={canvasRef} onDrawingChange={onDrawingChange} onTrySample={loadExample} />
            </TabsContent>
            <TabsContent value="upload" className="mt-0 flex-1">
              <div
                className={`upload-stage flex flex-col items-center justify-center p-4 sm:p-6 border border-dashed rounded-sm h-[clamp(18rem,40vh,30rem)] relative transition-colors paper-sheet ${
                  !imageData ? 'upload-empty' : ''
                } ${
                  isDragging ? 'border-primary bg-primary/5' : 'border-border bg-muted/50'
                }`}
              >
                <input
                  id="file-upload"
                  type="file"
                  className="sr-only"
                  accept="image/*"
                  onChange={handleFileChange}
                  ref={fileInputRef}
                  aria-label="Upload handwritten math image"
                />
                {imageData && isCropping ? (
                  <ImageCropper
                    imageData={imageData}
                    onCancel={() => setIsCropping(false)}
                    onApply={(croppedImage) => {
                      markInputChanged();
                      setImageData(croppedImage);
                      setIsCropping(false);
                    }}
                  />
                ) : imageData ? (
                  <>
                    <img src={imageData} alt="Uploaded handwritten math page" className={`upload-image-3d max-h-full max-w-full object-contain rounded${flatImage ? ' is-flat' : ''}`} />
                    <div className="absolute top-3 right-3 flex flex-wrap justify-end gap-2">
                      <Button type="button" variant="outline" size="sm" className="touch-target h-9 bg-card border-border" aria-pressed={flatImage} onClick={() => setFlatImage((current) => !current)}>
                        {flatImage ? '3D view' : 'Flat view'}
                      </Button>
                      {imageData === originalImageData ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="touch-target h-9 bg-card border-border"
                          onClick={() => setIsCropping(true)}
                        >
                          <Crop className="mr-1.5 h-4 w-4" aria-hidden="true" />
                          Crop
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="touch-target h-9 bg-card border-border"
                          onClick={() => {
                            markInputChanged();
                            setImageData(originalImageData);
                          }}
                        >
                          Reset crop
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="touch-target h-9 w-9 bg-card border-border"
                        aria-label="Change uploaded image"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <RotateCw className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="touch-target h-9 w-9"
                        aria-label="Remove uploaded image"
                        onClick={() => setConfirmRemoveOpen(true)}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Upload className="w-10 h-10 text-primary mb-3" aria-hidden="true" />
                    <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} className="border-primary bg-card text-primary font-medium touch-target">
                      Choose a page image
                    </Button>
                    <p className="text-sm font-medium text-foreground mt-3 text-center">
                      Drop a full page, paste it, or browse files
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 text-center">
                      Upload a page of working. We’ll keep its lines in order.
                    </p>
                  </>
                )}
              </div>
            </TabsContent>

            <Button
              type="button"
              onClick={handleConversion}
              disabled={isConvertDisabled}
              title={isEmptyInput ? 'Draw or upload an equation first' : undefined}
              className="convert-cta w-full h-11 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-secondary disabled:text-secondary-foreground disabled:border disabled:border-border disabled:opacity-100"
            >
              {isPending && <LoaderCircle className="mr-2 h-4 w-4 animate-spin conversion-spinner" aria-hidden="true" />}
              {isPending ? 'Converting…' : inputMode === 'upload' ? 'Convert page to LaTeX' : 'Convert writing to LaTeX'}
            </Button>
            <div className="min-h-[1rem] text-center text-xs text-muted-foreground" role="status">
              {isEmptyInput && !isPending
                ? inputMode === 'upload'
                  ? 'Choose or drop a page image to enable Convert.'
                  : 'Draw your equation on the canvas to enable Convert.'
                : ''}
            </div>
          </div>
        </Tabs>
      </section>

      <section
        aria-labelledby="output-heading"
        aria-busy={isPending}
        className="workspace-output xl:col-span-5 flex flex-col"
      >
        <div className="px-1 py-2">
          <h2 id="output-heading" className="text-lg font-semibold tracking-tight text-foreground">
            Typeset output
          </h2>
        </div>

        <div className="result-live-region flex flex-1 flex-col gap-4" aria-live="polite" aria-atomic="false">
          {result?.data && (
            <p className={`result-state ${isStale ? 'result-state-stale' : ''}`} role="status">
              {isStale ? 'Canvas changed. Convert again to update.' : result?.error ? 'Could not update the result.' : isPending ? 'Converting…' : result.data.lineCount ? `Converted ${result.data.lineCount} ${result.data.lineCount === 1 ? 'line' : 'lines'}.${result.data.recognitionWarning ? ' Recognition flagged this result for review.' : ' Review each line before copying.'}` : result.data.recognitionWarning ? 'Converted. Recognition flagged this result for review.' : 'Converted. Review before copying.'}
            </p>
          )}

          {isPending && (
            <div className="conversion-progress" role="status" aria-live="polite">
              <div className="conversion-progress-mark" aria-hidden="true">Σ</div>
              <div className="conversion-progress-copy">
                <strong>Reading your handwriting</strong>
                <span>Finding symbols and line breaks…</span>
              </div>
              <div className="conversion-progress-beacon" aria-hidden="true"><span /></div>
              <p>This can take a few seconds, especially for a full page.</p>
            </div>
          )}

          {!isPending && result?.error && (
            <Alert variant="destructive" className="border-destructive/60 bg-destructive/5 text-destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle className="font-semibold">{result.data ? 'Could not update result' : 'Couldn’t convert equation'}</AlertTitle>
              <AlertDescription className="text-sm">{result.error}</AlertDescription>
            </Alert>
          )}

          <div className={`result-live-content flex-1 ${isPending || isStale ? 'result-content-dimmed' : ''}`}>
            <MathOutput
              output={result?.data ?? null}
              imageData={currentImageDataForOutput}
              onClarificationSelect={(clarification) => {
                setResult((previous) => previous?.data
                  ? { ...previous, data: { ...previous.data, latexExpression: clarification, clarificationNeeded: false, possibleClarifications: [] } }
                  : previous);
              }}
            />
          </div>
        </div>
      </section>
      </div>
      <AlertDialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this uploaded page?</AlertDialogTitle>
            <AlertDialogDescription>
              The image will be cleared from this page. You can upload it again at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep page</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveImage}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
