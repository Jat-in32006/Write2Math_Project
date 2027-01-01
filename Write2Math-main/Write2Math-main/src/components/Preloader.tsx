'use client';

import { useEffect, useState } from 'react';
import { Sigma } from 'lucide-react';

type Phase = 'visible' | 'leaving' | 'hidden';

const MIN_SHOW_MS = 3000;
const MAX_WAIT_MS = 6000;
const LEAVE_MS = 300;

/**
 * Brand preloader shown until the page and fonts are ready, and for at least
 * 3 seconds so the scene has time to play. It has a 6 second safety cap,
 * removes itself from the page, and skips the hold under reduced motion.
 */
export function Preloader() {
  const [phase, setPhase] = useState<Phase>('visible');

  useEffect(() => {
    let finished = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    const leave = () => {
      if (finished) return;
      finished = true;
      clearTimeout(capTimer);
      setPhase('leaving');
      hideTimer = setTimeout(() => setPhase('hidden'), LEAVE_MS);
    };

    const capTimer = setTimeout(leave, MAX_WAIT_MS);
    let minTimer: ReturnType<typeof setTimeout> | undefined;
    const minShow =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            minTimer = setTimeout(resolve, MIN_SHOW_MS);
          });
    const pageReady =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            window.addEventListener('load', () => resolve(), { once: true });
          });
    const fontsReady = document.fonts?.ready ?? Promise.resolve();

    Promise.all([pageReady, fontsReady, minShow]).then(leave, leave);

    return () => {
      finished = true;
      clearTimeout(capTimer);
      if (minTimer) clearTimeout(minTimer);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  if (phase === 'hidden') return null;

  return (
    <div
      className={`preloader${phase === 'leaving' ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="preloader-glyphs" aria-hidden="true">
        <span className="preloader-glyph preloader-glyph-1 font-headline">∫</span>
        <span className="preloader-glyph preloader-glyph-2 font-headline">√</span>
        <span className="preloader-glyph preloader-glyph-3 font-headline">π</span>
        <span className="preloader-glyph preloader-glyph-4 font-headline">∞</span>
        <span className="preloader-glyph preloader-glyph-5 font-headline">Σ</span>
        <span className="preloader-glyph preloader-glyph-6 font-headline">∂</span>
      </div>

      <div className="preloader-stage" aria-hidden="true">
        <div className="preloader-card">
          <svg className="preloader-graph" viewBox="0 0 240 150" fill="none">
            <g className="preloader-axes">
              <line x1="22" y1="122" x2="218" y2="122" />
              <line x1="22" y1="138" x2="22" y2="10" />
            </g>
            <path
              className="preloader-curve"
              pathLength="1"
              d="M 52 34 C 76 34 96 102 120 102 C 144 102 164 34 188 34"
            />
          </svg>
          <span className="preloader-scan" />
          <span className="preloader-formula">
            <span className="font-headline italic">
              y = x<sup>2</sup> + 1
            </span>
          </span>
        </div>

        <div className="preloader-brand">
          <span className="preloader-mark">
            <Sigma className="h-5 w-5" />
          </span>
          <p className="preloader-word font-headline text-2xl font-semibold tracking-tight text-primary">
            Write2Math
          </p>
        </div>

        <span className="preloader-line">
          <span className="preloader-line-fill" />
        </span>
      </div>
      <span className="sr-only">Loading Write2Math</span>
    </div>
  );
}
