# CabSense

CabSense is a web application for planning and monitoring shared employee cabs. It groups employees who can share a cab, gives each group a cab and a route, calculates every pickup time, explains each pickup time to the rider, and warns the transport desk when a cab is late, off route or not sending its location.

It is a **frontend-only hackathon MVP**. Everything runs in the web browser. People, cabs and GPS positions are simulated. The planning, scheduling, explanation and alert calculations are real code that runs on that data.

> Project rule: **simulate the environment, not the intelligence.** Buttons change the simulated world (traffic, wrong road, lost signal). The detection code decides if there is a problem.

---

## Team BRAHMASTRA

| Item | Value |
|---|---|
| Team | BRAHMASTRA |
| Event | HackManthan 2026 |
| Problem statement | PS-22 |
| Official repository | https://github.com/angel-patel-CG/22_Team_Brahmastra |

| Member | Name | Module | Branch |
|---|---|---|---|
| Member 1 (team leader) | `<MEMBER_1_NAME>` | Onboarding | `feature/onboarding` |
| Member 2 | `<MEMBER_2_NAME>` | Planning | `feature/planning` |
| Member 3 | `<MEMBER_3_NAME>` | Journey | `feature/journey` |
| Member 4 | `<MEMBER_4_NAME>` | Monitoring | `feature/monitoring` |

Member names are placeholders. The team leader replaces them before the final pull request is merged.

---

## Problem Statement

**PS-22:** A company has hundreds of employees on different shifts and plans their cab routes by hand. How will you track what and who shares a cab, show each rider why their pickup time was set, and warn the transport desk when a cab is late or off route?

---

## Proposed Solution

CabSense replaces manual route planning with four connected capabilities:

| Capability | What CabSense does | Main code |
|---|---|---|
| **Optimize** | Groups compatible employees, assigns cabs without breaking capacity or time rules, orders the pickups | `js/algorithms/planner.js` |
| **Explain** | Shows each rider "Why this pickup time?" built from the real schedule numbers | `js/algorithms/explanations.js` |
| **Monitor** | Moves simulated cabs along their routes and shows them on live maps | `js/simulation/simulator.js`, `js/maps/map.js` |
| **Alert** | Detects delays, route deviations, possible late arrivals and missing location updates | `js/algorithms/detection.js` |

Three role-based dashboards (transport manager, rider, driver) share one data store, so an action on one dashboard appears on the others.

---

## Product Requirements Document

This section replaces the earlier standalone `docs/PRD.md`. It separates what was **intended** from what is **implemented and verified**.

### PRD 1. Product introduction
CabSense is an employee transport planning and monitoring tool for a company transport desk. The target city for the demonstration is Ahmedabad, Gujarat, India. Times use Indian Standard Time and the 12-hour AM/PM format.

### PRD 2. Product objectives
1. Decide automatically who shares a cab.
2. Assign cabs without overloading them and without double booking a cab or driver.
3. Give every rider a pickup time and a clear reason for that time.
4. Follow trips and warn the transport desk about delays and route deviations.
5. Give each role (manager, rider, driver) its own simple interface.

### PRD 3. Target users
| User | Need |
|---|---|
| Transport manager | Plan all shifts, manage records, follow cabs, act on alerts, see analytics |
| Employee (rider) | Know the pickup time, the cab, the driver, the co-riders and why the time was set |
| Driver | Know the stops in order, start the trip, mark riders, complete the trip |

### PRD 4. Functional requirements and status
Status values: **Implemented** (in the code and checked in a browser or by tests), **Partly** (works with a stated limit), **Not implemented**.

