(() => {
  "use strict";

  /* ---------- OWA Audio Engine (Warm Organic Web Audio + OWA Volume Bridge) ---------- */
  const BASE_GAIN = 0.28;
  let audioCtx = null;
  let masterGain = null;
  let userMuted = false;
  let owaLevel = 1;
  let owaMuted = false;

  try {
    if (window.name) {
      const seed = JSON.parse(window.name);
      if (seed && typeof seed === "object") {
        if (typeof seed.level === "number") owaLevel = seed.level;
        else if (typeof seed.volume === "number") owaLevel = seed.volume;
        if (typeof seed.muted === "boolean") owaMuted = seed.muted;
      }
    }
  } catch {
    // Ignore non-JSON window.name
  }

  const ensureAudio = () => {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.connect(audioCtx.destination);
      syncMasterGain();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  };

  const isEffectiveMuted = () => userMuted || owaMuted || owaLevel <= 0.001;

  const syncMasterGain = () => {
    if (!masterGain || !audioCtx) return;
    const target = isEffectiveMuted() ? 0 : BASE_GAIN * Math.max(0, Math.min(1, owaLevel));
    try {
      masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.025);
    } catch {
      masterGain.gain.value = target;
    }
    syncMuteIcons();
  };

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.owa === "volume") {
      if (typeof data.level === "number") owaLevel = data.level;
      else if (typeof data.volume === "number") owaLevel = data.volume;
      if (typeof data.muted === "boolean") owaMuted = data.muted;
      syncMasterGain();
    }
  });

  const playTone = (freq, duration, type = "sine", volume = 0.5, slideTo = null, delay = 0) => {
    if (isEffectiveMuted()) return;
    const ctx = ensureAudio();
    if (!ctx || !masterGain) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  };

  let gatherStep = 0;
  const GATHER_SCALE = [329.63, 369.99, 440, 493.88, 554.37];
  const playGather = () => {
    const f = GATHER_SCALE[gatherStep % GATHER_SCALE.length];
    gatherStep++;
    playTone(f, 0.11, "sine", 0.42, f * 1.04);
    playTone(f * 2, 0.06, "triangle", 0.12);
  };

  const playBuild = () => {
    playTone(392.0, 0.14, "triangle", 0.42);
    playTone(523.25, 0.2, "sine", 0.44, null, 0.06);
  };

  const playMilestone = () => {
    playTone(293.66, 0.36, "sine", 0.38, null, 0);
    playTone(440.0, 0.38, "triangle", 0.32, null, 0.07);
    playTone(554.37, 0.42, "sine", 0.34, null, 0.14);
    playTone(659.25, 0.55, "sine", 0.32, null, 0.22);
  };

  const playUi = () => {
    playTone(420, 0.055, "sine", 0.26, 460);
  };

  /* ---------- SVG Icons ---------- */
  const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
  const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
  const SVG_FS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
  const SVG_BOOK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
  const SVG_HOME = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`;

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore unsupported fullscreen
    }
  };

  /* ---------- Live Evolve State Reader & Score Engine ---------- */
  const getState = () => {
    try {
      if (typeof window.__getEvolveGlobal === "function") {
        return window.__getEvolveGlobal();
      }
    } catch {
      // Ignore
    }
    return null;
  };

  const countStructures = (obj) => {
    if (!obj || typeof obj !== "object") return 0;
    let total = 0;
    for (const k of Object.keys(obj)) {
      const item = obj[k];
      if (item && typeof item === "object" && typeof item.count === "number") {
        total += item.count;
      }
    }
    return total;
  };

  const getEraInfo = (g) => {
    if (!g) return { label: "Primordial", checkpoint: "primordial" };
    const species = g.race?.species || "protoplasm";
    if (species === "protoplasm") {
      if (g.tech?.evo >= 2) return { label: "Multicellular", checkpoint: "multicellular" };
      if (g.evolution?.nucleus?.count > 0 || g.evolution?.organelles?.count > 0) {
        return { label: "Cellular", checkpoint: "cellular" };
      }
      return { label: "Primordial", checkpoint: "primordial" };
    }
    const spaceCount = countStructures(g.space) + countStructures(g.interstellar);
    if (spaceCount > 0) return { label: "Spacefaring", checkpoint: "space" };
    const techLevel = g.tech?.high_tech || 0;
    if (techLevel >= 4) return { label: "Industrial", checkpoint: "industrial" };
    return { label: "Civilization", checkpoint: "civilization" };
  };

  const computeStats = (g) => {
    if (!g) {
      return {
        score: 0,
        rna: 0,
        dna: 0,
        organelles: 0,
        nucleus: 0,
        species: "Protoplasm",
        era: "Primordial",
        checkpoint: "primordial",
        techCount: 0,
        buildings: 0,
        achievements: 0,
        hasProgress: false,
      };
    }

    const rna = Math.floor(g.resource?.RNA?.amount || 0);
    const dna = Math.floor(g.resource?.DNA?.amount || 0);
    const membranes = g.evolution?.membrane?.count || 0;
    const organelles = g.evolution?.organelles?.count || 0;
    const nucleus = g.evolution?.nucleus?.count || 0;
    const euk = g.evolution?.eukaryotic_cell?.count || 0;
    const mito = g.evolution?.mitochondria?.count || 0;
    const evoTier = g.tech?.evo || 0;

    const cityCount = countStructures(g.city);
    const spaceCount = countStructures(g.space);
    const interCount = countStructures(g.interstellar);
    const buildings = cityCount + spaceCount + interCount;

    let techCount = 0;
    if (g.tech && typeof g.tech === "object") {
      for (const k of Object.keys(g.tech)) {
        const v = g.tech[k];
        if (typeof v === "number" && v > 0) techCount += v;
      }
    }

    let achievements = 0;
    if (g.stats?.achieve && typeof g.stats.achieve === "object") {
      achievements = Object.keys(g.stats.achieve).length;
    }

    const resets = g.stats?.reset || 0;
    const speciesRaw = g.race?.species || "protoplasm";
    const species = speciesRaw.charAt(0).toUpperCase() + speciesRaw.slice(1);
    const pop = Math.floor(g.resource?.[species]?.amount || g.resource?.Citizens?.amount || 0);

    const score =
      rna * 2 +
      dna * 5 +
      membranes * 15 +
      organelles * 35 +
      nucleus * 60 +
      euk * 90 +
      mito * 120 +
      evoTier * 250 +
      (speciesRaw !== "protoplasm" ? 500 : 0) +
      pop * 25 +
      cityCount * 40 +
      spaceCount * 150 +
      interCount * 300 +
      techCount * 65 +
      achievements * 400 +
      resets * 2000;

    const eraInfo = getEraInfo(g);
    const hasProgress = score > 0 || (g.stats?.days || 0) > 0;

    return {
      score: Math.max(0, Math.round(score)),
      rna,
      dna,
      organelles,
      nucleus,
      species,
      era: eraInfo.label,
      checkpoint: eraInfo.checkpoint,
      techCount,
      buildings,
      achievements,
      hasProgress,
    };
  };

  let lastReportedScore = -1;
  let lastReportedCheckpoint = "";
  let peakScore = 0;
  try {
    peakScore = parseInt(localStorage.getItem("owa_evolve_peak_score") || "0", 10) || 0;
  } catch {
    peakScore = 0;
  }

  const reportOwa = (stats) => {
    if (stats.score > peakScore) {
      peakScore = stats.score;
      try {
        localStorage.setItem("owa_evolve_peak_score", String(peakScore));
      } catch {
        // Ignore
      }
    }
    const reportable = Math.max(stats.score, peakScore);
    if (reportable <= 0) return;
    if (reportable === lastReportedScore && stats.checkpoint === lastReportedCheckpoint) return;
    lastReportedScore = reportable;
    lastReportedCheckpoint = stats.checkpoint;
    try {
      window.OWA?.score?.(reportable, { unit: "evo", checkpoint: stats.checkpoint });
    } catch {
      // Ignore
    }
  };

  /* ---------- Primordial Cellular Background Canvas on Title Screen ---------- */
  let canvasRaf = null;
  let titleVisible = true;

  const startTitleCanvas = (canvas) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const titleSprites = {};
    const spriteFiles = {
      bg: "ooze_bg.webp",
      memBack: "membrane_back.webp",
      memFront: "membrane_front.webp",
      nucleus: "nucleus.webp",
      er: "er_reticulum.webp",
      mitoA: "mito_a.webp",
      mitoB: "mito_b.webp",
      golgi: "golgi.webp",
      vesA: "vesicle_a.webp",
      vesB: "vesicle_b.webp",
      daughter: "daughter_cell.webp",
      rnaA: "rna_a.webp",
      dna0: "dna_f0.webp",
      dna1: "dna_f1.webp",
      dna2: "dna_f2.webp",
      dna3: "dna_f3.webp",
      dna4: "dna_f4.webp",
      dna5: "dna_f5.webp",
      dna6: "dna_f6.webp",
      dna7: "dna_f7.webp",
    };
    for (const [k, f] of Object.entries(spriteFiles)) {
      const im = new Image();
      im.decoding = "async";
      im.onload = () => {
        titleSprites[k] = im;
      };
      im.src = "evolve/assets/bio/" + f;
    }

    const motes = [];
    for (let i = 0; i < 38; i++) {
      motes.push({
        rx: 0.36 + Math.random() * 0.64,
        ry: Math.random(),
        vx: (Math.random() - 0.5) * 0.00022,
        vy: (Math.random() - 0.5) * 0.00022,
        r: 1.5 + Math.random() * 4.2,
        phase: Math.random() * Math.PI * 2,
        tone: i % 3 === 0 ? "amber" : "sage",
      });
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(240, window.innerHeight);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const drawCentered = (img, x, y, dw, dh, rot = 0, alpha = 1) => {
      if (!img) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    };

    let t = 0;
    const draw = () => {
      if (!titleVisible) {
        canvasRaf = null;
        return;
      }
      t += 0.016;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const sprites = titleSprites;

      // Deep hydrothermal ooze Cycles plate
      if (sprites.bg) {
        const bgAspect = sprites.bg.width / sprites.bg.height;
        const viewAspect = w / h;
        let bw, bh;
        if (viewAspect > bgAspect) {
          bw = w * 1.06;
          bh = bw / bgAspect;
        } else {
          bh = h * 1.06;
          bw = bh * bgAspect;
        }
        ctx.drawImage(sprites.bg, (w - bw) * 0.5 + Math.sin(t * 0.25) * 10, (h - bh) * 0.5 + Math.cos(t * 0.2) * 7, bw, bh);
      } else {
        ctx.fillStyle = "#121612";
        ctx.fillRect(0, 0, w, h);
      }

      // Ambient drifting bokeh motes
      for (const m of motes) {
        m.rx += m.vx;
        m.ry += m.vy;
        if (m.rx < 0.34) m.rx = 1.0;
        if (m.rx > 1.0) m.rx = 0.34;
        if (m.ry < 0) m.ry = 1.0;
        if (m.ry > 1.0) m.ry = 0;
        const a = 0.14 + 0.14 * Math.sin(t * 1.3 + m.phase);
        ctx.fillStyle = m.tone === "amber" ? `rgba(232, 184, 104, ${a})` : `rgba(126, 214, 152, ${a})`;
        ctx.beginPath();
        ctx.arc(m.rx * w, m.ry * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hero Cycles Eukaryotic Cell floating on the right half of the editorial canvas
      const cx = w * 0.72 + Math.sin(t * 0.45) * 8;
      const cy = h * 0.50 + Math.cos(t * 0.38) * 6;
      const cellR = Math.min(w * 0.23, h * 0.37);
      const bx = 1 + Math.sin(t * 1.2) * 0.022;
      const by = 1 - Math.sin(t * 1.2) * 0.018;

      // Grounded soft shadow on hydrothermal substrate
      const sh = ctx.createRadialGradient(cx + 18, cy + 24, cellR * 0.15, cx + 18, cy + 24, cellR * 1.32);
      sh.addColorStop(0, "rgba(2, 5, 3, 0.68)");
      sh.addColorStop(0.65, "rgba(3, 6, 4, 0.32)");
      sh.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx + 18, cy + 24, cellR * 1.25 * bx, cellR * 1.15 * by, 0, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting sister blastomere cells in background depth
      const d1x = cx - cellR * 1.14;
      const d1y = cy - cellR * 0.86 + Math.sin(t * 0.8) * 6;
      const d2x = cx + cellR * 0.96;
      const d2y = cy + cellR * 0.92 + Math.cos(t * 0.7) * 5;
      drawCentered(sprites.daughter, d1x, d1y, cellR * 0.92, cellR * 0.92, Math.sin(t * 0.3) * 0.2, 0.88);
      drawCentered(sprites.daughter, d2x, d2y, cellR * 0.78, cellR * 0.78, -Math.cos(t * 0.28) * 0.2, 0.84);

      // Ambient drifting RNA & spinning 3D DNA outside
      const fFloat = (t * 4.5) % 8;
      const f0 = Math.floor(fFloat);
      const f1 = (f0 + 1) % 8;
      const fBlend = fFloat - f0;
      const dnaX = cx + cellR * 1.05;
      const dnaY = cy - cellR * 0.76 + Math.sin(t * 1.1) * 5;
      drawCentered(sprites["dna" + f0], dnaX, dnaY, cellR * 0.56, cellR * 0.56, -0.35 + Math.sin(t * 0.3) * 0.12, 0.92 * (1 - fBlend * 0.45));
      drawCentered(sprites["dna" + f1], dnaX, dnaY, cellR * 0.56, cellR * 0.56, -0.35 + Math.sin(t * 0.3) * 0.12, 0.92 * fBlend);
      drawCentered(sprites.rnaA, cx - cellR * 1.08, cy + cellR * 0.76, cellR * 0.44, cellR * 0.44, t * 0.18, 0.84);

      // Back Membrane
      const memD = cellR * 2.58;
      drawCentered(sprites.memBack, cx, cy, memD * bx, memD * by, Math.sin(t * 0.22) * 0.04, 0.98);

      // Rough ER
      drawCentered(sprites.er, cx, cy, cellR * 1.52 * bx, cellR * 1.52 * by, t * 0.05, 0.92);

      // Orbiting Golgi, Vesicles, Mitochondria
      const orgAngles = [0.6, 2.3, 4.1];
      const orgSprites = [sprites.golgi, sprites.vesA, sprites.vesB];
      for (let i = 0; i < 3; i++) {
        const a = orgAngles[i] + t * (i % 2 === 0 ? 0.14 : -0.12);
        const r = cellR * 0.62;
        const sz = cellR * (i === 0 ? 0.44 : 0.34);
        drawCentered(orgSprites[i], cx + Math.cos(a) * r * bx, cy + Math.sin(a) * r * 0.92 * by, sz, sz, a * 0.6, 0.95);
      }
      for (let m = 0; m < 3; m++) {
        const a = m * ((Math.PI * 2) / 3) + 1.2 - t * 0.15;
        const r = cellR * 0.58;
        drawCentered(
          m % 2 === 0 ? sprites.mitoA : sprites.mitoB,
          cx + Math.cos(a) * r * bx,
          cy + Math.sin(a) * r * 0.92 * by,
          cellR * 0.46,
          cellR * 0.46,
          a + Math.PI * 0.5,
          0.98
        );
      }

      // Hero Nucleus
      const np = 1 + Math.sin(t * 1.6) * 0.02;
      drawCentered(sprites.nucleus, cx, cy, cellR * 0.92 * np, cellR * 0.92 * np, t * 0.04, 0.98);

      // Front Velvet Glass-Lipid Dome
      drawCentered(sprites.memFront, cx, cy, memD * bx, memD * by, Math.sin(t * 0.22) * 0.04, 0.90);

      canvasRaf = requestAnimationFrame(draw);
    };

    draw();
  };

  /* ---------- UI Mounting ---------- */
  let titleOverlay = null;
  let guideBar = null;
  let guideDismissed = false;
  let scoreBtnEl = null;
  let activeModalEl = null;
  let lastGuideStep = -1;
  let lastEraCheckpoint = "";

  const syncMuteIcons = () => {
    const muted = isEffectiveMuted();
    document.querySelectorAll("[data-owa-mute]").forEach((btn) => {
      const hasLabel = btn.hasAttribute("data-owa-label");
      btn.innerHTML = `${muted ? SVG_SOUND_OFF : SVG_SOUND_ON}${hasLabel ? `<span>${muted ? "Muted" : "Sound"}</span>` : ""}`;
    });
  };

  const openTitleScreen = () => {
    if (!titleOverlay) return;
    const stats = computeStats(getState());
    const playBtn = titleOverlay.querySelector("#owa-start-btn");
    const statusLabel = titleOverlay.querySelector("#owa-title-status-lbl");
    const statusVal = titleOverlay.querySelector("#owa-title-status-val");

    if (playBtn) {
      playBtn.textContent = stats.hasProgress ? "Continue Evolution" : "Begin Evolution";
    }
    if (statusLabel && statusVal) {
      if (stats.hasProgress) {
        statusLabel.textContent = `${stats.era} · ${stats.species}`;
        statusVal.textContent = `Evo Score ${stats.score.toLocaleString()}`;
      } else {
        statusLabel.textContent = "Starting Stage";
        statusVal.textContent = "Prehistoric · Protoplasm";
      }
    }

    titleVisible = true;
    titleOverlay.classList.remove("is-hidden");
    const canvas = titleOverlay.querySelector("#owa-title-canvas");
    if (canvas && !canvasRaf) startTitleCanvas(canvas);
  };

  const closeTitleScreen = () => {
    if (!titleOverlay || !titleVisible) return;
    ensureAudio();
    playMilestone();
    titleVisible = false;
    titleOverlay.classList.add("is-hidden");
    syncAll();
  };

  const closeModal = () => {
    if (activeModalEl) {
      activeModalEl.remove();
      activeModalEl = null;
    }
  };

  const openScoreModal = () => {
    closeModal();
    const stats = computeStats(getState());
    const backdrop = document.createElement("div");
    backdrop.className = "owa-modal-backdrop";
    backdrop.innerHTML = `
      <div class="owa-modal-sheet" role="dialog" aria-modal="true" aria-labelledby="owa-m-h">
        <div class="owa-modal-head">
          <div>
            <div class="owa-modal-kicker">Evolution Chronicle</div>
            <h2 class="owa-modal-title" id="owa-m-h">${stats.species} · ${stats.era}</h2>
          </div>
          <button class="owa-guide-dismiss" type="button" id="owa-m-x" aria-label="Close">×</button>
        </div>
        <div class="owa-modal-metrics">
          <div class="owa-modal-metric">
            <span class="owa-metric-lbl">Evo Score</span>
            <span class="owa-metric-val is-amber">${stats.score.toLocaleString()}</span>
          </div>
          <div class="owa-modal-metric">
            <span class="owa-metric-lbl">Peak Score</span>
            <span class="owa-metric-val is-sage">${Math.max(stats.score, peakScore).toLocaleString()}</span>
          </div>
          <div class="owa-modal-metric">
            <span class="owa-metric-lbl">Era</span>
            <span class="owa-metric-val">${stats.era}</span>
          </div>
        </div>
        <div class="owa-modal-list">
          <div class="owa-modal-row"><span><strong>Genetic Strands</strong> (RNA / DNA)</span><span class="mono">${stats.rna} / ${stats.dna}</span></div>
          <div class="owa-modal-row"><span><strong>Cellular Machinery</strong> (Organelles / Nuclei)</span><span class="mono">${stats.organelles} / ${stats.nucleus}</span></div>
          <div class="owa-modal-row"><span><strong>Civilization &amp; Space Structures</strong></span><span class="mono">${stats.buildings}</span></div>
          <div class="owa-modal-row"><span><strong>Technologies &amp; Milestones</strong></span><span class="mono">${stats.techCount} tech · ${stats.achievements} ach</span></div>
        </div>
        <div class="owa-modal-actions">
          <button class="owa-btn-primary" type="button" id="owa-m-done">Continue Playing</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    activeModalEl = backdrop;
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    backdrop.querySelector("#owa-m-x")?.addEventListener("click", closeModal);
    backdrop.querySelector("#owa-m-done")?.addEventListener("click", closeModal);
  };

  const openGuideModal = () => {
    closeModal();
    const backdrop = document.createElement("div");
    backdrop.className = "owa-modal-backdrop";
    backdrop.innerHTML = `
      <div class="owa-modal-sheet" role="dialog" aria-modal="true" aria-labelledby="owa-g-h">
        <div class="owa-modal-head">
          <div>
            <div class="owa-modal-kicker">Field Guide</div>
            <h2 class="owa-modal-title" id="owa-g-h">How Evolve Works</h2>
          </div>
          <button class="owa-guide-dismiss" type="button" id="owa-g-x" aria-label="Close">×</button>
        </div>
        <div class="owa-modal-list">
          <div class="owa-modal-row"><span><strong>1. Primordial Spark</strong> — Click <em>RNA</em> to gather strands, then fold them into <em>DNA</em>.</span><span class="mono">0 → 10 RNA</span></div>
          <div class="owa-modal-row"><span><strong>2. Automate Growth</strong> — Build <em>Membranes</em> for capacity, <em>Organelles</em> for auto-RNA, and <em>Nuclei</em> for auto-DNA.</span><span class="mono">AUTO / SEC</span></div>
          <div class="owa-modal-row"><span><strong>3. Choose Your Kingdom</strong> — Evolve <em>Eukaryotic Cells</em>, <em>Mitochondria</em>, and <em>Sexual Reproduction</em> to branch into Animal, Plant, or Fungal species.</span><span class="mono">SENTIENCE</span></div>
          <div class="owa-modal-row"><span><strong>4. Found a Civilization</strong> — Once sentient, unlock Buildings, Jobs, Research, Government, and eventually Space Exploration.</span><span class="mono">ENDLESS</span></div>
          <div class="owa-modal-row"><span><strong>Shortcuts</strong> — Hover any button to see costs &amp; effects. Press <em>M</em> to mute audio or <em>?</em> for this guide.</span><span class="mono">M · ? · ESC</span></div>
        </div>
        <div class="owa-modal-actions">
          <button class="owa-btn-secondary" type="button" id="owa-g-showbar">Show Step Tracker</button>
          <button class="owa-btn-primary" type="button" id="owa-g-ok">Back to Lab</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    activeModalEl = backdrop;
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    backdrop.querySelector("#owa-g-x")?.addEventListener("click", closeModal);
    backdrop.querySelector("#owa-g-ok")?.addEventListener("click", closeModal);
    backdrop.querySelector("#owa-g-showbar")?.addEventListener("click", () => {
      guideDismissed = false;
      closeModal();
      syncAll();
    });
  };

  const buildTitleOverlay = () => {
    const el = document.createElement("div");
    el.className = "owa-title-overlay";
    el.id = "owa-title";
    el.innerHTML = `
      <canvas id="owa-title-canvas"></canvas>
      <div class="owa-title-scrim"></div>
      <div class="owa-title-top">
        <button class="owa-bar-btn" type="button" data-owa-mute data-owa-label id="owa-t-mute" title="Toggle sound (M)">
          ${isEffectiveMuted() ? SVG_SOUND_OFF : SVG_SOUND_ON}
          <span>${isEffectiveMuted() ? "Muted" : "Sound"}</span>
        </button>
        <button class="owa-bar-btn" type="button" id="owa-t-fs" title="Toggle fullscreen">
          ${SVG_FS}
          <span>Fullscreen</span>
        </button>
      </div>

      <div class="owa-title-main">
        <div class="owa-title-eyebrow">Evolutionary Civilization Idle</div>
        <h1 class="owa-title-heading">EVOLVE</h1>
        <p class="owa-title-lead">
          Begin as a single strand of RNA in primordial ooze. Unlock DNA, automate cellular life, choose a species kingdom, and guide a civilization into deep space.
        </p>

        <div class="owa-arc-list" aria-label="Progression overview">
          <div class="owa-arc-row">
            <span class="owa-arc-idx">01</span>
            <span class="owa-arc-copy"><strong>Spark Life:</strong> gather RNA, fold DNA, and grow organelles that generate resources automatically.</span>
          </div>
          <div class="owa-arc-row">
            <span class="owa-arc-idx">02</span>
            <span class="owa-arc-copy"><strong>Evolve a Species:</strong> advance through multicellular biology and choose Animal, Plant, or Fungal traits.</span>
          </div>
          <div class="owa-arc-row">
            <span class="owa-arc-idx">03</span>
            <span class="owa-arc-copy"><strong>Build &amp; Ascend:</strong> establish a settlement, research science, harness power, and launch into the cosmos.</span>
          </div>
        </div>

        <div class="owa-title-cta-row">
          <button class="owa-btn-primary" type="button" id="owa-start-btn">Begin Evolution</button>
          <div class="owa-title-status">
            <span class="owa-title-status-label" id="owa-title-status-lbl">Starting Stage</span>
            <span class="owa-title-status-val" id="owa-title-status-val">Prehistoric · Protoplasm</span>
          </div>
        </div>
      </div>

      <div class="owa-title-footer">
        <span>Created by Demagorddon · Open Web Arcade Edition</span>
        <span>Press Enter to Start · M to Mute</span>
      </div>
    `;
    document.body.appendChild(el);
    titleOverlay = el;

    el.querySelector("#owa-start-btn")?.addEventListener("click", closeTitleScreen);
    el.querySelector("#owa-t-mute")?.addEventListener("click", () => {
      ensureAudio();
      userMuted = !userMuted;
      syncMasterGain();
      if (!isEffectiveMuted()) playUi();
    });
    el.querySelector("#owa-t-fs")?.addEventListener("click", toggleFullscreen);

    openTitleScreen();
  };

  const injectTopBarControls = () => {
    const topBar = document.getElementById("topBar");
    if (!topBar || topBar.querySelector(".owa-top-controls")) return;

    const cluster = document.createElement("div");
    cluster.className = "owa-top-controls";
    cluster.innerHTML = `
      <button class="owa-bar-btn is-score" type="button" id="owa-score-btn" title="Evolution Score & Milestones">
        <span>EVO</span>
        <strong id="owa-score-val">0</strong>
      </button>
      <button class="owa-bar-btn" type="button" id="owa-guide-btn" title="Field Guide (?)">
        ${SVG_BOOK}
        <span>Guide</span>
      </button>
      <button class="owa-bar-btn" type="button" data-owa-mute id="owa-mute-btn" title="Toggle sound (M)">
        ${isEffectiveMuted() ? SVG_SOUND_OFF : SVG_SOUND_ON}
      </button>
      <button class="owa-bar-btn" type="button" id="owa-home-btn" title="Title Screen">
        ${SVG_HOME}
      </button>
      <button class="owa-bar-btn" type="button" id="owa-fs-btn" title="Toggle fullscreen">
        ${SVG_FS}
      </button>
    `;
    topBar.appendChild(cluster);

    scoreBtnEl = cluster.querySelector("#owa-score-val");
    cluster.querySelector("#owa-score-btn")?.addEventListener("click", () => {
      playUi();
      openScoreModal();
    });
    cluster.querySelector("#owa-guide-btn")?.addEventListener("click", () => {
      playUi();
      openGuideModal();
    });
    cluster.querySelector("#owa-mute-btn")?.addEventListener("click", () => {
      ensureAudio();
      userMuted = !userMuted;
      syncMasterGain();
      if (!isEffectiveMuted()) playUi();
    });
    cluster.querySelector("#owa-home-btn")?.addEventListener("click", () => {
      playUi();
      openTitleScreen();
    });
    cluster.querySelector("#owa-fs-btn")?.addEventListener("click", toggleFullscreen);
  };

  const ensureGuideBar = () => {
    if (guideBar && guideBar.isConnected) return guideBar;
    const mainCol = document.getElementById("mainColumn");
    if (!mainCol) return null;

    const bar = document.createElement("div");
    bar.className = "owa-guide-bar";
    bar.id = "owa-guide-bar";
    bar.innerHTML = `
      <div class="owa-guide-left">
        <div class="owa-guide-step" id="owa-g-step">STEP 1 OF 5 · PRIMORDIAL SPARK</div>
        <div class="owa-guide-text" id="owa-g-text">Click <strong>RNA</strong> twice to synthesize your first genetic strands and unlock DNA.</div>
      </div>
      <div class="owa-guide-right">
        <span class="owa-guide-progress" id="owa-g-prog">RNA 0 / 2</span>
        <button class="owa-guide-dismiss" type="button" id="owa-g-close" title="Hide guide">×</button>
      </div>
    `;
    mainCol.insertBefore(bar, mainCol.firstChild);
    bar.querySelector("#owa-g-close")?.addEventListener("click", () => {
      playUi();
      guideDismissed = true;
      bar.classList.add("is-hidden");
      clearGuideFocus();
    });
    guideBar = bar;
    return bar;
  };

  let focusedEl = null;
  const clearGuideFocus = () => {
    if (focusedEl) {
      focusedEl.classList.remove("owa-guide-focus");
      focusedEl = null;
    }
  };

  const setGuideFocus = (selector) => {
    const el = selector ? document.querySelector(selector) : null;
    if (el === focusedEl) return;
    clearGuideFocus();
    if (el) {
      el.classList.add("owa-guide-focus");
      focusedEl = el;
    }
  };

  const updateGuide = (g) => {
    const bar = ensureGuideBar();
    if (!bar || !g) return;

    const species = g.race?.species || "protoplasm";
    if (guideDismissed || species !== "protoplasm") {
      bar.classList.add("is-hidden");
      clearGuideFocus();
      return;
    }

    bar.classList.remove("is-hidden");

    const rna = Math.floor(g.resource?.RNA?.amount || 0);
    const dna = Math.floor(g.resource?.DNA?.amount || 0);
    const hasDna = Boolean(g.evolution?.dna || g.resource?.DNA?.display);
    const hasMembrane = Boolean(g.evolution?.membrane);
    const hasOrganelles = Boolean(g.evolution?.organelles);
    const organelles = g.evolution?.organelles?.count || 0;
    const hasNucleus = Boolean(g.evolution?.nucleus);
    const nucleus = g.evolution?.nucleus?.count || 0;

    let stepNum = 1;
    let stepTitle = "STEP 1 OF 5 · PRIMORDIAL SPARK";
    let stepHtml = `Click <strong>RNA</strong> twice to gather strands and unlock <strong>Form DNA</strong>.`;
    let prog = `RNA ${rna} / 2`;
    let targetSel = "#evolution-rna";

    if (!hasDna) {
      stepNum = 1;
    } else if (!hasOrganelles) {
      stepNum = 2;
      stepTitle = "STEP 2 OF 5 · SYNTHESIZE DNA";
      if (!hasMembrane && rna < 10 && dna < 4) {
        stepHtml = `Fold <strong>RNA → DNA</strong> (need 4 DNA to unlock auto-generating <strong>Organelles</strong>, or 10 RNA for Membrane).`;
        targetSel = rna >= 2 ? "#evolution-dna" : "#evolution-rna";
      } else {
        stepHtml = `Form <strong>4 DNA</strong> to unlock <strong>Organelles</strong> — your first automatic RNA generator!`;
        targetSel = rna >= 2 ? "#evolution-dna" : "#evolution-rna";
      }
      prog = `DNA ${dna} / 4 · RNA ${rna}`;
    } else if (!hasNucleus) {
      stepNum = 3;
      stepTitle = "STEP 3 OF 5 · AUTOMATE LIFE";
      stepHtml = `Build <strong>2 Organelles</strong> so RNA generates automatically every second, unlocking the <strong>Nucleus</strong>.`;
      prog = `Organelles ${organelles} / 2`;
      const orgBtn = document.querySelector("#evolution-organelles");
      if (orgBtn && !orgBtn.classList.contains("cna")) {
        targetSel = "#evolution-organelles";
      } else {
        targetSel = dna < 4 && rna >= 2 ? "#evolution-dna" : "#evolution-rna";
      }
    } else if (nucleus < 1) {
      stepNum = 4;
      stepTitle = "STEP 4 OF 5 · AUTOMATE DNA";
      stepHtml = `Build a <strong>Nucleus</strong> to generate DNA automatically and unlock <strong>Eukaryotic Cells</strong>.`;
      prog = `Nucleus ${nucleus} / 1`;
      const nucBtn = document.querySelector("#evolution-nucleus");
      if (nucBtn && !nucBtn.classList.contains("cna")) {
        targetSel = "#evolution-nucleus";
      } else {
        targetSel = rna >= 2 && dna < 18 ? "#evolution-dna" : "#evolution-rna";
      }
    } else {
      stepNum = 5;
      stepTitle = "STEP 5 OF 5 · EVOLVE TO SENTIENCE";
      stepHtml = `Grow <strong>Eukaryotic Cells</strong> &amp; <strong>Mitochondria</strong>, then unlock <strong>Sexual Reproduction</strong> to pick your species kingdom and found a civilization!`;
      const evoTier = g.tech?.evo || 0;
      prog = evoTier >= 1 ? `Evo Tier ${evoTier}` : `Nucleus ${nucleus}`;
      targetSel = document.querySelector("#evolution-sexual_reproduction:not(.cna)")
        ? "#evolution-sexual_reproduction"
        : document.querySelector("#evolution-mitochondria:not(.cna)")
          ? "#evolution-mitochondria"
          : document.querySelector("#evolution-eukaryotic_cell:not(.cna)")
            ? "#evolution-eukaryotic_cell"
            : null;
    }

    if (lastGuideStep !== -1 && stepNum > lastGuideStep) {
      playMilestone();
    }
    lastGuideStep = stepNum;

    const sEl = bar.querySelector("#owa-g-step");
    const tEl = bar.querySelector("#owa-g-text");
    const pEl = bar.querySelector("#owa-g-prog");
    if (sEl) sEl.textContent = stepTitle;
    if (tEl && tEl.innerHTML !== stepHtml) tEl.innerHTML = stepHtml;
    if (pEl) pEl.textContent = prog;

    if (!titleVisible) {
      setGuideFocus(targetSel);
    } else {
      clearGuideFocus();
    }
  };

  /* ---------- Interactive Audio & Keyboard Wiring ---------- */
  const wireEvents = () => {
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      const actionWrap = target.closest("#mainColumn .action");
      if (actionWrap) {
        const btn = target.closest("button, a.button");
        if (btn && !actionWrap.classList.contains("cna") && !btn.hasAttribute("disabled")) {
          ensureAudio();
          const id = actionWrap.id || "";
          if (id === "evolution-rna" || id === "evolution-dna") {
            playGather();
          } else {
            playBuild();
          }
          setTimeout(syncAll, 40);
        }
        return;
      }

      if (target.closest("#mainColumn .tabs li a")) {
        ensureAudio();
        playUi();
      }
    });

    window.addEventListener("keydown", (e) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;

      if (activeModalEl) {
        if (e.key === "Escape" || e.key === "Enter") {
          e.preventDefault();
          closeModal();
        }
        return;
      }

      if (titleVisible) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          closeTitleScreen();
        } else if (e.key.toLowerCase() === "m") {
          e.preventDefault();
          ensureAudio();
          userMuted = !userMuted;
          syncMasterGain();
        }
        return;
      }

      if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        ensureAudio();
        userMuted = !userMuted;
        syncMasterGain();
      } else if (e.key === "?") {
        e.preventDefault();
        playUi();
        openGuideModal();
      } else if (e.key === "Escape") {
        e.preventDefault();
        playUi();
        openTitleScreen();
      }
    });
  };

  const syncAll = () => {
    const g = getState();
    const stats = computeStats(g);
    if (scoreBtnEl) {
      scoreBtnEl.textContent = stats.score.toLocaleString();
    }
    if (lastEraCheckpoint && stats.checkpoint !== lastEraCheckpoint) {
      playMilestone();
    }
    lastEraCheckpoint = stats.checkpoint;
    reportOwa(stats);
    updateGuide(g);
  };

  /* ---------- Boot & Mount ---------- */
  const boot = () => {
    const checkReady = () => {
      const topBar = document.getElementById("topBar");
      const mainCol = document.getElementById("mainColumn");
      if (!topBar || !mainCol) {
        setTimeout(checkReady, 60);
        return;
      }

      injectTopBarControls();
      buildTitleOverlay();
      wireEvents();
      syncAll();

      const loader = document.getElementById("owa-boot-loader");
      if (loader) loader.remove();

      setInterval(syncAll, 500);
    };
    checkReady();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
