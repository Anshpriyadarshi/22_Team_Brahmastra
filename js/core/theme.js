/*
  theme.js
  Light is the default. The saved choice is applied by a tiny inline script in each
  page <head> BEFORE the first paint, so there is no flash of the wrong theme.
  This file adds the toggle buttons and tells charts and maps when the theme changes.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.theme = (function () {
  var listeners = [];

  function current() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function set(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    CS.storage.setJSON("cs.theme", theme);
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
      btn.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    });
    listeners.forEach(function (fn) { try { fn(theme); } catch (e) { console.error(e); } });
  }

  function toggle() { set(current() === "dark" ? "light" : "dark"); }

  // Read a CSS colour token, for libraries (Chart.js, Leaflet) that need real values.
  function token(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function init() {
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.addEventListener("click", toggle);
    });
    set(current());
    // Another tab changed the theme.
    window.addEventListener("storage", function (e) {
      if (e.key === "cs.theme" && e.newValue) {
        try { var t = JSON.parse(e.newValue); if (t !== current()) set(t); } catch (err) { /* ignore */ }
      }
    });
  }

  return { current: current, set: set, toggle: toggle, token: token, init: init, onChange: function (fn) { listeners.push(fn); } };
})();
