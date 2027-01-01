'use server';

/**
 * @fileOverview Implements a Genkit flow for self-correction with user clarification in handwritten math recognition.
 *
 * - correctMathExpression - A function that handles the math expression correction process.
 * - CorrectMathExpressionInput - The input type for the correctMathExpression function.
 * - CorrectMathExpressionOutput - The return type for the correctMathExpression function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CorrectMathExpressionInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo of a handwritten math expression, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type CorrectMathExpressionInput = z.infer<typeof CorrectMathExpressionInputSchema>;

const CorrectMathExpressionOutputSchema = z.object({
  latexExpression: z.string().describe('The corrected LaTeX expression.'),
  clarificationNeeded: z.boolean().describe('Indicates if user clarification was required.'),
  possibleClarifications: z.array(z.string()).optional().describe('Possible clarifications if the model is uncertain.'),
});
export type CorrectMathExpressionOutput = z.infer<typeof CorrectMathExpressionOutputSchema>;

export async function correctMathExpression(input: CorrectMathExpressionInput): Promise<CorrectMathExpressionOutput> {
  return selfCorrectionFlow(input);
}

const selfCorrectionFlow = ai.defineFlow(
  {
    name: 'selfCorrectionFlow',
    inputSchema: CorrectMathExpressionInputSchema,
    outputSchema: CorrectMathExpressionOutputSchema,
  },
  async input => {
    const llmResponse = await ai.generate({
      model: 'googleai/gemini-pro-vision',
      prompt: [
        {
          text: `You are an AI assistant that converts images of handwritten math into LaTeX.

Follow these steps:
1. Analyze the image and generate the most likely LaTeX expression.
2. Review the LaTeX for ambiguous characters and valid syntax.
3. If highly confident, set "clarificationNeeded" to false. If uncertain, set it to true and provide alternative interpretations in "possibleClarifications".

Your final output must be a single JSON object that conforms to this exact schema, without any extra text or markdown formatting:
${JSON.stringify((CorrectMathExpressionOutputSchema as any).jsonSchema, null, 2)}
`,
        },
        {media: {url: input.photoDataUri}},
      ],
      config: {
        temperature: 0.1, // Lower temperature for more deterministic, less "creative" output
        safetySettings: [
          {
            category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
            threshold: 'BLOCK_ONLY_HIGH',
          },
        ],
      },
    });

    const outputText = llmResponse.text;
    
    try {
      // The model sometimes wraps the JSON in ```json ... ```, so we need to extract it.
      const jsonRegex = /```json\n([\s\S]*?)\n```/;
      const match = outputText.match(jsonRegex);
      const jsonString = match ? match[1].trim() : outputText.trim();
      
      const parsedOutput = JSON.parse(jsonString);
      return CorrectMathExpressionOutputSchema.parse(parsedOutput);
    } catch (e) {
        console.error("Failed to parse LLM output. Raw text:", outputText);
        // Attempt to find a valid JSON object within the string as a fallback
        try {
            const fallbackJsonMatch = outputText.match(/\{[\s\S]*\}/);
            if (fallbackJsonMatch) {
                const parsedOutput = JSON.parse(fallbackJsonMatch[0]);
                return CorrectMathExpressionOutputSchema.parse(parsedOutput);
            }
        } catch (fallbackError) {
            console.error("Fallback JSON parsing also failed.", fallbackError);
        }
        throw new Error("Could not parse the model's response. It was not valid JSON.");
    }
  }
);
