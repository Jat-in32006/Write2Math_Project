'use client';

import { useState, useRef, useTransition, ChangeEvent } from 'react';
import { ActionState, getLatexFromImage } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DrawingCanvas, type DrawingCanvasRef } from '@/components/DrawingCanvas';
import { MathOutput } from '@/components/MathOutput';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, FileImage, PenLine, Sparkles, Upload, X, RotateCw, Sigma } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';

type InputMode = 'upload' | 'draw';

export function Write2MathClient() {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionState | null>(null);
  const [inputMode, setInputMode] = useState<InputMode>('draw');
  const [imageData, setImageData] = useState<string | null>(null);
  const [drawingData, setDrawingData] = useState<string | null>(null);
  const [hasDrawing, setHasDrawing] = useState(false);
  
  const canvasRef = useRef<DrawingCanvasRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const data = e.target?.result as string;
        setImageData(data);
        setDrawingData(null);
        setResult(null);
        setHasDrawing(false);
        if(canvasRef.current) {
          canvasRef.current.clear();
        }
      };
      reader.readAsDataURL(file);
    }
     // Reset file input to allow re-uploading the same file
    if(event.target) {
      event.target.value = '';
    }
  };

  const onDrawingChange = (isEmpty: boolean) => {
    setHasDrawing(!isEmpty);
    setResult(null);
    if(isEmpty) {
      setDrawingData(null);
    } else {
        const currentDrawingData = canvasRef.current?.toDataURL() ?? null;
        setDrawingData(currentDrawingData);
        setImageData(null);
    }
  }
  
  const handleRemoveImage = () => {
    setImageData(null);
    setResult(null);
  }

  const downscaleDataUri = async (dataUri: string, maxDim = 384): Promise<string> => {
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
      setResult(null); // Reset previous results before new conversion
      startTransition(async () => {
        const resized = await downscaleDataUri(current, 384);
        const res = await getLatexFromImage(resized);
        setResult(res);
      });
    }
  };

  const handleTabChange = (value: string) => {
    setInputMode(value as InputMode);
    setResult(null);
  }

  const isConvertDisabled = isPending || (inputMode === 'upload' && !imageData) || (inputMode === 'draw' && !hasDrawing);
  const currentImageDataForOutput = inputMode === 'draw' ? drawingData : imageData;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
      <Card>
        <CardHeader>
          <CardTitle>Input</CardTitle>
          <CardDescription>Provide a handwritten math expression by drawing or uploading an image.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={inputMode} onValueChange={handleTabChange} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="draw"><PenLine className="mr-2 h-4 w-4" />Draw</TabsTrigger>
              <TabsTrigger value="upload"><FileImage className="mr-2 h-4 w-4" />Upload</TabsTrigger>
            </TabsList>
            <TabsContent value="draw">
              <DrawingCanvas ref={canvasRef} onDrawingChange={onDrawingChange} />
            </TabsContent>
            <TabsContent value="upload">
              <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-lg h-80 relative bg-muted/20">
                {imageData ? (
                  <>
                    <img src={imageData} alt="Uploaded expression" className="max-h-full max-w-full object-contain rounded-md"/>
                    <div className="absolute top-2 right-2 flex gap-2">
                      <Button variant="outline" size="icon" asChild>
                        <label htmlFor="file-upload-change" className="cursor-pointer">
                          <RotateCw className="h-4 w-4" />
                          <span className="sr-only">Change Image</span>
                        </label>
                      </Button>
                      <input id="file-upload-change" type="file" className="sr-only" accept="image/*" onChange={handleFileChange} ref={fileInputRef}/>

                      <Button variant="destructive" size="icon" onClick={handleRemoveImage}>
                        <X className="h-4 w-4" />
                        <span className="sr-only">Remove Image</span>
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Upload className="w-12 h-12 text-muted-foreground mb-4" />
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <Button asChild variant="link">
                        <span>Choose an image</span>
                      </Button>
                      <input id="file-upload" type="file" className="sr-only" accept="image/*" onChange={handleFileChange} ref={fileInputRef}/>
                    </label>
                    <p className="text-xs text-muted-foreground mt-1">PNG, JPG, GIF up to 10MB</p>
                  </>
                )}
              </div>
            </TabsContent>
          </Tabs>
          <Button onClick={handleConversion} disabled={isConvertDisabled} className="w-full mt-4">
            <Sparkles className="mr-2 h-4 w-4" />
            {isPending ? 'Converting...' : 'Convert to LaTeX'}
          </Button>
        </CardContent>
      </Card>
      
      <Card className="min-h-[480px]">
         <CardHeader>
          <CardTitle>Output</CardTitle>
          <CardDescription>The recognized LaTeX expression will appear here.</CardDescription>
        </CardHeader>
        <CardContent>
          {isPending && (
            <div className="space-y-6 pt-4 animate-pulse">
              <div>
                <Skeleton className="h-6 w-1/2 mb-3" />
                <Skeleton className="h-16 w-full" />
              </div>
              <div>
                <Skeleton className="h-6 w-1/3 mb-3" />
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          )}
          {!isPending && result?.error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Conversion Failed</AlertTitle>
              <AlertDescription>{result.error}</AlertDescription>
            </Alert>
          )}
          {!isPending && result?.data && (
              <MathOutput 
                  output={result.data} 
                  imageData={currentImageDataForOutput}
                  onClarificationSelect={(clarification) => {
                      setResult(prev => prev ? ({ ...prev, data: { ...prev.data!, latexExpression: clarification, clarificationNeeded: false, possibleClarifications: [] }}) : null);
                  }}
              />
          )}
          {!isPending && !result && (
            <div className="flex flex-col items-center justify-center text-center text-muted-foreground h-full min-h-[250px]">
              <Sigma className="w-16 h-16 mb-4 text-primary/20"/>
              <p className="text-lg font-medium">Your result will be displayed here</p>
              <p className="text-sm">Draw or upload an expression to get started.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