| ID | Requirement | Status |
|---|---|---|
| F1 | Group employees by shift, workplace and distance | Implemented |
| F2 | Assign cabs with capacity, availability, driver and time checks | Implemented |
| F3 | Split large groups and fill free seats when cabs run out | Implemented |
| F4 | Report employees without a cab, with a reason | Implemented |
| F5 | Order pickups (Nearest Neighbour, then 2-opt) | Implemented |
| F6 | Road routes and travel times from OSRM, with a labelled estimate fallback | Implemented (needs internet; public demo server) |
| F7 | Backward pickup scheduling, including previous-day pickups | Implemented |
| F8 | "Why this pickup time?" explanation from real numbers | Implemented |
| F9 | Manage employees, shifts and cabs (add, edit, remove) | Implemented |
| F10 | Interactive maps with routes, numbered stops and cab markers | Implemented (map tiles need internet) |
| F11 | Simulated GPS movement with a simulation clock | Implemented |
| F12 | Delay, route deviation, late arrival and missing location alerts | Implemented |
| F13 | Acknowledge and resolve alerts without duplicate alerts | Implemented |
| F14 | Rider dashboard: pickup, cab, co-riders, explanation, tracking, alerts | Implemented |
| F15 | Driver dashboard: stops, start trip, mark picked up or absent, complete trip | Implemented |
| F16 | Analytics with charts | Implemented |
| F17 | Demo login, signup, logout and role restriction | Implemented (demonstration only, not secure) |
| F18 | Light and dark themes on every page | Implemented |
| F19 | Updates between dashboards open in separate tabs | Implemented (same browser only) |
| F20 | Real GPS devices, real accounts, a server and a database | Not implemented (out of MVP scope) |
| F21 | Monochrome taxi photography | Not implemented (no licensed photos were supplied; SVG artwork is used) |
| F22 | CARTO map tiles | Not implemented (the code uses standard OpenStreetMap tiles) |

### PRD 5. Non-functional requirements and status
| Requirement | Status |
|---|---|
| Runs with plain HTML, CSS and JavaScript, no framework or build step | Met |
| Works when map or routing services fail (labelled fallback) | Met (fallback code exists; a forced OSRM failure was not tested in a browser) |
| Plan for 500 employees in well under a second | Met (about 40 ms in Node on the team laptop) |
| Responsive layout for phones and laptops | Partly verified (checked at 375 px and about 1000 px) |
| Respects reduced-motion settings | Implemented |
| Keyboard operation of menus, dropdowns and time pickers | Implemented |
| No em dashes in visible text | Checked by text search |
| Measured animation frame rate | Not measured |

### PRD 6. Out of scope
Ride booking, payments, real GPS hardware, real authentication, a backend server, a database, and synchronization between different computers.

### PRD 7. Success criteria
- Every employee who needs a cab is assigned or listed with a reason.
- No cab carries more riders than its seats. No cab or driver is booked for overlapping trips.
- For every rider, required arrival minus remaining journey equals the pickup time.
- Alerts are created by calculation, not by buttons.
- The manager, rider and driver dashboards show the same trip state.

All five are checked by automated tests (see Testing and Verification).

---

## Minimum Viable Product

This section replaces the earlier standalone `docs/MVP.md`.

### MVP scope (what this submission contains)

