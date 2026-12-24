import { cn } from '@/lib/utils';

/** The brushed lower edge of the walk's painting. `className` says where it lies. */
export function PaintEdge({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('brushed-edge pointer-events-none absolute inset-x-0 bg-paper', className)}
    />
  );
}
