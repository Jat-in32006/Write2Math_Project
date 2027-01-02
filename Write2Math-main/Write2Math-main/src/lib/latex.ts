/** Remove only display/inline math wrappers at the outside of a model result. */
export function stripOuterMathDelimiters(source: string): string {
  return source
    .trim()
    .replace(/^(?:\\\[|\\\()/, '')
    .replace(/(?:\\\]|\\\))$/, '')
    .trim();
}

const MULTILINE_ENVIRONMENTS = 'aligned|align\\*?|alignedat|gather\\*?|gathered|split';

/** Count row breaks (`\\`) that are not inside braces of an equation body. */
function countTopLevelRows(body: string): number {
  let depth = 0;
  let envDepth = 0;
  let rows = 1;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === '\\' && body.startsWith('begin{', index + 1)) {
      const close = body.indexOf('}', index + 7);
      if (close !== -1) { envDepth += 1; index = close; continue; }
    }
    if (char === '\\' && body.startsWith('end{', index + 1)) {
      const close = body.indexOf('}', index + 5);
      if (close !== -1) { envDepth = Math.max(0, envDepth - 1); index = close; continue; }
    }
    if (char === '{' && body[index - 1] !== '\\') depth += 1;
    else if (char === '}' && body[index - 1] !== '\\') depth = Math.max(0, depth - 1);
    if (depth === 0 && envDepth === 0 && char === '\\' && body[index + 1] === '\\') {
      rows += 1;
      index += 1;
      if (body[index + 1] === '[') {
        const close = body.indexOf(']', index + 2);
        if (close !== -1) index = close;
      }
    }
  }
  return rows;
}

/**
 * Make a page result ready for line-by-line review.
 *
 * The recognizer can answer one page with several display-math blocks, such as
 * `line1\] \[line2`. Turn those blocks into one `aligned` environment so the
 * review deck can show, edit and export each line. Results that are already one
 * aligned environment stay as they are.
 */
export function normalizeMultilineLatex(source: string): { latex: string; lineCount: number } {
  const latex = source.trim();
  const environment = latex.match(
    new RegExp(`^\\\\begin\\{(${MULTILINE_ENVIRONMENTS})\\}([\\s\\S]*)\\\\end\\{\\1\\}$`)
  );
  if (environment) {
    return { latex, lineCount: countTopLevelRows(environment[2]) };
  }

  const blocks = latex
    .split(/(?:\\\]|\\\))\s*(?:\\\[|\\\()/)
    .map(stripOuterMathDelimiters)
    .filter(Boolean);
  if (blocks.length < 2) {
    return { latex, lineCount: 1 };
  }
  return {
    latex: `\\begin{aligned}\n${blocks.map((block) => `& ${block}`).join(' \\\\\n')}\n\\end{aligned}`,
    lineCount: blocks.length,
  };
}
