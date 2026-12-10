# Check time: baseline and plan (stage 1, 24.11.2026)

Goal: a faster loop **without checks that lie**. Two rules outrank speed: the full suite (`verify --full --selftest`) runs on the
exact tree before it reaches main – selection only narrows the feedback while editing; and no speed from hiding failures (no retries,
wider timeouts or skipped checks).

## Baseline

Host: 16 threads, 30 GB; during all runs load 15–23 and I/O pressure "full" 43–71 % from another disk (noisy: compare per-task averages,
which stayed within 5 % between runs). Kit v0.16.0 (9567363), `node tools/verify.mjs --full --selftest --jobs N`, all green.

| --jobs | wall | of it verify | of it selftest | CPU (node + Chrome) |
|---|---|---|---|---|
| 2 (today's habit) | **349 s** | 220 s | 129 s | 34 % of one core |
| 4 (the tool's default here: min(4, cores/2)) | **190 s** | 114 s | 75 s | 64 % |
| 6 | **143 s** | 83 s | 59 s | 91 % |
| 8 | killed: an agent's exec memory bound (7.3 GiB) – ~0.9 GiB per Chrome worker | | | |

Worker time per phase (sum over tasks, independent of --jobs): mutants 231 s (78, avg 3.0 s) · overlay 226 s (148 scenarios) ·
geometry 112 s (410 states; **72 s of it is `settle`**, waiting for calm; the probe itself 11 s) · tempo inventory 69 s (36 page loads) ·
snapshots 30 s (118). Without a browser: tests 2.2 s (245), lint < 1 s, types 0.9 s. Serial selftest extras (board control, types/layers
mutants, isolation): ~15 s. The slowest tasks are the image viewer: scenario `image-zoom` 11–13 s per size, its 7 mutants 77 s = **33 % of
all mutant time**. `tools/verify/overlay.mjs` has 132 fixed `sleep()` calls.

**The checks are waiting, not computing**: per-task times do not grow with more workers, CPU stays far below the host's capacity, so wall time
scales almost linearly with --jobs. `--jobs 2` throws half of it away.

GitHub Actions (`verify.yml`, last 30 runs): job 3.6–4.2 min; waiting/setup 2–12 s (checkout, setup-node; nothing worth caching); the verify
step itself 216–226 s (ubuntu-latest has 4 vCPU → default 2 workers); no selftest. Every release runs verify **twice on the same tree**
(push of main and push of the tag).

A round (r10 from commit times, no session timings visible): feature commit 09:22 → snapshot fix 09:30 → full selftest red at main
(stale mutant patch) → fix 10:01 → tag 10:08. Gates of a green round at --jobs 2 (estimate from the phases): child 2–3× verify
(~3.7 min each) + targeted mutants, main full selftest 6 min, board gates ~4 min (run.sh ~3 min + unit/node tests) ≈ **20–25 min**;
a red full selftest at main adds a child round trip (**+30 min** in r10).

So: the suite is a large share of a round, but the biggest buckets are **duplication** (main reruns what a child ran), **--jobs 2**, and
**red at main** – not the number of tests.

## Proposal, ranked by minutes saved per round vs. risk

| # | Change | Saves per round | Risk |
|---|---|---|---|
| 1 | **Drop `--jobs 2`** (the default is already 4 here); final full selftest with `--jobs 6`. Max 6 under an agent's exec memory bound. | full selftest 349 → 190 s (j4) / 143 s (j6); with loops **−5 to −8 min** | low: identical findings at 2/4/6, no contention seen |
| 2 | **Verify stamp** *(built in this stage)*: a green `--full --selftest` writes `<git common dir>/tarn-verify/stamps/<tree>.json`; `tools/release.mjs` accepts it instead of rerunning. Keyed on the content hash of all files, shared by all worktrees. | main skips one full selftest: **−3 to −6 min** | low: any file change = new run; Chrome version not in the key (CI on GitHub covers a fresh Chrome) |
| 3 | **The child's last step is the full selftest on the final tree** (after the version bump and CHANGELOG), and the handover names the `Stamp:` line. Main's release refuses otherwise (release.mjs runs it again then). | avoids the red-at-main round trip: **−30 min when it happens** (r10) | none; `tests/mutants.test.mjs` (every patch applies, 2 s) already catches the r10 class earlier |
| 4 | **Wait for events, not for time** (stage 2, one scenario per step, before/after numbers): image-zoom first (13 s → target 4 s), then `settle` and the fixed sleeps in overlay.mjs. Proof per step: all 78 mutants still detected, the changed scenario 20× green in a row. | worker time −25–35 % → full selftest j4 ~190 → ~130 s, **−1 to −2 min** | medium: a shorter wait can flake – that is a bug to fix, never a retry |
| 5 | **Edit loop with selection**: `--changed` already narrows geometry/snapshots/overlay by a file→view map (`tools/verify/changed.mjs`; tests, lint, types always run; tempo only with everything; tokens/CSS/shell/router/components = everything). Add `--selftest --changed`: only mutants whose page/views/scenarios or patched files are in scope, all of them when `tools/` changes. Prove it with a test that hides a change from the map on purpose and expects the mutant to be selected. | loops on gallery/example/single components: 3–4 min → < 1 min; kit-core edits: no gain | low for the loop; the release still needs the full stamp |
| 6 | **CI**: no verify on tag pushes (`tags-ignore` – the tag is the tree main just verified); on push to main a second, parallel job `--selftest --jobs 4` so GitHub also proves the mutants with a clean Chrome. No caching needed (setup ≤ 12 s). | GitHub −4 runner-min per release; no human wait (CI is not on the critical path) | low |
| 7 | **Budgets visible**: verify prints worker seconds per phase; the report flags a full selftest > 240 s at j4. A **pre-push hook** (`.githooks/pre-push` → `verify --only tests,lint,types`, 3 s) instead of a line in AGENTS.md. Failing on a budget only once the host is quiet. | indirect: drift is seen at once | none |

## Value of the checks (candidates, nothing deleted)

CHANGELOG never says "found by verify", so fault provenance is not recorded – start recording it (stage 2), otherwise pruning stays a guess.
Mutant comments name the real faults they replay ("earlier banner fault", "round 9 F1", "TN-26 follow-up"): **50 of 78 mutants are
patches of kit JS that a scenario must catch** – real regression tests, high value. Their cost is maintenance: `mutants.mjs` changed in
44 of 141 commits; 17 patch `js/shell.js`.

| Candidate | Why (prune-tests criterion) | Risk if changed |
|---|---|---|
| 7 image-zoom mutants (33 % of mutant time) | possibly several guard the same behaviour ("duplicate") – check pairwise which finding each one produces | a gesture regression slips |
| Snapshots (118; 46 of 141 commits touch them, often rewritten together with the change) | coupled to the implementation, not to behaviour | an unintended DOM change goes unseen |
| Tempo inventory: 36 own page loads (69 s) | same pages that geometry loads anyway – reuse the load, same checks | low |
| Geometry light theme on all 5 sizes | themes differ in colour, rarely in geometry – first count findings per theme in old reports | a light-only overflow (borders, fonts) |

## Stage 2 (after review)

1 as the documented habit (AGENTS.md, briefings), 3 as the handover rule, 4 step by step with numbers, 5 with the hidden-change test, 6 and 7.
The board side gets its own script from the list in [releasing.md](releasing.md) (in the homelab repo).

## Stage 2 result (0.17.1, 24.11.2026)

Same host as the baseline (load 13–16, I/O pressure "full" 55–70 %): noisy, compare per task. Proof for each step: the same findings, all mutants detected.

| Step | Before → after |
|---|---|
| `image-zoom` waits for rest (tools/verify/overlay.mjs) | phone 13.0 → 9.3 s, tablet-s 13.2 → 11.0 s, desktop 3.9 → 3.1 s; 7 viewer mutants 26.6 → 16.7 s wall; 20 green runs in a row. The rest is real time: the zoom transition (≈ 0.3 s × 4 double taps), the glide (≈ 1.8 s), the negative windows. The target of 4 s needs `prefers-reduced-motion` for the non-motion parts, which changes what is tested: **not done** |
| `settle`: 3 calm checks, no settle after closing a detail | geometry 410 states: 29.7 → 22.4 s wall (state time 98 → 72 s worker, settle 73 → 60 s), 0 findings / 1815 warnings before and after |
| full selftest, `--jobs 4` | 190 s (baseline) → 169 s |
| `--selftest --changed` | gallery-inputs.js: 3 of 82 mutants, 3 s; js/table.js: 42 of 82, 31 s; tools/ or shared: all |
| budget | `Worker seconds:` line; `BUDGET:` flag above 360 s at 4+ workers (240 s until 0.53.0, stage 5) |

Open: the other fixed `sleep()` calls in `overlay.mjs` (130), one scenario per step; the image-zoom mutants may overlap (check pairwise before pruning); the
found-by data starts with the first entry after this version.

## Sleeps replaced (stage 3, branch ci3, 24.11.2026)

One scenario (or group) per commit, each with 20 green runs in a row and its mutants detected. The fixed pauses left in `overlay.mjs` add up
to about 17 s per size (sum over all scenarios); the rest of the overlay time is page loads and real time (transitions, negative windows).

| Scenario | Fixed waits before → after | Worker s per run before → after | Mutants |
|---|---|---|---|
| `segmented-swipe` (phone) | 6 × 350 ms after a release, 120 ms reduced motion → rest condition (label, track, neighbour, marker and scroll unchanged on two polls, no animation; at most the old pause) | 9/8/9/9 (4 runs) → 8.1 avg (20 runs) | 6 detected |
| `form-submit` | 120 + 60 + 100 ms → error/focus, busy, „Running …“ conditions (at most the old pause; the 30 ms click spacing kept) | 4.4 avg (5 runs) → 4.7 avg (20 runs): no measurable gain, the waits are now conditions | `double-submit` detected |

Kept on purpose: the gesture steps (8–10 moves of 16 ms), the holds and negative windows (“nothing happens within 300 ms”), and every
pause whose end is not observable (native scroll, `touch-press` flash). Open: `param-stale-open`, `touch-press`, `detail-long-title`,
`confirm-typed` and the other scenarios with 300–700 ms of fixed waits.

## Two flaky spots fixed (stage 4, branch ci4, 29.11.2026, 0.24.1)

Found on 0.17.1 (24.11.): `image-zoom` (phone) red in about 1 of 5 single runs, and once "measurement aborted – Cannot read properties of null (reading 's')"
in a full run. A quiet host does not show either (30 of 30 and, with 16 busy loops on the host, 20 of 20 single runs green), so the page's CPU was slowed
through CDP (`Emulation.setCPUThrottlingRate`, a local test knob, not in the tree) until it did.

| Spot | Cause | Fix | Proof |
|---|---|---|---|
| `image-zoom` wait for rest | the counter of "unchanged polls" lived in the page and survived from one wait to the next: a wait started right after a release could return on the count of the one before, before the first frame of the glide (script-driven, so not in `getAnimations`); polls every 20 ms also run several times within one slow frame | the wait runs in the page per animation frame, starts from zero on every call and needs three equal frames in a row and no running animation | throttled 25×: 4–6 of 10 runs red (the same series as the next row) |
| `image-zoom` fling gesture | the fast drag was sent with `sleep(8)` between its touch events; the release speed is read from the events' times and counts as 0 after `FLING_IDLE` (40 ms) without a move, so a slow sender looked like a resting finger ("stops where the finger lifts, no glide"). The double tap had the same dependency on `DOUBLE_TAP_MS` (300) | the fast drag and the touch double tap carry exact CDP timestamps (`Input.dispatchTouchEvent` `timestamp`) | 25× throttled: 10 of 10 green (before: 4–6 red of 10; the double-tap timestamps came after this series). 40× (also before them): 7 of 8, the red one was the double tap (“2 → 2 → 2 → 2”) – not re-run since. Then, unthrottled on the final tree: **50 single runs in a row green**; the 7 viewer mutants all detected |
| `Cannot read properties of null (reading 's')` | `(await st()).s` after the viewer had been closed (a late single tap after a double tap that missed its window). A null read in a scenario's own code is a plain `TypeError`, so the whole measurement aborted and said nothing about the scenario | `image-zoom` reads the state through `st()`, which reports a gone viewer as an `overlay-missing` finding; any other script error aborts as before but names scenario, size and step (`scenarioError`; tests/verify-overlay-errors.test.mjs) | unit tests; the scenario can only abort with its name now |

Left as it is: the `segmented-swipe` wait from stage 3 also keeps a counter in the page (`window.__rest`) but needs the expected label as well, so it cannot
resolve on stale state; not changed here. The extreme throttle (40×) is not a load this host reaches; it is a way to find the next such spot.


## Flaky under load (stage 5, 10.12.2026, 0.53.1)

Two gallery checks were now and then red in a full selftest and green in the next run, and the full selftest took 338 s against a budget of 240 s.
Reproduced with busy loops on the host (16 threads; 24 `sh -c 'while :; do :; done'` plus other agents' runs, load 25–57), each check in a loop:

| Spot | Red before | Cause | Fix |
|---|---|---|---|
| `segmented-swipe` (tablet-s) | 1 of 10 single runs, 3 of 3 runs of `--only overlay,snapshots` | the kit switches a pane when the drag travelled a quarter of the width or was fast (`paneRelease`, speed from `event.timeStamp`); on tablet-s the 160 px swipe is less than a quarter, so only its speed switches. Touch events sent over CDP without `timestamp` are stamped on arrival: a loaded host stretched the 190 ms gesture past 400 ms | `finger()` stamps down, moves and up with the planned times (a held release keeps the real time); rest wait 350 → 2000 ms upper bound; mutant `swipe-flick-ignored` |
| snapshots `gallery-comfortable/states` (phone) | found 4× in old reports (`img.tn-imgstrip-img.is-broken` present or missing) | `settle()` waited for fonts and animations, not for images: `is-broken` comes from the error handler, a column image takes its ratio on load, and lazy images load depending on Chrome's lazy-load threshold, its network estimate and the moment (one browser, same view five times: two of five loads had 4 deferred and 3 loading images, three had none) | `settleImages()`: lazy images to eager, every image complete, settle again; the baselines already were the settled state |
| `image-zoom` desktop and tablet-s | 2 of 3 | desktop: two clicks without timestamps 60 ms apart arrived more than `DOUBLE_TAP_MS` apart; touch: the four stamped events were awaited one after the other, and the viewer's real single-tap timer could fire between them | the desktop double click carries times like the touch one; the four events of a double tap go out together (`Promise.all`, CDP keeps their order) |
| `toggle-button` (tablet-s) | 1 of 3 | the demo's save fails after 0.4 s of wall clock; on a loaded host the second tap and the read came after it | the scenario holds the demo's failing timer until it has checked the tap during the save; mutant `togglebtn-busy-tap` (the rule had none) |
| `media-rail` (tablet-s) | 2 of 3 (after the fixes above) | `open` tried four times 200 ms whether the row stood still; the grids above grow while drawing and pushed it off screen afterwards, the top check measured the grid | `RAIL_AT_REST`: per frame, two frames still and inside the viewport, at most 5 s (also `rail-arrows-touch`) |
| `media-rail` flick (tablet-s) | 1 full selftest at --jobs 6 | the coast counted as over after 150 ms without a change; a renderer without frames for 150 ms passed that mid-coast | `SCROLL_AT_REST`: 8 frames and 150 ms without a change |

Not changed, same pattern, no red run seen: the 120 ms rest checks after the arrow taps in `media-rail` (desktop) and `rail-arrows-touch`. One run in
46 of `media-rail` alone showed no coast at all after the flick (120 px, the drag only) – a fling that Chrome did not start, not the wait; left open.

**Time.** The 240 s budget was set at 0.16 (78 mutants, 148 overlay scenarios, 190 s at --jobs 4). At 0.53 a full selftest has 178 mutants, 270
scenarios, 502 geometry states and about 1,200 worker seconds; the per-task times did not grow (mutant median 1.9 s), the matrix did. Recent stamps:
300–400 s at --jobs 4 with other agents on the host. More workers do not help on a busy host: --jobs 6 under load took 642 s (3,100 worker seconds)
against 787 s at --jobs 4 in the same hour. The budget is re-based to 360 s (`SELFTEST_BUDGET_S`); re-base it again when the matrix grows by a third.

**Leftovers.** A green `--selftest` without `--full` returned before removing its automatic folder (one `tn-verify-*/selftest.json` per run), and every
own Chrome left its `SingletonSocket` folder (`com.google.Chrome.*`) in `$TMPDIR`. Both are removed now (`tests/verify-tmp.test.mjs`).