| Area | Implemented in this MVP |
|---|---|
| Homepage | Original opening animation (SVG + GSAP + Anime.js, about 2.6 s, once per session), hero, pinned scroll story, capability sections, "Try it" panel using the real scheduler, transport desk preview card with real plan numbers, working driver showcase buttons, one-click demo accounts |
| Authentication | Demo login, signup (duplicate email check), logout, demo account buttons, role restriction |
| Transport manager | Overview (statistics and fleet map), Employees, Shifts, Fleet, Route planner (groups, cab assignments, routes, schedules, unallocated, OSRM road routes), Live tracking, Alerts, Analytics, Simulator, Settings |
| Rider | Home (large pickup time), My ride (cab, driver, pickup order, explanation), Tracking (map), Alerts, Profile |
| Driver | Home (next pickup, start trip), My trip (map that follows the cab, stops, complete trip), Passengers (mark picked up or absent), Profile |
| Employee grouping | Same shift, same workplace, within 5 km of the group's first member |
| Cab allocation | Greedy best fit, group splitting, free seat filling, reasons for unallocated riders |
| Route planning | Nearest Neighbour from the farthest stop, then 2-opt; OSRM road routes when online |
| Pickup scheduling | Backward from shift start minus arrival buffer; previous-day pickups supported |
| Pickup explanations | Template filled with the real schedule numbers |
| Maps | Leaflet with OpenStreetMap tiles, routes, numbered stops, workplace, moving cab marker, driven-route trail |
| Simulation | Shared simulation clock (default 1 simulated minute per 3 real seconds), pause, resume, speed, one leader tab |
| Delay detection | Estimated time minus planned time above 5 minutes (configurable) |
| Route deviation detection | Distance from the route above 500 m for 2 minutes (configurable) |
| Alerts | Four types, severity, acknowledge, resolve after the condition stops, no duplicates |
| Analytics | Allocation rate, seat use, fleet use, distance, trip time, on-time rate, Chart.js charts, manual list comparison |
| Data management | Small dataset (140 employees, 16 cabs) and full dataset (500 employees, 50 cabs), LocalStorage persistence, demo reset |

### Demonstration scenarios in the MVP
1. Normal journey.
2. Delayed cab (Simulate delay).
3. Route deviation (Simulate route deviation).
4. Insufficient fleet capacity (Simulate insufficient capacity).
Also: lost location signal (Simulate lost signal).

### Intentional limitations of the MVP
See Current Limitations.

### Remaining improvements
See Future Scope.

---

## Implemented Features

- **Planning engine:** grouping, greedy best-fit allocation, group splitting, free seat filling, Nearest Neighbour and 2-opt routing, backward scheduling, explanations, unallocated reasons, conflict messages.
- **Road routing:** OSRM requests (two at a time, 8 second timeout, results cached in LocalStorage). Estimated routes are drawn dashed and labelled "Estimate".
- **Simulation:** cab movement along the route geometry, waiting at stops, driver-controlled boarding, traffic slowdown, sideways detour, lost signal, trip completion.
- **Detection:** delay, route deviation (sustained), possible late arrival, missing location update.
- **Alerts:** one open alert per trip and type, acknowledge, resolve only after the condition stops.
- **Analytics:** calculated from shared state, with an honest "No completed trips yet" state.
- **Interface:** light and dark themes, a morphing theme button on every page, custom keyboard-accessible dropdowns and time pickers, toast messages, responsive layouts, reduced-motion support.

---

## User Roles and Dashboards

### Transport manager (`manager.html`)
Ten views: Overview, Employees, Shifts, Fleet, Route planner, Live tracking, Alerts, Analytics, Simulator, Settings. The manager edits records, generates the plan, watches cabs, handles alerts and runs the demonstration scenarios. Changing records is blocked while a trip is running, and the plan is generated again after every change.

### Rider (`employee.html`)
A mobile-first page. Home shows the pickup time in large type. My ride shows the cab, driver, co-riders (first names only) and the "Why this pickup time?" calculation. Tracking shows the cab on a map. Alerts shows only alerts that affect this rider.

### Driver (`driver.html`)
A navigation-first page with large buttons. The driver starts the trip, marks each rider as picked up or absent when the cab reaches the stop, and completes the trip. A trip started by the driver waits at each stop until its riders are marked; a notice explains this.

### How the dashboards communicate
All dashboards read and write the same LocalStorage keys through `js/core/state.js`. When one tab writes, the browser sends a `storage` event to the other tabs of the same site, and they redraw. Only one tab (the "leader") moves the simulation clock, so cabs never move twice.

---

## Technology Stack

