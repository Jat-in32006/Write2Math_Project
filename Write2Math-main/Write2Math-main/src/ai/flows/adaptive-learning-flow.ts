'use server';

import { z } from 'genkit';

const InputSchema = z.object({
  photoDataUri: z.string(),
  initialLatex: z.string(),
  correctedLatex: z.string(),
  userId: z.string(),
});
const OutputSchema = z.object({ success: z.boolean(), message: z.string().optional() });

export type AdaptiveLearningInput = z.infer<typeof InputSchema>;
export type AdaptiveLearningOutput = z.infer<typeof OutputSchema>;

/** This model package contains inference-only ONNX weights, so training is unavailable. */
export async function adaptLatexModel(_input: AdaptiveLearningInput): Promise<AdaptiveLearningOutput> {
  return {
    success: false,
    message: 'Automatic learning is unavailable: the deployed recognition model has no trainable checkpoint.',
  };
}
