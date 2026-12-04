# Viva questions and answers

**1. Why Haversine and not Pythagoras on latitude and longitude?**
Degrees are not equal distances. Longitude degrees shrink toward the poles. Haversine works on a sphere of radius 6371 km.

**2. Is Haversine the road distance?**
No. It is straight-line distance. Our estimate multiplies by 1.35. OSRM gives real road distance.

**3. How do you decide who shares a cab?**
Same shift, same workplace, and homes within 5 km of the group's first rider. The farthest riders are grouped first.

**4. What is greedy allocation? Why "best fit"?**
We take one group at a time and give it the smallest free cab that fits. Big cabs stay free for big groups. Greedy means we never go back and change earlier choices.

**5. How do you stop double booking?**
Each trip has a busy window (first pickup minus 20 min to arrival plus 30 min). A cab or driver is free only if no existing window overlaps.

**6. What happens when there are not enough cabs?**
The group is split, then left-out riders try empty seats in nearby trips. Anyone still left is listed as unallocated with the exact reason and time window.

**7. Explain Nearest Neighbour.**
Start at the stop farthest from work. Always go to the closest unvisited stop. End at work. It is fast but can make crossings, so 2-opt reverses parts of the route when that makes it shorter.

**8. Is your route optimal?**
No. It is a good practical route. Finding the optimal route is the travelling salesman problem, which is too slow to solve exactly at scale.

**9. Why do you schedule backward?**
The fixed point is the shift start. We subtract the buffer, then each leg and wait, walking back from the workplace to the first stop.

**10. How do you handle a pickup before midnight for a shift after midnight?**
Times are minutes from midnight of the service day. A negative pickup means the previous day, shown as "(previous day)".

**11. How is the explanation generated? Is it AI?**
No AI. A template filled with the real numbers from the schedule. A test checks that required arrival minus remaining ride equals the pickup for every rider.

**12. How do you detect a delay?**
From the cab's real progress, estimate the time at the next stop and at work at planned speed. Delay = estimate minus plan. Alert above 5 minutes.

**13. The delay button creates the alert, right?**
No. The button only slows the cab (speed factor 0.35). The monitor calculates the delay and decides.

**14. How do you measure distance from the route in metres?**
Convert the cab and route points to flat x/y metres around the cab, then take the shortest distance to any segment.

**15. Why wait 2 minutes before a deviation alert?**
GPS can jump for a moment. A sustained rule stops false alerts.

**16. How do the dashboards stay in sync?**
LocalStorage plus the `storage` event. When one tab writes, the others get an event and re-render.

**17. Why does the simulation not run twice in two tabs?**
Only the leader tab moves the clock. It writes a heartbeat. If the heartbeat is older than 2 s, another tab takes over.

**18. Is the login secure?**
No. It is a demo. The code is in the browser. We store an FNV-1a hash, not the password, only to avoid plain text in storage.

**19. What does OSRM return and what is the trap?**
Distance in metres, duration in seconds, and coordinates as [longitude, latitude]. Leaflet needs [latitude, longitude], so we swap.

**20. What if OSRM or the map fails?**
The trip keeps a dashed, labelled estimate. The map shows a note. Planning, schedules and alerts still work.

**21. What is the difference between acknowledge and resolve?**
Acknowledge: someone has seen it. The problem may continue. Resolve: allowed only after the condition stops.

**22. Why GSAP and Anime.js both?**
The spec splits roles. GSAP runs timelines and scroll. Anime.js draws SVG routes and moves illustration cabs. They never animate the same property of the same element.

**23. What would production need?**
A backend and database, real authentication, real GPS from driver phones, traffic-aware routing, and cross-device sync.
