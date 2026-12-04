/*
  explanations.js
  Builds the "Why this pickup time?" explanation from the REAL schedule numbers.
  No AI service is used. The text is a template filled with calculated values,
  so it changes whenever the route, shift, travel time or buffer changes.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.explanations = (function () {
  var fmt = function (m) { return CS.utils.formatTime(m); };

  // trip: a planned trip. employeeId: the rider. shift: the trip's shift.
  function explain(trip, employeeId, shift) {
    var stopIndex = -1;
    for (var i = 0; i < trip.stops.length; i++) {
      if (trip.stops[i].employeeIds.indexOf(employeeId) !== -1) { stopIndex = i; break; }
    }
    if (stopIndex === -1) return null;

    var s = trip.schedule;
    var totalStops = trip.stops.length;
    var stopsAfter = totalStops - 1 - stopIndex;
    var travelMin = 0, travelKm = 0;
    for (var k = stopIndex; k < trip.legs.length; k++) { travelMin += trip.legs[k].minutes; travelKm += trip.legs[k].km; }
    var waitMin = s.dwellMin * (totalStops - stopIndex);
    var remainingMin = travelMin + waitMin;
    var pickup = s.pickups[stopIndex];

    var sourceText = trip.routeSource === "osrm" ? "road route from OSRM" : "estimated road distance (straight line x " + CS.distance.ROAD_FACTOR + ")";

    var steps = [
      { label: "Shift starts", value: fmt(s.shiftStart) },
      { label: "Arrive early by", value: s.bufferMin + " min" },
      { label: "Required arrival", value: fmt(s.requiredArrival), note: fmt(s.shiftStart) + " minus " + s.bufferMin + " min" },
      { label: "Travel to workplace", value: travelMin + " min", note: CS.utils.formatKm(travelKm) + " by " + sourceText },
      { label: "Waiting at stops", value: waitMin + " min", note: s.dwellMin + " min at your stop" + (stopsAfter ? " and at " + stopsAfter + " later stop" + (stopsAfter > 1 ? "s" : "") : "") },
      { label: "Your pickup", value: fmt(pickup), note: fmt(s.requiredArrival) + " minus " + remainingMin + " min" }
    ];

    var sentence = "Your shift starts at " + fmt(s.shiftStart) + " and you must arrive " + s.bufferMin +
      " min early, at " + fmt(s.requiredArrival) + ". You are stop " + (stopIndex + 1) + " of " + totalStops +
      ". After your pickup the cab has " + (stopsAfter === 0 ? "no more pickups" : stopsAfter + " more pickup" + (stopsAfter > 1 ? "s" : "")) +
      " and " + travelMin + " min of driving. With " + waitMin + " min of waiting, the remaining journey is " + remainingMin +
      " min. " + fmt(s.requiredArrival) + " minus " + remainingMin + " min is " + fmt(pickup) + ".";

    return {
      shiftStart: s.shiftStart,
      requiredArrival: s.requiredArrival,
      bufferMin: s.bufferMin,
      position: stopIndex + 1,
      totalStops: totalStops,
      stopsAfter: stopsAfter,
      travelMin: travelMin,
      waitMin: waitMin,
      remainingMin: remainingMin,
      pickup: pickup,
      routeSource: trip.routeSource,
      sentence: sentence,
      steps: steps
    };
  }

  return { explain: explain };
})();