| Technology | Version | Purpose |
|---|---|---|
| HTML5 | | Six pages |
| CSS3 (custom properties, Grid, Flexbox, `clamp()`) | | Design system, themes, responsive layout |
| JavaScript (ES5 style, one global `CS` object) | | All application logic |
| GSAP + ScrollTrigger | 3.12.5 (local copy) | Opening animation timeline, scroll animations, menu, cursor |
| Anime.js | 3.2.2 (local copy) | SVG line drawing, cabs moving along SVG paths |
| Leaflet | 1.9.4 (local copy) | Interactive maps |
| Chart.js | 4.4.1 (local copy) | Analytics charts |
| OpenStreetMap tiles | online service | Map images |
| OSRM public demo server | online service | Road distance, duration and route shape |
| Google Fonts (Space Grotesk) | online service | Typography |
| LocalStorage and SessionStorage | browser | Data persistence and per-tab sessions |
| Node.js | developer tool | Runs `tests/run-tests.js` and `tools/generate-data.js` |
| Python 3 | developer tool | `tools/serve.py`, a static file server for local testing. It is **not** a backend. |

Not used: React, Vue, Angular, TypeScript, Tailwind, Bootstrap, a backend, a database, AI services at runtime, CARTO.

---

## System Architecture

```
+-------------------------------------------------------------+
| Pages: index, login, signup, manager, employee, driver       |
| Page scripts: js/pages/*.js                                  |
+-------------------------------------------------------------+
| Shared UI: js/core/ui.js, theme.js, controls.js              |
| Animations: js/animations/intro.js, cursor.js                |
+-------------------------------------------------------------+
| Intelligence: js/algorithms/* (planning, detection,          |
|               analytics), js/simulation/simulator.js         |
| Maps: js/maps/map.js, js/pages/dash-common.js (map syncer)   |
+-------------------------------------------------------------+
| Shared state: js/core/state.js -> js/core/storage.js         |
|               -> LocalStorage (cs.data, cs.plan, cs.sim,     |
|                  cs.alerts, cs.settings) / SessionStorage    |
+-------------------------------------------------------------+
| Online services: OpenStreetMap tiles, OSRM, Google Fonts     |
+-------------------------------------------------------------+
```

Every JavaScript file adds one part to a global object `CS` (for example `CS.planner`, `CS.state`). Files are loaded with ordinary `<script>` tags, so the load order in each HTML page matters. Details: `docs/ARCHITECTURE.md`, `docs/DATA_STRUCTURE.md`, `docs/DATA_FLOW.md`.

---

## Transportation Algorithms

Times are "service minutes": minutes after midnight of the demo day. 540 = 9:00 AM. A negative value is the previous day.

| Algorithm | Calculation | Limitation |
|---|---|---|
| Haversine distance | `d = 2 x 6371 km x asin(sqrt(sin^2(dLat/2) + cos(lat1) cos(lat2) sin^2(dLng/2)))` | Straight-line distance, not road distance |
| Road estimate | `km = haversine x 1.35`, `minutes = km / 24 km/h x 60` | Assumed values, labelled "Estimate" |
| Grouping | Same shift and workplace; farthest employee first as seed; add nearest within 5 km until the biggest cab is full | Distance is checked to the seed only |
| Greedy best-fit allocation | Smallest free cab with enough seats; cab and driver must be free in the trip window (first pickup - 20 min to arrival + 30 min) | Greedy choices are never revisited |
| Split and seat filling | Biggest free cab takes the first riders; left-out riders try an empty seat within 7 km in the same shift and workplace | Rare splits can separate riders at one address |
| Nearest Neighbour + 2-opt | Start at the stop farthest from work, go to the closest unvisited stop; then reverse sections while the route gets shorter | Not guaranteed to be the shortest route |
| Backward scheduling | `required arrival = shift start - buffer`; for each stop from last to first: `time = time - leg minutes - 2 min wait` | Uses planned times, no live traffic |
| Delay detection | Estimated next pickup or arrival minus planned time, alert above 5 min | Estimates assume planned speed from now on |
| Route deviation | Shortest distance from cab to the route line (local x/y metres), alert above 500 m for 2 min | Uses the planned route geometry only |

