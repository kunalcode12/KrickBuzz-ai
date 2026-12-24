import type { Metadata, Viewport } from 'next';
import { Geist, Saira_Semi_Condensed } from 'next/font/google';
import type { ReactNode } from 'react';
import { preconnect, preload } from 'react-dom';
import { Dock } from '@/components/shell/dock';
import { Providers } from '@/components/shell/providers';
import { themeScript } from '@/components/shell/theme-script';
import { TopBar } from '@/components/shell/top-bar';
import { API_URL, LIVE_MATCH_URL } from '@/lib/env';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const saira = Saira_Semi_Condensed({ subsets: ['latin'], weight: '600', variable: '--font-saira' });

export const metadata: Metadata = {
  title: { default: 'Krikbuzz Live', template: '%s | Krikbuzz Live' },
  description:
    'Live cricket, ball by ball: scores in under a second, commentary, predictions, fan chat and an AI that knows the scorecard.',
  applicationName: 'Krikbuzz Live',
  appleWebApp: { capable: true, title: 'Krikbuzz', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  // On Android the page shrinks above the keyboard, which keeps the chat box in view.
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e6ece8' },
    { media: '(prefers-color-scheme: dark)', color: '#111112' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  // Starts loading the match while the scripts are still on their way.
  preconnect(API_URL);
  preload(LIVE_MATCH_URL, { as: 'fetch', crossOrigin: 'anonymous' });

  return (
    <html lang="en" className={`${geist.variable} ${saira.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>
          <a
            href="#content"
            className="fixed top-3 left-3 z-50 -translate-y-20 rounded-full bg-ink px-5 py-3 font-medium text-white focus:translate-y-0"
          >
            Skip to the match
          </a>
          <div className="mx-auto max-w-[108rem] px-3.5 pt-[env(safe-area-inset-top)] sm:px-5 lg:px-6">
            <TopBar />
            <main id="content" tabIndex={-1} className="outline-none">
              {children}
            </main>
          </div>
          <Dock />
        </Providers>
      </body>
    </html>
  );
}
