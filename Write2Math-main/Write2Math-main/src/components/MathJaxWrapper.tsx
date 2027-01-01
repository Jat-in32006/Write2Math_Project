'use client';

import { useEffect, useRef } from 'react';
import { stripOuterMathDelimiters } from '@/lib/latex';

declare global {
  interface Window {
    MathJax: {
      typeset: () => void;
    };
  }
}

interface MathJaxWrapperProps {
  latex: string;
  force?: number | string;
  display?: boolean;
  scale?: number;
  align?: 'left' | 'center';
}

export const MathJaxWrapper = ({ latex, force, display = false, scale = 1, align = 'center' }: MathJaxWrapperProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const expression = stripOuterMathDelimiters(latex);
    node.textContent = display ? `\\[${expression}\\]` : `\\(${expression}\\)`;
    if (display) {
      node.style.width = 'max-content';
      node.style.maxWidth = 'none';
    }

    let disposed = false;

    const runTypeset = () => {
      const mj = window.MathJax as any;
      if (!mj) return;
      try {
        if (typeof mj.typesetPromise === 'function') {
          mj.typesetPromise([node]).then(() => {
            if (disposed) return;
          }).catch((e: unknown) => console.error('MathJax typesetting error:', e));
        } else if (typeof mj.typeset === 'function') {
          mj.typeset();
        }
      } catch (e) {
        console.error('MathJax typesetting error:', e);
      }
    };

    if ((window as any).MathJax) {
      runTypeset();
    } else {
      const script = document.getElementById('MathJax-script');
      if (script) {
        script.addEventListener('load', runTypeset, { once: true });
      }
    }
    return () => {
      disposed = true;
    };
  }, [latex, force, display]);

  // MathJax v3 uses \(...\) for inline math and \[...\] for display math.
  // We'll wrap the expression for it to be discovered and rendered.
  return (
    // The key forces React to re-mount the component when latex or force changes.
    <div
      key={`${latex}-${force ?? ''}-${display ? 'display' : 'inline'}`}
      ref={containerRef}
      className={display ? 'mathjax-expression' : undefined}
      style={display ? { transform: `scale(${scale})`, transformOrigin: align === 'left' ? 'left center' : 'center center' } : undefined}
    ></div>
  );
};
