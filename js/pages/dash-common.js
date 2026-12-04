/*
  dash-common.js
  Code shared by the three dashboards:
    - start-up (sign-in check, shared state, theme, simulation loop)
    - a tiny hash router for the tabs inside a dashboard
    - a map "syncer" that adds, keeps or removes route layers and MOVES existing
      cab markers instead of rebuilding the whole map on every tick
    - the "Why this pickup time?" block
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.dash = (function () {
  var ui = CS.ui, u = CS.utils;

  function boot(role) {
    var session = CS.auth.require(role);
    if (!session) return null;
    ui.hydrate();
    CS.theme.init();
    try { CS.state.ensure(); } catch (e) {
      document.body.innerHTML = '<div class="empty" style="margin:40px"><h3>Demo data could not load.</h3><p>Check that data/dataset.js exists, then reload the page.</p></div>';
      return null;
    }
    ui.$$("[data-logout]").forEach(function (b) { b.addEventListener("click", CS.auth.logout); });
    if (!CS.storage.available.local) ui.toast("Browser storage is blocked. Changes will be lost when you close this tab.", "warn");
    var params = new URLSearchParams(location.search);
    if (params.get("denied")) ui.toast("That workspace is for another role. You are logged in as " + session.role + ".", "warn");
    CS.sim.boot();
    // mobile side menu
    var side = ui.$("#side"), toggle = ui.$("#sideToggle");
    if (side && toggle) {
      toggle.addEventListener("click", function () {
        var open = side.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
      side.addEventListener("click", function (e) { if (e.target.closest("a")) { side.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); } });
    }
    return session;
  }

  // ---------- router ----------
  function router(views, onShow) {
    var current = null;
    function show(name) {
      if (views.indexOf(name) === -1) name = views[0];
      current = name;
      views.forEach(function (v) {
        var section = ui.$("#view-" + v);
        if (section) section.hidden = v !== name;
      });
      ui.$$("[data-nav]").forEach(function (a) {
        if (a.getAttribute("data-nav") === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
      var title = ui.$("#view-" + name) && ui.$("#view-" + name).getAttribute("data-title");
      if (title && ui.$("#viewTitle")) ui.$("#viewTitle").textContent = title;
      onShow(name);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", function () { show(location.hash.slice(1)); });
    show(location.hash.slice(1));
    return { current: function () { return current; }, show: show };
  }

  // ---------- clock ----------
  function updateClock(sim) {
    var t = ui.$("#clockTime"), s = ui.$("#clockState");
    if (!t) return;
    t.textContent = sim && sim.clock !== null ? u.formatTime(sim.clock) : "--";
    if (s) s.textContent = !sim || sim.clock === null ? "Not started" : sim.running ? "Running, " + CS.utils.speedLabel(sim.speed) : "Paused";
    var pp = ui.$("#playPause");
    if (pp) {
      var running = sim && sim.running;
      pp.innerHTML = ui.icon(running ? "pause" : "play") + "<span>" + (running ? "Pause" : "Resume") + "</span>";
      pp.disabled = !sim || sim.clock === null;
    }
  }

  /*
    Map syncer. Keeps one layer group per visible trip and one marker per cab.
    sync({ trips, selectedId, stopClass, privateNames }) is safe to call every tick:
    it only adds or removes what changed and moves cab markers with setLatLng.
  */
  // Route points from the start up to `km` along the line: the part the cab has already driven.
  function drivenPart(geometry, km) {
    var out = [geometry[0]], travelled = 0;
    for (var i = 1; i < geometry.length; i++) {
      var a = { lat: geometry[i - 1][0], lng: geometry[i - 1][1] }, b = { lat: geometry[i][0], lng: geometry[i][1] };
      var piece = CS.distance.haversineKm(a, b);
      if (travelled + piece >= km) {
        var t = piece ? (km - travelled) / piece : 0;
        out.push([a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t]);
        return out;
      }
      travelled += piece;
      out.push(geometry[i]);
    }
    return out;
  }

  /*
    Glide a marker to its new position instead of jumping. The simulator moves cabs
    every 500 ms, so each glide lasts about one tick. Uses requestAnimationFrame and
    only changes the marker position (no map rebuild).
  */
  var GLIDE_MS = 480;
  function glide(entry, target) {
    if (entry.anim) cancelAnimationFrame(entry.anim);
    var from = entry.marker.getLatLng();
    var dLat = target[0] - from.lat, dLng = target[1] - from.lng;
    // Big jumps (page was hidden, new trip) or reduced motion: move at once.
    if (CS.utils.prefersReducedMotion() || Math.abs(dLat) + Math.abs(dLng) > 0.02 || (dLat === 0 && dLng === 0)) {
      entry.marker.setLatLng(target);
      return;
    }
    var start = performance.now();
    function step(now) {
      var p = Math.min(1, (now - start) / GLIDE_MS);
      entry.marker.setLatLng([from.lat + dLat * p, from.lng + dLng * p]);
      entry.anim = p < 1 ? requestAnimationFrame(step) : null;
    }
    entry.anim = requestAnimationFrame(step);
  }

  function mapSyncer(map, onCabClick) {
    var layers = {};   // tripId -> { group, key }
    var cabs = {};     // tripId -> { marker, cls, anim, trail }
    var fitted = false;

    function sync(opts) {
      if (!map) return;
      var plan = CS.state.plan(), sim = CS.state.sim() || { trips: {} }, alerts = CS.state.alerts();
      var wanted = {};
      (opts.trips || []).forEach(function (trip) {
        var rt = sim.trips[trip.id];
        var selected = trip.id === opts.selectedId;
        var stopKey = opts.stopClass ? trip.stops.map(function (s, i) { return opts.stopClass(s, i, trip); }).join(",") : "";
        var key = trip.routeSource + "|" + selected + "|" + plan.generatedAt + "|" + trip.schedule.pickups[0] + "|" + stopKey + "|" + CS.theme.current();
        wanted[trip.id] = true;
        if (!layers[trip.id] || layers[trip.id].key !== key) {
          if (layers[trip.id]) map.removeLayer(layers[trip.id].group);
          layers[trip.id] = {
            key: key,
            group: CS.maps.drawTrip(map, trip, {
              selected: selected, privateNames: opts.privateNames,
              stops: opts.showStops ? opts.showStops(trip) : true,
              stopClass: opts.stopClass ? function (s, i) { return opts.stopClass(s, i, trip); } : null
            })
          };
        }
        // cab marker
        if (rt && (rt.status === "active" || rt.status === "completed")) {
          var pos = rt.reportedPos || rt.pos;
          var cls = CS.maps.cabState(rt, alerts, trip.id, selected) + (rt.status === "active" && !rt.signalLost ? " is-live" : "");
          var entry = cabs[trip.id];
          if (!entry) {
            var m = L.marker([pos.lat, pos.lng], { icon: CS.maps.cabIcon(cls), zIndexOffset: 1000, title: "Cab " + trip.vehicleId, keyboard: true });
            if (onCabClick) m.on("click", function () { onCabClick(trip.id); });
            m.addTo(map);
            entry = cabs[trip.id] = { marker: m, cls: cls, anim: null, trail: null };
          } else {
            glide(entry, [pos.lat, pos.lng]);
            if (entry.cls !== cls) { entry.marker.setIcon(CS.maps.cabIcon(cls)); entry.cls = cls; }
          }
          // Driven part of the route, drawn dark over the planned line (selected trip only).
          if (selected) {
            var done = drivenPart(trip.geometry, rt.progressKm);
            var trailColor = CS.theme.current() === "dark" ? "#EAEAEA" : "#111111"; // must contrast with the lime route
            if (!entry.trail) entry.trail = L.polyline(done, { color: trailColor, weight: 6, opacity: 0.9, interactive: false }).addTo(map);
            else { entry.trail.setLatLngs(done); entry.trail.setStyle({ color: trailColor }); }
            entry.trail.bringToFront(); // stay above the planned line after it is redrawn
          } else if (entry.trail) { map.removeLayer(entry.trail); entry.trail = null; }
          // Keep the followed cab on screen.
          if (opts.follow && selected && rt.status === "active") {
            // First time the trip is live: zoom in on the cab so its movement is easy to see.
            if (!entry.zoomed) { map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 15)); entry.zoomed = true; fitted = true; }
            else if (!map.getBounds().pad(-0.2).contains([pos.lat, pos.lng])) map.panTo([pos.lat, pos.lng], { animate: true });
          }
        } else if (cabs[trip.id]) { removeCab(trip.id); }
      });
      Object.keys(layers).forEach(function (id) { if (!wanted[id]) { map.removeLayer(layers[id].group); delete layers[id]; } });
      Object.keys(cabs).forEach(function (id) { if (!wanted[id]) removeCab(id); });

      if ((!fitted || opts.refit) && opts.trips && opts.trips.length) {
        var bounds = L.latLngBounds([]);
        opts.trips.forEach(function (t) { t.geometry.forEach(function (p) { bounds.extend(p); }); });
        if (bounds.isValid()) { map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 }); fitted = true; }
      }
    }
    function removeCab(id) {
      var e = cabs[id];
      if (e.anim) cancelAnimationFrame(e.anim);
      map.removeLayer(e.marker);
      if (e.trail) map.removeLayer(e.trail);
      delete cabs[id];
    }
    function reset() { fitted = false; }
    function cabLatLng(tripId) { return cabs[tripId] ? cabs[tripId].marker.getLatLng() : null; }
    return { sync: sync, reset: reset, cabLatLng: cabLatLng };
  }

  // ---------- "Why this pickup time?" ----------
  function explanationHTML(trip, employeeId) {
    var shift = u.byId(CS.state.data().shifts)[trip.shiftId];
    var ex = CS.explanations.explain(trip, employeeId, shift);
    if (!ex) return '<p class="muted">No explanation available.</p>';
    return '<div class="explain">' +
      '<p class="explain-sum"><span>' + u.formatTime(ex.shiftStart, false) + '</span><span class="op">minus</span><span>' + ex.bufferMin + ' min</span><span class="op">minus</span><span>' + ex.remainingMin + ' min</span><span class="op">is</span><span class="res">' + u.formatTime(ex.pickup) + '</span></p>' +
      '<p>' + u.escape(ex.sentence) + '</p>' +
      '<ol class="explain-steps">' + ex.steps.map(function (s) {
        return "<li><span>" + u.escape(s.label) + (s.note ? "<small>" + u.escape(s.note) + "</small>" : "") + "</span><b>" + u.escape(s.value) + "</b></li>";
      }).join("") + "</ol></div>";
  }

  // Live estimate for a trip (used by all dashboards).
  function liveInfo(trip) {
    var sim = CS.state.sim();
    var rt = sim && sim.trips[trip.id];
    if (!rt) return { status: "planned", progress: 0, eta: trip.schedule.requiredArrival, rt: null };
    if (rt.status === "completed") return { status: "completed", progress: 1, eta: rt.completedAt, rt: rt };
    var est = CS.detection.estimateTimes(trip, rt, sim.clock);
    return { status: "active", progress: rt.totalKm ? rt.progressKm / rt.totalKm : 0, eta: est.arrivalEta, nextEta: est.nextEta, rt: rt, metrics: rt.metrics };
  }

  return { boot: boot, router: router, updateClock: updateClock, mapSyncer: mapSyncer, explanationHTML: explanationHTML, liveInfo: liveInfo };
})();
