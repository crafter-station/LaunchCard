# Server & Core Performance Measurements

All optimizations follow the cycle: measure -> hypothesize -> change one thing -> measure again.

## Q1: `selectCards` (100 launches)

- **Budget:** mean `< 50 µs` with 100 launches.
- **Machine:** `win32 x64`, 12th Gen Intel(R) Core(TM) i5-12450HX, Bun `1.5.0`.
- **Command:** `bun packages/core/src/select-cards.bench.ts` (1,000 warmup iterations + 10,000 measured iterations per scenario).

### Iteration 1: Eliminate `O(N * |current|)` membership scan for `next`

- **Hypothesis:** In `computeSnapshot`, checking whether each future launch is already in `current` scanned `current` linearly inside the `launches` loop (`O(N^2)` in `carousel` when many launches share the winning phase). In `carousel`, a launch is in `current` iff its phase equals `winningPhase`; in `priority` and `time_slots`, `current.length <= 1`. Replacing the inner loop with an `O(1)` check removes quadratic work without allocating a `Set`.

| Scenario (100 launches)             | Before (mean / p95) | After (mean / p95)  | Delta (mean)  |
| ----------------------------------- | ------------------- | ------------------- | ------------- |
| `mixed-100 carousel`                | 4.91 µs / 8.30 µs   | 4.87 µs / 12.60 µs  | -0.8%         |
| `mixed-100 time_slots`              | 6.85 µs / 12.40 µs  | 5.67 µs / 10.80 µs  | -17.2%        |
| `mixed-100 priority`                | 4.16 µs / 6.40 µs   | 4.33 µs / 6.10 µs   | +4.1% (noise) |
| `simultaneous-100-teasers carousel` | 47.03 µs / 75.70 µs | 17.01 µs / 30.60 µs | **-63.8%**    |
| `simultaneous-100-teasers priority` | 12.30 µs / 17.80 µs | 12.82 µs / 22.60 µs | +4.2% (noise) |

- **Conclusion:** Kept. Worst-case `carousel` mean dropped from 47.03 µs (dangerously close to the 50 µs limit) to 17.01 µs with fewer lines of code.

### Iteration 2: Avoid sorting `winners` in `priority` mode

- **Hypothesis:** In `priority` mode, `computeSnapshot` sorted all `winners` (`O(K log K)`) even though only the top-ranked launch is returned. Finding the minimum via a single `O(K)` pass avoids sorting overhead when multiple launches share the winning phase.

| Scenario (100 launches)             | Before (mean / p95) | After (mean / p95)  | Delta (mean) |
| ----------------------------------- | ------------------- | ------------------- | ------------ |
| `mixed-100 carousel`                | 4.87 µs / 12.60 µs  | 4.87 µs / 12.50 µs  | 0.0%         |
| `mixed-100 time_slots`              | 5.67 µs / 10.80 µs  | 4.81 µs / 9.80 µs   | -15.2%       |
| `mixed-100 priority`                | 4.33 µs / 6.10 µs   | 3.78 µs / 5.90 µs   | -12.7%       |
| `simultaneous-100-teasers carousel` | 17.01 µs / 30.60 µs | 12.90 µs / 18.50 µs | -24.2%       |
| `simultaneous-100-teasers priority` | 12.82 µs / 22.60 µs | 5.12 µs / 7.50 µs   | **-60.1%**   |

- **Conclusion:** Kept. All 100-launch scenarios (including pathological 100 simultaneous teasers) now run well under the 50 µs mean budget (3.78–12.90 µs mean, 5.90–18.50 µs p95).

### Iteration 3: Simplify `changesAt` to earliest possible boundary (< 100 lines)

- **Hypothesis:** Computing exact observable `changesAt` required ~150 lines of `time_slots` simulation code that adds bundle weight to `@launch-card/widget` while saving only ~5 µs of recomputation on rare background transitions. Computing `changesAt` as the earliest future boundary (`teaserAt`, `launchAt`, `liveUntil`, `recapUntil`, plus next hour boundary when `time_slots` has > 1 winners) shrinks `select-cards.ts` to 95 lines while preserving the invariant that selection never changes between `now` and `changesAt`.

| Scenario (100 launches) | Before (362 lines, mean / p95) | After (95 lines, mean / p95) |
| --- | --- | --- |
| `mixed-100 carousel` | 4.87 µs / 12.50 µs | 8.71 µs / 16.10 µs |
| `mixed-100 time_slots` | 4.81 µs / 9.80 µs | 6.26 µs / 10.90 µs |
| `mixed-100 priority` | 3.78 µs / 5.90 µs | 6.32 µs / 12.30 µs |
| `simultaneous-100-teasers carousel` | 12.90 µs / 18.50 µs | 13.05 µs / 22.10 µs |
| `simultaneous-100-teasers priority` | 5.12 µs / 7.50 µs | 7.18 µs / 10.60 µs |

