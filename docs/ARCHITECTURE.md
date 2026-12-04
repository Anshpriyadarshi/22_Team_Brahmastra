# Architecture

Frontend only. Plain HTML, CSS and JavaScript with `<script>` tags. Every module adds itself to one global object, `CS`. No build step, no backend.

## Layers

| Layer | Files |
|---|---|
| Presentation | `*.html`, `css/*`, `js/animations/*`, `js/pages/*` |
| Application logic | `js/core/auth.js`, `theme.js`, `ui.js`, `js/pages/dash-common.js` |
| Transport intelligence | `js/algorithms/*`, `js/simulation/simulator.js` |
| Data | `data/*.json`, `data/dataset.js`, `js/core/state.js`, `js/core/storage.js` |
| External mapping | Leaflet, OpenStreetMap tiles, OSRM (`js/maps/map.js`, `js/algorithms/routing.js`) |

## Script order (dashboards)

vendor libs, `dataset.js`, utils, storage, ui, theme, algorithms (distance, grouping, routing, scheduling, allocation, explanations, planner, detection, analytics), state, auth, simulator, map, dash-common, page script.

## Shared state (see DATA_STRUCTURE.md)

| LocalStorage key | Holds | Written by |
|---|---|---|
| `cs.data` | employees, drivers, vehicles, shifts, workplaces | manager edits, signup, reset |
| `cs.plan` | groups, trips, routes, schedules, assignments, unallocated, conflicts | planner, OSRM upgrade |
| `cs.sim` | clock, running, speed, trip runtimes, events, leader heartbeat | simulator |
| `cs.alerts` | alert list | detection (leader tab), manager ack/resolve |
| `cs.settings` | thresholds, dwell, radius, speed | manager settings |
| `cs.users` | signed-up demo users (hashed demo passwords) | signup |
| `cs.theme` | "light" or "dark" | theme toggle |
| `cs.routeCache` | OSRM results | routing |

SessionStorage: `cs.session` (who is signed in in this tab), `cs.introPlayed`, `cs.driverTrip`.

## Data flow between dashboards (DATA_FLOW)

1. A tab writes a key with `CS.state.save`.
2. The browser fires a `storage` event in every OTHER tab of the same origin.
3. `state.js` drops its cached copy and calls the page's `onChange` listeners.
4. The page re-renders the affected view (maps move markers only).

Example: driver taps "Picked up" -> `CS.sim.markPassenger` writes `cs.sim` -> manager Live tracking shows "Picked up" and the employee sees "You were picked up".

## Simulation loop

Every dashboard tab runs `CS.sim.boot()` (a 500 ms interval, created once). Only the leader tab moves the clock and runs detection. Leadership is a heartbeat `{id, ts}` in `cs.sim`. If it is older than 2 s, another tab takes over. On refresh the clock continues from the saved value (gap capped at 2 s).

## Planning pipeline

`CS.planner.generatePlan(data, settings)`: grouping -> allocation (inside: Nearest Neighbour + 2-opt, estimate legs, backward schedule, window checks, fill free seats) -> assignments map. OSRM upgrades replace legs per trip with `applyRoadRoute`, which re-runs the schedule.

Record changes go through `CS.state.updateData`. It refuses changes while a trip is running, then saves and generates the plan again so no assignment can point at a removed record.

## Error handling

- Storage blocked: in-memory fallback, toast.
- Invalid saved JSON: dropped and rebuilt.
- Leaflet missing: map area shows a message; everything else works.
- Tiles slow or blocked: note on the map, routes still draw.
- OSRM down or slow: 8 s timeout, trip keeps a labelled estimate.
- GSAP or Anime.js missing: content shows without motion; the intro overlay is removed by a hard timeout.
- Chart.js missing: numbers still show.
