# Write2Math web app

Next.js app for converting handwritten math to editable LaTeX. It draws, uploads, crops, and
reviews handwritten pages, then shows the typeset result beside the LaTeX source.

- Live site: [write2math.vercel.app](https://write2math.vercel.app)
- Project overview, screenshots, and backend setup: [the root README](../../README.md)
- Design tokens, colour contrast, type, and motion rules: [docs/DESIGN.md](docs/DESIGN.md)
- Shared corrections and data limits: [docs/learning-pipeline.md](docs/learning-pipeline.md)
- Symbol keyboard and renderer notes: [docs/math-symbol-support.md](docs/math-symbol-support.md)

## Run locally

```bash
npm install
```

Create `.env.local` with the backend URL:

```bash
BACKEND_URL=http://localhost:8502
```

```bash
npm run dev          # http://localhost:9002
npm run typecheck
npm run test:symbols
```

The recognition backend lives in `../../vercel-backend`. The app sends images to its own
`/api/recognize` route, which forwards them to `BACKEND_URL`.
