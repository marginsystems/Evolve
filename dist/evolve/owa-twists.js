/* ==========================================================================
   EVOLVE — BENTHIC MICRO-ECOSYSTEM TWISTS, ACTIVE ABILITIES & MUTATIONS
   - Dynamic 3D Benthic Events: Hydrothermal Bloom, Bacteriophage Swarm,
     Ancient Plasmid Drifter, Osmotic Tide Surge
   - Active Cellular Ability: Metabolic Pulse ([SPACE] / Bottom-Left HUD)
   - Endocytosis Combo Streak (x2 / x3 / x4)
   - 9 Adaptive Genetic Mutations drafted at biological milestones & Plasmids
   - Persists compactly in localStorage['owa_evolve_twists_v1'] (OWA Cloud Save)
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const STORAGE_KEY = "owa_evolve_twists_v1";

export const MUTATION_CATALOG = [
  {
    id: "chemotaxis",
    tag: "MOTILITY",
    name: "Chemotactic Cilia",
    shortLabel: "Cilia",
    desc: "Sensory ciliary currents pull drifting lipid micelles straight toward your membrane.",
    effect: "Auto-engulf 1 droplet every 4.2s · +35% click capture radius",
  },
  {
    id: "crispr",
    tag: "IMMUNITY",
    name: "CRISPR-Cas Defense",
    shortLabel: "CRISPR",
    desc: "Endonuclease guide strands detect and cleave invading bacteriophages automatically.",
    effect: "Auto-lyses phages every 3.2s · 2x Phage DNA bounty (+4 DNA)",
  },
  {
    id: "thermophile",
    tag: "VENT BIO",
    name: "Thermophilic Enzymes",
    shortLabel: "Thermo",
    desc: "Heat-tolerant ribozymes thrive in volcanic plumes and accelerate mineral uptake.",
    effect: "+30% faster hydrothermal vent refills · +2 droplets per wave",
  },
  {
    id: "helicase",
    tag: "GENETICS",
    name: "Hyper-Spiral Helicase",
    shortLabel: "Helicase",
    desc: "Accelerated base-pair annealing duplicates nascent chromatin strands during folding.",
    effect: "45% chance for +1 free bonus DNA on every Form DNA zip",
  },
  {
    id: "overclock",
    tag: "BIOENERGY",
    name: "ATP Overclock",
    shortLabel: "ATP+",
    desc: "High-voltage proton gradients rapidly recharge cellular chemotaxis surges.",
    effect: "+45% Metabolic Pulse charge speed · 12s Overdrive duration",
  },
  {
    id: "coalesce",
    tag: "MEMBRANE",
    name: "Lipid Coalescence",
    shortLabel: "Coalesce",
    desc: "Amphipathic surface surfactants fuse free lipids into double-yield micelles.",
    effect: "More +2 RNA Twin-Droplet Clusters · +1 bonus RNA on combo tiers",
  },
  {
    id: "capacitor",
    tag: "METABOLISM",
    name: "Osmotic Capacitor",
    shortLabel: "Capacitor",
    desc: "Excess ribonucleotides condense into stable helical stores instead of bouncing off.",
    effect: "Every 2 droplets gathered at full RNA cap convert into +1 DNA",
  },
  {
    id: "lure",
    tag: "ECOLOGY",
    name: "Bioluminescent Lure",
    shortLabel: "Bio-Lure",
    desc: "Luminous protein beacons draw rare ancient plasmids and thermal blooms closer.",
    effect: "35% more frequent Blooms & Plasmids · +40% bonus EVO rewards",
  },
  {
    id: "symbiont",
    tag: "DEFENSE",
    name: "Symbiotic Envelope",
    shortLabel: "Symbiont",
    desc: "Armored glycocalyx shields intracellular RNA and rewards structural growth.",
    effect: "Phages cannot siphon RNA · Organelle/Mito upgrades erupt +4 lipids",
  },
];

const MUTATION_BY_ID = Object.fromEntries(MUTATION_CATALOG.map((m) => [m.id, m]));

const MILESTONE_GATES = [
  { id: "m_mem3", label: "MEMBRANE MATURATION", check: (s) => s.membranes >= 3 || s.dna >= 12 },
  { id: "m_nuc1", label: "NUCLEAR VAULT FORMED", check: (s) => s.nucleus >= 1 },
  { id: "m_mito1", label: "ENDOSYMBIOTIC POWER", check: (s) => s.mitochondria >= 1 },
  { id: "m_evo2", label: "DIPLOID RECOMBINATION", check: (s) => s.evoTier >= 2 },
  { id: "m_king", label: "KINGDOM SPECIATION", check: (s) => s.kingdom && s.kingdom !== "none" },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function createHaloMat(hexInner, hexOuter) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uInner: { value: new THREE.Color(hexInner) },
      uOuter: { value: new THREE.Color(hexOuter) },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uInner;
      uniform vec3 uOuter;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        if (d > 1.0) discard;
        float pulse = 0.85 + 0.15 * sin(uTime * 5.2);
        float core = exp(-d * d * 5.0) * 0.45;
        float ring = exp(-pow((d - 0.68) / 0.11, 2.0)) * 0.42 * pulse;
        vec3 col = mix(uOuter, uInner, core / max(core + ring, 0.001));
        float a = clamp(core + ring, 0.0, 0.72) * smoothstep(1.0, 0.74, d);
        gl_FragColor = vec4(col * a, a);
      }
    `,
  });
}

function createPhageGeoResources() {
  const capsidGeo = new THREE.IcosahedronGeometry(0.15, 0);
  const sheathGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.24, 6);
  sheathGeo.translate(0, -0.22, 0);
  const legGeo = new THREE.CylinderGeometry(0.011, 0.007, 0.22, 4);
  const haloGeo = new THREE.PlaneGeometry(0.92, 0.92);

  const capsidMat = new THREE.MeshStandardMaterial({
    color: 0xd93a58,
    emissive: 0x9c1638,
    emissiveIntensity: 0.95,
    roughness: 0.28,
    metalness: 0.18,
  });
  const sheathMat = new THREE.MeshStandardMaterial({
    color: 0x5c2440,
    emissive: 0x4a1026,
    emissiveIntensity: 0.45,
    roughness: 0.42,
    metalness: 0.25,
  });
  const haloMat = createHaloMat(0xff8496, 0xe02848);
  return { capsidGeo, sheathGeo, legGeo, haloGeo, capsidMat, sheathMat, haloMat };
}

function buildPhageGroup(res) {
  const grp = new THREE.Group();
  const halo = new THREE.Mesh(res.haloGeo, res.haloMat);
  halo.position.z = -0.06;
  halo.renderOrder = 10;
  const head = new THREE.Mesh(res.capsidGeo, res.capsidMat);
  head.renderOrder = 11;
  const sheath = new THREE.Mesh(res.sheathGeo, res.sheathMat);
  sheath.renderOrder = 11;
  grp.add(halo, head, sheath);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(res.legGeo, res.sheathMat);
    leg.position.set(Math.cos(a) * 0.09, -0.34, Math.sin(a) * 0.06);
    leg.rotation.z = Math.cos(a) * 0.62;
    leg.rotation.x = -Math.sin(a) * 0.42;
    leg.renderOrder = 11;
    grp.add(leg);
  }
  return grp;
}

function buildPlasmidGroup() {
  const grp = new THREE.Group();
  const haloGeo = new THREE.PlaneGeometry(1.38, 1.38);
  const haloMat = createHaloMat(0x98fff2, 0x26bfa8);
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.z = -0.08;
  halo.renderOrder = 10;

  const ringA = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.036, 10, 28),
    new THREE.MeshStandardMaterial({
      color: 0x62f2df,
      emissive: 0x20b5a2,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.15,
    })
  );
  ringA.renderOrder = 12;

  const ringB = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.020, 8, 24),
    new THREE.MeshStandardMaterial({
      color: 0xf6c968,
      emissive: 0xc98a22,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.20,
    })
  );
  ringB.rotation.x = 0.38;
  ringB.rotation.y = 0.28;
  ringB.renderOrder = 12;

  const beadGeo = new THREE.SphereGeometry(0.042, 8, 6);
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xfff0b2 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(beadGeo, beadMat);
    b.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, (i % 2 ? 1 : -1) * 0.03);
    b.renderOrder = 12;
    grp.add(b);
  }

  grp.add(halo, ringA, ringB);
  grp.userData.haloMat = haloMat;
  grp.userData.ringA = ringA;
  grp.userData.ringB = ringB;
  grp.visible = false;
  return grp;
}

export class BenthicTwistsController {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    stage.worldGroup.add(this.root);

    this.data = this.loadState();
    this._syncBonusEvo();

    // Active gameplay runtime state
    this.pulseCharge = 45; // Start near half-charged so players feel their first pulse quickly!
    this.overdriveTimer = 0;
    this.overdriveTickAcc = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.overflowRnaHits = 0;
    this.chemoTimer = 0;
    this.crisprTimer = 0;
    this.tideTickAcc = 0;

    // Event scheduling
    this.activeEvent = null; // { type, title, desc, accent, rem, dur }
    this.nextEventTimer = 22.0;
    this.lastEventType = null;

    // 3D Entities
    this.phageRes = createPhageGeoResources();
    this.phages = [];
    this.plasmid = buildPlasmidGroup();
    this.plasmidState = { active: false, capturing: false, capT: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), start: new THREE.Vector3() };
    this.root.add(this.plasmid);

    // Transient CRISPR cyan zap beams
    this.beams = [];
    this.beamGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 5);
    this.beamGeo.rotateZ(Math.PI * 0.5);

    // Scratch vectors
    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();

    // DOM Cache & UI mounting
    this.modalOpen = false;
    this._lastPulseKey = "";
    this._lastEventKey = "";
    this._lastComboKey = "";
    this._lastMutBtnKey = "";
    this._lastMutChipsKey = "";
    this.mountHud();
    this.bindControls();
  }

  defaultData() {
    return {
      mutations: [],
      pendingDrafts: 0,
      draftOptions: [],
      milestonesHit: [],
      bonusEvo: 0,
      phagesLysed: 0,
      plasmidsCaptured: 0,
      pulsesUsed: 0,
      bestCombo: 0,
      seenProgress: false,
    };
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === "object") {
          return {
            mutations: Array.isArray(p.mutations) ? p.mutations.filter((id) => MUTATION_BY_ID[id]) : [],
            pendingDrafts: Math.max(0, Math.min(9, parseInt(p.pendingDrafts, 10) || 0)),
            draftOptions: Array.isArray(p.draftOptions) ? p.draftOptions.filter((id) => MUTATION_BY_ID[id]) : [],
            milestonesHit: Array.isArray(p.milestonesHit) ? p.milestonesHit : [],
            bonusEvo: Math.max(0, Math.round(Number(p.bonusEvo) || 0)),
            phagesLysed: Math.max(0, parseInt(p.phagesLysed, 10) || 0),
            plasmidsCaptured: Math.max(0, parseInt(p.plasmidsCaptured, 10) || 0),
            pulsesUsed: Math.max(0, parseInt(p.pulsesUsed, 10) || 0),
            bestCombo: Math.max(0, parseInt(p.bestCombo, 10) || 0),
            seenProgress: Boolean(p.seenProgress),
          };
        }
      }
    } catch {
      // Ignore corrupt storage
    }
    return this.defaultData();
  }

  saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota errors
    }
    this._syncBonusEvo();
  }

  _syncBonusEvo() {
    try {
      window.__owaSetBonusEvo?.(this.data.bonusEvo);
    } catch {
      // Ignore
    }
  }

  hasMutation(id) {
    return this.data.mutations.includes(id);
  }

  addBonusEvo(amount) {
    const mult = this.hasMutation("lure") ? 1.4 : 1.0;
    const gain = Math.max(1, Math.round(amount * mult));
    this.data.bonusEvo += gain;
    this.saveState();
    return gain;
  }

  grantRna(amount) {
    const g = window.__getEvolveGlobal?.();
    if (!g?.resource?.RNA) return 0;
    const cur = g.resource.RNA.amount || 0;
    const max = g.resource.RNA.max || 100;
    const added = Math.max(0, Math.min(amount, max - cur));
    if (added > 0) {
      g.resource.RNA.amount = cur + added;
    }
    const overflow = amount - added;
    if (overflow > 0 && this.hasMutation("capacitor")) {
      this.overflowRnaHits += overflow;
      while (this.overflowRnaHits >= 2) {
        this.overflowRnaHits -= 2;
        if (this.grantDna(1) > 0) {
          this.stage.spawnBioCallout(new THREE.Vector3(0, 0.9, 0.25), "CAPACITOR · +1 DNA", "amber");
        }
      }
    }
    return added;
  }

  grantDna(amount) {
    const g = window.__getEvolveGlobal?.();
    if (!g?.resource?.DNA) return 0;
    if (!g.resource.DNA.display && !g.evolution?.dna) {
      // Early game before DNA unlock: convert cleanly into RNA + EVO bonus!
      this.grantRna(amount);
      this.addBonusEvo(amount * 12);
      return 0;
    }
    const cur = g.resource.DNA.amount || 0;
    const max = g.resource.DNA.max || 100;
    const added = Math.max(0, Math.min(amount, max - cur));
    if (added > 0) {
      g.resource.DNA.amount = cur + added;
    }
    const overflow = amount - added;
    if (overflow > 0) {
      this.addBonusEvo(overflow * 15);
    }
    return added;
  }

  siphonRna(amount) {
    if (this.hasMutation("symbiont")) return 0;
    const g = window.__getEvolveGlobal?.();
    if (!g?.resource?.RNA) return 0;
    const cur = g.resource.RNA.amount || 0;
    const lost = Math.min(cur, amount);
    if (lost > 0) {
      g.resource.RNA.amount = Math.max(0, cur - lost);
    }
    return lost;
  }

  /* ---------- HUD Elements & Modal Construction ---------- */
  mountHud() {
    const shell = this.stage.shell;
    if (!shell) return;

    // 1. Combo badge inside specimen header
    const speciesRow = shell.querySelector(".owa-hud-species");
    if (speciesRow) {
      const comboEl = document.createElement("span");
      comboEl.className = "owa-combo-badge";
      comboEl.id = "owa-combo-badge";
      speciesRow.appendChild(comboEl);
      this.comboEl = comboEl;
    }

    // 2. Active mutations chips inside left specimen card
    const resCard = shell.querySelector(".owa-hud-res-card");
    if (resCard) {
      const mutChips = document.createElement("div");
      mutChips.className = "owa-hud-mut-chips";
      mutChips.id = "owa-hud-mut-chips";
      resCard.appendChild(mutChips);
      this.mutChipsEl = mutChips;
    }

    // 3. Mutations button inside top-right controls
    const topRight = shell.querySelector(".owa-ooze-hud-top-right");
    const logBtn = shell.querySelector("#owa-hud-log-btn");
    if (topRight) {
      const mutBtn = document.createElement("button");
      mutBtn.type = "button";
      mutBtn.className = "owa-hud-pill-btn is-hidden";
      mutBtn.id = "owa-hud-mut-btn";
      mutBtn.title = "Adaptive Genetic Mutations";
      mutBtn.textContent = "Traits";
      if (logBtn) topRight.insertBefore(mutBtn, logBtn);
      else topRight.appendChild(mutBtn);
      this.mutBtnEl = mutBtn;
    }

    // 4. Floating Benthic Event Alert Banner
    const banner = document.createElement("div");
    banner.className = "owa-event-banner";
    banner.id = "owa-event-banner";
    banner.innerHTML = `
      <span class="owa-event-dot"></span>
      <div class="owa-event-copy">
        <span class="owa-event-title" id="owa-ev-title"></span>
        <span class="owa-event-desc" id="owa-ev-desc"></span>
      </div>
      <span class="owa-event-timer" id="owa-ev-timer"></span>
      <div class="owa-event-bar"><div class="owa-event-bar-fill" id="owa-ev-bar"></div></div>
    `;
    shell.appendChild(banner);
    this.eventBannerEl = banner;
    this.evTitleEl = banner.querySelector("#owa-ev-title");
    this.evDescEl = banner.querySelector("#owa-ev-desc");
    this.evTimerEl = banner.querySelector("#owa-ev-timer");
    this.evBarEl = banner.querySelector("#owa-ev-bar");

    // 5. Bottom-Left Active Metabolic Pulse Button
    const pulseDock = document.createElement("div");
    pulseDock.className = "owa-pulse-dock";
    pulseDock.innerHTML = `
      <button type="button" class="owa-pulse-btn" id="owa-pulse-btn" title="Trigger Metabolic Pulse (Space): Pulls lipids, blasts phages & starts ATP Overdrive">
        <span class="owa-pulse-fill" id="owa-pulse-fill"></span>
        <span class="owa-pulse-lbl" id="owa-pulse-lbl">Pulse</span>
        <span class="owa-pulse-pct" id="owa-pulse-pct">45%</span>
      </button>
    `;
    shell.appendChild(pulseDock);
    this.pulseBtnEl = pulseDock.querySelector("#owa-pulse-btn");
    this.pulseFillEl = pulseDock.querySelector("#owa-pulse-fill");
    this.pulseLblEl = pulseDock.querySelector("#owa-pulse-lbl");
    this.pulsePctEl = pulseDock.querySelector("#owa-pulse-pct");

    // 6. Adaptive Mutation Draft / Traits Modal
    const modal = document.createElement("div");
    modal.className = "owa-mut-backdrop";
    modal.id = "owa-mut-modal";
    modal.innerHTML = `
      <div class="owa-mut-sheet" role="dialog" aria-modal="true" aria-labelledby="owa-mut-h">
        <div class="owa-modal-head">
          <div>
            <div class="owa-modal-kicker" id="owa-mut-kicker">EVOLUTIONARY FORK</div>
            <h2 class="owa-modal-title" id="owa-mut-h">Select an Adaptive Mutation</h2>
          </div>
          <button class="owa-guide-dismiss" type="button" id="owa-mut-close" aria-label="Close">×</button>
        </div>
        <div id="owa-mut-body"></div>
        <div class="owa-modal-actions">
          <button class="owa-btn-secondary" type="button" id="owa-mut-defer">Defer Choice</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    this.mutModalEl = modal;
    this.mutKickerEl = modal.querySelector("#owa-mut-kicker");
    this.mutTitleEl = modal.querySelector("#owa-mut-h");
    this.mutBodyEl = modal.querySelector("#owa-mut-body");
    this.mutDeferBtn = modal.querySelector("#owa-mut-defer");
  }

  bindControls() {
    this.pulseBtnEl?.addEventListener("click", () => this.triggerPulse());
    this.mutBtnEl?.addEventListener("click", () => this.openMutationModal());
    this.mutChipsEl?.addEventListener("click", () => this.openMutationModal());
    this.mutModalEl?.addEventListener("click", (e) => {
      if (e.target === this.mutModalEl) this.closeMutationModal();
    });
    this.mutModalEl?.querySelector("#owa-mut-close")?.addEventListener("click", () => this.closeMutationModal());
    this.mutDeferBtn?.addEventListener("click", () => this.closeMutationModal());

    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (window.__owaTitleVisible) return;

      if (this.modalOpen) {
        if (e.key === "1" || e.key === "2" || e.key === "3") {
          const idx = Number(e.key) - 1;
          if (this.data.pendingDrafts > 0 && this.data.draftOptions[idx]) {
            e.preventDefault();
            this.pickMutation(idx);
          }
        }
        return;
      }

      if (e.code === "Space" && document.body.classList.contains("owa-ooze-fullscreen")) {
        if (this.pulseCharge >= 100 && this.overdriveTimer <= 0) {
          e.preventDefault();
          this.triggerPulse();
        }
      }
    });
  }

  /* ---------- Evolutionary Fork / Mutation Draft ---------- */
  queueDraft(reasonLabel = "ADAPTIVE MUTATION READY") {
    const remaining = MUTATION_CATALOG.filter((m) => !this.data.mutations.includes(m.id));
    if (remaining.length === 0) {
      // All 9 mutations mastered: grant huge bonus DNA + EVO jackpot!
      this.grantDna(8);
      const evo = this.addBonusEvo(120);
      this.stage.spawnBioCallout(new THREE.Vector3(0, 1.0, 0.3), `APEX GENOME · +${evo} EVO`, "amber");
      return;
    }
    this.data.pendingDrafts = Math.min(remaining.length, this.data.pendingDrafts + 1);
    this.ensureDraftOptions();
    this.saveState();
    this.stage.showStatus(`${reasonLabel} · Click Mutation pill to draft 1 of 3 adaptive traits!`, 3.6);
    this.syncHud();
  }

  ensureDraftOptions() {
    if (this.data.pendingDrafts <= 0) {
      this.data.draftOptions = [];
      return;
    }
    const pool = MUTATION_CATALOG.filter((m) => !this.data.mutations.includes(m.id));
    const valid = this.data.draftOptions.filter((id) => pool.some((m) => m.id === id));
    if (valid.length >= Math.min(3, pool.length)) {
      this.data.draftOptions = valid.slice(0, 3);
      return;
    }
    const shuffled = pool.slice().sort(() => Math.random() - 0.5);
    this.data.draftOptions = shuffled.slice(0, 3).map((m) => m.id);
  }

  openMutationModal() {
    if (!this.mutModalEl) return;
    this.stage.closeBioPopover();
    this.ensureDraftOptions();
    this.modalOpen = true;

    if (this.data.pendingDrafts > 0 && this.data.draftOptions.length > 0) {
      this.mutKickerEl.textContent = `EVOLUTIONARY FORK · ${this.data.pendingDrafts} DRAFT${this.data.pendingDrafts > 1 ? "S" : ""} READY`;
      this.mutTitleEl.textContent = "Choose an Adaptive Mutation";
      this.mutDeferBtn.textContent = "Defer Choice";

      const cardsHtml = this.data.draftOptions
        .map((id, idx) => {
          const m = MUTATION_BY_ID[id];
          return `
            <button type="button" class="owa-mut-card" data-pick-idx="${idx}">
              <div class="owa-mut-card-top">
                <span class="owa-mut-tag">${m.tag}</span>
                <span class="owa-mut-key">${idx + 1}</span>
              </div>
              <div class="owa-mut-name">${m.name}</div>
              <div class="owa-mut-desc">${m.desc}</div>
              <div class="owa-mut-effect">${m.effect}</div>
            </button>
          `;
        })
        .join("");
      this.mutBodyEl.innerHTML = `<div class="owa-mut-grid">${cardsHtml}</div>`;
      this.mutBodyEl.querySelectorAll("[data-pick-idx]").forEach((btn) => {
        btn.addEventListener("click", () => this.pickMutation(Number(btn.getAttribute("data-pick-idx"))));
      });
    } else {
      this.mutKickerEl.textContent = `ACTIVE GENOME · ${this.data.mutations.length} / ${MUTATION_CATALOG.length} TRAITS`;
      this.mutTitleEl.textContent = "Adapted Bio-Mutations";
      this.mutDeferBtn.textContent = "Back to Slide";
      if (this.data.mutations.length === 0) {
        this.mutBodyEl.innerHTML = `<div class="owa-mut-desc">Reach cellular milestones (Membrane ×3, Nucleus, Mitochondria, Kingdom) or capture glowing Ancient Plasmids drifting through the current to unlock adaptive mutations.</div>`;
      } else {
        const rows = this.data.mutations
          .map((id) => {
            const m = MUTATION_BY_ID[id];
            return `
              <div class="owa-mut-owned-row">
                <div>
                  <div class="owa-mut-tag">${m.tag}</div>
                  <div style="font-weight:700;color:var(--evo-ink);font-size:14px;">${m.name}</div>
                </div>
                <div style="font-family:var(--evo-font-mono);font-size:11px;color:#78efb6;text-align:right;">${m.effect}</div>
              </div>
            `;
          })
          .join("");
        this.mutBodyEl.innerHTML = `<div class="owa-mut-owned-list">${rows}</div>`;
      }
    }

    this.mutModalEl.classList.add("is-open");
  }

  closeMutationModal() {
    this.modalOpen = false;
    this.mutModalEl?.classList.remove("is-open");
  }

  pickMutation(idx) {
    const id = this.data.draftOptions[idx];
    const mut = id ? MUTATION_BY_ID[id] : null;
    if (!mut || this.data.mutations.includes(id)) return;

    this.data.mutations.push(id);
    this.data.pendingDrafts = Math.max(0, this.data.pendingDrafts - 1);
    this.data.draftOptions = [];
    if (this.data.pendingDrafts > 0) this.ensureDraftOptions();
    this.addBonusEvo(75);
    this.saveState();

    window.__owaBioSfx?.("mutation_pick");
    this.stage.pulseShock = Math.min(1, this.stage.pulseShock + 0.65);
    this.stage.membraneFlash = 0.85;
    this.stage.spawnShockwave(new THREE.Vector3(0, 0, 0.2), 0x52e0c4, Math.max(2.2, this.stage.cellRadius * 1.4), 0.72);
    this.stage.spawnBioCallout(new THREE.Vector3(0, 0.85, 0.3), `ADAPTED · ${mut.name.toUpperCase()}`, "cyan");
    this.stage.showStatus(`MUTATION ADAPTED: ${mut.name} · ${mut.effect}`, 3.4);

    if (this.data.pendingDrafts > 0) {
      this.openMutationModal();
    } else {
      this.closeMutationModal();
    }
    this.syncHud();
  }

  /* ---------- Active Cellular Ability: Metabolic Pulse ---------- */
  triggerPulse() {
    if (this.pulseCharge < 100 || this.overdriveTimer > 0) return false;
    this.pulseCharge = 0;
    this.overdriveTimer = this.hasMutation("overclock") ? 12.0 : 8.0;
    this.overdriveTickAcc = 0;
    this.data.pulsesUsed++;
    this.addBonusEvo(30);

    const r = Math.max(2.0, this.stage.cellRadius || 2.0);
    this.stage.pulseShock = 1.0;
    this.stage.membraneFlash = 0.95;
    this.stage.spawnShockwave(new THREE.Vector3(0, 0, 0.16), 0x56f0d8, r * 2.55, 0.86);
    this.stage.spawnShockwave(new THREE.Vector3(0, 0, 0.18), 0xf2c265, r * 1.65, 0.60);
    this.stage.applyRadialImpulse(new THREE.Vector3(0, 0, 0), r * 1.25, 1.15);
    window.__owaBioSfx?.("pulse_wave");

    // 1. Blast & lyse ALL active Bacteriophages immediately!
    let lysedCount = 0;
    for (let i = this.phages.length - 1; i >= 0; i--) {
      this.lysePhage(this.phages[i], true);
      lysedCount++;
    }

    // 2. Magnetically engulf up to 6 active lipid nutrient droplets!
    let pulled = 0;
    let totalRna = 0;
    const activeOrbs = this.stage.nutrients
      .filter((orb) => orb.userData.state === "active")
      .sort((a, b) => a.position.lengthSq() - b.position.lengthSq());

    for (const orb of activeOrbs) {
      if (pulled >= 6) break;
      const yld = orb.userData.yield || 1;
      if (this.stage.consumePhysicalNutrient(orb, orb.position, yld)) {
        totalRna += this.grantRna(yld);
        pulled++;
      }
    }

    const parts = [];
    if (pulled > 0) parts.push(`${pulled} lipids engulfed (+${totalRna} RNA)`);
    if (lysedCount > 0) parts.push(`${lysedCount} phage${lysedCount > 1 ? "s" : ""} lysed`);
    parts.push(`${Math.round(this.overdriveTimer)}s ATP Overdrive`);

    this.stage.spawnBioCallout(new THREE.Vector3(0, r * 0.72, 0.25), "METABOLIC PULSE · OVERDRIVE", "cyan");
    this.stage.showStatus(`METABOLIC PULSE · ${parts.join(" · ")}`, 3.2);
    this.syncHud();
    return true;
  }

  /* ---------- Dynamic Benthic Twist Events ---------- */
  triggerEvent(forcedType = null) {
    const s = this.stage.state;
    const candidates = ["bloom", "plasmid", "tide"];
    if (s.membranes >= 1) candidates.push("phage", "phage"); // Phages unlock once you have a membrane!

    let type = forcedType;
    if (!type) {
      const filtered = candidates.filter((t) => t !== this.lastEventType);
      type = filtered[Math.floor(Math.random() * filtered.length)] || "bloom";
    }
    this.lastEventType = type;

    if (type === "bloom") {
      this.activeEvent = {
        type: "bloom",
        title: "HYDROTHERMAL NUTRIENT BLOOM",
        desc: "Vents flaring! 2.5x refill rate · Click golden droplets for bonus RNA & combo streaks.",
        accent: "amber",
        rem: 16.0,
        dur: 16.0,
      };
      this.stage.eruptHydrothermalVent(6);
      window.__owaBioSfx?.("bloom_start");
    } else if (type === "phage") {
      const count = clamp(3 + Math.floor(s.evoTier / 2), 3, 5);
      this.spawnPhageSwarm(count);
      this.activeEvent = {
        type: "phage",
        title: "BACTERIOPHAGE SWARM",
        desc: "Crimson phages approaching! Click them (or trigger Pulse) to lyse for bonus DNA.",
        accent: "crimson",
        rem: 22.0,
        dur: 22.0,
      };
      window.__owaBioSfx?.("phage_warn");
    } else if (type === "plasmid") {
      this.spawnAncientPlasmid();
      this.activeEvent = {
        type: "plasmid",
        title: "ANCIENT PLASMID DRIFTER",
        desc: "A glowing cyan-gold DNA ring is crossing the slide! Click it to draft a Mutation.",
        accent: "cyan",
        rem: 22.0,
        dur: 22.0,
      };
      window.__owaBioSfx?.("bloom_start");
    } else {
      this.activeEvent = {
        type: "tide",
        title: "OSMOTIC TIDE SURGE",
        desc: "Rich abyssal currents accelerate passive RNA & DNA biosynthesis across your cell.",
        accent: "cyan",
        rem: 15.0,
        dur: 15.0,
      };
      this.tideTickAcc = 0;
      this.stage.eruptHydrothermalVent(4);
      window.__owaBioSfx?.("bloom_start");
    }
    this.syncHud();
  }

  spawnPhageSwarm(count = 3) {
    this.clearPhages();
    const spawnR = Math.max(5.8, (this.stage.cellRadius || 2.0) * 2.25);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const mesh = buildPhageGroup(this.phageRes);
      const sx = Math.cos(a) * spawnR * 1.18;
      const sy = Math.sin(a) * spawnR * 0.84;
      mesh.position.set(sx, sy, 0.24);
      mesh.scale.setScalar(0.05);
      this.root.add(mesh);
      this.phages.push({
        mesh,
        pos: mesh.position,
        vel: new THREE.Vector3(),
        phase: Math.random() * Math.PI * 2,
        scale: 0.05,
        latched: false,
        siphonTimer: 0,
        angle: a,
      });
    }
  }

  clearPhages() {
    for (const p of this.phages) {
      this.root.remove(p.mesh);
    }
    this.phages.length = 0;
  }

  lysePhage(phage, fromPulse = false) {
    const idx = this.phages.indexOf(phage);
    if (idx === -1) return;
    const hitPos = phage.pos.clone();
    this.root.remove(phage.mesh);
    this.phages.splice(idx, 1);

    const dnaBounty = this.hasMutation("crispr") ? 4 : 2;
    const gainedDna = this.grantDna(dnaBounty);
    const evo = this.addBonusEvo(45);
    this.data.phagesLysed++;
    this.saveState();
    this.addPulseCharge(fromPulse ? 0 : 18);
    if (!fromPulse) this.registerComboHit(hitPos);

    this.stage.spawnShockwave(hitPos, 0xf0606b, 1.15, 0.44);
    this.stage.spawnSparkBurst(hitPos, 8, 0xff7a88, 1.45);
    this.stage.spawnSparkBurst(hitPos, 5, 0x62f2df, 1.10);
    if (!fromPulse) {
      window.__owaBioSfx?.("phage_lyse");
      const lbl = gainedDna > 0 ? `PHAGE LYSED · +${gainedDna} DNA` : `PHAGE LYSED · +${evo} EVO`;
      this.stage.spawnBioCallout(hitPos, lbl, "crimson");
    }

    if (this.phages.length === 0 && this.activeEvent?.type === "phage") {
      this.activeEvent = null;
      this.stage.showStatus(`PHAGE SWARM CLEARED · Cell membrane secured (+${evo} EVO)`, 2.6);
      this.syncHud();
    }
  }

  spawnCrisprBeam(targetPos) {
    const start = this._vA.set(0, 0, 0.25);
    const dir = this._vB.subVectors(targetPos, start);
    const len = Math.max(0.2, dir.length());
    const mat = new THREE.MeshBasicMaterial({
      color: 0x76fff2,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.scale.set(len, 1.0, 1.0);
    mesh.rotation.z = Math.atan2(dir.y, dir.x);
    mesh.renderOrder = 13;
    this.root.add(mesh);
    this.beams.push({ mesh, mat, t: 0, dur: 0.28 });
  }

  spawnAncientPlasmid() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const yOff = (Math.random() - 0.5) * 4.2;
    this.plasmidState.active = true;
    this.plasmidState.capturing = false;
    this.plasmidState.capT = 0;
    this.plasmidState.pos.set(side * 6.8, yOff, 0.30);
    this.plasmidState.vel.set(-side * 0.64, (Math.random() - 0.5) * 0.22, 0);
    this.plasmid.position.copy(this.plasmidState.pos);
    this.plasmid.scale.setScalar(0.95);
    this.plasmid.visible = true;
  }

  capturePlasmid() {
    if (!this.plasmidState.active || this.plasmidState.capturing) return false;
    this.plasmidState.capturing = true;
    this.plasmidState.capT = 0;
    this.plasmidState.start.copy(this.plasmidState.pos);

    const hitPos = this.plasmidState.pos.clone();
    const dnaGain = this.grantDna(4);
    const evo = this.addBonusEvo(85);
    this.data.plasmidsCaptured++;
    this.addPulseCharge(25);
    this.registerComboHit(hitPos);

    this.stage.spawnShockwave(hitPos, 0x62f2df, 1.55, 0.58);
    this.stage.spawnSparkBurst(hitPos, 10, 0x62f2df, 1.35);
    this.stage.spawnSparkBurst(hitPos, 6, 0xf6c968, 1.15);
    window.__owaBioSfx?.("plasmid_get");
    this.stage.spawnBioCallout(
      hitPos,
      dnaGain > 0 ? `ANCIENT PLASMID · +${dnaGain} DNA` : `ANCIENT PLASMID · +${evo} EVO`,
      "cyan"
    );

    if (this.activeEvent?.type === "plasmid") {
      this.activeEvent = null;
    }
    this.queueDraft("HORIZONTAL GENE TRANSFER");
    // Open the draft choice smoothly if not already open and player isn't dragging
    if (this.data.pendingDrafts > 0 && !this.modalOpen) {
      setTimeout(() => {
        if (this.data.pendingDrafts > 0 && !this.modalOpen && !window.__owaTitleVisible) {
          this.openMutationModal();
        }
      }, 420);
    }
    return true;
  }

  /* ---------- Hooks Called from OozeMicroscope3D ---------- */
  addPulseCharge(delta) {
    if (this.overdriveTimer > 0) return;
    const mult = this.hasMutation("overclock") ? 1.45 : 1.0;
    const bloomMult = this.activeEvent?.type === "bloom" ? 1.5 : 1.0;
    const wasReady = this.pulseCharge >= 100;
    this.pulseCharge = Math.min(100, this.pulseCharge + delta * mult * bloomMult);
    if (!wasReady && this.pulseCharge >= 100) {
      this.stage.showStatus("METABOLIC PULSE READY · Press [Space] or click Pulse to surge!", 2.8);
    }
  }

  registerComboHit(worldPos) {
    this.comboCount++;
    this.comboTimer = 2.8;
    if (this.comboCount > this.data.bestCombo) {
      this.data.bestCombo = this.comboCount;
    }
    if (this.comboCount === 3 || this.comboCount === 6 || this.comboCount === 10 || (this.comboCount > 10 && this.comboCount % 5 === 0)) {
      const tier = this.getComboMultiplier();
      const extraRna = this.hasMutation("coalesce") ? 2 : 1;
      this.grantRna(extraRna);
      this.addBonusEvo(tier * 12);
      if (worldPos) {
        this.stage.spawnBioCallout(worldPos, `×${tier} ENDOCYTOSIS STREAK · +${extraRna} RNA`, "amber");
      }
    }
  }

  getComboMultiplier() {
    if (this.comboCount >= 10) return 4;
    if (this.comboCount >= 6) return 3;
    if (this.comboCount >= 3) return 2;
    return 1;
  }

  onNutrientClicked(orb, worldPos) {
    this.addPulseCharge(orb?.userData?.isCluster ? 12 : 7);
    this.registerComboHit(worldPos);
    if (this.activeEvent?.type === "bloom") {
      this.grantRna(1);
    }
  }

  onDnaZip() {
    this.addPulseCharge(4);
    if (this.hasMutation("helicase") && Math.random() < 0.45) {
      if (this.grantDna(1) > 0) {
        this.stage.spawnBioCallout(new THREE.Vector3(0, -0.5, 0.25), "HELICASE · +1 BONUS DNA", "amber");
      }
    }
  }

  onOrganelleOrMitoUpgrade() {
    if (this.hasMutation("symbiont")) {
      this.stage.eruptHydrothermalVent(4);
    }
  }

  onEvoFinalAdvance(pct) {
    const r = Math.max(2.0, this.stage.cellRadius || 2.0);
    this.stage.pulseShock = 0.85;
    this.stage.membraneFlash = 0.8;
    this.stage.spawnShockwave(new THREE.Vector3(0, 0, 0.2), 0xf0bc5e, r * 1.9, 0.78);
    this.stage.spawnBioCallout(new THREE.Vector3(0, r * 0.78, 0.3), `EVOLVING · ${pct}%`, "amber");
  }

  getVentRateMultiplier() {
    let m = 1.0;
    if (this.hasMutation("thermophile")) m *= 1.3;
    if (this.activeEvent?.type === "bloom") m *= 2.5;
    return m;
  }

  getVentBatchBonus() {
    return this.hasMutation("thermophile") ? 2 : 0;
  }

  getPickRadiusMultiplier() {
    return this.hasMutation("chemotaxis") ? 1.35 : 1.0;
  }

  /* Raycast check against active Phages & Ancient Plasmid (higher priority than organelles!) */
  pickTwistTarget(ray, forClick = false) {
    if (this.plasmidState.active && !this.plasmidState.capturing) {
      const rPick = forClick ? 0.68 : 0.56;
      if (ray.distanceToPoint(this.plasmidState.pos) < rPick) {
        return { kind: "plasmid", point: this.plasmidState.pos.clone() };
      }
    }
    let bestPhage = null;
    let bestDist = forClick ? 0.62 : 0.48;
    for (const p of this.phages) {
      const d = ray.distanceToPoint(p.pos);
      if (d < bestDist) {
        bestDist = d;
        bestPhage = p;
      }
    }
    if (bestPhage) {
      return { kind: "phage", phage: bestPhage, point: bestPhage.pos.clone() };
    }
    return null;
  }

  handleTwistClick(hit) {
    if (!hit) return false;
    if (hit.kind === "phage" && hit.phage) {
      this.lysePhage(hit.phage, false);
      return true;
    }
    if (hit.kind === "plasmid") {
      return this.capturePlasmid();
    }
    return false;
  }

  /* ---------- Per-Frame Simulation Update ---------- */
  update(dt) {
    const s = this.stage.state;

    // Detect fresh game reset so twist state starts clean on a new run
    const hasCoreProgress = s.rna > 0 || s.dna > 0 || s.membranes > 0 || s.organelles > 0 || s.evoTier > 0;
    if (hasCoreProgress && !this.data.seenProgress) {
      this.data.seenProgress = true;
      this.saveState();
    } else if (!hasCoreProgress && this.data.seenProgress && (this.data.mutations.length > 0 || this.data.milestonesHit.length > 0)) {
      this.data = this.defaultData();
      this.saveState();
      this.clearPhages();
      this.plasmidState.active = false;
      this.plasmid.visible = false;
      this.activeEvent = null;
      this.closeMutationModal();
    }

    // Check biological milestone mutation drafts
    if (s.isOozeAct) {
      for (const gate of MILESTONE_GATES) {
        if (!this.data.milestonesHit.includes(gate.id) && gate.check(s)) {
          this.data.milestonesHit.push(gate.id);
          this.queueDraft(gate.label);
        }
      }
    }

    // Passive Pulse charging & ATP Overdrive
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
      this.overdriveTickAcc += dt;
      if (this.overdriveTickAcc >= 1.0) {
        this.overdriveTickAcc -= 1.0;
        const rnaBonus = Math.max(1, Math.round(1 + s.organelles * 0.5));
        this.grantRna(rnaBonus);
        if (s.nucleus > 0) this.grantDna(1);
      }
    } else if (hasCoreProgress) {
      this.addPulseCharge(2.2 * dt);
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }

    // Chemotactic Cilia mutation: auto-engulf nearby droplet every 4.2s
    if (this.hasMutation("chemotaxis") && s.rna < s.rnaMax) {
      this.chemoTimer += dt;
      if (this.chemoTimer >= 4.2) {
        this.chemoTimer = 0;
        const orb = this.stage.nutrients.find((n) => n.userData.state === "active");
        if (orb && this.stage.consumePhysicalNutrient(orb, orb.position, orb.userData.yield || 1)) {
          this.grantRna(orb.userData.yield || 1);
          this.addPulseCharge(5);
        }
      }
    }

    // CRISPR-Cas Defense mutation: auto-zap closest phage every 3.2s
    if (this.hasMutation("crispr") && this.phages.length > 0) {
      this.crisprTimer += dt;
      if (this.crisprTimer >= 3.2) {
        this.crisprTimer = 0;
        let closest = this.phages[0];
        let bestD = closest.pos.lengthSq();
        for (let i = 1; i < this.phages.length; i++) {
          const d = this.phages[i].pos.lengthSq();
          if (d < bestD) {
            bestD = d;
            closest = this.phages[i];
          }
        }
        this.spawnCrisprBeam(closest.pos);
        this.lysePhage(closest, false);
      }
    }

    // Update transient CRISPR zap beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t += dt / b.dur;
      if (b.t >= 1) {
        this.root.remove(b.mesh);
        b.mat.dispose();
        this.beams.splice(i, 1);
      } else {
        b.mat.opacity = (1 - b.t) * 0.92;
        b.mesh.scale.y = 1.0 - b.t * 0.7;
      }
    }

    // Event scheduling & active timer
    if (this.activeEvent) {
      this.activeEvent.rem = Math.max(0, this.activeEvent.rem - dt);
      if (this.activeEvent.type === "tide") {
        this.tideTickAcc += dt;
        if (this.tideTickAcc >= 1.25) {
          this.tideTickAcc -= 1.25;
          this.grantRna(Math.max(1, Math.round(1 + s.organelles * 0.45)));
          if (s.nucleus > 0 && Math.random() < 0.6) this.grantDna(1);
        }
      }
      if (this.activeEvent.rem <= 0) {
        if (this.activeEvent.type === "phage") this.clearPhages();
        if (this.activeEvent.type === "plasmid" && !this.plasmidState.capturing) {
          this.plasmidState.active = false;
          this.plasmid.visible = false;
        }
        this.activeEvent = null;
        const lureMult = this.hasMutation("lure") ? 0.65 : 1.0;
        this.nextEventTimer = (34 + Math.random() * 14) * lureMult;
      }
    } else if (s.isOozeAct && (s.rna >= 4 || s.membranes >= 1 || s.dna >= 2)) {
      this.nextEventTimer -= dt;
      if (this.nextEventTimer <= 0) {
        this.triggerEvent();
      }
    }

    // Step 3D Bacteriophages
    this.phageRes.haloMat.uniforms.uTime.value = this.stage.t;
    const memStopR = (s.membranes > 0 ? Math.max(1.8, this.stage.cellRadius) : 1.6) + 0.24;
    for (const p of this.phages) {
      p.scale = Math.min(1.0, p.scale + dt * 2.4);
      p.mesh.scale.setScalar(p.scale);
      const dist = Math.hypot(p.pos.x, p.pos.y) || 0.001;
      const nx = p.pos.x / dist;
      const ny = p.pos.y / dist;

      if (dist > memStopR) {
        p.latched = false;
        const speed = 0.72;
        const wobble = Math.sin(this.stage.t * 3.6 + p.phase) * 0.28;
        p.pos.x += (-nx * speed - ny * wobble) * dt;
        p.pos.y += (-ny * speed + nx * wobble) * dt;
        p.pos.z = 0.24 + Math.sin(this.stage.t * 2.2 + p.phase) * 0.08;
      } else {
        p.latched = true;
        p.pos.x = nx * memStopR;
        p.pos.y = ny * memStopR;
        p.siphonTimer += dt;
        if (p.siphonTimer >= 2.8) {
          p.siphonTimer = 0;
          const lost = this.siphonRna(1);
          this.stage.warnFlash = Math.max(this.stage.warnFlash, 0.55);
          this.stage.ripplePos.set(nx, ny, 0);
          this.stage.rippleAmp = 0.65;
          this.stage.rippleTime = 0;
          if (lost > 0) {
            this.stage.spawnBioCallout(p.pos, "PHAGE SIPHON · -1 RNA", "crimson");
          }
        }
      }
      // Point phage tail inward toward membrane!
      p.mesh.rotation.z = Math.atan2(ny, nx) - Math.PI * 0.5;
    }

    // Step 3D Ancient Plasmid Ring
    if (this.plasmidState.active) {
      const ps = this.plasmidState;
      this.plasmid.userData.haloMat.uniforms.uTime.value = this.stage.t;
      this.plasmid.userData.ringA.rotation.z += dt * 1.1;
      this.plasmid.userData.ringA.rotation.x = Math.sin(this.stage.t * 1.4) * 0.35;
      this.plasmid.userData.ringB.rotation.z -= dt * 0.85;
      this.plasmid.userData.ringB.rotation.y += dt * 0.75;

      if (ps.capturing) {
        ps.capT += dt / 0.58;
        if (ps.capT >= 1.0) {
          ps.active = false;
          ps.capturing = false;
          this.plasmid.visible = false;
        } else {
          const e = 1 - Math.pow(1 - ps.capT, 3);
          this.plasmid.position.lerpVectors(ps.start, this._vA.set(0, 0, 0.25), e);
          this.plasmid.scale.setScalar(Math.max(0.05, 1.0 - e * 0.92));
        }
      } else {
        ps.pos.x += ps.vel.x * dt;
        ps.pos.y += (ps.vel.y + Math.sin(this.stage.t * 1.3) * 0.22) * dt;
        // Gently curve around the cell instead of passing right behind the nucleus
        const dCell = Math.hypot(ps.pos.x, ps.pos.y);
        const minClear = (this.stage.cellRadius || 2.0) + 1.15;
        if (dCell < minClear && dCell > 0.01) {
          ps.pos.x += (ps.pos.x / dCell) * (minClear - dCell) * dt * 2.5;
          ps.pos.y += (ps.pos.y / dCell) * (minClear - dCell) * dt * 2.5;
        }
        this.plasmid.position.copy(ps.pos);
        if (Math.abs(ps.pos.x) > 8.2) {
          ps.vel.x = -ps.vel.x;
        }
      }
    }

    this.syncHud();
  }

  /* Dirty-checked zero-thrash HUD sync */
  syncHud() {
    // 1. Metabolic Pulse button
    if (this.pulseBtnEl) {
      const isOver = this.overdriveTimer > 0;
      const isReady = !isOver && this.pulseCharge >= 100;
      const pct = isOver
        ? Math.round((this.overdriveTimer / (this.hasMutation("overclock") ? 12 : 8)) * 100)
        : Math.floor(this.pulseCharge);
      const lbl = isOver ? "OVERDRIVE" : isReady ? "PULSE [SPC]" : "PULSE";
      const valText = isOver ? `${this.overdriveTimer.toFixed(1)}s` : `${pct}%`;
      const key = `${isOver}|${isReady}|${pct}|${valText}`;
      if (key !== this._lastPulseKey) {
        this._lastPulseKey = key;
        this.pulseBtnEl.classList.toggle("is-ready", isReady);
        this.pulseBtnEl.classList.toggle("is-overdrive", isOver);
        this.pulseFillEl.style.width = `${pct}%`;
        this.pulseLblEl.textContent = lbl;
        this.pulsePctEl.textContent = valText;
      }
    }

    // 2. Combo Badge
    if (this.comboEl) {
      const mult = this.getComboMultiplier();
      const live = mult >= 2 && this.comboTimer > 0;
      const cKey = live ? `${mult}:${this.comboCount}` : "";
      if (cKey !== this._lastComboKey) {
        this._lastComboKey = cKey;
        this.comboEl.classList.toggle("is-live", live);
        if (live) this.comboEl.textContent = `×${mult} COMBO`;
      }
    }

    // 3. Mutations top-right pill button
    if (this.mutBtnEl) {
      const pend = this.data.pendingDrafts;
      const owned = this.data.mutations.length;
      const mKey = `${pend}:${owned}`;
      if (mKey !== this._lastMutBtnKey) {
        this._lastMutBtnKey = mKey;
        this.mutBtnEl.classList.toggle("is-hidden", pend === 0 && owned === 0);
        this.mutBtnEl.classList.toggle("is-mut-ready", pend > 0);
        this.mutBtnEl.textContent = pend > 0 ? `Mutation (${pend})` : `Traits (${owned})`;
      }
    }

    // 4. Owned Mutation Chips inside left specimen telemetry card
    if (this.mutChipsEl) {
      const chKey = this.data.mutations.join(",");
      if (chKey !== this._lastMutChipsKey) {
        this._lastMutChipsKey = chKey;
        this.mutChipsEl.classList.toggle("has-muts", this.data.mutations.length > 0);
        this.mutChipsEl.innerHTML = this.data.mutations
          .map((id) => {
            const m = MUTATION_BY_ID[id];
            return `<span class="owa-mut-chip" title="${m.name}: ${m.effect}">${m.shortLabel}</span>`;
          })
          .join("");
      }
    }

    // 5. Benthic Event Banner
    if (this.eventBannerEl) {
      const ev = this.activeEvent;
      const guideBar = document.getElementById("owa-guide-bar");
      const guideHidden = !guideBar || guideBar.classList.contains("is-hidden") || window.innerWidth <= 960;
      const sec = ev ? Math.ceil(ev.rem) : 0;
      const pct = ev ? Math.round((ev.rem / ev.dur) * 100) : 0;
      const eKey = ev ? `${ev.type}:${sec}:${pct}:${guideHidden}` : `none:${guideHidden}`;
      if (eKey !== this._lastEventKey) {
        this._lastEventKey = eKey;
        this.eventBannerEl.classList.toggle("is-open", Boolean(ev));
        this.eventBannerEl.classList.toggle("is-top", guideHidden);
        this.eventBannerEl.classList.remove("is-amber", "is-crimson", "is-cyan");
        if (ev) {
          if (!guideHidden && guideBar) {
            const gb = guideBar.getBoundingClientRect();
            this.eventBannerEl.style.top = `${Math.round(gb.bottom + 10)}px`;
          } else {
            this.eventBannerEl.style.top = "";
          }
          this.eventBannerEl.classList.add(`is-${ev.accent}`);
          this.evTitleEl.textContent = ev.title;
          this.evDescEl.textContent = ev.desc;
          this.evTimerEl.textContent = `${sec}s`;
          this.evBarEl.style.width = `${pct}%`;
        }
      }
    }
  }
}
