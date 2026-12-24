import { useState } from 'react';
import { cn } from '@/lib/utils';

const STILLS = ['clouds', 'boy', 'man', 'old', 'motto'];

interface StillsProps {
  /** The picture for this part of the story. */
  at: number;
  /** Fetch the next one before it is needed. */
  ahead: boolean;
}

/**
 * The walk in still pictures: what is seen until it can be drawn, and all there is where it cannot.
 * Each one fades in over those before it.
 */
export function Stills({ at, ahead }: StillsProps) {
  const [seen, setSeen] = useState([at]);
  if (!seen.includes(at)) setSeen([...seen, at]);
  return STILLS.map(
    (name, i) =>
      (seen.includes(i) || (ahead && i === at + 1)) && (
        <picture key={name}>
          <source media="(max-aspect-ratio: 9/10)" srcSet={`/walk/${name}-tall.webp`} />
          <img
            src={`/walk/${name}.webp`}
            alt=""
            fetchPriority={i ? 'auto' : 'high'}
            className={cn(
              'absolute inset-0 size-full object-cover object-[65%_60%] transition-opacity duration-700 motion-reduce:transition-none',
              i > at && 'opacity-0',
            )}
          />
        </picture>
      ),
  );
}
