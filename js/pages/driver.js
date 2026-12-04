/*
  driver.js
  Driver workspace: next stop first, large buttons, no decorative motion.
  Trips started here are "driver controlled": the cab waits at each stop until the
  driver marks every rider there as picked up or absent.
*/
(function () {
  var session = CS.dash.boot("driver");
  if (!session) return;
  var ui = CS.ui, u = CS.utils, $ = ui.$, esc = u.escape;
  var driverId = session.linkedId;

  function myTrips() {
    return CS.state.tripsForDriver(driverId).slice().sort(function (a, b) { return a.schedule.pickups[0] - b.schedule.pickups[0]; });
  }
  // Current trip: the one on the road, else the chosen one, else the first not finished.
  function currentTrip() {
    var trips = myTrips(), sim = CS.state.sim() || { trips: {} };
    var active = trips.filter(function (t) { return sim.trips[t.id] && sim.trips[t.id].status === "active"; })[0];
    if (active) return active;
    var chosen = CS.storage.getJSON("cs.driverTrip", "session");
    var pick = trips.filter(function (t) { return t.id === chosen; })[0];
    return pick || trips.filter(function (t) { return !sim.trips[t.id]; })[0] || trips[trips.length - 1] || null;
  }
  function ctx() {
    var trip = currentTrip();
    if (!trip) return null;
    var data = CS.state.data();
    return { trip: trip, vehicle: u.byId(data.vehicles)[trip.vehicleId], shift: u.byId(data.shifts)[trip.shiftId], workplace: u.byId(data.workplaces)[trip.workplaceId], emp: u.byId(data.employees), info: CS.dash.liveInfo(trip) };
  }
  function noTrip() {
    var vehicle = CS.state.data().vehicles.filter(function (v) { return v.driverId === driverId; })[0];
    return "<div class='notice warn'>" + (vehicle ? "No trip is planned for your cab " + esc(vehicle.registration) + " yet." : "You do not have a cab yet. Your transport manager assigns cabs in the Fleet section.") + "</div><p class='muted'>This page updates on its own when a trip is planned.</p>";
  }

  /*
    Only touch the DOM when the HTML really changed. Rebuilding buttons every second
    could replace a button between mouse down and mouse up, so the click was lost.
  */
  function setHTML(el, html) {
    if (el._csHTML !== html) { el.innerHTML = html; el._csHTML = html; }
  }

  function nextStopIndex(c) {
    var rt = c.info.rt;
    if (!rt) return 0;
    return Math.min(rt.nextStop, c.trip.stops.length);
  }

  function actionButtons(c) {
    var rt = c.info.rt;
    var waiting = rt ? Object.keys(rt.pax).filter(function (id) { return rt.pax[id] === "waiting"; }).length : 1;
    if (!rt) return "<button class='btn btn-lime' style='min-height:64px;font-size:var(--step-1)' data-drv='start'>" + ui.icon("play") + "Start trip</button>";
    if (rt.status === "completed") return "<div class='notice'>Trip complete at " + u.formatTime(rt.completedAt, false) + (rt.onTime ? ", on time." : ", after shift start.") + "</div>";
    return "<button class='btn' style='min-height:64px;font-size:var(--step-1)' data-drv='complete'" + (waiting ? " disabled" : "") + ">" + ui.icon("flag") + "Complete trip</button>" +
      (waiting ? "<p class='muted'>Mark every passenger as picked up or absent before you complete the trip.</p>" : "");
  }

  function bind(root) {
    root.onclick = function (e) {
      var b = e.target.closest("[data-drv], [data-mark], [data-choose]");
      if (!b) return;
      var c = ctx(); var r = { ok: true };
      if (b.hasAttribute("data-choose")) { CS.storage.setJSON("cs.driverTrip", b.getAttribute("data-choose"), "session"); refresh(true); return; }
      if (b.getAttribute("data-drv") === "start") {
        var running = myTrips().some(function (t) { var s = CS.state.sim(); return s.trips[t.id] && s.trips[t.id].status === "active"; });
        r = running ? { ok: false, message: "Finish your current trip first." } : CS.sim.startTrip(c.trip.id, { driverControlled: true });
        if (r.ok) ui.toast("Trip started. Drive safely. Mark riders only when the cab is stopped.");
      }
      if (b.getAttribute("data-drv") === "complete") {
        r = CS.sim.completeTrip(c.trip.id);
        if (r.ok) ui.toast("Trip complete.");
      }
      if (b.hasAttribute("data-mark")) {
        var parts = b.getAttribute("data-mark").split("|");
        r = CS.sim.markPassenger(c.trip.id, parts[0], parts[1]);
        if (r.ok) ui.toast(c.emp[parts[0]].name + (parts[1] === "picked" ? " picked up." : " marked absent."));
      }
      if (!r.ok) ui.toast(r.message, "warn");
      refresh(true);
    };
  }

  // ---------- Home ----------
  function renderHome() {
    var el = $("#view-home"), c = ctx();
    var head = "<h2 style='font-size:var(--step-2)'>Hello, " + esc(session.name.split(" ")[0]) + "</h2>";
    if (!c) { setHTML(el, head + noTrip()); return; }
    var i = nextStopIndex(c), rt = c.info.rt;
    var next = i < c.trip.stops.length ? c.trip.stops[i] : null;
    var nextNames = next ? next.employeeIds.map(function (id) { return esc(c.emp[id].name); }).join(", ") : "";
    setHTML(el, head + waitingNotice(c) +
      "<div class='panel dark'><p style='font-weight:800;opacity:.7'>" + (rt && rt.status === "completed" ? "Trip finished" : next ? "Next pickup, stop " + (i + 1) + " of " + c.trip.stops.length : "Drive to the workplace") + "</p>" +
      "<p class='next-stop'>" + (next ? esc(next.address.split(",")[0]) : esc(c.workplace.name)) + "</p>" +
      "<p style='font-size:var(--step-1);font-weight:700'>" + (next ? nextNames + " at " + u.formatTime(c.trip.schedule.pickups[i], false) : "Arrive by " + u.formatTime(c.trip.schedule.requiredArrival, false)) + "</p></div>" +
      "<dl class='kv panel'><div><dt>Cab</dt><dd>" + esc(c.vehicle.registration) + "</dd></div><div><dt>Shift</dt><dd>" + esc(c.shift.name) + "</dd></div><div><dt>Trip</dt><dd>" + c.trip.id + "</dd></div>" +
      "<div><dt>Passengers</dt><dd>" + c.trip.passengerIds.length + " of " + c.vehicle.capacity + " seats</dd></div><div><dt>Status</dt><dd>" + ui.statusChip(c.info.status) + "</dd></div><div><dt>First pickup</dt><dd>" + u.formatTime(c.trip.schedule.pickups[0], false) + "</dd></div></dl>" +
      actionButtons(c) +
      (myTrips().length > 1 ? "<div class='panel'><h3>Your trips today</h3><ul class='list'>" + myTrips().map(function (t) {
        var s = CS.state.sim().trips[t.id];
        return "<li class='" + (t.id === c.trip.id ? "live" : "") + "'><div class='row'><b>" + t.id + ", " + esc(u.byId(CS.state.data().shifts)[t.shiftId].name) + "</b>" + ui.statusChip(s ? s.status : "planned") + "</div><div class='row meta'><span>First pickup " + u.formatTime(t.schedule.pickups[0], false) + ", " + u.plural(t.passengerIds.length, "passenger") + "</span>" + (t.id !== c.trip.id && !s && !(rt && rt.status === "active") ? "<button class='btn btn-small btn-ghost' data-choose='" + t.id + "'>Show this trip</button>" : "") + "</div></li>";
      }).join("") + "</ul></div>" : ""));
    bind(el);
  }

  // A driver-started cab waits at a stop until its riders are marked. Say so, or it looks frozen.
  function waitingNotice(c) {
    var rt = c.info.rt;
    if (!rt || rt.status !== "active" || !rt.driverControlled || !rt.atStop || rt.nextStop >= c.trip.stops.length) return "";
    var stop = c.trip.stops[rt.nextStop];
    var waiting = stop.employeeIds.filter(function (id) { return rt.pax[id] === "waiting"; });
    if (!waiting.length) return "";
    return "<div class='notice warn' role='status'><b>Cab is stopped at stop " + (rt.nextStop + 1) + ".</b> Mark " +
      waiting.map(function (id) { return esc(c.emp[id].name); }).join(", ") + " as picked up or absent to drive on. " +
      "<a class='btn btn-small' href='#passengers' style='margin-left:6px'>Open passengers</a></div>";
  }

  // ---------- My trip ----------
  var mapObj = null;
  // Map only: called on every simulator tick so the cab glides along the route.
  function syncTripMap(c) {
    if (!mapObj) { var m = CS.maps.create($("#drvMap")); mapObj = { map: m, sync: CS.dash.mapSyncer(m) }; if (m) m._csInvalidate(); }
    if (!c) { mapObj.sync.sync({ trips: [] }); return; }
    var rt = c.info.rt;
    mapObj.sync.sync({ trips: [c.trip], selectedId: c.trip.id, follow: true, stopClass: function (s, i) { return rt && i < rt.nextStop ? "done" : ""; } });
  }
  function renderTrip() {
    var c = ctx();
    syncTripMap(c);
    if (!c) { setHTML($("#tripHead"), noTrip()); setHTML($("#tripBody"), ""); setHTML($("#tripActions"), ""); return; }
    var rt = c.info.rt;
    setHTML($("#tripHead"), "<div class='panel-head'><h2 style='font-size:var(--step-3)'>Trip " + c.trip.id + "</h2>" + ui.statusChip(c.info.status) + "</div>");
    var body = $("#tripBody");
    setHTML(body, waitingNotice(c) + "<div class='progress lime-bar' style='height:12px'><i style='width:" + Math.round(c.info.progress * 100) + "%'></i></div>" +
      "<dl class='kv panel'><div><dt>Distance</dt><dd>" + u.formatKm(c.trip.schedule.totalKm) + "</dd></div><div><dt>Trip time</dt><dd>" + c.trip.schedule.durationMin + " min</dd></div>" +
      "<div><dt>Driven</dt><dd>" + Math.round(c.info.progress * 100) + "%</dd></div><div><dt>Arrive at work</dt><dd>" + u.formatTime(c.info.status === "planned" ? c.trip.schedule.requiredArrival : c.info.eta, false) + "</dd></div>" +
      "<div><dt>Route</dt><dd>" + (c.trip.routeSource === "osrm" ? "Road route" : "Estimate") + "</dd></div></dl>" +
      "<div class='panel'><h3>Stops in order</h3><ol class='stop-list'>" + c.trip.stops.map(function (s, i) {
        var done = rt && i < rt.nextStop;
        return "<li class='" + (done ? "done " : "") + (rt && rt.status === "active" && i === rt.nextStop ? "next" : "") + "'><span class='sn'>" + (i + 1) + "</span><span><b>" + esc(s.address.split(",")[0]) + "</b><br><span class='muted'>" + s.employeeIds.map(function (id) { return esc(c.emp[id].name); }).join(", ") + ", " + u.formatTime(c.trip.schedule.pickups[i], false) + "</span></span><span></span></li>";
      }).join("") + "<li><span class='sn' style='border-radius:0;background:var(--text);color:var(--bg)'>W</span><span><b>" + esc(c.workplace.name) + "</b><br><span class='muted'>Arrive by " + u.formatTime(c.trip.schedule.requiredArrival, false) + "</span></span><span></span></li></ol></div>");
    // Buttons live in their own container so the per-tick progress update never replaces them.
    setHTML($("#tripActions"), actionButtons(c));
    bind($("#view-trip"));
  }

  // ---------- Passengers ----------
  function renderPassengers() {
    var el = $("#view-passengers"), c = ctx();
    if (!c) { setHTML(el, "<h2 style='font-size:var(--step-3)'>Passengers</h2>" + noTrip()); return; }
    var rt = c.info.rt;
    setHTML(el, "<h2 style='font-size:var(--step-3)'>Passengers</h2>" + (rt ? "" : "<div class='notice'>Start the trip to mark passengers.</div>") +
      c.trip.stops.map(function (s, i) {
        var reached = rt && rt.status === "active" && (i < rt.nextStop || (i === rt.nextStop && rt.atStop));
        return s.employeeIds.map(function (id) {
          var st = rt ? rt.pax[id] : "planned";
          var can = reached && st === "waiting";
          return "<div class='pax-card" + (rt && i === rt.nextStop ? " is-next" : "") + "'><div class='panel-head'><h3>" + esc(c.emp[id].name) + "</h3>" + ui.statusChip(st) + "</div>" +
            "<p>Stop " + (i + 1) + ", " + esc(s.address) + ", " + u.formatTime(c.trip.schedule.pickups[i], false) + "</p>" +
            (st === "waiting" || st === "planned" ? "<div class='big-actions'><button class='btn btn-lime' data-mark='" + id + "|picked'" + (can ? "" : " disabled") + ">" + ui.icon("check") + "Picked up</button><button class='btn btn-ghost' data-mark='" + id + "|absent'" + (can ? "" : " disabled") + ">" + ui.icon("x") + "Absent</button></div>" +
              (rt && !can ? "<p class='muted'>Available when the cab reaches this stop.</p>" : "") : "") + "</div>";
        }).join("");
      }).join(""));
    bind(el);
  }

  // ---------- Profile ----------
  function renderProfile() {
    var el = $("#view-profile");
    var data = CS.state.data();
    var d = u.byId(data.drivers)[driverId];
    var v = data.vehicles.filter(function (x) { return x.driverId === driverId; })[0];
    el.innerHTML = "<h2 style='font-size:var(--step-3)'>Profile</h2><dl class='kv panel'><div><dt>Name</dt><dd>" + esc(d ? d.name : session.name) + "</dd></div><div><dt>Driver ID</dt><dd>" + esc(driverId || "Not linked") + "</dd></div>" +
      "<div><dt>Licence</dt><dd>" + esc(d ? d.licence : "--") + "</dd></div><div><dt>Cab</dt><dd>" + (v ? esc(v.registration) + ", " + esc(v.type) + ", " + v.capacity + " seats" : "None") + "</dd></div>" +
      "<div><dt>Trips today</dt><dd>" + myTrips().length + "</dd></div></dl>" +
      "<p class='notice'>Do not use this app while the cab is moving. Mark riders only when stopped.</p>" +
      "<div class='toolbar'><button class='btn btn-ghost' type='button' data-theme-toggle>Change theme</button><button class='btn' type='button' data-logout>Log out</button></div>";
    el.querySelector("[data-logout]").addEventListener("click", CS.auth.logout);
    el.querySelector("[data-theme-toggle]").addEventListener("click", CS.theme.toggle);
  }

  var renderers = { home: renderHome, trip: renderTrip, passengers: renderPassengers, profile: renderProfile };
  var router = CS.dash.router(Object.keys(renderers), function (name) {
    renderers[name]();
    // Leaflet must re-measure a map that was hidden while another tab was open.
    if (name === "trip" && mapObj && mapObj.map) mapObj.map._csInvalidate();
  });
  var last = 0, lastKey = "";
  function refresh(force) {
    CS.dash.updateClock(CS.state.sim());
    var name = router.current();
    if (name === "profile" && !force) return;
    var c = ctx(), rt = c && c.info.rt;
    // Re-render buttons only when something the driver can act on changed (avoids losing focus).
    var key = c ? c.trip.id + "|" + (rt ? rt.status + rt.nextStop + rt.atStop + JSON.stringify(rt.pax) : "none") : "none";
    if (name === "trip") {
      // Text and buttons refresh about once a second; the map moves on every tick.
      if (force || key !== lastKey || Date.now() - last > 1000) { last = Date.now(); renderTrip(); }
      else syncTripMap(c);
    }
    else if (force || key !== lastKey || (name === "home" && Date.now() - last > 1000)) { last = Date.now(); renderers[name](); }
    lastKey = key;
  }
  CS.sim.onTick(function () { refresh(false); });
  CS.state.onChange(function (names) { refresh(names.indexOf("plan") !== -1 || names.indexOf("data") !== -1); });
  CS.theme.onChange(function () { refresh(true); });
  refresh(true);
})();
