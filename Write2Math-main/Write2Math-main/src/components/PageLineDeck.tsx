'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, PencilLine } from 'lucide-react';
import { MathJaxWrapper } from './MathJaxWrapper';

function splitAlignedLines(latex: string): string[] {
  const body = latex
    .replace(/^\s*\\begin\{(?:aligned|align\*?)\}\s*/, '')
    .replace(/\s*\\end\{(?:aligned|align\*?)\}\s*$/, '');
  const lines: string[] = [];
  let depth = 0;
  let envDepth = 0;
  let start = 0;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    // Row breaks inside a nested environment (a matrix, cases, an array)
    // belong to that environment, not to the page.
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
      lines.push(body.slice(start, index).trim().replace(/^&\s*/, ''));
      index += 1;
      if (body[index + 1] === '[') {
        const close = body.indexOf(']', index + 2);
        if (close !== -1) index = close;
      }
      start = index + 1;
    }
  }
  lines.push(body.slice(start).trim().replace(/^&\s*/, ''));
  return lines.filter(Boolean);
}

function toAlignedLatex(lines: string[]) {
  return `\\begin{aligned}\n${lines.map((line) => `& ${line}`).join(' \\\\\n')}\n\\end{aligned}`;
}

function getLineCrops(imageData: string, count: number): Promise<string[]> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, 1200 / image.width, 1800 / image.height);
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return resolve([]);
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        const inkRows: number[] = [];
        const minInk = Math.max(2, Math.floor(width * 0.001));
        for (let y = 0; y < height; y += 1) {
          let ink = 0;
          for (let x = 0; x < width; x += 2) {
            const i = (y * width + x) * 4;
            const gray = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
            if (gray < 158) ink += 1;
          }
          const density = ink / Math.ceil(width / 2);
          if (ink >= minInk && density < 0.58) inkRows.push(y);
        }
        const joinGap = Math.max(7, Math.min(32, Math.round(height / count * 0.12)));
        const bands: Array<{ top: number; bottom: number }> = [];
        for (const y of inkRows) {
          const last = bands[bands.length - 1];
          if (!last || y - last.bottom > joinGap) bands.push({ top: y, bottom: y + 1 });
          else last.bottom = y + 1;
        }
        let usable = bands.filter((band) => band.bottom - band.top >= Math.max(3, height * 0.003));
        while (usable.length > count) {
          let closest = 0;
          let gap = Infinity;
          for (let i = 0; i < usable.length - 1; i += 1) {
            const nextGap = usable[i + 1].top - usable[i].bottom;
            if (nextGap < gap) { gap = nextGap; closest = i; }
          }
          const first = usable[closest];
          const second = usable[closest + 1];
          usable.splice(closest, 2, { top: first.top, bottom: second.bottom });
        }
        if (usable.length !== count) return resolve([]);
        const pad = Math.max(5, Math.round(height * 0.008));
        resolve(usable.map(({ top, bottom }) => {
          const y = Math.max(0, top - pad);
          const end = Math.min(height, bottom + pad);
          const crop = document.createElement('canvas');
          crop.width = width;
          crop.height = end - y;
          crop.getContext('2d')?.drawImage(canvas, 0, y, width, crop.height, 0, 0, width, crop.height);
          return crop.toDataURL('image/png');
        }));
      } catch {
        resolve([]);
      }
    };
    image.onerror = () => resolve([]);
    image.src = imageData;
  });
}

function cropFromBoxes(imageData: string, boxes: number[][]): Promise<string[]> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        resolve(boxes.map(([x0, y0, x1, y1]) => {
          const sx = Math.max(0, Math.min(width - 1, Math.round(x0 * width)));
          const sy = Math.max(0, Math.min(height - 1, Math.round(y0 * height)));
          const sw = Math.max(1, Math.min(width - sx, Math.round((x1 - x0) * width)));
          const sh = Math.max(1, Math.min(height - sy, Math.round((y1 - y0) * height)));
          const canvas = document.createElement('canvas');
          canvas.width = sw;
          canvas.height = sh;
          canvas.getContext('2d')?.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
          return canvas.toDataURL('image/png');
        }));
      } catch {
        resolve([]);
      }
    };
    image.onerror = () => resolve([]);
    image.src = imageData;
  });
}

