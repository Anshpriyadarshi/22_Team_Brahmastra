/*
  storage.js
  Safe wrappers around LocalStorage and SessionStorage.
  If storage is blocked (private mode, full disk) the app keeps working in memory
  for this tab and shows a notice instead of crashing.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.storage = (function () {
  var memory = { local: {}, session: {} };
  var available = { local: test("localStorage"), session: test("sessionStorage") };

  function test(name) {
    try {
      var s = window[name];
      s.setItem("cs.test", "1"); s.removeItem("cs.test");
      return true;
    } catch (e) { return false; }
  }

  function area(kind) { return kind === "session" ? window.sessionStorage : window.localStorage; }

  function getJSON(key, kind) {
    kind = kind || "local";
    try {
      var raw = available[kind] ? area(kind).getItem(key) : memory[kind][key];
      if (raw === null || raw === undefined) return null;
      return JSON.parse(raw);
    } catch (e) {
      // Invalid saved data: drop it so the app can rebuild a clean copy.
      remove(key, kind);
      return null;
    }
  }

  function setJSON(key, value, kind) {
    kind = kind || "local";
    var raw = JSON.stringify(value);
    if (available[kind]) {
      try { area(kind).setItem(key, raw); return true; } catch (e) { memory[kind][key] = raw; return false; }
    }
    memory[kind][key] = raw;
    return false;
  }

  function remove(key, kind) {
    kind = kind || "local";
    try { if (available[kind]) area(kind).removeItem(key); } catch (e) { /* ignore */ }
    delete memory[kind][key];
  }

  return { getJSON: getJSON, setJSON: setJSON, remove: remove, available: available };
})();
