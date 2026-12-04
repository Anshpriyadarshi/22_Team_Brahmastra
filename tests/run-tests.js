/*
  Algorithm tests. Run with:  node tests/run-tests.js
  They load the same browser files with a tiny fake window and check real results.
*/
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const store = {};
const fakeStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
const context = { console, Math, Date, JSON, setTimeout, clearTimeout, setInterval, clearInterval, Promise };
context.window = context;
context.globalThis = context;
context.localStorage = fakeStorage;
context.sessionStorage = fakeStorage;
context.addEventListener = () => {};
vm.createContext(context);

[
  "data/dataset.js", "js/core/utils.js", "js/core/storage.js", "js/algorithms/distance.js",
  "js/algorithms/grouping.js", "js/algorithms/routing.js", "js/algorithms/scheduling.js",
  "js/algorithms/allocation.js", "js/algorithms/explanations.js", "js/algorithms/planner.js",
  "js/algorithms/detection.js", "js/algorithms/analytics.js", "js/core/state.js", "js/simulation/simulator.js"
].forEach((file) => vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file }));

const CS = context.CS;
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("PASS  " + name); }
  catch (e) { failed++; console.log("FAIL  " + name + "\n      " + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || "assertion failed"); }
const clone = (x) => JSON.parse(JSON.stringify(x));
const settings = CS.state.DEFAULT_SETTINGS;

test("Haversine: Navrangpura to Maninagar is about 6 km", () => {
  const d = CS.distance.haversineKm({ lat: 23.0365, lng: 72.5610 }, { lat: 22.9960, lng: 72.6030 });
  assert(d > 5.5 && d < 6.5, "got " + d);
});
test("Haversine rejects invalid coordinates", () => {
  assert(isNaN(CS.distance.haversineKm({ lat: null, lng: 1 }, { lat: 1, lng: 1 })));
});
test("Route deviation distance uses metres, not degrees", () => {
  const route = [[23.0, 72.5], [23.0, 72.6]];
  const d = CS.distance.distanceToRouteMetres({ lat: 23.005, lng: 72.55 }, route);
  assert(Math.abs(d - 552.7) < 5, "expected about 553 m, got " + d);
});

const small = clone(context.CABSENSE_DATA.small);
const plan = CS.planner.generatePlan(small, settings);

