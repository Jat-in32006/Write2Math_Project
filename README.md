# Write2Math

Write2Math turns handwritten math into editable LaTeX in the browser.
Draw an equation or upload a photo of a page, review the typeset result, fix the source if needed, and copy it.

Live app: [write2math.vercel.app](https://write2math.vercel.app)

## Screenshots

Both images come from the live site.

### Home and drawing workspace

![Write2Math home page](docs/screenshots/landing.png)

### Sample conversion

The live app after converting the built-in sample, `y = x² + 1`. The preview shows the typeset result
and the source box shows the LaTeX that the recognizer returned. Check each line and correct any wrong
symbols in the editor before you copy.

![Write2Math sample recognition result](docs/screenshots/sample-result.png)

## What the app does

- Draw with a mouse, finger, or stylus. Choose a fine or medium nib, switch to the eraser, undo, redo, or clear.
- Upload a photo or scan. Drag and drop and paste also work. Crop the area you want, or load the sample drawing.
- Split a page into lines. A multi-line page gets one card per line with its handwriting crop, typeset preview, and editable LaTeX.
- Edit the LaTeX source, insert symbols from the searchable math keyboard, and see the typeset preview update.
- Copy the source, with an option to wrap it as display math.
- Share a correction, with consent. Shared examples are stored privately and do not train the model yet.
  See [the learning data lifecycle](Write2Math-main/Write2Math-main/docs/learning-pipeline.md).

The workflow has three steps: write or upload, convert, then review and copy.

## Recognition model

- The deployed recognizer is a fine-tuned TexTeller model, version 6.
- Quantized INT8 ONNX files run on CPU, so no GPU is needed at request time.
- Model files: [J2006/write2math-texteller-finetuned-v6](https://huggingface.co/J2006/write2math-texteller-finetuned-v6).
- Benchmark on the 240-image MathWriting-human test sample: **225 of 240 exact matches (93.75%)**.
  The previous version 5 scored 226 of 240 (94.2%) and version 4 scored 223 of 240 (92.9%) on the same sample.
- This is a 240-image sample. Accuracy on other handwriting can be lower. The model can misread
  symbols that look alike, so always check the result.
- For a multi-line page, the backend finds the text lines, recognizes each line, and joins them in
  one `aligned` LaTeX block.

### Backend API

The backend is a FastAPI service in [`vercel-backend/`](vercel-backend). It loads the ONNX files from
Hugging Face on the first cold start and caches them in `/tmp`.

| Route | Method | What it does |
| --- | --- | --- |
| `/` | GET | Returns the model id and device |
| `/recognize` | POST | Takes one image in a multipart field named `file`; returns `latex`, `line_count`, and review flags |
| `/predict/` | POST | Takes one image file and returns the LaTeX for it |

The Next.js app does not call the backend from the browser. Its own route, `/api/recognize`, sends
the image to the backend URL in `BACKEND_URL`.

## Tech stack

| Layer | Tools |
| --- | --- |
| Web app | Next.js 15, React 18, TypeScript, Tailwind CSS, Radix UI |
| Typeset preview | MathJax 3.2.2 with the `mathtools`, `extpfeil`, and `unicode` packages |
| Fonts | IBM Plex Sans, IBM Plex Mono, STIX Two Text |
| Backend | FastAPI, onnxruntime, Pillow, NumPy, Hugging Face Hub |
| Hosting | Vercel for the web app and the backend |
| Training pipeline | Kaggle GPU kernels driven by a GitHub Actions state machine |

## Run locally

You need Node.js 18.18 or newer for the web app, and Python 3.12 for the backend.

### 1. Web app

```bash
cd Write2Math-main/Write2Math-main
npm install
```

Create a file named `.env.local` in that folder:

```bash
BACKEND_URL=http://localhost:8502
```

Then start the dev server:

```bash
npm run dev
```

Open [http://localhost:9002](http://localhost:9002).

Other scripts:

```bash
npm run typecheck    # TypeScript check
npm run test:symbols # Tests for the math symbol keyboard
npm run lint
```

### 2. Recognition backend

```bash
cd vercel-backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8502
```

Check that it is up: open [http://localhost:8502/](http://localhost:8502/).

Environment variables:

| Variable | Where | Use |
| --- | --- | --- |
| `HF_MODEL_TOKEN` | Backend | Optional Hugging Face token for downloading the model files |
| `BACKEND_URL` | Web app | URL of the recognition backend |
| `BLOB_READ_WRITE_TOKEN` | Web app | Private Vercel Blob store for shared corrections |
| `LEARNING_ADMIN_TOKEN` | Web app | Secret for the `/admin/learning` dashboard |
| `CRON_SECRET` | Web app | Protects the daily maintenance route |

## Project layout

| Path | What it contains |
| --- | --- |
| [`Write2Math-main/Write2Math-main/`](Write2Math-main/Write2Math-main) | The Next.js web app |
| [`vercel-backend/`](vercel-backend) | The FastAPI recognition backend and ONNX loader |
| [`kaggle-math-ocr/`](kaggle-math-ocr) | TexTeller fine-tuning notebooks, stage kernels, and outputs |
| [`pipeline/`](pipeline) | The seven-stage Kaggle training pipeline. See [its README](pipeline/README.md) |
| [`TexTeller-upstream/`](TexTeller-upstream) | Upstream TexTeller source (Apache 2.0) |
| [`LaTeX-OCR-main/`](LaTeX-OCR-main) | LaTeX-OCR (pix2tex) source from an earlier version of the recognizer |
| [`Roo-Code/`](Roo-Code) | Vendored Roo-Code source |
| [`docs/screenshots/`](docs/screenshots) | Screenshots used in this README |

The two main projects are also stored as `Write2Math-main.zip` and `LaTeX-OCR-main.zip`. Edit the
folders; the zip files are only for download.

## Docs

- [Design guide](Write2Math-main/Write2Math-main/docs/DESIGN.md): colours, contrast ratios, type, spacing, motion rules, and accessibility checks.
- [Learning data lifecycle](Write2Math-main/Write2Math-main/docs/learning-pipeline.md): what happens to shared corrections and what the model can and cannot learn from them.
- [Math symbol support](Write2Math-main/Write2Math-main/docs/math-symbol-support.md): the symbol keyboard, the renderer, and the recognition benchmark notes.
- [Training pipeline](pipeline/README.md): how the seven Kaggle stages are triggered and checked.

## Deploy

- **Web app**: Vercel project `write2math`, root folder `Write2Math-main/Write2Math-main`. Set `BACKEND_URL` to the backend URL.
  From that folder you can also run `vercel --prod`.
- **Backend**: Vercel project in `vercel-backend/`. The function downloads the ONNX files from Hugging Face on cold start.
  Set `HF_MODEL_TOKEN` if the model repo needs a token.

## Limits

- Recognition is not perfect. Always check the typeset result against your handwriting, especially on full pages.
- Shared corrections are stored privately after consent. They are candidates only and do not train the recognizer yet.
  Clearing the browser data removes the delete key for those examples.
- The public app uses a single CPU backend. A full page can take a few seconds to convert.

## Credits and licences

- The recognizer builds on [TexTeller](https://github.com/OleehyO/TexTeller). The upstream source in `TexTeller-upstream/` carries the Apache 2.0 licence.
- `LaTeX-OCR-main/`, `Roo-Code/`, and the web app keep their own licence files in their folders.
- MathJax is loaded from the jsDelivr CDN.
