import type { Metadata } from 'next';
import { Damion, Fraunces, Inter } from 'next/font/google';
import { Suspense } from 'react';
import './globals.css';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Providers } from './providers';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });
const story = Fraunces({ variable: '--font-fraunces', subsets: ['latin'], axes: ['SOFT', 'opsz'] });
const hand = Damion({ variable: '--font-damion', subsets: ['latin'], weight: '400' });

export const metadata: Metadata = {
  title: 'Aeron makes dreams come true',
  description: 'Flight search, booking and ticketing',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${story.variable} ${hand.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>
          {/* Every page paints its own sky over this strip; the header's white words sit on it. */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[89px] bg-ink xl:h-[107px] print:hidden"
          />
          {/* The header marks the current page from the URL, which on dynamic routes is only known
              at request time; the fallback keeps its height so the page does not jump. */}
          <Suspense fallback={<div className="h-[89px] xl:h-[107px]" />}>
            <SiteHeader />
          </Suspense>
          {children}
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
