/*
  simulator.js
  Simulates the ENVIRONMENT (cab movement, GPS updates, traffic, detours).
  It does not decide alerts. After moving the cabs it hands the new positions
  to detection.js, which calculates delays and deviations on its own.

  Simulation clock
    sim.clock is in service minutes (same unit as the schedule).
    Every 500 ms of real time the clock moves forward by 0.5 x speed minutes.
    speed = simulated minutes per real second. The default is 1/3, so one simulated
    minute takes 3 real seconds. Movement, estimates and detection all use this one clock.

  One timer for all tabs
    Every dashboard tab runs the same small loop, but only the "leader" tab moves
    the clock. The leader writes a heartbeat into cs.sim. If the heartbeat is older
    than 2 seconds (tab closed), another tab takes over. This prevents two timers
    from moving the cabs twice.

  Trip runtime (sim.trips[tripId])
    status        "active" or "completed"
    progressKm    distance driven along the planned route line
    nextStop      index of the next stop (stops.length means the workplace)
    atStop        true while the cab waits at a stop
    pax           { employeeId: "waiting" | "picked" | "absent" }
    speedFactor   1 normal, below 1 slow traffic (delay scenario)
    detour        cab is pushed sideways away from the route (deviation scenario)
    signalLost    cab stops sending positions (missing update scenario)
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.sim = (function () {
  var TICK_MS = 500;
  var LEADER_TIMEOUT_MS = 2000;
  var DETOUR_MAX_M = 950;
  var tabId = CS.utils.uid("tab");
  var timer = null;
  var onTickCallbacks = [];

  // ---------- helpers ----------
  function stopKmList(trip) {
    // Find how far along the route line each stop is (walk forward, nearest vertex).
    var g = trip.geometry, cumulative = [0];
    for (var i = 1; i < g.length; i++) {
      cumulative.push(cumulative[i - 1] + CS.distance.haversineKm({ lat: g[i - 1][0], lng: g[i - 1][1] }, { lat: g[i][0], lng: g[i][1] }));
    }
    var result = [], from = 0;
    trip.stops.forEach(function (stop) {
      var best = from, bestD = Infinity;
      for (var v = from; v < g.length; v++) {
        var d = CS.distance.haversineKm(stop, { lat: g[v][0], lng: g[v][1] });
        if (d < bestD) { bestD = d; best = v; }
      }
      result.push(cumulative[best]);
      from = best;
    });
    result.push(cumulative[g.length - 1]); // workplace
    return result;
  }

  function log(sim, tripId, text, employeeIds, kind) {
    sim.events.push({ id: CS.utils.uid("ev"), tripId: tripId, text: text, at: sim.clock, real: Date.now(), employeeIds: employeeIds || [], kind: kind || "info" });
    if (sim.events.length > 300) sim.events.splice(0, sim.events.length - 300);
  }

  function shiftOf(trip) {
    return CS.utils.byId(CS.state.data().shifts)[trip.shiftId];
  }

  // ---------- commands (any tab may call these) ----------
  function startTrip(tripId, options) {
    options = options || {};
    var trip = CS.state.tripById(tripId);
    if (!trip) return { ok: false, message: "This trip no longer exists. Generate the plan again." };
    var sim = CS.state.fresh("sim");
    var existing = sim.trips[tripId];
    if (existing && existing.status === "active") return { ok: false, message: "This trip has already started." };
    if (existing && existing.status === "completed") return { ok: false, message: "This trip is complete. Reset the demo to run it again." };

    // If no other trip is on the road, move the clock to a minute before this trip's first
    // pickup. Otherwise an old clock (for example 1:35 PM from an earlier run) would make a
    // morning trip start hours late. With other trips running, the shared clock is kept.
    var othersActive = Object.keys(sim.trips).some(function (id) { return sim.trips[id].status === "active"; });
    if (sim.clock === null || (!othersActive && !options.keepClock)) sim.clock = trip.schedule.pickups[0] - 1;
    var stopKm = stopKmList(trip);
    var pax = {};
    trip.passengerIds.forEach(function (id) { pax[id] = "waiting"; });
    var first = { lat: trip.stops[0].lat, lng: trip.stops[0].lng };
    sim.trips[tripId] = {
      status: "active",
      startedAt: sim.clock,
      driverControlled: !!options.driverControlled,
      progressKm: 0,
      totalKm: stopKm[stopKm.length - 1],
      stopKm: stopKm,
      nextStop: 0,
      atStop: true,
      arrivedAt: sim.clock,
      departAt: null,
      pax: pax,
      speedFactor: 1,
      detour: { on: false, offsetM: 0 },
      signalLost: false,
      lastUpdate: sim.clock,
      pos: first,
      reportedPos: first,
      deviationSince: null,
      completedAt: null,
      onTime: null
    };
    var vehicle = CS.utils.byId(CS.state.data().vehicles)[trip.vehicleId];
    log(sim, tripId, "Cab " + vehicle.registration + " started the trip.", trip.passengerIds, "start");
    if (options.run !== false) sim.running = true;
    CS.state.save("sim", sim);
    return { ok: true };
  }

  function startShift(shiftId) {
    var plan = CS.state.plan();
    var trips = plan.trips.filter(function (t) { return t.shiftId === shiftId; });
    if (!trips.length) return { ok: false, message: "No trips are planned for this shift." };
    var sim = CS.state.fresh("sim");
    var earliest = Math.min.apply(null, trips.map(function (t) { return t.schedule.pickups[0]; }));
    var anyActive = Object.keys(sim.trips).some(function (id) { return sim.trips[id].status === "active"; });
    if (sim.clock === null || !anyActive) { sim.clock = earliest - 1; CS.state.save("sim", sim, true); }
    var started = 0;
    trips.forEach(function (t) {
      var rt = CS.state.fresh("sim").trips[t.id];
      if (!rt) { var r = startTrip(t.id, { run: false, keepClock: true }); if (r.ok) started++; }
    });
    sim = CS.state.fresh("sim");
    sim.running = true;
    CS.state.save("sim", sim);
    return { ok: true, message: started + " trips started." };
  }

  function setRunning(running) {
    var sim = CS.state.fresh("sim");
    if (sim.clock === null && running) return { ok: false, message: "Start a trip first." };
    sim.running = running;
    sim.lastTick = Date.now();
    CS.state.save("sim", sim);
    return { ok: true };
  }

  function setSpeed(speed) {
    var sim = CS.state.fresh("sim");
    sim.speed = speed;
    CS.state.save("sim", sim);
    CS.state.saveSettings({ speed: speed });
  }

  function modifyTrip(tripId, change, message) {
    var sim = CS.state.fresh("sim");
    var rt = sim.trips[tripId];
    if (!rt || rt.status !== "active") return { ok: false, message: "Start this trip first." };
    change(rt);
    if (message) log(sim, tripId, message, [], "sim");
    CS.state.save("sim", sim);
    return { ok: true };
  }

  // Scenario inputs. They change the environment only.
  function setTraffic(tripId, slow) {
    return modifyTrip(tripId, function (rt) { rt.speedFactor = slow ? 0.35 : 1; }, slow ? "Simulator: heavy traffic added." : "Simulator: traffic cleared.");
  }
  function setDetour(tripId, on) {
    return modifyTrip(tripId, function (rt) { rt.detour.on = on; }, on ? "Simulator: cab sent on a wrong road." : "Simulator: cab sent back to the planned road.");
  }
  function setSignal(tripId, lost) {
    return modifyTrip(tripId, function (rt) { rt.signalLost = lost; }, lost ? "Simulator: location updates stopped." : "Simulator: location updates restored.");
  }

  // Driver marks a passenger. Only allowed when the cab is at (or past) that passenger's stop.
  function markPassenger(tripId, employeeId, status) {
    var trip = CS.state.tripById(tripId);
    var sim = CS.state.fresh("sim");
    var rt = sim.trips[tripId];
    if (!trip || !rt) return { ok: false, message: "Start the trip first." };
    if (rt.status !== "active") return { ok: false, message: "This trip is not active." };
    if (!(employeeId in rt.pax)) return { ok: false, message: "This passenger is not on this trip." };
    if (rt.pax[employeeId] !== "waiting") return { ok: false, message: "This passenger is already marked." };
    var stopIndex = -1;
    trip.stops.forEach(function (s, i) { if (s.employeeIds.indexOf(employeeId) !== -1) stopIndex = i; });
    if (stopIndex > rt.nextStop || (stopIndex === rt.nextStop && !rt.atStop)) return { ok: false, message: "The cab has not reached this stop yet." };
    rt.pax[employeeId] = status;
    var emp = CS.utils.byId(CS.state.data().employees)[employeeId];
    log(sim, tripId, emp.name + (status === "picked" ? " was picked up." : " was marked absent."), [employeeId], status === "picked" ? "pickup" : "absent");
    CS.state.save("sim", sim);
    return { ok: true };
  }

  // Finish now: the cab is moved to the workplace at its calculated arrival estimate.
  function completeTrip(tripId) {
    var trip = CS.state.tripById(tripId);
    var sim = CS.state.fresh("sim");
    var rt = sim.trips[tripId];
    if (!trip || !rt || rt.status !== "active") return { ok: false, message: "This trip is not active." };
    var est = CS.detection.estimateTimes(trip, rt, sim.clock);
    Object.keys(rt.pax).forEach(function (id) { if (rt.pax[id] === "waiting") rt.pax[id] = "picked"; });
    finish(sim, trip, rt, Math.max(sim.clock, est.arrivalEta), true);
    var alerts = CS.state.fresh("alerts") || [];
    CS.detection.clearTripConditions(alerts, tripId, sim.clock);
    CS.state.save("alerts", alerts, true);
    CS.state.save("sim", sim);
    return { ok: true };
  }

  function finish(sim, trip, rt, arrivalTime, fastForward) {
    var shift = shiftOf(trip);
    var wp = CS.utils.byId(CS.state.data().workplaces)[trip.workplaceId];
    rt.status = "completed";
    rt.progressKm = rt.totalKm;
    rt.nextStop = trip.stops.length;
    rt.atStop = false;
    rt.pos = rt.reportedPos = { lat: wp.lat, lng: wp.lng };
    rt.completedAt = arrivalTime;
    rt.onTime = arrivalTime <= shift.start;
    log(sim, trip.id, "Trip complete. Arrived at " + wp.name + " at " + CS.utils.formatTime(arrivalTime) + (rt.onTime ? ", on time." : ", after shift start.") + (fastForward ? " (Finished early by the simulator.)" : ""), trip.passengerIds, "complete");
  }

  // ---------- the movement step (leader tab only) ----------
  function advanceTrip(sim, trip, rt, dt, settings) {
    var n = trip.stops.length;
    var remaining = dt;
    var guard = 0;
    while (remaining > 1e-6 && rt.status === "active" && guard++ < 50) {
      if (rt.atStop && rt.nextStop < n) {
        var k = rt.nextStop;
        var stopPax = trip.stops[k].employeeIds;
        var allMarked = stopPax.every(function (id) { return rt.pax[id] !== "waiting"; });
        if (rt.departAt === null) {
          // Driver-controlled trips wait for the driver to mark the passengers.
          // Simulated trips board automatically after the planned waiting time.
          if (!rt.driverControlled || allMarked) rt.departAt = Math.max(rt.arrivedAt, trip.schedule.pickups[k]) + settings.dwellMin;
        }
        if (rt.departAt === null || sim.clock + (dt - remaining) < rt.departAt) {
          var wait = rt.departAt === null ? remaining : Math.min(remaining, rt.departAt - (sim.clock + (dt - remaining)));
          remaining -= Math.max(wait, 0);
          if (rt.departAt === null) break;
          continue;
        }
        // Leave the stop. Waiting passengers board automatically (simulated boarding).
        stopPax.forEach(function (id) {
          if (rt.pax[id] === "waiting") {
            rt.pax[id] = "picked";
            var emp = CS.utils.byId(CS.state.data().employees)[id];
            log(sim, trip.id, (emp ? emp.name : id) + " was picked up.", [id], "pickup");
          }
        });
        rt.atStop = false;
        rt.departAt = null;
        rt.nextStop = k + 1;
        continue;
      }

      // Drive along leg (nextStop - 1) -> nextStop.
      var j = rt.nextStop;
      var legIndex = j - 1;
      var legKm = rt.stopKm[j] - rt.stopKm[legIndex];
      var speed = legKm / Math.max(trip.legs[legIndex].minutes, 0.1); // km per simulated minute
      speed *= rt.speedFactor * (rt.detour.on ? 0.6 : 1);
      var toGo = rt.stopKm[j] - rt.progressKm;
      var canDrive = speed * remaining;
      if (canDrive >= toGo) {
        rt.progressKm = rt.stopKm[j];
        remaining -= speed > 0 ? toGo / speed : remaining;
        var arriveTime = sim.clock + (dt - remaining);
        if (j >= n) {
          finish(sim, trip, rt, arriveTime, false);
          break;
        }
        rt.atStop = true;
        rt.arrivedAt = arriveTime;
        rt.departAt = null;
        log(sim, trip.id, "Cab reached stop " + (j + 1) + ".", trip.stops[j].employeeIds, "arrive");
      } else {
        rt.progressKm += canDrive;
        remaining = 0;
      }
    }

    // True position on the route.
    var p = CS.distance.pointAlong(trip.geometry, rt.progressKm);
    if (p && rt.status === "active") {
      // Detour: push the cab sideways, growing up to DETOUR_MAX_M, and shrink back when cleared.
      var target = rt.detour.on ? DETOUR_MAX_M : 0;
      var step = 220 * dt; // metres per simulated minute
      rt.detour.offsetM = rt.detour.offsetM < target ? Math.min(target, rt.detour.offsetM + step) : Math.max(target, rt.detour.offsetM - step);
      var lat = p.lat, lng = p.lng;
      if (rt.detour.offsetM > 0) {
        var bearing = p.bearing || 0;
        var perp = bearing + Math.PI / 2; // 90 degrees to the right of travel
        lat += (rt.detour.offsetM * Math.cos(perp)) / 110540;
        lng += (rt.detour.offsetM * Math.sin(perp)) / (111320 * Math.cos(CS.distance.toRadians(lat)));
      }
      rt.pos = { lat: lat, lng: lng };
    }
    // GPS update: skipped while the signal is lost.
    if (!rt.signalLost && rt.status === "active") {
      rt.reportedPos = rt.pos;
      rt.lastUpdate = sim.clock + dt;
    }
  }

  function tick() {
    var sim = CS.state.fresh("sim");
    if (!sim) return;
    var now = Date.now();
    var leaderAlive = sim.leader && sim.leader.id !== tabId && now - sim.leader.ts < LEADER_TIMEOUT_MS;
    if (leaderAlive) { notify(sim, false); return; }

    sim.leader = { id: tabId, ts: now };
    if (sim.running && sim.clock !== null) {
      var realSec = sim.lastTick ? Math.min((now - sim.lastTick) / 1000, 2) : TICK_MS / 1000;
      var dt = realSec * (sim.speed || CS.state.DEFAULT_SETTINGS.speed);
      var plan = CS.state.plan();
      var settings = CS.state.settings();
      var alerts = CS.state.fresh("alerts") || [];
      var anyActive = false;

      plan.trips.forEach(function (trip) {
        var rt = sim.trips[trip.id];
        if (!rt || rt.status !== "active") return;
        anyActive = true;
        advanceTrip(sim, trip, rt, dt, settings);
        var clockAfter = sim.clock + dt;
        if (rt.status === "completed") { CS.detection.clearTripConditions(alerts, trip.id, clockAfter); return; }
        var values = CS.detection.evaluate(trip, rt, clockAfter, settings);
        rt.metrics = values;
        var conds = CS.detection.conditions(values, rt, clockAfter, settings);
        var affected = trip.passengerIds.filter(function (id) { return rt.pax[id] !== "absent"; });
        var created = CS.detection.updateAlerts(alerts, trip, conds, clockAfter, affected);
        created.forEach(function (a) { log(sim, trip.id, a.title + ": " + a.message + ".", a.affectedEmployees, "alert"); });
      });
      sim.clock += dt;
      if (!anyActive) sim.running = false; // nothing left to move
      CS.state.save("alerts", alerts, true);
    }
    sim.lastTick = now;
    CS.state.save("sim", sim, true);
    notify(sim, true);
  }

  function notify(sim, leader) {
    onTickCallbacks.forEach(function (fn) { try { fn(sim, leader); } catch (e) { console.error(e); } });
  }

  // Start the loop once per page. Calling it again does nothing (no duplicate timers).
  function boot() {
    if (timer) return;
    var sim = CS.state.fresh("sim");
    if (sim) { sim.lastTick = Date.now(); }
    timer = setInterval(tick, TICK_MS);
    window.addEventListener("beforeunload", function () {
      var s = CS.state.fresh("sim");
      if (s && s.leader && s.leader.id === tabId) { s.leader = null; CS.state.save("sim", s, true); }
    });
  }

  return {
    boot: boot, onTick: function (fn) { onTickCallbacks.push(fn); },
    startTrip: startTrip, startShift: startShift, setRunning: setRunning, setSpeed: setSpeed,
    setTraffic: setTraffic, setDetour: setDetour, setSignal: setSignal,
    markPassenger: markPassenger, completeTrip: completeTrip, stopKmList: stopKmList,
    __advance: advanceTrip // exposed for tests/run-tests.js only
  };
})();
