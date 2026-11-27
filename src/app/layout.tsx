import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import { EngineProvider } from '@/lib/store';
import './globals.css';

// One family, used at three widths: expanded for headlines, normal for reading, condensed for numbers.
// next/font downloads it at build time and serves it from this app, so nothing is fetched at runtime.
const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' });

export const metadata: Metadata = {
  title: 'ADS Monitor',
  description: 'Why a product’s ROAS is low, what made your winners work, and how to sell more. Runs in your browser.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#edf0eb' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1522' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <EngineProvider>
          <AppShell>{children}</AppShell>
        </EngineProvider>
      </body>
    </html>
  );
}
