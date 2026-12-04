# Test cases and results

Two kinds of tests were run on 4 December 2026.

1. **Automated** (`node tests/run-tests.js`): loads the real browser files in Node and checks results. Last run: **23 passed, 0 failed**.
2. **Manual in a browser** (Claude Code built-in browser, Chromium, served by `tools/serve.py`). Results below are what was observed.

## Automated tests

| # | Test | Expected | Result |
|---|---|---|---|
| 1 | Haversine Navrangpura to Maninagar | 5.5 to 6.5 km | Pass |
| 2 | Haversine with null coordinate | NaN | Pass |
| 3 | Point 0.005 deg north of an east-west line | about 553 m | Pass |
| 4 | Grouping never mixes shifts or workplaces | all riders match trip shift and workplace | Pass |
| 5 | Capacity | riders <= seats for every trip | Pass |
| 6 | Duplicate assignment | no rider in two trips | Pass |
| 7 | Cab or driver double booking | no overlapping windows | Pass |
| 8 | Invalid pickup location (E0018) | unallocated with "invalid" reason | Pass |
| 9 | Two riders at one address (E0011, E0012) | same trip, same stop | Pass |
| 10 | Every rider who needs a cab | assigned or reported with a reason | Pass |
| 11 | Backward schedule dry run | 8:21 AM and 8:33 AM | Pass |
| 12 | Previous-day pickup (12:30 AM shift) | 11:33 PM (previous day) | Pass |
| 13 | Explanation arithmetic | required - remaining = pickup, for every rider | Pass |
| 14 | Buffer +15 min | pickup moves 15 min earlier | Pass |
| 15 | Only 4 cabs available | "Not enough cabs" reasons, only V001 to V004 used | Pass |
| 16 | Nearest Neighbour | every stop once, expected order | Pass |
| 17 | Analytics with no completed trips | on-time rate is null (shown as "No completed trips yet") | Pass |
| 18 | Demo driver has a trip | trip exists | Pass |
| 19 | Normal journey | completes, on time, all picked, 0 alerts | Pass |
| 20 | Delay scenario (traffic) | exactly 1 delay alert, value > 5 min | Pass |
| 21 | Deviation scenario | exactly 1 deviation alert, value > 500 m | Pass |
| 22 | Lost signal | missing location alert | Pass |
| 23 | Deviation cleared after acknowledge | still 1 alert, condition cleared, status stays acknowledged | Pass |

## Manual browser tests

| Area | Steps | Expected | Observed |
|---|---|---|---|
| Intro | Open `/` in a new session | Film plays about 4 s, bars wipe to hero | Pass |
| Intro once | Reload in same session | No intro | Pass |
| Hero numbers | Look at ticker | Values from the real plan | Pass (124 riders, 42 trips on small data) |
| Scroll story | Scroll the dark section | Pinned, dots group, routes draw, text changes | Pass |
| Explain receipt | Scroll to Explain | Real rider, numbers add up | Pass |
| Login wrong password | manager@cabsense.demo + wrong password | "Incorrect email or password." | Pass |
| Login right password | demo1234 | Manager dashboard | Pass |
| Demo buttons | Click Transport manager | Manager dashboard | Pass |
| Role guard | Employee session opens manager.html | Redirect to employee page with a message | Pass |
| Signup duplicate | employee@cabsense.demo, mismatched passwords | Two field errors | Pass |
| Signup new employee | New email | Employee page, "Not assigned" with reason | Pass |
| Start trip (simulator) | Start normal journey | Cab moves, clock runs, events log | Pass |
| Delay (simulator) | Simulate delay | Behind-plan value grows, delay alert appears | Pass |
| Deviation (simulator) | Simulate route deviation | Off route by 950 m alert, then delay and late arrival alerts | Pass |
| Acknowledge | Click Acknowledge | Status acknowledged, still happening, Resolve disabled | Pass |
| Driver start | Driver: Start trip | Trip active, waits at stop 1 | Pass |
| Driver mark early | Mark rider at a stop not reached | Button disabled | Pass |
| Driver mark | Picked up at stop 1 | Rider picked, cab moves on | Pass |
| Waiting creates delay | Wait at stop without marking | Delay alert raised by the monitor | Pass |
| OSRM | Generate plan | 2 demo trips upgraded to road routes | Pass |
| Map tiles | Open map | OSM tiles load (slow here, about 10 s per tile); note shown while slow | Pass with note |
| Dark mode | Toggle | All pages switch, map tiles toned, saved | Pass |
| Mobile 375 px | Homepage and employee page | No horizontal overflow | Pass (scrollWidth = 375) |
| Em dash audit | grep U+2014 in html, js, css | 0 | Pass |

## Not tested or limited

- Real phones and Safari were not tested.
- Frame rate was not measured with performance tools in this environment (the preview pane throttles background timers). See "How to check performance" below.
- OSRM failure was not forced in the browser. The code path (timeout, keep estimate) is covered by reading, not by a run.
- Separate-tab sync was checked by design and by the storage event code; a two-window run is in the demo script.

## How to check performance on your laptop

1. Open Chrome DevTools, Performance tab, click Record, scroll the homepage top to bottom, stop.
2. Look for red frames and long tasks over 50 ms. Check the FPS meter (Rendering panel, "Frame rendering stats").
3. In the manager, start every cab in a shift on the full dataset, open Live tracking and record 10 s. Map updates should stay under 16 ms per tick.
4. If the pinned scroll story stutters, lower `scrub` in `js/pages/landing.js` or disable the pin on smaller laptops.
