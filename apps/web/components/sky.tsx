import Image from 'next/image';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The hours of the walk: night to set out, late for the way there, dusk for what has been. */
export type Hour = 'night' | 'late' | 'dusk' | 'valley';

/** The paintings are wide and cover a tall strip on a phone, so a phone needs the big copy too. */
export const PAINT_SIZES = '(min-width: 1440px) 100vw, 1440px';

interface SkyProps {
  hour?: Hour;
  title?: ReactNode;
  /** One plain sentence under the title. */
  hint?: ReactNode;
  children?: ReactNode;
  /** The words line up with a PAGE's narrower column instead of the header. */
  narrow?: boolean;
  /** Room for something that overlaps the paint's lower edge, like the search box. */
  className?: string;
}

/**
 * The top of every page: the painted sky, running out in brushstrokes onto the paper the page is
 * written on. It reaches up behind the site's header, whose words are white.
 */
export function Sky({ hour = 'night', title, hint, narrow, children, className }: SkyProps) {
  return (
    <div className="relative -mt-[89px] bg-ink text-white xl:-mt-[107px] print:hidden">
      <Image
        src={`/paint/${hour}.webp`}
        alt=""
        fill
        loading="eager"
        fetchPriority="high"
        sizes={PAINT_SIZES}
        className="object-cover object-top"
      />
      {/* Keeps the words readable: a wash at night, a glaze over the bright hours so they stay warm. */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-0 bg-linear-to-b',
          hour === 'night' ? 'from-ink/60 via-ink/25 to-transparent' : GLAZE,
        )}
      />
      <div
        className={cn(
          'relative z-10 mx-auto w-full max-w-[1440px] px-5 pt-[124px] pb-28 md:px-10 md:pb-36 xl:pt-[158px]',
          narrow ? 'max-w-[1100px]' : 'xl:px-[72px]',
          className,
        )}
      >
        {title && <h1 className={SKY_TITLE}>{title}</h1>}
        {hint && (
          <p className="mt-4 max-w-[60ch] text-lg leading-snug font-medium text-white [text-shadow:0_1px_14px_rgb(8_10_44/0.7)]">
            {hint}
          </p>
        )}
        {children}
      </div>
      <PaintEdge />
    </div>
  );
}

const GLAZE = 'from-[#2a2170] via-[#7a4a92] via-45% to-white to-90% mix-blend-multiply';

export const SKY_TITLE =
  'font-story text-[clamp(2.5rem,5.4vw,76px)] leading-[1.02] font-semibold tracking-[-0.02em] text-balance [text-shadow:0_2px_28px_rgb(8_10_44/0.55)]';

/** The brushed lower edge of a painting. `className` says what colour comes after it. */
export function PaintEdge({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'brushed-edge pointer-events-none absolute inset-x-0 -bottom-px h-[84px] bg-paper md:h-[116px]',
        className,
      )}
    />
  );
}
