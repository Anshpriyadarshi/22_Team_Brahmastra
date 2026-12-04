/*
  utils.js
  Small helpers shared by every page. Everything lives on one global object, CS,
  so plain <script> tags can share code without a build tool.
  The same files also run in Node for the tests in /tests.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS = (typeof window !== "undefined" ? window : globalThis).CS || {};

CS.utils = {
  // Times in CabSense are "service minutes": minutes after midnight (IST) of the demo service day.
  // A negative value means the previous day. 1440 or more means the next day.
  formatTime: function (minutes, showDay) {
    if (minutes === null || minutes === undefined || isNaN(minutes)) return "--";
    var whole = Math.round(minutes);
    var dayOffset = Math.floor(whole / 1440);
    var inDay = ((whole % 1440) + 1440) % 1440;
    var h24 = Math.floor(inDay / 60);
    var mins = inDay % 60;
    var suffix = h24 < 12 ? "AM" : "PM";
    var h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    var text = h12 + ":" + String(mins).padStart(2, "0") + " " + suffix;
    if (showDay !== false) {
      if (dayOffset < 0) text += " (previous day)";
      if (dayOffset > 0) text += " (next day)";
    }
    return text;
  },

  // "HH:MM" from an <input type="time"> into minutes.
  parseTimeInput: function (value) {
    var parts = String(value || "").split(":");
    if (parts.length < 2) return null;
    var h = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  },

  toTimeInput: function (minutes) {
    var inDay = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return String(Math.floor(inDay / 60)).padStart(2, "0") + ":" + String(inDay % 60).padStart(2, "0");
  },

  formatDuration: function (minutes) {
    var m = Math.round(minutes);
    if (m < 60) return m + " min";
    return Math.floor(m / 60) + " h " + (m % 60) + " min";
  },

  formatKm: function (km) {
    if (km === null || km === undefined || isNaN(km)) return "--";
    if (km < 1) return Math.round(km * 1000) + " m";
    return km.toFixed(1) + " km";
  },

  percent: function (part, whole) {
    // Returns null when the denominator is zero, so the UI can show "No data yet".
    if (!whole) return null;
    return Math.round((part / whole) * 1000) / 10;
  },

  escape: function (text) {
    return String(text === null || text === undefined ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  },

  // Simulation speed as words: 1/3 -> "1 min per 3 s", 2 -> "2 min per s".
  speedLabel: function (speed) {
    if (!speed) return "";
    if (speed < 1) return "1 min per " + Math.round(1 / speed) + " s";
    return Math.round(speed * 10) / 10 + " min per s";
  },

  plural: function (count, word) {
    return count + " " + word + (count === 1 ? "" : "s");
  },

  uid: function (prefix) {
    return prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  },

  clone: function (value) {
    return JSON.parse(JSON.stringify(value));
  },

  byId: function (list) {
    var map = {};
    for (var i = 0; i < list.length; i++) map[list[i].id] = list[i];
    return map;
  },

  isValidCoord: function (lat, lng) {
    return typeof lat === "number" && typeof lng === "number" && isFinite(lat) && isFinite(lng) &&
      lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !(lat === 0 && lng === 0);
  },

  prefersReducedMotion: function () {
    return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
};
