/**
 * Polaroid Line Carousel — vanilla JS.
 * Слайд: { image?, title?, caption?, alt?, palette?, seed? }
 * Свои картинки: image — путь или URL, например "assets/posts/1.jpg".
 * Без image рисуется пейзаж-заглушка.
 */
(function (global) {
  "use strict";

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function stringY(x, w, y0, sag) {
    const t = clamp(x / w, 0, 1);
    return y0 + 4 * sag * t * (1 - t);
  }

  function springStep(x, v, target, dt, k) {
    k = k == null ? 70 : k;
    const c = 2 * Math.sqrt(k);
    const nv = v + (k * (target - x) - c * v) * dt;
    return [x + nv * dt, nv];
  }

  function swingStep(a, w, lineVel, dt, gain) {
    const nw = w + (-38 * a - 4.2 * w + lineVel * 0.0034 * gain) * dt;
    return [clamp(a + nw * dt, -0.6, 0.6), nw];
  }

  function nearestAt(off, spacing, n) {
    return clamp(Math.round(off / spacing), 0, Math.max(0, n - 1));
  }

  function wrapIndex(i, n) {
    return n ? ((i % n) + n) % n : 0;
  }

  function nearestInfinite(off, spacing, n) {
    return wrapIndex(Math.round(off / spacing), n);
  }

  function modRange(value, loop) {
    if (!loop) return 0;
    return ((value % loop) + loop) % loop;
  }

  /** Screen x for card i with infinite wrapping around the line. */
  function wrappedX(i, off, spacing, n, w) {
    const loop = n * spacing;
    let x = modRange(i * spacing - off, loop);
    if (x > loop / 2) x -= loop;
    return w / 2 + x;
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  const PALETTES = {
    dawn: { top: "#e7b7a5", bottom: "#f8e8d6", sun: "#fff4df", far: "#d2b2bb", near: "#3a2a3b", mist: "255,240,232" },
    alpine: { top: "#7ea5c8", bottom: "#e3ecf2", sun: "#ffffff", far: "#a9bfd0", near: "#1c3044", mist: "236,244,250" },
    dusk: { top: "#2a2450", bottom: "#ef8d60", sun: "#ffd9a6", far: "#93607c", near: "#18121f", mist: "255,196,160" },
    mist: { top: "#c4d0cb", bottom: "#eef1ec", sun: "#ffffff", far: "#aebcb5", near: "#2c3a33", mist: "246,248,245" }
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexRgb(h) {
    const v = parseInt(h.replace("#", ""), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  function mixRgb(a, b, t) {
    const A = hexRgb(a);
    const B = hexRgb(b);
    return "rgb(" + A.map(function (v, i) {
      return Math.round(v + (B[i] - v) * t);
    }).join(",") + ")";
  }

  function paintLandscape(seed, palette, w, h) {
    w = w || 1600;
    h = h || 1000;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return "";
    const P = PALETTES[palette] || PALETTES.dawn;
    const r = mulberry32(seed * 104729 + 7);

    const sky = g.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, P.top);
    sky.addColorStop(1, P.bottom);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const sx = w * (0.22 + r() * 0.56);
    const sy = h * (0.26 + r() * 0.16);
    const halo = g.createRadialGradient(sx, sy, 0, sx, sy, w * 0.45);
    halo.addColorStop(0, "rgba(" + hexRgb(P.sun).join(",") + ",.85)");
    halo.addColorStop(0.08, "rgba(" + hexRgb(P.sun).join(",") + ",.55)");
    halo.addColorStop(1, "rgba(" + hexRgb(P.sun).join(",") + ",0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, w, h);
    g.fillStyle = P.sun;
    g.beginPath();
    g.arc(sx, sy, h * 0.045, 0, Math.PI * 2);
    g.fill();

    const layers = 5;
    for (let L = 0; L < layers; L++) {
      const k = L / (layers - 1);
      const base = h * (0.42 + k * 0.4);
      const amp = h * (0.07 + k * 0.1);
      const ph = [r(), r(), r(), r()].map(function (v) { return v * Math.PI * 2; });
      const fr = [1.3 + r(), 3.1 + r() * 2, 7 + r() * 4, 17 + r() * 8];
      const ridge = function (x) {
        const u = x / w;
        return (
          base -
          amp *
            (0.55 * Math.sin(u * fr[0] + ph[0]) +
              0.28 * Math.sin(u * fr[1] + ph[1]) +
              0.12 * Math.abs(Math.sin(u * fr[2] + ph[2])) +
              0.05 * Math.sin(u * fr[3] + ph[3]))
        );
      };
      const mist = g.createLinearGradient(0, base - amp * 1.4, 0, base + amp * 0.4);
      mist.addColorStop(0, "rgba(" + P.mist + ",0)");
      mist.addColorStop(1, "rgba(" + P.mist + "," + (0.55 - k * 0.35).toFixed(2) + ")");
      g.fillStyle = mist;
      g.fillRect(0, base - amp * 1.4, w, amp * 1.8);
      const body = g.createLinearGradient(0, base - amp, 0, h);
      body.addColorStop(0, mixRgb(P.far, P.near, Math.pow(k, 1.3)));
      body.addColorStop(1, mixRgb(P.far, P.near, Math.min(1, Math.pow(k, 1.3) + 0.18)));
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) g.lineTo(x, ridge(x));
      g.lineTo(w, h);
      g.closePath();
      g.fill();
      if (L >= layers - 2) {
        g.fillStyle = mixRgb(P.far, P.near, Math.min(1, Math.pow(k, 1.3) + 0.08));
        for (let x = 0; x < w; x += 7 + r() * 9) {
          if (r() < 0.35) continue;
          const y = ridge(x) + 2;
          const th = h * (0.025 + r() * 0.035) * (0.6 + k);
          const tw = th * 0.32;
          g.beginPath();
          g.moveTo(x, y - th);
          g.lineTo(x + tw, y);
          g.lineTo(x - tw, y);
          g.closePath();
          g.fill();
        }
      }
    }

    const vig = g.createRadialGradient(w / 2, h * 0.45, h * 0.3, w / 2, h / 2, w * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,.32)");
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
    const grain = g.getImageData(0, 0, w, h);
    const d = grain.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (r() - 0.5) * 14;
      d[i] += v;
      d[i + 1] += v;
      d[i + 2] += v;
    }
    g.putImageData(grain, 0, 0);
    return c.toDataURL("image/jpeg", 0.88);
  }

  const DEFAULT_SLIDES = [
    { title: "Статичный пост", caption: "Текст и одно оформленное изображение.", palette: "dawn", seed: 3 },
    { title: "Карусель", caption: "Слайды с общим стилем и призывом.", palette: "alpine", seed: 8 },
    { title: "Готовый рилс", caption: "Вертикальный ролик, обложка и описание.", palette: "dusk", seed: 14 },
    { title: "Пост недели", caption: "Ещё один пример готового материала.", palette: "mist", seed: 21 },
    { title: "История бренда", caption: "Кадр, который хочется сохранить.", palette: "dawn", seed: 34 },
    { title: "Оффер дня", caption: "Короткий текст и сильный визуал.", palette: "alpine", seed: 55 }
  ];

  function resolveSources(slides) {
    return slides.map(function (s, i) {
      if (s.image) return s.image;
      return paintLandscape(s.seed != null ? s.seed : i + 1, s.palette || "dawn");
    });
  }

  function mountPolaroidLine(root, options) {
    if (!root) return null;
    options = options || {};
    const slides = (options.slides && options.slides.length ? options.slides : DEFAULT_SLIDES).slice();
    const n = slides.length;
    const cardWidth = options.cardWidth != null ? options.cardWidth : 280;
    const sag = options.sag != null ? options.sag : 46;
    const swing = options.swing != null ? options.swing : 1;
    const autoplay = options.autoplay != null ? options.autoplay : 4500;
    const loop = options.loop !== false;
    const springK = options.spring != null ? options.spring : 140;
    const stringColor = options.string || "#8a7f72";
    const background = options.background || "transparent";
    const ink = options.ink || "var(--ink, #12201a)";
    const ariaLabel = options.ariaLabel || "Примеры постов на верёвке";
    const height = options.height != null ? options.height : "min(72vh, 640px)";
    const hideBar = !!options.hideBar;
    const onChange = typeof options.onChange === "function" ? options.onChange : null;
    const srcs = resolveSources(slides);

    root.classList.add("pl-root");
    root.setAttribute("role", "region");
    root.setAttribute("aria-roledescription", "carousel");
    root.setAttribute("aria-label", ariaLabel);
    root.tabIndex = 0;
    root.style.height = typeof height === "number" ? height + "px" : height;
    const uiBg = !background || background === "transparent" ? "var(--paper, #f7f9f6)" : background;
    root.style.setProperty("--pl-bg", uiBg);
    root.style.setProperty("--pl-ink", ink);
    root.style.setProperty("--pl-muted", "color-mix(in srgb, var(--pl-ink) 55%, transparent)");
    root.style.setProperty("--pl-line", "color-mix(in srgb, var(--pl-ink) 18%, transparent)");
    root.style.background = background;
    root.style.color = "var(--pl-ink)";
    root.dataset.drag = "0";
    if (hideBar) root.classList.add("pl-root--nobar");

    root.innerHTML =
      '<svg class="pl-string" aria-hidden="true"><path fill="none" stroke="' +
      stringColor +
      '" stroke-width="1.5" stroke-linecap="round"></path></svg>' +
      '<div class="pl-cards"></div>' +
      (hideBar
        ? ""
        : '<div class="pl-bar">' +
          '<div class="pl-cap" aria-hidden="true"></div>' +
          '<span class="pl-count" aria-hidden="true"></span>' +
          '<button type="button" class="pl-btn" data-pl-prev aria-label="Предыдущий">' +
          '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 3 5 8l5 5" stroke="currentColor" stroke-width="1.4"/></svg>' +
          "</button>" +
          '<button type="button" class="pl-btn" data-pl-next aria-label="Следующий">' +
          '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 3 5 5-5 5" stroke="currentColor" stroke-width="1.4"/></svg>' +
          "</button>" +
          "</div>") +
      '<div class="pl-sr" aria-live="polite"></div>';

    const pathEl = root.querySelector(".pl-string path");
    const cardsWrap = root.querySelector(".pl-cards");
    const countEl = root.querySelector(".pl-count");
    const srEl = root.querySelector(".pl-sr");
    const cards = [];

    slides.forEach(function (sl, i) {
      const el = document.createElement("div");
      el.className = "pl-card";
      el.dataset.i = String(i);
      el.dataset.on = "0";
      el.innerHTML =
        '<div class="pl-print">' +
        '<div class="pl-shot">' +
        (srcs[i]
          ? '<img src="' + srcs[i] + '" alt="' + escapeHtml(sl.alt || sl.title || "") + '" draggable="false">'
          : "") +
        "</div>" +
        '<div class="pl-note">' + escapeHtml(sl.title || "") + "</div>" +
        "</div>" +
        '<div class="pl-peg"></div>';
      cardsWrap.appendChild(el);
      cards[i] = el;
    });

    let active = -1;
    let size = { w: 1200, h: 800, cw: cardWidth };
    const sim = { off: 0, vel: 0, target: 0, a: [], w: [] };
    let drag = null;
    let lastTouch = 0;
    let spacing = size.cw * 1.08;
    let settled = false;

    function loopLen() {
      return Math.max(spacing, n * spacing);
    }

    function goTo(i) {
      if (!n) return;
      if (!loop) {
        sim.target = clamp(i, 0, n - 1) * spacing;
        settled = false;
        root.dataset.settled = "0";
        return;
      }
      const idx = wrapIndex(i, n);
      const L = loopLen();
      const base = idx * spacing;
      let best = base;
      let minDist = Infinity;
      for (let k = -2; k <= 2; k++) {
        const cand = base + k * L;
        const dist = Math.abs(cand - sim.off);
        if (dist < minDist) {
          minDist = dist;
          best = cand;
        }
      }
      sim.target = best;
      settled = false;
      root.dataset.settled = "0";
    }

    function goNext() {
      if (loop) {
        sim.target = (Math.floor((sim.target + spacing * 0.15) / spacing) + 1) * spacing;
        settled = false;
        root.dataset.settled = "0";
      } else {
        goTo(active >= n - 1 ? 0 : active + 1);
      }
    }

    function setActive(i) {
      if (i === active) return;
      active = i;
      cards.forEach(function (el, idx) {
        if (!el) return;
        el.dataset.on = idx === i ? "1" : "0";
        if (idx === i) el.removeAttribute("aria-hidden");
        else el.setAttribute("aria-hidden", "true");
      });
      const s = slides[i] || {};
      if (!hideBar) {
        const next = document.createElement("div");
        next.className = "pl-cap";
        next.setAttribute("aria-hidden", "true");
        if (s.title) {
          const t = document.createElement("span");
          t.className = "pl-title";
          t.textContent = s.title;
          next.appendChild(t);
        }
        if (s.caption) {
          const c = document.createElement("span");
          c.className = "pl-sub";
          c.textContent = s.caption;
          next.appendChild(c);
        }
        const cap = root.querySelector(".pl-cap");
        if (cap) cap.replaceWith(next);
        if (countEl) countEl.innerHTML = "<b>" + pad2(i + 1) + "</b> / " + pad2(n);
      }
      if (srEl) srEl.textContent = "Пост " + (i + 1) + " из " + n + (s.title ? ": " + s.title : "");
      if (onChange) onChange(i);
    }

    setActive(0);

    const ro = new ResizeObserver(function () {
      const r = root.getBoundingClientRect();
      const cw = Math.round(Math.max(150, Math.min(cardWidth, r.width * 0.5, r.height * 0.7)));
      const prevSpacing = spacing;
      size = { w: r.width, h: r.height, cw: cw };
      spacing = size.cw * 1.1;
      root.style.setProperty("--pl-cw", size.cw + "px");
      if (prevSpacing > 0) {
        const ratio = spacing / prevSpacing;
        sim.off *= ratio;
        sim.target *= ratio;
      }
    });
    ro.observe(root);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = true;
    let raf = 0;
    let prev = performance.now();

    function frame(now) {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(0.033, (now - prev) / 1000);
      prev = now;
      const w = size.w;
      const h = size.h;
      const cw = size.cw;
      const y0 = hideBar ? Math.max(18, h * 0.06) : Math.max(40, h * 0.2);
      let lineVel;
      if (drag && drag.moved) {
        lineVel = drag.v * 1000;
        settled = false;
        root.dataset.settled = "0";
      } else {
        const before = sim.off;
        const stepped = springStep(sim.off, sim.vel, sim.target, dt, springK);
        sim.off = stepped[0];
        sim.vel = stepped[1];
        lineVel = -(sim.off - before) / Math.max(dt, 1e-3);
        const dist = Math.abs(sim.off - sim.target);
        const isSettled = dist < 0.6 && Math.abs(sim.vel) < 12;
        if (isSettled !== settled) {
          settled = isSettled;
          root.dataset.settled = settled ? "1" : "0";
        }
        // Keep numbers bounded in loop mode
        if (loop) {
          const L = loopLen();
          if (Math.abs(sim.off) > L * 4) {
            const shift = Math.floor(sim.off / L) * L;
            sim.off -= shift;
            sim.target -= shift;
          }
        }
      }
      const g = reduce ? 0 : swing;
      const near = loop ? nearestInfinite(sim.off, spacing, n) : nearestAt(sim.off, spacing, n);
      for (let i = 0; i < n; i++) {
        const el = cards[i];
        if (!el) continue;
        const x = loop ? wrappedX(i, sim.off, spacing, n, w) : w / 2 + i * spacing - sim.off;
        if (x < -cw * 1.6 || x > w + cw * 1.6) {
          el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "visible";
        let a = sim.a[i] || 0;
        let av = sim.w[i] || 0;
        const swung = swingStep(a, av, lineVel, dt, g);
        a = swung[0];
        av = swung[1];
        if (g) a += Math.sin(now / 1300 + i * 1.7) * 0.0009 * g;
        sim.a[i] = a;
        sim.w[i] = av;
        const y = stringY(x, w, y0, sag) - 6;
        el.style.transform =
          "translate(" + (x - cw / 2).toFixed(1) + "px," + y.toFixed(1) + "px) rotate(" + a.toFixed(4) + "rad)";
        const distIdx = loop
          ? Math.min(wrapIndex(i - near, n), wrapIndex(near - i, n))
          : Math.abs(i - near);
        el.style.zIndex = String(i === near ? n + 2 : n - distIdx);
      }
      if (pathEl) {
        pathEl.setAttribute("d", "M0 " + y0 + " Q" + w / 2 + " " + (y0 + 2 * sag) + " " + w + " " + y0);
      }
      if (near !== active) setActive(near);
      raf = requestAnimationFrame(frame);
    }

    const io = new IntersectionObserver(function (entries) {
      visible = !!(entries[0] && entries[0].isIntersecting);
      if (visible && !raf) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(root);
    raf = requestAnimationFrame(frame);

    let autoTimer = 0;
    if (autoplay && n > 1) {
      autoTimer = window.setInterval(function () {
        if (document.hidden || drag || performance.now() - lastTouch < autoplay) return;
        if (loop) goNext();
        else goTo(active >= n - 1 ? 0 : active + 1);
      }, autoplay);
    }

    function onDown(e) {
      if (e.target.closest(".pl-bar")) return;
      lastTouch = performance.now();
      drag = { x: e.clientX, off: sim.off, lx: e.clientX, lt: e.timeStamp, v: 0, moved: false };
      root.dataset.settled = "0";
      settled = false;
    }

    function onMove(e) {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 5) {
        drag.moved = true;
        root.dataset.drag = "1";
        try {
          root.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
      if (!drag.moved) return;
      const dtMs = Math.max(1, e.timeStamp - drag.lt);
      drag.v = 0.7 * ((e.clientX - drag.lx) / dtMs) + 0.3 * drag.v;
      drag.lx = e.clientX;
      drag.lt = e.timeStamp;
      if (loop) {
        sim.off = drag.off - dx;
      } else {
        const max = (n - 1) * spacing;
        let off = drag.off - dx;
        if (off < 0) off *= 0.35;
        if (off > max) off = max + (off - max) * 0.35;
        sim.off = off;
      }
    }

    function onUp(e) {
      const d = drag;
      drag = null;
      lastTouch = performance.now();
      if (!d) return;
      if (d.moved) {
        root.dataset.drag = "0";
        sim.vel = -d.v * 1000;
        if (loop) {
          const projected = sim.off - d.v * 160;
          sim.target = Math.round(projected / spacing) * spacing;
        } else {
          goTo(nearestAt(sim.off - d.v * 180, spacing, n));
        }
        return;
      }
      const card = e.target.closest("[data-i]");
      if (card) goTo(Number(card.getAttribute("data-i")));
    }

    function step(dir) {
      lastTouch = performance.now();
      if (loop) {
        if (dir > 0) goNext();
        else {
          sim.target = (Math.ceil((sim.target - spacing * 0.15) / spacing) - 1) * spacing;
          settled = false;
          root.dataset.settled = "0";
        }
      } else {
        goTo(clamp(active + dir, 0, n - 1));
      }
    }

    function onKey(e) {
      if (e.key === "ArrowRight") {
        step(1);
        e.preventDefault();
      } else if (e.key === "ArrowLeft") {
        step(-1);
        e.preventDefault();
      }
    }

    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    root.addEventListener("keydown", onKey);
    const prevBtn = root.querySelector("[data-pl-prev]");
    const nextBtn = root.querySelector("[data-pl-next]");
    if (prevBtn) prevBtn.addEventListener("click", function () { step(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { step(1); });

    return {
      goTo: goTo,
      destroy: function () {
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        if (autoTimer) clearInterval(autoTimer);
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("pointermove", onMove);
        root.removeEventListener("pointerup", onUp);
        root.removeEventListener("pointercancel", onUp);
        root.removeEventListener("keydown", onKey);
      }
    };
  }

  global.mountPolaroidLine = mountPolaroidLine;
  global.PolaroidLine = {
    mount: mountPolaroidLine,
    paintLandscape: paintLandscape,
    DEFAULT_SLIDES: DEFAULT_SLIDES
  };
})(typeof window !== "undefined" ? window : globalThis);
