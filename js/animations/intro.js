/*
  intro.js
  Original opening animation (about 2.6 s), inspired by the motion of the reference
  film but built from our own SVG artwork. The reference video is not played.

  GSAP runs the main timeline:
    0.00  three geometric masks (tall rectangle, square, circle) reveal taxi artwork
    0.15  kinetic words: "Pick up." "Share." "Arrive."
    1.05  the masks close, the CabSense mark appears
    1.10  Anime.js draws the route line of the mark (stroke-dashoffset)
    1.30  wordmark letters rise
    2.05  a lime panel wipes up and hands over to the hero
  GSAP and Anime.js never animate the same property of the same element.

  Safety: the overlay is always removed (end of timeline, "Skip intro", Escape key,
  hard timeout, or missing GSAP). Plays once per browser session.
*/
var CS = (typeof window !== "undefined" ? window : globalThis).CS;

CS.intro = (function () {
  var HARD_TIMEOUT_MS = 4500;
  var SESSION_KEY = "cs.introSeen";

  function run(onDone) {
    var root = document.documentElement;
    var overlay = document.getElementById("intro");
    if (!root.classList.contains("intro-pending") || !overlay) { onDone(false); return; }
    try { sessionStorage.setItem(SESSION_KEY, "1"); } catch (e) { /* ignore */ }

    var handedOver = false, removed = false, tl = null;
    function handOver() { if (!handedOver) { handedOver = true; onDone(true); } }
    function cleanup() {
      if (removed) return;
      removed = true;
      clearTimeout(hardTimer);
      if (tl) tl.kill();
      root.classList.remove("intro-pending");
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      handOver();
    }
    var hardTimer = setTimeout(cleanup, HARD_TIMEOUT_MS);
    document.getElementById("introSkip").addEventListener("click", cleanup);
    document.addEventListener("keydown", function onKey(e) {
      if (e.key === "Escape") { document.removeEventListener("keydown", onKey); cleanup(); }
    });
    if (!window.gsap) { cleanup(); return; }

    var q = function (sel) { return overlay.querySelectorAll(sel); };
    var panels = q(".ip"), arts = q(".ip-art"), words = q(".intro-words span");
    var route = overlay.querySelector(".im-route");
    var routeLength = route.getTotalLength();
    route.style.strokeDasharray = routeLength;
    route.style.strokeDashoffset = routeLength;

    // CSS hides everything before the first paint; give GSAP the same start state in its own units.
    var letters = q(".intro-word span"), wipe = q(".intro-wipe");
    gsap.set(words, { y: 0, yPercent: 110 });
    gsap.set(letters, { y: 0, yPercent: 105 });
    gsap.set(wipe, { y: 0, yPercent: 100 });
    gsap.set(q(".im-dot, .im-end"), { scale: 0, transformOrigin: "50% 50%" });

    tl = gsap.timeline({ defaults: { ease: "power4.out" }, onComplete: cleanup });

    // 1. Cinematic mask reveals; the artwork inside settles from a slight zoom.
    tl.to(panels[0], { clipPath: "inset(0% 0 0 0)", duration: 0.55 }, 0)
      .to(panels[1], { clipPath: "inset(0 0% 0 0)", duration: 0.55 }, 0.1)
      .to(panels[2], { clipPath: "circle(50% at 50% 50%)", duration: 0.55 }, 0.2)
      .fromTo(arts, { scale: 1.25 }, { scale: 1, duration: 1.1, ease: "power2.out", stagger: 0.1 }, 0);

    // 2. Kinetic words: each one rises in and is pushed out by the next.
    words.forEach(function (w, i) {
      var at = 0.15 + i * 0.3;
      tl.to(w, { yPercent: 0, duration: 0.3, ease: "power3.inOut" }, at);
      if (i < words.length - 1) tl.to(w, { yPercent: -110, duration: 0.3, ease: "power3.inOut" }, at + 0.3);
    });

    // 3. Masks close toward the centre while the brand forms.
    tl.to(panels[0], { clipPath: "inset(0 0 100% 0)", duration: 0.4, ease: "power3.in" }, 1.05)
      .to(panels[1], { clipPath: "inset(0 0 0 100%)", duration: 0.4, ease: "power3.in" }, 1.08)
      .to(panels[2], { clipPath: "circle(0% at 50% 50%)", duration: 0.4, ease: "power3.in" }, 1.11)
      .to(words[words.length - 1], { yPercent: -110, duration: 0.35, ease: "power3.in" }, 1.1);

    // 4. Logo: Anime.js draws the route (geometric logo motion), GSAP pops the end shapes.
    tl.add(function () {
      if (typeof window.anime === "function") {
        anime({ targets: route, strokeDashoffset: [routeLength, 0], duration: 600, easing: "easeInOutCubic" });
      } else {
        route.style.strokeDashoffset = 0;
      }
    }, 1.1)
      .to(q(".im-dot"), { scale: 1, duration: 0.35, ease: "back.out(3)" }, 1.12)
      .to(q(".im-end"), { scale: 1, duration: 0.35, ease: "back.out(3)" }, 1.55)
      .to(letters, { yPercent: 0, duration: 0.6, stagger: 0.03 }, 1.3);

    // 5. Hand over: lime panel wipes up, the hero entrance starts underneath.
    tl.to(wipe, { yPercent: 0, duration: 0.4, ease: "power3.inOut" }, 2.05)
      .add(function () { overlay.style.background = "transparent"; overlay.querySelector(".intro-stage").style.visibility = "hidden"; handOver(); }, 2.45)
      .to(wipe, { yPercent: -100, duration: 0.4, ease: "power3.inOut" }, 2.45);
  }

  return { run: run };
})();
