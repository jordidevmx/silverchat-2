/* SilverChat 16-bit film — deterministic seek-driven GSAP timeline.
 * One paused root timeline per composition, registered at window.__timelines[id].
 * Every animation is a pure function of composition time (no timers, no random,
 * no network, no looping animations). All tweens use fromTo for seek-safety. */
(() => {
  function buildSilverchatFilm(config) {
    var root = document.getElementById("root");
    if (!root) throw new Error("Missing #root");
    var tl = gsap.timeline({ paused: true });
    var DURATION = 90;

    function q(sel) {
      return Array.prototype.slice.call(root.querySelectorAll(sel));
    }
    function q1(sel) {
      return root.querySelector(sel);
    }
    function ft(target, fromVars, toVars, pos) {
      var v = Object.assign({ immediateRender: false }, toVars);
      tl.fromTo(target, fromVars, v, pos);
    }

    // ------------------------------------------------------------------
    // HUD: progress bar synced to the real 90 s root duration, world label,
    // monotonic points / coins / hearts.
    // ------------------------------------------------------------------
    ft("#hud-progress-fill", { scaleX: 0 }, { scaleX: 1, duration: DURATION, ease: "none" }, 0);

    var worldLabels = q(".hud-world");
    worldLabels.forEach((el, i) => {
      var at = parseFloat(el.dataset.at);
      if (i === 0) {
        tl.set(el, { opacity: 1 }, 0);
      } else {
        tl.set(worldLabels[i - 1], { opacity: 0 }, at);
        tl.set(el, { opacity: 1 }, at);
      }
    });

    [".stat-points .stat-val", ".stat-coins .stat-val"].forEach((sel) => {
      var vals = q(sel);
      vals.forEach((el, i) => {
        var at = parseFloat(el.dataset.at);
        if (i === 0) {
          tl.set(el, { opacity: 1 }, 0);
        } else {
          tl.set(vals[i - 1], { opacity: 0 }, at);
          tl.set(el, { opacity: 1 }, at);
        }
      });
    });

    q(".heart-fill").forEach((el) => {
      var at = parseFloat(el.dataset.at);
      ft(
        el,
        { opacity: 0, scale: 0.25 },
        { opacity: 1, scale: 1.18, duration: 0.24, ease: "back.out(2.2)" },
        at,
      );
      ft(el, { scale: 1.18 }, { scale: 1, duration: 0.2, ease: "power1.out" }, at + 0.24);
    });

    // ------------------------------------------------------------------
    // Background: slow clouds, twinkling stars, day -> night crossfade,
    // smooth ambient hue rotation blue -> purple -> green -> yellow ->
    // orange -> red -> warm blue.
    // ------------------------------------------------------------------
    ft("#sky-night", { opacity: 0 }, { opacity: 1, duration: 2.2, ease: "sine.inOut" }, 41.3);

    q(".bg-cloud").forEach((el) => {
      var drift = parseFloat(el.dataset.drift) || 100;
      ft(el, { x: 0 }, { x: drift, duration: DURATION, ease: "none" }, 0);
      ft(el, { opacity: 0.9 }, { opacity: 0.3, duration: 2.2, ease: "sine.inOut" }, 41.3);
    });

    q(".bg-star").forEach((el, i) => {
      var cur = 0.64 + ((i * 7) % 4) * 0.07;
      for (let k = 0; k < 11; k++) {
        const start = k * 8.7;
        const next = k % 2 === 0 ? 0.32 + ((i * 3) % 3) * 0.09 : 0.92 - ((i * 5) % 3) * 0.06;
        ft(el, { opacity: cur }, { opacity: next, duration: 2.6, ease: "sine.inOut" }, start);
        cur = next;
      }
    });

    var AMBIENT = [
      { id: "amb-blue", in: null, out: 11.5 },
      { id: "amb-purple", in: 11.5, out: 23.5 },
      { id: "amb-green", in: 23.5, out: 35.5 },
      { id: "amb-yellow", in: 35.5, out: 47.5 },
      { id: "amb-orange", in: 47.5, out: 59.5 },
      { id: "amb-red", in: 59.5, out: 75.5 },
      { id: "amb-warm", in: 75.5, out: null },
    ];
    AMBIENT.forEach((layer) => {
      var el = q1(`#${layer.id}`);
      if (!el) return;
      if (layer.in !== null) {
        ft(el, { opacity: 0 }, { opacity: 1, duration: 3, ease: "sine.inOut" }, layer.in);
      }
      if (layer.out !== null) {
        ft(el, { opacity: 1 }, { opacity: 0, duration: 3, ease: "sine.inOut" }, layer.out);
      }
    });

    // ------------------------------------------------------------------
    // Whale chatbox: unique line + contextual pose per world.
    // ------------------------------------------------------------------
    function animateWhaleGroup(selector) {
      q(selector).forEach((el) => {
        var from = parseFloat(el.dataset.from);
        var to = parseFloat(el.dataset.to);
        if (from === 0) {
          ft(el, { opacity: 1 }, { opacity: 0, duration: 0.2, ease: "power1.in" }, to - 0.22);
        } else {
          ft(
            el,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.28, ease: "power2.out" },
            from + 0.04,
          );
          if (to < DURATION) {
            ft(el, { opacity: 1 }, { opacity: 0, duration: 0.2, ease: "power1.in" }, to - 0.22);
          }
        }
      });
    }
    animateWhaleGroup(".whale-line");
    animateWhaleGroup(".whale-pose");

    ft(".whale-float", { y: 0 }, { y: -6, duration: 45, ease: "sine.inOut" }, 0);
    ft(".whale-float", { y: -6 }, { y: 0, duration: 45, ease: "sine.inOut" }, 45);

    // ------------------------------------------------------------------
    // Dynamic titles (vivid word + vertical accent bar).
    // ------------------------------------------------------------------
    q(".scene").forEach((scene) => {
      var start = parseFloat(scene.dataset.start);
      if (scene.classList.contains("scene-start")) return;
      var kicker = scene.querySelector(".t-kicker");
      var bar = scene.querySelector(".t-bar");
      var word = scene.querySelector(".t-word");
      var sub = scene.querySelector(".t-sub");
      if (kicker)
        ft(
          kicker,
          { opacity: 0, x: -24 },
          { opacity: 1, x: 0, duration: 0.3, ease: "power2.out" },
          start + 0.02,
        );
      if (bar)
        ft(
          bar,
          { scaleY: 0 },
          { scaleY: 1, duration: 0.38, ease: "power3.out", transformOrigin: "top center" },
          start,
        );
      if (word)
        ft(
          word,
          { opacity: 0, x: -40 },
          { opacity: 1, x: 0, duration: 0.42, ease: "power3.out" },
          start + 0.05,
        );
      if (sub)
        ft(
          sub,
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.34, ease: "power2.out" },
          start + 0.22,
        );
    });

    // ------------------------------------------------------------------
    // Chips / badges / closing copy (declarative .pop[data-at]).
    // ------------------------------------------------------------------
    q(".pop").forEach((el) => {
      var at = parseFloat(el.dataset.at);
      ft(
        el,
        { opacity: 0, y: 14, scale: 0.92 },
        { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: "back.out(1.7)" },
        at,
      );
      if (el.dataset.out) {
        const out = parseFloat(el.dataset.out);
        ft(el, { opacity: 1 }, { opacity: 0, duration: 0.14, ease: "power1.in" }, out - 0.14);
      }
    });
    q("[data-hide-at]").forEach((el) => {
      tl.set(el, { opacity: 0 }, parseFloat(el.dataset.hideAt));
    });

    // ------------------------------------------------------------------
    // UI showcase shots and the "EN PANTALLA" caption rail.
    // ------------------------------------------------------------------
    q(".shot").forEach((el) => {
      var inT = parseFloat(el.dataset.in);
      var inDur = parseFloat(el.dataset.inDur) || 0.28;
      var outDur = parseFloat(el.dataset.outDur) || 0.16;
      var cross = el.dataset.fade === "cross";
      ft(
        el,
        { opacity: 0, x: cross ? 0 : 22 },
        { opacity: 1, x: 0, duration: inDur, ease: cross ? "sine.inOut" : "power2.out" },
        inT,
      );
      if (el.dataset.out) {
        const outT = parseFloat(el.dataset.out);
        ft(el, { opacity: 1 }, { opacity: 0, duration: outDur, ease: "power1.in" }, outT - outDur);
      }
    });

    q(".rail-item").forEach((el) => {
      var inT = parseFloat(el.dataset.in);
      ft(el, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power1.out" }, inT);
      if (el.dataset.out) {
        const outT = parseFloat(el.dataset.out);
        ft(el, { opacity: 1 }, { opacity: 0, duration: 0.14, ease: "power1.in" }, outT - 0.14);
      }
    });

    // ------------------------------------------------------------------
    // Start scene (PRESS START) — visible in frame 0.
    // ------------------------------------------------------------------
    ft("#start-logo", { scale: 0.94 }, { scale: 1, duration: 0.9, ease: "power3.out" }, 0);
    ft(
      ".start-mode-bar",
      { scaleY: 0 },
      { scaleY: 1, duration: 0.38, ease: "power3.out", transformOrigin: "top center" },
      0,
    );
    ft("#start-whale", { y: 24 }, { y: 0, duration: 1.0, ease: "power2.out" }, 0);
    ft("#start-whale", { y: 0 }, { y: -12, duration: 2.3, ease: "sine.inOut" }, 1.0);
    ft("#start-whale", { y: -12 }, { y: 0, duration: 2.1, ease: "sine.inOut" }, 3.3);

    ft("#press-start", { scale: 1 }, { scale: 1.08, duration: 0.18, ease: "power2.out" }, 0.5);
    ft("#press-start", { scale: 1.08 }, { scale: 1, duration: 0.24, ease: "power2.out" }, 0.68);
    [0.85, 1.35, 1.95, 2.45, 3.05, 3.55, 4.15, 4.65].forEach((t, i) => {
      tl.set("#press-start", { opacity: i % 2 === 0 ? 0 : 1 }, t);
    });

    [
      { sel: ".spark-a", t: 0.2, dur: 2.4, y: -24, rot: 12 },
      { sel: ".spark-b", t: 0.5, dur: 2.2, y: -18, rot: -10 },
      { sel: ".spark-c", t: 0.8, dur: 2.3, y: -20, rot: 8 },
      { sel: ".spark-d", t: 0.35, dur: 2.1, y: -16, rot: -8 },
    ].forEach((s) => {
      ft(
        s.sel,
        { y: 0, rotation: 0 },
        { y: s.y, rotation: s.rot, duration: s.dur, ease: "sine.inOut" },
        s.t,
      );
      ft(
        s.sel,
        { y: s.y, rotation: s.rot },
        { y: 0, rotation: 0, duration: s.dur, ease: "sine.inOut" },
        s.t + s.dur,
      );
    });

    // ------------------------------------------------------------------
    // End scene: celebratory starburst and smooth fade to night blue.
    // ------------------------------------------------------------------
    ft(
      ".end-burst",
      { scale: 1, rotation: 0 },
      { scale: 1.1, rotation: 8, duration: 5, ease: "sine.inOut" },
      80,
    );
    ft(
      ".end-burst",
      { scale: 1.1, rotation: 8 },
      { scale: 1, rotation: 0, duration: 5, ease: "sine.inOut" },
      85,
    );
    // Fade the ending scene into the night-blue veil (the veil sits behind
    // the scenes; HUD and whale chatbox stay lit on top).
    ft(
      "#scene-end .scene-inner",
      { opacity: 1 },
      { opacity: 0, duration: 0.95, ease: "sine.inOut" },
      88.0,
    );
    ft("#final-veil", { opacity: 0 }, { opacity: 1, duration: 1.4, ease: "sine.inOut" }, 88.0);

    // Register the one paused root timeline for this composition.
    window.__timelines = window.__timelines || {};
    window.__timelines[config.id] = tl;
    tl.seek(0);
  }

  window.buildSilverchatFilm = buildSilverchatFilm;
})();