export function PageLineDeck({ latex, imageData, lineBoxes, onLatexChange }: {
  latex: string;
  imageData: string | null;
  lineBoxes?: number[][];
  onLatexChange: (latex: string) => void;
}) {
  const lines = useMemo(() => splitAlignedLines(latex), [latex]);
  const [crops, setCrops] = useState<string[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [reviewed, setReviewed] = useState<Set<number>>(() => new Set());

  // Boxes from the server match the rows it actually read, so prefer them.
  const boxKey = lineBoxes ? lineBoxes.map((box) => box.join(',')).join(';') : '';
  useEffect(() => {
    let cancelled = false;
    setReviewed(new Set());
    setEditing(null);
    if (!imageData || lines.length < 2) { setCrops([]); return; }
    const boxes = lineBoxes && lineBoxes.length === lines.length ? lineBoxes : null;
    (boxes ? cropFromBoxes(imageData, boxes) : getLineCrops(imageData, lines.length)).then((result) => {
      if (!cancelled) setCrops(result);
    });
    return () => { cancelled = true; };
    // boxKey stands for lineBoxes so a new array with the same boxes does not re-crop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageData, lines.length, boxKey]);

  if (lines.length < 2) return null;
  const updateLine = (index: number, value: string) => {
    const updated = [...lines];
    updated[index] = value;
    onLatexChange(toAlignedLatex(updated));
    setReviewed((current) => { const next = new Set(current); next.delete(index); return next; });
  };

  return (
    <section className="line-review" aria-label="Review recognized page lines">
      <div className="line-review-heading">
        <div><h3>Review each line</h3><p>Compare handwriting with the result. Check decimal commas and similar letters.</p></div>
        <span aria-live="polite">{reviewed.size} of {lines.length} checked</span>
      </div>
      {imageData && !crops.length && <figure className="line-review-full-page"><img src={imageData} alt="Original handwritten page for comparing recognized lines" /><figcaption>Original page · individual line crops were unavailable.</figcaption></figure>}
      <ol className="line-review-list">
        {lines.map((line, index) => (
          <li className="line-review-item" key={index}>
            <div className="line-review-item-heading">
              <h4>Line {index + 1} of {lines.length}</h4>
              {reviewed.has(index) && <span className="line-review-confirmed"><Check aria-hidden="true" /> Reviewed</span>}
            </div>
            {imageData && (crops[index] ? <div className="line-review-handwriting"><img src={crops[index]} alt={`Handwritten line ${index + 1}`} /></div> : <p className="line-review-crop-unavailable">Line crop unavailable; compare with the original page above.</p>)}
            <div className="line-review-typeset" aria-label={`Typeset result for line ${index + 1}`}><MathJaxWrapper latex={line || '\\,'} display align="left" /></div>
            {editing === index ? (
              <div className="line-review-edit-row">
                <input autoFocus aria-label={`Edit LaTeX for line ${index + 1}`} value={line} onChange={(event) => updateLine(index, event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setEditing(null); }} className="line-review-source" spellCheck={false} autoCapitalize="off" autoCorrect="off" />
                <button type="button" onClick={() => setEditing(null)}>Done</button>
              </div>
            ) : <code className="line-review-source-readonly">{line}</code>}
            <div className="line-review-actions">
              <button type="button" className="line-review-edit" onClick={() => setEditing(editing === index ? null : index)}><PencilLine aria-hidden="true" /> {editing === index ? 'Editing line' : 'Edit line'}</button>
              <button type="button" className="line-review-mark" onClick={() => setReviewed((current) => new Set(current).add(index))} aria-pressed={reviewed.has(index)}><Check aria-hidden="true" /> {reviewed.has(index) ? 'Reviewed' : 'Looks right'}</button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
