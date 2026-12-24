import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The hours of the walk: night to set out, late for the way there, dusk for what has been. */
export type Hour = 'night' | 'late' | 'dusk' | 'valley';

interface SkyProps {
  hour?: Hour;
  title?: ReactNode;
  /** One plain sentence under the title. */
  hint?: ReactNode;
  children?: ReactNode;
  /** The words line up with a PAGE's narrower column instead of the header. */
  narrow?: boolean;
  /** Puts the children under the words, beside the drawing, instead of across the page. */
  beside?: boolean;
  /** A small drawing over an area's links, where the page has its own title and work to do. */
  small?: boolean;
  /** Another drawing than the hour's sky, from public/sketch. */
  picture?: string;
  className?: string;
}

/** The drawing beside the words. On a wide screen it runs on to the edge of the window. */
function SkyPicture({
  hour,
  picture,
  small,
}: Required<Pick<SkyProps, 'hour' | 'picture' | 'small'>>) {
  return (
    <Image
      src={`/sketch/${picture}.webp`}
      alt=""
      width={1500}
      height={picture === hour ? 680 : 930}
      loading="eager"
      fetchPriority="high"
      sizes={small ? '440px' : '(min-width: 1024px) 56vw, (min-width: 600px) 560px, 100vw'}
      data-testid="sky"
      className={cn(
        'h-auto w-full justify-self-center lg:order-last',
        small
          ? 'max-w-[440px]'
          : 'max-w-[560px] lg:w-[calc(100%_+_max(0px,50vw_-_var(--page)/2)_+_40px)] lg:max-w-none lg:justify-self-start',
      )}
    />
  );
}

function Words({ title, hint }: Pick<SkyProps, 'title' | 'hint'>) {
  return (
    <>
      {title && <h1 className={SKY_TITLE}>{title}</h1>}
      {hint && <p className="mt-4 max-w-[46ch] text-xl leading-snug">{hint}</p>}
    </>
  );
}

/**
 * The top of every page: the words on the paper, and beside them the sky he drew at that hour; on a
 * phone the drawing sits above the words.
 */
export function Sky({
  hour = 'night',
  title,
  hint,
  narrow,
  children,
  beside,
  small = false,
  picture = hour,
  className,
}: SkyProps) {
  return (
    <div className="overflow-x-clip print:hidden">
      <div
        style={{ '--page': narrow ? '1100px' : '1440px' } as CSSProperties}
        className={cn(
          'mx-auto flex w-full max-w-(--page) flex-col gap-6 px-5 pb-8 md:px-10 lg:pb-10',
          !narrow && 'xl:px-[72px]',
          className,
        )}
      >
        <div
          className={cn(
            'grid gap-x-10 gap-y-5',
            small
              ? 'items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]'
              : 'items-center lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:[&>div]:py-8',
          )}
        >
          <SkyPicture hour={hour} picture={picture} small={small} />
          <div>
            <Words title={title} hint={hint} />
            {beside && children}
          </div>
        </div>
        {!beside && children}
      </div>
    </div>
  );
}

const SKY_TITLE =
  'font-title text-[clamp(3.25rem,6vw,100px)] leading-[0.92] font-bold text-balance text-ink [word-spacing:0.1em]';
