'use client';

import { useEffect, useState } from 'react';
import { Sigma } from 'lucide-react';

type Phase = 'visible' | 'leaving' | 'hidden';

const MIN_SHOW_MS = 5000;
const MAX_WAIT_MS = 8000;
const LEAVE_MS = 300;

/**
 * Brand preloader shown until the page and fonts are ready, and for at least
 * 5 seconds so the mark has time to read. It has an 8 second safety cap,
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
      <div className="preloader-inner" aria-hidden="true">
        <span className="preloader-mark">
          <Sigma className="h-7 w-7" />
        </span>
        <p className="preloader-word font-headline text-2xl font-semibold tracking-tight text-primary">
          Write2Math
        </p>
        <span className="preloader-line">
          <span className="preloader-line-fill" />
        </span>
      </div>
      <span className="sr-only">Loading Write2Math</span>
    </div>
  );
}
