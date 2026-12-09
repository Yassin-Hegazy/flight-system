/**
 * Spike test: a sudden rush, like a fare sale going live. Normal traffic, a jump to 300 users in
 * 5 s, a short hold, then back to normal to see the system recover.
 */
import { THRESHOLDS, travelerSearches } from './traveler.js';

export const options = {
  stages: [
    { duration: '10s', target: 10 }, // normal traffic
    { duration: '5s', target: 300 }, // sudden spike
    { duration: '20s', target: 300 }, // hold the spike
    { duration: '5s', target: 10 }, // drop back
    { duration: '10s', target: 10 }, // recovery
  ],
  thresholds: THRESHOLDS,
};

export default travelerSearches;
