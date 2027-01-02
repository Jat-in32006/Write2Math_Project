import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { CorrectMathExpressionOutput } from '@/ai/flows/self-correction-flow';
import { normalizeMultilineLatex, stripOuterMathDelimiters } from '@/lib/latex';

export const maxDuration = 300;

const BACKEND_TIMEOUT_MS = 280_000;

const requestSchema = z.object({
  photoDataUri: z.string().startsWith('data:image/'),
});

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

export async function POST(request: Request) {
  try {
    const json = await request.json().catch(() => null);
    const parsed = requestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { data: null, error: 'Invalid image data provided. Please provide a valid image.' },
        { status: 400 }
      );
    }

    const { photoDataUri } = parsed.data;
    const [header, base64Payload] = photoDataUri.split(',');
    const mimeMatch = header?.match(/data:(.*?);base64/);
    if (!mimeMatch || !base64Payload) {
      return NextResponse.json(
        { data: null, error: 'Invalid image data format.' },
        { status: 400 }
      );
    }

    const mime = mimeMatch[1];
    const bytes = Buffer.from(base64Payload, 'base64');
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mime }), 'input.png');

    const backendUrl = (process.env.BACKEND_URL || 'http://localhost:8502').trim().replace(/\/+$/, '');
    let res: Response;
    try {
      res = await fetch(`${backendUrl}/recognize`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
      });
    } catch (error) {
      console.error('Recognize backend request failed:', error);
      if (isTimeoutError(error)) {
        return NextResponse.json(
          {
            data: null,
            error: "Recognition took too long. Try again, or convert fewer lines at a time.",
          },
          { status: 504 }
        );
      }
      return NextResponse.json(
        {
          data: null,
          error: "Couldn't reach the recognition server. Check your connection and try again in a few seconds.",
        },
        { status: 502 }
      );
    }

    if (!res.ok) {
      console.error('Recognize backend returned status:', res.status);
      return NextResponse.json(
        {
          data: null,
          error:
            res.status === 504
              ? "Recognition took too long. Try again, or convert fewer lines at a time."
              : `Couldn't read this (server returned ${res.status}). Write larger, leave space between symbols, or switch to Medium.`,
        },
        { status: res.status === 504 ? 504 : 502 }
      );
    }

    const raw = await res.text();
    let payload: Record<string, unknown> | null = null;
    try {
      payload = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      console.error('Recognize backend returned a non-JSON response:', raw.slice(0, 200));
      return NextResponse.json(
        {
          data: null,
          error: "The recognition server sent an unexpected reply. Try again in a few seconds.",
        },
        { status: 502 }
      );
    }

    const latex: string | undefined = typeof payload?.latex === 'string'
      ? stripOuterMathDelimiters(payload.latex)
      : undefined;
    if (typeof payload?.error === 'string' && payload.error) {
      return NextResponse.json(
        { data: null, error: payload.error },
        { status: 200 }
      );
    }
    if (!latex) {
      return NextResponse.json(
        {
          data: null,
          error: "Couldn't read this. Write larger, leave space between symbols, or switch to Medium.",
        },
        { status: 200 }
      );
    }

    const possibleClarifications = payload?.possible_clarifications;
    const clarificationNeeded =
      !!payload?.suspicious &&
      Array.isArray(possibleClarifications) &&
      possibleClarifications.length > 0;

    const normalized = normalizeMultilineLatex(latex);
    // Count lines from the final LaTeX, so the count always matches what the
    // preview and the review deck can show.
    const lineCount = normalized.lineCount;
    const rawBoxes = Array.isArray(payload?.line_boxes) ? (payload.line_boxes as unknown[]) : [];
    const lineBoxes = rawBoxes.length === lineCount && rawBoxes.every(
      (box) => Array.isArray(box) && box.length === 4 && box.every((value) => typeof value === 'number')
    ) ? (rawBoxes as number[][]) : undefined;

    const result: CorrectMathExpressionOutput & { lineCount?: number; recognitionWarning?: boolean; lineBoxes?: number[][] } = {
      latexExpression: normalized.latex,
      clarificationNeeded,
      possibleClarifications: clarificationNeeded ? (possibleClarifications as string[]) : [],
      lineCount: lineCount || undefined,
      lineBoxes,
      recognitionWarning: !!payload?.suspicious,
    };

    return NextResponse.json({ data: result, error: null });
  } catch (e) {
    console.error('Recognize API error:', e);
    return NextResponse.json(
      {
        data: null,
        error: "Couldn't reach the recognition server or it timed out. Try again in a few seconds.",
      },
      { status: 500 }
    );
  }
}
