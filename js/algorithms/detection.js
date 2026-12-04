/*
  detection.js
  Watches every active trip and decides if something is wrong.
  The simulator only changes INPUTS (speed, position, missing updates).
  This file independently calculates the numbers and raises alerts.

  Four checks:
    delay      next pickup estimate minus planned pickup time  > delay threshold (default 5 min)
    deviation  distance from cab to its planned route line     > deviation threshold (default 500 m)
               for at least the sustain time (default 2 min) so a single bad point does not alert
    late       estimated workplace arrival later than the shift start
    signal     no location update for longer than the timeout (default 3 min)
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.detection = (function () {
  var TYPES = {
    delay: "Cab delay",
    deviation: "Route deviation",
    late: "Possible late arrival",
    signal: "Missing location update"
  };

  /*
    Estimated time at the next stop and at the workplace, if the cab drives at
    planned speed from now on. Returns { nextStop, nextEta, arrivalEta }.
  */
  function estimateTimes(trip, rt, clock) {
    var s = trip.schedule;
    var n = trip.stops.length;
    var t = clock;
    var j = rt.nextStop; // next stop to reach (n means the workplace)
    var nextEta = null;

    if (rt.atStop && j < n) {
      nextEta = rt.arrivedAt;
      var depart = rt.departAt !== null && rt.departAt !== undefined ? rt.departAt : Math.max(clock, s.pickups[j]) + s.dwellMin;
      t = Math.max(t, depart) + trip.legs[j].minutes;
      j = j + 1;
    } else if (j > 0) {
      var legIndex = j - 1;
      var legKm = rt.stopKm[j] - rt.stopKm[legIndex];
      var remainingFraction = legKm > 0 ? Math.max(0, (rt.stopKm[j] - rt.progressKm) / legKm) : 0;
      t = t + remainingFraction * trip.legs[legIndex].minutes;
    }

    for (var k = j; k < n; k++) {
      if (nextEta === null) nextEta = t;
      t = Math.max(t, s.pickups[k]) + s.dwellMin + trip.legs[k].minutes;
    }
    return { nextStop: rt.nextStop, nextEta: nextEta, arrivalEta: t };
  }

  // Calculates all condition values for one active trip.
  function evaluate(trip, rt, clock, settings) {
    var s = trip.schedule;
    var est = estimateTimes(trip, rt, clock);
    var plannedNext = rt.nextStop < trip.stops.length ? s.pickups[rt.nextStop] : s.requiredArrival;
    var delayNext = rt.atStop ? 0 : (rt.nextStop < trip.stops.length ? est.nextEta - plannedNext : est.arrivalEta - s.requiredArrival);
    if (rt.atStop && rt.nextStop < trip.stops.length) delayNext = rt.arrivedAt - s.pickups[rt.nextStop];
    var delayMin = Math.max(delayNext, est.arrivalEta - s.requiredArrival);

    var deviationM = CS.distance.distanceToRouteMetres(rt.reportedPos || rt.pos, trip.geometry);
    var gapMin = clock - rt.lastUpdate;

    return {
      estimates: est,
      delayMin: Math.round(delayMin * 10) / 10,
      lateMin: Math.round((est.arrivalEta - s.shiftStart) * 10) / 10,
      deviationM: Math.round(deviationM),
      gapMin: Math.round(gapMin * 10) / 10
    };
  }

  // Applies the thresholds. rt.deviationSince tracks how long the cab has been too far away.
  function conditions(values, rt, clock, settings) {
    var far = values.deviationM > settings.deviationThresholdM;
    if (far && rt.deviationSince === null) rt.deviationSince = clock;
    if (!far) rt.deviationSince = null;
    var sustained = far && clock - rt.deviationSince >= settings.deviationSustainMin;
    return {
      delay: values.delayMin > settings.delayThresholdMin ? values.delayMin : null,
      deviation: sustained ? values.deviationM : null,
      late: values.lateMin > 0 ? values.lateMin : null,
      signal: values.gapMin > settings.signalTimeoutMin ? values.gapMin : null
    };
  }

  function severityFor(type, value) {
    if (type === "late") return "critical";
    if (type === "delay") return value >= 15 ? "critical" : "warning";
    if (type === "deviation") return value >= 1000 ? "critical" : "warning";
    return "warning";
  }

  function describe(type, value) {
    if (type === "delay") return Math.round(value) + " minutes late";
    if (type === "late") return "May reach work " + Math.round(value) + " min after shift start";
    if (type === "deviation") return "Cab is off route by " + CS.utils.formatKm(value / 1000);
    return "No location for " + Math.round(value) + " min";
  }

  /*
    Creates or updates alerts. Only ONE open alert per trip and type, so an ongoing
    incident does not create duplicates. An acknowledged alert stays acknowledged
    but keeps conditionActive = true while the problem continues.
  */
  function updateAlerts(alerts, trip, conds, clock, affectedIds) {
    var created = [];
    Object.keys(TYPES).forEach(function (type) {
      var open = null;
      for (var i = 0; i < alerts.length; i++) {
        if (alerts[i].tripId === trip.id && alerts[i].type === type && alerts[i].status !== "resolved") { open = alerts[i]; break; }
      }
      var value = conds[type];
      if (value !== null && value !== undefined) {
        if (open) {
          open.value = value;
          open.severity = severityFor(type, Math.max(value, open.peak || 0));
          open.peak = Math.max(open.peak || 0, value);
          open.conditionActive = true;
          open.message = describe(type, value);
          open.lastSeen = clock;
        } else {
          var alert = {
            id: "A-" + String(alerts.length + 1).padStart(4, "0") + "-" + Math.random().toString(36).slice(2, 5),
            vehicleId: trip.vehicleId,
            tripId: trip.id,
            type: type,
            title: TYPES[type],
            severity: severityFor(type, value),
            detectedAt: clock,
            detectedReal: Date.now(),
            value: value,
            peak: value,
            message: describe(type, value),
            affectedEmployees: affectedIds.slice(),
            status: "active",
            conditionActive: true,
            lastSeen: clock
          };
          alerts.push(alert);
          created.push(alert);
        }
      } else if (open && open.conditionActive) {
        open.conditionActive = false;
        open.clearedAt = clock;
      }
    });
    return created;
  }

  // When a trip ends, any open condition is no longer happening.
  function clearTripConditions(alerts, tripId, clock) {
    alerts.forEach(function (a) {
      if (a.tripId === tripId && a.status !== "resolved" && a.conditionActive) { a.conditionActive = false; a.clearedAt = clock; }
    });
  }

  return {
    TYPES: TYPES, estimateTimes: estimateTimes, evaluate: evaluate, conditions: conditions,
    updateAlerts: updateAlerts, clearTripConditions: clearTripConditions, describe: describe
  };
})();
