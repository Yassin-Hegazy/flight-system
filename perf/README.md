# Performance tests (k6)

Load, stress, spike and soak tests of the traveler's read path, written with
[Grafana k6](https://grafana.com/docs/k6/latest/) (Lab 10). Each virtual user repeats one journey
([`traveler.js`](traveler.js)): it looks up an airport, searches a seeded route on a date 2 to 7
days ahead and opens the first result. Each step is followed by a 1 s pause.

| File                                   | Type   | Workload                                       | Question it answers                         |
| -------------------------------------- | ------ | ---------------------------------------------- | ------------------------------------------- |
| [`search.load.js`](search.load.js)     | Load   | Ramp to 50 users, hold 1 min, ramp down        | Is the expected traffic served within NFRs? |
| [`search.stress.js`](search.stress.js) | Stress | 50 → 300 → 600 → 1,000 users, hold, recover    | Where does it degrade, and does it recover? |
| [`search.spike.js`](search.spike.js)   | Spike  | 10 users, jump to 300 in 5 s, back to 10       | Does a sudden rush break it?                |
| [`search.soak.js`](search.soak.js)     | Soak   | 20 users for 2 min (`-e DURATION=1h` for real) | Does it slow down or leak over time?        |

## Thresholds

Load, spike and soak pass or fail on the same criteria as the lab. The p95 limit is NFR-PERF-01's
500 ms search budget:

| Metric              | Threshold   |
| ------------------- | ----------- |
| `http_req_duration` | `avg<300`   |
| `http_req_duration` | `p(95)<500` |
| `http_req_failed`   | `rate<0.01` |
| `checks`            | `rate==1`   |

The stress test has no thresholds. Its result is the point where response times degrade.

## Run

1. Install k6 (`winget install k6 --source winget` on Windows, `brew install k6` on macOS).
2. Seed the data within a week of the run (`pnpm bootstrap`), because the demo flights start the
   day after seeding and run for 14 days.
3. Start the API (`pnpm dev`, or `pnpm build` then `pnpm --filter api run start:prod` for numbers
   closer to production).
4. In a second terminal: `pnpm perf:load`, `pnpm perf:stress`, `pnpm perf:spike` or
   `pnpm perf:soak`. Set `API_URL` if the API is not on `http://localhost:3001`.

For the live dashboard, set `K6_WEB_DASHBOARD=true` first (PowerShell:
`$env:K6_WEB_DASHBOARD="true"`) and open <http://localhost:5665> while the test runs.

## Results

Measured on 9 December 2026 against the production build, with the full world seed (about 52,000
flights) in PostgreSQL on the same machine. Every request is counted, across all three steps.

| Test   | Peak users | Requests | avg      | p95     | Failed | Checks | Result                |
| ------ | ---------- | -------- | -------- | ------- | ------ | ------ | --------------------- |
| Load   | 50         | 4,176    | 6.1 ms   | 13.1 ms | 0%     | 100%   | Pass                  |
| Spike  | 300        | 8,004    | 19.7 ms  | 69.5 ms | 0%     | 100%   | Pass                  |
| Stress | 1,000      | 37,983   | 879.7 ms | 2.96 s  | 0%     | 100%   | Degrades, no failures |
| Soak   | 20         | 2,400    | 8.3 ms   | 24.7 ms | 0%     | 100%   | Pass                  |

Under stress, throughput stops growing at about 290 requests/s. Above that the extra users queue,
so latency rises (p95 about 3 s, against 13 ms under normal load) but no request fails: the system
degrades instead of breaking. The bottleneck is the single Node.js process, which shares the
machine with PostgreSQL. Expect different numbers on another machine, so rerun before quoting them.
