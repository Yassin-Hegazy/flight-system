/**
 * Load test: the expected traffic. Users join over 30 s, 50 search steadily for a minute, then
 * leave. Run with `pnpm perf:load` while the API is up.
 */
import { THRESHOLDS, travelerSearches } from './traveler.js';

export const options = {
  stages: [
    { duration: '30s', target: 50 }, // ramp-up
    { duration: '1m', target: 50 }, // steady load
    { duration: '15s', target: 0 }, // ramp-down
  ],
  thresholds: THRESHOLDS,
};

export default travelerSearches;
