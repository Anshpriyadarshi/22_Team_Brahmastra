# Data flow between dashboards

All three dashboards read the same LocalStorage keys through `js/core/state.js`.

```
Manager tab                     LocalStorage                      Driver tab / Employee tab
-----------                     ------------                      -------------------------
edit employee  --updateData-->  cs.data, cs.plan  --storage event-->  re-render ride / manifest
Generate plan  --------------->  cs.plan, cs.sim, cs.alerts -------->  new pickup times
Simulate delay --------------->  cs.sim (speedFactor) ------------->  leader tab moves cab
                                 cs.sim, cs.alerts  <-- leader tab (one tab only) writes positions + alerts
Acknowledge    --------------->  cs.alerts -------------------------->  status shown everywhere
                                 cs.sim  <---------- Driver: Picked up / Start trip / Complete trip
```

Rules

- Every write goes through `CS.state.save(name, value)`.
- Other tabs get a `storage` event. `state.js` clears its cache and calls listeners.
- Maps never rebuild on a tick. `CS.dash.mapSyncer` moves existing cab markers and only redraws a route when it changed.
- Only the leader tab moves the clock (heartbeat older than 2 s means it is gone).
- Record changes are refused while a trip is running, then the plan is generated again, so no dashboard can see an assignment to a removed record.
- LocalStorage is per browser. Two laptops do not share data.
