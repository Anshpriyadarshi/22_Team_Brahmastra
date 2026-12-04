/*
  auth.js
  DEMONSTRATION SIGN-IN ONLY. THIS IS NOT SECURE AUTHENTICATION.
  Everything runs in the browser, so anyone can read the code and the stored data.

  - Raw passwords are never stored. We store a simple FNV-1a hash of "email:password".
    FNV-1a is a fast checksum, NOT a secure password hash. It only keeps plain text
    out of LocalStorage for this demo.
  - The session lives in SessionStorage, so each browser tab can be signed in as a
    different role (judges can open manager, employee and driver side by side).
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.auth = (function () {
  var USERS_KEY = "cs.users";
  var SESSION_KEY = "cs.session";
  var DEMO_PASSWORD = "demo1234"; // fictional, shown on the login page
  var HOME = { manager: "manager.html", employee: "employee.html", driver: "driver.html" };

  function hash(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16);
  }

  function normalise(email) { return String(email || "").trim().toLowerCase(); }

  function demoAccounts() {
    return ((window.CABSENSE_DATA && window.CABSENSE_DATA.demoAccounts) || []).map(function (a) {
      return Object.assign({ demo: true, hash: hash(a.email + ":" + DEMO_PASSWORD) }, a);
    });
  }

  function users() {
    return demoAccounts().concat(CS.storage.getJSON(USERS_KEY) || []);
  }

  function findUser(email) {
    email = normalise(email);
    return users().filter(function (u) { return u.email === email; })[0] || null;
  }

  function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email); }

  function login(email, password) {
    email = normalise(email);
    if (!email || !password) return { ok: false, message: "Enter your email and password." };
    if (!validEmail(email)) return { ok: false, message: "Enter a valid email address." };
    var user = findUser(email);
    if (!user || user.hash !== hash(email + ":" + password)) return { ok: false, message: "Incorrect email or password." };
    if (user.demo && user.role === "driver") user = linkDemoDriver(user);
    startSession(user);
    return { ok: true, redirect: HOME[user.role] };
  }

  // The demo driver drives the demo employee's cab (see CS.state.demoDriverId).
  function linkDemoDriver(user) {
    try {
      CS.state.ensure();
      var id = CS.state.demoDriverId();
      var d = CS.utils.byId(CS.state.data().drivers)[id];
      return Object.assign({}, user, { linkedId: id, name: d ? d.name : user.name });
    } catch (e) { return user; }
  }

  function loginDemo(role) {
    var user = demoAccounts().filter(function (a) { return a.role === role; })[0];
    if (!user) return { ok: false, message: "Demo account not found." };
    if (role === "driver") user = linkDemoDriver(user);
    startSession(user);
    return { ok: true, redirect: HOME[role] };
  }

  function signup(form) {
    var email = normalise(form.email);
    var name = String(form.name || "").trim();
    var errors = {};
    if (name.length < 2) errors.name = "Enter your full name.";
    if (!validEmail(email)) errors.email = "Enter a valid email address.";
    else if (findUser(email)) errors.email = "This email already has a demo account. Log in instead.";
    if (!form.password || form.password.length < 6) errors.password = "Use at least 6 characters.";
    if (form.confirm !== form.password) errors.confirm = "The passwords do not match.";
    if (!HOME[form.role]) errors.role = "Choose a role.";
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    // New employees and drivers get a record in the shared data so they appear for the manager.
    var linkedId = null;
    if (form.role === "employee" || form.role === "driver") {
      CS.state.ensure();
      var data = CS.utils.clone(CS.state.data());
      if (form.role === "employee") {
        var maxE = data.employees.reduce(function (m, e) { return Math.max(m, parseInt(e.id.slice(1), 10) || 0); }, 0);
        linkedId = "E" + String(maxE + 1).padStart(4, "0");
        data.employees.push({ id: linkedId, name: name, department: "Not set", shiftId: data.shifts[0].id, workplaceId: data.workplaces[0].id, address: "Pickup location not set", lat: null, lng: null, transportRequired: true });
      } else {
        var maxD = data.drivers.reduce(function (m, d) { return Math.max(m, parseInt(d.id.slice(1), 10) || 0); }, 0);
        linkedId = "D" + String(maxD + 1).padStart(3, "0");
        data.drivers.push({ id: linkedId, name: name, phone: "Not set", licence: "Not set" });
      }
      // Saving records does not need a new plan: the new person has no location or cab yet.
      CS.state.save("data", data);
      var plan = CS.state.plan();
      if (form.role === "employee" && plan) {
        plan.unallocated.push({ employeeId: linkedId, reason: "Pickup location is missing or invalid. Add a valid pickup location." });
        CS.state.save("plan", plan);
      }
    }

    var saved = CS.storage.getJSON(USERS_KEY) || [];
    var user = { email: email, name: name, role: form.role, linkedId: linkedId, hash: hash(email + ":" + form.password), created: Date.now() };
    saved.push(user);
    CS.storage.setJSON(USERS_KEY, saved);
    startSession(user);
    return { ok: true, redirect: HOME[form.role] };
  }

  function startSession(user) {
    CS.storage.setJSON(SESSION_KEY, { email: user.email, name: user.name, role: user.role, linkedId: user.linkedId, demo: !!user.demo, started: Date.now() }, "session");
  }

  function session() { return CS.storage.getJSON(SESSION_KEY, "session"); }

  function logout() {
    CS.storage.remove(SESSION_KEY, "session");
    window.location.href = "login.html?signedout=1";
  }

  // Dashboards call this first. Wrong role: send the user to their own dashboard.
  function require(role) {
    var s = session();
    if (!s) { window.location.replace("login.html?next=" + role); return null; }
    if (s.role !== role) { window.location.replace(HOME[s.role] + "?denied=" + role); return null; }
    return s;
  }

  return { DEMO_PASSWORD: DEMO_PASSWORD, HOME: HOME, login: login, loginDemo: loginDemo, signup: signup, session: session, logout: logout, require: require, demoAccounts: demoAccounts };
})();
