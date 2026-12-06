import type { SearchResult } from '../search-api';
import { type SortStrategy, tieBreak } from './sort-strategy';

/** «Concrete Strategy» (US-FS-08): fewest stops first, so nonstop flights lead. */
export class StopsSortStrategy implements SortStrategy {
  readonly key = 'STOPS';

  compare(a: SearchResult, b: SearchResult): number {
    return a.stops - b.stops || tieBreak(a, b);
  }
}
