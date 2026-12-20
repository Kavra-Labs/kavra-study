// Flight page.
// Part 1 plays three clips forward and back as you scroll, so the camera seems to move with the
// page. Most browsers scrub the video itself (ease video.currentTime toward the scroll position,
// never queue a seek while one is running; after the scrub engine in oso95/scroll-world, MIT).
// iPhone and iPad do not reliably paint a video scrubbed that way, so there the same clips are
// drawn frame by frame on a canvas from still images.
// Part 2 uses GSAP ScrollTrigger to play a study session inside the "screen".
(function () {
  "use strict";

  // Show the address without "https://" so it fits on a phone; the button still copies all of it.
  Array.prototype.forEach.call(document.querySelectorAll(".give-box code"), function (code) {
    code.textContent = code.textContent.replace(/^https?:\/\//, "");
  });

  // Copy buttons work in every mode, motion or not.
  Array.prototype.forEach.call(document.querySelectorAll(".give-copy"), function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.dataset.copy;
      var done = function () {
        btn.classList.add("done");
        setTimeout(function () { btn.classList.remove("done"); }, 1400);
      };
      var fallback = function () {
        var t = document.createElement("textarea");
        t.value = text;
        t.setAttribute("readonly", "");
        t.style.position = "fixed";
        t.style.opacity = "0";
        document.body.appendChild(t);
        t.select();
        try { if (document.execCommand("copy")) done(); } catch (e) { /* nothing to do */ }
        document.body.removeChild(t);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });
  });

  // The pinned session needs about 600px of height. On shorter screens (a phone held sideways,
  // a short browser window) its bottom would be cut off, so they get the plain page.
  // The height is read from a 100vh probe, not from window.innerHeight or a max-height media
  // query: on a phone those give the height with the browser bars open, while 100vh is the
  // height once the bars have shrunk, which is what the visitor has while scrolling the session.
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var root = document.documentElement;
  var probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = "position:absolute;top:0;left:0;width:1px;height:100vh;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  var screenHeight = function () { return probe.offsetHeight || window.innerHeight; };
  var wantsPlain = function () {
    return reduceQuery.matches || screenHeight() < 600 || !window.gsap || !window.ScrollTrigger;
  };
  var plain = wantsPlain();

  // Turning the phone, or changing the motion setting, can switch between the two pages.
  // The page is rebuilt for the new mode; the browser keeps the scroll position.
  // 100vh does not change when the browser bars shrink, so scrolling never triggers this.
  var recheckTimer = 0;
  var recheck = function () {
    clearTimeout(recheckTimer);
    recheckTimer = setTimeout(function () {
      if (wantsPlain() === plain) return;
      // Never reload in a loop.
      try {
        var last = Number(sessionStorage.getItem("fl-reload") || 0);
        if (Date.now() - last < 2000) return;
        sessionStorage.setItem("fl-reload", String(Date.now()));
      } catch (e) { /* storage blocked: reload once anyway */ }
      window.location.reload();
    }, 300);
  };
  if (reduceQuery.addEventListener) reduceQuery.addEventListener("change", recheck);
  else if (reduceQuery.addListener) reduceQuery.addListener(recheck);
  window.addEventListener("resize", recheck);
  window.addEventListener("orientationchange", recheck);

  // Read by the ?debug box in index.html.
  root.setAttribute("data-fl-why", [
    "reduced motion: " + reduceQuery.matches,
    "screen height (100vh): " + screenHeight() + " (needs 600)",
    "gsap: " + !!window.gsap + ", ScrollTrigger: " + !!window.ScrollTrigger
  ].join("\n"));

  if (plain) {
    staticPage();
    return;
  }

  // No motion (the visitor asked for less motion, or GSAP did not load): a plain page.
  // Each feature gets its own row: the words, then its own chat window with that one panel.
  function staticPage() {
    root.classList.add("fl-static");
    var grid = document.querySelector(".fl-session-grid");
    var screen = grid && grid.querySelector(".fl-screen");
    if (screen) {
      var head = screen.querySelector(".ai-head");
      var input = screen.querySelector(".ai-input");
      var panels = screen.querySelectorAll(".fl-panel");
      var list = document.createElement("div");
      list.className = "fl-rows";
      Array.prototype.forEach.call(grid.querySelectorAll(".fl-step"), function (step, i) {
        if (!panels[i]) return;
        var row = document.createElement("div");
        row.className = "fl-row";
        var win = screen.cloneNode(false);
        var box = document.createElement("div");
        box.className = "fl-panels";
        box.appendChild(panels[i]);
        if (head) win.appendChild(head.cloneNode(true));
        win.appendChild(box);
        if (input) win.appendChild(input.cloneNode(true));
        row.appendChild(step);
        row.appendChild(win);
        list.appendChild(row);
      });
      grid.textContent = "";
      grid.appendChild(list);
    }

    // The top bar turns dark while it sits over the light session.
    var topbar = document.querySelector(".fl-top");
    var session = document.getElementById("session");
    var end = document.querySelector(".fl-end");
    var onScroll = function () {
      if (!topbar || !session || !end) return;
      topbar.classList.toggle("on-paper",
        session.getBoundingClientRect().top < 40 && end.getBoundingClientRect().top > 40);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var smooth = function (x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  // ---------- Part 1: the flight ----------

  var flight = document.getElementById("flight");
  var topbar = document.querySelector(".fl-top");
  var paper = document.querySelector(".fl-paper");
  var sessionGrid = document.querySelector(".fl-session-grid");
  var end = document.querySelector(".fl-end");
  var copies = Array.prototype.slice.call(document.querySelectorAll(".fl-copy"));
  var FRAMES = 97; // 24 frames a second, 4 seconds a clip
  // A phone held upright only shows a narrow middle strip of the 16:9 clip, so it gets frames
  // cut to that strip (540x720): full sharpness at less than half the download.
  var frameSet = function () { return window.innerWidth / window.innerHeight <= 0.75 ? "tall" : "wide"; };
  // Every browser on iPhone and iPad is Safari inside. iPadOS reports itself as a Mac, so a Mac
  // with a touch screen counts too.
  var useFrames = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  root.setAttribute("data-fl-clips", useFrames ? "frames" : "video");
  var legs = Array.prototype.map.call(document.querySelectorAll(".fl-clip"), function (el, i) {
    return {
      el: el, i: i, cur: 0, target: 0,
      canvas: null, ctx: null, set: "", frames: [], queued: false, drawn: -1, // frames
      video: null, ready: false, loading: false                               // video
    };
  });
  var N = legs.length;
  var HANDOFF = 0.12; // last part of the scroll: the screen turns into the page
  var SEAM = 0.04;    // cross-dissolve width at each seam, as a share of one leg

  // One download queue for all frames. Each clip asks for every 8th frame first, then fills in,
  // so a rough version of the move is there quickly and gets smoother as frames arrive.
  var queue = [];
  var inFlight = 0;
  var MAX_IN_FLIGHT = 6;

  function pump() {
    while (inFlight < MAX_IN_FLIGHT && queue.length) {
      var job = queue.shift();
      if (job.leg.set !== job.set) continue; // the frame set changed while this was waiting
      inFlight++;
      (function (job) {
        var img = new Image();
        img.onload = function () {
          inFlight--;
          if (job.leg.set === job.set) { job.leg.frames[job.k] = img; job.leg.drawn = -1; }
          pump();
        };
        img.onerror = function () { inFlight--; pump(); };
        img.src = "/flight/" + job.set + "/leg" + job.leg.i + "/" + ("00" + (job.k + 1)).slice(-3) + ".webp";
      })(job);
    }
  }

  function load(leg) {
    if (useFrames) loadFrames(leg);
    else loadVideo(leg);
  }

  // ----- Video (every browser except iPhone and iPad) -----

  function loadVideo(leg) {
    if (leg.loading) return;
    leg.loading = true;
    fetch("/flight/leg" + leg.i + ".mp4")
      .then(function (r) { return r.ok ? r.blob() : Promise.reject(new Error(String(r.status))); })
      .then(function (blob) {
        var v = document.createElement("video");
        v.muted = true;
        v.playsInline = true;
        v.preload = "auto";
        v.setAttribute("muted", "");
        v.setAttribute("playsinline", "");
        v.src = URL.createObjectURL(blob);
        // Show the video only after a real frame has been painted; until then the still stays up.
        // A tiny first seek makes that happen at once, even before the page is scrolled.
        v.addEventListener("seeked", function () { leg.el.classList.add("has-video"); }, { once: true });
        v.addEventListener("loadeddata", function () {
          leg.ready = true;
          if (!v.seeking) v.currentTime = 0.001;
        }, { once: true });
        leg.el.appendChild(v);
        leg.video = v;
      })
      .catch(function () { /* the still stays up; no retry storm */ });
  }

  function scrubVideo(leg) {
    var v = leg.video;
    if (!v || !leg.ready || v.seeking) return;
    leg.cur += (leg.target - leg.cur) * 0.18;
    var t = clamp(leg.cur, 0, 0.999) * (v.duration || 1);
    if (Math.abs(v.currentTime - t) > 0.008) {
      try { v.currentTime = t; } catch (e) { /* not seekable yet */ }
    }
  }

  // ----- Frames (iPhone and iPad) -----

  function loadFrames(leg) {
    var set = frameSet();
    if (leg.queued && leg.set === set) return;
    leg.set = set;
    leg.frames = [];
    leg.drawn = -1;
    leg.queued = true;
    if (!leg.canvas) {
      leg.canvas = document.createElement("canvas");
      leg.ctx = leg.canvas.getContext("2d");
      leg.el.appendChild(leg.canvas);
      sizeCanvas(leg);
    }
    var seen = {};
    [8, 4, 2, 1].forEach(function (step) {
      for (var k = 0; k < FRAMES; k += step) {
        if (seen[k]) continue;
        seen[k] = true;
        queue.push({ leg: leg, set: set, k: k });
      }
    });
    if (!seen[FRAMES - 1]) queue.push({ leg: leg, set: set, k: FRAMES - 1 });
    pump();
  }

  function sizeCanvas(leg) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(leg.el.clientWidth * dpr);
    var h = Math.round(leg.el.clientHeight * dpr);
    if (leg.canvas.width !== w || leg.canvas.height !== h) {
      leg.canvas.width = w;
      leg.canvas.height = h;
      leg.drawn = -1;
    }
  }

  // Draws the loaded frame nearest to where the scroll is, cropped to cover the canvas.
  function draw(leg) {
    if (!leg.canvas) return;
    var want = Math.round(clamp(leg.cur, 0, 1) * (FRAMES - 1));
    var k = -1;
    for (var d = 0; d < FRAMES && k < 0; d++) {
      if (leg.frames[want - d]) k = want - d;
      else if (leg.frames[want + d]) k = want + d;
    }
    if (k < 0 || k === leg.drawn) return;
    var img = leg.frames[k];
    var cw = leg.canvas.width, ch = leg.canvas.height;
    var s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    leg.ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    leg.drawn = k;
    leg.el.classList.add("has-video");
  }

  function read() {
    var rect = flight.getBoundingClientRect();
    var span = rect.height - window.innerHeight;
    var p = clamp(-rect.top / span, 0, 1);       // 0..1 across the whole flight
    var f = clamp(p / (1 - HANDOFF), 0, 1) * N;  // 0..N across the clips

    legs.forEach(function (leg, i) {
      var local = clamp(f - i, 0, 1);
      leg.target = local;
      if (f > i - 1.2 && f < i + 2.2) load(leg);
      // Each clip starts on the previous clip's last frame, so a short dissolve hides the seam.
      var op = i === 0 ? 1 : smooth((f - i + SEAM) / (2 * SEAM));
      leg.el.style.opacity = op;
    });

    copies.forEach(function (c) {
      var i = Number(c.dataset.leg);
      var x = f - i;
      var op = i === 0
        ? smooth(1 - (x - 0.35) / 0.3)                       // greets on landing
        : smooth((x - 0.12) / 0.2) * smooth((0.92 - x) / 0.2); // fades in and out mid-leg
      c.style.opacity = op;
      c.style.pointerEvents = op > 0.5 ? "auto" : "none";
      c.style.transform = "translateX(-50%) translateY(" + ((0.5 - clamp(x, 0, 1)) * 3).toFixed(2) + "vh)";
    });

    var hand = smooth((p - (1 - HANDOFF)) / (HANDOFF * 0.8));
    paper.style.opacity = hand;
    sessionGrid.style.opacity = smooth((p - 0.93) / 0.07);
    topbar.classList.toggle("on-paper", hand > 0.6 && end.getBoundingClientRect().top > 40);
  }

  function tick() {
    legs.forEach(function (leg) {
      if (!useFrames) { scrubVideo(leg); return; }
      leg.cur += (leg.target - leg.cur) * 0.18;
      if (Math.abs(leg.target - leg.cur) < 0.0005) leg.cur = leg.target;
      draw(leg);
    });
    requestAnimationFrame(tick);
  }

  // Turning the phone resizes the canvases and may switch between the tall and wide frames.
  window.addEventListener("resize", function () {
    if (!useFrames) return;
    legs.forEach(function (leg) {
      if (!leg.canvas) return;
      sizeCanvas(leg);
      if (leg.set !== frameSet()) { leg.queued = false; loadFrames(leg); }
    });
  });

  window.addEventListener("scroll", function () { requestAnimationFrame(read); }, { passive: true });
  window.addEventListener("resize", read);
  read();
  requestAnimationFrame(tick);

  // ---------- Part 2: the product, one feature at a time ----------

  gsap.registerPlugin(ScrollTrigger);

  var steps = gsap.utils.toArray(".fl-step");
  var panels = gsap.utils.toArray(".fl-panel");

  // The first feature is already there when the screen becomes the page.
  gsap.set(steps.slice(1), { autoAlpha: 0, y: 24 });
  gsap.set(panels.slice(1), { autoAlpha: 0 });
  panels.slice(1).forEach(function (panel) {
    gsap.set(panel.querySelectorAll(".fl-i"), { autoAlpha: 0, y: 14 });
  });

  var tl = gsap.timeline({
    defaults: { ease: "power2.out", duration: 0.5 },
    scrollTrigger: {
      trigger: ".fl-session",
      start: "top top",
      end: "+=" + steps.length * 110 + "%",
      pin: ".fl-session-pin",
      scrub: 0.6,
    },
  });

  // The first panel's items play in once, at the start of the section.
  gsap.utils.toArray(panels[0].querySelectorAll(".fl-i")).forEach(function (el, k) {
    if (k > 0) tl.from(el, { autoAlpha: 0, y: 14 }, 0.1 + (k - 1) * 0.3);
  });

  steps.forEach(function (step, i) {
    if (i === 0) return;
    var at = i * 2;
    tl.to(steps[i - 1], { autoAlpha: 0, y: -24, duration: 0.35 }, at - 0.35);
    tl.to(panels[i - 1], { autoAlpha: 0, duration: 0.3 }, at - 0.3);
    tl.to(step, { autoAlpha: 1, y: 0 }, at);
    tl.to(panels[i], { autoAlpha: 1, duration: 0.2 }, at);
    gsap.utils.toArray(panels[i].querySelectorAll(".fl-i")).forEach(function (el, k) {
      tl.to(el, { autoAlpha: 1, y: 0 }, at + 0.1 + k * 0.25);
    });
  });
  tl.to({}, { duration: 0.8 }); // hold the last feature for a moment before unpinning
})();
