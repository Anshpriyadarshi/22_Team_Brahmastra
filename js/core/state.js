/*
  state.js
  The ONE shared source of truth for all three dashboards.

  LocalStorage keys:
    cs.data      employees, drivers, vehicles, shifts, workplaces (the records)
    cs.plan      groups, trips, routes, schedules, assignments, unallocated
    cs.sim       simulation clock + live trip state (positions, passenger status, events)
    cs.alerts    alert list
    cs.settings  thresholds and preferences

  Every page reads and writes through these functions. When another tab changes a key,
  the browser fires a "storage" event; we refresh our cached copy and tell the page
  to re-render (subscribe). That is how the driver tab updates the manager tab.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.state = (function () {
  var KEYS = { data: "cs.data", plan: "cs.plan", sim: "cs.sim", alerts: "cs.alerts", settings: "cs.settings" };
  var DEFAULT_SETTINGS = {
    delayThresholdMin: 5,
    deviationThresholdM: 500,
    deviationSustainMin: 2,
    signalTimeoutMin: 3,
    dwellMin: 2,
    groupRadiusKm: 5,
    // Simulated minutes per real second. 1/3 means one simulated minute takes 3 real seconds.
    speed: 1 / 3
  };
  var SETTINGS_VERSION = 2; // version 2 changed the default speed from 1 to 1/3
  var cache = {};
  var listeners = [];

  function read(name) {
    if (!(name in cache)) cache[name] = CS.storage.getJSON(KEYS[name]);
    return cache[name];
  }
  function write(name, value, silent) {
    cache[name] = value;
    CS.storage.setJSON(KEYS[name], value);
    if (!silent) emit([name], true);
  }
  function emit(names, local) {
    listeners.forEach(function (fn) { try { fn(names, local); } catch (e) { console.error(e); } });
  }

  // Other tabs changed something: drop our cached copy and notify.
  if (typeof window !== "undefined") {
    window.addEventListener("storage", function (event) {
      var changed = [];
      Object.keys(KEYS).forEach(function (name) {
        if (event.key === KEYS[name] || event.key === null) { delete cache[name]; changed.push(name); }
      });
      if (changed.length) emit(changed, false);
    });
  }

  function emptySim() {
    return { clock: null, running: false, speed: settings().speed, trips: {}, events: [], leader: null, lastTick: null };
  }

  function settings() {
    var saved = read("settings") || {};
    return Object.assign({}, DEFAULT_SETTINGS, saved);
  }

  function loadDataset(name) {
    var source = window.CABSENSE_DATA && window.CABSENSE_DATA[name];
    if (!source) throw new Error("Demo data is missing. Check that data/dataset.js loads.");
    var data = CS.utils.clone(source);
    data.datasetName = name;
    return data;
  }

  // Makes sure data and a plan exist. Called by every dashboard on start.
  function ensure() {
    var data = read("data");
    if (!data || !data.employees || !data.vehicles) {
      data = loadDataset("small");
      write("data", data, true);
    }
    if (!read("plan")) write("plan", CS.planner.generatePlan(data, settings()), true);
    if (!read("sim")) write("sim", emptySim(), true);
    if (!read("alerts")) write("alerts", [], true);
    // Browsers that saved settings before version 2 still run at the old speed of 1. Move them
    // to the new default once. The SAME speed is written to the simulation clock, so cabs,
    // arrival estimates and alerts all follow it (there is only one clock).
    var saved = read("settings") || {};
    if (saved.version !== SETTINGS_VERSION) {
      write("settings", Object.assign({}, saved, { speed: DEFAULT_SETTINGS.speed, version: SETTINGS_VERSION }), true);
      var sim = read("sim");
      if (sim) { sim.speed = DEFAULT_SETTINGS.speed; write("sim", sim, true); }
    }
  }

  // Generates a fresh plan. A new plan replaces all trips, so the simulation is reset.
  function regeneratePlan() {
    var data = read("data");
    var plan = CS.planner.generatePlan(data, settings());
    write("plan", plan, true);
    write("sim", emptySim(), true);
    write("alerts", [], true);
    emit(["plan", "sim", "alerts"], true);
    return plan;
  }

  function resetDemo(datasetName) {
    write("data", loadDataset(datasetName || "small"), true);
    write("settings", Object.assign({}, read("settings") || {}, { speed: DEFAULT_SETTINGS.speed, version: SETTINGS_VERSION }), true);
    return regeneratePlan();
  }

  function hasActiveTrips() {
    var sim = read("sim");
    if (!sim) return false;
    return Object.keys(sim.trips).some(function (id) { return sim.trips[id].status === "active"; });
  }

  /*
    Change records safely. If a trip is running we block the change, because
    changing riders or cabs mid-trip would leave invalid assignments.
    After any change the plan is generated again so every dashboard stays consistent.
  */
  function updateData(mutator) {
    if (hasActiveTrips()) return { ok: false, message: "A trip is running. Pause and reset the simulation before you change records." };
    var data = CS.utils.clone(read("data"));
    var result = mutator(data);
    if (result && result.ok === false) return result;
    write("data", data, true);
    regeneratePlan();
    return { ok: true };
  }

  // ---------- lookups used by all dashboards ----------
  function tripById(id) {
    var plan = read("plan");
    if (!plan) return null;
    for (var i = 0; i < plan.trips.length; i++) if (plan.trips[i].id === id) return plan.trips[i];
    return null;
  }
  function tripsForDriver(driverId) {
    var plan = read("plan");
    return plan ? plan.trips.filter(function (t) { return t.driverId === driverId; }) : [];
  }
  function assignmentFor(employeeId) {
    var plan = read("plan");
    return plan && plan.assignments[employeeId] ? plan.assignments[employeeId] : null;
  }
  function unallocatedReason(employeeId) {
    var plan = read("plan");
    if (!plan) return null;
    for (var i = 0; i < plan.unallocated.length; i++) if (plan.unallocated[i].employeeId === employeeId) return plan.unallocated[i].reason;
    return null;
  }

  // Passenger status combines the plan and the live simulation.
  function passengerStatus(employeeId) {
    var a = assignmentFor(employeeId);
    if (!a) return "unassigned";
    var sim = read("sim");
    var rt = sim && sim.trips[a.tripId];
    if (!rt) return "scheduled";
    if (rt.pax && rt.pax[employeeId] === "picked") return rt.status === "completed" ? "arrived" : "on board";
    if (rt.pax && rt.pax[employeeId] === "absent") return "absent";
    return rt.status === "completed" ? "not picked up" : "waiting";
  }

  function onChange(fn) { listeners.push(fn); }

  /*
    The demo driver is whoever drives the demo employee's (E0001) cab in the current
    plan, so the employee, driver and manager demos always show the SAME trip.
    Falls back to D001 if E0001 has no cab.
  */
  function demoDriverId() {
    var a = assignmentFor("E0001");
    var trip = a && tripById(a.tripId);
    return trip ? trip.driverId : "D001";
  }

  return {
    KEYS: KEYS, DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    data: function () { return read("data"); },
    plan: function () { return read("plan"); },
    sim: function () { return read("sim"); },
    alerts: function () { return read("alerts") || []; },
    settings: settings,
    fresh: function (name) { delete cache[name]; return read(name); },
    save: write,
    emit: emit,
    ensure: ensure,
    emptySim: emptySim,
    regeneratePlan: regeneratePlan,
    resetDemo: resetDemo,
    updateData: updateData,
    hasActiveTrips: hasActiveTrips,
    tripById: tripById,
    tripsForDriver: tripsForDriver,
    assignmentFor: assignmentFor,
    unallocatedReason: unallocatedReason,
    passengerStatus: passengerStatus,
    onChange: onChange,
    demoDriverId: demoDriverId,
    saveSettings: function (patch) { write("settings", Object.assign({}, settings(), patch)); }
  };
})();
