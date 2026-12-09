/**
 * Stress test: beyond the expected 50 users, in steps, to find where response times degrade and
 * whether they recover on the way down. No thresholds: the result is where it breaks, read from
 * the summary or the web dashboard (K6_WEB_DASHBOARD=true).
 */
import { travelerSearches } from './traveler.js';

export const options = {
  stages: [
    { duration: '20s', target: 50 }, // expected load
    { duration: '20s', target: 300 }, // beyond it
    { duration: '20s', target: 600 }, // well beyond it
    { duration: '20s', target: 1000 }, // far beyond it
    { duration: '30s', target: 1000 }, // hold there
    { duration: '20s', target: 0 }, // recovery
  ],
};

export default travelerSearches;