test("Grouping never mixes shifts or workplaces", () => {
  const emp = CS.utils.byId(small.employees);
  plan.trips.forEach((t) => t.passengerIds.forEach((id) => {
    assert(emp[id].shiftId === t.shiftId && emp[id].workplaceId === t.workplaceId, t.id + " mixes " + id);
  }));
});
test("No cab carries more than its capacity", () => {
  plan.trips.forEach((t) => assert(t.passengerIds.length <= t.capacity, t.id));
});
test("No employee is assigned twice", () => {
  const seen = {};
  plan.trips.forEach((t) => t.passengerIds.forEach((id) => { assert(!seen[id], id + " twice"); seen[id] = 1; }));
});
test("No cab or driver is booked for overlapping trips", () => {
  for (let i = 0; i < plan.trips.length; i++) for (let j = i + 1; j < plan.trips.length; j++) {
    const a = plan.trips[i], b = plan.trips[j];
    if (a.vehicleId === b.vehicleId || a.driverId === b.driverId) assert(!CS.scheduling.overlaps(a.window, b.window), a.id + " / " + b.id);
  }
});
test("Invalid pickup location is reported as unallocated", () => {
  const r = plan.unallocated.find((u) => u.employeeId === "E0018");
  assert(r && /invalid/.test(r.reason), JSON.stringify(r));
});
test("Employees at the same point share one stop", () => {
  const trip = plan.trips.find((t) => t.passengerIds.includes("E0011") && t.passengerIds.includes("E0012"));
  assert(trip, "E0011 and E0012 not in same trip");
  assert(trip.stops.some((s) => s.employeeIds.includes("E0011") && s.employeeIds.includes("E0012")));
});
test("Every employee needing transport is either assigned or reported", () => {
  small.employees.filter((e) => e.transportRequired).forEach((e) => {
    assert(plan.assignments[e.id] || plan.unallocated.find((u) => u.employeeId === e.id), e.id);
  });
});
test("Backward schedule: 9:00 AM, 10 min buffer, legs 10/15 min, dwell 2", () => {
  const s = CS.scheduling.computeSchedule({ start: 540, bufferMin: 10 }, [{ km: 4, minutes: 10 }, { km: 6, minutes: 15 }], 2);
  assert(s.requiredArrival === 530, "required " + s.requiredArrival);
  assert(s.pickups[1] === 513 && s.pickups[0] === 501, JSON.stringify(s.pickups));
});
test("Previous-day pickup for a 12:30 AM shift", () => {
  const s = CS.scheduling.computeSchedule({ start: 30, bufferMin: 15 }, [{ km: 10, minutes: 40 }], 2);
  assert(s.pickups[0] === -27, "pickup " + s.pickups[0]);
  assert(CS.utils.formatTime(s.pickups[0]) === "11:33 PM (previous day)", CS.utils.formatTime(s.pickups[0]));
});
test("Explanation numbers add up to the pickup time", () => {
  const trip = plan.trips[0];
  const shift = small.shifts.find((s) => s.id === trip.shiftId);
  trip.passengerIds.forEach((id) => {
    const ex = CS.explanations.explain(trip, id, shift);
    assert(ex.requiredArrival - ex.remainingMin === ex.pickup, id);
    assert(ex.pickup === plan.assignments[id].pickup, "mismatch " + id);
  });
});
test("Explanation changes when the buffer changes", () => {
  const data2 = clone(small);
  data2.shifts[0].bufferMin = 25;
  const plan2 = CS.planner.generatePlan(data2, settings);
  const t1 = plan.trips.find((t) => t.shiftId === "S1");
  const t2 = plan2.trips.find((t) => t.id === t1.id);
  const id = t1.passengerIds[0];
  assert(plan2.assignments[id].pickup === plan.assignments[id].pickup - 15, "pickup did not move by 15 min");
});
test("Insufficient capacity: fewer cabs leaves employees unallocated with reasons", () => {
  const data3 = clone(small);
  data3.vehicles.forEach((v, i) => { if (i >= 4) v.available = false; });
  const plan3 = CS.planner.generatePlan(data3, settings);
  const cabReasons = plan3.unallocated.filter((u) => /Not enough cabs/.test(u.reason));
  assert(cabReasons.length > 0, "no capacity failures reported");
  plan3.trips.forEach((t) => assert(["V001", "V002", "V003", "V004"].includes(t.vehicleId), "used unavailable cab " + t.vehicleId));
});
test("Nearest Neighbour visits every stop once", () => {
  const stops = [{ lat: 23.0, lng: 72.5, employeeIds: ["a"] }, { lat: 23.05, lng: 72.52, employeeIds: ["b"] }, { lat: 23.02, lng: 72.51, employeeIds: ["c"] }];
  const ordered = CS.routing.nearestNeighbour(stops, { lat: 23.06, lng: 72.53 });
  assert(ordered.length === 3 && ordered[0].employeeIds[0] === "a" && ordered[1].employeeIds[0] === "c");
});
test("Analytics handles zero completed trips", () => {
  const a = CS.analytics.compute(small, plan, { trips: {} }, []);
  assert(a.onTimeRate === null, "on-time should be null");
  assert(a.allocationRate > 0 && a.allocationRate <= 100);
});

// ---------- simulation + detection ----------
context.CABSENSE_DATA = context.CABSENSE_DATA;
CS.state.resetDemo("small");
const demoTrip = CS.state.tripsForDriver("D001")[0];

test("Demo driver D001 has a trip", () => assert(demoTrip, "no trip for D001"));

