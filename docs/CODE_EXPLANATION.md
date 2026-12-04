# Code explanation, module by module

Each file starts with a comment that says what it does. This page is the map.

| File | Job | Inputs | Outputs | Talks to |
|---|---|---|---|---|
| `js/core/utils.js` | Time formatting (12 h, previous day), escaping, ids | numbers, strings | strings | everyone |
| `js/core/storage.js` | Safe LocalStorage/SessionStorage with memory fallback | key, value | parsed JSON | state, auth |
| `js/core/state.js` | The shared store and lookups (assignment, passenger status, demo driver) | records, plan, sim | cached objects, change events | all pages |
| `js/core/auth.js` | Demo sign-in, sign-up, session, role guard | email, password, role | session in SessionStorage | state |
| `js/core/theme.js` | Light/dark toggle, token reader | clicks | `data-theme` attribute, events | charts, maps |
| `js/core/ui.js` | Icons, logo, toasts, status chips | names | HTML strings | pages |
| `js/algorithms/distance.js` | Haversine, road estimate, metre projection, distance to route, point along route | coordinates | km, metres, points | all algorithms |
| `js/algorithms/grouping.js` | Compatible groups | employees, shifts, workplaces, radius | groups, unallocated | planner |
| `js/algorithms/routing.js` | Stops, Nearest Neighbour, 2-opt, estimate legs, OSRM fetch + cache | stops, workplace | ordered stops, legs, geometry | allocation, planner |
| `js/algorithms/scheduling.js` | Backward pickup times, trip windows | shift, legs, dwell | schedule | allocation, planner |
| `js/algorithms/allocation.js` | Greedy best-fit cabs, split, fill free seats | groups, fleet | trips, unallocated, conflicts | planner |
| `js/algorithms/planner.js` | Runs the pipeline, applies OSRM results | data, settings | plan | state, manager |
| `js/algorithms/explanations.js` | "Why this pickup time?" | trip, employee, shift | numbers + sentence | dashboards, landing |
| `js/algorithms/detection.js` | Estimates, delay, deviation, late, signal; alert create/update | trip, runtime, clock | condition values, alerts | simulator |
| `js/algorithms/analytics.js` | KPIs and manual baseline | data, plan, sim, alerts | numbers | manager, landing |
| `js/simulation/simulator.js` | Clock, cab movement, scenarios, driver actions, leader tab | commands, ticks | `cs.sim`, `cs.alerts` | detection, dashboards |
| `js/maps/map.js` | Leaflet map, OSM tiles, icons, draw trip | trip | layers | dash-common |
| `js/pages/dash-common.js` | Boot, router, clock, map syncer, explanation HTML, live info | role | DOM | three dashboards |
| `js/pages/manager.js` | 10 manager views | state | DOM, state writes | everything |
| `js/pages/employee.js` | Rider views (privacy: first names only) | session | DOM | state |
| `js/pages/driver.js` | Driver views, mark riders, start/complete | session | DOM, sim commands | simulator |
| `js/pages/landing.js` | Homepage behaviour and showcase | real plan | DOM, animations | planner, scheduling |
| `js/animations/intro.js` | Opening film and wipe | session flag | overlay removed | landing |
| `js/animations/cursor.js` | Custom cursor, magnetic buttons | pointer | transforms | landing |

## Known limitations in code

- `updateData` regenerates the whole plan on any record change. Fine for 500 records (about 60 ms), not for 50,000.
- OSRM upgrades can lengthen a trip so its window touches another trip of the same cab by a few minutes. Windows carry 20 and 30 minute margins, which absorb normal differences.
- Splitting a group can separate riders who share an address if the group is larger than the biggest free cab.
