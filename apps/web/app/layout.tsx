import type { Metadata } from 'next';
import { Caveat, Damion, Fraunces, Inter, Kalam } from 'next/font/google';
import { Suspense } from 'react';
import './globals.css';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { Providers } from './providers';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });
const story = Fraunces({ variable: '--font-fraunces', subsets: ['latin'], axes: ['opsz'] });
const hand = Damion({ variable: '--font-damion', subsets: ['latin'], weight: '400' });
const title = Caveat({ variable: '--font-caveat', subsets: ['latin'], weight: '700' });
const pen = Kalam({ variable: '--font-kalam', subsets: ['latin'], weight: ['400', '700'] });
const FONTS = [inter, story, hand, title, pen].map((font) => font.variable).join(' ');

/** Shared links show these words with opengraph-image.jpg; its address must be a full one. */
export const metadata: Metadata = {
  metadataBase: new URL('https://aeron-ivory.vercel.app'),
  title: 'Aeron makes dreams come true',
  description:
    'John drew the whole world before he had seen any of it. Walk through his story, then find a flight.',
  openGraph: { type: 'website', siteName: 'Aeron' },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${FONTS} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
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
