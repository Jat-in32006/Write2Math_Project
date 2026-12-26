<div align="center">

# ✍️ Write2Math: project bundle

**Source bundle for the Write2Math handwritten-math-to-LaTeX app and the LaTeX-OCR model code it builds on.**

</div>

## 🖼️ How it looks

These screenshots are from the live site: [write2math.vercel.app](https://write2math.vercel.app)

### Home and drawing workspace

![Write2Math home page](docs/screenshots/landing.png)

### Sample result

Upload or draw handwritten math, then review the typeset result and the editable LaTeX source.

![Write2Math sample recognition result](docs/screenshots/sample-result.png)

## 📦 What is in this repo

| Folder / file | What it is |
|---|---|
| `Write2Math-main/` | The Write2Math web app (Next.js + Genkit). Also included as `Write2Math-main.zip` |
| `LaTeX-OCR-main/` | LaTeX-OCR (pix2tex) source used for image-to-LaTeX recognition. Also included as `LaTeX-OCR-main.zip` |
| `Roo-Code/` | Vendored Roo-Code source |
| `package-lock.json` | Root lockfile |

## 🚀 Where to start

The app itself lives in [`Write2Math-main/Write2Math-main`](Write2Math-main/Write2Math-main). From there:

```bash
npm install
npm run dev          # http://localhost:9002
```

## ℹ️ Notes

- The folders are checked in twice (as folders and as `.zip` archives).
- For the model side, see the README inside `LaTeX-OCR-main/LaTeX-OCR-main`.
