import type { Metadata } from 'next';
import Script from 'next/script';

import { ThemeProvider } from '@/components/Theme/ThemeProvider';
import { ThemeToggle } from '@/components/Theme/ThemeToggle';
import { themeInitScript } from '@/lib/theme';

import { pixelFont } from './styles/fonts';
import './styles/globals.css';

export const metadata: Metadata = {
  title: 'flip-bo',
  description: 'SNES-style hotseat card game',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
      </head>
      <body className={pixelFont.className}>
        <ThemeProvider>
          <ThemeToggle />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
