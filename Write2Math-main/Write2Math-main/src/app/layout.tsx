import type { Metadata } from 'next';
import Script from 'next/script';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { Preloader } from "@/components/Preloader";

export const metadata: Metadata = {
  metadataBase: new URL('https://write2math.vercel.app'),
  title: {
    default: 'Handwriting to LaTeX Converter | Write2Math',
    template: '%s | Write2Math',
  },
  description:
    'Convert handwritten equations and full pages of math into editable LaTeX. Draw or upload a page, review the result, and copy the source.',
  applicationName: 'Write2Math',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: 'https://write2math.vercel.app/',
    siteName: 'Write2Math',
    title: 'Handwriting to LaTeX Converter | Write2Math',
    description:
      'Turn handwritten equations and full pages into editable LaTeX. Draw or upload, review, and copy.',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary',
    title: 'Handwriting to LaTeX Converter | Write2Math',
    description:
      'Convert handwritten equations and full pages into editable LaTeX.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  keywords: [
    'handwriting to LaTeX',
    'handwritten equation recognition',
    'math OCR',
    'equation image to LaTeX',
    'handwritten math converter',
  ],
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=STIX+Two+Text:ital,wght@0,500;0,600;1,400;1,500&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebApplication',
              name: 'Write2Math',
              url: 'https://write2math.vercel.app/',
              description:
                'Convert handwritten equations and full pages of math into editable LaTeX.',
              applicationCategory: 'UtilitiesApplication',
              operatingSystem: 'Web',
            }),
          }}
        />
        <Script id="MathJax-config" strategy="beforeInteractive">
          {`window.MathJax = {
            loader: { load: ['[tex]/mathtools', '[tex]/extpfeil', '[tex]/unicode'] },
            tex: { packages: { '[+]': ['mathtools', 'extpfeil', 'unicode'] } }
          };`}
        </Script>
      </head>
      <body className="font-body antialiased">
        <noscript>
          <style>{`.preloader { display: none; }`}</style>
        </noscript>
        <Preloader />
        {children}
        <Toaster />
        <Analytics />
        <Script
          id="MathJax-script"
          src="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-mml-chtml.js"
          integrity="sha384-Wuix6BuhrWbjDBs24bXrjf4ZQ5aFeFWBuKkFekO2t8xFU0iNaLQfp2K6/1Nxveei"
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          strategy="afterInteractive"
        />
        {process.env.NEXT_PUBLIC_GA_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${process.env.NEXT_PUBLIC_GA_ID}');`}
            </Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
