'use client';

import { useRef, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { MathJaxWrapper } from './MathJaxWrapper';

const SAMPLE_LATEX = 'y=x^2+1';

export function ConversionDemo() {
  const [showLatex, setShowLatex] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const resetTilt = () => {
    cardRef.current?.style.setProperty('--tilt-x', '0deg');
    cardRef.current?.style.setProperty('--tilt-y', '0deg');
  };

  const updateTilt = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    cardRef.current?.style.setProperty('--tilt-x', `${x * 7}deg`);
    cardRef.current?.style.setProperty('--tilt-y', `${y * 6}deg`);
  };

  const flip = () => setShowLatex((current) => !current);
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      flip();
    }
  };

  return (
    <div className="conversion-demo">
      <div className="conversion-demo-scene">
        <div
          ref={cardRef}
          className={`conversion-demo-card${showLatex ? ' is-flipped' : ''}`}
          role="button"
          tabIndex={0}
          aria-pressed={showLatex}
          aria-label={showLatex ? 'Show handwritten equation' : 'Show typeset equation'}
          onClick={flip}
          onKeyDown={handleKeyDown}
          onPointerMove={updateTilt}
          onPointerLeave={resetTilt}
          onBlur={resetTilt}
        >
          <div className="conversion-demo-face conversion-demo-front">
            <span className="conversion-demo-label"><span className="demo-dot" /> Handwritten</span>
            <svg viewBox="0 0 640 220" role="img" aria-label="Handwritten y equals x squared plus one">
              <path
                d="M54 126 Q67 99 79 126 Q90 149 101 117 Q108 99 116 121 M151 111 H193 M151 132 H193 M226 130 Q244 84 260 122 Q268 142 283 113 Q292 95 302 124 M319 102 Q333 89 341 101 L329 117 Q351 116 348 132 Q345 148 321 139 M386 120 H427 M406 100 V140 M465 104 L482 94 L482 143"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="conversion-demo-hint">Tap or press Enter to typeset</span>
          </div>

          <div className="conversion-demo-face conversion-demo-back" aria-hidden={!showLatex}>
            <span className="conversion-demo-label"><span className="demo-dot" /> Typeset LaTeX</span>
            <div className="conversion-demo-equation"><MathJaxWrapper latex={SAMPLE_LATEX} /></div>
            <code>y=x^2+1</code>
          </div>
        </div>
      </div>

      <button type="button" className="conversion-demo-toggle" onClick={flip} aria-label="Flip handwriting and LaTeX preview">
        <ArrowLeftRight aria-hidden="true" />
        {showLatex ? 'Show handwriting' : 'See it typeset'}
      </button>
    </div>
  );
}
