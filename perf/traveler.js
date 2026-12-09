/**
 * What one virtual user does in every k6 test: the traveler's read path, the busiest part of the
 * system. Type an airport, search a route on a date, open the cheapest flight.
 *
 * The routes are the demo seed's hand-written ones (apps/api/src/database/seed-demo.ts), flown
 * daily for 14 days from the day after `pnpm bootstrap`. Dates are picked 2 to 7 days ahead, so
 * bootstrap within a week of running these tests.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const API = __ENV.API_URL || 'http://localhost:3001';

/** The lab's acceptance criteria; the p95 matches NFR-PERF-01 (search within 500 ms). */
export const THRESHOLDS = {
  http_req_duration: ['avg<300', 'p(95)<500'],
  http_req_failed: ['rate<0.01'],
  checks: ['rate==1'],
};

const ROUTES = [
  ['CAI', 'LHR'],
  ['LHR', 'CAI'],
  ['CAI', 'JFK'],
  ['CAI', 'DXB'],
  ['DXB', 'CAI'],
  ['CAI', 'DOH'],
  ['CAI', 'IST'],
  ['CAI', 'FRA'],
  ['CAI', 'CDG'],
  ['CAI', 'JED'],
  ['JED', 'CAI'],
  ['CAI', 'HRG'],
  ['HRG', 'CAI'],
  ['CAI', 'SSH'],
  ['SSH', 'CAI'],
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** YYYY-MM-DD, `days` from today. */
function dayAhead(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export function travelerSearches() {
  const [origin, destination] = pick(ROUTES);
  const date = dayAhead(2 + Math.floor(Math.random() * 6));

  const suggestions = http.get(`${API}/flights/airports/suggestions?q=${origin}`, {
    tags: { name: 'airport suggestions' },
  });
  check(suggestions, { 'suggestions: status 200': (r) => r.status === 200 });
  sleep(1);

  const search = http.get(
    `${API}/search/flights?origin=${origin}&destination=${destination}&date=${date}&adults=1`,
    { tags: { name: 'search' } },
  );
  const found = check(search, {
    'search: status 200': (r) => r.status === 200,
    'search: finds flights': (r) => r.status === 200 && r.json('items').length > 0,
  });
  sleep(1);

  if (!found) return;
  const flight = http.get(`${API}/flights/${search.json('items.0.flightId')}`, {
    tags: { name: 'flight details' },
  });
  check(flight, { 'flight details: status 200': (r) => r.status === 200 });
  sleep(1);
}
