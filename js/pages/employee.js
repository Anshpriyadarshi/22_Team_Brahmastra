/*
  employee.js
  The rider's view. Shows ONLY this rider's trip, co-riders' first names and stop
  numbers (no addresses), and alerts that affect this rider.
*/
(function () {
  var session = CS.dash.boot("employee");
  if (!session) return;
  var ui = CS.ui, u = CS.utils, $ = ui.$, esc = u.escape;
  var meId = session.linkedId;

  function me() { return meId ? u.byId(CS.state.data().employees)[meId] : null; }
  function context() {
    var emp = me();
    var a = emp ? CS.state.assignmentFor(emp.id) : null;
    var trip = a ? CS.state.tripById(a.tripId) : null;
    if (!trip) return { emp: emp, a: null };
    var data = CS.state.data();
    return {
      emp: emp, a: a, trip: trip,
      vehicle: u.byId(data.vehicles)[trip.vehicleId], driver: u.byId(data.drivers)[trip.driverId],
      shift: u.byId(data.shifts)[trip.shiftId], workplace: u.byId(data.workplaces)[trip.workplaceId],
      info: CS.dash.liveInfo(trip)
    };
  }
  var firstName = function (name) { return String(name).split(" ")[0]; };

  function unassigned(emp) {
    var reason = !emp ? "Your account is not linked to an employee record." :
      !emp.transportRequired ? "Your profile says you do not need a cab." :
      (CS.state.unallocatedReason(emp.id) || "Your transport manager has not planned your ride yet.");
    return "<div class='hero-time' style='background:var(--surface-2);color:var(--text)'><p class='ht-label'>No cab yet</p><p class='ht-time' style='font-size:clamp(2.4rem,1.6rem+4vw,4.5rem)'>Not assigned</p></div>" +
      "<div class='notice warn'>" + esc(reason) + "</div><p class='muted'>Your transport manager can add your pickup location and shift. This page updates on its own when a cab is assigned.</p>";
  }

  function myAlerts(ctx) {
    return CS.state.alerts().filter(function (a) { return a.tripId === ctx.trip.id && a.status !== "resolved" && a.conditionActive && a.affectedEmployees.indexOf(meId) !== -1; });
  }

  // ---------- Home ----------
  function renderHome() {
    var ctx = context(), el = $("#view-home");
    if (!ctx.a) { el.innerHTML = "<h2 style='font-size:var(--step-3)'>Hello, " + esc(firstName(session.name)) + "</h2>" + unassigned(ctx.emp); return; }
    var status = CS.state.passengerStatus(meId);
    var alerts = myAlerts(ctx);
    var eta = ctx.info.status === "planned" ? ctx.trip.schedule.requiredArrival : ctx.info.eta;
    el.innerHTML = "<h2 style='font-size:var(--step-2)'>Hello, " + esc(firstName(ctx.emp.name)) + "</h2>" +
      alerts.map(function (a) { return "<div class='notice " + (a.severity === "critical" ? "crit" : "warn") + "' role='alert'><b>" + esc(a.title) + ".</b> " + esc(a.message) + ".</div>"; }).join("") +
      "<div class='hero-time'><p class='ht-label'>Your pickup</p><p class='ht-time'>" + u.formatTime(ctx.a.pickup, false) + "</p>" +
      "<p class='ht-sub'>" + esc(ctx.vehicle.registration) + ", stop " + (ctx.a.stopIndex + 1) + " of " + ctx.trip.stops.length + (ctx.a.pickup < 0 ? ", the evening before your shift" : "") + "</p></div>" +
      "<dl class='kv panel'><div><dt>Shift</dt><dd>" + esc(ctx.shift.name) + ", " + u.formatTime(ctx.shift.start, false) + "</dd></div><div><dt>Cab</dt><dd>" + esc(ctx.vehicle.type) + ", " + esc(ctx.vehicle.registration) + "</dd></div>" +
      "<div><dt>Driver</dt><dd>" + esc(ctx.driver.name) + "</dd></div><div><dt>Arrive at work</dt><dd>" + u.formatTime(eta, false) + "</dd></div>" +
      "<div><dt>Status</dt><dd>" + ui.statusChip(status) + "</dd></div><div><dt>Workplace</dt><dd>" + esc(ctx.workplace.name) + "</dd></div></dl>" +
      "<div class='toolbar'><a class='btn btn-lime' href='#ride'>Why this pickup time?</a><a class='btn btn-ghost' href='#tracking'>Track my cab</a></div>";
  }

  // ---------- My ride ----------
  function stopListHTML(ctx, showNames) {
    var rt = ctx.info.rt, emp = u.byId(CS.state.data().employees);
    return "<ol class='stop-list'>" + ctx.trip.stops.map(function (s, i) {
      var mine = s.employeeIds.indexOf(meId) !== -1;
      var done = rt && i < rt.nextStop;
      var who = mine ? "You" + (s.employeeIds.length > 1 ? " and " + s.employeeIds.filter(function (id) { return id !== meId; }).map(function (id) { return esc(firstName(emp[id].name)); }).join(", ") : "")
        : showNames ? s.employeeIds.map(function (id) { return esc(firstName(emp[id].name)); }).join(", ") : u.plural(s.employeeIds.length, "rider");
      return "<li class='" + (done ? "done " : "") + (mine ? "me " : "") + (rt && rt.status === "active" && i === rt.nextStop ? "next" : "") + "'><span class='sn'>" + (i + 1) + "</span><span><b>" + who + "</b><br><span class='muted'>" + u.formatTime(ctx.trip.schedule.pickups[i], false) + "</span></span><span>" + (done ? ui.statusChip("completed") : "") + "</span></li>";
    }).join("") + "<li><span class='sn' style='border-radius:0;background:var(--text);color:var(--bg)'>W</span><span><b>" + esc(ctx.workplace.name) + "</b><br><span class='muted'>Arrive by " + u.formatTime(ctx.trip.schedule.requiredArrival, false) + "</span></span><span></span></li></ol>";
  }
  function renderRide() {
    var ctx = context(), el = $("#view-ride");
    if (!ctx.a) { el.innerHTML = "<h2 style='font-size:var(--step-3)'>My ride</h2>" + unassigned(ctx.emp); return; }
    var rt = ctx.info.rt;
    var remaining = rt ? ctx.trip.stops.length - Math.min(rt.nextStop, ctx.trip.stops.length) : ctx.trip.stops.length;
    var co = ctx.trip.passengerIds.filter(function (id) { return id !== meId; });
    el.innerHTML = "<h2 style='font-size:var(--step-3)'>My ride</h2>" +
      "<div class='split even'><div class='panel dark'><dl class='kv'><div><dt>Cab</dt><dd>" + esc(ctx.vehicle.type) + "</dd></div><div><dt>Registration</dt><dd>" + esc(ctx.vehicle.registration) + "</dd></div><div><dt>Driver</dt><dd>" + esc(ctx.driver.name) + "</dd></div>" +
      "<div><dt>Pickup point</dt><dd>" + esc(ctx.emp.address) + "</dd></div><div><dt>Pickup time</dt><dd>" + u.formatTime(ctx.a.pickup) + "</dd></div><div><dt>Arrive at work</dt><dd>" + u.formatTime(ctx.info.status === "planned" ? ctx.trip.schedule.requiredArrival : ctx.info.eta, false) + "</dd></div>" +
      "<div><dt>Stops left</dt><dd>" + remaining + " of " + ctx.trip.stops.length + "</dd></div><div><dt>Riding with</dt><dd>" + (co.length ? u.plural(co.length, "person") .replace("persons", "people") : "Only you") + "</dd></div></dl></div>" +
      "<div class='panel'><h3>Pickup order</h3>" + stopListHTML(ctx, true) + "</div></div>" +
      "<div class='panel'><h3 style='font-size:var(--step-2)'>Why this pickup time?</h3>" + CS.dash.explanationHTML(ctx.trip, meId) + "</div>";
  }

  // ---------- Tracking ----------
  var mapObj = null;
  function renderTracking() {
    var ctx = context();
    if (!mapObj) { var m = CS.maps.create($("#empMap")); mapObj = { map: m, sync: CS.dash.mapSyncer(m) }; }
    if (mapObj.map) mapObj.map._csInvalidate();
    if (!ctx.a) { $("#trackInfo").innerHTML = unassigned(ctx.emp); mapObj.sync.sync({ trips: [] }); return; }
    var rt = ctx.info.rt;
    var myStop = ctx.a.stopIndex;
    mapObj.sync.sync({
      trips: [ctx.trip], selectedId: ctx.trip.id, privateNames: true,
      stopClass: function (s, i) { return (rt && i < rt.nextStop ? "done " : "") + (i === myStop ? "me" : ""); }
    });
    var done = rt ? Math.min(rt.nextStop, ctx.trip.stops.length) : 0;
    var text;
    if (!rt) text = "Your cab has not started yet. It leaves its first stop at " + u.formatTime(ctx.trip.schedule.pickups[0], false) + ".";
    else if (rt.status === "completed") text = "Trip complete. Arrived at " + u.formatTime(rt.completedAt, false) + ".";
    else if (rt.nextStop < myStop) text = "Your cab is " + u.plural(myStop - rt.nextStop, "stop") + " away. It reaches the next stop at about " + u.formatTime(ctx.info.nextEta, false) + ".";
    else if (rt.nextStop === myStop && rt.pax[meId] === "waiting") text = rt.atStop ? "Your cab is at your stop now." : "Your cab is coming to your stop. Expected at " + u.formatTime(ctx.info.nextEta, false) + ".";
    else text = rt.pax[meId] === "absent" ? "You were marked absent for this trip." : "You are on board. Expected at work at " + u.formatTime(ctx.info.eta, false) + ".";
    $("#trackInfo").innerHTML = "<p class='next-stop' style='font-size:var(--step-2)'>" + esc(text) + "</p>" +
      "<div class='progress lime-bar' style='height:12px'><i style='width:" + Math.round(ctx.info.progress * 100) + "%'></i></div>" +
      "<dl class='kv'><div><dt>Stops done</dt><dd>" + done + "</dd></div><div><dt>Stops left</dt><dd>" + (ctx.trip.stops.length - done) + "</dd></div><div><dt>Arrive at work</dt><dd>" + u.formatTime(ctx.info.status === "planned" ? ctx.trip.schedule.requiredArrival : ctx.info.eta, false) + "</dd></div><div><dt>Last location</dt><dd>" + (rt ? u.formatTime(rt.lastUpdate, false) : "--") + "</dd></div></dl>";
  }

  // ---------- Notifications ----------
  function renderNotifications() {
    var ctx = context(), el = $("#view-notifications");
    if (!ctx.a) { el.innerHTML = "<h2 style='font-size:var(--step-3)'>Alerts</h2>" + unassigned(ctx.emp); return; }
    var sim = CS.state.sim() || { events: [] };
    var items = [];
    sim.events.forEach(function (ev) {
      if (ev.tripId !== ctx.trip.id) return;
      var relevant = ev.kind === "start" || ev.kind === "complete" || ev.kind === "alert" ? ev.employeeIds.indexOf(meId) !== -1 || ev.kind !== "alert"
        : ev.employeeIds.indexOf(meId) !== -1;
      if (!relevant || ev.kind === "sim") return;
      var text = ev.text;
      if (ev.kind === "pickup" && ev.employeeIds[0] === meId) text = "You were picked up.";
      if (ev.kind === "absent" && ev.employeeIds[0] === meId) text = "The driver marked you absent.";
      if (ev.kind === "arrive") text = "Your cab reached your stop.";
      items.push({ at: ev.at, real: ev.real, text: text, cls: ev.kind === "alert" ? "warn" : ev.kind === "complete" ? "ok" : "live" });
    });
    items.push({ at: null, real: CS.state.plan().generatedAt, text: "Your pickup is set for " + u.formatTime(ctx.a.pickup) + " in cab " + ctx.vehicle.registration + ".", cls: "" });
    items.sort(function (x, y) { return y.real - x.real; });
    var open = myAlerts(ctx);
    el.innerHTML = "<h2 style='font-size:var(--step-3)'>Alerts</h2>" +
      open.map(function (a) { return "<div class='notice " + (a.severity === "critical" ? "crit" : "warn") + "'><b>" + esc(a.title) + ".</b> " + esc(a.message) + ". The transport desk can see this.</div>"; }).join("") +
      "<ul class='list'>" + items.map(function (i) { return "<li class='" + i.cls + "'><span>" + esc(i.text) + "</span><span class='meta'>" + (i.at === null ? "Plan update" : u.formatTime(i.at, false)) + "</span></li>"; }).join("") + "</ul>";
  }

  // ---------- Profile ----------
  function renderProfile() {
    var emp = me(), el = $("#view-profile");
    var shift = emp ? u.byId(CS.state.data().shifts)[emp.shiftId] : null;
    el.innerHTML = "<h2 style='font-size:var(--step-3)'>Profile</h2>" +
      "<dl class='kv panel'><div><dt>Name</dt><dd>" + esc(emp ? emp.name : session.name) + "</dd></div><div><dt>Employee ID</dt><dd>" + esc(emp ? emp.id : "Not linked") + "</dd></div>" +
      "<div><dt>Department</dt><dd>" + esc(emp ? emp.department : "--") + "</dd></div><div><dt>Shift</dt><dd>" + (shift ? esc(shift.name) + ", " + u.formatTime(shift.start, false) : "--") + "</dd></div>" +
      "<div><dt>Pickup point</dt><dd>" + esc(emp ? emp.address : "--") + "</dd></div><div><dt>Needs a cab</dt><dd>" + (emp && emp.transportRequired ? "Yes" : "No") + "</dd></div></dl>" +
      "<p class='muted'>Only your transport manager can change these details. All records in this demo are fictional.</p>" +
      "<div class='toolbar'><button class='btn btn-ghost' type='button' data-theme-toggle>Change theme</button><button class='btn' type='button' data-logout>Log out</button></div>";
    el.querySelector("[data-logout]").addEventListener("click", CS.auth.logout);
    el.querySelector("[data-theme-toggle]").addEventListener("click", CS.theme.toggle);
  }

  var renderers = { home: renderHome, ride: renderRide, tracking: renderTracking, notifications: renderNotifications, profile: renderProfile };
  var router = CS.dash.router(Object.keys(renderers), function (name) { renderers[name](); });
  var last = 0, lastAlertCount = 0;
  function refresh(force) {
    CS.dash.updateClock(CS.state.sim());
    var name = router.current();
    if (name === "tracking") { renderTracking(); return; }
    if (name === "profile" && !force) return;
    if (force || Date.now() - last > 1000) { last = Date.now(); renderers[name](); }
    // Tell the rider when a new alert affects them.
    var ctx = context();
    if (ctx.a) {
      var n = myAlerts(ctx).length;
      if (n > lastAlertCount) ui.toast("New alert for your cab. Open Alerts to see it.", "warn");
      lastAlertCount = n;
    }
  }
  CS.sim.onTick(function () { refresh(false); });
  CS.state.onChange(function (names) { refresh(names.indexOf("plan") !== -1 || names.indexOf("data") !== -1); });
  CS.theme.onChange(function () { refresh(true); });
  refresh(true);
})();
