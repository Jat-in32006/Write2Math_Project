/** Remove only display/inline math wrappers at the outside of a model result. */
export function stripOuterMathDelimiters(source: string): string {
  return source
    .trim()
    .replace(/^(?:\\\[|\\\()/, '')
    .replace(/(?:\\\]|\\\))$/, '')
    .trim();
}