function simulate(tripId, minutes, change) {
  CS.state.regeneratePlan();
  CS.sim.startTrip(tripId);
  if (change) change();
  const settingsNow = CS.state.settings();
  const trip = CS.state.tripById(tripId);
  let created = [];
  for (let m = 0; m < minutes * 4; m++) {
    const sim = CS.state.fresh("sim");
    const rt = sim.trips[tripId];
    if (rt.status !== "active") break;
    // same steps as simulator tick, done directly with dt = 0.25 min
    const alerts = CS.state.fresh("alerts") || [];
    CS.sim.__advance(sim, trip, rt, 0.25, settingsNow);
    const after = sim.clock + 0.25;
    if (rt.status === "active") {
      const v = CS.detection.evaluate(trip, rt, after, settingsNow);
      const c = CS.detection.conditions(v, rt, after, settingsNow);
      created = created.concat(CS.detection.updateAlerts(alerts, trip, c, after, trip.passengerIds));
    }
    sim.clock = after;
    CS.state.save("alerts", alerts, true);
    CS.state.save("sim", sim, true);
  }
  return { sim: CS.state.fresh("sim"), alerts: CS.state.fresh("alerts"), created };
}

test("Normal journey completes on time with no alerts", () => {
  const r = simulate(demoTrip.id, 200);
  const rt = r.sim.trips[demoTrip.id];
  assert(rt.status === "completed", "status " + rt.status);
  assert(rt.onTime === true, "not on time");
  assert(r.alerts.length === 0, "alerts: " + r.alerts.map((a) => a.type).join(","));
  assert(Object.values(rt.pax).every((p) => p === "picked"), "not all picked");
});
test("Delayed cab raises one delay alert above the threshold", () => {
  const r = simulate(demoTrip.id, 200, () => CS.sim.setTraffic(demoTrip.id, true));
  const delays = r.alerts.filter((a) => a.type === "delay");
  assert(delays.length === 1, "delay alerts: " + delays.length);
  assert(delays[0].peak > 5, "value " + delays[0].peak);
});
test("Route deviation raises a sustained deviation alert", () => {
  const r = simulate(demoTrip.id, 200, () => CS.sim.setDetour(demoTrip.id, true));
  const dev = r.alerts.filter((a) => a.type === "deviation");
  assert(dev.length === 1, "deviation alerts: " + dev.length);
  assert(dev[0].peak > 500, "value " + dev[0].peak);
});
test("Lost signal raises a missing location alert", () => {
  const r = simulate(demoTrip.id, 10, () => CS.sim.setSignal(demoTrip.id, true));
  assert(r.alerts.some((a) => a.type === "signal"), "no signal alert");
});

test("Deviation alert clears when the cab returns to the route (no duplicate)", () => {
  CS.state.regeneratePlan();
  CS.sim.startTrip(demoTrip.id);
  CS.sim.setDetour(demoTrip.id, true);
  const trip = CS.state.tripById(demoTrip.id), st = CS.state.settings();
  const step = (n) => { for (let m = 0; m < n; m++) {
    const sim = CS.state.fresh("sim"), rt = sim.trips[demoTrip.id], alerts = CS.state.fresh("alerts") || [];
    if (rt.status !== "active") break;
    CS.sim.__advance(sim, trip, rt, 0.25, st);
    const after = sim.clock + 0.25;
    if (rt.status === "active") CS.detection.updateAlerts(alerts, trip, CS.detection.conditions(CS.detection.evaluate(trip, rt, after, st), rt, after, st), after, trip.passengerIds);
    sim.clock = after; CS.state.save("alerts", alerts, true); CS.state.save("sim", sim, true);
  } };
  step(40);
  let dev = CS.state.fresh("alerts").filter((a) => a.type === "deviation");
  assert(dev.length === 1 && dev[0].conditionActive, "deviation not active");
  dev[0].status = "acknowledged";
  CS.state.save("alerts", CS.state.alerts(), true);
  CS.sim.setDetour(demoTrip.id, false);
  step(40);
  dev = CS.state.fresh("alerts").filter((a) => a.type === "deviation");
  assert(dev.length === 1, "duplicate deviation alerts: " + dev.length);
  assert(dev[0].conditionActive === false, "condition should be cleared");
  assert(dev[0].status === "acknowledged", "status changed unexpectedly");
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
