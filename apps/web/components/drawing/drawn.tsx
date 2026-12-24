'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { Manner } from './draw';
import { isFinished, watch } from './turns';

interface DrawnProps {
  /** What was drawn: each name is drawn once a visit. */
  name: string;
  manner: Manner;
  /** The other drawing a phone gets, if the picture has one. */
  phone?: Pick<Manner, 'score' | 'hand'>;
  className?: string;
  /** The finished picture. It is always in the page; the hand only plays in front of it. */
  children: ReactNode;
}

/** A phone gets its own drawing up to this width; the picture's `source` uses it too. */
export const PHONE = '(max-width: 640px)';

/** A picture that his hand draws when it is reached (docs/BRAND.md). Never in the way of a link. */
export function Drawn({ name, manner, phone, className, children }: DrawnProps) {
  const stage = useRef<HTMLDivElement>(null);
  const latest = useRef({ manner, phone });
  useEffect(() => {
    latest.current = { manner, phone };
  });
  useEffect(
    () =>
      watch(stage.current!, name, () => {
        const { manner: wide, phone: small } = latest.current;
        return small && window.matchMedia(PHONE).matches ? { ...wide, ...small } : wide;
      }),
    [name],
  );
  return (
    <div
      ref={stage}
      data-drawn={isFinished(name) ? 'done' : 'wait'}
      className={cn('his-drawing', className)}
    >
      <div className="relative">{children}</div>
    </div>
  );
}
