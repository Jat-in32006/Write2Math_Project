# Symbol keyboard, renderer, and handwriting recognition

## LaTeX renderer

The preview uses MathJax 3.2.2 with its combined TeX/MathML/CHTML component. That component includes the AMS package by default. The app explicitly loads MathJax's `mathtools`, `extpfeil`, and `unicode` packages for the additional relation, arrow, and Unicode templates in the keyboard.

The keyboard contains 289 entries across arithmetic, Greek, calculus, sets and logic, linear algebra, number systems, advanced relations, arrows, geometry and trigonometry, probability and statistics, and formatting. The expressions use the renderer's documented TeX macros and environments. For example, MathJax 3.2 documents the AMS commands and environments used for fractions, operators, matrices, cases, and aligned equations; `mathtools` and `extpfeil` are explicitly configured for their additional commands. Surface and volume integral signs use MathJax's documented Unicode macro because `\\oiint` and `\\oiiint` are not part of the default AMS command list.

Run the dependency-free test suite with:

```sh
npm run test:symbols
```

The tests check unique entries, search by name and LaTeX, insertion and caret placement, balanced template groups, matrix environment pairing, configured renderer packages, and exact copy output.

## Handwriting recognition is separate

The deployed recognizer is Screen2Tex Student 104M. Its published tokenizer has 1,003 entries and contains common tokens such as `\\alpha`, `\\Gamma`, `\\partial`, `\\nabla`, `\\sum`, `\\int`, `\\mathbb`, and `\\xrightarrow`. A token being available only means the decoder can emit that text; it does not show that the image model reliably identifies the handwritten symbol.

On the existing 240-image held-out MathWriting sample, strict full-formula exact match was 153/240 (63.8%). Within that sample, exact full-formula match was 51/94 for formulas containing a Greek command, 2/4 for formulas containing a matrix environment, 26/42 for formulas containing a calculus command, and 64/97 for formulas containing a fraction or root. These groups overlap; each figure scores the entire formula, not an isolated symbol. The evaluation notes report Greek lookalike errors such as `\\Gamma` read as `T`, `\\theta` as `\\sigma`, and `\\omega` as `w`.

The model card says the model was trained on 1.96 million formula images and publishes quantized ONNX inference files. Those files and token vocabulary do not provide a trainable checkpoint. This UI change does not fine-tune the model or claim any recognition-accuracy improvement. Per-symbol visual accuracy would require a labeled handwriting set and a separate evaluation.

## References

- [MathJax 3.2 AMS commands and environments](https://docs.mathjax.org/en/v3.2/input/tex/extensions/ams.html)
- [MathJax 3.2 TeX input components and default extensions](https://docs.mathjax.org/en/v3.2/web/components/input.html)
- [MathJax 3.2 `mathtools`](https://docs.mathjax.org/en/v3.2/input/tex/extensions/mathtools.html)
- [MathJax 3.2 Unicode extension](https://docs.mathjax.org/en/v3.2/input/tex/extensions/unicode.html)
- [Screen2Tex Student 104M model card](https://huggingface.co/wei2hu0/screen2tex-student-104m)
