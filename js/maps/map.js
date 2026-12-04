/*
  map.js
  Leaflet helpers used by all three dashboards.

  Tiles: standard OpenStreetMap tiles (tile.openstreetmap.org), with attribution.
  CSS tones the tile layer ONLY (grey in light mode, a soft inverted grey in dark mode)
  so roads stay readable and the attribution and our route colours are not filtered.
  If tiles fail to load, the routes, stops and cabs still draw on a plain background
  and a note says the map is simplified.

  Leaflet expects [latitude, longitude]. Our route geometry is stored that way already.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.maps = (function () {
  var AHMEDABAD = [23.04, 72.56];
  var TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  var ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  function available() { return typeof window.L !== "undefined"; }

  // Creates a map once. Returns null (and shows a message) if Leaflet did not load.
  function create(container, options) {
    options = options || {};
    if (!available()) {
      container.innerHTML = '<div class="map-fallback">Map library could not load. Trip data, schedules and alerts still work.</div>';
      return null;
    }
    var map = L.map(container, { zoomControl: true, attributionControl: true, preferCanvas: false }).setView(options.center || AHMEDABAD, options.zoom || 12);
    var errors = 0, loaded = 0, note = null;
    var tiles = L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
    function showNote(text) {
      if (!note) { note = document.createElement("div"); note.className = "map-note"; container.appendChild(note); }
      note.textContent = text;
    }
    tiles.on("tileerror", function () {
      errors++;
      if (errors > 6 && loaded === 0) showNote("Map tiles are not available. Showing a simplified view. Routes and cabs still work.");
    });
    tiles.on("tileload", function () {
      loaded++;
      if (note) { note.remove(); note = null; }
    });
    // Slow or blocked network: say so instead of showing an empty map.
    setTimeout(function () { if (loaded === 0) showNote("Map tiles are slow to load. Routes and cabs still work."); }, 6000);
    // Leaflet needs a size refresh when its container becomes visible.
    map._csInvalidate = function () { setTimeout(function () { map.invalidateSize(); }, 60); };
    return map;
  }

  // ---------- icons ----------
  // Original taxi marker: top view of a cab with a roof sign, inside a status ring.
  function cabIcon(state) {
    return L.divIcon({
      className: "cab-icon " + (state || ""),
      iconSize: [40, 40], iconAnchor: [20, 20],
      html: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="c-ring" cx="20" cy="20" r="18"/>' +
        '<rect class="c-body" x="12" y="7" width="16" height="26" rx="5"/>' +
        '<rect class="c-sign" x="16" y="16" width="8" height="5" rx="1"/>' +
        '<rect class="c-sign" x="14" y="10" width="12" height="3" rx="1" opacity=".55"/></svg>'
    });
  }
  function stopIcon(number, cls) {
    return L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: '<div class="stop-icon ' + (cls || "") + '">' + number + "</div>" });
  }
  function workIcon() { return L.divIcon({ className: "", iconSize: [24, 24], iconAnchor: [12, 12], html: '<div class="work-icon"></div>' }); }
  function pinIcon() { return L.divIcon({ className: "", iconSize: [10, 10], iconAnchor: [5, 5], html: '<div class="pin-icon"></div>' }); }

  function routeStyle(trip, selected) {
    var dark = CS.theme.current() === "dark";
    var isEstimate = trip.routeSource !== "osrm";
    return {
      color: selected ? "#DFFF00" : (dark ? "#EAEAEA" : "#111111"),
      weight: selected ? 6 : 3.5,
      opacity: selected ? 1 : 0.75,
      dashArray: isEstimate ? "8 7" : null // dashed = straight-line estimate, solid = road route
    };
  }

  /*
    Draws one trip (route line, numbered stops, workplace) into a layer group.
    Returns the group so callers can remove or restyle it later.
  */
  function drawTrip(map, trip, opts) {
    opts = opts || {};
    var group = L.layerGroup();
    var data = CS.state.data();
    var emp = CS.utils.byId(data.employees);
    var wp = CS.utils.byId(data.workplaces)[trip.workplaceId];
    var line = L.polyline(trip.geometry, routeStyle(trip, opts.selected));
    if (opts.selected) {
      // dark casing under the lime line keeps it readable on light tiles
      L.polyline(trip.geometry, { color: "#111", weight: 10, opacity: 0.85 }).addTo(group);
    }
    line.addTo(group);
    group._line = line;
    if (opts.stops !== false) {
      trip.stops.forEach(function (stop, i) {
        var names = stop.employeeIds.map(function (id) { return emp[id] ? emp[id].name : id; }).join(", ");
        var cls = (opts.stopClass && opts.stopClass(stop, i)) || "";
        L.marker([stop.lat, stop.lng], { icon: stopIcon(i + 1, cls), keyboard: true, title: "Stop " + (i + 1) })
          .bindPopup("<b>Stop " + (i + 1) + "</b><br>" + CS.utils.escape(opts.privateNames ? stop.employeeIds.length + " rider(s)" : names) + "<br>Pickup " + CS.utils.formatTime(trip.schedule.pickups[i]))
          .addTo(group);
      });
      L.marker([wp.lat, wp.lng], { icon: workIcon(), title: wp.name }).bindPopup("<b>" + CS.utils.escape(wp.name) + "</b><br>Arrive by " + CS.utils.formatTime(trip.schedule.requiredArrival)).addTo(group);
    }
    group.addTo(map);
    return group;
  }

  function cabState(rt, alerts, tripId, selected) {
    var cls = [];
    if (rt && rt.status === "completed") cls.push("is-done");
    (alerts || []).forEach(function (a) {
      if (a.tripId !== tripId || !a.conditionActive) return;
      if (a.type === "delay" || a.type === "late") cls.push("is-delay");
      if (a.type === "deviation") cls.push("is-off");
      if (a.type === "signal") cls.push("is-lost");
    });
    if (selected) cls.push("is-selected");
    return cls.join(" ");
  }

  return {
    AHMEDABAD: AHMEDABAD, available: available, create: create, cabIcon: cabIcon, stopIcon: stopIcon,
    workIcon: workIcon, pinIcon: pinIcon, drawTrip: drawTrip, routeStyle: routeStyle, cabState: cabState
  };
})();
