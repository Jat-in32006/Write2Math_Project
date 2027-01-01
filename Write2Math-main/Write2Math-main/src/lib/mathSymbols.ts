export interface MathSymbol {
  id: string;
  categoryId: string;
  name: string;
  display: string;
  latex: string;
  cursorOffset: number;
  searchTerms: string;
}

export interface MathSymbolCategory {
  id: string;
  title: string;
  symbols: MathSymbol[];
}

type SymbolRow = readonly [name: string, display: string, latex: string, keywords?: string];

function makeCategory(id: string, title: string, rows: readonly SymbolRow[]): MathSymbolCategory {
  return {
    id,
    title,
    symbols: rows.map(([name, display, source, keywords = '']) => {
      const marker = source.indexOf('¤');
      const latex = marker < 0 ? source : source.replace('¤', '');
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return {
        id: `${id}:${slug}`,
        categoryId: id,
        name,
        display,
        latex,
        cursorOffset: marker < 0 ? latex.length : marker,
        searchTerms: `${name} ${display} ${latex} ${keywords}`.toLowerCase(),
      };
    }),
  };
}

export const MATH_SYMBOL_CATEGORIES: MathSymbolCategory[] = [
  makeCategory('basic', 'Basic', [
    ['Plus', '+', '+'], ['Minus', '−', '-'], ['Times', '×', String.raw`\times `], ['Divide', '÷', String.raw`\div `],
    ['Plus or minus', '±', String.raw`\pm `], ['Minus or plus', '∓', String.raw`\mp `],
    ['Equals', '=', '='], ['Not equal', '≠', String.raw`\ne `], ['Approximately equal', '≈', String.raw`\approx `], ['Equivalent', '≡', String.raw`\equiv `],
    ['Less than', '<', '<'], ['Greater than', '>', '>'], ['Less than or equal', '≤', String.raw`\leq `], ['Greater than or equal', '≥', String.raw`\geq `],
    ['Infinity', '∞', String.raw`\infty `], ['Square root', '√x', String.raw`\sqrt{¤}`], ['Cube root', '∛x', String.raw`\sqrt[3]{¤}`], ['Fourth root', '∜x', String.raw`\sqrt[4]{¤}`],
    ['Percent', '%', String.raw`\%`], ['Per mille', '‰', String.raw`\text{‰}`], ['Factorial', '!', '!'],
    ['Absolute value', '|x|', String.raw`\left|¤\right|`], ['Norm', '‖x‖', String.raw`\left\|¤\right\|`],
  ]),
  makeCategory('greek', 'Greek', [
    ['Alpha', 'α', String.raw`\alpha `], ['Beta', 'β', String.raw`\beta `], ['Gamma', 'γ', String.raw`\gamma `], ['Delta', 'δ', String.raw`\delta `],
    ['Epsilon', 'ε', String.raw`\epsilon `], ['Zeta', 'ζ', String.raw`\zeta `], ['Eta', 'η', String.raw`\eta `], ['Theta', 'θ', String.raw`\theta `],
    ['Iota', 'ι', String.raw`\iota `], ['Kappa', 'κ', String.raw`\kappa `], ['Lambda', 'λ', String.raw`\lambda `], ['Mu', 'μ', String.raw`\mu `],
    ['Nu', 'ν', String.raw`\nu `], ['Xi', 'ξ', String.raw`\xi `], ['Omicron', 'ο', String.raw`\omicron `], ['Pi', 'π', String.raw`\pi `],
    ['Rho', 'ρ', String.raw`\rho `], ['Sigma', 'σ', String.raw`\sigma `], ['Tau', 'τ', String.raw`\tau `], ['Upsilon', 'υ', String.raw`\upsilon `],
    ['Phi', 'φ', String.raw`\phi `], ['Chi', 'χ', String.raw`\chi `], ['Psi', 'ψ', String.raw`\psi `], ['Omega', 'ω', String.raw`\omega `],
    ['Capital Gamma', 'Γ', String.raw`\Gamma `], ['Capital Delta', 'Δ', String.raw`\Delta `], ['Capital Theta', 'Θ', String.raw`\Theta `], ['Capital Lambda', 'Λ', String.raw`\Lambda `],
    ['Capital Xi', 'Ξ', String.raw`\Xi `], ['Capital Pi', 'Π', String.raw`\Pi `], ['Capital Sigma', 'Σ', String.raw`\Sigma `], ['Capital Phi', 'Φ', String.raw`\Phi `],
    ['Capital Psi', 'Ψ', String.raw`\Psi `], ['Capital Omega', 'Ω', String.raw`\Omega `],
    ['Variant epsilon', 'ϵ', String.raw`\varepsilon `], ['Variant theta', 'ϑ', String.raw`\vartheta `], ['Variant phi', 'ϕ', String.raw`\varphi `],
    ['Variant pi', 'ϖ', String.raw`\varpi `], ['Variant rho', 'ϱ', String.raw`\varrho `], ['Final sigma', 'ς', String.raw`\varsigma `], ['Variant kappa', 'ϰ', String.raw`\varkappa `],
  ]),
  makeCategory('calculus', 'Calculus', [
    ['Integral', '∫', String.raw`\int_{¤}^{}`], ['Double integral', '∬', String.raw`\iint_{¤}^{}`], ['Triple integral', '∭', String.raw`\iiint_{¤}^{}`],
    ['Contour integral', '∮', String.raw`\oint_{¤}^{}`], ['Surface integral', '∯', String.raw`\unicode{x222F}`], ['Volume integral', '∰', String.raw`\unicode{x2230}`],
    ['Partial derivative symbol', '∂', String.raw`\partial `], ['Nabla', '∇', String.raw`\nabla `], ['Delta', 'Δ', String.raw`\Delta `],
    ['Limit', 'lim', String.raw`\lim_{¤}`], ['Limit superior', 'lim sup', String.raw`\limsup_{¤}`], ['Limit inferior', 'lim inf', String.raw`\liminf_{¤}`],
    ['Derivative d by dx', 'd/dx', String.raw`\frac{d¤}{d x}`], ['Partial derivative by x', '∂/∂x', String.raw`\frac{\partial ¤}{\partial x}`],
    ['Summation', '∑', String.raw`\sum_{¤}^{}`], ['Product', '∏', String.raw`\prod_{¤}^{}`],
    ['Supremum', 'sup', String.raw`\sup_{¤}`], ['Infimum', 'inf', String.raw`\inf_{¤}`], ['Maximum', 'max', String.raw`\max_{¤}`], ['Minimum', 'min', String.raw`\min_{¤}`],
    ['Determinant operator', 'det', String.raw`\det `], ['Gradient operator', 'grad', String.raw`\operatorname{grad} `],
    ['Divergence operator', 'div', String.raw`\operatorname{div} `], ['Curl operator', 'curl', String.raw`\operatorname{curl} `],
  ]),
  makeCategory('sets-logic', 'Sets & logic', [
    ['Element of', '∈', String.raw`\in `], ['Not an element of', '∉', String.raw`\notin `], ['Contains as member', '∋', String.raw`\ni `],
    ['Subset', '⊂', String.raw`\subset `], ['Subset or equal', '⊆', String.raw`\subseteq `], ['Superset', '⊃', String.raw`\supset `], ['Superset or equal', '⊇', String.raw`\supseteq `],
    ['Union', '∪', String.raw`\cup `], ['Intersection', '∩', String.raw`\cap `], ['Empty set', '∅', String.raw`\varnothing `], ['Set difference', '∖', String.raw`\setminus `], ['Cartesian product', '×', String.raw`\times `],
    ['For all', '∀', String.raw`\forall `], ['There exists', '∃', String.raw`\exists `], ['There does not exist', '∄', String.raw`\nexists `],
    ['Logical and', '∧', String.raw`\land `], ['Logical or', '∨', String.raw`\lor `], ['Not', '¬', String.raw`\neg `],
    ['Implies', '⇒', String.raw`\Rightarrow `], ['If and only if', '⇔', String.raw`\Leftrightarrow `], ['Maps to', '→', String.raw`\to `], ['Bidirectional arrow', '↔', String.raw`\leftrightarrow `],
    ['Proves', '⊢', String.raw`\vdash `], ['Models', '⊨', String.raw`\models `], ['Therefore', '∴', String.raw`\therefore `], ['Because', '∵', String.raw`\because `],
    ['Set builder', '{x | P(x)}', String.raw`\left\{¤\mid \right\}`], ['Power set', '𝒫(A)', String.raw`\mathcal{P}(¤)`],
  ]),
  makeCategory('linear-algebra', 'Linear algebra', [
    ['2 by 2 matrix', '[a b; c d]', String.raw`\begin{pmatrix}¤ & \\ & \end{pmatrix}`],
    ['Square matrix', '[aᵢⱼ]', String.raw`\begin{bmatrix}¤ & \\ & \end{bmatrix}`],
    ['Matrix', '⎡aᵢⱼ⎤', String.raw`\begin{matrix}¤ & \\ & \end{matrix}`],
    ['Determinant matrix', '|a b; c d|', String.raw`\begin{vmatrix}¤ & \\ & \end{vmatrix}`],
    ['Braced matrix', '{a b; c d}', String.raw`\begin{Bmatrix}¤ & \\ & \end{Bmatrix}`],
    ['Double-bar matrix', '‖a b; c d‖', String.raw`\begin{Vmatrix}¤ & \\ & \end{Vmatrix}`],
    ['Cases or piecewise', '{a, b}', String.raw`\begin{cases}¤ & \\ & \end{cases}`],
    ['Column vector', '[x; y]', String.raw`\begin{pmatrix}¤ \\ \end{pmatrix}`], ['Row vector', '[x, y]', String.raw`\begin{pmatrix}¤ & \end{pmatrix}`],
    ['Vector arrow', 'v⃗', String.raw`\vec{¤}`], ['Bold vector', '𝐯', String.raw`\mathbf{¤}`], ['Transpose', 'ᵀ', String.raw`^{\mathsf{T}}`],
    ['Inverse', '⁻¹', String.raw`^{-1}`], ['Determinant', 'det(A)', String.raw`\det(¤)`], ['Rank', 'rank(A)', String.raw`\operatorname{rank}(¤)`],
    ['Trace', 'tr(A)', String.raw`\operatorname{tr}(¤)`], ['Eigenvalue equation', 'Av=λv', String.raw`A¤=\lambda v`],
    ['Dot product', 'a·b', String.raw`¤\cdot `], ['Cross product', 'a×b', String.raw`¤\times `], ['Norm', '‖v‖', String.raw`\left\|¤\right\|`],
    ['Identity matrix', 'Iₙ', String.raw`I_{¤}`], ['Zero matrix', '0ₘₙ', String.raw`0_{¤}`],
  ]),
  makeCategory('numbers', 'Number systems', [
    ['Natural numbers', 'ℕ', String.raw`\mathbb{N}`], ['Integers', 'ℤ', String.raw`\mathbb{Z}`], ['Rational numbers', 'ℚ', String.raw`\mathbb{Q}`],
    ['Real numbers', 'ℝ', String.raw`\mathbb{R}`], ['Complex numbers', 'ℂ', String.raw`\mathbb{C}`], ['Imaginary unit', 'i', 'i'],
    ['Real part', 'Re(z)', String.raw`\operatorname{Re}(¤)`], ['Imaginary part', 'Im(z)', String.raw`\operatorname{Im}(¤)`],
    ['Floor', '⌊x⌋', String.raw`\lfloor ¤\rfloor`], ['Ceiling', '⌈x⌉', String.raw`\lceil ¤\rceil`],
    ['Integer part', '[x]', String.raw`\left[¤\right]`], ['Complex conjugate', 'z̄', String.raw`\overline{¤}`],
  ]),
  makeCategory('advanced', 'Advanced', [
    ['Direct sum', '⊕', String.raw`\oplus `], ['Tensor product', '⊗', String.raw`\otimes `], ['Circled dot', '⊙', String.raw`\odot `], ['Circled minus', '⊖', String.raw`\ominus `],
    ['Composition', '∘', String.raw`\circ `], ['Star operator', '⋆', String.raw`\star `], ['Asterisk operator', '∗', String.raw`\ast `],
    ['Much less than', '≪', String.raw`\ll `], ['Much greater than', '≫', String.raw`\gg `], ['Precedes', '≺', String.raw`\prec `], ['Succeeds', '≻', String.raw`\succ `],
    ['Precedes or equal', '≼', String.raw`\preceq `], ['Succeeds or equal', '≽', String.raw`\succeq `], ['Proportional to', '∝', String.raw`\propto `],
    ['Similar to', '∼', String.raw`\sim `], ['Congruent', '≅', String.raw`\cong `], ['Perpendicular', '⊥', String.raw`\perp `], ['Parallel', '∥', String.raw`\parallel `],
    ['Angle', '∠', String.raw`\angle `], ['Triangle', '△', String.raw`\triangle `], ['Floor brackets', '⌊x⌋', String.raw`\lfloor ¤\rfloor`], ['Ceiling brackets', '⌈x⌉', String.raw`\lceil ¤\rceil`],
    ['Not approximately equal', '≉', String.raw`\not\approx `], ['Not equivalent', '≢', String.raw`\not\equiv `], ['Defined as', '≔', String.raw`\coloneqq `],
  ]),
  makeCategory('arrows', 'Arrows', [
    ['Left arrow', '←', String.raw`\leftarrow `], ['Right arrow', '→', String.raw`\rightarrow `], ['Up arrow', '↑', String.raw`\uparrow `], ['Down arrow', '↓', String.raw`\downarrow `],
    ['Double left arrow', '⇐', String.raw`\Leftarrow `], ['Double right arrow', '⇒', String.raw`\Rightarrow `], ['Double up arrow', '⇑', String.raw`\Uparrow `], ['Double down arrow', '⇓', String.raw`\Downarrow `],
    ['Left right arrow', '↔', String.raw`\leftrightarrow `], ['Double left right arrow', '⇔', String.raw`\Leftrightarrow `], ['Up down arrow', '↕', String.raw`\updownarrow `],
    ['Long left arrow', '⟵', String.raw`\longleftarrow `], ['Long right arrow', '⟶', String.raw`\longrightarrow `], ['Long double arrow', '⟹', String.raw`\Longrightarrow `], ['Long iff arrow', '⟺', String.raw`\Longleftrightarrow `],
    ['Maps to', '↦', String.raw`\mapsto `], ['Long maps to', '⟼', String.raw`\longmapsto `],
    ['Arrow with label', 'f: x ↦ y', String.raw`\xrightarrow{¤}`], ['Long arrow with label', '⟶', String.raw`\xrightarrow{¤}`],
    ['Left harpoon', '↼', String.raw`\leftharpoonup `], ['Right harpoon', '⇀', String.raw`\rightharpoonup `], ['Right harpoon left', '⇌', String.raw`\rightleftharpoons `],
    ['Curved left arrow', '↶', String.raw`\curvearrowleft `], ['Curved right arrow', '↷', String.raw`\curvearrowright `], ['Loop arrow left', '↫', String.raw`\looparrowleft `], ['Loop arrow right', '↬', String.raw`\looparrowright `],
    ['Circle arrow left', '↺', String.raw`\circlearrowleft `], ['Circle arrow right', '↻', String.raw`\circlearrowright `], ['Leadsto arrow', '⇝', String.raw`\leadsto `],
  ]),
  makeCategory('geometry-trig', 'Geometry & trig', [
    ['Angle', '∠', String.raw`\angle `], ['Perpendicular', '⊥', String.raw`\perp `], ['Parallel', '∥', String.raw`\parallel `], ['Triangle', '△', String.raw`\triangle `],
    ['Square', '□', String.raw`\square `], ['Degrees', '°', String.raw`^{\circ}`], ['Prime', '′', String.raw`^{\prime}`], ['Double prime', '″', String.raw`^{\prime\prime}`],
    ['Sine', 'sin', String.raw`\sin `], ['Cosine', 'cos', String.raw`\cos `], ['Tangent', 'tan', String.raw`\tan `], ['Cosecant', 'csc', String.raw`\csc `],
    ['Secant', 'sec', String.raw`\sec `], ['Cotangent', 'cot', String.raw`\cot `], ['Arcsine', 'arcsin', String.raw`\arcsin `],
    ['Arccosine', 'arccos', String.raw`\arccos `], ['Arctangent', 'arctan', String.raw`\arctan `], ['Hyperbolic sine', 'sinh', String.raw`\sinh `],
    ['Hyperbolic cosine', 'cosh', String.raw`\cosh `], ['Hyperbolic tangent', 'tanh', String.raw`\tanh `], ['Pi', 'π', String.raw`\pi `], ['Tau', 'τ', String.raw`\tau `],
    ['Spherical angle', '∢', String.raw`\sphericalangle `], ['Measured angle', '∡', String.raw`\measuredangle `],
  ]),
  makeCategory('probability', 'Probability & stats', [
    ['Probability', 'P(A)', String.raw`P(¤)`], ['Conditional probability', 'P(A|B)', String.raw`P(¤\mid )`],
    ['Expectation', 'E[X]', String.raw`\mathbb{E}[¤]`], ['Variance', 'Var(X)', String.raw`\operatorname{Var}(¤)`], ['Covariance', 'Cov(X,Y)', String.raw`\operatorname{Cov}(¤)`],
    ['Mean mu', 'μ', String.raw`\mu `], ['Standard deviation sigma', 'σ', String.raw`\sigma `], ['Variance sigma squared', 'σ²', String.raw`\sigma^2`],
    ['Sample mean x bar', 'x̄', String.raw`\bar{x}`], ['Sample mean y bar', 'ȳ', String.raw`\bar{y}`], ['Estimate x hat', 'x̂', String.raw`\hat{x}`], ['Estimate p hat', 'p̂', String.raw`\hat{p}`],
    ['Normal distribution', 'N(μ, σ²)', String.raw`\mathcal{N}(¤,\sigma^2)`], ['Distributed as', '∼', String.raw`\sim `], ['Independent identically distributed', 'iid', String.raw`\text{i.i.d.}`],
    ['Quantile', 'Qₚ', String.raw`Q_{¤}`], ['Probability density', 'f(x)', String.raw`f_{X}(¤)`], ['Cumulative distribution', 'F(x)', String.raw`F_{X}(¤)`],
    ['Expected value sum', 'Σ pᵢxᵢ', String.raw`\sum_{i=¤}^{n} p_i x_i`], ['Conditional expectation', 'E[X|Y]', String.raw`\mathbb{E}[¤\mid Y]`],
    ['Choose n k', 'n choose k', String.raw`\binom{¤}{}`], ['Sample space', 'Ω', String.raw`\Omega `], ['Independent', '⫫', String.raw`\mathrel{\perp\!\!\!\perp}`],
  ]),
  makeCategory('formatting', 'Formatting', [
    ['Fraction', 'a/b', String.raw`\frac{¤}{}`], ['Display fraction', 'a/b', String.raw`\dfrac{¤}{}`], ['Text fraction', 'a/b', String.raw`\tfrac{¤}{}`], ['Continued fraction', 'a/b', String.raw`\cfrac{¤}{}`],
    ['Square root', '√x', String.raw`\sqrt{¤}`], ['Nth root', 'ⁿ√x', String.raw`\sqrt[¤]{}`], ['Superscript', 'xⁿ', String.raw`^{¤}`], ['Subscript', 'xₙ', String.raw`_{¤}`],
    ['Overline', 'x̄', String.raw`\overline{¤}`], ['Underline', 'x̲', String.raw`\underline{¤}`], ['Hat', 'x̂', String.raw`\hat{¤}`], ['Wide hat', 'x̂', String.raw`\widehat{¤}`],
    ['Tilde', 'x̃', String.raw`\tilde{¤}`], ['Wide tilde', 'x̃', String.raw`\widetilde{¤}`], ['Vector arrow', 'x⃗', String.raw`\vec{¤}`],
    ['Dot', 'ẋ', String.raw`\dot{¤}`], ['Double dot', 'ẍ', String.raw`\ddot{¤}`], ['Triple dot', 'x⃛', String.raw`\dddot{¤}`],
    ['Binomial coefficient', '(n k)', String.raw`\binom{¤}{}`], ['Text in math', 'text', String.raw`\text{¤}`], ['Operator name', 'f(x)', String.raw`\operatorname{¤}`],
    ['Aligned equations', 'a=b', String.raw`\begin{aligned}¤ &= \\ &= \end{aligned}`],
    ['Cases', '{a,b}', String.raw`\begin{cases}¤ & \text{if } \\ & \text{otherwise}\end{cases}`],
    ['Limit template', 'lim', String.raw`\lim_{¤\to\infty}`],
    ['Wide left delimiter', '⟮ ⟯', String.raw`\left(¤\right)`], ['Wide braces', '{ }', String.raw`\left\{¤\right\}`],
    ['Blackboard bold', 'ℝ', String.raw`\mathbb{¤}`], ['Calligraphic', '𝒜', String.raw`\mathcal{¤}`],
    ['Fraktur', '𝔤', String.raw`\mathfrak{¤}`], ['Roman text', 'abc', String.raw`\mathrm{¤}`],
    ['Bold math', '𝐱', String.raw`\mathbf{¤}`], ['Sans serif math', '𝖠', String.raw`\mathsf{¤}`],
    ['Thin space', ' ', String.raw`\,`], ['Medium space', ' ', String.raw`\:`], ['Thick space', ' ', String.raw`\;`], ['Negative thin space', '', String.raw`\!`],
    ['Quad space', ' ', String.raw`\quad `], ['Double quad space', '  ', String.raw`\qquad `],
  ]),
];

