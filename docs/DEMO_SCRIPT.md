# Demo script

Run `python tools/serve.py`, open http://localhost:5500 in a fresh window (or private window) so the intro plays.

Tip: open three tabs side by side later: manager, employee, driver. Each tab keeps its own sign-in.

## Full version (about 10 minutes)

1. **Open CabSense.** The CabSense film plays once, then lime bars wipe into the hero.
2. **Hero.** "Who rides. When. Why." The numbers in the black strip come from the real plan.
3. **Scroll.** The dark section pins: scattered dots become groups, routes draw, pickup times appear.
4. **Explain card.** A real rider's pickup: shift start minus buffer minus remaining ride.
5. **Try it.** Move the buffer slider. The pickup moves by the same minutes.
6. **Theme.** Toggle dark mode in the top bar. It is remembered on every page.
7. **Manager.** Click Transport manager in "Open a workspace".
8. **Records.** Employees (search "Bopal"), Shifts (Night ends the next day), Fleet (seats, drivers).
9. **Generate plan.** Route planner, Generate plan. Point at the build time and the summary.
10. **Groups.** Employee groups tab: same shift, same workplace, spread in km.
11. **Cab assignments.** Seats, filled, free. Nobody over capacity.
12. **Routes.** Generated routes: choose a trip. Dashed = estimate, solid lime = OSRM road route.
13. **Schedules.** Pickup schedules: click a row. "Why this pickup time?" with every number.
14. **Employee.** New tab, log in as employee@cabsense.demo.
15. **Ride.** Home shows the big pickup time. My ride shows the cab, driver, co-riders (first names only) and the explanation.
16. **Driver.** New tab, log in as driver@cabsense.demo. It is the same cab as the employee.
17. **Manifest.** My trip (map, ordered stops) and Passengers.
18. **Start trip.** Driver Home, Start trip. The clock starts.
19. **Pick up.** Passengers: mark riders as the cab reaches each stop. Buttons for later stops stay disabled.
20. **Connected.** Manager Live tracking shows the cab moving and "Picked up". The employee page updates on its own.
21. **Delay.** Manager Simulator: choose the trip, Simulate delay. Watch "Behind plan" grow. At more than 5 min a Cab delay alert appears by itself.
22. **Deviation.** Simulate route deviation. "Distance from route" grows. After 2 minutes above 500 m, the alert appears.
23. **Alerts.** Alerts tab: type, severity, value, riders affected. Acknowledge. It stays "Still happening".
24. **Employee alert.** Employee tab shows a warning on Home and in Alerts.
25. **Fix.** Simulator: Clear traffic, Return to route. When the condition stops, Resolve becomes available.
26. **Complete.** Driver: Complete trip after all riders are marked (or Simulator, Complete journey).
27. **Analytics.** Completed trips, on-time rate, alerts chart, manual list versus CabSense distance.
28. **Capacity.** Simulator, Simulate insufficient capacity. Only 40% of cabs remain. Route planner opens on Unallocated with a reason for every rider.
29. **Restore.** Restore all cabs.
30. **Reset.** Simulator, Reset demo.

If the driver waits too long at a stop, the cab really falls behind and a delay alert appears. That is the monitor working. The default speed (1 simulated minute per 3 seconds) gives time to explain. Use a faster speed in the Simulator to skip ahead.

## Short version (3 minutes): Optimize. Explain. Monitor. Alert.

1. Optimize: Manager, Route planner, Generate plan, Cab assignments.
2. Explain: Pickup schedules, click a row (or the employee's My ride).
3. Monitor: Simulator, Start normal journey, Live tracking.
4. Alert: Simulate route deviation, wait, Alerts tab, Acknowledge.
