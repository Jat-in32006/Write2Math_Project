'use client';

import { useEffect, useState } from 'react';
import { Sigma } from 'lucide-react';

type Phase = 'visible' | 'leaving' | 'hidden';

const MAX_WAIT_MS = 3000;
const LEAVE_MS = 300;

/**
 * Brand preloader shown until the page and fonts are ready.
 * It leaves as soon as the load event fires, with a short safety cap,
 * and removes itself from the page so it never blocks focus or input.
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
    const pageReady =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            window.addEventListener('load', () => resolve(), { once: true });
          });
    const fontsReady = document.fonts?.ready ?? Promise.resolve();

    Promise.all([pageReady, fontsReady]).then(leave, leave);

    return () => {
      finished = true;
      clearTimeout(capTimer);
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
