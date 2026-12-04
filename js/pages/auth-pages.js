/*
  auth-pages.js
  Shared behaviour for login.html and signup.html:
  form validation, password visibility, demo buttons and the side artwork.
*/
(function () {
  var ui = CS.ui;
  ui.hydrate();
  CS.theme.init();

  // If already signed in in this tab, go straight to the dashboard.
  var existing = CS.auth.session();
  var params = new URLSearchParams(location.search);
  var message = ui.$("#formMessage");
  function showMessage(text, ok) {
    message.hidden = !text;
    message.textContent = text || "";
    message.classList.toggle("ok", !!ok);
  }
  if (params.get("signedout")) showMessage("You are logged out.", true);
  if (params.get("next")) showMessage("Log in to open that workspace.");
  if (existing && !params.get("signedout")) showMessage("You are logged in as " + existing.name + ". Log in again to switch account.", true);

  // ---------- side artwork: a lime route threading to a workplace ----------
  var art = ui.$("[data-auth-art]");
  if (art) {
    var html = "";
    for (var i = 0; i < 14; i++) html += '<path class="r" d="M' + (i * 70 - 120) + ' -20 L' + (i * 70 + 80) + ' 1020"/>';
    for (var j = 0; j < 9; j++) html += '<path class="r" d="M-20 ' + (j * 120) + ' L820 ' + (j * 120 + 60) + '"/>';
    html += '<path class="hot" id="authRoute" d="M120 180 L300 250 L360 430 L560 500 L620 700 L700 760"/>';
    [[120, 180], [300, 250], [360, 430], [560, 500], [620, 700]].forEach(function (p) { html += '<circle class="s" cx="' + p[0] + '" cy="' + p[1] + '" r="16"/>'; });
    html += '<rect class="w" x="680" y="740" width="44" height="44"/>';
    art.innerHTML = html;
    if (window.gsap && !CS.utils.prefersReducedMotion()) {
      var route = art.querySelector("#authRoute");
      var len = route.getTotalLength();
      gsap.fromTo(route, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.6, ease: "power3.inOut", delay: 0.2 });
      gsap.from(art.querySelectorAll(".s"), { scale: 0, transformOrigin: "50% 50%", duration: 0.5, stagger: 0.12, ease: "back.out(2)", delay: 0.3 });
      gsap.from(".av-quote span", { yPercent: 100, autoAlpha: 0, duration: 0.9, stagger: 0.1, ease: "power4.out" });
    }
  }

  // ---------- password visibility ----------
  ui.$$("[data-pw-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var input = document.getElementById(btn.getAttribute("data-pw-toggle"));
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
      btn.setAttribute("aria-pressed", show ? "true" : "false");
    });
  });

  function setErrors(errors) {
    ui.$$("[data-field]").forEach(function (f) {
      var name = f.getAttribute("data-field");
      var err = document.getElementById(name + "Error");
      f.classList.toggle("has-error", !!errors[name]);
      if (err) err.textContent = errors[name] || "";
      var input = f.querySelector("input");
      if (input) input.setAttribute("aria-invalid", errors[name] ? "true" : "false");
      if (input && err) input.setAttribute("aria-describedby", name + "Error");
    });
    var first = Object.keys(errors)[0];
    if (first) { var el = document.getElementById(first) || ui.$("[data-field='" + first + "'] input"); if (el) el.focus(); }
  }

  // ---------- demo buttons ----------
  ui.$$("[data-demo]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var r = CS.auth.loginDemo(btn.getAttribute("data-demo"));
      if (r.ok) location.href = r.redirect; else showMessage(r.message);
    });
  });

  // ---------- login ----------
  var loginForm = ui.$("#loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = ui.$("#email").value, password = ui.$("#password").value;
      var errors = {};
      if (!email.trim()) errors.email = "Enter your email address.";
      if (!password) errors.password = "Enter your password.";
      setErrors(errors);
      if (Object.keys(errors).length) return;
      var r = CS.auth.login(email, password);
      if (!r.ok) { showMessage(r.message); return; }
      location.href = r.redirect;
    });
  }

  // ---------- signup ----------
  var signupForm = ui.$("#signupForm");
  if (signupForm) {
    signupForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var role = (ui.$("input[name='role']:checked") || {}).value;
      var r = CS.auth.signup({
        name: ui.$("#name").value, email: ui.$("#email").value,
        password: ui.$("#password").value, confirm: ui.$("#confirm").value, role: role
      });
      if (!r.ok) { setErrors(r.errors || {}); showMessage("Check the highlighted fields."); return; }
      setErrors({});
      location.href = r.redirect;
    });
  }
})();
