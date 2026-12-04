/*
  analytics.js
  Every number is calculated from shared state. Nothing is typed in by hand.
  A null result means "no data yet" (for example, zero completed trips).

    Allocation rate = assigned employees / employees who need transport x 100
    Seat occupancy  = assigned passengers / seats on planned trips x 100
    Fleet use       = cabs with at least one trip / available cabs x 100
    On-time rate    = completed trips that arrived by shift start / completed trips x 100
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.analytics = (function () {
  function compute(data, plan, sim, alerts) {
    var pct = CS.utils.percent;
    var needTransport = data.employees.filter(function (e) { return e.transportRequired; }).length;
    var trips = plan ? plan.trips : [];
    var assigned = plan ? Object.keys(plan.assignments).length : 0;
    var seats = trips.reduce(function (s, t) { return s + t.capacity; }, 0);
    var usedVehicles = {};
    trips.forEach(function (t) { usedVehicles[t.vehicleId] = true; });
    var availableVehicles = data.vehicles.filter(function (v) { return v.available; }).length;
    var totalKm = trips.reduce(function (s, t) { return s + t.schedule.totalKm; }, 0);
    var avgDuration = trips.length ? trips.reduce(function (s, t) { return s + t.schedule.durationMin; }, 0) / trips.length : null;

    var runtime = (sim && sim.trips) || {};
    var completed = [], active = [];
    Object.keys(runtime).forEach(function (id) {
      if (runtime[id].status === "completed") completed.push(runtime[id]);
      if (runtime[id].status === "active") active.push(id);
    });
    var onTime = completed.filter(function (r) { return r.onTime; }).length;

    alerts = alerts || [];
    var tripsWith = function (type) {
      var set = {};
      alerts.forEach(function (a) { if (a.type === type) set[a.tripId] = true; });
      return Object.keys(set).length;
    };

    var byShift = data.shifts.map(function (shift) {
      var shiftTrips = trips.filter(function (t) { return t.shiftId === shift.id; });
      var riders = shiftTrips.reduce(function (s, t) { return s + t.passengerIds.length; }, 0);
      var shiftSeats = shiftTrips.reduce(function (s, t) { return s + t.capacity; }, 0);
      return { name: shift.name, trips: shiftTrips.length, riders: riders, seats: shiftSeats };
    });

    return {
      totalEmployees: data.employees.length,
      needTransport: needTransport,
      assigned: assigned,
      unallocated: plan ? plan.unallocated.length : 0,
      allocationRate: pct(assigned, needTransport),
      seatOccupancy: pct(assigned, seats),
      seats: seats,
      fleetUse: pct(Object.keys(usedVehicles).length, availableVehicles),
      vehiclesRequired: Object.keys(usedVehicles).length,
      availableVehicles: availableVehicles,
      totalVehicles: data.vehicles.length,
      tripCount: trips.length,
      totalKm: Math.round(totalKm * 10) / 10,
      avgDurationMin: avgDuration === null ? null : Math.round(avgDuration),
      activeTrips: active.length,
      completedTrips: completed.length,
      onTimeRate: pct(onTime, completed.length),
      delayedTrips: tripsWith("delay"),
      deviations: tripsWith("deviation"),
      byShift: byShift
    };
  }

  /*
    Manual versus automated comparison with a reproducible baseline.
    "Manual" = what a desk often does by hand: take employees in ID order for each
    shift and workplace, fill cabs (same fleet capacities, largest first) and drive
    them in that order. Both plans use the SAME distance method (estimate legs).
  */
  function manualBaseline(data, settings) {
    var shiftById = CS.utils.byId(data.shifts);
    var workplaceById = CS.utils.byId(data.workplaces);
    var capacities = data.vehicles.filter(function (v) { return v.available && v.driverId; })
      .map(function (v) { return v.capacity; }).sort(function (a, b) { return b - a; });
    var partitions = {};
    data.employees.forEach(function (e) {
      if (!e.transportRequired || !CS.utils.isValidCoord(e.lat, e.lng) || !shiftById[e.shiftId] || !workplaceById[e.workplaceId]) return;
      var key = e.shiftId + "|" + e.workplaceId;
      (partitions[key] = partitions[key] || []).push(e);
    });
    var totalKm = 0, trips = 0, riders = 0;
    Object.keys(partitions).forEach(function (key) {
      var list = partitions[key].sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      var workplace = workplaceById[key.split("|")[1]];
      var cab = 0, index = 0;
      while (index < list.length && cab < capacities.length) {
        var chunk = list.slice(index, index + capacities[cab]);
        var route = CS.routing.estimateRoute(CS.routing.buildStops(chunk), workplace);
        totalKm += route.legs.reduce(function (s, l) { return s + l.km; }, 0);
        riders += chunk.length; trips++; index += chunk.length; cab++;
      }
    });
    return { totalKm: Math.round(totalKm * 10) / 10, trips: trips, riders: riders };
  }

  // Automated plan distance using ONLY estimates, so the comparison is fair even after OSRM upgrades.
  function automatedEstimateKm(plan, data) {
    var workplaceById = CS.utils.byId(data.workplaces);
    var total = 0;
    plan.trips.forEach(function (t) {
      var route = CS.routing.estimateRoute(t.stops, workplaceById[t.workplaceId]);
      total += route.legs.reduce(function (s, l) { return s + l.km; }, 0);
    });
    return Math.round(total * 10) / 10;
  }

  return { compute: compute, manualBaseline: manualBaseline, automatedEstimateKm: automatedEstimateKm };
})();
