'use client';

import { useEffect, useRef } from 'react';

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
}

export const MathJaxWrapper = ({ latex, force }: MathJaxWrapperProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    node.textContent = `\\(${latex}\\)`;
    const runTypeset = () => {
      const mj = window.MathJax as any;
      if (!mj) return;
      try {
        if (typeof mj.typesetPromise === 'function') {
          mj.typesetPromise([node]);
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
  }, [latex, force]);

  // MathJax v3 uses \(...\) for inline math and \[...\] for display math.
  // We'll wrap the expression for it to be discovered and rendered.
  return (
    // The key forces React to re-mount the component when latex or force changes.
    <div key={`${latex}-${force ?? ''}`} ref={containerRef}></div>
  );
};