**Worked example (small dataset).** Rider Rohan Nair, Morning shift 9:00 AM, buffer 10 min, stop 6 of 6. Required arrival is 9:00 AM - 10 min = 8:50 AM. After his stop the cab drives 9 min and waits 2 min. 8:50 AM - 11 min = **8:39 AM**. The trip `T-S1-03` starts at stop 1 (Gota) at 8:05 AM. Values change when records change or when OSRM road times are loaded.

Full explanations and dry runs: `docs/ALGORITHMS.md`.

---

## Project Structure

```
CabSense/
  index.html            Homepage
  login.html            Demo log in
  signup.html           Demo sign up
  manager.html          Transport manager dashboard
  employee.html         Rider dashboard
  driver.html           Driver dashboard
  css/                  base.css, landing.css, auth.css, dash.css
  js/core/              utils, storage, ui, controls, theme, state, auth
  js/algorithms/        distance, grouping, routing, scheduling, allocation,
                        explanations, planner, detection, analytics
  js/simulation/        simulator.js
  js/maps/              map.js
  js/animations/        intro.js, cursor.js
  js/pages/             landing, auth-pages, dash-common, manager, employee, driver
  data/                 dataset.js (loaded by the pages) and the same data as JSON
  assets/logos/         favicon and logo SVG files
  assets/vendor/        GSAP, ScrollTrigger, Anime.js, Chart.js, Leaflet (pinned local copies)
  docs/                 technical documentation
  tests/run-tests.js    automated tests (Node.js)
  tools/serve.py        local static file server (Python)
  tools/generate-data.js  demo data generator (Node.js)
```

---

## Installation and Setup

Requirements: a modern browser (Chrome or Edge), Python 3 for the local server, an internet connection for map tiles, OSRM and fonts. Node.js is only needed for tests.

1. Clone the repository and open the project folder.
2. Start the local server:
   ```
   python tools/serve.py
   ```
3. Open http://localhost:5500 in the browser.
4. Run the automated tests (optional):
   ```
   node tests/run-tests.js
   ```
5. To regenerate demo data (optional): `node tools/generate-data.js`, then click **Reset demo** in the manager Simulator.

If port 5500 is busy, stop the other program that uses it, or serve the folder with `python -m http.server 5600` and open http://localhost:5600.

### Demo accounts (fictional)
| Role | Email | Password |
|---|---|---|
| Transport manager | manager@cabsense.demo | demo1234 |
| Employee | employee@cabsense.demo | demo1234 |
| Driver | driver@cabsense.demo | demo1234 |

Do not enter real passwords. Use one browser tab per role.

---

## API Configuration

CabSense needs **no API keys and no configuration file**.

| Service | Address | Key needed | Used in |
|---|---|---|---|
| OSRM route API | `https://router.project-osrm.org/route/v1/driving/{lng,lat;lng,lat;...}?overview=simplified&geometries=geojson&steps=false` | No | `js/algorithms/routing.js` |
| OpenStreetMap tiles | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | No | `js/maps/map.js` |
| Google Fonts | `fonts.googleapis.com` | No | each HTML page |

