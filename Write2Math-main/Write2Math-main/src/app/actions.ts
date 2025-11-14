'use server';

import type { CorrectMathExpressionOutput } from '@/ai/flows/self-correction-flow';
import { z } from 'zod';

const imageSchema = z.string().startsWith('data:image/');

export interface ActionState {
  data: CorrectMathExpressionOutput | null;
  error: string | null;
}

export async function getLatexFromImage(
  photoDataUri: string
): Promise<ActionState> {
  const validation = imageSchema.safeParse(photoDataUri);
  if (!validation.success) {
    return {
      data: null,
      error: 'Invalid image data provided. Please provide a valid data URI.',
    };
  }

  try {
    const backendUrl = process.env.BACKEND_URL || 'http://localhost:8502';
    // Extract mime and base64 payload
    const [header, base64Payload] = photoDataUri.split(',');
    const mimeMatch = header.match(/data:(.*?);base64/);
    if (!mimeMatch) {
      return { data: null, error: 'Invalid image data format.' };
    }
    const mime = mimeMatch[1];
    const bytes = Buffer.from(base64Payload, 'base64');

    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mime }), 'input.png');

    const res = await fetch(`${backendUrl}/recognize`, {
      method: 'POST',
      body: form,
    });

    if (!res.ok) {
      return { data: null, error: `Backend error: ${res.status} ${res.statusText}` };
    }
    const payload = await res.json();
    const latex: string | undefined = payload?.latex;
    if (!latex) {
      return { data: null, error: 'Backend did not return LaTeX.' };
    }
    const clarificationNeeded: boolean = !!payload?.suspicious && Array.isArray(payload?.possible_clarifications) && payload.possible_clarifications.length > 0;
    const result: CorrectMathExpressionOutput = {
      latexExpression: latex,
      clarificationNeeded,
      possibleClarifications: clarificationNeeded ? (payload.possible_clarifications as string[]) : [],
    };
    return { data: result, error: null };
  } catch (e) {
    console.error(e);
    return {
      data: null,
      error: 'An unexpected error occurred during conversion. Please check the console for more details.',
    };
  }
}


export async function submitCorrection(data: {
  photoDataUri: string,
  initialLatex: string,
  correctedLatex: string,
}): Promise<{ success: boolean; message?: string }> {
   try {
    const backendUrl = process.env.BACKEND_URL || 'http://localhost:8502';
    const body = {
      userId: 'web-user-123',
      photoId: `${Date.now()}`,
      initialLatex: data.initialLatex,
      correctedLatex: data.correctedLatex,
    };
    const res = await fetch(`${backendUrl}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { success: false, message: json?.message || 'Backend error.' };
    return { success: !!json?.success, message: json?.message };
  } catch (e) {
    console.error(e);
    return { success: false, message: 'Failed to submit correction.' };
  }
}

