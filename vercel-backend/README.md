# Write2Math recognition backend

FastAPI inference API for the Write2Math web app. It runs the fine-tuned TexTeller v6 model as
quantized INT8 ONNX files on CPU. The files come from the Hugging Face repo
[J2006/write2math-texteller-finetuned-v6](https://huggingface.co/J2006/write2math-texteller-finetuned-v6)
and are downloaded on the first cold start, then cached under `/tmp` for the warm function instance.
No external inference API is used.

- Version 6 is the selected best model of the seven-stage training run (run `20261231T104214Z-full-b2bc79`, stage 4).
- Benchmark on the 240-image MathWriting-human test sample: 225 of 240 exact matches (93.75%).
  The previous version 5 scored 226 of 240 (94.2%) on the same sample.
- Model files are read on cold start. Set `HF_MODEL_TOKEN` if the repo needs a token.
- Upstream TexTeller source is in `../TexTeller-upstream/` and carries the Apache 2.0 licence.
  The web app is in `../Write2Math-main/Write2Math-main/`.

## Routes

| Route | Method | Body | Returns |
| --- | --- | --- | --- |
| `/` | GET | - | model id and device |
| `/recognize` | POST | multipart field `file` (image) | `latex`, `line_count`, `suspicious`, `possible_clarifications`, `error` |
| `/predict/` | POST | multipart field `file` (one formula image) | LaTeX string |
| `/bytes/` | POST | raw image bytes | LaTeX string |

`/recognize` handles a full page: it finds the text lines, recognizes each line, and joins them
in one `aligned` LaTeX block.

## Run locally

You need Python 3.12.

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8502
```

Then open [http://localhost:8502/](http://localhost:8502/) to check that it is up.

From the web app folder (`../Write2Math-main/Write2Math-main`), set this in `.env.local`:

```bash
BACKEND_URL=http://localhost:8502
```
