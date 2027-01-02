'use client';

import { useState, useEffect, useTransition, useRef } from 'react';
import type { CorrectMathExpressionOutput } from '@/ai/flows/self-correction-flow';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Check, Copy, Send, HelpCircle, ChevronDown } from 'lucide-react';
import { MathJaxWrapper } from './MathJaxWrapper';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { MathSymbolPicker } from './MathSymbolPicker';
import { PageLineDeck } from './PageLineDeck';
import { formatLatexForCopy, insertMathSymbol, type MathSymbol } from '@/lib/mathSymbols';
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

interface MathOutputProps {
  output: (CorrectMathExpressionOutput & { lineCount?: number; recognitionWarning?: boolean; lineBoxes?: number[][] }) | null;
  imageData: string | null;
  onClarificationSelect: (clarification: string) => void;
}

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement('textarea'), { value: text });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export function MathOutput({ output, imageData, onClarificationSelect }: MathOutputProps) {
  const [editedLatex, setEditedLatex] = useState(output?.latexExpression ?? '');
  const [initialLatex, setInitialLatex] = useState(output?.latexExpression ?? '');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState('');
  const [isSubmitting, startSubmitTransition] = useTransition();
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [copyAsDisplayMath, setCopyAsDisplayMath] = useState(false);
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);
  const previewRef = useRef<HTMLDivElement>(null);
  const [shareConsent, setShareConsent] = useState(false);
  const [lastSharedLatex, setLastSharedLatex] = useState('');
  const [deletionKey, setDeletionKey] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const lastMessageRef = useRef('');
  const { toast } = useToast();

  useEffect(() => {
    const latex = output?.latexExpression ?? '';
    setEditedLatex(latex);
    setInitialLatex(latex);
    setLastSharedLatex('');
    setShareConsent(false);
  }, [output?.latexExpression, imageData]);

  useEffect(() => {
    const container = previewRef.current;
    if (!container) return;
    const fitPreview = () => {
      const math = container.querySelector<HTMLElement>('mjx-container');
      if (!math) {
        setPreviewScale(1);
        return;
      }
      const availableWidth = Math.max(0, container.clientWidth - 32);
      const renderedWidth = Math.max(math.scrollWidth, math.offsetWidth);
      const nextScale = availableWidth > 0 && renderedWidth > 0
        ? Math.max(0.35, Math.min(1.35, availableWidth / renderedWidth))
        : 1;
      setPreviewScale((current) => Math.abs(current - nextScale) < 0.01 ? current : nextScale);
    };
    const resizeObserver = new ResizeObserver(fitPreview);
    const mutationObserver = new MutationObserver(fitPreview);
    resizeObserver.observe(container);
    mutationObserver.observe(container, { childList: true, subtree: true, attributes: true });
    fitPreview();
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [editedLatex]);

  useEffect(() => {
    setDeletionKey(window.localStorage.getItem('write2math-learning-owner') || '');
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const reportCopy = (ok: boolean) => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastMessageRef.current) message += '\u00A0';
    lastMessageRef.current = message;

    setCopyStatus('idle');
    setLiveMessage('');
    requestAnimationFrame(() => {
      setCopyStatus(ok ? 'copied' : 'failed');
      setLiveMessage(message);
    });
    copyTimerRef.current = setTimeout(() => {
      setCopyStatus('idle');
      setLiveMessage('');
    }, 1500);
  };

  const handleCopy = async () => {
    if (!editedLatex) return;
    const valueToCopy = formatLatexForCopy(editedLatex, copyAsDisplayMath);
    try {
      await navigator.clipboard.writeText(valueToCopy);
      reportCopy(true);
    } catch {
      const ok = legacyCopy(valueToCopy);
      reportCopy(ok);
    }
  };

  const handleSymbolInsert = (symbol: MathSymbol) => {
    const field = editorRef.current;
    if (!field) return;
    const inserted = insertMathSymbol(editedLatex, field.selectionStart, field.selectionEnd, symbol);
    setEditedLatex(inserted.value);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(inserted.caret, inserted.caret);
    });
  };

  const handleCorrection = () => {
    if (!imageData || editedLatex === initialLatex || !shareConsent) return;

    startSubmitTransition(async () => {
      try {
        const ownerId = deletionKey || window.crypto.randomUUID();
        const res = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            photoDataUri: imageData,
            initialLatex: initialLatex,
            correctedLatex: editedLatex,
            ownerId,
            consent: true,
          }),
        });
        const result = await res.json().catch(() => ({ success: false, message: 'Could not save correction.' }));

        if (result.success) {
          if (!deletionKey) {
            window.localStorage.setItem('write2math-learning-owner', ownerId);
            setDeletionKey(ownerId);
          }
          setLastSharedLatex(editedLatex);
          setShareConsent(false);
          toast({
            title: result.duplicate ? 'Already shared' : 'Correction shared',
            description: result.message,
          });
        } else {
          toast({
            variant: 'destructive',
            title: 'Could not save correction',
            description: result.message || 'Check that the recognition server is reachable and try again.',
          });
        }
      } catch {
        toast({
          variant: 'destructive',
          title: 'Could not save correction',
          description: 'Network error while saving correction.',
        });
      }
    });
  };

  const handleDeleteShared = async () => {
    if (!deletionKey) return;
    try {
      const res = await fetch('/api/feedback', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId: deletionKey }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) throw new Error(result.message || 'Deletion failed.');
      window.localStorage.removeItem('write2math-learning-owner');
      setDeletionKey('');
      setLastSharedLatex('');
      toast({ title: 'Shared examples deleted', description: result.message });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Could not delete shared examples', description: error instanceof Error ? error.message : 'Please retry.' });
    }
  };

  return (
    <div className="space-y-5 motion-safe:animate-fade-in">
      {output?.recognitionWarning && (
        <div role="status" className="border-destructive bg-muted px-3 py-2.5 text-sm text-destructive">
          Recognition flagged this result for review. The service does not identify which individual symbols may be wrong, so compare every line with the handwriting before copying.
        </div>
      )}
      {output?.clarificationNeeded && output.possibleClarifications?.length ? (
        <Card className="border-primary/40 shadow-none motion-safe:animate-fade-in">
          <CardHeader className="pb-3">
            <CardTitle>
              <h3 className="flex items-center text-base font-semibold leading-none tracking-tight">
                <HelpCircle className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
                Select matching interpretation
              </h3>
            </CardTitle>
            <CardDescription>Multiple symbols look similar. Pick the intended expression:</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {output.possibleClarifications.slice(0, 3).map((clarification, index) => (
              <Button
                key={index}
                type="button"
                variant="outline"
                onClick={() => onClarificationSelect(clarification)}
                className="touch-target justify-start text-left h-auto py-2"
              >
                <code className="font-mono text-sm">{clarification}</code>
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}
      <div>
        <div className="flex items-center justify-between gap-3 mb-2">
          <h3 className="text-sm font-medium text-foreground">Preview</h3>
          <div className="flex items-center gap-2">
            {output?.lineCount && output.lineCount > 1 && (
              <span className="text-xs font-medium text-muted-foreground">{output.lineCount} lines</span>
            )}
          </div>
        </div>
        <div className="typeset-result-scroll">
        {output?.lineCount && output.lineCount > 1 && editedLatex ? (
          <PageLineDeck latex={editedLatex} imageData={imageData} lineBoxes={output.lineBoxes} onLatexChange={setEditedLatex} />
        ) : (
          <div
            ref={previewRef}
            className="math-preview relative min-h-[200px] px-4 py-7 sm:px-6 flex items-center justify-center font-math text-3xl result-reveal"
            role="region"
            aria-label="Typeset mathematical result"
            tabIndex={0}
          >
            {imageData && output && <img src={imageData} alt="Handwriting being converted" className="handwriting-fade absolute inset-0 w-full h-full object-contain pointer-events-none" />}
            {editedLatex ? (
              <MathJaxWrapper latex={editedLatex} display scale={previewScale} />
            ) : (
              <div className="max-w-xs text-center">
                <p className="text-base font-medium text-foreground">Your typeset result will appear here</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Draw or upload handwriting, then choose Convert. If a symbol is wrong, edit the LaTeX source below.
                </p>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
      <div>
        <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="latex-editor" className="text-sm font-medium text-foreground">LaTeX source</label>
            <a className="direct-latex-link text-sm font-medium text-primary underline underline-offset-4" href="#latex-editor" onClick={() => requestAnimationFrame(() => editorRef.current?.focus())}>Or type LaTeX directly</a>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <label className="copy-display-toggle touch-target" title="Wrap copied source in display math delimiters"><input type="checkbox" checked={copyAsDisplayMath} onChange={(event) => setCopyAsDisplayMath(event.target.checked)} />Copy as display math</label>
          <span className="copy-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              aria-label={copyStatus === 'copied' ? 'Copied LaTeX code' : 'Copy LaTeX code'}
              disabled={!editedLatex}
              className="h-9 px-3 text-sm border-border bg-card text-foreground disabled:text-foreground disabled:opacity-100 touch-target"
              data-copied={copyStatus === 'copied' ? '' : undefined}
              data-failed={copyStatus === 'failed' ? '' : undefined}
            >
              {copyStatus === 'copied'
                ? <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                : <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
              {copyStatus === 'copied' ? 'Copied' : 'Copy'}
            </Button>
            <span className="copy-tip" role="status">{liveMessage}</span>
          </span>
          </div>
        </div>
        <Textarea
          ref={editorRef}
          id="latex-editor"
          value={editedLatex}
          onChange={(e) => setEditedLatex(e.target.value)}
          className={`latex-editor font-mono ${output?.lineCount && output.lineCount > 1 ? 'min-h-[200px]' : 'min-h-[132px]'} max-h-[28rem] overflow-y-auto text-sm bg-white border-border`}
          placeholder="Type or edit LaTeX here…"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />
      </div>
      <button
        type="button"
        className="symbol-drawer-toggle touch-target"
        aria-expanded={symbolsOpen}
        aria-controls="math-symbol-picker"
        onClick={() => setSymbolsOpen((current) => !current)}
      >
        <span>Insert a math symbol</span>
        <ChevronDown aria-hidden="true" className={symbolsOpen ? 'is-open' : ''} />
      </button>
      <div id="math-symbol-picker" hidden={!symbolsOpen}>
        {symbolsOpen && <MathSymbolPicker onInsert={handleSymbolInsert} />}
      </div>
      {output && imageData && editedLatex !== initialLatex && (
        <div className="space-y-3 border-t border-border pt-4">
          <label className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
            <input type="checkbox" className="mt-1" checked={shareConsent} onChange={event => setShareConsent(event.target.checked)} />
            <span><strong className="text-foreground">Share this image and correction to help improve recognition.</strong> It is screened automatically for basic format errors and stored privately as a candidate for up to 30 days. Those checks cannot confirm it matches the handwriting, and this model cannot train from it yet. Leave unchecked and it stays only in this editing session.</span>
          </label>
          {shareConsent && (
            <Button type="button" onClick={handleCorrection} disabled={isSubmitting || editedLatex === lastSharedLatex} className="w-full h-10 font-medium">
              <Send className="mr-2 h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Sharing correction…' : editedLatex === lastSharedLatex ? 'Correction shared' : 'Share correction'}
            </Button>
          )}
          {deletionKey && <Button type="button" variant="outline" onClick={() => setConfirmDeleteOpen(true)} className="w-full">Delete my shared examples</Button>}
        </div>
      )}
      {!(output && imageData && editedLatex !== initialLatex) && deletionKey && (
        <Button type="button" variant="outline" onClick={() => setConfirmDeleteOpen(true)} className="w-full">Delete my shared examples</Button>
      )}
      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete shared correction examples?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes all correction examples shared from this browser. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteShared}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete examples
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
