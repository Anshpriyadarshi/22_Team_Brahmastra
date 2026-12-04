/*
  allocation.js
  Capacity-constrained greedy cab allocation.

  For each group (earliest shift first, biggest group first):
    1. Build the trip (stops, Nearest Neighbour order, estimated legs, schedule).
    2. Find vehicles that are available, have a driver, and are free during the trip window.
       The driver must also be free (one driver can drive only one trip at a time).
    3. Best fit: pick the SMALLEST free vehicle that can carry the whole group.
    4. If no free vehicle is big enough, use the largest free vehicle for the first part
       of the group and put the rest back in the queue as a new group (split).
    5. If no vehicle is free at all, the members become "unallocated" with a reason.

  This never puts more passengers in a cab than its capacity, never uses an unavailable
  cab, and never books a cab or driver for two overlapping trips.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.allocation = (function () {
  // Build trip geometry and schedule for a list of employees (vehicle not chosen yet).
  function buildTripDraft(members, shift, workplace, dwellMin) {
    // Nearest Neighbour gives the first order, 2-opt removes crossings.
    var stops = CS.routing.twoOpt(CS.routing.nearestNeighbour(CS.routing.buildStops(members), workplace), workplace);
    var route = CS.routing.estimateRoute(stops, workplace);
    var schedule = CS.scheduling.computeSchedule(shift, route.legs, dwellMin);
    return { stops: stops, route: route, schedule: schedule, window: CS.scheduling.tripWindow(schedule) };
  }

  function allocate(groups, data, options) {
    var shiftById = CS.utils.byId(data.shifts);
    var workplaceById = CS.utils.byId(data.workplaces);
    var employeeById = CS.utils.byId(data.employees);
    var driverById = CS.utils.byId(data.drivers);
    var dwellMin = options.dwellMin;

    var vehicleBusy = {}; // vehicleId -> [window, ...]
    var driverBusy = {};  // driverId  -> [window, ...]
    var trips = [];
    var unallocated = [];
    var conflicts = [];
    var tripCounter = {};

    var usable = data.vehicles.filter(function (v) {
      if (!v.available) return false;
      if (!v.driverId || !driverById[v.driverId]) {
        conflicts.push("Cab " + v.registration + " has no driver, so it was not used.");
        return false;
      }
      return v.capacity > 0;
    });

    // Detect drivers assigned to more than one cab. Only the first cab keeps that driver.
    var driverOwner = {};
    usable = usable.filter(function (v) {
      if (driverOwner[v.driverId]) {
        conflicts.push("Driver " + driverById[v.driverId].name + " is set on two cabs. Cab " + v.registration + " was not used.");
        return false;
      }
      driverOwner[v.driverId] = v.id;
      return true;
    });

    var queue = groups.map(function (g) { return { group: g, members: g.memberIds.map(function (id) { return employeeById[id]; }) }; });
    queue.sort(function (a, b) {
      var sa = shiftById[a.group.shiftId].start, sb = shiftById[b.group.shiftId].start;
      return (sa - sb) || (b.members.length - a.members.length) || (a.group.id < b.group.id ? -1 : 1);
    });

    function isFree(busyList, window) {
      return !(busyList || []).some(function (w) { return CS.scheduling.overlaps(w, window); });
    }

    while (queue.length) {
      var item = queue.shift();
      var shift = shiftById[item.group.shiftId];
      var workplace = workplaceById[item.group.workplaceId];
      var draft = buildTripDraft(item.members, shift, workplace, dwellMin);

      var free = usable.filter(function (v) {
        return isFree(vehicleBusy[v.id], draft.window) && isFree(driverBusy[v.driverId], draft.window);
      });

      if (free.length === 0) {
        var reason = usable.length === 0
          ? "Not enough cabs. No cab with a driver is available."
          : "Not enough cabs. All " + usable.length + " available cabs are on other trips between " +
            CS.utils.formatTime(draft.window.start) + " and " + CS.utils.formatTime(draft.window.end) + ".";
        item.members.forEach(function (m) { unallocated.push({ employeeId: m.id, reason: reason }); });
        continue;
      }

      // Best fit: smallest cab that takes everybody.
      var fits = free.filter(function (v) { return v.capacity >= item.members.length; });
      fits.sort(function (a, b) { return (a.capacity - b.capacity) || (a.id < b.id ? -1 : 1); });
      var vehicle = fits[0];
      var riders = item.members;

      if (!vehicle) {
        // Split: biggest free cab takes the first riders (the seed and its nearest neighbours).
        free.sort(function (a, b) { return (b.capacity - a.capacity) || (a.id < b.id ? -1 : 1); });
        vehicle = free[0];
        riders = item.members.slice(0, vehicle.capacity);
        var rest = item.members.slice(vehicle.capacity);
        queue.unshift({ group: Object.assign({}, item.group, { id: item.group.id + "b", memberIds: rest.map(function (m) { return m.id; }), splitFrom: item.group.id }), members: rest });
        draft = buildTripDraft(riders, shift, workplace, dwellMin);
      }

      (vehicleBusy[vehicle.id] = vehicleBusy[vehicle.id] || []).push(draft.window);
      (driverBusy[vehicle.driverId] = driverBusy[vehicle.driverId] || []).push(draft.window);
      tripCounter[shift.id] = (tripCounter[shift.id] || 0) + 1;

      trips.push({
        id: "T-" + shift.id + "-" + String(tripCounter[shift.id]).padStart(2, "0"),
        groupId: item.group.id,
        shiftId: shift.id,
        workplaceId: workplace.id,
        vehicleId: vehicle.id,
        driverId: vehicle.driverId,
        capacity: vehicle.capacity,
        passengerIds: riders.map(function (m) { return m.id; }),
        stops: draft.stops,
        routeSource: draft.route.source,
        legs: draft.route.legs,
        geometry: draft.route.geometry,
        schedule: draft.schedule,
        window: draft.window
      });
      draft.schedule.warnings.forEach(function (w) { conflicts.push(vehicle.registration + ": " + w); });
    }

    /*
      Fill free seats. Riders left out because cabs ran out may still fit in a trip
      of the SAME shift and workplace that has empty seats. We try the trip whose
      nearest stop is closest (max FILL_RADIUS_KM away). The trip is re-ordered and
      re-scheduled, and kept only if the cab and driver are still free at the new times.
    */
    var FILL_RADIUS_KM = 7;
    var stillOut = [];
    unallocated.forEach(function (entry) {
      var emp = employeeById[entry.employeeId];
      var options = trips.filter(function (t) {
        return t.shiftId === emp.shiftId && t.workplaceId === emp.workplaceId && t.passengerIds.length < t.capacity;
      }).map(function (t) {
        var d = Math.min.apply(null, t.stops.map(function (s) { return CS.distance.haversineKm(s, emp); }));
        return { trip: t, d: d };
      }).filter(function (o) { return o.d <= FILL_RADIUS_KM; }).sort(function (a, b) { return a.d - b.d; });

      for (var i = 0; i < options.length; i++) {
        var t = options[i].trip;
        var riders = t.passengerIds.map(function (id) { return employeeById[id]; }).concat([emp]);
        var draft = buildTripDraft(riders, shiftById[t.shiftId], workplaceById[t.workplaceId], dwellMin);
        var others = function (list) { return (list || []).filter(function (w) { return w !== t.window; }); };
        if (!isFree(others(vehicleBusy[t.vehicleId]), draft.window) || !isFree(others(driverBusy[t.driverId]), draft.window)) continue;
        if (draft.schedule.durationMin > CS.scheduling.MAX_RIDE_MIN) continue;
        // replace the old window with the new one
        vehicleBusy[t.vehicleId] = others(vehicleBusy[t.vehicleId]).concat([draft.window]);
        driverBusy[t.driverId] = others(driverBusy[t.driverId]).concat([draft.window]);
        t.passengerIds.push(emp.id);
        t.stops = draft.stops; t.legs = draft.route.legs; t.geometry = draft.route.geometry;
        t.schedule = draft.schedule; t.window = draft.window;
        t.filledSeats = (t.filledSeats || 0) + 1;
        return;
      }
      stillOut.push(entry);
    });

    return { trips: trips, unallocated: stillOut, conflicts: conflicts };
  }

  return { allocate: allocate, buildTripDraft: buildTripDraft };
})();
