/*
  distance.js
  Geographic maths used by grouping, routing and route deviation detection.

  Haversine gives the STRAIGHT-LINE distance over the Earth's surface.
  It is not road distance. Roads are longer, so estimates multiply it by ROAD_FACTOR.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.distance = (function () {
  var EARTH_RADIUS_KM = 6371;
  var ROAD_FACTOR = 1.35;        // straight line x 1.35 is a common city road estimate
  var CITY_SPEED_KMH = 24;       // average Ahmedabad peak-hour cab speed used for estimates

  function toRadians(degrees) {
    return degrees * Math.PI / 180;
  }

  // Input: two {lat, lng} points. Output: kilometres, or NaN for invalid coordinates.
  function haversineKm(a, b) {
    if (!a || !b || !CS.utils.isValidCoord(a.lat, a.lng) || !CS.utils.isValidCoord(b.lat, b.lng)) return NaN;
    var dLat = toRadians(b.lat - a.lat);
    var dLng = toRadians(b.lng - a.lng);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
  }

  // Road estimate used when OSRM is not available. Clearly labelled as an estimate in the UI.
  function estimateLeg(a, b) {
    var km = haversineKm(a, b) * ROAD_FACTOR;
    return { km: km, minutes: (km / CITY_SPEED_KMH) * 60 };
  }

  /*
    Local flat projection (equirectangular).
    Degrees are not metres, so we convert each point to x/y metres around a reference point.
    Over a few kilometres this is accurate to well under 1%.
  */
  function project(point, origin) {
    var metresPerDegLat = 110540;
    var metresPerDegLng = 111320 * Math.cos(toRadians(origin.lat));
    return { x: (point.lng - origin.lng) * metresPerDegLng, y: (point.lat - origin.lat) * metresPerDegLat };
  }

  // Shortest distance (metres) from point p to segment a-b, all already in x/y metres.
  function pointToSegmentMetres(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var lengthSq = dx * dx + dy * dy;
    var t = lengthSq === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;
    t = Math.max(0, Math.min(1, t));
    var cx = a.x + t * dx, cy = a.y + t * dy;
    return Math.sqrt((p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy));
  }

  // Minimum distance (metres) from a vehicle position to any segment of its planned route.
  // route: array of [lat, lng] pairs.
  function distanceToRouteMetres(position, route) {
    if (!route || route.length === 0) return NaN;
    var origin = position;
    var p = project(position, origin);
    if (route.length === 1) return pointToSegmentMetres(p, project({ lat: route[0][0], lng: route[0][1] }, origin), project({ lat: route[0][0], lng: route[0][1] }, origin));
    var best = Infinity;
    for (var i = 0; i < route.length - 1; i++) {
      var a = project({ lat: route[i][0], lng: route[i][1] }, origin);
      var b = project({ lat: route[i + 1][0], lng: route[i + 1][1] }, origin);
      var d = pointToSegmentMetres(p, a, b);
      if (d < best) best = d;
    }
    return best;
  }

  // Length of a polyline in km (sum of haversine pieces).
  function polylineKm(route) {
    var total = 0;
    for (var i = 0; i < route.length - 1; i++) {
      total += haversineKm({ lat: route[i][0], lng: route[i][1] }, { lat: route[i + 1][0], lng: route[i + 1][1] });
    }
    return total;
  }

  // Point that lies `km` along the polyline. Also returns the segment index (used by the simulator).
  function pointAlong(route, km) {
    if (!route || route.length === 0) return null;
    if (km <= 0) return { lat: route[0][0], lng: route[0][1], segment: 0 };
    var travelled = 0;
    for (var i = 0; i < route.length - 1; i++) {
      var a = { lat: route[i][0], lng: route[i][1] };
      var b = { lat: route[i + 1][0], lng: route[i + 1][1] };
      var piece = haversineKm(a, b);
      if (travelled + piece >= km) {
        var t = piece === 0 ? 0 : (km - travelled) / piece;
        return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t, segment: i, bearing: Math.atan2(b.lng - a.lng, b.lat - a.lat) };
      }
      travelled += piece;
    }
    var last = route[route.length - 1];
    return { lat: last[0], lng: last[1], segment: route.length - 2 };
  }

  return {
    EARTH_RADIUS_KM: EARTH_RADIUS_KM, ROAD_FACTOR: ROAD_FACTOR, CITY_SPEED_KMH: CITY_SPEED_KMH,
    toRadians: toRadians, haversineKm: haversineKm, estimateLeg: estimateLeg, project: project,
    distanceToRouteMetres: distanceToRouteMetres, polylineKm: polylineKm, pointAlong: pointAlong
  };
})();
