/*
  cursor.js
  Custom cursor and magnetic buttons for the landing page only.
  - Only on devices with a fine pointer that can hover (no touch screens).
  - Off when the user prefers reduced motion or when GSAP failed to load.
  - The real cursor stays visible, so clicking is never harder.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.cursor = (function () {
  function init() {
    var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine || !window.gsap || CS.utils.prefersReducedMotion()) return;

    var dot = document.querySelector(".cursor-dot");
    var ring = document.querySelector(".cursor-ring");
    if (!dot || !ring) return;
    document.body.classList.add("has-cursor");

    // quickTo makes one reusable tween per property: smooth and cheap.
    var dotX = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power3" });
    var dotY = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power3" });
    var ringX = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" });
    var ringY = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });

    window.addEventListener("pointermove", function (e) {
      if (!document.body.classList.contains("cursor-moved")) {
        gsap.set([dot, ring], { x: e.clientX, y: e.clientY });
        document.body.classList.add("cursor-moved");
      }
      dotX(e.clientX); dotY(e.clientY); ringX(e.clientX); ringY(e.clientY);
    }, { passive: true });

    // Context-aware states.
    document.addEventListener("pointerover", function (e) {
      var target = e.target.closest("a, button, input, select, [data-cursor]");
      ring.classList.toggle("is-link", !!target && !target.hasAttribute("data-cursor"));
      ring.classList.toggle("is-view", !!target && target.hasAttribute("data-cursor"));
      ring.textContent = target && target.getAttribute("data-cursor") ? target.getAttribute("data-cursor") : "";
    });
    document.addEventListener("pointerdown", function () { gsap.to(ring, { scale: 0.8, duration: 0.12, yoyo: true, repeat: 1 }); });
    document.addEventListener("pointerleave", function () { gsap.to([dot, ring], { autoAlpha: 0, duration: 0.2 }); });
    document.addEventListener("pointerenter", function () { gsap.to([dot, ring], { autoAlpha: 1, duration: 0.2 }); });

    // Magnetic buttons: move toward the pointer by at most 30% of the offset.
    document.querySelectorAll(".magnetic").forEach(function (el) {
      var mx = gsap.quickTo(el, "x", { duration: 0.4, ease: "power3" });
      var my = gsap.quickTo(el, "y", { duration: 0.4, ease: "power3" });
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        mx((e.clientX - (r.left + r.width / 2)) * 0.3);
        my((e.clientY - (r.top + r.height / 2)) * 0.3);
      });
      el.addEventListener("pointerleave", function () { mx(0); my(0); });
    });
  }

  return { init: init };
})();
