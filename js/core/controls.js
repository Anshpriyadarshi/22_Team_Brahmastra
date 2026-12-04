/*
  controls.js
  Themed replacements for two browser controls that CSS cannot fully style:

    1. Dropdown  (<select class="select">)   -> button + neon option list
    2. Time      (<input type="time">)        -> button + hour / minute / AM-PM picker

  How it works (progressive enhancement):
    - The ORIGINAL element stays in the page, hidden. Its value is still the source of
      truth, so all existing page code (select.value, input.value, "change" listeners)
      keeps working without changes.
    - We add a visible button and a pop-up list next to it.
    - When the user picks something we set the original value and fire "input" and
      "change" events, exactly like the browser would.
    - Pages often refill options or set .value from code. A MutationObserver notices new
      controls and new options, and a light sync loop (every 300 ms) keeps the button text
      equal to the hidden value.

  Keyboard: Enter/Space/Arrow keys open; arrows move; Enter picks; Escape closes;
  Home/End jump; typing a letter jumps to the first option that starts with it.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.controls = (function () {
  var registry = [];      // every enhanced control: { el, sync }
  var openPopup = null;   // the one pop-up that is open now
  var counter = 0;

  function closeOpen() { if (openPopup) openPopup.close(false); }

  // Place a pop-up under its button (or above it when there is no room below).
  // position: fixed avoids being cut off by panels that scroll.
  function place(btn, pop) {
    var r = btn.getBoundingClientRect();
    pop.style.minWidth = r.width + "px";
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8)) + "px";
    var below = window.innerHeight - r.bottom;
    var height = pop.offsetHeight;
    var up = below < height + 12 && r.top > below;
    pop.style.top = (up ? r.top - height - 6 : r.bottom + 6) + "px";
    pop.classList.toggle("is-up", up);
  }

  // Scroll only the list (never the page) so that `item` is visible.
  function scrollInto(listEl, item, center) {
    var top = item.offsetTop, bottom = top + item.offsetHeight;
    if (center) listEl.scrollTop = top - listEl.clientHeight / 2 + item.offsetHeight / 2;
    else if (top < listEl.scrollTop) listEl.scrollTop = top;
    else if (bottom > listEl.scrollTop + listEl.clientHeight) listEl.scrollTop = bottom - listEl.clientHeight;
  }

  function fire(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // Connect a <label for="id"> to the new button, and give the button a name.
  function labelFor(el, btn) {
    var label = el.id ? document.querySelector("label[for='" + el.id + "']") : null;
    var name = el.getAttribute("aria-label") || (label ? label.textContent.trim() : "") ||
      (el.closest("label") ? el.closest("label").textContent.trim() : "");
    if (name) btn.setAttribute("aria-label", name.replace(/\s+/g, " "));
    if (label) label.addEventListener("click", function (e) { e.preventDefault(); btn.focus(); });
    el.addEventListener("focus", function () { btn.focus(); });
  }

  function wrap(el, cls) {
    var box = document.createElement("div");
    box.className = "cs-control " + cls;
    if (el.style.width === "auto") box.classList.add("is-auto");
    el.parentNode.insertBefore(box, el);
    box.appendChild(el);
    el.classList.add("cs-native");
    el.setAttribute("tabindex", "-1");
    el.setAttribute("aria-hidden", "true");
    return box;
  }

  // ---------- 1. Dropdown ----------
  function enhanceSelect(sel) {
    if (sel.dataset.csEnhanced) return;
    sel.dataset.csEnhanced = "1";
    var id = "cs-list-" + (++counter);
    var box = wrap(sel, "cs-select");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cs-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", id);
    btn.innerHTML = '<span class="cs-value"></span><span class="cs-chev" aria-hidden="true"></span>';
    var list = document.createElement("ul");
    list.className = "cs-pop cs-list";
    list.id = id;
    list.setAttribute("role", "listbox");
    list.hidden = true;
    box.appendChild(btn);
    box.appendChild(list);
    labelFor(sel, btn);

    var active = -1, lastHTML = null, lastValue = null, typed = "", typedTimer = null;

    function options() { return Array.prototype.slice.call(sel.options); }

    function build() {
      list.innerHTML = options().map(function (o, i) {
        return '<li role="option" id="' + id + '-' + i + '" data-index="' + i + '"' +
          (o.disabled ? ' aria-disabled="true"' : "") +
          (o.selected ? ' aria-selected="true"' : ' aria-selected="false"') + ">" +
          '<span class="cs-check" aria-hidden="true"></span><span>' + CS.utils.escape(o.textContent) + "</span></li>";
      }).join("");
      lastHTML = sel.innerHTML;
    }
    function showValue() {
      var o = sel.options[sel.selectedIndex];
      btn.querySelector(".cs-value").textContent = o ? o.textContent : "";
      btn.disabled = sel.disabled;
      lastValue = sel.value;
      Array.prototype.forEach.call(list.children, function (li, i) { li.setAttribute("aria-selected", i === sel.selectedIndex ? "true" : "false"); });
    }
    function setActive(i, scroll) {
      var items = list.children;
      if (!items.length) return;
      i = Math.max(0, Math.min(items.length - 1, i));
      if (active >= 0 && items[active]) items[active].classList.remove("is-active");
      active = i;
      items[i].classList.add("is-active");
      list.setAttribute("aria-activedescendant", items[i].id);
      if (scroll) scrollInto(list, items[i], false);
    }
    function step(dir) {
      var items = list.children, i = active;
      for (var n = 0; n < items.length; n++) {
        i += dir;
        if (i < 0 || i >= items.length) return;
        if (items[i].getAttribute("aria-disabled") !== "true") { setActive(i, true); return; }
      }
    }
    function choose(i) {
      var o = sel.options[i];
      if (!o || o.disabled) return;
      var changed = sel.selectedIndex !== i;
      sel.selectedIndex = i;
      showValue();
      api.close(true);
      if (changed) fire(sel);
    }
    var api = {
      open: function () {
        if (btn.disabled) return;
        closeOpen();
        if (sel.innerHTML !== lastHTML) build();
        showValue();
        list.hidden = false;
        box.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        place(btn, list);
        requestAnimationFrame(function () { list.classList.add("is-visible"); });
        setActive(Math.max(0, sel.selectedIndex), true);
        list.focus({ preventScroll: true });
        openPopup = api;
      },
      close: function (focusBtn) {
        list.classList.remove("is-visible");
        list.hidden = true;
        box.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
        if (openPopup === api) openPopup = null;
        if (focusBtn) btn.focus();
      },
      reposition: function () { place(btn, list); }
    };
    list.tabIndex = -1;

    btn.addEventListener("click", function () { box.classList.contains("is-open") ? api.close(true) : api.open(); });
    btn.addEventListener("keydown", function (e) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].indexOf(e.key) !== -1) { e.preventDefault(); api.open(); }
    });
    list.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keep focus in the list
    list.addEventListener("click", function (e) {
      var li = e.target.closest("li");
      if (li) choose(+li.getAttribute("data-index"));
    });
    list.addEventListener("mousemove", function (e) {
      var li = e.target.closest("li");
      if (li && li.getAttribute("aria-disabled") !== "true") setActive(+li.getAttribute("data-index"), false);
    });
    list.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
      else if (e.key === "Home") { e.preventDefault(); setActive(0, true); }
      else if (e.key === "End") { e.preventDefault(); setActive(list.children.length - 1, true); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active); }
      else if (e.key === "Escape") { e.preventDefault(); api.close(true); }
      else if (e.key === "Tab") { api.close(false); }
      else if (e.key.length === 1) {
        // Type-ahead: jump to the first option that starts with the typed letters.
        typed += e.key.toLowerCase();
        clearTimeout(typedTimer);
        typedTimer = setTimeout(function () { typed = ""; }, 600);
        var opts = options();
        for (var i = 0; i < opts.length; i++) {
          if (!opts[i].disabled && opts[i].textContent.toLowerCase().indexOf(typed) === 0) { setActive(i, true); break; }
        }
      }
    });

    build();
    showValue();
    registry.push({
      el: sel,
      sync: function () {
        if (sel.innerHTML !== lastHTML) { build(); showValue(); }
        else if (sel.value !== lastValue || btn.disabled !== sel.disabled) showValue();
      }
    });
  }

  // ---------- 2. Time picker ----------
  function pad(n) { return String(n).padStart(2, "0"); }
  function parse(value) {
    var m = String(value || "").match(/^(\d{1,2}):(\d{2})/);
    if (!m) return { h24: 9, min: 0 };
    return { h24: +m[1] % 24, min: +m[2] % 60 };
  }
  function label12(t) {
    var h = t.h24 % 12 === 0 ? 12 : t.h24 % 12;
    return h + ":" + pad(t.min) + " " + (t.h24 < 12 ? "AM" : "PM");
  }

  function enhanceTime(input) {
    if (input.dataset.csEnhanced) return;
    input.dataset.csEnhanced = "1";
    var box = wrap(input, "cs-time");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cs-btn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<span class="cs-clock" aria-hidden="true">' + CS.ui.icon("clock") + '</span><span class="cs-value"></span>';
    var pop = document.createElement("div");
    pop.className = "cs-pop cs-timepop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Choose a time");
    pop.hidden = true;
    box.appendChild(btn);
    box.appendChild(pop);
    labelFor(input, btn);
    var lastValue = null;

    function current() { return parse(input.value); }
    function showValue() {
      btn.querySelector(".cs-value").textContent = input.value ? label12(current()) : "Choose time";
      lastValue = input.value;
    }
    function render() {
      var t = current();
      var h12 = t.h24 % 12 === 0 ? 12 : t.h24 % 12, pm = t.h24 >= 12;
      var mins = [];
      for (var m = 0; m < 60; m += 5) mins.push(m);
      if (mins.indexOf(t.min) === -1) { mins.push(t.min); mins.sort(function (a, b) { return a - b; }); }
      function col(name, items, isOn, text) {
        return '<div class="cs-col" role="group" aria-label="' + name + '"><p>' + name + "</p><div class=\"cs-col-list\">" +
          items.map(function (v) { return '<button type="button" data-part="' + name + '" data-v="' + v + '"' + (isOn(v) ? ' class="is-on" aria-pressed="true"' : ' aria-pressed="false"') + ">" + text(v) + "</button>"; }).join("") + "</div></div>";
      }
      pop.innerHTML = '<div class="cs-time-head"><span>Time</span><b>' + label12(t) + "</b></div>" +
        '<div class="cs-cols">' +
        col("Hour", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], function (v) { return v === h12; }, String) +
        col("Minute", mins, function (v) { return v === t.min; }, pad) +
        col("Period", ["AM", "PM"], function (v) { return (v === "PM") === pm; }, String) +
        '</div><button type="button" class="cs-done">Done</button>';
    }
    function centre() {
      Array.prototype.forEach.call(pop.querySelectorAll(".is-on"), function (b) { scrollInto(b.parentNode, b, true); });
    }
    function set(part, v) {
      var t = current();
      var h12 = t.h24 % 12 === 0 ? 12 : t.h24 % 12, pm = t.h24 >= 12;
      if (part === "Hour") h12 = +v;
      if (part === "Minute") t.min = +v;
      if (part === "Period") pm = v === "PM";
      var h24 = (h12 % 12) + (pm ? 12 : 0);
      input.value = pad(h24) + ":" + pad(t.min);
      // keep each column where the user left it while re-drawing
      var scrolls = Array.prototype.map.call(pop.querySelectorAll(".cs-col-list"), function (l) { return l.scrollTop; });
      showValue();
      render();
      Array.prototype.forEach.call(pop.querySelectorAll(".cs-col-list"), function (l, i) { l.scrollTop = scrolls[i]; });
      fire(input);
    }
    var api = {
      open: function () {
        closeOpen();
        render();
        pop.hidden = false;
        box.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        place(btn, pop);
        centre();
        requestAnimationFrame(function () { pop.classList.add("is-visible"); });
        var on = pop.querySelector(".is-on");
        if (on) on.focus({ preventScroll: true });
        openPopup = api;
      },
      close: function (focusBtn) {
        pop.classList.remove("is-visible");
        pop.hidden = true;
        box.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
        if (openPopup === api) openPopup = null;
        if (focusBtn) btn.focus();
      },
      reposition: function () { place(btn, pop); }
    };
    btn.addEventListener("click", function () { box.classList.contains("is-open") ? api.close(true) : api.open(); });
    pop.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.classList.contains("cs-done")) { api.close(true); return; }
      var part = b.getAttribute("data-part");
      set(part, b.getAttribute("data-v"));
      var again = pop.querySelector("[data-part='" + part + "'].is-on");
      if (again) again.focus({ preventScroll: true });
    });
    pop.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); api.close(true); } });
    showValue();
    registry.push({ el: input, sync: function () { if (input.value !== lastValue) showValue(); } });
  }

  // ---------- enhance everything, now and later ----------
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches("select.select")) enhanceSelect(root);
    if (root.matches && root.matches("input[type='time']")) enhanceTime(root);
    Array.prototype.forEach.call(root.querySelectorAll("select.select"), enhanceSelect);
    Array.prototype.forEach.call(root.querySelectorAll("input[type='time']"), enhanceTime);
  }

  function init() {
    scan(document.body);
    // New controls appear when pages re-render (drawers, Shifts view, Route planner).
    new MutationObserver(function (records) {
      records.forEach(function (r) { Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) scan(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
    // Keep buttons in step with values set by page code; forget removed controls.
    setInterval(function () {
      registry = registry.filter(function (c) { return document.contains(c.el); });
      registry.forEach(function (c) { c.sync(); });
    }, 300);
    document.addEventListener("mousedown", function (e) {
      if (openPopup && !e.target.closest(".cs-control.is-open")) openPopup.close(false);
    });
    window.addEventListener("resize", function () { if (openPopup) openPopup.reposition(); });
    window.addEventListener("scroll", function (e) {
      // Scrolling inside the list itself must not move or close it.
      if (openPopup && !(e.target.closest && e.target.closest(".cs-pop"))) openPopup.reposition();
    }, true);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
  return { enhanceSelect: enhanceSelect, enhanceTime: enhanceTime, scan: scan };
})();
