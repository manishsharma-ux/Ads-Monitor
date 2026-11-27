import type { Metadata, Viewport } from 'next';
import { Saira } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import { EngineProvider } from '@/lib/store';
import './globals.css';

// One family at three widths: condensed heavy italic for scores, narrow italic for headings,
// normal for reading. next/font self-hosts it at build time; nothing is fetched at runtime.
const saira = Saira({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], style: ['normal', 'italic'], variable: '--font-saira', display: 'swap' });

export const metadata: Metadata = {
  title: 'ADS Monitor',
  description: 'Which products to relaunch, scale, fix or stop, and why. A ROAS read-out for Meta ads that runs in your browser.',
};

export const viewport: Viewport = { themeColor: '#08122b', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={saira.variable}>
      <body>
        <EngineProvider>
          <AppShell>{children}</AppShell>
        </EngineProvider>
      </body>
    </html>
  );
}
