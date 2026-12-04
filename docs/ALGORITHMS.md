# Algorithms

All code is in `js/algorithms/`. Every function is plain JavaScript with comments. Times are **service minutes**: minutes after midnight (IST) of the demo day. `540` is 9:00 AM. A negative value is the previous day.

## 1. Haversine distance (`distance.js`)

Straight-line distance on a sphere. It is NOT road distance.

```
dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1)
h = sin²(dLat/2) + cos(lat1)·cos(lat2)·sin²(dLng/2)
d = 2 · 6371 km · asin(√h)
```

Dry run: Navrangpura (23.0365, 72.5610) to Maninagar (22.9960, 72.6030) gives about 6.1 km. Test: "Haversine: Navrangpura to Maninagar".

**Road estimate** when OSRM is not used: `km = haversine × 1.35`, `minutes = km / 24 km/h × 60`. The UI labels this "Estimate" and draws a dashed line.

## 2. Employee grouping (`grouping.js`)

1. Skip employees who do not need a cab. Report invalid coordinates, missing shift or workplace with a reason.
2. Partition by `shiftId + workplaceId`. Different shifts never share a cab.
3. Sort each partition by distance from the workplace, farthest first.
4. Employees at the exact same point form one unit and always ride together.
5. Take the first ungrouped unit as the seed. Add the nearest ungrouped units within `groupRadiusKm` (default 5 km) until the group reaches the largest cab size.

Dry run: seed A is 14 km from work. B is 1.2 km from A, C is 2.8 km, D is 6 km. Radius 5, max 6: group = A, B, C. D starts a new group later.

## 3. Greedy cab allocation (`allocation.js`)

Groups are processed by shift start, then biggest first.

1. Build the trip draft (stops, order, legs, schedule) to know the time window. Window = first pickup minus 20 min to arrival plus 30 min.
2. Free cabs = available, have a driver, cab not busy in the window, driver not busy in the window.
3. **Best fit**: smallest free cab with `capacity >= group size`.
4. No cab big enough: biggest free cab takes the first riders, the rest go back to the queue (split).
5. No free cab at all: members become unallocated: "Not enough cabs. All N available cabs are on other trips between X and Y."
6. **Fill free seats**: each left-out rider tries the nearest trip of the same shift and workplace with an empty seat (stop within 7 km). The trip is re-ordered and re-scheduled and kept only if the cab and driver are still free and the ride stays under 90 min.

Guarantees (all tested): no cab over capacity, no unavailable cab used, no rider twice, no cab or driver in two overlapping trips.

## 4. Nearest Neighbour pickup order (`routing.js`)

Route start: the stop farthest from the workplace. Then always drive to the closest unvisited stop. The route ends at the workplace.

Then a **2-opt** pass keeps the first stop and the workplace fixed and reverses middle sections while the total length gets shorter. This removes crossings such as driving past the office and coming back. The result is practical, not proven optimal.

## 5. Road routing with OSRM (`routing.js`, `planner.js`)

`GET https://router.project-osrm.org/route/v1/driving/{lng,lat;lng,lat;...}?overview=simplified&geometries=geojson`

- OSRM wants **longitude,latitude**. Leaflet wants **[latitude, longitude]**. The code swaps them.
- One request per trip, two at a time, 8 s timeout, results cached in LocalStorage (`cs.routeCache`).
- Fetched on demand ("Get road routes" per shift) and automatically for the demo trip only.
- On failure the trip keeps its labelled estimate. OSRM has no live traffic.
- New legs mean a new schedule, so pickup times and explanations update.

## 6. Backward pickup scheduling (`scheduling.js`)

```
required arrival = shift start - buffer
time = required arrival
for k = last stop down to 0:
    time = time - leg[k].minutes - dwell
    pickup[k] = time
```

`leg[k]` goes from stop k to the next stop (the last leg goes to the workplace). `dwell` (default 2 min) is the waiting time at every stop.

Dry run: shift 9:00 AM (540), buffer 10, legs 10 and 15 min, dwell 2.
- required = 530 (8:50 AM)
- stop 2: 530 - 15 - 2 = 513 (8:33 AM)
- stop 1: 513 - 10 - 2 = 501 (8:21 AM)

Midnight: a 12:30 AM shift (30) with buffer 15 and a 40 min leg gives 30 - 15 - 40 - 2 = -27, shown as "11:33 PM (previous day)". Both are tests.

A first-passenger ride over 90 min is reported as a conflict.

## 7. Explanation engine (`explanations.js`)

Template filled with the real numbers for that rider:

- shift start, buffer, required arrival
- position (stop k of n) and stops after
- travel minutes from this stop to work (sum of legs)
- waiting minutes `dwell × (n - k)`
- remaining = travel + waiting, pickup = required - remaining

Test "Explanation numbers add up" checks `required - remaining == pickup` for every rider. Test "Explanation changes when the buffer changes" moves the buffer by 15 and checks the pickup moves by 15.

## 8. GPS simulation (`simulator.js`)

- Clock: `sim.clock` in service minutes. Every 500 ms real time, `clock += 0.5 × speed`. Default speed is 1/3: one simulated minute takes 3 real seconds. Movement, estimates and detection all read this one clock.
- Movement: speed on leg k = `leg km / leg planned minutes × speedFactor`. Cab waits at a stop until `max(arrival, planned pickup) + dwell`. Driver-started trips wait until the driver marks each rider.
- Position = point at `progressKm` along the route line, plus a sideways offset when a detour is on.
- One leader tab moves the clock (heartbeat in `cs.sim`). Others only draw. No double timers.

## 9. Delay detection (`detection.js`)

Estimate from now at planned speed:

```
next ETA = now + remaining fraction of this leg × leg minutes
later stops: t = max(t, planned pickup) + dwell + leg minutes
delay = max(next ETA - planned next pickup, arrival ETA - required arrival)
```

Alert when delay > threshold (default 5 min). "Simulate delay" only sets `speedFactor = 0.35`. The delay number is calculated by detection.

**Possible late arrival**: arrival ETA later than shift start.

## 10. Route deviation (`detection.js`, `distance.js`)

1. Project the cab and every route point to flat x/y metres around the cab: `x = Δlng × 111320 × cos(lat)`, `y = Δlat × 110540`.
2. For each segment, clamp the projection of the cab onto the segment, measure the distance.
3. Minimum over all segments = distance from route.
4. Alert when it stays above 500 m for at least 2 simulated minutes.

Test: a point 0.005° north of an east-west line gives about 553 m.

## 11. Missing location

`gap = clock - lastUpdate`. Alert when gap > 3 min for an active trip. A paused simulation does not move the clock, so no false alert. Completed trips are skipped.

## 12. Alerts without duplicates

One open alert per (trip, type). While the condition continues, the same alert updates its value. Acknowledge keeps `conditionActive = true` if the problem continues. Resolve is allowed only after the condition stops. If it comes back after resolve, a new alert is created.

## 13. Analytics (`analytics.js`)

- Allocation rate = assigned / need transport × 100
- Seat occupancy = assigned / seats on planned trips × 100
- Fleet use = cabs with a trip / available cabs × 100
- On-time = completed trips that arrived by shift start / completed trips × 100 (shows "No completed trips yet" when 0)

Manual baseline: for each shift and workplace take employees in ID order, fill cabs largest first, drive in that order. Both plans use the same straight-line × 1.35 distance, so the comparison is fair.
