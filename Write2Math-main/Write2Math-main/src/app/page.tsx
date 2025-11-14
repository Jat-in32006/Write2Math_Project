import { PenSquare, Info, Upload, Brush, Send, Sigma } from 'lucide-react';
import { Write2MathClient } from '@/components/Write2MathClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function Home() {
  return (
    <div className="flex flex-col min-h-dvh bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-card shadow-sm animate-fade-in">
        <div className="container flex h-16 max-w-screen-2xl items-center">
          <div className="mr-4 flex items-center">
            <Sigma className="h-7 w-7 mr-2 text-primary" />
            <span className="font-bold text-xl font-headline tracking-tight">Write2Math</span>
          </div>
        </div>
      </header>
      <main className="flex-1 container mx-auto py-10">
        <div className="text-center mb-12 animate-fade-up" style={{animationDelay: '0.2s'}}>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground">
            Handwritten Math to LaTeX
          </h1>
          <p className="mt-4 text-lg text-muted-foreground max-w-3xl mx-auto">
            Instantly convert your handwritten equations into clean LaTeX code. Just draw on the canvas or upload an image and let our AI do the rest.
          </p>
        </div>
        <div className="animate-fade-up" style={{animationDelay: '0.4s'}}>
          <Write2MathClient />
        </div>

        <Card className="mt-16 bg-card/50 animate-fade-up" style={{animationDelay: '0.6s'}}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="text-primary"/> 
              Getting Started
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-8 text-sm text-muted-foreground">
              <div className="flex flex-col items-center text-center gap-2">
                <div className="flex items-center justify-center bg-primary/10 text-primary rounded-full size-12 mb-3">
                  <Brush className="size-6" />
                </div>
                <h3 className="font-semibold text-lg text-foreground">1. Draw Expression</h3>
                <p>Use the drawing canvas to write your math equation clearly. For best results, write legibly and ensure symbols are distinct.</p>
              </div>
              <div className="flex flex-col items-center text-center gap-2">
                <div className="flex items-center justify-center bg-primary/10 text-primary rounded-full size-12 mb-3">
                  <Upload className="size-6" />
                </div>
                <h3 className="font-semibold text-lg text-foreground">2. Or Upload an Image</h3>
                <p>Alternatively, upload a clear, well-lit photo of your handwritten equation. Avoid shadows and blurry images.</p>
              </div>
              <div className="flex flex-col items-center text-center gap-2">
                 <div className="flex items-center justify-center bg-primary/10 text-primary rounded-full size-12 mb-3">
                  <Send className="size-6" />
                </div>
                <h3 className="font-semibold text-lg text-foreground">3. Convert & Correct</h3>
                <p>Click convert to get the LaTeX code. If needed, you can edit the output and submit corrections to help improve our model.</p>
              </div>
            </div>
          </CardContent>
        </Card>

      </main>
    </div>
  );
}
