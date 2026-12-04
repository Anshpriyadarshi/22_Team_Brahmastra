/*
  manager.js
  Transport desk. Every number here is read from shared state (CS.state) and
  every action goes through state, planner or simulator functions.
*/
(function () {
  var session = CS.dash.boot("manager");
  if (!session) return;
  var ui = CS.ui, u = CS.utils, $ = ui.$, $$ = ui.$$, esc = u.escape;
  var D = function () { return CS.state.data(); };
  var P = function () { return CS.state.plan(); };
  var S = function () { return CS.state.sim() || CS.state.emptySim(); };
  var A = function () { return CS.state.alerts(); };
  $("#sideUser").textContent = session.name + ", transport manager";

  var AREAS = [["Bopal", 23.0333, 72.4647], ["Satellite", 23.03, 72.518], ["Vastrapur", 23.0395, 72.529], ["Thaltej", 23.05, 72.508], ["Prahlad Nagar", 23.012, 72.507], ["Navrangpura", 23.0365, 72.561], ["Naranpura", 23.058, 72.556], ["Gota", 23.102, 72.54], ["Chandkheda", 23.109, 72.585], ["Sabarmati", 23.08, 72.587], ["Paldi", 23.013, 72.564], ["Maninagar", 22.996, 72.603], ["Nikol", 23.045, 72.67], ["Naroda", 23.07, 72.66], ["Vastral", 23.001, 72.661]];

  var shiftName = function (id) { var s = u.byId(D().shifts)[id]; return s ? s.name : "None"; };
  var vehicleById = function () { return u.byId(D().vehicles); };

  // Words such as "No completed trips yet" get a smaller text style; numbers keep the big display style.
  function statValueClass(value) { return /^[\d.\-]/.test(String(value)) ? "" : " class='is-text'"; }
  // "63.4%" -> 63.4 + small "%", "16 of 16" -> 16 + small "of 16", "561.3 km" -> 561.3 + small "km".
  function statValueHTML(value) {
    var text = String(value);
    // number part, then an optional unit that starts with a non-digit
    var m = text.match(/^(-?\d[\d.,]*)(?:\s*(\D.*))?$/);
    if (!m) return "<b" + statValueClass(text) + ">" + esc(text) + "</b>";
    return "<b>" + esc(m[1]) + (m[2] ? "<small>" + esc(m[2]) + "</small>" : "") + "</b>";
  }

  // ---------- maps (created once, lazily) ----------
  var maps = {};
  function getMap(id, onCab) {
    if (!maps[id]) {
      var m = CS.maps.create($("#" + id));
      maps[id] = { map: m, sync: CS.dash.mapSyncer(m, onCab) };
    }
    if (maps[id].map) maps[id].map._csInvalidate();
    return maps[id];
  }

  var selectedLiveTrip = null, selectedRouteTrip = null;
  var planSub = "groups", alertFilter = "open", empPage = 0;

  // ---------- shift selects ----------
  function fillShiftSelect(sel, withAll) {
    var keep = sel.value;
    sel.innerHTML = (withAll ? '<option value="">All shifts</option>' : "") + D().shifts.map(function (s) {
      return '<option value="' + s.id + '">' + esc(s.name) + " (" + u.formatTime(s.start, false) + ")</option>";
    }).join("");
    if (keep !== undefined && $$("option", sel).some(function (o) { return o.value === keep; })) sel.value = keep;
  }
  fillShiftSelect($("#ovShift")); fillShiftSelect($("#osrmShift")); fillShiftSelect($("#simShift")); fillShiftSelect($("#empShift"), true);

  // ================= OVERVIEW =================
  function renderOverview() {
    var a = CS.analytics.compute(D(), P(), S(), A());
    var alerts = A();
    var delayed = {}, off = {};
    alerts.forEach(function (al) {
      if (!al.conditionActive) return;
      if (al.type === "delay" || al.type === "late") delayed[al.vehicleId] = true;
      if (al.type === "deviation") off[al.vehicleId] = true;
    });
    var stats = [
      ["Employees", a.totalEmployees], ["Cabs available", a.availableVehicles + " of " + a.totalVehicles],
      ["Cabs assigned", a.vehiclesRequired], ["Active trips", a.activeTrips, a.activeTrips ? "hl" : ""],
      ["Completed trips", a.completedTrips], ["Seats filled", a.seatOccupancy === null ? "--" : a.seatOccupancy + "%"],
      ["Without a cab", a.unallocated, a.unallocated ? "alert" : ""], ["Delayed cabs", Object.keys(delayed).length, Object.keys(delayed).length ? "alert" : ""],
      ["Off-route cabs", Object.keys(off).length, Object.keys(off).length ? "alert" : ""]
    ];
    $("#ovStats").innerHTML = stats.map(function (s) { return '<div class="stat ' + (s[2] || "") + '">' + statValueHTML(s[1]) + "<span>" + esc(s[0]) + "</span></div>"; }).join("");
    var plan = P();
    $("#ovPlanInfo").textContent = plan.trips.length + " trips for " + a.assigned + " riders. Plan built in " + plan.computeMs + " ms from " + D().employees.length + " employee records.";
    var recent = alerts.slice().sort(function (x, y) { return y.detectedReal - x.detectedReal; }).slice(0, 5);
    $("#ovAlerts").innerHTML = recent.length ? recent.map(alertItem).join("") : '<li class="ok">No alerts. Start a trip in the simulator to see the monitor at work.</li>';
    bindAlertButtons($("#ovAlerts"));
    syncOverviewMap();
  }
  function syncOverviewMap() {
    var m = getMap("ovMap", function (id) { selectedLiveTrip = id; location.hash = "live"; });
    var shiftId = $("#ovShift").value;
    m.sync.sync({ trips: P().trips.filter(function (t) { return t.shiftId === shiftId; }), selectedId: null, showStops: function () { return true; } });
  }
  $("#ovShift").addEventListener("change", function () { maps.ovMap && maps.ovMap.sync.reset(); syncOverviewMap(); });

  // ================= EMPLOYEES =================
  function employeeStatus(e) {
    if (!e.transportRequired) return "none";
    return P().assignments[e.id] ? "assigned" : "unallocated";
  }
  function renderEmployees() {
    var q = $("#empSearch").value.trim().toLowerCase();
    var shift = $("#empShift").value, status = $("#empStatus").value;
    var plan = P(), vb = vehicleById();
    var rows = D().employees.filter(function (e) {
      if (shift && e.shiftId !== shift) return false;
      if (status && employeeStatus(e) !== status) return false;
      if (q && (e.name + " " + e.id + " " + e.address + " " + e.department).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var perPage = 40, pages = Math.max(1, Math.ceil(rows.length / perPage));
    empPage = Math.min(empPage, pages - 1);
    $("#empCount").textContent = rows.length + " shown";
    $("#empTable").innerHTML = "<thead><tr><th>ID</th><th>Name</th><th>Department</th><th>Shift</th><th>Pickup address</th><th>Cab</th><th>Pickup</th><th>Status</th><th><span class='visually-hidden'>Actions</span></th></tr></thead><tbody>" +
      rows.slice(empPage * perPage, empPage * perPage + perPage).map(function (e) {
        var a = plan.assignments[e.id];
        var st = employeeStatus(e);
        var statusHTML = st === "assigned" ? ui.statusChip(CS.state.passengerStatus(e.id)) : st === "none" ? '<span class="status muted">No cab needed</span>' : '<span class="status crit">No cab</span>';
        return "<tr><td class='num-cell'>" + e.id + "</td><td>" + esc(e.name) + "</td><td>" + esc(e.department) + "</td><td>" + esc(shiftName(e.shiftId)) + "</td><td>" + esc(e.address) +
          "</td><td>" + (a ? esc(vb[a.vehicleId] ? vb[a.vehicleId].registration : a.vehicleId) : "--") + "</td><td class='num-cell'>" + (a ? u.formatTime(a.pickup) : "--") + "</td><td>" + statusHTML +
          "</td><td><div class='row-actions'><button class='btn btn-small btn-ghost' data-emp-view='" + e.id + "'>View</button><button class='btn btn-small btn-ghost' data-emp-edit='" + e.id + "' aria-label='Edit " + esc(e.name) + "'>" + ui.icon("edit") + "</button><button class='btn btn-small btn-ghost' data-emp-del='" + e.id + "' aria-label='Remove " + esc(e.name) + "'>" + ui.icon("trash") + "</button></div></td></tr>";
      }).join("") + "</tbody>";
    $("#empPager").innerHTML = pages > 1 ? "<button class='btn btn-small btn-ghost' data-page='-1' " + (empPage === 0 ? "disabled" : "") + ">Previous</button><span>Page " + (empPage + 1) + " of " + pages + "</span><button class='btn btn-small btn-ghost' data-page='1' " + (empPage >= pages - 1 ? "disabled" : "") + ">Next</button>" : "";
  }
  ["#empSearch", "#empShift", "#empStatus"].forEach(function (s) { $(s).addEventListener("input", function () { empPage = 0; renderEmployees(); }); });
  $("#empPager").addEventListener("click", function (e) { var b = e.target.closest("[data-page]"); if (b) { empPage += +b.getAttribute("data-page"); renderEmployees(); } });
  $("#empTable").addEventListener("click", function (e) {
    var v = e.target.closest("[data-emp-view]"), ed = e.target.closest("[data-emp-edit]"), del = e.target.closest("[data-emp-del]");
    if (v) openEmployeeView(v.getAttribute("data-emp-view"));
    if (ed) openEmployeeForm(ed.getAttribute("data-emp-edit"));
    if (del) removeEmployee(del.getAttribute("data-emp-del"));
  });
  $("#addEmployee").addEventListener("click", function () { openEmployeeForm(null); });

  function removeEmployee(id) {
    var e = u.byId(D().employees)[id];
    if (!e || !window.confirm("Remove " + e.name + "? Their seat will be given up and the plan made again.")) return;
    var r = CS.state.updateData(function (data) { data.employees = data.employees.filter(function (x) { return x.id !== id; }); });
    ui.toast(r.ok ? e.name + " removed. Plan updated." : r.message, r.ok ? "" : "warn");
  }

  // ---------- drawer ----------
  var drawer = $("#drawer"), drawerPanel = $("#drawerPanel"), drawerReturn = null;
  function openDrawer(html) {
    drawerReturn = document.activeElement;
    drawerPanel.innerHTML = html;
    drawer.hidden = false;
    document.body.style.overflow = "hidden";
    var first = drawerPanel.querySelector("input, select, button");
    if (first) first.focus();
  }
  function closeDrawer() { drawer.hidden = true; document.body.style.overflow = ""; if (drawerReturn) drawerReturn.focus(); }
  drawer.addEventListener("click", function (e) { if (e.target.closest("[data-drawer-close]")) closeDrawer(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !drawer.hidden) closeDrawer(); });

  function openEmployeeView(id) {
    var e = u.byId(D().employees)[id];
    var a = CS.state.assignmentFor(id);
    var body = "";
    if (a) {
      var trip = CS.state.tripById(a.tripId), v = vehicleById()[trip.vehicleId], d = u.byId(D().drivers)[trip.driverId];
      body = "<dl class='kv'><div><dt>Cab</dt><dd>" + esc(v.registration) + "</dd></div><div><dt>Driver</dt><dd>" + esc(d.name) + "</dd></div><div><dt>Trip</dt><dd>" + trip.id + "</dd></div><div><dt>Status</dt><dd>" + ui.statusChip(CS.state.passengerStatus(id)) + "</dd></div></dl>" +
        "<h3>Why this pickup time?</h3>" + CS.dash.explanationHTML(trip, id);
    } else {
      body = "<p class='notice warn'>" + esc(e.transportRequired ? (CS.state.unallocatedReason(id) || "Generate the plan to assign a cab.") : "This employee does not need a cab.") + "</p>";
    }
    openDrawer("<div class='panel-head'><h2 id='drawerTitle'>" + esc(e.name) + "</h2><button class='icon-btn' data-drawer-close aria-label='Close'>" + ui.icon("close") + "</button></div><p class='muted'>" + e.id + ", " + esc(e.department) + ", " + esc(shiftName(e.shiftId)) + " shift, " + esc(e.address) + "</p>" + body);
  }

  function openEmployeeForm(id) {
    var data = D();
    var e = id ? u.byId(data.employees)[id] : { name: "", department: "", shiftId: data.shifts[0].id, workplaceId: data.workplaces[0].id, address: "", lat: "", lng: "", transportRequired: true };
    var opts = function (list, val) { return list.map(function (x) { return "<option value='" + x.id + "'" + (x.id === val ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join(""); };
    openDrawer("<div class='panel-head'><h2 id='drawerTitle'>" + (id ? "Edit employee" : "Add employee") + "</h2><button class='icon-btn' data-drawer-close aria-label='Close'>" + ui.icon("close") + "</button></div>" +
      "<form id='empForm' class='auth-form' novalidate style='display:grid;gap:14px'>" +
      "<div class='field'><label for='fName'>Name</label><input class='input' id='fName' required value='" + esc(e.name) + "'></div>" +
      "<div class='field'><label for='fDept'>Department</label><input class='input' id='fDept' value='" + esc(e.department) + "'></div>" +
      "<div class='field'><label for='fShift'>Shift</label><select class='select' id='fShift'>" + opts(data.shifts, e.shiftId) + "</select></div>" +
      "<div class='field'><label for='fWork'>Workplace</label><select class='select' id='fWork'>" + opts(data.workplaces, e.workplaceId) + "</select></div>" +
      "<div class='field'><label for='fArea'>Set pickup from an area</label><select class='select' id='fArea'><option value=''>Choose an area to fill the fields</option>" + AREAS.map(function (ar, i) { return "<option value='" + i + "'>" + ar[0] + "</option>"; }).join("") + "</select></div>" +
      "<div class='field'><label for='fAddr'>Pickup address</label><input class='input' id='fAddr' value='" + esc(e.address) + "'></div>" +
      "<div class='form-grid'><div class='field'><label for='fLat'>Latitude</label><input class='input' id='fLat' inputmode='decimal' value='" + (e.lat === null ? "" : e.lat) + "'></div>" +
      "<div class='field'><label for='fLng'>Longitude</label><input class='input' id='fLng' inputmode='decimal' value='" + (e.lng === null ? "" : e.lng) + "'></div></div>" +
      "<label class='switch'><input type='checkbox' id='fNeed'" + (e.transportRequired ? " checked" : "") + ">Needs a cab</label>" +
      "<p class='error-text' id='fError' role='alert'></p>" +
      "<div class='toolbar'><button class='btn btn-lime' type='submit'>" + (id ? "Save changes" : "Add employee") + "</button><button class='btn btn-ghost' type='button' data-drawer-close>Cancel</button></div></form>");
    $("#fArea").addEventListener("change", function () {
      var ar = AREAS[this.value]; if (!ar) return;
      $("#fAddr").value = ar[0] + ", Ahmedabad"; $("#fLat").value = ar[1].toFixed(5); $("#fLng").value = ar[2].toFixed(5);
    });
    $("#empForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var name = $("#fName").value.trim();
      var lat = $("#fLat").value.trim() === "" ? null : parseFloat($("#fLat").value);
      var lng = $("#fLng").value.trim() === "" ? null : parseFloat($("#fLng").value);
      if (name.length < 2) { $("#fError").textContent = "Enter a name."; return; }
      if ((lat !== null || lng !== null) && !u.isValidCoord(lat, lng)) { $("#fError").textContent = "Latitude and longitude are not valid. Choose an area or clear both fields."; return; }
      if (lat !== null && (lat < 22.8 || lat > 23.3 || lng < 72.3 || lng > 72.9)) { $("#fError").textContent = "This point is outside Ahmedabad. Use a point inside the city."; return; }
      var record = { name: name, department: $("#fDept").value.trim() || "Not set", shiftId: $("#fShift").value, workplaceId: $("#fWork").value, address: $("#fAddr").value.trim() || "Not set", lat: lat, lng: lng, transportRequired: $("#fNeed").checked };
      var r = CS.state.updateData(function (data) {
        if (id) { Object.assign(u.byId(data.employees)[id], record); }
        else {
          var max = data.employees.reduce(function (m, x) { return Math.max(m, parseInt(x.id.slice(1), 10) || 0); }, 0);
          data.employees.push(Object.assign({ id: "E" + String(max + 1).padStart(4, "0") }, record));
        }
      });
      if (!r.ok) { $("#fError").textContent = r.message; return; }
      closeDrawer();
      ui.toast((id ? "Employee saved." : "Employee added.") + " Plan updated.");
    });
  }

  // ================= SHIFTS =================
  function renderShifts() {
    var data = D(), plan = P();
    $("#shiftCards").innerHTML = data.shifts.map(function (s) {
      var emps = data.employees.filter(function (e) { return e.shiftId === s.id; });
      var byWork = data.workplaces.map(function (w) { return esc(w.name) + ": " + emps.filter(function (e) { return e.workplaceId === w.id; }).length; }).join("<br>");
      var trips = plan.trips.filter(function (t) { return t.shiftId === s.id; });
      var earliest = trips.length ? Math.min.apply(null, trips.map(function (t) { return t.schedule.pickups[0]; })) : null;
      return "<form class='panel' data-shift-form='" + s.id + "'><h3>" + esc(s.name) + " shift</h3>" +
        "<div class='form-grid'><div class='field'><label for='st" + s.id + "'>Starts</label><input class='input' type='time' id='st" + s.id + "' value='" + u.toTimeInput(s.start) + "'></div>" +
        "<div class='field'><label for='en" + s.id + "'>Ends</label><input class='input' type='time' id='en" + s.id + "' value='" + u.toTimeInput(s.end) + "'></div>" +
        "<div class='field'><label for='bf" + s.id + "'>Arrive early by (min)</label><input class='input' type='number' min='0' max='60' id='bf" + s.id + "' value='" + s.bufferMin + "'></div></div>" +
        "<p>" + (s.end <= s.start ? "<span class='status warn'>Ends the next day</span> " : "") + "Required arrival: <b>" + u.formatTime(s.start - s.bufferMin) + "</b></p>" +
        "<dl class='kv'><div><dt>Employees</dt><dd>" + emps.length + "</dd></div><div><dt>Trips</dt><dd>" + trips.length + "</dd></div><div><dt>First pickup</dt><dd>" + (earliest === null ? "--" : u.formatTime(earliest)) + "</dd></div></dl>" +
        "<p class='muted'>By workplace:<br>" + byWork + "</p>" +
        "<div class='toolbar'><button class='btn btn-lime btn-small' type='submit'>Save shift</button><a class='btn btn-small btn-ghost' href='#employees' data-shift-filter='" + s.id + "'>View employees</a></div></form>";
    }).join("");
  }
  $("#shiftCards").addEventListener("submit", function (e) {
    e.preventDefault();
    var id = e.target.getAttribute("data-shift-form");
    var start = u.parseTimeInput($("#st" + id).value), end = u.parseTimeInput($("#en" + id).value), buffer = parseInt($("#bf" + id).value, 10);
    if (start === null || end === null || isNaN(buffer) || buffer < 0) { ui.toast("Enter a valid start, end and buffer.", "warn"); return; }
    if (start === end) { ui.toast("Start and end cannot be the same time.", "warn"); return; }
    var r = CS.state.updateData(function (data) { var s = u.byId(data.shifts)[id]; s.start = start; s.end = end; s.bufferMin = buffer; });
    ui.toast(r.ok ? "Shift saved. All pickup times were calculated again." : r.message, r.ok ? "" : "warn");
  });
  $("#shiftCards").addEventListener("click", function (e) {
    var a = e.target.closest("[data-shift-filter]"); if (a) { $("#empShift").value = a.getAttribute("data-shift-filter"); empPage = 0; }
  });

  // ================= FLEET =================
  function renderFleet() {
    var data = D(), plan = P(), sim = S(), drivers = u.byId(data.drivers);
    $("#fleetTable").innerHTML = "<thead><tr><th>Cab</th><th>Type</th><th>Seats</th><th>Driver</th><th>Available</th><th>Planned trips</th><th>Busiest load</th><th>Now</th><th><span class='visually-hidden'>Actions</span></th></tr></thead><tbody>" +
      data.vehicles.map(function (v) {
        var trips = plan.trips.filter(function (t) { return t.vehicleId === v.id; });
        var load = trips.reduce(function (m, t) { return Math.max(m, t.passengerIds.length); }, 0);
        var active = trips.filter(function (t) { return sim.trips[t.id] && sim.trips[t.id].status === "active"; })[0];
        var now = active ? ui.statusChip("active") + " " + active.id : trips.some(function (t) { return sim.trips[t.id] && sim.trips[t.id].status === "completed"; }) ? ui.statusChip("completed") : v.available ? '<span class="status muted">Idle</span>' : '<span class="status crit">Off duty</span>';
        return "<tr><td><b>" + esc(v.registration) + "</b><br><span class='muted'>" + v.id + "</span></td><td>" + esc(v.type) + "</td><td class='num-cell'>" + v.capacity + "</td><td>" + (v.driverId && drivers[v.driverId] ? esc(drivers[v.driverId].name) : "<span class='status crit'>No driver</span>") +
          "</td><td>" + (v.available ? "Yes" : "No") + "</td><td>" + (trips.length ? trips.map(function (t) { return t.id + " (" + u.formatTime(t.schedule.pickups[0], false) + ")"; }).join("<br>") : "--") +
          "</td><td class='num-cell'>" + (trips.length ? load + " of " + v.capacity : "--") + "</td><td>" + now +
          "</td><td><div class='row-actions'><button class='btn btn-small btn-ghost' data-veh-edit='" + v.id + "' aria-label='Edit " + esc(v.registration) + "'>" + ui.icon("edit") + "</button><button class='btn btn-small btn-ghost' data-veh-del='" + v.id + "' aria-label='Remove " + esc(v.registration) + "'>" + ui.icon("trash") + "</button></div></td></tr>";
      }).join("") + "</tbody>";
  }
  $("#fleetTable").addEventListener("click", function (e) {
    var ed = e.target.closest("[data-veh-edit]"), del = e.target.closest("[data-veh-del]");
    if (ed) openVehicleForm(ed.getAttribute("data-veh-edit"));
    if (del) {
      var v = vehicleById()[del.getAttribute("data-veh-del")];
      if (!window.confirm("Remove cab " + v.registration + "? Its riders will be planned again.")) return;
      var r = CS.state.updateData(function (data) { data.vehicles = data.vehicles.filter(function (x) { return x.id !== v.id; }); });
      ui.toast(r.ok ? "Cab removed. Plan updated." : r.message, r.ok ? "" : "warn");
    }
  });
  $("#addVehicle").addEventListener("click", function () { openVehicleForm(null); });

  function openVehicleForm(id) {
    var data = D();
    var v = id ? vehicleById()[id] : { registration: "", type: "Sedan", capacity: 4, driverId: "", available: true };
    var owner = {}; data.vehicles.forEach(function (x) { if (x.driverId) owner[x.driverId] = x; });
    openDrawer("<div class='panel-head'><h2 id='drawerTitle'>" + (id ? "Edit cab" : "Add cab") + "</h2><button class='icon-btn' data-drawer-close aria-label='Close'>" + ui.icon("close") + "</button></div>" +
      "<form id='vehForm' novalidate style='display:grid;gap:14px'>" +
      "<div class='field'><label for='vReg'>Registration number</label><input class='input' id='vReg' value='" + esc(v.registration) + "' placeholder='GJ 01 AB 1234'></div>" +
      "<div class='field'><label for='vType'>Type</label><select class='select' id='vType'>" + ["Sedan", "SUV", "Van"].map(function (t) { return "<option" + (t === v.type ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></div>" +
      "<div class='field'><label for='vCap'>Passenger seats</label><input class='input' type='number' id='vCap' min='1' max='12' value='" + v.capacity + "'></div>" +
      "<div class='field'><label for='vDrv'>Driver</label><select class='select' id='vDrv'><option value=''>No driver</option>" + data.drivers.map(function (d) {
        var taken = owner[d.id] && owner[d.id].id !== id;
        return "<option value='" + d.id + "'" + (d.id === v.driverId ? " selected" : "") + (taken ? " disabled" : "") + ">" + esc(d.name) + (taken ? " (drives " + esc(owner[d.id].registration) + ")" : "") + "</option>";
      }).join("") + "</select><p class='hint'>A driver can drive only one cab.</p></div>" +
      "<label class='switch'><input type='checkbox' id='vAvail'" + (v.available ? " checked" : "") + ">Available for trips</label>" +
      "<p class='error-text' id='vError' role='alert'></p>" +
      "<div class='toolbar'><button class='btn btn-lime' type='submit'>" + (id ? "Save changes" : "Add cab") + "</button><button class='btn btn-ghost' type='button' data-drawer-close>Cancel</button></div></form>");
    $("#vehForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var reg = $("#vReg").value.trim().toUpperCase(), cap = parseInt($("#vCap").value, 10), drv = $("#vDrv").value;
      if (reg.length < 4) { $("#vError").textContent = "Enter the registration number."; return; }
      if (!(cap >= 1 && cap <= 12)) { $("#vError").textContent = "Seats must be between 1 and 12."; return; }
      if (data.vehicles.some(function (x) { return x.registration === reg && x.id !== id; })) { $("#vError").textContent = "Another cab has this registration number."; return; }
      if (drv && owner[drv] && owner[drv].id !== id) { $("#vError").textContent = "This driver already drives another cab."; return; }
      var record = { registration: reg, type: $("#vType").value, capacity: cap, driverId: drv || null, available: $("#vAvail").checked };
      var r = CS.state.updateData(function (d) {
        if (id) Object.assign(u.byId(d.vehicles)[id], record);
        else {
          var max = d.vehicles.reduce(function (m, x) { return Math.max(m, parseInt(x.id.slice(1), 10) || 0); }, 0);
          d.vehicles.push(Object.assign({ id: "V" + String(max + 1).padStart(3, "0"), lat: 23.04, lng: 72.56 }, record));
        }
      });
      if (!r.ok) { $("#vError").textContent = r.message; return; }
      closeDrawer();
      ui.toast((id ? "Cab saved." : "Cab added.") + " Plan updated.");
    });
  }

  // ================= ROUTE PLANNER =================
  function renderPlanner() {
    var plan = P(), data = D(), vb = vehicleById(), drivers = u.byId(data.drivers), emp = u.byId(data.employees);
    var osrmCount = plan.trips.filter(function (t) { return t.routeSource === "osrm"; }).length;
    $("#planSummary").textContent = plan.groups.length + " groups, " + plan.trips.length + " trips, " + Object.keys(plan.assignments).length + " riders placed, " + plan.unallocated.length + " not placed. " + osrmCount + " trips use road routes, the rest use estimates.";
    $("#planConflicts").innerHTML = plan.conflicts.length ? "<div class='notice warn'><b>Conflicts found:</b><br>" + plan.conflicts.map(esc).join("<br>") + "</div>" : "";
    $$("[data-sub]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-sub") === planSub ? "true" : "false"); });
    $("#routesPane").hidden = planSub !== "routes";
    var body = $("#planBody");
    var table = function (head, rows) { return "<div class='table-wrap'><table class='data'><thead><tr>" + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>"; };

    if (planSub === "groups") {
      body.innerHTML = table(["Group", "Shift", "Workplace", "Riders", "Spread", "Why together"], plan.groups.map(function (g) {
        return "<tr><td class='num-cell'>" + g.id + "</td><td>" + esc(shiftName(g.shiftId)) + "</td><td>" + esc(u.byId(data.workplaces)[g.workplaceId].name) + "</td><td>" + g.memberIds.map(function (id) { return esc(emp[id] ? emp[id].name : id); }).join(", ") + "</td><td class='num-cell'>" + u.formatKm(g.spreadKm) + "</td><td>" + esc(g.reason) + "</td></tr>";
      }));
    } else if (planSub === "assign") {
      body.innerHTML = table(["Trip", "Cab", "Driver", "Riders", "Seats", "Filled", "Free", "First pickup"], plan.trips.map(function (t) {
        return "<tr><td class='num-cell'>" + t.id + "</td><td>" + esc(vb[t.vehicleId].registration) + "<br><span class='muted'>" + esc(vb[t.vehicleId].type) + "</span></td><td>" + esc(drivers[t.driverId].name) + "</td><td>" + t.passengerIds.map(function (id) { return esc(emp[id].name); }).join(", ") +
          "</td><td class='num-cell'>" + t.capacity + "</td><td class='num-cell'>" + t.passengerIds.length + "</td><td class='num-cell'>" + (t.capacity - t.passengerIds.length) + "</td><td class='num-cell'>" + u.formatTime(t.schedule.pickups[0]) + "</td></tr>";
      }));
    } else if (planSub === "routes") {
      body.innerHTML = "";
      if (!selectedRouteTrip || !CS.state.tripById(selectedRouteTrip)) selectedRouteTrip = plan.trips[0] && plan.trips[0].id;
      renderRouteDetail();
    } else if (planSub === "schedules") {
      body.innerHTML = "<p class='muted'>Select a row to see why that pickup time was set.</p>" + table(["Rider", "Trip", "Stop", "Pickup", "Shift start", "Arrive by", "Ride"], plan.trips.reduce(function (rows, t) {
        t.stops.forEach(function (s, i) {
          s.employeeIds.forEach(function (id) {
            rows.push("<tr data-explain='" + t.id + "|" + id + "' tabindex='0' style='cursor:pointer'><td>" + esc(emp[id].name) + "</td><td class='num-cell'>" + t.id + "</td><td class='num-cell'>" + (i + 1) + " of " + t.stops.length + "</td><td class='num-cell'><b>" + u.formatTime(t.schedule.pickups[i]) + "</b></td><td class='num-cell'>" + u.formatTime(t.schedule.shiftStart) + "</td><td class='num-cell'>" + u.formatTime(t.schedule.requiredArrival) + "</td><td class='num-cell'>" + (t.schedule.requiredArrival - t.schedule.pickups[i]) + " min</td></tr>");
          });
        });
        return rows;
      }, []).slice(0, 600));
    } else {
      body.innerHTML = plan.unallocated.length ? table(["Employee", "Shift", "Pickup address", "Reason"], plan.unallocated.map(function (x) {
        var e = emp[x.employeeId] || { name: x.employeeId, shiftId: "", address: "" };
        return "<tr><td>" + esc(e.name) + "</td><td>" + esc(shiftName(e.shiftId)) + "</td><td>" + esc(e.address) + "</td><td>" + esc(x.reason) + "</td></tr>";
      })) : "<div class='empty'><h3>Everyone who needs a cab has one.</h3><p>Try Simulate insufficient capacity in the simulator to see what happens when cabs run out.</p></div>";
    }
  }
  $$("[data-sub]").forEach(function (b) { b.addEventListener("click", function () { planSub = b.getAttribute("data-sub"); renderPlanner(); }); });
  $("#planBody").addEventListener("click", function (e) {
    var row = e.target.closest("[data-explain]"); if (!row) return;
    var parts = row.getAttribute("data-explain").split("|");
    var emp = u.byId(D().employees)[parts[1]];
    openDrawer("<div class='panel-head'><h2 id='drawerTitle'>Why this pickup time?</h2><button class='icon-btn' data-drawer-close aria-label='Close'>" + ui.icon("close") + "</button></div><p><b>" + esc(emp.name) + "</b>, trip " + parts[0] + "</p>" + CS.dash.explanationHTML(CS.state.tripById(parts[0]), parts[1]));
  });
  $("#planBody").addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.closest("[data-explain]")) e.target.click(); });

  function renderRouteDetail() {
    var trip = CS.state.tripById(selectedRouteTrip);
    var plan = P(), vb = vehicleById(), emp = u.byId(D().employees);
    var m = getMap("planMap");
    if (!trip) { $("#routeDetail").innerHTML = "<p>No trips planned.</p>"; m.sync.sync({ trips: [] }); return; }
    m.sync.sync({ trips: [trip], selectedId: trip.id, refit: true });
    var rows = trip.stops.map(function (s, i) {
      return "<tr><td class='num-cell'>" + (i + 1) + "</td><td>" + s.employeeIds.map(function (id) { return esc(emp[id].name); }).join(", ") + "</td><td class='num-cell'>" + u.formatTime(trip.schedule.pickups[i]) + "</td><td class='num-cell'>" + u.formatKm(trip.legs[i].km) + ", " + trip.legs[i].minutes + " min</td></tr>";
    });
    $("#routeDetail").innerHTML = "<label class='field'><span style='font-weight:700'>Trip</span><select class='select' id='routeSel'>" + plan.trips.map(function (t) { return "<option value='" + t.id + "'" + (t.id === trip.id ? " selected" : "") + ">" + t.id + ", " + esc(vb[t.vehicleId].registration) + ", " + t.passengerIds.length + " riders</option>"; }).join("") + "</select></label>" +
      "<p>" + (trip.routeSource === "osrm" ? "<span class='status ok'>Road route (OSRM)</span>" : "<span class='status warn'>Estimate: straight line x " + CS.distance.ROAD_FACTOR + "</span>") + "</p>" +
      "<dl class='kv'><div><dt>Distance</dt><dd>" + u.formatKm(trip.schedule.totalKm) + "</dd></div><div><dt>Driving</dt><dd>" + trip.schedule.totalTravelMin + " min</dd></div><div><dt>Whole trip</dt><dd>" + trip.schedule.durationMin + " min</dd></div><div><dt>Arrive by</dt><dd>" + u.formatTime(trip.schedule.requiredArrival, false) + "</dd></div></dl>" +
      "<div class='table-wrap'><table class='data'><thead><tr><th>Stop</th><th>Riders</th><th>Pickup</th><th>Next leg</th></tr></thead><tbody>" + rows.join("") + "</tbody></table></div>" +
      "<p class='muted'>Order: Nearest Neighbour, starting at the stop farthest from the workplace. The last leg goes to the workplace.</p>";
    $("#routeSel").addEventListener("change", function () { selectedRouteTrip = this.value; renderRouteDetail(); });
  }

  // OSRM: upgrade a shift's trips to road routes (two requests at a time, cached).
  var osrmBusy = false;
  function fetchRoadRoutes(tripIds, label) {
    if (osrmBusy) return;
    var sim = S();
    tripIds = tripIds.filter(function (id) { return !sim.trips[id]; }); // never change a running trip
    if (!tripIds.length) { $("#osrmStatus").textContent = "No trips to update. Trips that already started keep their route."; return; }
    osrmBusy = true;
    $("#osrmBtn").disabled = true;
    var done = 0, ok = 0;
    $("#osrmStatus").textContent = "Getting road routes for " + label + ": 0 of " + tripIds.length + "...";
    CS.planner.upgradeRoutes(tripIds, function (id) {
      var t = CS.state.tripById(id);
      return t ? { stops: t.stops, workplace: u.byId(D().workplaces)[t.workplaceId] } : null;
    }, function (id, road, error) {
      done++;
      if (road) {
        var plan = CS.state.fresh("plan");
        if (!S().trips[id]) { CS.planner.applyRoadRoute(plan, id, road, D(), CS.state.settings()); ok++; }
        CS.state.save("plan", plan);
      }
      $("#osrmStatus").textContent = "Getting road routes for " + label + ": " + done + " of " + tripIds.length + (error ? ". Some requests failed, so those trips keep their estimate." : "...");
    }).then(function (r) {
      osrmBusy = false; $("#osrmBtn").disabled = false;
      $("#osrmStatus").textContent = ok + " of " + tripIds.length + " trips now use road routes from OSRM." + (r.failed ? " " + r.failed + " failed (no network or service busy). They keep the labelled estimate." : "") + " Pickup times were updated.";
    });
  }
  $("#osrmBtn").addEventListener("click", function () {
    var shift = $("#osrmShift").value;
    fetchRoadRoutes(P().trips.filter(function (t) { return t.shiftId === shift && t.routeSource !== "osrm"; }).map(function (t) { return t.id; }), shiftName(shift) + " shift");
  });

  // ================= LIVE TRACKING =================
  function renderLive() {
    var plan = P(), sim = S(), vb = vehicleById(), drivers = u.byId(D().drivers), emp = u.byId(D().employees);
    var onRoad = plan.trips.filter(function (t) { return sim.trips[t.id]; });
    if (!selectedLiveTrip || !sim.trips[selectedLiveTrip]) selectedLiveTrip = onRoad.length ? onRoad[0].id : null;
    var m = getMap("liveMap", function (id) { selectedLiveTrip = id; renderLive(); });
    var shown = onRoad.length ? onRoad : [];
    m.sync.sync({
      trips: shown, selectedId: selectedLiveTrip,
      showStops: function (t) { return t.id === selectedLiveTrip; },
      stopClass: function (stop, i, trip) {
        var rt = sim.trips[trip.id]; if (!rt) return "";
        if (stop.employeeIds.every(function (id) { return rt.pax[id] === "absent"; })) return "absent";
        return i < rt.nextStop || (i === rt.nextStop && rt.atStop && rt.departAt !== null) ? "done" : "";
      }
    });
    $("#liveList").innerHTML = onRoad.length ? onRoad.map(function (t) {
      var info = CS.dash.liveInfo(t);
      var flags = A().filter(function (a) { return a.tripId === t.id && a.conditionActive; }).map(function (a) { return "<span class='status " + (a.severity === "critical" ? "crit" : "warn") + "'>" + esc(a.title) + "</span>"; }).join(" ");
      var cls = flags ? "warn" : info.status === "completed" ? "ok" : "live";
      return "<li class='trip-card " + cls + (t.id === selectedLiveTrip ? " is-selected" : "") + "' data-live='" + t.id + "' tabindex='0'><div class='row'><b>" + esc(vb[t.vehicleId].registration) + "</b>" + ui.statusChip(info.status) + "</div>" +
        "<div class='progress'><i style='width:" + Math.round(info.progress * 100) + "%'></i></div><div class='row meta'><span>" + t.id + ", " + esc(shiftName(t.shiftId)) + "</span><span>Arrives " + u.formatTime(info.eta, false) + "</span></div>" + (flags ? "<div>" + flags + "</div>" : "") + "</li>";
    }).join("") : "<li>No trips are on the road. Use the simulator or the overview to start one.</li>";

    var t = CS.state.tripById(selectedLiveTrip);
    if (!t) { $("#liveDetail").innerHTML = "<h3>Select a cab</h3><p class='muted'>Started trips appear here with their stops and riders.</p>"; return; }
    var info = CS.dash.liveInfo(t), rt = info.rt, mt = info.metrics || {};
    $("#liveDetail").innerHTML = "<div class='panel-head'><h3>" + esc(vb[t.vehicleId].registration) + "</h3>" + ui.statusChip(info.status) + "</div>" +
      "<dl class='kv'><div><dt>Driver</dt><dd>" + esc(drivers[t.driverId].name) + "</dd></div><div><dt>Expected arrival</dt><dd>" + u.formatTime(info.eta, false) + "</dd></div><div><dt>Planned arrival</dt><dd>" + u.formatTime(t.schedule.requiredArrival, false) + "</dd></div>" +
      "<div><dt>Last location</dt><dd>" + (rt ? u.formatTime(rt.lastUpdate, false) : "--") + "</dd></div><div><dt>Behind plan</dt><dd>" + (mt.delayMin !== undefined ? Math.max(0, Math.round(mt.delayMin)) + " min" : "--") + "</dd></div><div><dt>From route</dt><dd>" + (mt.deviationM !== undefined ? u.formatKm(mt.deviationM / 1000) : "--") + "</dd></div></dl>" +
      "<div class='progress'><i style='width:" + Math.round(info.progress * 100) + "%'></i></div>" +
      "<ol class='stop-list'>" + t.stops.map(function (s, i) {
        var done = rt && (i < rt.nextStop);
        return "<li class='" + (done ? "done" : "") + (rt && i === rt.nextStop && rt.status === "active" ? " next" : "") + "'><span class='sn'>" + (i + 1) + "</span><span>" + s.employeeIds.map(function (id) { return esc(emp[id].name) + " " + ui.statusChip(rt ? rt.pax[id] : "planned"); }).join("<br>") + "<br><span class='muted'>Pickup " + u.formatTime(t.schedule.pickups[i], false) + "</span></span><span></span></li>";
      }).join("") + "</ol>";
  }
  $("#liveList").addEventListener("click", function (e) { var li = e.target.closest("[data-live]"); if (li) { selectedLiveTrip = li.getAttribute("data-live"); renderLive(); var ll = maps.liveMap && maps.liveMap.sync.cabLatLng(selectedLiveTrip); if (ll) maps.liveMap.map.panTo(ll); } });
  $("#liveList").addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.closest("[data-live]")) e.target.click(); });

  // ================= ALERTS =================
  function alertItem(a) {
    var cls = a.status === "resolved" ? "ok" : a.severity === "critical" ? "crit" : "warn";
    var vb = vehicleById(), emp = u.byId(D().employees);
    var names = a.affectedEmployees.map(function (id) { return emp[id] ? emp[id].name : id; });
    return "<li class='" + cls + "'><div class='row'><b>" + ui.icon(a.type === "signal" ? "signal" : "alert", "width='16' height='16' style='display:inline;vertical-align:-3px'") + " " + esc(a.title) + "</b><span class='status " + (a.severity === "critical" ? "crit" : "warn") + "'>" + (a.severity === "critical" ? "Critical" : "Warning") + "</span></div>" +
      "<div>" + esc(a.message) + ". Cab " + esc(vb[a.vehicleId] ? vb[a.vehicleId].registration : a.vehicleId) + ", trip " + a.tripId + ".</div>" +
      "<div class='meta'>Found at " + u.formatTime(a.detectedAt, false) + ". " + (a.conditionActive ? "Still happening." : "Condition has stopped.") + " Status: " + a.status + ". " + names.length + " riders affected" + (names.length ? ": " + esc(names.join(", ")) : "") + ". ID " + a.id + "</div>" +
      (a.status !== "resolved" ? "<div class='toolbar'>" + (a.status === "active" ? "<button class='btn btn-small' data-ack='" + a.id + "'>Acknowledge</button>" : "") + "<button class='btn btn-small btn-ghost' data-resolve='" + a.id + "'" + (a.conditionActive ? " disabled title='You can resolve after the problem stops.'" : "") + ">Resolve</button><button class='btn btn-small btn-ghost' data-inspect='" + a.tripId + "'>Show on map</button></div>" : "") + "</li>";
  }
  function bindAlertButtons(root) {
    root.onclick = function (e) {
      var ack = e.target.closest("[data-ack]"), res = e.target.closest("[data-resolve]"), ins = e.target.closest("[data-inspect]");
      if (ins) { selectedLiveTrip = ins.getAttribute("data-inspect"); location.hash = "live"; return; }
      if (!ack && !res) return;
      var alerts = CS.state.fresh("alerts");
      var id = (ack || res).getAttribute(ack ? "data-ack" : "data-resolve");
      var a = alerts.filter(function (x) { return x.id === id; })[0];
      if (!a) return;
      if (ack) { a.status = "acknowledged"; a.ackAt = S().clock; }
      if (res) {
        if (a.conditionActive) { ui.toast("The problem is still happening. Resolve it after it stops.", "warn"); return; }
        a.status = "resolved"; a.resolvedAt = S().clock;
      }
      CS.state.save("alerts", alerts);
    };
  }
  function renderAlerts() {
    var list = A().slice().sort(function (x, y) { return y.detectedReal - x.detectedReal; }).filter(function (a) {
      return alertFilter === "all" || (alertFilter === "open" ? a.status !== "resolved" : a.status === "resolved");
    });
    $$("[data-afilter]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-afilter") === alertFilter ? "true" : "false"); });
    $("#alertList").innerHTML = list.length ? list.map(alertItem).join("") : "<li class='ok'>No alerts here.</li>";
    bindAlertButtons($("#alertList"));
  }
  $$("[data-afilter]").forEach(function (b) { b.addEventListener("click", function () { alertFilter = b.getAttribute("data-afilter"); renderAlerts(); }); });
  function updateAlertBadge() {
    var open = A().filter(function (a) { return a.status === "active"; }).length;
    var badge = $("#navAlertCount");
    badge.hidden = !open; badge.textContent = open;
  }

  // ================= ANALYTICS =================
  var charts = {};
  function chartColors() {
    return { text: CS.theme.token("--text"), line: CS.theme.token("--line"), ink: CS.theme.token("--text"), lime: "#DFFF00", amber: CS.theme.token("--amber"), red: CS.theme.token("--red"), muted: CS.theme.token("--text-2") };
  }
  function renderAnalytics() {
    var a = CS.analytics.compute(D(), P(), S(), A());
    var pct = function (v) { return v === null ? "No data yet" : v + "%"; };
    $("#anStats").innerHTML = [
      ["Allocation rate", pct(a.allocationRate)], ["Without a cab", a.unallocated], ["Fleet use", pct(a.fleetUse)], ["Seats filled", pct(a.seatOccupancy)],
      ["Cabs needed", a.vehiclesRequired], ["Total distance", a.totalKm + " km"], ["Average trip", a.avgDurationMin === null ? "--" : a.avgDurationMin + " min"],
      ["Completed trips", a.completedTrips], ["Delayed trips", a.delayedTrips], ["Route deviations", a.deviations], ["On time", a.completedTrips ? pct(a.onTimeRate) : "No completed trips yet"]
    ].map(function (s) { return "<div class='stat'>" + statValueHTML(s[1]) + "<span>" + esc(s[0]) + "</span></div>"; }).join("");
    if (!window.Chart) { $("#chAlertsBox").innerHTML = "<div class='chart-empty'>Charts could not load. The numbers above are still correct.</div>"; return; }
    var c = chartColors();
    Chart.defaults.color = c.muted; Chart.defaults.borderColor = c.line; Chart.defaults.font.family = "Space Grotesk, sans-serif"; Chart.defaults.font.weight = 600;
    var shiftData = { labels: a.byShift.map(function (s) { return s.name; }), datasets: [{ label: "Riders", data: a.byShift.map(function (s) { return s.riders; }), backgroundColor: c.ink }, { label: "Seats", data: a.byShift.map(function (s) { return s.seats; }), backgroundColor: c.lime, borderColor: c.ink, borderWidth: 1 }] };
    var counts = Object.keys(CS.detection.TYPES).map(function (t) { return A().filter(function (x) { return x.type === t; }).length; });
    var alertData = { labels: Object.keys(CS.detection.TYPES).map(function (t) { return CS.detection.TYPES[t]; }), datasets: [{ data: counts, backgroundColor: [c.amber, c.red, c.ink, c.muted], borderColor: CS.theme.token("--surface"), borderWidth: 2 }] };
    var manual = CS.analytics.manualBaseline(D(), CS.state.settings());
    var auto = CS.analytics.automatedEstimateKm(P(), D());
    $("#cmpNote").textContent = "Same riders, same cabs, same distance method (straight line x " + CS.distance.ROAD_FACTOR + "). Manual list: riders taken in ID order for each shift and workplace, " + manual.trips + " trips, " + manual.riders + " riders. CabSense: " + P().trips.length + " trips, " + Object.keys(P().assignments).length + " riders.";
    var cmpData = { labels: ["Manual list", "CabSense plan"], datasets: [{ label: "Total km", data: [manual.totalKm, auto], backgroundColor: [c.muted, c.lime], borderColor: c.ink, borderWidth: 1 }] };
    function upsert(key, id, type, chartData, options) {
      if (charts[key]) { charts[key].data = chartData; charts[key].options = options; charts[key].update("none"); return; }
      charts[key] = new Chart($(id), { type: type, data: chartData, options: options });
    }
    upsert("shift", "#chShift", "bar", shiftData, { maintainAspectRatio: false, animation: false, plugins: { legend: { labels: { color: c.text } } }, scales: { x: { ticks: { color: c.text } }, y: { ticks: { color: c.text }, beginAtZero: true } } });
    if (counts.every(function (n) { return n === 0; })) {
      if (charts.alerts) { charts.alerts.destroy(); delete charts.alerts; }
      $("#chAlertsBox").innerHTML = "<div class='chart-empty'>No alerts yet. Simulate a delay or a deviation to fill this chart.</div>";
    } else {
      if (!$("#chAlerts")) $("#chAlertsBox").innerHTML = "<canvas id='chAlerts' aria-label='Alerts by type'></canvas>";
      upsert("alerts", "#chAlerts", "doughnut", alertData, { maintainAspectRatio: false, animation: false, plugins: { legend: { position: "right", labels: { color: c.text } } } });
    }
    upsert("cmp", "#chCompare", "bar", cmpData, { indexAxis: "y", maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (ctx) { return ctx.raw + " km"; } } } }, scales: { x: { ticks: { color: c.text }, beginAtZero: true }, y: { ticks: { color: c.text } } } });
  }
  CS.theme.onChange(function () { if (router.current() === "analytics") renderAnalytics(); });

  // ================= SIMULATOR =================
  function fillTripSelect() {
    var sel = $("#simTrip"), keep = sel.value, vb = vehicleById(), sim = S();
    var demo = CS.state.tripById((CS.state.assignmentFor("E0001") || {}).tripId);
    sel.innerHTML = P().trips.map(function (t) {
      var rt = sim.trips[t.id];
      return "<option value='" + t.id + "'>" + t.id + ", " + esc(vb[t.vehicleId].registration) + ", " + u.plural(t.passengerIds.length, "rider") + ", " + u.formatTime(t.schedule.pickups[0], false) + (demo && demo.id === t.id ? " (demo rider and driver)" : "") + (rt ? ", " + rt.status : "") + "</option>";
    }).join("");
    // A new plan has new trips: go back to the demo trip instead of keeping an old choice.
    var planStamp = P().generatedAt;
    if (sel._planStamp !== planStamp) { keep = null; sel._planStamp = planStamp; }
    if (keep && CS.state.tripById(keep)) sel.value = keep; else if (demo) sel.value = demo.id;
  }
  function renderSimulator() {
    fillTripSelect();
    var speedSel = $("#simSpeed"), speedNow = S().speed || CS.state.DEFAULT_SETTINGS.speed;
    // Option values are rounded (0.3333), so pick the closest one.
    speedSel.value = Array.prototype.slice.call(speedSel.options).reduce(function (best, o) { return Math.abs(o.value - speedNow) < Math.abs(best.value - speedNow) ? o : best; }).value;
    var trip = CS.state.tripById($("#simTrip").value), sim = S();
    var rt = trip && sim.trips[trip.id];
    var setLabel = function (key, on, offText, onText) { var b = $("[data-sim='" + key + "']"); b.textContent = on ? onText : offText; b.classList.toggle("btn-lime", !!on); };
    setLabel("traffic", rt && rt.speedFactor < 1, "Simulate delay", "Clear traffic");
    setLabel("detour", rt && rt.detour.on, "Simulate route deviation", "Return to route");
    setLabel("signal", rt && rt.signalLost, "Simulate lost signal", "Restore signal");
    var mt = (rt && rt.metrics) || {};
    var st = CS.state.settings();
    var unavailable = D().vehicles.filter(function (v) { return !v.available; }).length;
    $("#simReadout").innerHTML = "<h3>What the monitor calculates</h3>" +
      "<dl class='kv'><div><dt>Clock</dt><dd>" + (sim.clock === null ? "--" : u.formatTime(sim.clock)) + "</dd></div><div><dt>State</dt><dd>" + (sim.clock === null ? "Not started" : sim.running ? "Running" : "Paused") + "</dd></div>" +
      "<div><dt>Dataset</dt><dd>" + esc(D().datasetName === "full" ? "Full (500)" : "Small (140)") + "</dd></div><div><dt>Cabs off duty</dt><dd>" + unavailable + "</dd></div></dl>" +
      (trip ? "<h3>Trip " + trip.id + "</h3><dl class='kv'>" +
        "<div><dt>Status</dt><dd>" + (rt ? rt.status : "Not started") + "</dd></div>" +
        "<div><dt>Driven</dt><dd>" + (rt ? u.formatKm(rt.progressKm) + " of " + u.formatKm(rt.totalKm) : "--") + "</dd></div>" +
        "<div><dt>Behind plan</dt><dd>" + (mt.delayMin !== undefined ? mt.delayMin.toFixed(1) + " min (alert above " + st.delayThresholdMin + ")" : "--") + "</dd></div>" +
        "<div><dt>Distance from route</dt><dd>" + (mt.deviationM !== undefined ? mt.deviationM + " m (alert above " + st.deviationThresholdM + " m for " + st.deviationSustainMin + " min)" : "--") + "</dd></div>" +
        "<div><dt>Since last location</dt><dd>" + (mt.gapMin !== undefined ? mt.gapMin.toFixed(1) + " min (alert above " + st.signalTimeoutMin + ")" : "--") + "</dd></div>" +
        "<div><dt>Arrival vs shift start</dt><dd>" + (mt.lateMin !== undefined ? (mt.lateMin > 0 ? mt.lateMin.toFixed(1) + " min late" : Math.abs(mt.lateMin).toFixed(1) + " min early") : "--") + "</dd></div></dl>" : "") +
      "<p style='opacity:.75'>Recent events</p><ul class='list' style='max-height:240px;overflow:auto'>" + sim.events.slice(-8).reverse().map(function (ev) { return "<li style='background:transparent;border-color:" + (ev.kind === "alert" ? "var(--red)" : "var(--lime)") + "'><span>" + esc(ev.text) + "</span><span class='meta' style='color:inherit;opacity:.7'>" + u.formatTime(ev.at, false) + "</span></li>"; }).join("") + "</ul>";
  }
  $("#simTrip").addEventListener("change", renderSimulator);
  $("#simSpeed").addEventListener("change", function () { CS.sim.setSpeed(parseFloat(this.value)); updateAll(); });
  $$("[data-sim]").forEach(function (b) {
    b.addEventListener("click", function () {
      var id = $("#simTrip").value, rt = S().trips[id], r = { ok: true };
      var act = b.getAttribute("data-sim");
      if (act === "start") r = CS.sim.startTrip(id);
      if (act === "complete") r = CS.sim.completeTrip(id);
      if (act === "traffic") r = CS.sim.setTraffic(id, !(rt && rt.speedFactor < 1));
      if (act === "detour") r = CS.sim.setDetour(id, !(rt && rt.detour.on));
      if (act === "signal") r = CS.sim.setSignal(id, !(rt && rt.signalLost));
      if (act === "pause") r = CS.sim.setRunning(false);
      if (act === "resume") r = CS.sim.setRunning(true);
      if (!r.ok) ui.toast(r.message, "warn");
      else if (act === "start") ui.toast("Trip started. Watch it in Live tracking.");
      updateAll();
    });
  });

  // ---------- shared actions (buttons with data-action, on any view) ----------
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-action]"); if (!b) return;
    var act = b.getAttribute("data-action");
    if (act === "generate") {
      if (CS.state.hasActiveTrips() && !window.confirm("Trips are running. A new plan stops the simulation and clears alerts. Continue?")) return;
      var plan = CS.state.regeneratePlan();
      ui.toast("Plan generated: " + plan.trips.length + " trips, " + plan.unallocated.length + " riders without a cab.");
      autoRoadRoutes();
    }
    if (act === "start-shift" || act === "start-sim-shift") {
      var r = CS.sim.startShift(act === "start-shift" ? $("#ovShift").value : $("#simShift").value);
      ui.toast(r.ok ? r.message + " Open Live tracking to follow them." : r.message, r.ok ? "" : "warn");
    }
    if (act === "reset" || act === "load-small" || act === "load-full") {
      if (act === "reset" && !window.confirm("Reset the demo? All changes, trips and alerts are cleared.")) return;
      CS.state.resetDemo(act === "load-full" ? "full" : act === "load-small" ? "small" : (D().datasetName || "small"));
      [$("#ovShift"), $("#osrmShift"), $("#simShift")].forEach(function (s) { fillShiftSelect(s); });
      fillShiftSelect($("#empShift"), true);
      Object.keys(maps).forEach(function (k) { maps[k].sync.reset(); });
      ui.toast(act === "reset" ? "Demo reset." : "Demo data loaded and plan generated.");
      autoRoadRoutes();
    }
    if (act === "capacity") {
      var r2 = CS.state.updateData(function (data) {
        var keep = Math.max(1, Math.floor(data.vehicles.length * 0.4));
        data.vehicles.forEach(function (v, i) { v.available = i < keep; });
      });
      if (!r2.ok) { ui.toast(r2.message, "warn"); return; }
      planSub = "unalloc";
      ui.toast("Only 40% of cabs are available now. The plan was made again. " + P().unallocated.length + " riders have no cab.", "warn");
      location.hash = "planner";
    }
    if (act === "restore") {
      var r3 = CS.state.updateData(function (data) { data.vehicles.forEach(function (v) { v.available = true; }); });
      ui.toast(r3.ok ? "All cabs are available again. Plan updated." : r3.message, r3.ok ? "" : "warn");
    }
    updateAll();
  });
  $("#playPause").addEventListener("click", function () {
    var r = CS.sim.setRunning(!S().running);
    if (!r.ok) ui.toast(r.message, "warn");
    updateAll();
  });

  // ================= SETTINGS =================
  function renderSettings() {
    var s = CS.state.settings();
    $("#setDelay").value = s.delayThresholdMin; $("#setDev").value = s.deviationThresholdM; $("#setSustain").value = s.deviationSustainMin;
    $("#setSignal").value = s.signalTimeoutMin; $("#setDwell").value = s.dwellMin; $("#setRadius").value = s.groupRadiusKm;
  }
  $("#settingsForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var vals = { delayThresholdMin: +$("#setDelay").value, deviationThresholdM: +$("#setDev").value, deviationSustainMin: +$("#setSustain").value, signalTimeoutMin: +$("#setSignal").value, dwellMin: +$("#setDwell").value, groupRadiusKm: +$("#setRadius").value };
    var bad = Object.keys(vals).filter(function (k) { return isNaN(vals[k]) || vals[k] < 0; });
    if (bad.length || vals.delayThresholdMin < 1 || vals.deviationThresholdM < 50 || vals.groupRadiusKm <= 0) { ui.toast("Check the values. Use positive numbers.", "warn"); return; }
    CS.state.saveSettings(vals);
    ui.toast("Settings saved.");
  });

  // ---------- road routes for the demo trips (once per plan, in the background) ----------
  function autoRoadRoutes() {
    var plan = P();
    if (plan.osrmTried) return;
    plan.osrmTried = true;
    CS.state.save("plan", plan, true);
    var ids = [];
    var d = CS.state.tripById((CS.state.assignmentFor("E0001") || {}).tripId); if (d) ids.push(d.id);
    var e = CS.state.assignmentFor("E0001"); if (e && ids.indexOf(e.tripId) === -1) ids.push(e.tripId);
    fetchRoadRoutes(ids, "the demo trips");
  }

  // ================= render loop =================
  var renderers = { overview: renderOverview, employees: renderEmployees, shifts: renderShifts, fleet: renderFleet, planner: renderPlanner, live: renderLive, alerts: renderAlerts, analytics: renderAnalytics, simulator: renderSimulator, settings: renderSettings };
  var liveViews = { overview: 1, live: 1, alerts: 1, simulator: 1, analytics: 1, fleet: 1 };
  var router = CS.dash.router(Object.keys(renderers), function (name) {
    renderers[name]();
    if (name === "planner" && planSub === "routes") renderRouteDetail();
  });
  function updateAll() {
    CS.dash.updateClock(S());
    updateAlertBadge();
    var name = router.current();
    // Don't redraw a form while the user is typing in it.
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest("#view-" + name + " form")) return;
    renderers[name]();
  }
  var lastRender = 0;
  CS.sim.onTick(function (sim) {
    CS.dash.updateClock(sim);
    updateAlertBadge();
    var name = router.current();
    if (!liveViews[name]) return;
    if (name === "live" || name === "overview") {
      // maps move every tick; side panels refresh about once a second
      if (name === "live") { renderLive(); } else { syncOverviewMap(); }
    }
    if (Date.now() - lastRender > 1000) { lastRender = Date.now(); if (name !== "live") updateAll(); }
  });
  CS.state.onChange(function (names) {
    if (names.indexOf("data") !== -1 || names.indexOf("plan") !== -1) { fillShiftSelect($("#empShift"), true); updateAll(); return; }
    // Only simulation or alert changes (often from another tab): refresh live views, at most once a second.
    if (!liveViews[router.current()] || Date.now() - lastRender < 1000) { CS.dash.updateClock(S()); updateAlertBadge(); return; }
    lastRender = Date.now();
    updateAll();
  });
  CS.theme.onChange(function () { Object.keys(maps).forEach(function (k) { maps[k].sync.reset(); }); updateAll(); });
  updateAll();
  autoRoadRoutes();
})();
