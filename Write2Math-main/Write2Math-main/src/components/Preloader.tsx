'use client';

import { useEffect, useState, type CSSProperties } from 'react';

type Phase = 'visible' | 'leaving' | 'hidden';

const WORDMARK = 'Write2Math';
const MIN_SHOW_MS = 3000;
const MAX_WAIT_MS = 6000;
const LEAVE_MS = 620;

type Readiness = {
  mounted: boolean;
  fonts: boolean;
  page: boolean;
};

/**
 * Brand preloader: a drafting-paper title card. One red stroke draws the Σ,
 * the wordmark rises letter by letter, three proof ticks track real readiness
 * (mounted, fonts, page load), then the paper sheet lifts away while the
 * homepage enters. Leaves at the later of 3 s and real readiness, with a 6 s
 * safety cap. Reduced motion shows the finished card and leaves as soon as
 * the page is ready. Without JavaScript it is hidden.
 */
export function Preloader() {
  const [phase, setPhase] = useState<Phase>('visible');
  const [ready, setReady] = useState<Readiness>({
    mounted: false,
    fonts: false,
    page: false,
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('preloader-on');
    setReady((state) => (state.mounted ? state : { ...state, mounted: true }));

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minShowMs = reduced ? 0 : MIN_SHOW_MS;
    const startedAt = performance.now();

    let finished = false;
    let assetsReady = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let minTimer: ReturnType<typeof setTimeout> | undefined;

    const leave = () => {
      if (finished) return;
      finished = true;
      clearTimeout(capTimer);
      if (minTimer) clearTimeout(minTimer);
      setPhase('leaving');
      root.classList.remove('preloader-on');
      root.classList.add('preloader-reveal');
      hideTimer = setTimeout(() => {
        setPhase('hidden');
        root.classList.remove('preloader-reveal');
      }, LEAVE_MS);
    };

    const leaveWhenDue = () => {
      if (finished || !assetsReady) return;
      const remaining = minShowMs - (performance.now() - startedAt);
      if (remaining <= 0) leave();
      else if (!minTimer) minTimer = setTimeout(leave, remaining);
    };

    const capTimer = setTimeout(leave, MAX_WAIT_MS);

    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    const pageReady =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            window.addEventListener('load', () => resolve(), { once: true });
          });

    fontsReady.then(() => setReady((state) => ({ ...state, fonts: true })));
    pageReady.then(() => setReady((state) => ({ ...state, page: true })));

    const settle = () => {
      assetsReady = true;
      leaveWhenDue();
    };
    Promise.all([fontsReady, pageReady]).then(settle, settle);

    return () => {
      finished = true;
      clearTimeout(capTimer);
      if (minTimer) clearTimeout(minTimer);
      if (hideTimer) clearTimeout(hideTimer);
      root.classList.remove('preloader-on', 'preloader-reveal');
    };
  }, []);

  if (phase === 'hidden') return null;

  const allReady = ready.mounted && ready.fonts && ready.page;

  return (
    <div
      className={`preloader${phase === 'leaving' ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="preloader-crop preloader-crop-tl" aria-hidden="true" />
      <span className="preloader-crop preloader-crop-tr" aria-hidden="true" />
      <span className="preloader-crop preloader-crop-bl" aria-hidden="true" />
      <span className="preloader-crop preloader-crop-br" aria-hidden="true" />

      <div className="preloader-poster" aria-hidden="true">
        <div className="preloader-lockup">
          <svg
            className="preloader-sigma"
            viewBox="0 0 64 96"
            fill="none"
            aria-hidden="true"
          >
            <path
              className="preloader-sigma-stroke"
              pathLength="1"
              d="M 50 14 H 14 L 38 48 L 14 82 H 50"
            />
          </svg>
          <p className="preloader-name font-headline">
            {WORDMARK.split('').map((letter, index) => (
              <span
                key={`${letter}-${index}`}
                className="preloader-letter"
                style={{ '--i': index } as CSSProperties}
              >
                {letter}
              </span>
            ))}
          </p>
        </div>

        <p className="preloader-caption">Handwriting to LaTeX</p>
        <span className="preloader-rule" />

        <div className="preloader-meta">
          <span className="preloader-ticks">
            <span className={`preloader-tick${ready.mounted ? ' is-on' : ''}`} />
            <span className={`preloader-tick${ready.fonts ? ' is-on' : ''}`} />
            <span className={`preloader-tick${ready.page ? ' is-on' : ''}`} />
          </span>
          <span className={`preloader-status${allReady ? ' is-ready' : ''}`}>
            {allReady ? 'Ready' : 'Loading the workspace'}
          </span>
        </div>
      </div>
      <span className="sr-only">Loading Write2Math</span>
    </div>
  );
}
