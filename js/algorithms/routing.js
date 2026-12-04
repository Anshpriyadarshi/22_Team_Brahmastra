/*
  routing.js
  1. Builds pickup stops (employees at the same point share one stop).
  2. Orders stops with the Nearest Neighbour heuristic.
  3. Gets travel distance and time for each leg:
       - Estimate: Haversine x road factor at average city speed (instant, always works).
       - OSRM: real road route from the public OSRM demo server (cached, optional).

  Route start: the stop FARTHEST from the workplace. Nearest Neighbour then always
  drives to the closest unvisited stop, and the route ends at the workplace.
  This is a practical heuristic. It is not guaranteed to be the shortest possible route.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.routing = (function () {
  var OSRM_URL = "https://router.project-osrm.org/route/v1/driving/";
  var CACHE_KEY = "cs.routeCache";
  var TIMEOUT_MS = 8000;

  // Merge employees with identical coordinates into one stop.
  function buildStops(members) {
    var stops = [];
    var byKey = {};
    members.forEach(function (emp) {
      var key = emp.lat.toFixed(5) + "," + emp.lng.toFixed(5);
      if (!byKey[key]) {
        byKey[key] = { lat: emp.lat, lng: emp.lng, address: emp.address, employeeIds: [] };
        stops.push(byKey[key]);
      }
      byKey[key].employeeIds.push(emp.id);
    });
    return stops;
  }

  // Nearest Neighbour ordering. Input: stops, workplace. Output: new ordered array.
  function nearestNeighbour(stops, workplace) {
    if (stops.length <= 1) return stops.slice();
    var remaining = stops.slice();
    // Start at the stop farthest from the workplace.
    remaining.sort(function (a, b) { return CS.distance.haversineKm(b, workplace) - CS.distance.haversineKm(a, workplace); });
    var ordered = [remaining.shift()];
    while (remaining.length) {
      var current = ordered[ordered.length - 1];
      var bestIndex = 0, bestDistance = Infinity;
      for (var i = 0; i < remaining.length; i++) {
        var d = CS.distance.haversineKm(current, remaining[i]);
        if (d < bestDistance) { bestDistance = d; bestIndex = i; }
      }
      ordered.push(remaining.splice(bestIndex, 1)[0]);
    }
    return ordered;
  }

  /*
    2-opt improvement (optional step after Nearest Neighbour).
    The route is stop0 -> ... -> stopN -> workplace. The first stop and the workplace stay fixed.
    Try reversing every middle section; keep a reversal if the total straight-line length
    gets shorter. Repeat until no reversal helps. This removes crossings such as a cab
    driving past the workplace and coming back.
  */
  function twoOpt(ordered, workplace) {
    var route = ordered.slice();
    if (route.length < 3) return route;
    var length = function (r) {
      var pts = r.concat([workplace]), total = 0;
      for (var i = 0; i < pts.length - 1; i++) total += CS.distance.haversineKm(pts[i], pts[i + 1]);
      return total;
    };
    var best = length(route), improved = true, rounds = 0;
    while (improved && rounds++ < 50) {
      improved = false;
      for (var i = 1; i < route.length - 1; i++) {
        for (var k = i + 1; k < route.length; k++) {
          var candidate = route.slice(0, i).concat(route.slice(i, k + 1).reverse(), route.slice(k + 1));
          var len = length(candidate);
          if (len < best - 1e-9) { route = candidate; best = len; improved = true; }
        }
      }
    }
    return route;
  }

  // Estimated legs: stop0 -> stop1 -> ... -> workplace. Minutes are whole numbers (min 1).
  function estimateRoute(orderedStops, workplace) {
    var points = orderedStops.concat([workplace]);
    var legs = [];
    for (var i = 0; i < points.length - 1; i++) {
      var leg = CS.distance.estimateLeg(points[i], points[i + 1]);
      legs.push({ km: Math.round(leg.km * 100) / 100, minutes: Math.max(1, Math.round(leg.minutes)) });
    }
    return {
      source: "estimate",
      legs: legs,
      geometry: points.map(function (p) { return [p.lat, p.lng]; })
    };
  }

  // ---------- OSRM (road routes) ----------
  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch (e) { return {}; }
  }
  function writeCache(cache) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* storage full: skip cache */ }
  }
  function cacheKey(points) {
    return points.map(function (p) { return p.lat.toFixed(4) + "," + p.lng.toFixed(4); }).join(";");
  }

  /*
    Requests one road route through all points.
    IMPORTANT: OSRM wants "longitude,latitude". Leaflet wants [latitude, longitude].
    Returns a Promise of { source: "osrm", legs, geometry } or rejects on failure.
  */
  function fetchRoadRoute(orderedStops, workplace) {
    var points = orderedStops.concat([workplace]);
    var key = cacheKey(points);
    var cache = readCache();
    if (cache[key]) return Promise.resolve(Object.assign({ cached: true }, cache[key]));

    var coords = points.map(function (p) { return p.lng.toFixed(5) + "," + p.lat.toFixed(5); }).join(";");
    var url = OSRM_URL + coords + "?overview=simplified&geometries=geojson&steps=false";
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, TIMEOUT_MS);

    return fetch(url, controller ? { signal: controller.signal } : {})
      .then(function (response) {
        if (!response.ok) throw new Error("Routing service returned " + response.status);
        return response.json();
      })
      .then(function (json) {
        clearTimeout(timer);
        if (!json || json.code !== "Ok" || !json.routes || !json.routes[0]) throw new Error("Invalid routing response");
        var route = json.routes[0];
        if (!route.legs || route.legs.length !== points.length - 1) throw new Error("Unexpected number of route legs");
        var result = {
          source: "osrm",
          legs: route.legs.map(function (leg) {
            return { km: Math.round(leg.distance / 10) / 100, minutes: Math.max(1, Math.round(leg.duration / 60)) };
          }),
          // GeoJSON is [lng, lat]. Swap to [lat, lng] for Leaflet.
          geometry: route.geometry.coordinates.map(function (c) { return [+c[1].toFixed(5), +c[0].toFixed(5)]; })
        };
        var fresh = readCache();
        fresh[key] = result;
        var keys = Object.keys(fresh);
        if (keys.length > 300) delete fresh[keys[0]]; // keep the cache small
        writeCache(fresh);
        return result;
      })
      .catch(function (error) { clearTimeout(timer); throw error; });
  }

  return {
    buildStops: buildStops,
    nearestNeighbour: nearestNeighbour,
    twoOpt: twoOpt,
    estimateRoute: estimateRoute,
    fetchRoadRoute: fetchRoadRoute
  };
})();
