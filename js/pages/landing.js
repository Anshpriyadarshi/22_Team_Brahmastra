/*
  landing.js
  Homepage behaviour:
    - menu, theme, nav
    - hero city illustration (Anime.js draws routes and moves cabs)
    - pinned scroll story (GSAP ScrollTrigger)
    - live numbers and the "Try it" showcase use the REAL planner and scheduler
*/
(function () {
  var ui = CS.ui;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var hasAnime = typeof window.anime === "function";
  var reduced = CS.utils.prefersReducedMotion();
  var SVGNS = "http://www.w3.org/2000/svg";
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  ui.hydrate();
  CS.theme.init();

  // ---------- real data for live numbers ----------
  var plan = null, data = null;
  try {
    CS.state.ensure();
    plan = CS.state.plan();
    data = CS.state.data();
  } catch (e) { console.warn("Demo data unavailable", e); }

  function fillStats() {
    if (!plan || !data) return;
    var a = CS.analytics.compute(data, plan, CS.state.sim(), CS.state.alerts());
    var values = {
      assigned: a.assigned, trips: a.tripCount, shifts: data.shifts.length, ms: (plan.computeMs || 1) + " ms",
      groups: plan.groups.length, occupancy: (a.seatOccupancy === null ? "--" : Math.round(a.seatOccupancy) + "%"), unallocated: a.unallocated
    };
    ui.$$("[data-stat]").forEach(function (el) { el.textContent = values[el.getAttribute("data-stat")]; });
  }
  fillStats();

  // ---------- nav ----------
  var nav = ui.$(".site-nav");
  window.addEventListener("scroll", function () { nav.classList.toggle("is-solid", window.scrollY > 40); }, { passive: true });

  // ---------- full-screen menu ----------
  var menu = ui.$("#fullMenu"), menuBtn = ui.$("#menuBtn"), lastFocus = null, menuOpen = false;
  function openMenu() {
    if (menuOpen) return;
    menuOpen = true; lastFocus = document.activeElement;
    menu.hidden = false;
    document.body.classList.add("menu-open");
    document.body.style.overflow = "hidden";
    menuBtn.setAttribute("aria-expanded", "true"); menuBtn.setAttribute("aria-label", "Close menu");
    if (hasGsap && !reduced) {
      gsap.fromTo(menu, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "power4.inOut" });
      gsap.fromTo(menu.querySelectorAll(".fm-links a"), { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: "power4.out", stagger: 0.06, delay: 0.25 });
    } else { menu.style.clipPath = "none"; }
    setTimeout(function () { menu.querySelector("a").focus(); }, 50);
  }
  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    document.body.classList.remove("menu-open");
    document.body.style.overflow = "";
    menuBtn.setAttribute("aria-expanded", "false"); menuBtn.setAttribute("aria-label", "Open menu");
    var done = function () { menu.hidden = true; if (lastFocus) lastFocus.focus(); };
    if (hasGsap && !reduced) gsap.to(menu, { clipPath: "inset(0 0 100% 0)", duration: 0.55, ease: "power4.inOut", onComplete: done });
    else done();
  }
  menuBtn.addEventListener("click", function () { menuOpen ? closeMenu() : openMenu(); });
  ui.$("#menuClose").addEventListener("click", closeMenu);
  ui.$$("[data-close]", menu).forEach(function (a) { a.addEventListener("click", closeMenu); });
  document.addEventListener("keydown", function (e) {
    if (!menuOpen) return;
    if (e.key === "Escape") closeMenu();
    if (e.key === "Tab") { // keep focus inside the menu
      var items = ui.$$("a, button", menu).concat([menuBtn]);
      var i = items.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    }
  });

  // ---------- demo buttons ----------
  ui.$$("[data-demo]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var r = CS.auth.loginDemo(btn.getAttribute("data-demo"));
      if (r.ok) window.location.href = r.redirect; else ui.toast(r.message, "crit");
    });
  });

  // ---------- hero city illustration ----------
  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVGNS, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(node);
    return node;
  }
  var city = ui.$("#heroCity");
  var heroRoutes = [];
  (function buildCity() {
    el("path", { class: "river", d: "M1010 -60 C 930 160, 1060 300, 960 480 S 880 820, 990 1080" }, city);
    var roads = [
      "M-20 180 L1620 260", "M-20 520 L1620 430", "M-20 820 L1620 760", "M300 -20 L420 1020", "M640 -20 L560 1020",
      "M1220 -20 L1300 1020", "M1460 -20 L1400 1020", "M-20 340 L1620 620"
    ];
    roads.forEach(function (d, i) { el("path", { class: "road" + (i % 3 === 0 ? " major" : ""), d: d }, city); });
    for (var g = 0; g < 18; g++) el("path", { class: "road", d: "M" + (g * 95) + " -20 l" + (40 - (g % 5) * 18) + " 1040" }, city);
    var work = { x: 1240, y: 330 };
    var routes = [
      { d: "M1520 880 L1430 700 L1350 560 L1240 330", stops: [[1520, 880], [1430, 700], [1350, 560]], hot: true },
      { d: "M760 120 L900 210 L1060 260 L1240 330", stops: [[760, 120], [900, 210], [1060, 260]] },
      { d: "M1560 120 L1420 170 L1330 250 L1240 330", stops: [[1560, 120], [1420, 170], [1330, 250]] },
      { d: "M880 760 L1000 620 L1120 470 L1240 330", stops: [[880, 760], [1000, 620], [1120, 470]] }
    ];
    routes.forEach(function (r) {
      var path = el("path", { class: "route" + (r.hot ? " hot" : ""), d: r.d }, city);
      r.stops.forEach(function (s) { el("circle", { class: "stop", cx: s[0], cy: s[1], r: 13 }, city); });
      var cab = el("g", { class: "cab" }, city);
      el("rect", { x: -20, y: -12, width: 40, height: 24, rx: 4 }, cab);
      heroRoutes.push({ path: path, cab: cab });
    });
    el("rect", { class: "work", x: work.x - 26, y: work.y - 26, width: 52, height: 52 }, city);
  })();

  function animateCity() {
    if (!hasAnime || reduced) {
      heroRoutes.forEach(function (r) { var p = r.path.getPointAtLength(0); r.cab.setAttribute("transform", "translate(" + p.x + " " + p.y + ")"); });
      return;
    }
    // Anime.js: draw each route line, then drive a cab along it forever.
    anime({ targets: ui.$$(".route", city), strokeDashoffset: [anime.setDashoffset, 0], easing: "easeInOutQuart", duration: 1600, delay: anime.stagger(180) });
    anime({ targets: ui.$$(".stop", city), r: [0, 13], easing: "easeOutBack", duration: 600, delay: anime.stagger(60, { start: 500 }) });
    heroRoutes.forEach(function (r, i) {
      var p = anime.path(r.path);
      anime({ targets: r.cab, translateX: p("x"), translateY: p("y"), rotate: p("angle"), easing: "linear", duration: 9000 + i * 1700, delay: 1200 + i * 400, loop: true });
    });
  }

  // ---------- hero entrance ----------
  function heroIn() {
    animateCity();
    if (!hasGsap || reduced) return;
    gsap.from(".hero-title .word", { yPercent: 115, duration: 1.05, ease: "power4.out", stagger: 0.08 });
    gsap.from(".hero-side > *", { y: 24, autoAlpha: 0, duration: 0.8, ease: "power3.out", stagger: 0.1, delay: 0.35 });
    gsap.from(".hero-ticker > div", { yPercent: 100, duration: 0.7, ease: "power3.out", stagger: 0.06, delay: 0.5 });
    gsap.fromTo(".site-nav", { yPercent: -100 }, { yPercent: 0, duration: 0.7, ease: "power3.out", delay: 0.2, clearProps: "transform" });
  }
  CS.intro.run(heroIn);

  // ---------- story map (scroll) ----------
  var map = ui.$("#storyMap");
  var dots = [], groupsLayer = el("g", {}, map), routesLayer = el("g", {}, map), tagLayer = el("g", {}, map);
  var works = [{ x: 860, y: 140 }, { x: 900, y: 470 }];
  works.forEach(function (w) { el("rect", { class: "swork", x: w.x - 18, y: w.y - 18, width: 36, height: 36 }, map); });
  var clusterCentres = [[140, 120], [330, 80], [220, 300], [120, 480], [420, 260], [360, 520], [600, 120], [580, 400], [700, 560]];
  var times = ["7:42 AM", "7:58 AM", "8:03 AM", "1:21 PM", "8:11 AM", "1:34 PM", "8:19 AM", "1:12 PM", "9:26 PM"];
  var rand = (function (s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })(42);
  clusterCentres.forEach(function (c, ci) {
    var ring = el("circle", { class: "ring", cx: c[0], cy: c[1], r: 46, opacity: 0 }, groupsLayer);
    var wp = works[ci % 2 === 0 ? 0 : 1];
    var members = [];
    for (var m = 0; m < 5; m++) {
      var angle = (m / 5) * Math.PI * 2 + ci;
      var tx = c[0] + Math.cos(angle) * 24, ty = c[1] + Math.sin(angle) * 24;
      var sx = 30 + rand() * 820, sy = 30 + rand() * 560;
      var d = el("circle", { class: "dot" + (ci === 4 && m === 0 ? " hl" : ""), cx: 0, cy: 0, r: 7, transform: "translate(" + sx + " " + sy + ")" }, map);
      dots.push({ node: d, sx: sx, sy: sy, tx: tx, ty: ty });
      members.push([tx, ty]);
    }
    // Nearest-neighbour style path through the group, then to the workplace.
    var pts = members.slice().sort(function (a, b) { return a[0] - b[0]; }).concat([[wp.x, wp.y]]);
    var route = el("path", { class: "sroute", d: "M" + pts.map(function (p) { return p.join(" "); }).join(" L") }, routesLayer);
    var tag = el("g", { opacity: 0, transform: "translate(" + (c[0] - 40) + " " + (c[1] - 74) + ")" }, tagLayer);
    el("rect", { class: "stag", width: 80, height: 24 }, tag);
    var tt = el("text", { class: "stag-text", x: 40, y: 17, "text-anchor": "middle" }, tag);
    tt.textContent = times[ci];
    route._ring = ring; route._tag = tag;
  });
  var sroutes = ui.$$(".sroute", map);
  sroutes.forEach(function (p) { var len = p.getTotalLength(); p.style.strokeDasharray = len; p.style.strokeDashoffset = len; });

  var lines = ui.$$(".story-line");
  function setStep(step) { lines.forEach(function (l) { l.classList.toggle("is-on", +l.getAttribute("data-step") === step); }); }

  if (hasGsap && !reduced) {
    var mm = gsap.matchMedia();
    mm.add("(min-width: 769px)", function () {
      var tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: ".story-pin", start: "top top", end: "+=260%", pin: true, scrub: 0.6,
          onUpdate: function (self) {
            ui.$("#storyBar").style.transform = "scaleX(" + self.progress + ")";
            setStep(Math.min(3, Math.floor(self.progress * 4.2)));
          }
        }
      });
      buildStoryTimeline(tl);
      return function () { setStep(0); };
    });
    mm.add("(max-width: 768px)", function () {
      // Simpler on phones: play once when visible, no pinning.
      var tl = gsap.timeline({ scrollTrigger: { trigger: ".story-pin", start: "top 60%" }, onUpdate: function () { setStep(Math.min(3, Math.floor(tl.progress() * 4))); } });
      buildStoryTimeline(tl, true);
    });
  } else {
    dots.forEach(function (d) { d.node.setAttribute("transform", "translate(" + d.tx + " " + d.ty + ")"); });
    sroutes.forEach(function (p) { p.style.strokeDashoffset = 0; p._ring.setAttribute("opacity", 1); p._tag.setAttribute("opacity", 1); });
    lines.forEach(function (l) { l.classList.add("is-on"); l.style.position = "static"; });
  }

  function buildStoryTimeline(tl, timed) {
    var d = timed ? 0.8 : 1;
    tl.to({}, { duration: 0.6 }) // hold on the chaos
      .to(dots.map(function (x) { return x.node; }), {
        duration: d, stagger: 0.008,
        attr: { transform: function (i) { return "translate(" + dots[i].tx + " " + dots[i].ty + ")"; } }
      })
      .to(sroutes.map(function (p) { return p._ring; }), { attr: { opacity: 1 }, duration: 0.3, stagger: 0.03 }, "<0.4")
      .to(sroutes, { strokeDashoffset: 0, duration: d, stagger: 0.05 })
      .to(sroutes.map(function (p) { return p._tag; }), { attr: { opacity: 1 }, duration: 0.4, stagger: 0.05 })
      .to({}, { duration: 0.4 });
  }

  // ---------- marquee + how-it-works ----------
  if (hasGsap && !reduced) {
    gsap.to(".marquee-row", { xPercent: -30, ease: "none", scrollTrigger: { trigger: ".marquee", start: "top bottom", end: "bottom top", scrub: true } });
    var howPath = ui.$("#howPath");
    gsap.fromTo(howPath, { strokeDasharray: 1000, strokeDashoffset: 1000 }, { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: ".how-track", start: "top 70%", end: "bottom 70%", scrub: true } });
    ui.$$(".how-steps li").forEach(function (li) {
      ScrollTrigger.create({ trigger: li, start: "top 70%", end: "bottom 70%", toggleClass: "is-lit" });
    });
    // Kinetic headings: letters slide up as each section enters.
    ui.$$(".caps-title, .how h2, .roles h2, .explore h2").forEach(function (h) {
      gsap.from(h, { yPercent: 40, autoAlpha: 0, duration: 0.9, ease: "power4.out", scrollTrigger: { trigger: h, start: "top 85%" } });
    });
    gsap.from(".f-big", { yPercent: 60, ease: "none", scrollTrigger: { trigger: ".site-footer", start: "top bottom", end: "bottom bottom", scrub: true } });
  }

  // ---------- monitor illustration + alert counter (Anime.js) ----------
  if (hasAnime && !reduced) {
    var monPath = anime.path("#monPath");
    anime({ targets: "#monCab", translateX: monPath("x"), translateY: monPath("y"), rotate: monPath("angle"), easing: "easeInOutSine", duration: 7000, loop: true, direction: "alternate" });
    // Transport desk preview card: the cab drives along the lime route to the workplace and back.
    var smPath = anime.path("#smRoute");
    anime({ targets: "#smCab", translateX: smPath("x"), translateY: smPath("y"), rotate: smPath("angle"), easing: "easeInOutSine", duration: 6500, loop: true, direction: "alternate" });
    var counted = false;
    var alertBox = ui.$(".cap-alert");
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries, obs) {
        if (entries[0].isIntersecting && !counted) {
          counted = true; obs.disconnect();
          var o = { v: 0 };
          anime({ targets: o, v: 12, round: 1, duration: 1400, easing: "easeOutExpo", update: function () { ui.$("#adMins").textContent = o.v; } });
        }
      }, { threshold: 0.4 }).observe(alertBox);
    }
  } else {
    var mp = ui.$("#monPath").getPointAtLength(0);
    ui.$("#monCab").setAttribute("transform", "translate(" + mp.x + " " + mp.y + ")");
  }

  // ---------- Explain receipt + showcase (real engine) ----------
  if (plan && data) {
    var shiftById = CS.utils.byId(data.shifts);
    var empById = CS.utils.byId(data.employees);
    var demoId = "E0001";
    var a = plan.assignments[demoId] ? demoId : Object.keys(plan.assignments)[0];
    var trip = CS.state.tripById(plan.assignments[a].tripId);
    var ex = CS.explanations.explain(trip, a, shiftById[trip.shiftId]);
    ui.$("#rWho").textContent = empById[a].name + ", " + shiftById[trip.shiftId].name + " shift, stop " + ex.position + " of " + ex.totalStops;
    ui.$("#rShift").textContent = CS.utils.formatTime(ex.shiftStart, false);
    ui.$("#rBuffer").textContent = ex.bufferMin + " min";
    ui.$("#rRide").textContent = ex.remainingMin + " min";
    ui.$("#rPickup").textContent = CS.utils.formatTime(ex.pickup, false);
    ui.$("#rNote").textContent = "The " + ex.remainingMin + " minutes are " + ex.travelMin + " min of driving plus " + ex.waitMin + " min of waiting at " + (ex.stopsAfter + 1) + " stop" + (ex.stopsAfter ? "s" : "") + ". This is a real rider from the demo plan.";

    // Showcase: up to 8 riders from different trips.
    var select = ui.$("#showRider");
    var seenTrips = {};
    var riders = [a];
    seenTrips[trip.id] = true;
    plan.trips.forEach(function (t) {
      if (riders.length < 8 && !seenTrips[t.id] && t.stops.length > 1) { seenTrips[t.id] = true; riders.push(t.stops[0].employeeIds[0]); }
    });
    riders.forEach(function (id) {
      var t = CS.state.tripById(plan.assignments[id].tripId);
      var opt = document.createElement("option");
      opt.value = id;
      opt.textContent = empById[id].name + " (" + shiftById[t.shiftId].name + ", " + empById[id].address.split(",")[0] + ")";
      select.appendChild(opt);
    });
    var bufferInput = ui.$("#showBuffer"), shiftInput = ui.$("#showShift");
    function loadRider() {
      var t = CS.state.tripById(plan.assignments[select.value].tripId);
      var sh = shiftById[t.shiftId];
      bufferInput.value = sh.bufferMin;
      shiftInput.value = CS.utils.toTimeInput(sh.start);
      recompute();
    }
    function recompute() {
      var t = CS.utils.clone(CS.state.tripById(plan.assignments[select.value].tripId));
      var start = CS.utils.parseTimeInput(shiftInput.value);
      if (start === null) return;
      var buffer = parseInt(bufferInput.value, 10);
      ui.$("#showBufferOut").textContent = buffer;
      // Same function the planner uses.
      t.schedule = CS.scheduling.computeSchedule({ start: start, bufferMin: buffer }, t.legs, plan.trips[0].schedule.dwellMin);
      var e = CS.explanations.explain(t, select.value, { start: start, bufferMin: buffer });
      ui.$("#showPickup").textContent = CS.utils.formatTime(e.pickup);
      ui.$("#showSteps").innerHTML = e.steps.map(function (s) {
        return "<li><span>" + CS.utils.escape(s.label) + (s.note ? "<small>" + CS.utils.escape(s.note) + "</small>" : "") + "</span><b>" + CS.utils.escape(s.value) + "</b></li>";
      }).join("");
      if (hasGsap && !reduced) gsap.fromTo("#showPickup", { y: 10, autoAlpha: 0.3 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: "power3.out" });
    }
    select.addEventListener("change", loadRider);
    bufferInput.addEventListener("input", recompute);
    shiftInput.addEventListener("change", recompute);
    loadRider();
  }

  // ---------- Driver showcase: working "Picked up" / "Absent" buttons ----------
  /*
    Uses the real riders of the demo trip (the cab of employee E0001), in pickup order.
    State lives in this page only (so visitors cannot change the shared dashboards):
      riders[i] = { name, area, status: "waiting" | "picked" | "absent" }, current = index of the next rider.
    Each rider can be marked once. When everyone is marked the buttons are disabled.
  */
  (function driverShowcase() {
    var box = ui.$("#driverDemo");
    if (!box) return;
    var riders = [];
    if (plan && data && plan.assignments.E0001) {
      var empById = CS.utils.byId(data.employees);
      CS.state.tripById(plan.assignments.E0001.tripId).stops.forEach(function (stop) {
        stop.employeeIds.forEach(function (id) {
          riders.push({ name: empById[id].name, area: stop.address.split(",")[0], status: "waiting" });
        });
      });
    }
    if (!riders.length) riders = [{ name: "Demo rider", area: "Satellite", status: "waiting" }];
    var current = 0, busy = false;
    var picked = box.querySelector("[data-sd='picked']"), absent = box.querySelector("[data-sd='absent']"), again = box.querySelector("[data-sd='reset']");

    function count(status) { return riders.filter(function (r) { return r.status === status; }).length; }
    function render(message) {
      var done = current >= riders.length;
      var r = riders[Math.min(current, riders.length - 1)];
      ui.$("#sdStop").textContent = done ? "Trip ready" : "Next pickup, rider " + (current + 1) + " of " + riders.length;
      ui.$("#sdName").textContent = done ? "All riders marked" : r.area;
      ui.$("#sdRider").textContent = done ? "Drive to the workplace." : r.name;
      picked.disabled = absent.disabled = done;
      picked.hidden = absent.hidden = done;
      again.hidden = !done;
      ui.$("#sdBar").style.width = Math.round((current / riders.length) * 100) + "%";
      ui.$("#sdCount").textContent = (message ? message + " " : "") + count("picked") + " picked up, " + count("absent") + " absent, " + count("waiting") + " waiting.";
    }
    function mark(status) {
      if (busy || current >= riders.length || riders[current].status !== "waiting") return; // no double or invalid marks
      busy = true;
      var r = riders[current];
      r.status = status;
      current++;
      box.classList.add(status === "picked" ? "flash-picked" : "flash-absent");
      setTimeout(function () { box.classList.remove("flash-picked", "flash-absent"); busy = false; }, 260);
      render(r.name + (status === "picked" ? " picked up." : " marked absent."));
      if (current >= riders.length) again.focus(); // the pressed button is now hidden
    }
    picked.addEventListener("click", function () { mark("picked"); });
    absent.addEventListener("click", function () { mark("absent"); });
    again.addEventListener("click", function () {
      riders.forEach(function (r) { r.status = "waiting"; });
      current = 0;
      render();
      picked.focus();
    });
    render();
  })();

  CS.cursor.init();
})();
