import type { Metadata } from 'next';

import { pixelFont } from './styles/fonts';
import './styles/globals.css';

export const metadata: Metadata = {
  title: 'flip-bo',
  description: 'SNES-style hotseat card game',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body className={pixelFont.className}>{children}</body>
    </html>
  );
}