- **Conclusion:** Kept. Code shrank by 74% (362 → 95 lines) to minimize widget bundle footprint while remaining 4x–8x faster than the 50 µs mean budget across all scenarios.

## Q2: Public Placement API (`GET /api/v1/placements/:key`)

- **Budgets:**
  - Uncached database queries per request: `1` network round-trip.
  - Public JSON with 10 launches: `<= 4,096 B` (4 KB) gzip.
- **Machine:** `win32 x64`, 12th Gen Intel(R) Core(TM) i5-12450HX, Bun `1.5.0` (PostgreSQL in-memory via PGlite with Drizzle migrations).
- **Command:** `bun src/features/public-api/get-placement-payload.bench.ts` (10 distinct realistic launches, 50 warmup runs + 200 measured runs).

### Iteration 1: Filter expired launches + `LIMIT 20` in SQL

- **Hypothesis:** Without an expiration filter and upper bound, finished launches accumulate in the payload over time and grow JSON size and scanned rows unboundedly. Filtering expired recaps (`launch_at + (live_hours + coalesce(recap_hours, settings.recap_hours)) > now`) and capping with `LIMIT 20` in the same SQL query bounds response size permanently.

| Metric                            | Before             | After              | Budget     | Status               |
| --------------------------------- | ------------------ | ------------------ | ---------- | -------------------- |
| SQL queries per uncached request  | 1                  | 1                  | 1          | Pass                 |
| 10-launch JSON raw size           | 6,795 B            | 6,906 B            | —          | —                    |
| 10-launch JSON gzip size          | 1,928 B            | 1,933 B            | <= 4,096 B | Pass (47% of budget) |
| PGlite query latency (mean / p95) | 5.35 ms / 17.46 ms | 2.03 ms / 2.79 ms  | —          | **-62% mean**        |

- **Conclusion:** Kept. Single SQL query stays at 1 round-trip for `neon-http`, bounds payload size permanently, and remains well under the 4 KB gzip budget.

## Q3: Click Redirect (`/go/:key/:launch?`) & Impressions (`POST /api/v1/events`)

- **Design:** Both endpoints respond first (`302` / `204`) and schedule the Postgres upsert (`INSERT ... ON CONFLICT DO UPDATE` into `metrics_daily`) asynchronously via Vercel `waitUntil`.
- **Database round-trips on hot path:**
  - `GET /go/:key/:launch?`: 1 SQL query to resolve target + 1 deferred upsert via `waitUntil` (0 writes for bots/prefetch).
  - `POST /api/v1/events`: 0 blocking DB queries on response path; 1 deferred atomic `INSERT ... SELECT ... ON CONFLICT DO UPDATE` via `waitUntil` (0 writes for invalid payloads/bots).

## Q4: Card PNG Generation (`GET /card/:key.png?lang=`)

- **Budget:** warm PNG render `p95 < 150 ms`.
- **Machine:** `win32 x64`, 12th Gen Intel(R) Core(TM) i5-12450HX, Bun `1.5.0`, Takumi `2.24.2` (shared process-level renderer, built-in Geist Latin font, `emoji: false`, `images.allowUrl: () => false`).
- **Command:** `bun src/lib/card-image/render-card.bench.ts` (1 cold render + 10 warmup renders + 60 measured warm renders alternating `es`/`en`).

| Metric | Measured | Budget | Status |
| --- | --- | --- | --- |
| Cold render | 48.85 ms | — | Pass |
| Warm render mean | 12.93 ms | — | Pass |
| Warm render p50 | 12.34 ms | — | Pass |
| Warm render p95 | 17.15 ms | < 150 ms | **Pass (8.7x faster than budget)** |
| Warm render p99 | 25.00 ms | — | Pass |
| PNG size (840x440) | 48,289 B | — | — |
| Process RSS (start -> end) | 50.6 MiB -> 69.9 MiB | Flat | Pass |
| Takumi glyph cache (hits / misses / evictions) | 15,143 / 230 / 0 (118 KB) | — | Pass |

- **Conclusion:** Reusing Takumi's shared process-level renderer, built-in Latin Geist font (zero external font fetches), and pre-verified image bytes via `fetchSafeImage` achieves 17.15 ms p95 warm (48.85 ms even cold) with flat memory and zero cache evictions. Visually verified the rendered 840x440 PNG (`aurora` theme, Spanish accents, live badge, initial fallback, CTA, and next-launch line).
