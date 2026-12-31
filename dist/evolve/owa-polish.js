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

  let noiseBuf = null;
  const getNoiseBuffer = (ctx) => {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  };

  const playNoise = (duration, freq, Q = 1.8, volume = 0.16, filterType = "bandpass", delay = 0) => {
    if (isEffectiveMuted()) return;
    const ctx = ensureAudio();
    if (!ctx || !masterGain) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, t0);
    filt.Q.setValueAtTime(Q, t0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.025, duration * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(masterGain);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  };

  let gatherStep = 0;
  let lastGatherMs = 0;
  const GATHER_SCALE = [329.63, 369.99, 440, 493.88, 554.37];
  const playGather = () => {
    const now = performance.now();
    if (now - lastGatherMs > 1600) gatherStep = 0;
    lastGatherMs = now;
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

  /* Bespoke Organic Biological Wet-Lab Micro-Foley (100% Web Audio, strictly obeys mute/OWA volume!) */
  const playBioSfx = (kind) => {
    if (isEffectiveMuted()) return;
    switch (kind) {
      case "endocytosis": {
        const now = performance.now();
        if (now - lastGatherMs > 1600) gatherStep = 0;
        lastGatherMs = now;
        const base = [293.66, 329.63, 369.99, 440.0, 493.88][gatherStep % 5];
        gatherStep++;
        playTone(base * 0.82, 0.095, "sine", 0.36, base * 1.24);
        playNoise(0.036, 1280, 3.2, 0.10, "bandpass", 0.01);
        break;
      }
      case "cluster": {
        playBioSfx("endocytosis");
        playTone(493.88, 0.13, "sine", 0.34, 659.25, 0.065);
        playNoise(0.045, 1520, 3.0, 0.11, "bandpass", 0.065);
        break;
      }
      case "dna_zip": {
        playNoise(0.095, 2250, 2.4, 0.08, "bandpass", 0);
        playTone(440.0, 0.14, "sine", 0.28, 466.16, 0.0);
        playTone(554.37, 0.16, "triangle", 0.24, 587.33, 0.045);
        playTone(659.25, 0.24, "sine", 0.32, null, 0.095);
        break;
      }
      case "membrane_fuse": {
        playNoise(0.32, 390, 1.1, 0.16, "lowpass", 0);
        playTone(196.0, 0.38, "sine", 0.32, 220.0, 0.02);
        playTone(293.66, 0.36, "triangle", 0.22, null, 0.07);
        playTone(392.0, 0.42, "sine", 0.28, null, 0.13);
        break;
      }
      case "organelle_bud": {
        playTone(329.63, 0.14, "sine", 0.30, 440.0, 0);
        playTone(523.25, 0.22, "triangle", 0.22, null, 0.065);
        playNoise(0.05, 1100, 2.8, 0.08, "bandpass", 0.02);
        break;
      }
      case "nucleus_condense": {
        playNoise(0.28, 460, 1.4, 0.12, "lowpass", 0);
        playTone(146.83, 0.52, "sine", 0.34, null, 0);
        playTone(293.66, 0.44, "triangle", 0.24, null, 0.06);
        playTone(440.0, 0.46, "sine", 0.26, null, 0.13);
        playTone(587.33, 0.50, "sine", 0.22, null, 0.21);
        break;
      }
      case "er_unfurl": {
        const notes = [329.63, 392.0, 493.88, 587.33, 659.25];
        notes.forEach((n, idx) => playTone(n, 0.26, idx % 2 ? "triangle" : "sine", 0.22, null, idx * 0.048));
        playNoise(0.26, 780, 1.6, 0.09, "bandpass", 0.02);
        break;
      }
      case "mito_endo": {
        playNoise(0.36, 340, 1.2, 0.15, "lowpass", 0);
        playTone(130.81, 0.28, "sine", 0.36, 164.81, 0);
        playTone(196.0, 0.32, "sine", 0.30, 261.63, 0.18);
        playTone(392.0, 0.38, "triangle", 0.22, null, 0.24);
        break;
      }
      case "mito_fission": {
        playTone(220.0, 0.18, "sine", 0.30, 311.13, 0);
        playNoise(0.06, 1400, 3.2, 0.11, "bandpass", 0.15);
        playTone(392.0, 0.24, "sine", 0.28, null, 0.16);
        playTone(523.25, 0.28, "triangle", 0.24, null, 0.21);
        break;
      }
      case "inspect_click": {
        playNoise(0.018, 1950, 4.2, 0.09, "bandpass", 0);
        playTone(680, 0.026, "sine", 0.14, 590, 0);
        break;
      }
      case "cap_bounce": {
        playTone(165, 0.095, "sine", 0.28, 112, 0);
        break;
      }
      case "pulse_wave": {
        playNoise(0.45, 520, 1.3, 0.16, "bandpass", 0);
        playTone(196.0, 0.48, "sine", 0.36, 392.0, 0);
        playTone(293.66, 0.42, "triangle", 0.24, 587.33, 0.05);
        playTone(440.0, 0.50, "sine", 0.28, 659.25, 0.11);
        break;
      }
      case "phage_lyse": {
        playNoise(0.08, 1900, 3.0, 0.14, "bandpass", 0);
        playTone(587.33, 0.11, "triangle", 0.30, 880.0, 0);
        playTone(783.99, 0.16, "sine", 0.28, 1046.5, 0.04);
        break;
      }
      case "phage_warn": {
        playTone(220.0, 0.14, "sawtooth", 0.12, 164.81, 0);
        playTone(196.0, 0.16, "sine", 0.18, 146.83, 0.09);
        break;
      }
      case "plasmid_get": {
        const notes = [440.0, 554.37, 659.25, 880.0];
        notes.forEach((n, idx) => playTone(n, 0.24, "sine", 0.26, null, idx * 0.055));
        break;
      }
      case "bloom_start": {
        playNoise(0.30, 620, 1.5, 0.11, "bandpass", 0);
        playTone(261.63, 0.32, "sine", 0.24, 329.63, 0);
        playTone(392.0, 0.36, "triangle", 0.20, 493.88, 0.07);
        break;
      }
      case "mutation_pick": {
        playTone(329.63, 0.22, "sine", 0.30, null, 0);
        playTone(493.88, 0.26, "triangle", 0.26, null, 0.06);
        playTone(659.25, 0.38, "sine", 0.30, null, 0.13);
        playTone(987.77, 0.42, "sine", 0.18, null, 0.20);
        break;
      }
      default:
        playUi();
    }
  };
  window.__owaBioSfx = playBioSfx;

  /* ---------- SVG Icons ---------- */
  const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
  const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
  const SVG_FS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
  const SVG_BOOK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
  const SVG_HOME = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`;
  const SVG_BACK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>`;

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

  let bonusEvoScore = 0;
  try {
    const rawTwists = localStorage.getItem("owa_evolve_twists_v1");
    if (rawTwists) {
      const parsed = JSON.parse(rawTwists);
      if (parsed && typeof parsed.bonusEvo === "number" && Number.isFinite(parsed.bonusEvo)) {
        bonusEvoScore = Math.max(0, Math.round(parsed.bonusEvo));
      }
    }
  } catch {
    bonusEvoScore = 0;
  }

  window.__owaSetBonusEvo = (val) => {
    const next = Math.max(0, Math.round(Number(val) || 0));
    if (next !== bonusEvoScore) {
      bonusEvoScore = next;
      syncAll();
    }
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
      resets * 2000 +
      bonusEvoScore;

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

  /* ---------- Live Real-Color DIC Optical Microscopy Canvas on Title Screen ---------- */
  let canvasRaf = null;
  let titleVisible = true;
  window.__owaTitleVisible = true;

  const startTitleCanvas = (canvas) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const heroImg = new Image();
    heroImg.decoding = "async";
    let heroReady = false;
    heroImg.onload = () => {
      heroReady = true;
    };
    heroImg.src = "evolve/assets/bio/microscope_hero_dic.webp";

    // Authentic sub-micron Brownian colloids & out-of-focus Airy bokeh across thin focal planes
    const colloids = [];
    for (let i = 0; i < 95; i++) {
      const inFocus = i < 62;
      colloids.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.00012,
        vy: (Math.random() - 0.5) * 0.00012,
        r: inFocus ? 0.75 + Math.random() * 1.35 : 2.8 + Math.random() * 6.5,
        inFocus,
        phase: Math.random() * Math.PI * 2,
        amber: i % 5 === 0,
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

    let t = 0;
    const draw = () => {
      if (!titleVisible) {
        canvasRaf = null;
        return;
      }
      t += 0.016;
      const w = window.innerWidth;
      const h = window.innerHeight;

      // 1. Atmospheric Darkfield-DIC Specimen Plate with subtle thermal microscope drift
      if (heroReady) {
        const imgAspect = heroImg.naturalWidth / heroImg.naturalHeight;
        const viewAspect = w / h;
        const zoom = 1.022 + Math.sin(t * 0.35) * 0.003;
        let dw, dh;
        if (viewAspect > imgAspect) {
          dw = w * zoom;
          dh = dw / imgAspect;
        } else {
          dh = h * zoom;
          dw = dh * imgAspect;
        }
        const dx = (w - dw) * 0.5 + Math.sin(t * 0.28) * 4.5;
        const dy = (h - dh) * 0.5 + Math.cos(t * 0.22) * 3.5;
        ctx.drawImage(heroImg, dx, dy, dw, dh);
      } else {
        const bg = ctx.createRadialGradient(w * 0.64, h * 0.50, 20, w * 0.64, h * 0.50, Math.max(w, h) * 0.75);
        bg.addColorStop(0, "#3a544c");
        bg.addColorStop(0.55, "#112224");
        bg.addColorStop(1, "#060e12");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      // Atmospheric deep marine darkfield spotlight & peripheral fog framing the hero cell
      const fog = ctx.createRadialGradient(w * 0.66, h * 0.50, Math.min(w, h) * 0.14, w * 0.62, h * 0.50, Math.max(w, h) * 0.64);
      fog.addColorStop(0, "rgba(12, 32, 32, 0.10)");
      fog.addColorStop(0.38, "rgba(8, 22, 26, 0.62)");
      fog.addColorStop(0.72, "rgba(5, 14, 18, 0.88)");
      fog.addColorStop(1, "rgba(3, 8, 12, 0.96)");
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, w, h);

      // Subtle warm amber & aquamarine bounce light pools on the title backdrop
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const poolA = ctx.createRadialGradient(w * 0.66, h * 0.50, 10, w * 0.66, h * 0.50, Math.min(w, h) * 0.44);
      poolA.addColorStop(0, "rgba(108, 196, 162, 0.18)");
      poolA.addColorStop(0.55, "rgba(48, 120, 108, 0.08)");
      poolA.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = poolA;
      ctx.fillRect(0, 0, w, h);
      const poolB = ctx.createRadialGradient(w * 0.88, h * 0.82, 8, w * 0.88, h * 0.82, Math.min(w, h) * 0.36);
      poolB.addColorStop(0, "rgba(224, 154, 58, 0.14)");
      poolB.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = poolB;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // 2. Live Stochastic Bioluminescent Colloids & Out-of-Focus Optical Bokeh
      for (const c of colloids) {
        c.x += c.vx + (Math.random() - 0.5) * (c.inFocus ? 0.00028 : 0.00009);
        c.y += c.vy + (Math.random() - 0.5) * (c.inFocus ? 0.00028 : 0.00009);
        if (c.x < -0.02) c.x = 1.02;
        if (c.x > 1.02) c.x = -0.02;
        if (c.y < -0.02) c.y = 1.02;
        if (c.y > 1.02) c.y = -0.02;

        const px = c.x * w;
        const py = c.y * h;
        const shimmer = 0.68 + 0.32 * Math.sin(t * 3.1 + c.phase);

        if (c.inFocus) {
          ctx.fillStyle = c.amber
            ? `rgba(244, 192, 92, ${0.46 * shimmer})`
            : `rgba(148, 228, 204, ${0.40 * shimmer})`;
          ctx.beginPath();
          ctx.arc(px, py, c.r * 0.92, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const g = ctx.createRadialGradient(px, py, c.r * 0.1, px, py, c.r);
          g.addColorStop(0, c.amber ? `rgba(235, 178, 86, ${0.12 * shimmer})` : `rgba(116, 212, 188, ${0.10 * shimmer})`);
          g.addColorStop(0.72, `rgba(68, 134, 124, ${0.07 * shimmer})`);
          g.addColorStop(1, "rgba(68, 134, 124, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, c.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Calibrated Zeiss-style Luminous Optical Micron Scale Bar
      const barW = 76;
      const bx = w - 34 - barW;
      const by = h - 54;
      ctx.save();
      ctx.strokeStyle = "rgba(226, 236, 228, 0.76)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + barW, by);
      ctx.moveTo(bx, by - 4);
      ctx.lineTo(bx, by + 4);
      ctx.moveTo(bx + barW, by - 4);
      ctx.lineTo(bx + barW, by + 4);
      ctx.stroke();
      ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "rgba(226, 236, 228, 0.82)";
      ctx.textAlign = "center";
      ctx.fillText("25 μm · 600× DIC", bx + barW * 0.5, by - 8);
      ctx.restore();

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
    window.__owaTitleVisible = true;
    titleOverlay.classList.remove("is-hidden");
    const canvas = titleOverlay.querySelector("#owa-title-canvas");
    if (canvas && !canvasRaf) startTitleCanvas(canvas);
  };

  const closeTitleScreen = () => {
    if (!titleOverlay || !titleVisible) return;
    ensureAudio();
    playMilestone();
    titleVisible = false;
    window.__owaTitleVisible = false;
    titleOverlay.classList.add("is-hidden");
    // The live view lies over the first tab. A game that was left on Settings comes back on that tab, and its
    // rows would show through the view.
    const firstTab = document.querySelector("#mainColumn .tabs li");
    if (document.body.classList.contains("owa-ooze-fullscreen") && firstTab && !firstTab.classList.contains("is-active")) {
      firstTab.querySelector("a")?.click();
    }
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
          <div class="owa-modal-row"><span><strong>3. Benthic Twists &amp; Mutations</strong> — Click golden blooms, lyse crimson <em>Bacteriophages</em> for bonus DNA, grab rare <em>Ancient Plasmids</em> to draft adaptive mutations, and trigger <em>Metabolic Pulse</em> (Space).</span><span class="mono">SPACE · 1-3</span></div>
          <div class="owa-modal-row"><span><strong>4. Choose Your Kingdom</strong> — Evolve <em>Eukaryotic Cells</em>, <em>Mitochondria</em>, and <em>Sexual Reproduction</em> to branch into Animal, Plant, or Fungal species and reach Sentience.</span><span class="mono">SENTIENCE</span></div>
          <div class="owa-modal-row"><span><strong>5. Found a Civilization</strong> — Once sentient, unlock Buildings, Jobs, Research, Government, and eventually Space Exploration.</span><span class="mono">ENDLESS</span></div>
          <div class="owa-modal-row"><span><strong>Shortcuts</strong> — Hover any button for costs &amp; effects. Press <em>Space</em> for Pulse, <em>M</em> to mute, or <em>?</em> for this guide.</span><span class="mono">M · ? · ESC</span></div>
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
        <span class="owa-keys-only">Press Enter to Start · M to Mute</span>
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

  /* ---------- Phones: the game and its stores in one page that scrolls ---------- */
  // Evolve stands in three columns side by side. On a phone they would lie below each other in a page that
  // cannot scroll, out of reach. There one column shows at a time, and this strip switches between them.
  const phoneView = (view) => {
    const stores = view === "stores";
    document.body.classList.toggle("owa-view-stores", stores);
    document.querySelectorAll("#owa-phone-nav [data-owa-view]").forEach((b) => {
      b.setAttribute("aria-pressed", String((b.dataset.owaView === "stores") === stores));
    });
    document.getElementById("main")?.scrollTo({ top: 0 });
  };

  const injectPhoneNav = () => {
    const main = document.getElementById("main");
    if (!main || document.getElementById("owa-phone-nav")) return;
    const nav = document.createElement("nav");
    nav.className = "owa-phone-nav";
    nav.id = "owa-phone-nav";
    nav.setAttribute("aria-label", "Parts of the game");
    nav.innerHTML = `
      <button class="owa-bar-btn" type="button" id="owa-phone-back">${SVG_BACK}<b>Microscope</b></button>
      <div class="owa-phone-views">
        <i class="owa-phone-thumb" aria-hidden="true"></i>
        <button type="button" data-owa-view="game" aria-pressed="true">Game</button>
        <button type="button" data-owa-view="stores" aria-pressed="false">Resources</button>
      </div>
    `;
    main.prepend(nav);
    nav.querySelector("#owa-phone-back").addEventListener("click", () => {
      playUi();
      phoneView("game");
      // The first tab is the primordial soup. Opening it brings the microscope back.
      document.querySelector("#mainColumn .tabs li a")?.click();
    });
    nav.querySelectorAll("[data-owa-view]").forEach((b) =>
      b.addEventListener("click", () => {
        playUi();
        phoneView(b.dataset.owaView);
      })
    );
    document.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("#owa-hud-settings-btn")) phoneView("game");
    });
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
        <div class="owa-guide-head-row">
          <div class="owa-guide-step" id="owa-g-step">STEP 1 OF 5 · PRIMORDIAL SPARK</div>
          <div class="owa-guide-pips" id="owa-g-pips" aria-hidden="true">
            <span class="owa-guide-pip is-cur"></span>
            <span class="owa-guide-pip"></span>
            <span class="owa-guide-pip"></span>
            <span class="owa-guide-pip"></span>
            <span class="owa-guide-pip"></span>
          </div>
        </div>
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
    const stepChanged = stepNum !== lastGuideStep;
    lastGuideStep = stepNum;

    const sEl = bar.querySelector("#owa-g-step");
    const tEl = bar.querySelector("#owa-g-text");
    const pEl = bar.querySelector("#owa-g-prog");
    if (sEl && sEl.textContent !== stepTitle) sEl.textContent = stepTitle;
    if (tEl && tEl.innerHTML !== stepHtml) tEl.innerHTML = stepHtml;
    if (pEl && pEl.textContent !== prog) pEl.textContent = prog;
    if (stepChanged) {
      const pips = bar.querySelectorAll("#owa-g-pips .owa-guide-pip");
      pips.forEach((pip, idx) => {
        pip.classList.toggle("is-done", idx + 1 < stepNum);
        pip.classList.toggle("is-cur", idx + 1 === stepNum);
      });
    }

    if (!titleVisible) {
      setGuideFocus(targetSel);
    } else {
      clearGuideFocus();
    }
  };

  /* Sync Evolve's native .evolving progress bar with crisp stage label & ready state */
  const EVO_PHASE_NAMES = [
    [100, "SENTIENCE READY · 100%"],
    [80, "LINEAGE MATURING"],
    [60, "BODY PLAN FORMING"],
    [40, "MULTICELLULARITY"],
    [20, "KINGDOM BRANCHING"],
    [0, "EVOLVING TO SENTIENCE"],
  ];

  let lastEvoFinal = -1;
  const syncEvolvingBar = (g) => {
    const evoEl = document.querySelector("#evolution .evolving");
    if (!evoEl) return;
    const progEl = evoEl.querySelector("progress");
    const rawVal = g?.evolution?.final ?? (progEl ? Number(progEl.getAttribute("value")) || 0 : 0);
    const pct = Math.max(0, Math.min(100, Math.round(rawVal)));
    const phase = EVO_PHASE_NAMES.find(([thresh]) => pct >= thresh)?.[1] || "EVOLVING";
    const label = pct >= 100 ? phase : `EVOLVING · ${pct}% · ${phase}`;
    if (evoEl.getAttribute("data-evo-label") !== label) {
      evoEl.setAttribute("data-evo-label", label);
    }
    evoEl.classList.toggle("is-ready", pct >= 100);
    if (lastEvoFinal !== -1 && pct > lastEvoFinal) {
      playMilestone();
      window.__owaOoze3D?.onEvoFinalAdvance?.(pct);
    }
    lastEvoFinal = pct;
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
          const bioHandled =
            document.body.classList.contains("owa-ooze-fullscreen") &&
            [
              "evolution-rna",
              "evolution-dna",
              "evolution-membrane",
              "evolution-organelles",
              "evolution-nucleus",
              "evolution-eukaryotic_cell",
              "evolution-mitochondria",
            ].includes(id);
          if (!bioHandled) {
            if (id === "evolution-rna" || id === "evolution-dna") {
              playGather();
            } else {
              playBuild();
            }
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
        if (window.__owaOoze3D?.isMutationModalOpen?.()) {
          e.preventDefault();
          window.__owaOoze3D.closeMutationModal();
          return;
        }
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
      const nextScoreText = stats.score.toLocaleString();
      if (scoreBtnEl.textContent !== nextScoreText) {
        scoreBtnEl.textContent = nextScoreText;
      }
    }
    if (lastEraCheckpoint && stats.checkpoint !== lastEraCheckpoint) {
      playMilestone();
    }
    lastEraCheckpoint = stats.checkpoint;
    reportOwa(stats);
    // The soup has a microscope to go back to; the years only count from the first settlement on.
    document.body.classList.toggle("owa-in-soup", (g?.race?.species || "protoplasm") === "protoplasm");
    document.body.classList.toggle("owa-has-calendar", Boolean(g?.city?.calendar?.day));
    updateGuide(g);
    syncEvolvingBar(g);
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
      injectPhoneNav();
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
