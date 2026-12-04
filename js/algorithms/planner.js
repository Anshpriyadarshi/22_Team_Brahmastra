/*
  planner.js
  Runs the whole planning pipeline in order:

    read employees, shifts, vehicles
      -> group compatible employees     (grouping.js)
      -> allocate cabs                  (allocation.js)
      -> order pickups (Nearest Neighbour) and estimate legs (routing.js)
      -> backward pickup schedule       (scheduling.js)
      -> report unallocated employees and conflicts

  Road routes from OSRM are added afterwards by upgradeRoutes(), one trip at a time,
  and each upgraded trip gets a fresh schedule.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.planner = (function () {
  function generatePlan(data, settings) {
    var started = Date.now();
    var maxCapacity = 0;
    data.vehicles.forEach(function (v) { if (v.available && v.driverId) maxCapacity = Math.max(maxCapacity, v.capacity); });

    var grouping = CS.grouping.groupEmployees(data.employees, data.shifts, data.workplaces, {
      groupRadiusKm: settings.groupRadiusKm,
      maxGroupSize: Math.max(1, maxCapacity || 4)
    });
    var allocation = CS.allocation.allocate(grouping.groups, data, { dwellMin: settings.dwellMin });

    var assignments = {};
    allocation.trips.forEach(function (trip) {
      trip.stops.forEach(function (stop, index) {
        stop.employeeIds.forEach(function (empId) {
          assignments[empId] = { tripId: trip.id, vehicleId: trip.vehicleId, stopIndex: index, pickup: trip.schedule.pickups[index] };
        });
      });
    });

    return {
      generatedAt: Date.now(),
      computeMs: Date.now() - started,
      dataset: data.datasetName,
      groups: grouping.groups,
      trips: allocation.trips,
      assignments: assignments,
      unallocated: grouping.unallocated.concat(allocation.unallocated),
      notRequired: grouping.notRequired,
      conflicts: allocation.conflicts
    };
  }

  // Replace a trip's estimated legs with OSRM legs and recompute its schedule.
  function applyRoadRoute(plan, tripId, road, data, settings) {
    var trip = plan.trips.filter(function (t) { return t.id === tripId; })[0];
    if (!trip) return;
    var shift = CS.utils.byId(data.shifts)[trip.shiftId];
    trip.legs = road.legs;
    trip.geometry = road.geometry;
    trip.routeSource = "osrm";
    trip.schedule = CS.scheduling.computeSchedule(shift, road.legs, settings.dwellMin);
    trip.window = CS.scheduling.tripWindow(trip.schedule);
    trip.stops.forEach(function (stop, index) {
      stop.employeeIds.forEach(function (empId) {
        if (plan.assignments[empId]) plan.assignments[empId].pickup = trip.schedule.pickups[index];
      });
    });
  }

  /*
    Fetch road routes for the given trips, two at a time, to respect the public server.
    onProgress(done, total, ok) is called after each trip. Failures keep the estimate.
  */
  function upgradeRoutes(tripIds, getContext, onTripDone) {
    var queue = tripIds.slice();
    var running = 0, done = 0, total = queue.length;
    return new Promise(function (resolve) {
      if (!total) { resolve({ done: 0, failed: 0 }); return; }
      var failed = 0;
      function next() {
        if (!queue.length) { if (running === 0) resolve({ done: done, failed: failed }); return; }
        var tripId = queue.shift();
        var ctx = getContext(tripId);
        if (!ctx) { done++; next(); return; }
        running++;
        CS.routing.fetchRoadRoute(ctx.stops, ctx.workplace)
          .then(function (road) { onTripDone(tripId, road, null); })
          .catch(function (error) { failed++; onTripDone(tripId, null, error); })
          .then(function () { running--; done++; next(); });
      }
      next(); next();
    });
  }

  return { generatePlan: generatePlan, applyRoadRoute: applyRoadRoute, upgradeRoutes: upgradeRoutes };
})();
