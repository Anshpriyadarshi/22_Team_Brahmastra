/*
  ui.js
  Shared interface pieces: original line icons, the logo, toasts and small DOM helpers.
  Icons are simple hand-drawn SVG paths (24 x 24 grid, 2px stroke).
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.ui = (function () {
  var P = {
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c2 .8 3.2 2.6 3.6 5.2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    cab: '<path d="M4 16V11l2-5h12l2 5v5"/><path d="M3 16h18v3H3z"/><path d="M9 3h6v3H9z"/><circle cx="7.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/><path d="M4 11h16"/>',
    route: '<circle cx="6" cy="5" r="2.5"/><rect x="15.5" y="16.5" width="5" height="5"/><path d="M6 7.5v2a4 4 0 004 4h4a4 4 0 014 4v-1"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    menu: '<path d="M3 7h18M3 12h18M3 17h18"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    signal: '<path d="M2 9a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0"/><path d="M3 3l18 18"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0114 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    refresh: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'
  };

  /*
    Theme icon: one SVG that morphs. A circle is the sun core; a second circle in a
    mask "bites" it into a crescent moon in dark mode; rays shrink away and two small
    stars appear. The movement is done in CSS (base.css, .theme-icon rules).
  */
  var themeCount = 0;
  function themeIcon() {
    var id = "tm" + (++themeCount);
    var rays = "";
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, x1 = 12 + Math.cos(a) * 8.6, y1 = 12 + Math.sin(a) * 8.6, x2 = 12 + Math.cos(a) * 10.8, y2 = 12 + Math.sin(a) * 10.8;
      rays += '<line x1="' + x1.toFixed(2) + '" y1="' + y1.toFixed(2) + '" x2="' + x2.toFixed(2) + '" y2="' + y2.toFixed(2) + '"/>';
    }
    return '<svg class="theme-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<mask id="' + id + '"><rect x="-4" y="-4" width="32" height="32" fill="#fff"/><circle class="ti-cut" cx="17.5" cy="6.5" r="7" fill="#000"/></mask>' +
      '<circle class="ti-core" cx="12" cy="12" r="8.2" fill="currentColor" mask="url(#' + id + ')"/>' +
      '<g class="ti-rays" stroke="currentColor" stroke-width="2" stroke-linecap="round">' + rays + "</g>" +
      '<g class="ti-stars" fill="currentColor"><path d="M19.5 2.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/><circle cx="21.6" cy="9.4" r=".9"/></g></svg>';
  }

  function icon(name, extra) {
    if (name === "theme") return themeIcon();
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra ? " " + extra : "") + ">" + (P[name] || "") + "</svg>";
  }

  /*
    The CabSense mark: a route line that bends into an "S", starting at a lime pickup
    dot and ending at a solid workplace block. Shared rides, one destination.
  */
  function logoMark(cls) {
    return '<svg class="logo-mark ' + (cls || "") + '" viewBox="0 0 40 40" aria-hidden="true">' +
      '<path class="lm-route" d="M9 8.5h15a6.5 6.5 0 010 13H16a6.5 6.5 0 000 13h14" fill="none" stroke-width="4.2" stroke-linecap="square"/>' +
      '<circle class="lm-dot" cx="9" cy="8.5" r="5" stroke-width="2.6"/>' +
      '<rect class="lm-end" x="27.5" y="29.5" width="10" height="10"/></svg>';
  }

  function logo(href, compact) {
    return '<a class="logo" href="' + (href || "index.html") + '" aria-label="CabSense home">' + logoMark() +
      (compact ? "" : '<span class="logo-word">Cab<b>Sense</b></span>') + "</a>";
  }

  function toast(message, kind) {
    var wrap = document.querySelector(".toast-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "toast-wrap";
      wrap.setAttribute("role", "status");
      wrap.setAttribute("aria-live", "polite");
      document.body.appendChild(wrap);
    }
    var t = document.createElement("div");
    t.className = "toast " + (kind || "");
    t.textContent = message;
    wrap.appendChild(t);
    setTimeout(function () { t.remove(); }, 4200);
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // Fill all [data-icon="name"] placeholders and [data-logo] slots on the page.
  function hydrate(root) {
    $$("[data-icon]", root).forEach(function (el) { if (!el.firstElementChild) el.innerHTML = icon(el.getAttribute("data-icon")); });
    $$("[data-logo]", root).forEach(function (el) { el.innerHTML = logo(el.getAttribute("data-logo") || "index.html", el.hasAttribute("data-compact")); });
  }

  function statusChip(status) {
    var map = {
      "scheduled": ["Scheduled", "muted"], "waiting": ["Waiting", "warn"], "on board": ["On board", "live"],
      "arrived": ["Arrived", "ok"], "absent": ["Absent", "crit"], "not picked up": ["Not picked up", "crit"],
      "unassigned": ["Not assigned", "muted"], "active": ["On the road", "live"], "completed": ["Completed", "ok"],
      "planned": ["Planned", "muted"], "picked": ["Picked up", "ok"]
    };
    var m = map[status] || [status, "muted"];
    return '<span class="status ' + m[1] + '">' + m[0] + "</span>";
  }

  return { icon: icon, logoMark: logoMark, logo: logo, toast: toast, $: $, $$: $$, hydrate: hydrate, statusChip: statusChip };
})();
