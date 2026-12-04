/*
  scheduling.js
  Backward pickup scheduling.

    Required arrival = Shift start - Arrival buffer
    Pickup time      = Required arrival - Remaining journey duration

  Remaining journey duration for the employee at stop k (stops are 0..n-1):
    = waiting time at this stop and every later stop  (dwell x (n - k))
    + travel time of every leg from stop k to the workplace

  We walk BACKWARDS from the workplace:
    time = required arrival
    for k = last stop down to 0:
        time = time - leg[k].minutes - dwell
        pickup[k] = time

  Times are "service minutes" (see utils.js). A negative pickup means the previous day,
  for example a 12:30 AM shift with a 50 minute ride gives a pickup of 11:40 PM the day before.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.scheduling = (function () {
  var MAX_RIDE_MIN = 90; // longer first-passenger rides are flagged as a conflict

  function computeSchedule(shift, legs, dwellMin) {
    var requiredArrival = shift.start - shift.bufferMin;
    var stopCount = legs.length; // one leg leaves every stop (the last leg goes to the workplace)
    var pickups = new Array(stopCount);
    var time = requiredArrival;
    for (var k = stopCount - 1; k >= 0; k--) {
      time = time - legs[k].minutes - dwellMin;
      pickups[k] = time;
    }
    var totalTravel = legs.reduce(function (sum, leg) { return sum + leg.minutes; }, 0);
    var totalKm = legs.reduce(function (sum, leg) { return sum + leg.km; }, 0);
    var warnings = [];
    var firstRide = requiredArrival - pickups[0];
    if (firstRide > MAX_RIDE_MIN) warnings.push("Long ride: the first passenger rides " + firstRide + " min (limit " + MAX_RIDE_MIN + " min).");

    return {
      shiftStart: shift.start,
      bufferMin: shift.bufferMin,
      requiredArrival: requiredArrival,
      dwellMin: dwellMin,
      pickups: pickups,
      totalTravelMin: totalTravel,
      totalKm: Math.round(totalKm * 100) / 100,
      durationMin: requiredArrival - pickups[0],
      warnings: warnings
    };
  }

  // Window when the vehicle and driver are busy: 20 min to reach the first stop,
  // 30 min after arrival to return. Used to stop double booking.
  function tripWindow(schedule) {
    return { start: schedule.pickups[0] - 20, end: schedule.requiredArrival + 30 };
  }

  function overlaps(a, b) {
    return a.start < b.end && b.start < a.end;
  }

  return { computeSchedule: computeSchedule, tripWindow: tripWindow, overlaps: overlaps, MAX_RIDE_MIN: MAX_RIDE_MIN };
})();
