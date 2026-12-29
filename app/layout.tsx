import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import { site } from '@/content/site';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/layers.css';
import '@/styles/sections.css';
import '@/styles/contact.css';

// The type follows acnestudios.com: Helvetica Now (Text Regular, Micro Medium) and Helvetica Monospaced.
// Those are commercial Monotype fonts, so they aren't bundled; the stacks in styles/tokens.css ask for them first,
// then the system's Helvetica Neue, then these open stand-ins (latin subsets, SIL OFL, see app/fonts/LICENSES.txt).
const arimo = localFont({
  src: [
    { path: './fonts/arimo-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/arimo-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-arimo',
  display: 'swap',
});
const fragmentMono = localFont({
  src: './fonts/fragment-mono-latin-400-normal.woff2',
  weight: '400',
  variable: '--font-fragment-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: site.title,
  description: site.description,
};

export const viewport: Viewport = {
  themeColor: '#cfcfcb',
  colorScheme: 'light dark',
};

// Runs before first paint: restore the saved theme, and mark the page for the ink reveal
// (skipped with reduced motion, so content simply shows).
const bootScript = `(function(){var d=document.documentElement;try{if(localStorage.getItem('portfolio-theme')==='dark')d.dataset.theme='dark'}catch(e){}if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)d.classList.add('inked')})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${arimo.variable} ${fragmentMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
