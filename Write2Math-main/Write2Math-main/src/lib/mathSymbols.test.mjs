import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  ALL_MATH_SYMBOLS,
  FREQUENT_SYMBOL_IDS,
  MATH_SYMBOL_CATEGORIES,
  formatLatexForCopy,
  insertMathSymbol,
  searchMathSymbols,
} from './mathSymbols.ts';

test('the symbol library has unique searchable entries in every requested category', () => {
  assert.ok(ALL_MATH_SYMBOLS.length >= 250, 'expected broad coverage beyond the original nine buttons');
  assert.equal(new Set(ALL_MATH_SYMBOLS.map((symbol) => symbol.id)).size, ALL_MATH_SYMBOLS.length);
  assert.deepEqual(
    MATH_SYMBOL_CATEGORIES.map((category) => category.id),
    ['basic', 'greek', 'calculus', 'sets-logic', 'linear-algebra', 'numbers', 'advanced', 'arrows', 'geometry-trig', 'probability', 'formatting'],
  );

  for (const symbol of ALL_MATH_SYMBOLS) {
    assert.ok(searchMathSymbols(symbol.name).some((match) => match.id === symbol.id), `${symbol.name} is searchable by name`);
    assert.ok(searchMathSymbols(symbol.latex.trim()).some((match) => match.id === symbol.id), `${symbol.name} is searchable by LaTeX`);
    assert.ok(symbol.latex.length > 0, `${symbol.name} has insertable LaTeX`);
    assert.ok(symbol.cursorOffset >= 0 && symbol.cursorOffset <= symbol.latex.length, `${symbol.name} has a valid cursor position`);
    assert.ok(!symbol.latex.includes('¤'), `${symbol.name} does not leak the editor cursor marker`);
  }
});

test('every symbol inserts its LaTeX at the selection and keeps the caret in range', () => {
  for (const symbol of ALL_MATH_SYMBOLS) {
    const result = insertMathSymbol('leftRIGHT', 4, 4, symbol);
    assert.equal(result.value, `left${symbol.latex}RIGHT`, `${symbol.name} inserts its exact LaTeX`);
    assert.equal(result.caret, 4 + symbol.cursorOffset, `${symbol.name} puts the caret at its editable slot`);
    assert.ok(result.caret <= result.value.length);
  }
});

test('all library entries have balanced braces and matched AMS matrix environments', () => {
  for (const symbol of ALL_MATH_SYMBOLS) {
    let depth = 0;
    for (const char of symbol.latex) {
      if (char === '{') depth += 1;
      if (char === '}') depth -= 1;
      assert.ok(depth >= 0, `${symbol.name} closes a group before opening it`);
    }
    assert.equal(depth, 0, `${symbol.name} has balanced groups`);

    const environments = [];
    for (const [, kind, name] of symbol.latex.matchAll(/\\(begin|end)\{([^}]+)\}/g)) {
      if (kind === 'begin') environments.push(name);
      else assert.equal(environments.pop(), name, `${symbol.name} closes the matching ${name} environment`);
    }
    assert.deepEqual(environments, [], `${symbol.name} closes all environments`);
  }
});

test('the keyboard includes the requested structures and commands supported by the configured MathJax packages', async () => {
  const required = [
    String.raw`\frac`, String.raw`\dfrac`, String.raw`\tfrac`, String.raw`\sqrt`, String.raw`\sum`, String.raw`\prod`,
    String.raw`\int`, String.raw`\iint`, String.raw`\iiint`, String.raw`\oint`, String.raw`\lim`, String.raw`\partial`, String.raw`\nabla`,
    String.raw`\infty`, String.raw`\mathbb`, String.raw`\mathcal`, String.raw`\mathfrak`, String.raw`\mathrm`, String.raw`\mathbf`,
    String.raw`\mathsf`, String.raw`\operatorname`, String.raw`\binom`, String.raw`\begin{matrix}`, String.raw`\begin{pmatrix}`,
    String.raw`\begin{bmatrix}`, String.raw`\begin{vmatrix}`, String.raw`\begin{cases}`, String.raw`\begin{aligned}`,
    String.raw`\overline`, String.raw`\underline`, String.raw`\widehat`, String.raw`\widetilde`, String.raw`\vec`, String.raw`\dot`, String.raw`\ddot`,
    String.raw`\unicode{x222F}`, String.raw`\unicode{x2230}`, String.raw`\coloneqq`, String.raw`\xrightarrow`,
  ];
  const allLatex = ALL_MATH_SYMBOLS.map((symbol) => symbol.latex).join('\n');
  for (const command of required) assert.ok(allLatex.includes(command), `${command} is available from the symbol picker`);
  for (const id of FREQUENT_SYMBOL_IDS) assert.ok(ALL_MATH_SYMBOLS.some((symbol) => symbol.id === id), `${id} exists in the frequent tab`);

  const layout = await readFile(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  assert.match(layout, /tex-mml-chtml\.js/);
  assert.match(layout, /\[tex\]\/mathtools/);
  assert.match(layout, /\[tex\]\/extpfeil/);
  assert.match(layout, /\[tex\]\/unicode/);
});

test('copying preserves the edited LaTeX exactly, with optional display delimiters', () => {
  const latex = String.raw`\begin{aligned}x &= \frac{1}{2}\\y &= \sqrt{3}\end{aligned}`;
  assert.equal(formatLatexForCopy(latex, false), latex);
  assert.equal(formatLatexForCopy(latex, true), `$$${latex}$$`);
});
