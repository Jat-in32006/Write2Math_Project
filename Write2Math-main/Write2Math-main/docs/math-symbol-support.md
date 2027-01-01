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

The deployed recognizer is the fine-tuned TexTeller v5 model, running as quantized INT8 ONNX files on CPU. On the 240-image MathWriting-human test sample, strict full-formula exact match was 226/240 (94.2%). The previous version 4 scored 223/240 (92.9%) on the same sample.

This is one 240-image sample, so accuracy on other handwriting can be lower. The model can misread symbols that look alike. Per-symbol visual accuracy has not been measured; it would need a labeled handwriting set and a separate evaluation.

Earlier models scored lower on the same sample. Screen2Tex Student 104M had 153/240 exact matches (63.8%), with Greek lookalike errors such as `\\Gamma` read as `T`, `\\theta` as `\\sigma`, and `\\omega` as `w`. The app does not train from shared corrections yet; see [the learning data lifecycle](learning-pipeline.md).

## References

- [MathJax 3.2 AMS commands and environments](https://docs.mathjax.org/en/v3.2/input/tex/extensions/ams.html)
- [MathJax 3.2 TeX input components and default extensions](https://docs.mathjax.org/en/v3.2/web/components/input.html)
- [MathJax 3.2 `mathtools`](https://docs.mathjax.org/en/v3.2/input/tex/extensions/mathtools.html)
- [MathJax 3.2 Unicode extension](https://docs.mathjax.org/en/v3.2/input/tex/extensions/unicode.html)
- [Screen2Tex Student 104M model card](https://huggingface.co/wei2hu0/screen2tex-student-104m)