OSRM returns distance in metres, duration in seconds and coordinates as `[longitude, latitude]`. CabSense converts them to km, minutes and `[latitude, longitude]` for Leaflet. Example (real response for Rohan Nair's last leg): 3,621.9 m and 346.7 s, shown as 3.62 km and 6 min. Both services are free public services with usage limits. CabSense sends at most two route requests at a time and caches the results.

---

## Demonstration Workflow

1. Start the server and open the homepage in a new private window. Watch the opening animation.
2. Scroll the story, move the buffer slider in "Try it", try the driver showcase buttons.
3. Log in as the manager. Route planner: Generate plan, Employee groups, Cab assignments, Pickup schedules (click a row for the explanation).
4. In a second tab, log in as the employee. My ride shows the same cab and the explanation.
5. In a third tab, log in as the driver. Start trip, then mark riders in Passengers as the cab reaches each stop.
6. Manager Live tracking shows the cab moving. The employee page updates by itself.
7. Manager Simulator: Simulate delay, then Simulate route deviation. Alerts appear after the thresholds. Acknowledge them in Alerts.
8. Complete the trip. Analytics shows the completed trip and the on-time rate.
9. Simulator: Simulate insufficient capacity. Route planner opens Unallocated with a reason for each rider. Restore all cabs, then Reset demo.

Full script: `docs/DEMO_SCRIPT.md`.

---

## Team Responsibilities

The code was developed and integrated on one laptop before it was divided. The four branches below divide the **finished** project by product workflow. Each member **reviews, explains and submits** the files of one module. The branch commits do not mean that a member wrote those files before the division.

| Module | Member | Branch | Main files |
|---|---|---|---|
| Onboarding | Member 1 (team leader) | `feature/onboarding` | Homepage, login, signup, themes, animations, shared UI, README |
| Planning | Member 2 | `feature/planning` | Manager dashboard, shared state, planning algorithms, data, data generator |
| Journey | Member 3 | `feature/journey` | Rider and driver dashboards, explanations, dashboard styles |
| Monitoring | Member 4 | `feature/monitoring` | Maps, simulator, detection, analytics, vendor map and chart libraries, tests, server |

Member 1 (team leader) also reviews and merges the pull requests.

---

## AI-Assisted Development

CabSense was built with substantial help from an AI coding agent (Anthropic's Claude, used through Claude Code) on one laptop. The team wrote the requirements, chose the direction, reviewed the results, tested the website and requested changes. The AI agent wrote most of the source code and documentation from those requirements.

The four pull requests divide the finished code for review and explanation. They are not a record of who originally typed each file. Every member is expected to understand and explain their module.

---

## Testing and Verification

### Executed tests
| Test | Result |
|---|---|
| Automated tests `node tests/run-tests.js` (23 tests: distance, grouping, capacity, double booking, unallocated reasons, shared stops, scheduling, previous-day pickup, explanations, capacity shortage, routing, analytics, normal journey, delay, deviation, lost signal, alert clearing) | **23 passed, 0 failed** (run on 4 December 2026 in this submission copy) |
| Browser checks (Chromium-based built-in browser of the development tool): homepage and opening animation, menu in both themes, login errors, signup validation, role redirect, manager views, Generate plan, simulator scenarios, alert acknowledge, driver start/mark/complete, cross-tab updates, analytics empty and populated states, dropdown and time picker, phone width 375 px | Passed when checked during development |

Detailed list: `docs/TEST_CASES.md`.

### Not executed
- Real phones and Safari.
- Frame-rate measurement of animations.
- A forced OSRM failure in the browser (the fallback code path was read, not run).
- Two separate computers (not supported: data is stored per browser).

---

## Current Limitations

1. Login is a demonstration. It is not secure: code and data are visible in the browser. Passwords are stored as an FNV-1a checksum, which is not a secure password hash.
2. All people, cabs and records are fictional.
3. GPS positions are simulated. There is no real device.
4. LocalStorage belongs to one browser on one computer. Different computers do not share data.
5. OSRM times come from a public demo server without live traffic and with usage limits.
6. Grouping, allocation and routing are heuristics. They give good answers quickly but are not proven optimal.
7. Maps, road routes and fonts need internet. Without it, routes are drawn as labelled estimates.
8. The "manual list" comparison in Analytics is a simple baseline, not a measured manual process.
9. There are no taxi photographs; the site uses original SVG artwork.
10. Animation frame rate was not measured.
11. CabSense is not approved for real employee transport.

---

## Future Scope

- A backend server and database so that several computers share one plan.
- Real authentication with secure password hashing.
- Real GPS from driver phones.
- Traffic-aware routing and a self-hosted routing server.
- Better optimization (vehicle routing solvers) and shift-overlap grouping.
- Notifications by SMS or app push.
- Accessibility audit and performance measurement on real devices.