export const ALL_MATH_SYMBOLS = MATH_SYMBOL_CATEGORIES.flatMap(({ symbols }) => symbols);

export const FREQUENT_SYMBOL_IDS = [
  'basic:plus', 'basic:minus', 'basic:equals', 'basic:times', 'basic:less-than-or-equal', 'basic:greater-than-or-equal',
  'greek:alpha', 'greek:theta', 'greek:pi', 'calculus:summation', 'calculus:integral', 'calculus:limit',
  'formatting:fraction', 'formatting:square-root', 'formatting:superscript', 'formatting:subscript', 'linear-algebra:2-by-2-matrix',
];

export function searchMathSymbols(query: string): MathSymbol[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return ALL_MATH_SYMBOLS;
  return ALL_MATH_SYMBOLS.filter((symbol) => symbol.searchTerms.includes(needle));
}

export function insertMathSymbol(value: string, start: number, end: number, symbol: MathSymbol) {
  const safeStart = Math.max(0, Math.min(value.length, start));
  const safeEnd = Math.max(safeStart, Math.min(value.length, end));
  return {
    value: `${value.slice(0, safeStart)}${symbol.latex}${value.slice(safeEnd)}`,
    caret: safeStart + symbol.cursorOffset,
  };
}

export function formatLatexForCopy(latex: string, displayMath: boolean): string {
  return displayMath ? `$$${latex}$$` : latex;
}
