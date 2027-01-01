'use client';

import { Sigma } from 'lucide-react';
import { Write2MathClient } from '@/components/Write2MathClient';

const softwareApplication = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Write2Math',
  url: 'https://write2math.vercel.app/',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Any',
  description:
    'A browser based handwriting to LaTeX converter for handwritten equations and full pages of mathematics.',
  featureList: [
    'Draw an equation in the browser',
    'Upload a photo or scan of a math page',
    'Review and edit the recognized LaTeX source',
    'Copy the LaTeX for use in documents and notes',
  ],
};

export default function Home() {
  return (
    <div className="flex flex-col min-h-dvh bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareApplication).replace(/</g, '\\u003c'),
        }}
      />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-primary focus:shadow-lg"
      >
        Skip to content
      </a>
      <header id="top" className="workspace-header w-full">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 flex h-[64px] items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="brand-mark"><Sigma className="h-5 w-5" aria-hidden="true" /></span>
            <span className="font-headline font-semibold text-xl tracking-tight text-primary">Write2Math</span>
          </div>
          <span className="hidden sm:block text-sm text-muted-foreground">Handwriting to LaTeX</span>
        </div>
      </header>

      <main id="main-content" className="workspace-main flex-1 mx-auto w-full max-w-[1480px] px-4 sm:px-7 py-5 sm:py-7">
        <div className="workspace-intro mb-5 sm:mb-7">
          <div>
            <p className="workspace-eyebrow">Handwriting to LaTeX <span aria-hidden="true">·</span> math workspace</p>
            <h1 className="font-headline text-[clamp(1.85rem,1.25rem+1.8vw,2.6rem)] leading-[1.08] font-semibold tracking-tight text-foreground">
              Convert handwritten math to LaTeX.
            </h1>
            <p className="mt-2 max-w-[66ch] text-sm sm:text-base text-muted-foreground">
              Write an equation or upload a full page. Review the result, edit the source, and copy it when it looks right.
            </p>
          </div>
        </div>

        <Write2MathClient />

        <section
          aria-labelledby="guide-heading"
          className="mt-16 border-t border-border pt-10 pb-12"
        >
          <div className="max-w-3xl">
            <p className="workspace-eyebrow">A practical math OCR tool</p>
            <h2 id="guide-heading" className="font-headline text-2xl sm:text-3xl font-semibold tracking-tight">
              Turn equation handwriting and page photos into editable LaTeX
            </h2>
            <p className="mt-4 leading-7 text-muted-foreground">
              Write2Math recognizes handwritten mathematical notation and turns it into LaTeX source you can review.
              Draw a single expression, or upload a photo or scan when your work covers a full page. The result is
              shown as typeset math alongside editable source, so you can check symbols and fix mistakes before
              copying it into a paper, assignment, or set of notes.
            </p>
          </div>

          <div className="mt-8 grid gap-8 sm:grid-cols-3">
            <article>
              <h3 className="font-semibold">Math notation keeps its structure</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Fractions, roots, superscripts, and stacked notation rely on their two-dimensional layout. The
                typeset preview helps you spot when that structure needs a correction.
              </p>
            </article>
            <article>
              <h3 className="font-semibold">Keep longer work organized</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Multiple expressions from a page are grouped in an aligned LaTeX layout, making line breaks and
                relationships easier to inspect in your notes.
              </p>
            </article>
            <article>
              <h3 className="font-semibold">Use the source in your own workflow</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                The editable source is plain LaTeX, ready to adapt for an equation, aligned block, assignment,
                research draft, or personal math notes.
              </p>
            </article>
          </div>

          <div className="mt-10 max-w-3xl">
            <h2 className="font-headline text-xl sm:text-2xl font-semibold tracking-tight">Using the handwriting to LaTeX converter</h2>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
              <li>Write an equation or upload a clear photo or scan of your handwritten math.</li>
              <li>Choose Convert and wait for the recognized LaTeX to appear.</li>
              <li>Check the rendered result, correct the editable source if necessary, and copy it.</li>
            </ol>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              For cleaner recognition, use a sharp, well lit image, keep the writing dark against the page, and leave
              space between separate lines. Always check the result for symbols that look alike in your handwriting.
            </p>
          </div>
        </section>
      </main>

      <footer className="w-full border-t border-border bg-white/80">
        <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-5 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="flex items-center gap-3">
            <span className="brand-mark h-9 w-9" aria-hidden="true">
              <Sigma className="h-4 w-4" />
            </span>
            <div>
              <p className="font-headline font-semibold text-primary">Write2Math</p>
              <p className="text-xs text-muted-foreground">Handwritten math to editable LaTeX</p>
            </div>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <a className="inline-flex min-h-[44px] items-center text-muted-foreground transition-colors hover:text-primary" href="#guide-heading">
              How it works
            </a>
            <a className="inline-flex min-h-[44px] items-center text-muted-foreground transition-colors hover:text-primary" href="#top">
              Back to top <span aria-hidden="true">↑</span>
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
