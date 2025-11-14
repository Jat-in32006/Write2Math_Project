'use client';

import { useState, useEffect, useTransition } from 'react';
import { submitCorrection } from '@/app/actions';
import { CorrectMathExpressionOutput } from '@/ai/flows/self-correction-flow';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Copy, Send, HelpCircle } from 'lucide-react';
import { MathJaxWrapper } from './MathJaxWrapper';
import { Badge } from './ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

interface MathOutputProps {
  output: CorrectMathExpressionOutput;
  imageData: string | null;
  onClarificationSelect: (clarification: string) => void;
}

export function MathOutput({ output, imageData, onClarificationSelect }: MathOutputProps) {
  const [editedLatex, setEditedLatex] = useState(output.latexExpression);
  const [initialLatex] = useState(output.latexExpression);
  const [isSubmitting, startSubmitTransition] = useTransition();
  const { toast } = useToast();

  useEffect(() => {
    setEditedLatex(output.latexExpression);
  }, [output.latexExpression]);

  const handleCopy = () => {
    navigator.clipboard.writeText(editedLatex);
    toast({
      title: 'Copied to clipboard!',
      description: 'The LaTeX code is ready to be pasted.',
    });
  };
  
  const handleCorrection = () => {
    if (!imageData || editedLatex === initialLatex) return;

    startSubmitTransition(async () => {
      const result = await submitCorrection({
        photoDataUri: imageData,
        initialLatex: initialLatex,
        correctedLatex: editedLatex,
      });

      if (result.success) {
        toast({
          title: 'Correction Submitted',
          description: 'Thank you! Your feedback helps improve the model.',
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Submission Failed',
          description: result.message || 'Could not submit correction.',
        });
      }
    });
  };

  if (output.clarificationNeeded && output.possibleClarifications?.length) {
    return (
        <Card className="border-accent animate-fade-in">
            <CardHeader>
                <CardTitle className="flex items-center"><HelpCircle className="mr-2 text-accent" />Clarification Needed</CardTitle>
                <CardDescription>The model is unsure about parts of your expression. Please select the correct version.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
                {output.possibleClarifications.map((clarification, index) => (
                    <Button
                        key={index}
                        variant="outline"
                        onClick={() => onClarificationSelect(clarification)}
                        className="justify-start text-left h-auto py-2"
                    >
                        <code className="font-mono text-sm">{clarification}</code>
                    </Button>
                ))}
            </CardContent>
        </Card>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h3 className="text-lg font-semibold mb-2">Rendered Expression</h3>
        <div className="p-4 border rounded-md min-h-[60px] flex items-center justify-center bg-muted/20 text-xl overflow-x-auto">
            <MathJaxWrapper latex={editedLatex} />
        </div>
      </div>
      <div>
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-lg font-semibold">LaTeX Code</h3>
          <Button variant="ghost" size="sm" onClick={handleCopy}>
            <Copy className="mr-2 h-4 w-4" />
            Copy
          </Button>
        </div>
        <Textarea
          value={editedLatex}
          onChange={(e) => setEditedLatex(e.target.value)}
          className="font-mono min-h-[100px] text-sm"
          placeholder="LaTeX output..."
        />
      </div>
      {editedLatex !== initialLatex && (
        <Button onClick={handleCorrection} disabled={isSubmitting} className="w-full">
            <Send className="mr-2 h-4 w-4" />
            {isSubmitting ? 'Submitting...' : 'Submit Correction'}
        </Button>
      )}
    </div>
  );
}
