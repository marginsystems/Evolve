(() => {
  "use strict";

  const ASSET_BASE = "evolve/assets/bio/";
  const ASSET_LIST = {
    bg: "ooze_bg.webp",
    rnaA: "rna_a.webp",
    rnaB: "rna_b.webp",
    dna0: "dna_f0.webp",
    dna1: "dna_f1.webp",
    dna2: "dna_f2.webp",
    dna3: "dna_f3.webp",
    dna4: "dna_f4.webp",
    dna5: "dna_f5.webp",
    dna6: "dna_f6.webp",
    dna7: "dna_f7.webp",
    memBack: "membrane_back.webp",
    memFront: "membrane_front.webp",
    nucleus: "nucleus.webp",
    mitoA: "mito_a.webp",
    mitoB: "mito_b.webp",
    er: "er_reticulum.webp",
    golgi: "golgi.webp",
    vesA: "vesicle_a.webp",
    vesB: "vesicle_b.webp",
    chloro: "chloroplast.webp",
    cilia: "cilia_ring.webp",
    chitin: "chitin_wall.webp",
    daughter: "daughter_cell.webp",
  };

  const imgs = {};
  window.__owaBioAssets = imgs;

  const preloadAssets = () => {
    for (const [key, file] of Object.entries(ASSET_LIST)) {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        imgs[key] = img;
      };
      img.src = ASSET_BASE + file;
    }
  };

  const getEvolveGlobal = () => {
    try {
      if (typeof window.__getEvolveGlobal === "function") {
        return window.__getEvolveGlobal();
      }
    } catch {
      // ignore
    }
    return null;
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const hash1 = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };

  const BIO_NOTES = {
    nucleus: "NUCLEUS · Nuclear pores & chromatin DNA replication",
    mito: "MITOCHONDRION · Folded cristae synthesizing ATP energy",
    chloro: "CHLOROPLAST · Stacked thylakoid grana photosynthesis",
    golgi: "GOLGI APPARATUS · Vesicular sorting & RNA cycling",
    vesicle: "SECRETORY VESICLE · Lipid transport & enzyme core",
    er: "ROUGH ER · Ribosome-studded cisternae folds",
    dna: "DNA DOUBLE HELIX · Base-paired genetic blueprint",
    rna: "RNA STRAND · Primordial ribonucleotide catalyst",
    daughter: "BLASTOMERE · Mitotic sister cell in living colony",
    membrane: "PHOSPHOLIPID BILAYER · Selective fluid membrane",
  };

  const readBioState = () => {
    const g = getEvolveGlobal();
    if (!g) {
      return {
        species: "protoplasm",
        rna: 0,
        rnaMax: 100,
        dna: 0,
        dnaMax: 100,
        membranes: 0,
        organelles: 0,
        nucleus: 0,
        eukaryotic: 0,
        mitochondria: 0,
        evoTier: 0,
        kingdom: "none",
        subPath: "none",
        isOozeAct: true,
      };
    }
    const species = g.race?.species || "protoplasm";
    const evoTier = g.tech?.evo || 0;
    let kingdom = "none";
    if (g.tech?.evo_animal) kingdom = "animal";
    else if (g.tech?.evo_plant) kingdom = "plant";
    else if (g.tech?.evo_fungi) kingdom = "fungi";

    let subPath = "none";
    if (evoTier >= 5) {
      if (g.tech?.evo_animal) subPath = "bilateral";
      else if (g.tech?.evo_fungi) subPath = "spores";
      else if (g.tech?.evo_plant) subPath = "poikilohydric";
    }

    return {
      species,
      rna: Math.floor(g.resource?.RNA?.amount || 0),
      rnaMax: Math.max(1, g.resource?.RNA?.max || 100),
      dna: Math.floor(g.resource?.DNA?.amount || 0),
      dnaMax: Math.max(1, g.resource?.DNA?.max || 100),
      membranes: g.evolution?.membrane?.count || 0,
      organelles: g.evolution?.organelles?.count || 0,
      nucleus: g.evolution?.nucleus?.count || 0,
      eukaryotic: g.evolution?.eukaryotic_cell?.count || 0,
      mitochondria: g.evolution?.mitochondria?.count || 0,
      evoTier,
      kingdom,
      subPath,
      isOozeAct: species === "protoplasm",
    };
  };

  const getSpecimenLabel = (s) => {
    if (!s.isOozeAct) {
      const sp = s.species.charAt(0).toUpperCase() + s.species.slice(1);
      return { stage: `${sp} · Cellular Archive`, mag: "140× · SPECIMEN", sub: "Sentient lineage cellular scan" };
    }
    if (s.evoTier >= 5) {
      const kMap = {
        bilateral: "Bilateral Proto-Embryo",
        spores: "Fungal Spore Colony",
        poikilohydric: "Bryophyte Cell Cluster",
      };
      return {
        stage: kMap[s.subPath] || "Differentiating Colony",
        mag: "110× · DARK-FIELD",
        sub: "Differentiated tissue structures active",
      };
    }
    if (s.evoTier >= 4) {
      return {
        stage: "Multicellular Blastula",
        mag: "130× · DARK-FIELD",
        sub: "Coordinated sister cells sharing nutrients",
      };
    }
    if (s.evoTier >= 3) {
      const kNames = {
        animal: "Phagocytic Eukaryote",
        plant: "Photosynthetic Eukaryote",
        fungi: "Chitinous Eukaryote",
      };
      return {
        stage: kNames[s.kingdom] || "Specialized Eukaryote",
        mag: "175× · DARK-FIELD",
        sub:
          s.kingdom === "animal"
            ? "Micro-cilia & pseudopod motility active"
            : s.kingdom === "plant"
              ? "Thylakoid chloroplasts harvesting light"
              : "Chitin fibril wall & budding hyphae",
      };
    }
    if (s.evoTier >= 2) {
      return {
        stage: "Mitotic Diploid Cell",
        mag: "195× · DARK-FIELD",
        sub: "Cell division & sister budding active",
      };
    }
    if (s.mitochondria > 0) {
      return {
        stage: "Energetic Eukaryote",
        mag: "225× · DARK-FIELD",
        sub: "Mitochondrial cristae synthesizing ATP",
      };
    }
    if (s.eukaryotic > 0) {
      return {
        stage: "Eukaryotic Cell",
        mag: "240× · DARK-FIELD",
        sub: "Rough endoplasmic reticulum folded around nucleus",
      };
    }
    if (s.nucleus > 0) {
      return {
        stage: "Nucleated Cell",
        mag: "260× · DARK-FIELD",
        sub: "Nuclear envelope synthesizing DNA strands",
      };
    }
    if (s.organelles > 0) {
      return {
        stage: "Prokaryotic Protocell",
        mag: "290× · DARK-FIELD",
        sub: "Golgi & vesicular organelles cycling RNA",
      };
    }
    if (s.membranes > 0) {
      return {
        stage: "Lipid Protocell",
        mag: "330× · PHASE CONTRAST",
        sub: "Phospholipid bilayer enclosing genetic strands",
      };
    }
    if (s.dna > 0) {
      return {
        stage: "Primordial Nucleic Soup",
        mag: "400× · MOLECULAR",
        sub: "Double-helix DNA condensing in hydrothermal ooze",
      };
    }
    return {
      stage: "Primordial Ooze",
      mag: "440× · MOLECULAR",
      sub: "Click the ooze or RNA to synthesize ribonucleotides",
    };
  };

  class OozeMicroscope {
    constructor(hostEl) {
      this.hostEl = hostEl;
      this.collapsed = false;
      this.t = 0;
      this.lastTs = performance.now();
      this.w = 720;
      this.h = 420;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.state = readBioState();
      this.prevState = { ...this.state };

      this.camZoom = 1.12;
      this.cellRadius = 0;
      this.cellRadiusVel = 0;
      this.membraneFlash = 0;
      this.nucleusScale = 0;
      this.erScale = 0;
      this.kingdomScale = 0;
      this.pulseShock = 0;

      this.motes = [];
      this.rnaStrands = [];
      this.dnaHelices = [];
      this.organelles = [];
      this.mitos = [];
      this.chloros = [];
      this.daughters = [];
      this.ripples = [];
      this.sparks = [];
      this.floaters = [];
      this.absorptionStreams = [];
      this.hitZones = [];
      this.hoveredTarget = null;

      this.pointer = { x: 0, y: 0, inside: false };

      this.buildDom();
      this.initAmbientMotes();
      this.syncEntities(true);
      this.bindEvents();
      this.resize();

      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    buildDom() {
      const wrap = document.createElement("section");
      wrap.id = "owa-ooze-panel";
      wrap.className = "owa-ooze-panel";
      wrap.innerHTML = `
        <div class="owa-ooze-head">
          <div class="owa-ooze-head-left">
            <span class="owa-ooze-dot"></span>
            <span class="owa-ooze-stage" id="owa-ooze-stage">Primordial Ooze</span>
            <span class="owa-ooze-sep">·</span>
            <span class="owa-ooze-sub" id="owa-ooze-sub">Click the ooze or RNA to synthesize ribonucleotides</span>
          </div>
          <div class="owa-ooze-head-right">
            <span class="owa-ooze-mag" id="owa-ooze-mag">440× · MOLECULAR</span>
            <button type="button" class="owa-ooze-toggle" id="owa-ooze-toggle" title="Collapse or expand live microscope">Hide</button>
          </div>
        </div>
        <div class="owa-ooze-stage-wrap" id="owa-ooze-stage-wrap">
          <canvas id="owa-ooze-canvas" aria-label="Live cellular evolution microscope"></canvas>
          <div class="owa-ooze-reticle" aria-hidden="true">
            <span class="r-tl"></span><span class="r-tr"></span>
            <span class="r-bl"></span><span class="r-br"></span>
          </div>
          <div class="owa-ooze-footer">
            <div class="owa-ooze-telemetry" id="owa-ooze-telemetry"></div>
            <div class="owa-ooze-hint" id="owa-ooze-hint">Click inside the ooze to harvest RNA</div>
          </div>
        </div>
      `;
      this.wrap = wrap;
      this.hostEl.appendChild(wrap);

      this.stageWrap = wrap.querySelector("#owa-ooze-stage-wrap");
      this.canvas = wrap.querySelector("#owa-ooze-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.stageEl = wrap.querySelector("#owa-ooze-stage");
      this.subEl = wrap.querySelector("#owa-ooze-sub");
      this.magEl = wrap.querySelector("#owa-ooze-mag");
      this.telEl = wrap.querySelector("#owa-ooze-telemetry");
      this.hintEl = wrap.querySelector("#owa-ooze-hint");
      this.toggleBtn = wrap.querySelector("#owa-ooze-toggle");
    }

    initAmbientMotes() {
      this.motes = [];
      for (let i = 0; i < 64; i++) {
        const layer = i < 22 ? 0 : i < 48 ? 1 : 2;
        this.motes.push({
          x: hash1(i * 3.1 + 1) * 1.4 - 0.7,
          y: hash1(i * 5.7 + 2) * 1.4 - 0.7,
          vx: (hash1(i * 7.3) - 0.5) * 0.022,
          vy: (hash1(i * 11.1) - 0.5) * 0.022,
          r: layer === 0 ? 1.4 + hash1(i) * 2.4 : layer === 1 ? 2.0 + hash1(i) * 3.0 : 3.8 + hash1(i) * 4.8,
          layer,
          hue: hash1(i * 17.3) > 0.35 ? "sage" : "amber",
          phase: hash1(i * 23.1) * Math.PI * 2,
        });
      }
    }

    bindEvents() {
      this.toggleBtn.addEventListener("click", () => {
        this.collapsed = !this.collapsed;
        this.wrap.classList.toggle("is-collapsed", this.collapsed);
        this.toggleBtn.textContent = this.collapsed ? "Show Microscope" : "Hide";
        if (!this.collapsed) {
          requestAnimationFrame(() => this.resize());
        }
      });

      this.canvas.addEventListener("pointermove", (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = e.clientX - rect.left;
        this.pointer.y = e.clientY - rect.top;
        this.pointer.inside = true;
      });
      this.canvas.addEventListener("pointerleave", () => {
        this.pointer.inside = false;
        this.hoveredTarget = null;
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.onDishInteract(e.clientX - rect.left, e.clientY - rect.top);
      });

      document.addEventListener("click", (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        const wrap = target.closest("#mainColumn .action");
        if (!wrap || wrap.classList.contains("cna")) return;
        const id = wrap.id || "";
        if (id === "evolution-rna") {
          if (this._fromDishClick) {
            this._fromDishClick = false;
          } else {
            this.triggerRnaPulse();
          }
        } else if (id === "evolution-dna") this.triggerDnaPulse();
        else if (id === "evolution-membrane") this.triggerMembranePulse();
        else if (id === "evolution-organelles") this.triggerOrganellePulse();
        else if (id === "evolution-nucleus") this.triggerNucleusPulse();
        else if (id === "evolution-eukaryotic_cell") this.triggerEukPulse();
        else if (id === "evolution-mitochondria") this.triggerMitoPulse();
        else if (
          id === "evolution-sexual_reproduction" ||
          id === "evolution-multicellular" ||
          id === "evolution-phagocytosis" ||
          id === "evolution-chloroplasts" ||
          id === "evolution-chitin"
        ) {
          this.triggerMajorEvolutionBurst();
        }
      });

      if (typeof ResizeObserver !== "undefined") {
        this.ro = new ResizeObserver(() => this.resize());
        this.ro.observe(this.stageWrap);
      }
      window.addEventListener("resize", () => this.resize());
    }

    resize() {
      if (!this.stageWrap || this.collapsed) return;
      const rect = this.stageWrap.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      if (w === this.w && h === this.h && this.canvas.width > 0) return;
      this.w = w;
      this.h = h;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    onDishInteract(px, py) {
      const cx = this.w * 0.5;
      const cy = this.h * 0.5;

      this.ripples.push({
        x: px,
        y: py,
        r: 6,
        maxR: 135,
        alpha: 0.72,
        color: "rgba(126, 214, 152, ",
      });

      for (const m of this.motes) {
        const mx = cx + m.x * this.w * 0.55;
        const my = cy + m.y * this.h * 0.55;
        const dx = mx - px;
        const dy = my - py;
        const d = Math.hypot(dx, dy) + 18;
        if (d < 190) {
          const f = (1 - d / 190) * 0.16;
          m.vx += (dx / d) * f;
          m.vy += (dy / d) * f;
        }
      }

      for (const r of this.rnaStrands) {
        const rx = cx + r.x * this.camZoom;
        const ry = cy + r.y * this.camZoom;
        const dx = rx - px;
        const dy = ry - py;
        const d = Math.hypot(dx, dy) + 24;
        if (d < 165) {
          r.vx += (dx / d) * 34;
          r.vy += (dy / d) * 34;
        }
      }

      if (this.state.isOozeAct) {
        const rnaBtn = document.querySelector("#evolution-rna:not(.cna) a.button, #evolution-rna:not(.cna) button");
        if (rnaBtn) {
          this._fromDishClick = true;
          rnaBtn.click();
          this._fromDishClick = false;
          this.spawnAbsorption(px, py, "#7ee09b", "+RNA");
          return;
        }
      }

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
        this.sparks.push({
          x: px,
          y: py,
          vx: Math.cos(a) * (24 + Math.random() * 28),
          vy: Math.sin(a) * (24 + Math.random() * 28),
          life: 0.75 + Math.random() * 0.4,
          maxLife: 1.15,
          r: 2 + Math.random() * 1.8,
          color: "#e6b86a",
        });
      }
    }

    spawnAbsorption(fromX, fromY, color, label) {
      const cx = this.w * 0.5;
      const cy = this.h * 0.5;
      this.absorptionStreams.push({
        x0: fromX,
        y0: fromY,
        cx: (fromX + cx) * 0.5 + (Math.random() - 0.5) * 60,
        cy: (fromY + cy) * 0.5 + (Math.random() - 0.5) * 60,
        x1: cx + (Math.random() - 0.5) * 24,
        y1: cy + (Math.random() - 0.5) * 24,
        t: 0,
        dur: 0.5,
        color,
      });
      if (label) {
        this.floaters.push({
          x: fromX,
          y: fromY - 6,
          vy: -26,
          life: 0.9,
          maxLife: 0.9,
          text: label,
          color,
        });
      }
    }

    triggerRnaPulse() {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.min(this.w, this.h) * 0.34;
      this.spawnAbsorption(this.w * 0.5 + Math.cos(angle) * dist, this.h * 0.5 + Math.sin(angle) * dist, "#7ee09b", null);
      this.pulseShock = Math.min(1, this.pulseShock + 0.16);
    }

    triggerDnaPulse() {
      const cx = this.w * 0.5;
      const cy = this.h * 0.5;
      // Spiral two glowing RNA synthesis strands into the center to forge DNA!
      for (let side of [-1, 1]) {
        this.spawnAbsorption(cx + side * 85, cy + side * 38, "#f2c679", null);
      }
      this.ripples.push({
        x: cx,
        y: cy,
        r: 10,
        maxR: 125,
        alpha: 0.68,
        color: "rgba(232, 184, 96, ",
      });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        this.sparks.push({
          x: cx + Math.cos(a) * 16,
          y: cy + Math.sin(a) * 16,
          vx: Math.cos(a) * (35 + Math.random() * 25),
          vy: Math.sin(a) * (35 + Math.random() * 25),
          life: 0.9,
          maxLife: 0.9,
          r: 2.3,
          color: "#f2c679",
        });
      }
    }

    triggerMembranePulse() {
      this.membraneFlash = 1.0;
      this.cellRadiusVel += 42;
      this.ripples.push({
        x: this.w * 0.5,
        y: this.h * 0.5,
        r: Math.max(24, this.cellRadius * this.camZoom * 0.8),
        maxR: Math.max(125, this.cellRadius * this.camZoom * 1.65),
        alpha: 0.85,
        color: "rgba(130, 218, 160, ",
      });
    }

    triggerOrganellePulse() {
      this.pulseShock = 0.55;
      this.ripples.push({
        x: this.w * 0.5,
        y: this.h * 0.5,
        r: 18,
        maxR: 150,
        alpha: 0.65,
        color: "rgba(222, 178, 94, ",
      });
    }

    triggerNucleusPulse() {
      this.pulseShock = 0.85;
      this.ripples.push({
        x: this.w * 0.5,
        y: this.h * 0.5,
        r: 12,
        maxR: 190,
        alpha: 0.9,
        color: "rgba(240, 176, 102, ",
      });
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        this.sparks.push({
          x: this.w * 0.5,
          y: this.h * 0.5,
          vx: Math.cos(a) * (48 + Math.random() * 44),
          vy: Math.sin(a) * (48 + Math.random() * 44),
          life: 1.1,
          maxLife: 1.1,
          r: 2.6,
          color: "#f6c978",
        });
      }
    }

    triggerEukPulse() {
      this.pulseShock = 0.7;
      this.ripples.push({
        x: this.w * 0.5,
        y: this.h * 0.5,
        r: 28,
        maxR: 185,
        alpha: 0.8,
        color: "rgba(110, 212, 168, ",
      });
    }

    triggerMitoPulse() {
      this.pulseShock = 0.75;
      this.ripples.push({
        x: this.w * 0.5,
        y: this.h * 0.5,
        r: 22,
        maxR: 175,
        alpha: 0.85,
        color: "rgba(245, 148, 76, ",
      });
    }

    triggerMajorEvolutionBurst() {
      this.pulseShock = 1.0;
      this.membraneFlash = 1.0;
      const cx = this.w * 0.5;
      const cy = this.h * 0.5;
      for (let k = 0; k < 2; k++) {
        this.ripples.push({
          x: cx,
          y: cy,
          r: 16 + k * 28,
          maxR: 240 + k * 45,
          alpha: 0.9,
          color: k === 0 ? "rgba(245, 196, 108, " : "rgba(112, 220, 152, ",
        });
      }
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + Math.random() * 0.2;
        const spd = 45 + Math.random() * 85;
        this.sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 1.2 + Math.random() * 0.5,
          maxLife: 1.7,
          r: 2.4 + Math.random() * 2.2,
          color: i % 2 === 0 ? "#f5c774" : "#7be09c",
        });
      }
    }

    syncEntities(initial = false) {
      const s = this.state;

      const targetRna =
        s.membranes === 0
          ? clamp(4 + Math.ceil(s.rna * 0.55), 4, 14)
          : clamp(2 + Math.ceil(s.rna / 22), 2, 7);
      while (this.rnaStrands.length < targetRna) {
        const i = this.rnaStrands.length;
        const ang = hash1(i * 13.7 + 1) * Math.PI * 2;
        const rad = s.membranes === 0 ? 22 + hash1(i * 7.1) * 95 : 140 + hash1(i * 9.3) * 90;
        this.rnaStrands.push({
          x: Math.cos(ang) * rad,
          y: Math.sin(ang) * rad,
          vx: (hash1(i * 4.3) - 0.5) * 14,
          vy: (hash1(i * 6.7) - 0.5) * 14,
          rot: hash1(i * 2.9) * Math.PI * 2,
          vrot: (hash1(i * 8.1) - 0.5) * 0.42,
          scale: initial ? 1 : 0.05,
          targetScale: 0.78 + hash1(i * 5.2) * 0.34,
          variant: i % 2,
          phase: hash1(i * 19.3) * Math.PI * 2,
        });
      }
      if (this.rnaStrands.length > targetRna) this.rnaStrands.length = targetRna;

      const targetDna = s.dna > 0 || s.nucleus > 0 ? clamp(1 + Math.floor(Math.sqrt(s.dna) * 0.6), 1, 5) : 0;
      while (this.dnaHelices.length < targetDna) {
        const i = this.dnaHelices.length;
        const ang = (i / Math.max(1, targetDna)) * Math.PI * 2 + 0.4;
        const rad = s.membranes > 0 ? 26 + (i % 3) * 18 : 10 + i * 26;
        this.dnaHelices.push({
          x: Math.cos(ang) * rad,
          y: Math.sin(ang) * rad,
          angle: ang,
          orbitR: rad,
          orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.16 + hash1(i * 3.9) * 0.12),
          rot: hash1(i * 11.7) * Math.PI,
          frameOffset: hash1(i * 14.3) * 8,
          scale: initial ? 1 : 0.05,
          targetScale: 0.72 + (i === 0 ? 0.20 : 0),
        });
      }
      if (this.dnaHelices.length > targetDna) this.dnaHelices.length = targetDna;

      const targetOrg = clamp(s.organelles, 0, 10);
      while (this.organelles.length < targetOrg) {
        const i = this.organelles.length;
        const kind = i % 3 === 0 ? "golgi" : i % 3 === 1 ? "vesA" : "vesB";
        const ang = i * 2.39996 + 0.6;
        const frac = 0.52 + (i % 3) * 0.11;
        this.organelles.push({
          kind,
          angle: ang,
          orbitFrac: frac,
          orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.13 + hash1(i * 6.1) * 0.10),
          rot: hash1(i * 9.7) * Math.PI * 2,
          vrot: (hash1(i * 3.1) - 0.5) * 0.22,
          scale: initial ? 1 : 0.01,
          size: kind === "golgi" ? 0.28 : 0.19 + hash1(i * 4.7) * 0.05,
          bobPhase: hash1(i * 15.1) * Math.PI * 2,
        });
      }
      if (this.organelles.length > targetOrg) this.organelles.length = targetOrg;

      const targetMito = clamp(s.mitochondria, 0, 8);
      while (this.mitos.length < targetMito) {
        const i = this.mitos.length;
        const ang = i * 2.39996 + 1.8;
        this.mitos.push({
          variant: i % 2,
          angle: ang,
          orbitFrac: 0.54 + (i % 2) * 0.13,
          orbitSpeed: (i % 2 === 0 ? -1 : 1) * (0.14 + hash1(i * 8.3) * 0.09),
          rot: ang + 0.5,
          scale: initial ? 1 : 0.01,
          size: 0.28 + hash1(i * 12.1) * 0.04,
          atpTimer: hash1(i * 17.7) * 1.8,
          bobPhase: hash1(i * 11.9) * Math.PI * 2,
        });
      }
      if (this.mitos.length > targetMito) this.mitos.length = targetMito;

      const targetChloro = s.kingdom === "plant" ? clamp(4 + s.evoTier, 4, 7) : 0;
      while (this.chloros.length < targetChloro) {
        const i = this.chloros.length;
        const ang = (i / Math.max(1, targetChloro)) * Math.PI * 2 + 0.3;
        this.chloros.push({
          angle: ang,
          orbitFrac: 0.60 + (i % 2) * 0.08,
          orbitSpeed: 0.09 + hash1(i * 4.4) * 0.07,
          rot: ang,
          scale: initial ? 1 : 0.01,
          size: 0.25,
          bobPhase: i * 1.1,
        });
      }
      if (this.chloros.length > targetChloro) this.chloros.length = targetChloro;

      const targetDaughters = s.evoTier >= 4 ? 6 : s.evoTier >= 2 ? 2 : 0;
      while (this.daughters.length < targetDaughters) {
        const i = this.daughters.length;
        const baseAng = (i / Math.max(1, targetDaughters)) * Math.PI * 2 + 0.35;
        this.daughters.push({
          angle: baseAng,
          orbitSpeed: s.evoTier >= 4 ? 0.055 : 0.12,
          distMult: s.evoTier >= 4 ? 1.18 + (i % 2) * 0.08 : 1.40,
          scale: initial ? 1 : 0.01,
          size: s.evoTier >= 4 ? 0.48 + (i % 2) * 0.04 : 0.50,
          phase: i * 1.25,
        });
      }
      if (this.daughters.length > targetDaughters) this.daughters.length = targetDaughters;
    }

    syncHud() {
      const s = this.state;
      const info = getSpecimenLabel(s);
      if (this.stageEl) this.stageEl.textContent = info.stage;
      if (this.subEl) this.subEl.textContent = info.sub;
      if (this.magEl) this.magEl.textContent = info.mag;

      const compact = this.w < 560;
      const parts = [];
      if (s.membranes > 0) parts.push(`${compact ? "Mem" : "Membrane"} ×${s.membranes}`);
      if (s.organelles > 0) parts.push(`${compact ? "Org" : "Organelles"} ×${s.organelles}`);
      if (s.nucleus > 0) parts.push(`${compact ? "Nuc" : "Nucleus"} ×${s.nucleus}`);
      if (s.eukaryotic > 0) parts.push(`ER ×${s.eukaryotic}`);
      if (s.mitochondria > 0) parts.push(`${compact ? "Mito" : "Mitochondria"} ×${s.mitochondria}`);
      if (s.evoTier >= 2) parts.push(s.evoTier >= 4 ? "Multicellular" : "Mitosis");
      if (s.kingdom !== "none") parts.push(s.kingdom.toUpperCase());

      if (this.telEl) {
        this.telEl.textContent =
          parts.length > 0 ? parts.join(" · ") : `RNA ${s.rna}/${s.rnaMax} · DNA ${s.dna}/${s.dnaMax}`;
      }

      if (this.hintEl) {
        if (this.hoveredTarget && BIO_NOTES[this.hoveredTarget.kind]) {
          this.hintEl.textContent = BIO_NOTES[this.hoveredTarget.kind];
          this.hintEl.classList.add("is-inspect");
          this.hintEl.style.opacity = "1";
        } else {
          this.hintEl.classList.remove("is-inspect");
          this.hintEl.textContent = "Click inside the ooze to harvest RNA";
          this.hintEl.style.opacity = s.isOozeAct && s.organelles < 2 ? "1" : "0";
        }
      }

      const evoTabVisible = Boolean(document.querySelector("#evolution"));
      const activeSettings = Boolean(document.querySelector("#mainColumn .tabs li.is-active a")?.textContent?.includes("Settings"));
      this.wrap.style.display = activeSettings ? "none" : "flex";
      if (!s.isOozeAct && !this._autoCollapsedCiv && !evoTabVisible) {
        this._autoCollapsedCiv = true;
        this.collapsed = true;
        this.wrap.classList.add("is-collapsed");
        this.toggleBtn.textContent = "Show Microscope";
      }
    }

    update(dt) {
      this.t += dt;

      this._pollAcc = (this._pollAcc || 0) + dt;
      if (this._pollAcc >= 0.20) {
        this._pollAcc = 0;
        const next = readBioState();
        if (next.membranes > this.state.membranes) this.triggerMembranePulse();
        if (next.organelles > this.state.organelles) this.triggerOrganellePulse();
        if (next.nucleus > this.state.nucleus) this.triggerNucleusPulse();
        if (next.eukaryotic > this.state.eukaryotic) this.triggerEukPulse();
        if (next.mitochondria > this.state.mitochondria) this.triggerMitoPulse();
        if (next.evoTier > this.state.evoTier) this.triggerMajorEvolutionBurst();
        if (next.organelles > 0 && next.rna > this.state.rna && Math.random() < 0.55) {
          this.triggerRnaPulse();
        }
        this.prevState = this.state;
        this.state = next;
        this.syncEntities(false);
        this.syncHud();
      }

      const s = this.state;
      const minDim = Math.min(this.w, this.h);

      const targetRadius =
        s.membranes > 0
          ? clamp(minDim * 0.27 + Math.log2(s.membranes + 1) * (minDim * 0.032), minDim * 0.26, minDim * 0.355)
          : 0;

      const accel = (targetRadius - this.cellRadius) * 22 - this.cellRadiusVel * 7.2;
      this.cellRadiusVel += accel * dt;
      this.cellRadius = Math.max(0, this.cellRadius + this.cellRadiusVel * dt);

      // Guaranteed zero-clipping zoom for all stages at 1440x860 & 1120x630!
      let targetZoom = 1.06;
      if (s.evoTier >= 4) targetZoom = 0.62;
      else if (s.evoTier >= 2) targetZoom = 0.74;
      else if (s.membranes > 0) targetZoom = 0.94;
      this.camZoom = lerp(this.camZoom, targetZoom, clamp(dt * 2.5, 0, 1));

      this.membraneFlash = Math.max(0, this.membraneFlash - dt * 1.4);
      this.pulseShock = Math.max(0, this.pulseShock - dt * 1.6);

      this.nucleusScale = lerp(this.nucleusScale, s.nucleus > 0 ? 1 : 0, clamp(dt * 4.5, 0, 1));
      this.erScale = lerp(this.erScale, s.eukaryotic > 0 ? 1 : 0, clamp(dt * 3.8, 0, 1));
      this.kingdomScale = lerp(this.kingdomScale, s.kingdom !== "none" ? 1 : 0, clamp(dt * 3.5, 0, 1));

      for (const m of this.motes) {
        const flowX = Math.sin(m.y * 3.2 + this.t * 0.35 + m.phase) * 0.011;
        const flowY = Math.cos(m.x * 2.8 - this.t * 0.28 + m.phase) * 0.011;
        m.vx = lerp(m.vx, flowX, dt * 1.5);
        m.vy = lerp(m.vy, flowY, dt * 1.5);
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < -0.78) m.x = 0.78;
        if (m.x > 0.78) m.x = -0.78;
        if (m.y < -0.78) m.y = 0.78;
        if (m.y > 0.78) m.y = -0.78;
      }

      for (let i = 0; i < this.rnaStrands.length; i++) {
        const r = this.rnaStrands[i];
        r.scale = lerp(r.scale, r.targetScale, clamp(dt * 5, 0, 1));
        r.rot += r.vrot * dt;
        const dist = Math.hypot(r.x, r.y) + 0.001;
        const desiredDist = s.membranes === 0 ? 28 + (i % 4) * 24 : this.cellRadius * 1.32 + 28 + (i % 3) * 22;
        const radialForce = (desiredDist - dist) * 0.65;
        const swirl = 14 / (dist * 0.02 + 1);
        const ax = (r.x / dist) * radialForce - (r.y / dist) * swirl + Math.sin(this.t * 1.2 + r.phase) * 8;
        const ay = (r.y / dist) * radialForce + (r.x / dist) * swirl + Math.cos(this.t * 1.0 + r.phase) * 8;
        r.vx = (r.vx + ax * dt) * Math.pow(0.28, dt);
        r.vy = (r.vy + ay * dt) * Math.pow(0.28, dt);
        r.x += r.vx * dt;
        r.y += r.vy * dt;
      }

      for (const d of this.dnaHelices) {
        d.scale = lerp(d.scale, d.targetScale, clamp(dt * 4.5, 0, 1));
        d.angle += d.orbitSpeed * dt;
        d.rot += 0.08 * dt;
        const desiredR = s.membranes > 0 ? Math.min(d.orbitR, this.cellRadius * 0.34) : d.orbitR;
        d.x = lerp(d.x, Math.cos(d.angle) * desiredR, clamp(dt * 3, 0, 1));
        d.y = lerp(d.y, Math.sin(d.angle) * desiredR * 0.85, clamp(dt * 3, 0, 1));
      }

      for (const o of this.organelles) {
        o.scale = lerp(o.scale, 1, clamp(dt * 5.2, 0, 1));
        o.angle += o.orbitSpeed * dt;
        o.rot += o.vrot * dt;
      }

      const cx = this.w * 0.5;
      const cy = this.h * 0.5;
      for (const m of this.mitos) {
        m.scale = lerp(m.scale, 1, clamp(dt * 5.2, 0, 1));
        m.angle += m.orbitSpeed * dt;
        m.rot = m.angle + Math.PI * 0.5 + Math.sin(this.t * 0.9 + m.bobPhase) * 0.15;
        m.atpTimer -= dt;
        if (m.atpTimer <= 0 && this.cellRadius > 20) {
          m.atpTimer = 1.4 + Math.random() * 1.4;
          const r = this.cellRadius * m.orbitFrac;
          const mx = cx + Math.cos(m.angle) * r * 1.03 * this.camZoom;
          const my = cy + Math.sin(m.angle) * r * 0.92 * this.camZoom;
          this.sparks.push({
            x: mx,
            y: my,
            vx: (Math.random() - 0.5) * 18,
            vy: -12 - Math.random() * 16,
            life: 0.85,
            maxLife: 0.85,
            r: 2.0,
            color: "#ffbe63",
          });
        }
      }

      for (const c of this.chloros) {
        c.scale = lerp(c.scale, 1, clamp(dt * 4.5, 0, 1));
        c.angle += c.orbitSpeed * dt;
        c.rot = c.angle + Math.PI * 0.45;
      }

      for (let i = 0; i < this.daughters.length; i++) {
        const d = this.daughters[i];
        d.scale = lerp(d.scale, 1, clamp(dt * 3.2, 0, 1));
        d.angle += d.orbitSpeed * dt;
        const targetDist = s.evoTier >= 4 ? 1.18 + (i % 2) * 0.08 : 1.38;
        d.distMult = lerp(d.distMult, targetDist, clamp(dt * 2.2, 0, 1));
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += (rp.maxR - rp.r) * clamp(dt * 4.8, 0, 1) + 26 * dt;
        rp.alpha -= dt * 1.05;
        if (rp.alpha <= 0.01) this.ripples.splice(i, 1);
      }

      for (let i = this.absorptionStreams.length - 1; i >= 0; i--) {
        const a = this.absorptionStreams[i];
        a.t += dt / a.dur;
        if (a.t >= 1) {
          this.sparks.push({
            x: a.x1,
            y: a.y1,
            vx: (Math.random() - 0.5) * 26,
            vy: (Math.random() - 0.5) * 26,
            life: 0.55,
            maxLife: 0.55,
            r: 2.6,
            color: a.color,
          });
          this.absorptionStreams.splice(i, 1);
        }
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.pow(0.18, dt);
        sp.vy *= Math.pow(0.18, dt);
        sp.life -= dt;
        if (sp.life <= 0) this.sparks.splice(i, 1);
      }

      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const fl = this.floaters[i];
        fl.y += fl.vy * dt;
        fl.life -= dt;
        if (fl.life <= 0) this.floaters.splice(i, 1);
      }

      // Live hover detection against rendered organelles (strict priority: inner organelles always win over outer membrane!)
      let nextHover = null;
      if (this.pointer.inside) {
        let bestDist = Infinity;
        for (const z of this.hitZones) {
          const d = Math.hypot(this.pointer.x - z.x, this.pointer.y - z.y);
          if (
            d <= z.r &&
            (!nextHover ||
              z.priority > nextHover.priority ||
              (z.priority === nextHover.priority && d < bestDist))
          ) {
            bestDist = d;
            nextHover = z;
          }
        }
      }
      if (nextHover?.kind !== this.hoveredTarget?.kind) {
        this.hoveredTarget = nextHover;
        this.syncHud();
      } else {
        this.hoveredTarget = nextHover;
      }
    }

    drawSpriteCentered(img, x, y, drawW, drawH, rot = 0, alpha = 1, shadowOffset = 0, shadowAlpha = 0) {
      if (!img) return;
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(x, y);
      if (shadowOffset > 0 && shadowAlpha > 0) {
        const sr = Math.max(drawW, drawH) * 0.42;
        ctx.save();
        ctx.translate(shadowOffset * 0.72, shadowOffset);
        ctx.rotate(rot);
        const sg = ctx.createRadialGradient(0, 0, sr * 0.12, 0, 0, sr);
        sg.addColorStop(0, `rgba(2, 6, 3, ${(shadowAlpha * alpha * 0.92).toFixed(3)})`);
        sg.addColorStop(0.58, `rgba(2, 6, 3, ${(shadowAlpha * alpha * 0.42).toFixed(3)})`);
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(0, 0, drawW * 0.44, drawH * 0.40, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      ctx.restore();
    }

    /* Draw organic hourglass extracellular bridge ONLY between outer rims of mother & daughter! */
    drawOrganicBridge(x1, y1, r1, x2, y2, r2, alpha) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist <= r1 + r2 - 6) return; // cells already nestled touching!
      const ux = dx / dist;
      const uy = dy / dist;
      const px = -uy;
      const py = ux;

      const sx = x1 + ux * (r1 * 0.92);
      const sy = y1 + uy * (r1 * 0.92);
      const ex = x2 - ux * (r2 * 0.88);
      const ey = y2 - uy * (r2 * 0.88);
      const mx = (sx + ex) * 0.5;
      const my = (sy + ey) * 0.5;

      const wStart = Math.min(r1 * 0.24, 20);
      const wEnd = Math.min(r2 * 0.26, 16);
      const wWaist = Math.min(wStart, wEnd) * 0.34;

      const ctx = this.ctx;
      ctx.save();
      const grad = ctx.createLinearGradient(sx, sy, ex, ey);
      grad.addColorStop(0, `rgba(124, 212, 156, ${alpha * 0.52})`);
      grad.addColorStop(0.5, `rgba(214, 182, 114, ${alpha * 0.36})`);
      grad.addColorStop(1, `rgba(124, 212, 156, ${alpha * 0.52})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx + px * wStart, sy + py * wStart);
      ctx.quadraticCurveTo(mx + px * wWaist, my + py * wWaist, ex + px * wEnd, ey + py * wEnd);
      ctx.lineTo(ex - px * wEnd, ey - py * wEnd);
      ctx.quadraticCurveTo(mx - px * wWaist, my - py * wWaist, sx - px * wStart, sy - py * wStart);
      ctx.closePath();
      ctx.fill();

      // Delicate luminous extracellular rim edges
      ctx.strokeStyle = `rgba(170, 232, 188, ${alpha * 0.45})`;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(sx + px * wStart, sy + py * wStart);
      ctx.quadraticCurveTo(mx + px * wWaist, my + py * wWaist, ex + px * wEnd, ey + py * wEnd);
      ctx.moveTo(sx - px * wStart, sy - py * wStart);
      ctx.quadraticCurveTo(mx - px * wWaist, my - py * wWaist, ex - px * wEnd, ey - py * wEnd);
      ctx.stroke();
      ctx.restore();
    }

    draw() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const s = this.state;
      this.hitZones = [];

      // 0. Cycles Hydrothermal Ooze Backdrop
      ctx.clearRect(0, 0, w, h);
      if (imgs.bg) {
        const bgAspect = imgs.bg.width / imgs.bg.height;
        const viewAspect = w / h;
        let bw, bh;
        if (viewAspect > bgAspect) {
          bw = w * 1.07;
          bh = bw / bgAspect;
        } else {
          bh = h * 1.07;
          bw = bh * bgAspect;
        }
        ctx.drawImage(imgs.bg, cx - bw * 0.5 + Math.sin(this.t * 0.21) * 9, cy - bh * 0.5 + Math.cos(this.t * 0.17) * 6, bw, bh);
      } else {
        ctx.fillStyle = "#0b110d";
        ctx.fillRect(0, 0, w, h);
      }

      // 1. Ultra-soft feathered underwater caustic light glow (ZERO hard straight polygon edges!)
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 3; i++) {
        ctx.save();
        const bx = w * (0.24 + i * 0.25) + Math.sin(this.t * 0.24 + i * 2.1) * 42;
        const by = h * (0.22 + (i % 2) * 0.24) + Math.cos(this.t * 0.19 + i) * 24;
        ctx.translate(bx, by);
        ctx.rotate(-0.46);
        ctx.scale(0.38, 1.45);
        const rad = Math.max(w, h) * 0.44;
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        grad.addColorStop(0, i === 1 ? "rgba(224, 178, 98, 0.075)" : "rgba(104, 198, 138, 0.055)");
        grad.addColorStop(0.55, "rgba(104, 198, 138, 0.015)");
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 2. Far & mid ambient bokeh motes
      for (const m of this.motes) {
        if (m.layer === 2) continue;
        const mx = cx + m.x * w * 0.56;
        const my = cy + m.y * h * 0.56;
        const twinkle = 0.55 + 0.45 * Math.sin(this.t * 1.4 + m.phase);
        const alpha = (m.layer === 0 ? 0.12 : 0.24) * twinkle;
        ctx.fillStyle = m.hue === "sage" ? `rgba(128, 212, 156, ${alpha})` : `rgba(232, 184, 104, ${alpha})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const breatheX = 1 + Math.sin(this.t * 1.35) * 0.022 + Math.cos(this.t * 2.1) * 0.009 + this.pulseShock * 0.04;
      const breatheY = 1 - Math.sin(this.t * 1.35) * 0.019 + Math.sin(this.t * 1.7) * 0.011 + this.pulseShock * 0.03;
      const cellX = cx + Math.sin(this.t * 0.48) * 4.5;
      const cellY = cy + Math.cos(this.t * 0.39) * 3.5;
      const scaledR = this.cellRadius * this.camZoom;

      // 3. Substrate contact shadow + Stage 1 coalescing lipid micelle precursor halo
      if (scaledR > 8) {
        ctx.save();
        const shGrad = ctx.createRadialGradient(cellX + 15, cellY + 20, scaledR * 0.16, cellX + 15, cellY + 20, scaledR * 1.30);
        shGrad.addColorStop(0, "rgba(2, 5, 3, 0.62)");
        shGrad.addColorStop(0.62, "rgba(3, 6, 4, 0.30)");
        shGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(cellX + 15, cellY + 20, scaledR * 1.24 * breatheX, scaledR * 1.15 * breatheY, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        const soupGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(w, h) * 0.40);
        soupGrad.addColorStop(0, "rgba(116, 206, 146, 0.16)");
        soupGrad.addColorStop(0.55, "rgba(218, 168, 86, 0.06)");
        soupGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = soupGrad;
        ctx.fillRect(0, 0, w, h);

        // Pre-membrane coalescing lipid micelles as player approaches 10 RNA!
        const lipidProg = clamp((s.rna + s.dna * 2) / 14, 0.12, 1.0);
        const micelleR = Math.min(w, h) * 0.28;
        ctx.save();
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2 + this.t * 0.12;
          const jitter = Math.sin(this.t * 1.4 + k * 2.3) * (16 * (1 - lipidProg * 0.55));
          const mx = cellX + Math.cos(ang) * (micelleR + jitter);
          const my = cellY + Math.sin(ang) * (micelleR * 0.92 + jitter);
          ctx.fillStyle = `rgba(134, 216, 162, ${0.14 + lipidProg * 0.24})`;
          ctx.beginPath();
          ctx.arc(mx, my, 1.8 + lipidProg * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Daughter / Multicellular Sister Cells + Organic Hourglass Rim Bridges
      if (this.daughters.length > 0 && scaledR > 12) {
        const bridgeAlpha = s.evoTier >= 4 ? 0.65 : 0.48;
        for (const d of this.daughters) {
          const dDist = scaledR * d.distMult;
          const dx = cellX + Math.cos(d.angle) * dDist * 1.06;
          const dy = cellY + Math.sin(d.angle) * dDist * 0.92;
          const dDraw = scaledR * 2.20 * d.size * d.scale;
          const dRad = dDraw * 0.38;

          this.drawOrganicBridge(cellX, cellY, scaledR * 0.98, dx, dy, dRad, bridgeAlpha * d.scale);

          const dBreathe = 1 + Math.sin(this.t * 1.6 + d.phase) * 0.025;
          this.drawSpriteCentered(
            imgs.daughter,
            dx,
            dy,
            dDraw * dBreathe,
            dDraw / dBreathe,
            Math.sin(this.t * 0.35 + d.phase) * 0.22,
            d.scale * 0.96,
            9,
            0.34
          );
          this.hitZones.push({ x: dx, y: dy, r: dRad, kind: "daughter", priority: 2 });
        }
      }

      // 5. Free / Ambient RNA Strands
      for (const r of this.rnaStrands) {
        const rx = cellX + r.x * this.camZoom;
        const ry = cellY + r.y * this.camZoom;
        const sprite = r.variant === 0 ? imgs.rnaA : imgs.rnaB;
        const sz = (s.membranes === 0 ? 92 : 54) * r.scale * this.camZoom;
        this.drawSpriteCentered(sprite, rx, ry, sz, sz, r.rot, s.membranes === 0 ? 0.98 : 0.72, s.membranes === 0 ? 10 : 6, 0.32);
        if (s.membranes === 0) {
          this.hitZones.push({ x: rx, y: ry, r: sz * 0.34, kind: "rna", priority: 3 });
        }
      }

      // 6. Kingdom Perimeter Overlays
      if (scaledR > 12 && this.kingdomScale > 0.02) {
        const ringDraw = scaledR * 2.86 * this.kingdomScale;
        if (s.kingdom === "animal" && imgs.cilia) {
          this.drawSpriteCentered(imgs.cilia, cellX, cellY, ringDraw * breatheX, ringDraw * breatheY, Math.sin(this.t * 1.8) * 0.045 + this.t * 0.075, 0.92 * this.kingdomScale);
        } else if (s.kingdom === "fungi" && imgs.chitin) {
          this.drawSpriteCentered(imgs.chitin, cellX, cellY, ringDraw * breatheX, ringDraw * breatheY, this.t * 0.028, 0.94 * this.kingdomScale);
        }
      }

      // 7. Primary Cell Back Membrane
      if (scaledR > 6 && imgs.memBack) {
        const memDraw = scaledR * 2.62;
        this.drawSpriteCentered(imgs.memBack, cellX, cellY, memDraw * breatheX, memDraw * breatheY, Math.sin(this.t * 0.25) * 0.045, clamp(scaledR / 26, 0, 1));
        this.hitZones.push({ x: cellX, y: cellY, r: scaledR * 0.98, kind: "membrane", priority: 1 });
      }

      // 8a. Rough Endoplasmic Reticulum
      if (this.erScale > 0.02 && scaledR > 14 && imgs.er) {
        const erDraw = scaledR * 1.50 * this.erScale * (1 + Math.min(s.eukaryotic - 1, 5) * 0.03);
        this.drawSpriteCentered(imgs.er, cellX, cellY, erDraw * breatheX, erDraw * breatheY, this.t * 0.05, 0.92 * this.erScale, 7, 0.26);
        this.hitZones.push({ x: cellX, y: cellY, r: erDraw * 0.36, kind: "er", priority: 2 });
      }

      // 8b. 3D Rotating DNA Double Helices
      for (const d of this.dnaHelices) {
        const dx = cellX + d.x * this.camZoom;
        const dy = cellY + d.y * this.camZoom;
        const fFloat = (this.t * 5.2 + d.frameOffset) % 8;
        const f0 = Math.floor(fFloat);
        const f1 = (f0 + 1) % 8;
        const blend = fFloat - f0;
        const sz = (s.membranes === 0 ? 124 : 66) * d.scale * this.camZoom;
        const baseAlpha = s.nucleus > 0 ? 0.54 : 0.98;
        this.drawSpriteCentered(imgs["dna" + f0], dx, dy, sz, sz, d.rot, baseAlpha * (1 - blend * 0.5), 8, 0.28);
        this.drawSpriteCentered(imgs["dna" + f1], dx, dy, sz, sz, d.rot, baseAlpha * blend, 0, 0);
        if (s.nucleus === 0) {
          this.hitZones.push({ x: dx, y: dy, r: sz * 0.35, kind: "dna", priority: 4 });
        }
      }

      // 8c..8f. Interior Organelles inside the cell membrane
      if (scaledR > 14) {
        for (const o of this.organelles) {
          const minFrac = s.nucleus > 0 ? Math.max(o.orbitFrac, 0.56) : o.orbitFrac * 0.85;
          const r = scaledR * clamp(minFrac, 0.32, 0.74);
          const ox = cellX + Math.cos(o.angle) * r * 1.02 * breatheX;
          const oy = cellY + Math.sin(o.angle) * r * 0.91 * breatheY + Math.sin(this.t * 1.4 + o.bobPhase) * 3.0;
          const sprite = o.kind === "golgi" ? imgs.golgi : o.kind === "vesA" ? imgs.vesA : imgs.vesB;
          const sz = scaledR * 1.50 * o.size * o.scale;
          this.drawSpriteCentered(sprite, ox, oy, sz, sz, o.rot, 0.96 * o.scale, 6, 0.28);
          this.hitZones.push({ x: ox, y: oy, r: sz * 0.38, kind: o.kind === "golgi" ? "golgi" : "vesicle", priority: 4 });
        }

        for (const c of this.chloros) {
          const r = scaledR * clamp(c.orbitFrac, 0.52, 0.75);
          const ox = cellX + Math.cos(c.angle) * r * 1.02 * breatheX;
          const oy = cellY + Math.sin(c.angle) * r * 0.91 * breatheY + Math.sin(this.t * 1.3 + c.bobPhase) * 2.5;
          const sz = scaledR * 1.50 * c.size * c.scale;
          this.drawSpriteCentered(imgs.chloro, ox, oy, sz, sz, c.rot, 0.97 * c.scale, 6, 0.28);
          this.hitZones.push({ x: ox, y: oy, r: sz * 0.38, kind: "chloro", priority: 5 });
        }

        for (const m of this.mitos) {
          const r = scaledR * clamp(m.orbitFrac, 0.50, 0.74);
          const ox = cellX + Math.cos(m.angle) * r * 1.02 * breatheX;
          const oy = cellY + Math.sin(m.angle) * r * 0.91 * breatheY + Math.sin(this.t * 1.5 + m.bobPhase) * 2.8;
          const sz = scaledR * 1.56 * m.size * m.scale;
          const sprite = m.variant === 0 ? imgs.mitoA : imgs.mitoB;
          this.drawSpriteCentered(sprite, ox, oy, sz, sz, m.rot, 0.98 * m.scale, 7, 0.32);
          this.hitZones.push({ x: ox, y: oy, r: sz * 0.38, kind: "mito", priority: 5 });
        }

        if (this.nucleusScale > 0.02 && imgs.nucleus) {
          const nucPulse = 1 + Math.sin(this.t * 1.8) * 0.02;
          const nucGrowth = 1 + Math.min(Math.max(0, s.nucleus - 1), 6) * 0.028;
          const nucDraw = scaledR * 0.92 * this.nucleusScale * nucPulse * nucGrowth;
          const nx = cellX + Math.sin(this.t * 0.55) * 2.2;
          const ny = cellY + Math.cos(this.t * 0.45) * 1.8;
          this.drawSpriteCentered(imgs.nucleus, nx, ny, nucDraw, nucDraw, this.t * 0.04, 0.98 * this.nucleusScale, 10, 0.38);
          this.hitZones.push({ x: nx, y: ny, r: nucDraw * 0.36, kind: "nucleus", priority: 6 });
        }
      }

      // 9. Primary Cell Front Velvet Glass-Lipid Dome
      if (scaledR > 6 && imgs.memFront) {
        const memDraw = scaledR * 2.62;
        this.drawSpriteCentered(imgs.memFront, cellX, cellY, memDraw * breatheX, memDraw * breatheY, Math.sin(this.t * 0.25) * 0.045, clamp(scaledR / 26, 0, 1) * 0.92);

        if (this.membraneFlash > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.strokeStyle = `rgba(245, 212, 134, ${this.membraneFlash * 0.65})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.ellipse(cellX, cellY, scaledR * 1.04 * breatheX, scaledR * 0.96 * breatheY, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 10. Subtle optical microscope hover reticle around inspected organelle
      if (this.hoveredTarget && this.hoveredTarget.kind !== "membrane") {
        const hz = this.hoveredTarget;
        ctx.save();
        ctx.strokeStyle = "rgba(239, 232, 218, 0.48)";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(hz.x, hz.y, hz.r + 5, this.t * 0.6, this.t * 0.6 + Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 11. Endocytosis Absorption Trails & ATP Sparks
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const a of this.absorptionStreams) {
        const u = clamp(a.t, 0, 1);
        const inv = 1 - u;
        const px = inv * inv * a.x0 + 2 * inv * u * a.cx + u * u * a.x1;
        const py = inv * inv * a.y0 + 2 * inv * u * a.cy + u * u * a.y1;
        const grad = ctx.createRadialGradient(px, py, 0.5, px, py, 14);
        grad.addColorStop(0, a.color);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const sp of this.sparks) {
        const k = clamp(sp.life / sp.maxLife, 0, 1);
        ctx.globalAlpha = k;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * (0.5 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 12. Fluid Ripples
      for (const rp of this.ripples) {
        ctx.save();
        ctx.strokeStyle = `${rp.color}${clamp(rp.alpha, 0, 1)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 13. Near Foreground Bokeh Motes
      for (const m of this.motes) {
        if (m.layer !== 2) continue;
        const mx = cx + m.x * w * 0.62;
        const my = cy + m.y * h * 0.62;
        const alpha = 0.07 + 0.05 * Math.sin(this.t * 1.1 + m.phase);
        ctx.fillStyle = m.hue === "sage" ? `rgba(148, 224, 174, ${alpha})` : `rgba(242, 198, 122, ${alpha})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 14. Floating micro-labels (+RNA)
      for (const fl of this.floaters) {
        const k = clamp(fl.life / fl.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = k;
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = fl.color;
        ctx.textAlign = "center";
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
      }

      // 15. Subtle optical microscope vignette
      const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.34, cx, cy, Math.max(w, h) * 0.72);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(8, 10, 8, 0.50)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    loop(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      if (!this.collapsed) {
        this.update(dt);
        this.draw();
      }
      this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
    }
  }

  const mountMicroscope = () => {
    preloadAssets();
    const tryMount = () => {
      const mainCol = document.getElementById("mainColumn");
      if (!mainCol || document.getElementById("owa-ooze-panel")) {
        if (!mainCol) setTimeout(tryMount, 80);
        return;
      }
      window.__owaOozeSim = new OozeMicroscope(mainCol);
    };
    tryMount();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountMicroscope, { once: true });
  } else {
    mountMicroscope();
  }
})();
