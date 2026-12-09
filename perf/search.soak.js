/**
 * Soak (endurance) test: a steady, ordinary load for a long time, to catch slow leaks such as
 * database connections or memory that grow and never come back. Two minutes for a demo; set
 * DURATION=1h for a real run, e.g. `k6 run -e DURATION=1h perf/search.soak.js`.
 */
import { THRESHOLDS, travelerSearches } from './traveler.js';

export const options = {
  vus: 20,
  duration: __ENV.DURATION || '2m',
  thresholds: THRESHOLDS,
};

export default travelerSearches;
