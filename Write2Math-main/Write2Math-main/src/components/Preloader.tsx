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
      <div className="preloader-stage" aria-hidden="true">
        <div className="preloader-plot">
          <svg className="preloader-graph" viewBox="0 0 240 160" fill="none">
            <g className="preloader-axes">
              <line x1="6" y1="146" x2="234" y2="146" />
              <line x1="14" y1="154" x2="14" y2="6" />
            </g>
            <path
              className="preloader-curve"
              pathLength="1"
              d="M 34 14 C 64 14 88 102 126 102 C 164 102 188 14 216 14"
            />
          </svg>
          <span className="preloader-formula font-headline italic">
            y = x<sup>2</sup> + 1
          </span>
        </div>

        <div className="preloader-brand">
          <span className="preloader-mark">
            <Sigma className="h-6 w-6" />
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
