import * as THREE from "../vendor/three.module.min.js";

/* ==========================================================================
   EVOLVE — ACT 1 REAL-COLOR NOMARSKI DIC OPTICAL MICROSCOPY ENGINE (v2.4.0)
   - WebGL2 4× Hardware MSAA + Real Optical Microscope Pipeline
     (Stationary Köhler Condenser Field, Lateral Chromatic Dispersion,
      Subtle Optical Veiling Scatter, Animated sCMOS Camera Photon Grain)
   - Transmitted-Light Nomarski DIC & Snell's-Law Becke-Line Physics Shaders
     with Real 1000× Granular Cytoplasm & Chromatin Optical Maps
   - True O(N) Spatial-Hash Soft-Body Collisions (RNA↔RNA, DNA↔DNA, RNA↔DNA,
     Organelle↔Molecule, Organelle↔Organelle, Elastic Bilayer Wall) — ZERO mouse wake
   - Full-World Mechanical Stage Pan & 3D Tilt + Click-to-Inspect Bio Popovers
   - Finite Hydrothermal Lipid Droplet Pool (+4 every 3.0s) + Hard RNA Cap Guard
   ========================================================================== */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hash1 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

// Standardized Nomarski DIC Wollaston prism shear axis (NW highlight -> SE optical relief shadow)
const DIC_SHEAR_DIR = new THREE.Vector2(-0.72, 0.69).normalize();

const BIO_NOTES = {
  nucleus: "NUCLEUS · Click to inspect · Granular heterochromatin, double envelope & nucleolus",
  mito: "MITOCHONDRION · Click to inspect · Folded inner cristae generating ATP energy",
  chloro: "CHLOROPLAST · Click to inspect · Chlorophyll thylakoid grana harvesting light energy",
  golgi: "GOLGI APPARATUS · Click to inspect · Stacked membrane cisternae sorting & cycling RNA",
  vesicle: "VACUOLE / VESICLE · Click to inspect · Refractive lipid vacuole & catalytic granules",
  er: "ROUGH ER · Click to inspect · Ribosome-studded lamellar cisternae expanding genetic storage",
  dna: "B-DNA DOUBLE HELIX · Click to inspect · Antiparallel base-paired genetic polymer",
  rna: "RNA STRAND · Click to inspect · Single-stranded ribonucleotide biopolymer filament",
  daughter: "BLASTOMERE · Click to inspect · Mitotic daughter cell tethered in developing colony",
  membrane: "PHOSPHOLIPID BILAYER · Click to inspect · Selective refractive double lipid membrane",
  nutrient: "LIPID NUTRIENT DROPLET · Click to absorb +1 RNA into your specimen",
};

function getBioDetails(kind, s, availNutrients, maxPool) {
  const rateFmt = (v) => (v === 0 ? "0/s" : `${v > 0 ? "+" : ""}${v.toFixed(v % 1 ? 1 : 0)}/s`);
  switch (kind) {
    case "rna":
      return {
        kicker: "NUCLEIC ACID · INTRACELLULAR",
        title: "RNA Strand",
        accent: "sage",
        desc: "Single-stranded ribonucleic acid polymer folded from dissolved prebiotic nucleotides. Serves as both the earliest genetic messenger and catalyst for cellular assembly.",
        stats: [
          ["Stored", `${s.rna} / ${s.rnaMax}`],
          ["Generation", rateFmt(s.rnaRate)],
        ],
        foot: "Used to Form DNA (2 RNA → 1 DNA), expand Membranes, and grow Organelles.",
      };
    case "dna":
      return {
        kicker: "GENETIC POLYMER · DOUBLE HELIX",
        title: "B-DNA Double Helix",
        accent: "amber",
        desc: "Antiparallel twin sugar-phosphate backbones linked by complementary base pairs. Stores stable hereditary blueprints required for complex cellular structures.",
        stats: [
          ["Stored", `${s.dna} / ${s.dnaMax}`],
          ["Transcription", rateFmt(s.dnaRate)],
        ],
        foot: "Unlocks Organelles, Nucleus, Eukaryotic Cell, Mitochondria, and Sexual Reproduction.",
      };
    case "membrane":
      return {
        kicker: "CELL ENVELOPE · BILAYER",
        title: "Phospholipid Bilayer",
        accent: "sage",
        desc: "Amphipathic double lipid leaflet separating living granular cytoplasm from the surrounding aqueous medium while absorbing lipid droplets via endocytosis.",
        stats: [
          ["Membranes", `×${s.membranes}`],
          ["RNA Cap Bonus", `+${s.membranes * 5} RNA`],
        ],
        foot: "Each Membrane expands cell volume and raises maximum RNA storage capacity by +5.",
      };
    case "golgi":
      return {
        kicker: "ORGANELLE · BIOSYNTHESIS",
        title: "Golgi Apparatus",
        accent: "amber",
        desc: "Curved stack of flattened membrane cisternae that sorts, modifies, and packages enzymatic cargo into budding vesicles across the cytoplasm.",
        stats: [
          ["Organelles", `×${s.organelles}`],
          ["Auto RNA", rateFmt(s.rnaRate)],
        ],
        foot: "Part of your Organelle network automatically synthesizing RNA every second.",
      };
    case "vesicle":
      return {
        kicker: "ORGANELLE · TRANSPORT VACUOLE",
        title: "Secretory Vesicle",
        accent: "sage",
        desc: "Refractive lipid-bound vacuole carrying catalytic ribozymes and precursors that continuously replenish intracellular RNA.",
        stats: [
          ["Organelles", `×${s.organelles}`],
          ["Auto RNA", rateFmt(s.rnaRate)],
        ],
        foot: "Build 2+ Organelles to unlock the Nucleus and automate DNA synthesis.",
      };
    case "nucleus":
      return {
        kicker: "ORGANELLE · GENETIC VAULT",
        title: "Cell Nucleus",
        accent: "amber",
        desc: "Double-membraned nuclear envelope enclosing mottled heterochromatin granules and a dense refractive nucleolus.",
        stats: [
          ["Nuclei", `×${s.nucleus}`],
          ["DNA Output", rateFmt(s.dnaRate)],
        ],
        foot: "Automatically transcribes DNA from RNA and unlocks Eukaryotic Cell architecture.",
      };
    case "er":
      return {
        kicker: "ORGANELLE · RIBOSOMAL LABYRINTH",
        title: "Rough Endoplasmic Reticulum",
        accent: "sage",
        desc: "Concentric translucent cisternae studded with dense ribosomes wrapping the nuclear envelope to translate proteins and expand genetic capacity.",
        stats: [
          ["Eukaryotic Cells", `×${s.eukaryotic}`],
          ["DNA Capacity", `${s.dnaMax}`],
        ],
        foot: "Dramatically increases RNA & DNA storage ceilings and unlocks Mitochondria.",
      };
    case "mito":
      return {
        kicker: "ORGANELLE · BIOENERGETICS",
        title: "Mitochondrion",
        accent: "terracotta",
        desc: "Endosymbiotic powerhouse whose densely folded inner cristae drive oxidative phosphorylation, fueling cellular growth and division.",
        stats: [
          ["Mitochondria", `×${s.mitochondria}`],
          ["Metabolism", `+${s.mitochondria * 20}% boost`],
        ],
        foot: "Accelerates cellular replication and powers the leap toward multicellular life.",
      };
    case "chloro":
      return {
        kicker: "ORGANELLE · PHOTOSYNTHESIS",
        title: "Chloroplast",
        accent: "sage",
        desc: "Chlorophyll-rich plastid packed with stacked thylakoid grana disks capturing transmitted light to synthesize organic fuel.",
        stats: [
          ["Kingdom", "Plantae"],
          ["Evo Tier", `Tier ${s.evoTier}`],
        ],
        foot: "Signature adaptation of the Plant evolutionary branch.",
      };
    case "daughter":
      return {
        kicker: "COLONY · MITOTIC CLEAVAGE",
        title: "Daughter Blastomere",
        accent: "sage",
        desc: "Divided sister cell tethered to the mother cell by a cytoplasmic bridge, sharing nutrients and signals across the nascent multicellular colony.",
        stats: [
          ["Colony Stage", s.evoTier >= 4 ? "Multicellular Blastula" : "Mitotic Diploid"],
          ["Evo Tier", `Tier ${s.evoTier}`],
        ],
        foot: "Advance further in the Evolution dock to establish your sentient species.",
      };
    default:
      return {
        kicker: "EXTRACELLULAR · LIPID VESICLE",
        title: "Lipid Nutrient Droplet",
        accent: "amber",
        desc: "High-refractive-index ribonucleotide lipid micro-droplet suspended in the wet-mount sample. Click any golden droplet to absorb +1 RNA.",
        stats: [
          ["Slide Pool", `${availNutrients} / ${maxPool}`],
          ["Yield", "+1 RNA"],
        ],
        foot: "Fresh droplets drift into the field every 3.0s to replenish up to +4 nutrients.",
      };
  }
}

// Outer wet-mount convection entry zones for incoming fresh lipid droplets
const VENT_POSITIONS = [
  new THREE.Vector3(-8.4, 4.1, -0.3),
  new THREE.Vector3(-8.1, -4.0, -0.3),
  new THREE.Vector3(8.3, 3.9, -0.3),
  new THREE.Vector3(8.5, -3.8, -0.3),
];

const getEvolveGlobal = () => {
  try {
    if (typeof window.__getEvolveGlobal === "function") return window.__getEvolveGlobal();
  } catch {
    // ignore
  }
  return null;
};

const readBioState = () => {
  const g = getEvolveGlobal();
  if (!g) {
    return {
      species: "protoplasm",
      rna: 0,
      rnaMax: 100,
      rnaRate: 0,
      dna: 0,
      dnaMax: 100,
      dnaRate: 0,
      membranes: 0,
      organelles: 0,
      nucleus: 0,
      eukaryotic: 0,
      mitochondria: 0,
      evoTier: 0,
      kingdom: "none",
      isOozeAct: true,
    };
  }
  const species = g.race?.species || "protoplasm";
  const evoTier = g.tech?.evo || 0;
  let kingdom = "none";
  if (g.tech?.evo_animal) kingdom = "animal";
  else if (g.tech?.evo_plant) kingdom = "plant";
  else if (g.tech?.evo_fungi) kingdom = "fungi";

  return {
    species,
    rna: Math.floor(g.resource?.RNA?.amount || 0),
    rnaMax: Math.max(1, Math.floor(g.resource?.RNA?.max || 100)),
    rnaRate: Number(g.resource?.RNA?.diff || 0),
    dna: Math.floor(g.resource?.DNA?.amount || 0),
    dnaMax: Math.max(1, Math.floor(g.resource?.DNA?.max || 100)),
    dnaRate: Number(g.resource?.DNA?.diff || 0),
    membranes: g.evolution?.membrane?.count || 0,
    organelles: g.evolution?.organelles?.count || 0,
    nucleus: g.evolution?.nucleus?.count || 0,
    eukaryotic: g.evolution?.eukaryotic_cell?.count || 0,
    mitochondria: g.evolution?.mitochondria?.count || 0,
    evoTier,
    kingdom,
    isOozeAct: species === "protoplasm",
  };
};

const getStageInfo = (s) => {
  if (!s.isOozeAct) {
    const sp = s.species.charAt(0).toUpperCase() + s.species.slice(1);
    return { stage: `${sp} · Slide Archive`, mode: "DIC OPTICS", baseMag: 220 };
  }
  if (s.evoTier >= 4) return { stage: "Multicellular Blastula", mode: "NOMARSKI DIC", baseMag: 200 };
  if (s.evoTier >= 3) {
    const map = { animal: "Phagocytic Eukaryote", plant: "Photosynthetic Eukaryote", fungi: "Chitinous Eukaryote" };
    return { stage: map[s.kingdom] || "Specialized Eukaryote", mode: "NOMARSKI DIC", baseMag: 320 };
  }
  if (s.evoTier >= 2) return { stage: "Mitotic Diploid Cell", mode: "NOMARSKI DIC", baseMag: 360 };
  if (s.mitochondria > 0) return { stage: "Energetic Eukaryote", mode: "NOMARSKI DIC", baseMag: 420 };
  if (s.eukaryotic > 0) return { stage: "Eukaryotic Cell", mode: "NOMARSKI DIC", baseMag: 460 };
  if (s.nucleus > 0) return { stage: "Nucleated Cell", mode: "NOMARSKI DIC", baseMag: 500 };
  if (s.organelles > 0) return { stage: "Prokaryotic Protocell", mode: "NOMARSKI DIC", baseMag: 540 };
  if (s.membranes > 0) return { stage: "Lipid Protocell", mode: "DIC · OIL", baseMag: 580 };
  if (s.dna > 0) return { stage: "Primordial Nucleic Soup", mode: "DIC · OIL", baseMag: 630 };
  return { stage: "Primordial Wet-Mount", mode: "DIC OIL", baseMag: 600 };
};

/* ==========================================================================
   WEBGL2 4× MSAA OPTICAL MICROSCOPE LENS & sCMOS CAMERA SENSOR PIPELINE
   - Hardware 4× MSAA crisp focal plane
   - Subtle natural optical veiling glare (ZERO video-game neon bloom!)
   - Stationary Köhler condenser illumination cone & wide-field lens vignette
   - Authentic lateral chromatic aberration (Zeiss Plan-Apochromat edge R/B dispersion)
   - Animated genuine sCMOS microscope sensor photon micro-grain
   ========================================================================== */
class OpticalMicroscopePipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = false;
    this.width = 1;
    this.height = 1;
    this.mips = [];
    this.sceneRT = null;

    try {
      const gl = renderer.getContext();
      const isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
      if (!isWebGL2) return;
      const extFloat = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
      if (!extFloat) return;

      this.fsScene = new THREE.Scene();
      this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quadGeo = new THREE.PlaneGeometry(2, 2);

      const baseVert = `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `;

      // Subtle optical bright-crest veiling glare extraction (very gentle for brightfield/DIC!)
      this.prefilterMat = new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: null },
          uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
          uThreshold: { value: 0.92 },
          uKnee: { value: 0.25 },
        },
        vertexShader: baseVert,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform vec2 uTexel;
          uniform float uThreshold;
          uniform float uKnee;
          varying vec2 vUv;
          vec3 prefilter(vec3 c) {
            float br = max(c.r, max(c.g, c.b));
            float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
            soft = (soft * soft) / (4.0 * uKnee + 1e-5);
            float contrib = max(soft, br - uThreshold) / max(br, 1e-5);
            return c * max(contrib, 0.0);
          }
          void main() {
            vec2 d = uTexel;
            vec3 a = prefilter(texture2D(tInput, vUv + vec2(-1.5,  1.5) * d).rgb);
            vec3 b = prefilter(texture2D(tInput, vUv + vec2( 1.5,  1.5) * d).rgb);
            vec3 c = prefilter(texture2D(tInput, vUv + vec2(-1.5, -1.5) * d).rgb);
            vec3 e = prefilter(texture2D(tInput, vUv + vec2( 1.5, -1.5) * d).rgb);
            vec3 f = prefilter(texture2D(tInput, vUv).rgb);
            gl_FragColor = vec4((a + b + c + e + f * 2.0) * (1.0 / 6.0), 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      this.downMat = new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: null },
          uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
        },
        vertexShader: baseVert,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform vec2 uTexel;
          varying vec2 vUv;
          void main() {
            vec2 d = uTexel;
            vec3 col = texture2D(tInput, vUv).rgb * 0.25;
            col += texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb * 0.1875;
            col += texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb * 0.1875;
            col += texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb * 0.1875;
            col += texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb * 0.1875;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      this.upMat = new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: null },
          uTexel: { value: new THREE.Vector2(1 / 320, 1 / 180) },
        },
        vertexShader: baseVert,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform vec2 uTexel;
          varying vec2 vUv;
          void main() {
            vec2 d = uTexel * 1.1;
            vec3 s = texture2D(tInput, vUv).rgb * 4.0;
            s += (texture2D(tInput, vUv + vec2(-d.x, 0.0)).rgb + texture2D(tInput, vUv + vec2(d.x, 0.0)).rgb
                + texture2D(tInput, vUv + vec2(0.0, -d.y)).rgb + texture2D(tInput, vUv + vec2(0.0, d.y)).rgb) * 2.0;
            s += texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb + texture2D(tInput, vUv + vec2(d.x, -d.y)).rgb
               + texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb + texture2D(tInput, vUv + vec2(d.x,  d.y)).rgb;
            gl_FragColor = vec4(s * (1.0 / 16.0), 1.0);
          }
        `,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });

      // Final Photographic Zeiss Optical Microscope Composite
      this.compositeMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tBloom: { value: null },
          uTime: { value: 0 },
          uTexel: { value: new THREE.Vector2(1 / 1440, 1 / 820) },
          uScatterStrength: { value: 0.045 },
        },
        vertexShader: baseVert,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom;
          uniform float uTime;
          uniform vec2 uTexel;
          uniform float uScatterStrength;
          varying vec2 vUv;

          float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }

          // Subtle photographic highlight shoulder (preserves luminous ivory highlights & crisp dark Becke lines!)
          vec3 photoCurve(vec3 x) {
            x = max(x, vec3(0.0));
            return (x * (1.0 + x * 0.18)) / (1.0 + x * 0.34);
          }

          void main() {
            vec2 centered = vUv - 0.5;
            float r2 = dot(centered, centered);

            // 1. Authentic lateral chromatic aberration (slight objective glass dispersion toward corners)
            vec2 ca = centered * (r2 * 0.0024);
            vec3 col;
            col.r = texture2D(tScene, vUv + ca).r;
            col.g = texture2D(tScene, vUv).g;
            col.b = texture2D(tScene, vUv - ca).b;

            // 2. Subtle Nomarski micro-contrast sharpening along diagonal DIC shear axis
            vec2 shearStep = vec2(-0.72, 0.69) * uTexel * 1.15;
            float lNW = dot(texture2D(tScene, vUv + shearStep).rgb, vec3(0.3, 0.59, 0.11));
            float lSE = dot(texture2D(tScene, vUv - shearStep).rgb, vec3(0.3, 0.59, 0.11));
            float dicEdge = clamp((lNW - lSE) * 0.24, -0.055, 0.055);
            col += vec3(dicEdge * 0.95, dicEdge * 0.98, dicEdge * 0.92);

            // 3. Whisper-soft optical glass veiling scatter (never video-game glow!)
            vec3 scatter = texture2D(tBloom, vUv).rgb;
            col += scatter * uScatterStrength;

            // 4. Stationary Köhler condenser illumination gradient (matches real Zeiss optical field!)
            // Subtle warm tungsten-ivory boost toward upper-left, gentle optical condenser falloff at edges
            float diagGrad = clamp(0.5 - (centered.x * 0.58 - centered.y * 0.52), 0.0, 1.0);
            vec3 kohlerTint = mix(vec3(0.91, 0.94, 0.92), vec3(1.045, 1.04, 0.995), diagGrad);
            float condenserVig = smoothstep(1.08, 0.10, r2 * 1.32);
            col *= kohlerTint * mix(0.81, 1.015, condenserVig);

            // 5. Natural scientific camera tone curve -> sRGB
            vec3 mapped = photoCurve(col);
            vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));

            // 6. Genuine subtle sCMOS microscope camera photon shot grain (kills flat CG banding!)
            float frameSeed = fract(floor(uTime * 18.0) * 0.371);
            float nLuma = hash12(gl_FragCoord.xy + frameSeed * 193.7) - 0.5;
            float nChroma = hash12(gl_FragCoord.xy * 1.37 + frameSeed * 419.3) - 0.5;
            srgb += vec3(nLuma * 0.015 + nChroma * 0.004, nLuma * 0.014, nLuma * 0.015 - nChroma * 0.004);

            gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      this.fsQuad = new THREE.Mesh(quadGeo, this.compositeMat);
      this.fsScene.add(this.fsQuad);
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  resize(w, h, dpr) {
    if (!this.enabled) return;
    const pw = Math.max(2, Math.floor(w * dpr));
    const ph = Math.max(2, Math.floor(h * dpr));
    if (pw === this.width && ph === this.height) return;
    this.width = pw;
    this.height = ph;

    if (this.sceneRT) this.sceneRT.dispose();
    for (const m of this.mips) m.dispose();
    this.mips = [];

    const gl = this.renderer.getContext();
    const maxSamples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
    this.sceneRT = new THREE.WebGLRenderTarget(pw, ph, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      samples: maxSamples,
      depthBuffer: true,
    });

    let mw = pw;
    let mh = ph;
    for (let i = 0; i < 4; i++) {
      mw = Math.max(2, Math.floor(mw / 2));
      mh = Math.max(2, Math.floor(mh / 2));
      this.mips.push(
        new THREE.WebGLRenderTarget(mw, mh, {
          type: THREE.HalfFloatType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          depthBuffer: false,
          stencilBuffer: false,
        })
      );
    }
    this.compositeMat.uniforms.uTexel.value.set(1 / pw, 1 / ph);
  }

  render(scene, camera, timeSec = 0) {
    if (!this.enabled || !this.sceneRT || this.mips.length < 4) {
      this.renderer.render(scene, camera);
      return;
    }
    const r = this.renderer;
    const prevTone = r.toneMapping;
    const prevAutoClear = r.autoClear;
    r.toneMapping = THREE.NoToneMapping;

    r.setRenderTarget(this.sceneRT);
    r.autoClear = true;
    r.render(scene, camera);

    this.fsQuad.material = this.prefilterMat;
    this.prefilterMat.uniforms.tInput.value = this.sceneRT.texture;
    this.prefilterMat.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
    r.setRenderTarget(this.mips[0]);
    r.render(this.fsScene, this.fsCam);

    this.fsQuad.material = this.downMat;
    for (let i = 1; i < this.mips.length; i++) {
      const prev = this.mips[i - 1];
      this.downMat.uniforms.tInput.value = prev.texture;
      this.downMat.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
      r.setRenderTarget(this.mips[i]);
      r.render(this.fsScene, this.fsCam);
    }

    this.fsQuad.material = this.upMat;
    r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) {
      const src = this.mips[i];
      const dst = this.mips[i - 1];
      this.upMat.uniforms.tInput.value = src.texture;
      this.upMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      r.setRenderTarget(dst);
      r.render(this.fsScene, this.fsCam);
    }

    r.autoClear = true;
    this.fsQuad.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.tBloom.value = this.mips[0].texture;
    this.compositeMat.uniforms.uTime.value = timeSec;
    r.setRenderTarget(null);
    r.render(this.fsScene, this.fsCam);

    r.toneMapping = prevTone;
    r.autoClear = prevAutoClear;
  }
}

/* ---------- Subtle Optical Brightfield Environment & Organic Bump ---------- */
function createMicroscopyEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xc8cfc0);

  const addPanel = (color, intensity, pos, scale) => {
    const geo = new THREE.SphereGeometry(1, 20, 14);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    envScene.add(mesh);
  };
  addPanel(0xfafcf2, 1.5, [-8, 8, 9], [6.0, 6.0, 3.0]);
  addPanel(0xdce3d2, 1.1, [8, -6, 6], [6.0, 6.0, 3.0]);
  addPanel(0x889483, 0.7, [4, -9, -6], [8.0, 5.0, 5.0]);

  // sigmaRadians <= 0.04 avoids Three.js PMREM sample clipping warning!
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function createOrganicBumpTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const h =
        Math.sin(u * 4 + Math.cos(v * 3)) * 0.35 +
        Math.cos(v * 6 - Math.sin(u * 5)) * 0.25 +
        Math.sin((u + v) * 11) * 0.16 +
        Math.cos((u - v * 2) * 17) * 0.12 +
        Math.sin(u * 29 + v * 23) * 0.08;
      const val = clamp(Math.floor((h * 0.5 + 0.5) * 255), 0, 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function mergeGeometriesWithColors(parts) {
  let totalVerts = 0;
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    p._ni = g;
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let offset = 0;
  const col = new THREE.Color();
  for (const p of parts) {
    const g = p._ni;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const count = g.attributes.position.count;
    col.set(p.color);
    positions.set(pos, offset * 3);
    normals.set(norm, offset * 3);
    for (let i = 0; i < count; i++) {
      colors[(offset + i) * 3] = col.r;
      colors[(offset + i) * 3 + 1] = col.g;
      colors[(offset + i) * 3 + 2] = col.b;
    }
    offset += count;
    if (g !== p.geo) g.dispose();
    p.geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return merged;
}

/* ---------- Organic Natural-Pigment 3D Biopolymer Geometries ---------- */
function buildRnaGeometry() {
  const parts = [];
  const curvePts = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = t * Math.PI * 2.1;
    curvePts.push(new THREE.Vector3((t - 0.5) * 0.64, Math.sin(a) * 0.125, Math.cos(a) * 0.075));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);
  // Subtle natural chlorophyll-olive nucleic filament (NOT neon green!)
  parts.push({ geo: new THREE.TubeGeometry(curve, 20, 0.019, 7, false), color: 0x4d7344 });

  const baseCols = [0x8b7539, 0x567d4c, 0x875c43, 0x6c7c5c];
  for (let i = 1; i < n - 1; i += 2) {
    const t = i / (n - 1);
    const pt = curve.getPoint(t);
    const tang = curve.getTangent(t);
    const side = new THREE.Vector3(0, 0, 1).cross(tang).normalize();
    const tip = pt.clone().addScaledVector(side, (i % 4 === 1 ? 1 : -1) * 0.072);

    const phos = new THREE.IcosahedronGeometry(0.024, 1);
    phos.translate(pt.x, pt.y, pt.z);
    parts.push({ geo: phos, color: 0x737d57 });

    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(pt, tip), 1, 0.010, 5, false), color: baseCols[i % 4] });
    const tipBall = new THREE.IcosahedronGeometry(0.019, 1);
    tipBall.translate(tip.x, tip.y, tip.z);
    parts.push({ geo: tipBall, color: baseCols[i % 4] });
  }
  return mergeGeometriesWithColors(parts);
}

function buildDnaGeometry() {
  const parts = [];
  const ptsA = [];
  const ptsB = [];
  const steps = 22;
  const len = 0.72;
  const rad = 0.135;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const x = (t - 0.5) * len;
    const ang = t * Math.PI * 3.5;
    ptsA.push(new THREE.Vector3(x, Math.sin(ang) * rad, Math.cos(ang) * rad));
    ptsB.push(new THREE.Vector3(x, Math.sin(ang + 2.42) * rad, Math.cos(ang + 2.42) * rad));
  }
  // Natural golden-ochre & olive-sage intertwined backbones
  parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 24, 0.021, 7, false), color: 0x9c7b34 });
  parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 24, 0.021, 7, false), color: 0x4f7848 });

  const rungCols = [0xb3944c, 0x8f6246, 0x628550, 0x9d9472];
  for (let i = 2; i < steps - 2; i += 2) {
    const pa = ptsA[i];
    const pb = ptsB[i];
    const mid = pa.clone().add(pb).multiplyScalar(0.5);
    const dir = pb.clone().sub(pa).normalize();
    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(pa, mid.clone().addScaledVector(dir, -0.008)), 1, 0.011, 5, false), color: rungCols[i % 4] });
    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(mid.clone().addScaledVector(dir, 0.008), pb), 1, 0.011, 5, false), color: rungCols[(i + 2) % 4] });
  }
  return mergeGeometriesWithColors(parts);
}

function buildCurvedCiliumGeometry() {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const y = t * 0.40;
    const x = Math.pow(t, 1.8) * 0.14;
    const z = Math.sin(t * Math.PI) * 0.03;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 10, 0.011, 5, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clamp(y / 0.40, 0, 1);
    const center = curve.getPoint(t);
    const taper = Math.max(0.08, (1 - t * 0.92) * (0.55 + Math.min(1, t * 5) * 0.45));
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * taper,
      center.y + (pos.getY(i) - center.y) * taper,
      center.z + (pos.getZ(i) - center.z) * taper
    );
  }
  geo.computeVertexNormals();
  return geo;
}

function buildHourglassBridgeGeometry() {
  const profile = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = t - 0.5;
    const u = (t - 0.5) * 2;
    const r = 0.085 + 0.24 * (u * u * u * u * 0.65 + u * u * 0.35);
    profile.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(profile, 22);
  geo.rotateZ(Math.PI * 0.5);
  return geo;
}

/* ==========================================================================
   TRUE NOMARSKI DIC & SNELL'S-LAW BECKE-LINE OPTICAL SHADERS
   ========================================================================== */

// 1. Real Golden-Amber Lipid Nutrient Droplet (exact IOR=1.47 ball-lens optics matching real micrograph!)
function createOpticalLipidDropletMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;
      void main() {
        vec3 p = position;
        float wobble = sin(p.x * 8.0 + uTime * 2.0) * cos(p.y * 8.0 - uTime * 1.7) * 0.012;
        vec3 displaced = p + normal * wobble;
        vLocalPos = displaced;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);

        // Saturated glassy golden-olive lipid refraction (exact match to real droplets in hero micrograph!)
        vec3 richGold = vec3(0.76, 0.66, 0.19);
        vec3 deepOliveGold = vec3(0.30, 0.25, 0.06);
        vec3 causticCream = vec3(1.00, 0.98, 0.78);

        float grad = clamp(0.46 + dic * 0.44 + ndv * 0.28, 0.0, 1.0);
        vec3 body = mix(deepOliveGold, richGold, grad);

        // Focused internal NW ball-lens caustic arc
        float lensFocus = pow(clamp(ndv * 0.78 + dic * 0.40, 0.0, 1.0), 3.0);
        body = mix(body, causticCream, lensFocus * 0.76);

        // Deep, razor-crisp ink-dark Becke refraction ring at grazing edge
        float beckeThresh = 0.54 - dic * 0.08;
        float darkBecke = smoothstep(beckeThresh, 0.16, ndv);
        vec3 beckeCol = vec3(0.055, 0.068, 0.042);
        vec3 col = mix(body, beckeCol, darkBecke * 0.95);

        // Hair-thin luminous NW phase rim on the very outer grazing silhouette
        float outerPhase = smoothstep(0.20, 0.03, ndv);
        col = mix(col, vec3(0.92, 0.94, 0.84), outerPhase * max(dic, 0.0) * 0.55);

        // Crisp off-center pinpoint refractive highlight
        float spec = pow(max(dot(N, normalize(vec3(uDicDir * 0.72, 0.70))), 0.0), 26.0);
        col += vec3(0.44, 0.42, 0.24) * spec;

        gl_FragColor = vec4(col, 0.98);
      }
    `,
  });
}

// 2. Real Translucent Living Cell Membrane Envelope (razor-thin Becke line + Nomarski shear bevel + organic asymmetry!)
function createDICMembraneMaterial({
  isCoacervate = false,
  tint = new THREE.Color(0xc2ccb8),
  beckeColor = new THREE.Color(0x161c17),
  highlightColor = new THREE.Color(0xf8fbf2),
  centerAlpha = 0.03,
  edgeAlpha = 0.95,
  wobbleAmp = 1.0,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
      uRippleAmp: { value: 0 },
      uRippleTime: { value: 0 },
      uTint: { value: tint },
      uBeckeCol: { value: beckeColor },
      uHighCol: { value: highlightColor },
      uCenterAlpha: { value: centerAlpha },
      uEdgeAlpha: { value: edgeAlpha },
      uWobbleAmp: { value: wobbleAmp },
      uIsCoacervate: { value: isCoacervate ? 1.0 : 0.0 },
      uFlash: { value: 0 },
      uWarnFlash: { value: 0 },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;
      uniform float uRippleTime;
      uniform float uWobbleAmp;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;
      varying float vWave;

      void main() {
        vec3 p = position;
        // Organic non-geometric living protist silhouette asymmetry (matches real living cell!)
        p.x += sin(p.y * 1.85 + 0.55) * 0.062 + cos(p.y * 3.1 - 0.4) * 0.024;
        p.y += cos(p.x * 1.65 - 0.35) * 0.048 - sin(p.x * 2.8 + 0.7) * 0.020;

        float w1 = sin(p.x * 2.4 + uTime * 0.85) * cos(p.y * 2.2 - uTime * 0.72) * 0.034;
        float w2 = sin(p.y * 4.1 + p.z * 3.4 + uTime * 1.2) * 0.015;
        float breathe = sin(uTime * 1.05) * 0.012 + uPulse * 0.036;

        float dRip = distance(normalize(p), normalize(uRipplePos));
        float rip = sin(dRip * 8.5 - uRippleTime * 7.5) * exp(-dRip * 2.1) * uRippleAmp * 0.040;

        float disp = (w1 + w2 + breathe) * uWobbleAmp + rip;
        vec3 displaced = p + normal * disp;
        vWave = disp;
        vLocalPos = displaced;

        vec3 nPerturb = normalize(normal + vec3(
          cos(p.x * 2.4 + uTime * 0.85) * 0.05 * uWobbleAmp,
          -sin(p.y * 2.2 - uTime * 0.72) * 0.05 * uWobbleAmp,
          sin(p.z * 3.6 + uTime * 1.0) * 0.035 * uWobbleAmp
        ));
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormalV = normalize(normalMatrix * nPerturb);
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uBeckeCol;
      uniform vec3 uHighCol;
      uniform float uCenterAlpha;
      uniform float uEdgeAlpha;
      uniform float uIsCoacervate;
      uniform float uFlash;
      uniform float uWarnFlash;
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;
      varying float vWave;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);

        // Razor-thin optical double-leaflet plasma membrane (ZERO thick grey trench!)
        float innerBright = exp(-pow((ndv - 0.30) / 0.075, 2.0));
        float beckeBand = smoothstep(0.28, 0.10, ndv) * smoothstep(0.0, 0.05, ndv);
        float outerRim = smoothstep(0.20, 0.015, ndv);

        float micro = sin(vLocalPos.x * 42.0 + vLocalPos.y * 34.0 + uTime * 0.35) * 0.5 + 0.5;
        vec3 col = uTint;

        // Luminous NW inner phase contrast rim
        col = mix(col, uHighCol, innerBright * (0.44 + max(dic, 0.0) * 0.42));
        // Continuous crisp dark Becke contour all the way around (matching hero micrograph!)
        float beckeStr = mix(0.94, 0.42, uIsCoacervate) * (0.90 - dic * 0.12);
        col = mix(col, uBeckeCol, beckeBand * clamp(beckeStr, 0.45, 0.96));
        // Clean glassy hyaline inner cushion + NW bright / SE dark Nomarski DIC bevel
        vec3 dicOuter = mix(uBeckeCol * 0.65, uHighCol, smoothstep(-0.18, 0.48, dic));
        col = mix(col, dicOuter, outerRim * mix(0.78, 0.45, uIsCoacervate));

        col = mix(col, vec3(0.38, 0.64, 0.42), uFlash * (0.14 + outerRim * 0.42));
        col = mix(col, vec3(0.86, 0.56, 0.20), uWarnFlash * (0.18 + outerRim * 0.58));

        float rimMask = max(beckeBand * 0.95, outerRim * 0.88);
        float alpha = mix(uCenterAlpha, uEdgeAlpha, clamp(rimMask + innerBright * 0.44, 0.0, 1.0));
        alpha *= (0.94 + micro * 0.06);
        alpha = clamp(alpha + (uFlash + uWarnFlash) * 0.12, 0.0, 0.96);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// 3. Real 1000× Razor-Crisp Living Granular Cytoplasm Bed (BackSide so ALL organelles render sharply IN FRONT!)
function createDICCytoplasmMaterial(cytoTex, opacityScale = 0.88, tintHex = 0xe8ece0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      tCyto: { value: cytoTex },
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
      uRippleAmp: { value: 0 },
      uRippleTime: { value: 0 },
      uWobbleAmp: { value: 1.0 },
      uOpacity: { value: opacityScale },
      uTint: { value: new THREE.Color(tintHex) },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;
      uniform float uRippleTime;
      uniform float uWobbleAmp;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;
      void main() {
        vec3 p = position;
        // Exact identical organic living silhouette as memOuterMesh (ZERO gap trench!)
        p.x += sin(p.y * 1.85 + 0.55) * 0.062 + cos(p.y * 3.1 - 0.4) * 0.024;
        p.y += cos(p.x * 1.65 - 0.35) * 0.048 - sin(p.x * 2.8 + 0.7) * 0.020;

        float w1 = sin(p.x * 2.4 + uTime * 0.85) * cos(p.y * 2.2 - uTime * 0.72) * 0.034;
        float w2 = sin(p.y * 4.1 + p.z * 3.4 + uTime * 1.2) * 0.015;
        float breathe = sin(uTime * 1.05) * 0.012 + uPulse * 0.036;
        float dRip = distance(normalize(p), normalize(uRipplePos));
        float rip = sin(dRip * 8.5 - uRippleTime * 7.5) * exp(-dRip * 2.1) * uRippleAmp * 0.040;
        vec3 displaced = p + normal * ((w1 + w2 + breathe) * uWobbleAmp + rip);
        vLocalPos = displaced;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        // Flip normal inward -> outward so DIC lighting aligns with viewer!
        vNormalV = normalize(normalMatrix * (-normal));
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D tCyto;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uTint;
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);

        // Single-tap razor-crisp 1000x granular cytoplasm (matched to creamy pearl-sage color science of hero micrograph!)
        vec2 uv = vLocalPos.xy * 0.46 + 0.5 + vec2(sin(uTime * 0.12) * 0.022, cos(uTime * 0.10) * 0.018);
        vec3 raw = texture2D(tCyto, uv).rgb;
        // Neutralize slight green cast toward authentic translucent pearl-ivory/pale-sage living protoplasm
        float lum = dot(raw, vec3(0.30, 0.55, 0.15));
        vec3 neutralGran = mix(vec3(lum), raw, 0.58);
        vec3 crisp = clamp((neutralGran - 0.48) * 1.42 + 0.52, 0.0, 1.0);
        vec3 gran = crisp * uTint * 1.08;

        // Hyaline clear ectoplasm transition near the outer 14% cell periphery (exact match to real living protist!)
        float ectoplasm = smoothstep(0.42, 0.12, ndv);
        vec3 hyalineCol = vec3(0.76, 0.79, 0.72);
        gran = mix(gran, hyalineCol, ectoplasm * 0.58);

        // Subtle organic Nomarski dome shading (NW luminous pearl-ivory, SE deeper refractive relief)
        gran *= (0.91 + dic * 0.16 + ndv * 0.06);

        float edgeMask = smoothstep(0.01, 0.14, ndv);
        float alpha = uOpacity * edgeMask;
        gl_FragColor = vec4(gran, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

// 4. Real Translucent Textured DIC Organelle & Inverted-Polarity Concave Vacuole Shader
function createDICOrganelleMaterial({
  map = null,
  baseColor = new THREE.Color(0x9ca492),
  darkColor = new THREE.Color(0x3a4036),
  beckeColor = new THREE.Color(0x1f261e),
  alpha = 0.90,
  texScale = 0.95,
  isVacuole = false,
  stripeFreq = 0.0,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: !isVacuole,
    uniforms: {
      tMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uBase: { value: baseColor },
      uDark: { value: darkColor },
      uBecke: { value: beckeColor },
      uAlpha: { value: alpha },
      uTexScale: { value: texScale },
      uIsVacuole: { value: isVacuole ? 1.0 : 0.0 },
      uStripeFreq: { value: stripeFreq },
      uTime: { value: 0 },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        vec4 mvPos = modelViewMatrix * lp;
        vNormalV = normalize(normalMatrix * ln);
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D tMap;
      uniform float uHasMap;
      uniform vec3 uBase;
      uniform vec3 uDark;
      uniform vec3 uBecke;
      uniform float uAlpha;
      uniform float uTexScale;
      uniform float uIsVacuole;
      uniform float uStripeFreq;
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);

        // Authentic concave lower-RI water vacuole (transparent glass cavity: dark NW recess, luminous SE rim!)
        if (uIsVacuole > 0.5) {
          float rim = smoothstep(0.55, 0.10, ndv);
          vec3 col = mix(vec3(0.76, 0.80, 0.72), vec3(0.95, 0.97, 0.90), smoothstep(0.3, -0.45, dic));
          // Dark NW recessed cavity shadow + bright SE optical highlight (inverted DIC polarity!)
          vec3 edgeCol = mix(vec3(0.96, 0.98, 0.92), uBecke, smoothstep(-0.35, 0.35, dic));
          col = mix(col, edgeCol, rim * 0.82);
          float a = mix(0.22, 0.72, rim) * uAlpha;
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.78));
          return;
        }

        vec3 col = uBase;
        if (uHasMap > 0.5) {
          vec3 tex = texture2D(tMap, vLocalPos.xy * uTexScale + 0.5).rgb;
          float lum = dot(tex, vec3(0.32, 0.48, 0.20));
          float crispLum = clamp((lum - 0.44) * 1.65 + 0.50, 0.0, 1.0);
          col = mix(uDark, uBase * 1.28, crispLum);
        }

        if (uStripeFreq > 0.5) {
          float stri = sin(vLocalPos.x * uStripeFreq + sin(vLocalPos.y * 14.0) * 1.1) * 0.5 + 0.5;
          col = mix(uDark, col, 0.54 + stri * 0.46);
        }

        // Crisp Nomarski DIC relief across 3D organelle
        col *= (0.82 + dic * 0.32);

        // Thin ink-dark Becke contour + NW luminous DIC rim
        float becke = smoothstep(0.46, 0.12, ndv);
        col = mix(col, uBecke, becke * (0.84 - dic * 0.22));
        float nwRim = smoothstep(0.28, 0.04, ndv) * max(dic, 0.0);
        col = mix(col, vec3(0.96, 0.98, 0.92), nwRim * 0.72);

        float a = mix(uAlpha * 0.88, min(0.98, uAlpha + 0.14), becke);
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.98));
      }
    `,
  });
}

// 5. Real Optical DIC Polymer Shader for Instanced 3D RNA Strands & B-DNA Double Helices
function createOpticalPolymerMaterial(opacity = 0.88) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uOpacity: { value: opacity },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      attribute vec3 color;
      varying vec3 vColor;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      void main() {
        vColor = color;
        vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        mat3 instN = mat3(instanceMatrix);
        vNormalV = normalize(normalMatrix * (instN * normal));
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec2 uDicDir;
      varying vec3 vColor;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);

        // Natural transmitted Beer-Lambert bio-pigment with subtle translucent center & crisp dark Becke edge
        vec3 col = vColor * (0.86 + ndv * 0.28 + dic * 0.22);
        float becke = smoothstep(0.45, 0.12, ndv);
        col = mix(col, vColor * 0.34, becke * (0.72 - dic * 0.24));
        float nwEdge = smoothstep(0.32, 0.05, ndv) * max(dic, 0.0);
        col = mix(col, vec3(0.90, 0.93, 0.84), nwEdge * 0.45);
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
}

// 6. Real Stochastic Brownian Sub-Micron Colloids & Shallow-DOF Optical Airy Bokeh Field
function createBrownianField() {
  const count = 340;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const tones = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (hash1(i * 3.1 + 1) - 0.5) * 44;
    positions[i * 3 + 1] = (hash1(i * 5.3 + 2) - 0.5) * 30;
    // Concentrate ~55% near the sharp focal plane |z|<0.45, rest softly out of focus!
    const inFocus = i < count * 0.55;
    positions[i * 3 + 2] = inFocus
      ? (hash1(i * 7.7 + 3) - 0.5) * 0.85
      : (hash1(i * 7.7 + 3) > 0.5 ? 1 : -1) * (0.75 + hash1(i * 13.3) * 2.1);
    sizes[i] = inFocus ? 0.55 + hash1(i * 11.9) * 0.95 : 1.15 + hash1(i * 11.9) * 1.9;
    phases[i] = hash1(i * 17.3) * Math.PI * 2;
    tones[i] = hash1(i * 23.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aTone", new THREE.BufferAttribute(tones, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uDpr;
      attribute float aSize;
      attribute float aPhase;
      attribute float aTone;
      varying float vBlur;
      varying float vTone;
      varying float vShimmer;

      void main() {
        vec3 p = position;
        float focusDist = abs(p.z);
        vBlur = clamp((focusDist - 0.35) / 2.2, 0.0, 1.0);

        // Authentic jittery thermal Brownian motion for tiny focal-plane colloids + gentle drift
        float jitterAmp = mix(0.032, 0.006, vBlur);
        p.x += sin(uTime * 0.16 + aPhase) * 0.24 + sin(uTime * 11.3 + aPhase * 7.1) * jitterAmp + cos(uTime * 17.9 + aPhase * 3.3) * jitterAmp * 0.6;
        p.y += cos(uTime * 0.14 + aPhase) * 0.20 + cos(uTime * 13.1 + aPhase * 5.7) * jitterAmp + sin(uTime * 19.3 + aPhase * 2.9) * jitterAmp * 0.6;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vTone = aTone;
        vShimmer = 0.78 + 0.22 * sin(uTime * 3.8 + aPhase);
        float ptSize = aSize * mix(4.2, 18.0, vBlur) * (10.2 / max(2.8, -mv.z)) * uDpr;
        gl_PointSize = clamp(ptSize, 2.0, 44.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vBlur;
      varying float vTone;
      varying float vShimmer;
      void main() {
        vec2 uv = (gl_PointCoord - 0.5) * 2.0;
        float d = length(uv);
        if (d > 1.0) discard;

        // Sharp focal-plane DIC dipole (NW luminous ivory dot + SE dark olive shadow dot!)
        float dicAxis = dot(uv, normalize(vec2(-0.72, -0.69))); // gl_PointCoord Y is flipped!
        float sharpAlpha = smoothstep(1.0, 0.22, d) * 0.52;
        vec3 sharpDark = mix(vec3(0.18, 0.22, 0.17), vec3(0.42, 0.36, 0.18), step(0.72, vTone));
        vec3 sharpCol = mix(sharpDark, vec3(0.95, 0.97, 0.91), smoothstep(-0.35, 0.45, dicAxis));

        // Out-of-focus Airy disk optical bokeh (translucent ring with faint Fresnel edge!)
        float ring = smoothstep(1.0, 0.72, d) * (0.48 + 0.52 * smoothstep(0.32, 0.76, d));
        float bokehAlpha = ring * 0.16;
        vec3 bokehCol = mix(vec3(0.36, 0.41, 0.35), vec3(0.84, 0.87, 0.79), smoothstep(0.65, 0.0, d));

        vec3 col = mix(sharpCol, bokehCol, vBlur);
        float a = mix(sharpAlpha, bokehAlpha, vBlur) * vShimmer;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

// 7. Authentic Wet-Mount Background Micro-Flora (Micro-Delicate Crystal-Glass Pennate Diatoms & Faint Wisps!)
function createWetMountMicroFlora() {
  const group = new THREE.Group();

  // Ultra-delicate hollow crystal-glass Navicula diatom frustule (exact match to real diatoms in hero micrograph!)
  const diatomMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uDicDir: { value: DIC_SHEAR_DIR } },
    vertexShader: `
      varying vec2 vUv;
      varying float vDepthBlur;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDepthBlur = clamp(abs(wp.z) / 2.4, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec2 uDicDir;
      varying vec2 vUv;
      varying float vDepthBlur;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        // Slender pointed silica spindle contour (width 0.27 — glass needle, NEVER a cartoon leaf!)
        float halfW = max(0.0, pow(max(0.0, 1.0 - p.x * p.x), 1.25) * 0.28);
        float distEdge = abs(p.y) - halfW;
        float softness = mix(0.028, 0.085, vDepthBlur);
        float inside = smoothstep(softness, -softness, distEdge);
        if (inside < 0.01) discard;

        // Crisp 1-2px dark refractive silica wall + inner clear glass lumen + hairline central raphe
        float outerWall = exp(-pow(distEdge / mix(0.022, 0.055, vDepthBlur), 2.0));
        float innerWall = exp(-pow((distEdge + 0.055) / mix(0.024, 0.06, vDepthBlur), 2.0)) * 0.45;
        float raphe = exp(-pow(p.y / 0.016, 2.0)) * smoothstep(0.86, 0.55, abs(p.x)) * 0.48;

        float dicSign = p.y * uDicDir.y;
        vec3 glass = vec3(0.86, 0.89, 0.82);
        vec3 wallCol = mix(vec3(0.18, 0.22, 0.17), vec3(0.96, 0.98, 0.92), smoothstep(-0.14, 0.14, dicSign));
        vec3 col = mix(glass, wallCol, clamp(outerWall * 0.92 + innerWall, 0.0, 1.0));
        col -= vec3(raphe * 0.28);
        // Crystal-clear hollow glass center with subtle faint olive plastid hint & crisp glass walls
        float lobeA = exp(-dot((p - vec2(-0.22, 0.0)) * vec2(3.2, 8.0), (p - vec2(-0.22, 0.0)) * vec2(3.2, 8.0)));
        float lobeB = exp(-dot((p - vec2(0.22, 0.0)) * vec2(3.2, 8.0), (p - vec2(0.22, 0.0)) * vec2(3.2, 8.0)));
        col = mix(col, vec3(0.64, 0.62, 0.38), (lobeA + lobeB) * 0.20);
        float alpha = clamp(inside * mix(0.16, 0.08, vDepthBlur) + (outerWall * 0.68 + innerWall * 0.30 + raphe * 0.36) * mix(0.84, 0.38, vDepthBlur), 0.0, 0.74);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const diatomPlacements = [
    [-3.8, -1.5, -0.32, 0.42, 0.58],
    [4.6, -0.5, -0.28, 0.36, -1.28],
    [-6.2, 2.5, -1.15, 0.48, -0.45],
    [5.9, 2.6, -1.20, 0.44, 0.92],
    [-2.9, 3.4, -1.35, 0.38, 2.05],
    [3.6, -3.2, -1.25, 0.42, -0.32],
  ];
  const quadGeo = new THREE.PlaneGeometry(1.0, 1.0);
  for (const [x, y, z, s, rot] of diatomPlacements) {
    const m = new THREE.Mesh(quadGeo, diatomMat);
    m.position.set(x, y, z);
    m.scale.set(s, s, 1);
    m.rotation.z = rot;
    group.add(m);
  }

  // Ultra-delicate wispy translucent extracellular mucilage wisps (NOT stiff grey wires!)
  const strandMat = new THREE.MeshBasicMaterial({
    color: 0x7b8576,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + hash1(i * 4.7) * 0.5;
    const rad = 3.2 + hash1(i * 9.3) * 5.8;
    const cx = Math.cos(a) * rad * 1.25;
    const cy = Math.sin(a) * rad * 0.85;
    const cz = -0.8 - hash1(i * 11.1) * 1.4;
    const pts = [];
    const dir = hash1(i * 15.7) * Math.PI * 2;
    for (let s = 0; s < 8; s++) {
      const u = (s / 7 - 0.5) * (0.9 + hash1(i * 6.1) * 1.0);
      const bend = Math.sin(s * 0.85 + i) * 0.16;
      pts.push(new THREE.Vector3(cx + Math.cos(dir) * u - Math.sin(dir) * bend, cy + Math.sin(dir) * u + Math.cos(dir) * bend, cz));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0042, 4, false), strandMat);
    group.add(tube);
  }

  return group;
}

/* ---------- 3D Real-DIC Organelle Builders ---------- */
function createNucleusGroup(chromatinTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "nucleus";

  // Off-center dense translucent dark-amber/slate refractive nucleolus
  const nucleolusGeo = new THREE.IcosahedronGeometry(0.23, 3);
  const nucleolus = new THREE.Mesh(
    nucleolusGeo,
    createDICOrganelleMaterial({
      map: chromatinTex,
      baseColor: new THREE.Color(0x7c745c),
      darkColor: new THREE.Color(0x3a372c),
      beckeColor: new THREE.Color(0x22241c),
      alpha: 0.88,
      texScale: 1.4,
    })
  );
  nucleolus.position.set(0.11, -0.06, 0.06);
  nucleolus.userData.bioKind = "nucleus";
  group.add(nucleolus);
  group.userData.nucleolus = nucleolus;

  // Fine coiled heterochromatin threads inside nuclear matrix
  const chrMat = new THREE.MeshStandardMaterial({
    color: 0x6c6652,
    roughness: 0.75,
    metalness: 0.0,
    transparent: true,
    opacity: 0.56,
  });
  for (let c = 0; c < 12; c++) {
    const pts = [];
    const a0 = hash1(c * 11.3) * Math.PI * 2;
    const b0 = (hash1(c * 7.1) - 0.5) * 1.3;
    for (let s = 0; s < 10; s++) {
      const t = s / 9;
      const a = a0 + t * 3.6 + Math.sin(t * 6 + c) * 0.32;
      const b = b0 + Math.cos(t * 4.2 + c * 1.3) * 0.52;
      const r = 0.28 + Math.sin(t * 5.0 + c) * 0.17;
      pts.push(new THREE.Vector3(Math.cos(a) * Math.cos(b) * r, Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r * 0.65));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.011, 5, false), chrMat);
    tube.userData.bioKind = "nucleus";
    group.add(tube);
  }

  // Mottled granular translucent nuclear envelope with Nomarski double contour
  const envGeo = new THREE.IcosahedronGeometry(0.70, 4);
  const ep = envGeo.attributes.position;
  for (let i = 0; i < ep.count; i++) {
    const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i);
    const bump = 1 + Math.sin(x * 7.5 + y * 5.2) * 0.032;
    ep.setXYZ(i, x * 1.04 * bump, y * 0.94 * bump, z * 0.76 * bump);
  }
  envGeo.computeVertexNormals();

  const envMat = createDICOrganelleMaterial({
    map: chromatinTex,
    baseColor: new THREE.Color(0xc0baaa),
    darkColor: new THREE.Color(0x524e42),
    beckeColor: new THREE.Color(0x1f241c),
    alpha: 0.86,
    texScale: 1.05,
  });
  const envMesh = new THREE.Mesh(envGeo, envMat);
  envMesh.renderOrder = 3;
  envMesh.userData.bioKind = "nucleus";
  group.add(envMesh);
  group.userData.envMat = envMat;
  return group;
}

function createRoughERGroup() {
  const group = new THREE.Group();
  // Ultra-delicate translucent lamellar membrane folds embedded organically inside the cytoplasm!
  const erMat = createDICOrganelleMaterial({
    baseColor: new THREE.Color(0xc2c8bc),
    darkColor: new THREE.Color(0x6e7669),
    beckeColor: new THREE.Color(0x3a4239),
    alpha: 0.36,
  });
  const riboMat = new THREE.MeshBasicMaterial({ color: 0x3b4238, transparent: true, opacity: 0.56 });

  const loops = [
    [0.86, 0.99, -0.65, 2.20, 0.03],
    [1.07, 1.20, -0.95, 2.50, -0.05],
    [0.90, 1.03, 2.75, 5.00, -0.02],
    [1.11, 1.24, 2.95, 4.80, 0.04],
  ];
  const riboPositions = [];
  for (let idx = 0; idx < loops.length; idx++) {
    const [rIn, rOut, a0, a1, zOff] = loops[idx];
    const pts = [];
    const steps = 16;
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const ang = lerp(a0, a1, t);
      const r = rOut + Math.sin(t * Math.PI * 5 + idx) * 0.038;
      const p = new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, zOff + Math.sin(t * Math.PI * 3) * 0.04);
      pts.push(p);
      if (s % 2 === 0) {
        const out = new THREE.Vector3(p.x, p.y, 0).normalize();
        riboPositions.push(p.clone().addScaledVector(out, 0.046).add(new THREE.Vector3(0, 0, 0.025)));
      }
    }
    for (let s = steps - 1; s >= 0; s--) {
      const t = s / (steps - 1);
      const ang = lerp(a0, a1, t);
      const r = rIn + Math.sin(t * Math.PI * 5 + idx) * 0.038;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, zOff - 0.025 + Math.cos(t * Math.PI * 3) * 0.03));
    }
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.040, 7, true), erMat);
    mesh.scale.set(1, 1, 0.6);
    mesh.userData.bioKind = "er";
    group.add(mesh);
  }

  const riboInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.017, 1), riboMat, riboPositions.length);
  const dummy = new THREE.Object3D();
  riboPositions.forEach((p, i) => {
    dummy.position.copy(p);
    dummy.scale.setScalar(0.8 + hash1(i * 5.1) * 0.35);
    dummy.updateMatrix();
    riboInst.setMatrixAt(i, dummy.matrix);
  });
  riboInst.userData.bioKind = "er";
  group.add(riboInst);
  return group;
}

function createMitochondrionGroup(chromatinTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "mito";

  // Translucent warm amber-sienna elongated capsule matching real DIC microscopy mitochondria
  const capGeo = new THREE.SphereGeometry(0.40, 26, 18);
  const cp = capGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i) * 1.14;
    const y = cp.getY(i) * 0.48 - 0.14 * x * x + 0.03;
    const z = cp.getZ(i) * 0.42;
    cp.setXYZ(i, x, y, z);
  }
  capGeo.computeVertexNormals();
  const outer = new THREE.Mesh(
    capGeo,
    createDICOrganelleMaterial({
      map: chromatinTex,
      baseColor: new THREE.Color(0xc89552),
      darkColor: new THREE.Color(0x5c3c14),
      beckeColor: new THREE.Color(0x2c2010),
      alpha: 0.94,
      texScale: 1.65,
      stripeFreq: 44.0,
    })
  );
  outer.renderOrder = 4;
  outer.userData.bioKind = "mito";
  group.add(outer);
  return group;
}

function createGolgiGroup() {
  const group = new THREE.Group();
  group.userData.bioKind = "golgi";
  const mat = createDICOrganelleMaterial({
    baseColor: new THREE.Color(0xc4b592),
    darkColor: new THREE.Color(0x6d6148),
    beckeColor: new THREE.Color(0x3a362a),
    alpha: 0.52,
  });
  for (let i = 0; i < 5; i++) {
    const yOff = (i - 2) * 0.088;
    const span = 0.32 - Math.abs(i - 2) * 0.042;
    const pts = [];
    for (let s = 0; s < 11; s++) {
      const t = s / 10;
      const x = (t - 0.5) * 2 * span;
      const y = yOff - (0.085 + i * 0.01) * ((t - 0.5) * 2) ** 2;
      pts.push(new THREE.Vector3(x, y, Math.sin(t * Math.PI) * 0.025));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.025, 7, false), mat);
    tube.scale.set(1, 1, 0.65);
    tube.userData.bioKind = "golgi";
    group.add(tube);
    for (const endIdx of [0, pts.length - 1]) {
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.034, 2), mat);
      bulb.position.copy(pts[endIdx]);
      bulb.userData.bioKind = "golgi";
      group.add(bulb);
    }
  }
  for (const [bx, by, br] of [[-0.38, -0.16, 0.030], [0.40, -0.10, 0.034], [0.22, -0.29, 0.025]]) {
    const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 2), mat);
    bud.position.set(bx, by, 0.02);
    bud.userData.bioKind = "golgi";
    group.add(bud);
  }
  return group;
}

function createVesicleGroup(isClearVacuole = false, cytoTex = null) {
  const group = new THREE.Group();
  group.userData.bioKind = "vesicle";
  if (isClearVacuole) {
    // Translucent recessed concave refractive vacuole (never a flat white sticker!)
    const vac = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, 3),
      createDICOrganelleMaterial({
        isVacuole: true,
        beckeColor: new THREE.Color(0x283026),
        alpha: 0.78,
      })
    );
    vac.scale.set(1.06, 0.94, 0.70);
    vac.renderOrder = 2;
    vac.userData.bioKind = "vesicle";
    group.add(vac);
  } else {
    // Rich translucent natural chlorophyll olive-emerald plastid/organelle (matches hero micrograph!)
    const outer = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.23, 3),
      createDICOrganelleMaterial({
        map: cytoTex,
        baseColor: new THREE.Color(0x7da82a),
        darkColor: new THREE.Color(0x34520c),
        beckeColor: new THREE.Color(0x1c2c0a),
        alpha: 0.94,
        texScale: 1.8,
      })
    );
    outer.scale.set(1.22, 0.82, 0.68);
    outer.renderOrder = 4;
    outer.userData.bioKind = "vesicle";
    group.add(outer);
  }
  return group;
}

function createChloroplastGroup(cytoTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "chloro";
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(0.40, 24, 18),
    createDICOrganelleMaterial({
      map: cytoTex,
      baseColor: new THREE.Color(0x7c9c3c),
      darkColor: new THREE.Color(0x3e5e18),
      beckeColor: new THREE.Color(0x223410),
      alpha: 0.90,
      texScale: 1.5,
      stripeFreq: 28.0,
    })
  );
  lens.scale.set(1.08, 0.56, 0.44);
  lens.userData.bioKind = "chloro";
  group.add(lens);
  return group;
}

function createDaughterCellGroup(cytoTex, chromatinTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "daughter";

  const cyto = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.90, 4),
    createDICCytoplasmMaterial(cytoTex, 0.68, 0xcfd6c5)
  );
  cyto.scale.set(1.02, 0.95, 0.68);
  cyto.userData.bioKind = "daughter";
  group.add(cyto);

  const nuc = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.30, 3),
    createDICOrganelleMaterial({
      map: chromatinTex,
      baseColor: new THREE.Color(0xb2ac97),
      darkColor: new THREE.Color(0x66614f),
      beckeColor: new THREE.Color(0x2d322a),
      alpha: 0.82,
      texScale: 1.2,
    })
  );
  nuc.userData.bioKind = "daughter";
  group.add(nuc);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    const o = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.088, 2),
      createDICOrganelleMaterial({
        isVacuole: i % 2 === 1,
        baseColor: new THREE.Color(i === 0 ? 0x829c3e : 0xb89564),
        darkColor: new THREE.Color(0x4b5824),
        beckeColor: new THREE.Color(0x2a3026),
        alpha: 0.84,
      })
    );
    o.scale.set(1.3, 0.82, 0.72);
    o.position.set(Math.cos(a) * 0.52, Math.sin(a) * 0.48, 0.08);
    o.rotation.z = a + 0.5;
    o.userData.bioKind = "daughter";
    group.add(o);
  }

  const memMat = createDICMembraneMaterial({
    centerAlpha: 0.06,
    edgeAlpha: 0.90,
    wobbleAmp: 0.75,
  });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 4), memMat);
  shell.scale.set(1.03, 0.96, 0.72);
  shell.userData.bioKind = "daughter";
  group.add(shell);
  group.userData.memMat = memMat;
  group.userData.cytoMat = cyto.material;
  return group;
}

function createCytoskeletonGroup() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x5c6858,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 2 + hash1(i * 3.7) * 0.28;
    const a1 = a0 + (i % 2 === 0 ? 0.55 : -0.55) + (hash1(i * 7.1) - 0.5) * 0.4;
    const z0 = (hash1(i * 11.3) - 0.5) * 0.20;
    const z1 = (hash1(i * 13.7) - 0.5) * 0.24;
    const p0 = new THREE.Vector3(Math.cos(a0) * 0.16, Math.sin(a0) * 0.15, z0);
    const p1 = new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * 0.54, Math.sin((a0 + a1) * 0.5) * 0.50, (z0 + z1) * 0.5 + 0.04);
    const p2 = new THREE.Vector3(Math.cos(a1) * 0.90, Math.sin(a1) * 0.84, z1);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1, p2]), 14, 0.005, 4, false), mat);
    group.add(tube);
  }
  group.visible = false;
  return group;
}

/* ==========================================================================
   MAIN REAL-LIFE COLOR DIC OPTICAL MICROSCOPE + PHYSICS ENGINE
   ========================================================================== */
class OozeMicroscope3D {
  constructor() {
    this.t = 0;
    this.lastTs = performance.now();
    this.state = readBioState();
    this.drawerOpen = false;
    this.settingsMode = false;

    this.camZoom = 1.0;
    this.targetZoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.targetPanX = 0;
    this.targetPanY = 0;
    this.tiltX = 0.05;
    this.tiltY = 0;
    this.targetTiltX = 0.05;
    this.targetTiltY = 0;

    this.cellRadius = 0;
    this.cellRadiusVel = 0;
    this.pulseShock = 0;
    this.membraneFlash = 0;
    this.warnFlash = 0;
    this.rippleAmp = 0;
    this.rippleTime = 0;
    this.ripplePos = new THREE.Vector3(1, 0, 0);

    // Finite Nutrient Pool (20 max, +4 every 3.0s — zero infinite spawning!)
    this.MAX_VENT_POOL = 20;
    this.VENT_INTERVAL = 3.0;
    this.VENT_BATCH = 4;
    this.ventTimer = 0;
    this.ventWaveIndex = 0;
    this.nutrients = [];

    this.statusMessage = null;
    this.statusTimer = 0;

    // 1-to-1 Molecular Physics Pools + Collision Telemetry
    this.MAX_RNA = 180;
    this.MAX_DNA = 150;
    this.rnaData = [];
    this.dnaData = [];
    this.physicsCollisionCount = 0;
    this.spatialGrid = new Map();

    // Subtle Optical Wave & Reaction Particles
    this.fusionAnims = [];
    this.shockwaves = [];
    this.pendingRnaSpawns = [];
    this.pendingDnaSpawns = [];
    this.sparks = [];

    this.organelleMeshes = [];
    this.mitoMeshes = [];
    this.chloroMeshes = [];
    this.daughterMeshes = [];
    this.bridgeMeshes = [];

    this.dragMode = null;
    this.dragMoved = 0;
    this.lastPtr = { x: 0, y: 0 };
    this.ndc = new THREE.Vector2(-10, -10);
    this.pointerInside = false;
    this.hoveredBioKind = null;
    this.inspectedKind = null;
    this.raycaster = new THREE.Raycaster();
    this.dummy = new THREE.Object3D();
    this._tmpPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._tmpVec = new THREE.Vector3();

    this.buildStageShell();
    this.initThree();
    this.initMolecularPools();
    this.initHydrothermalNutrients();
    this.syncWorld(true);
    this.bindEvents();
    this.resize();
    this.updateLayoutMode();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  getAvailableNutrientCount() {
    let n = 0;
    for (const orb of this.nutrients) {
      if (orb.userData.state === "active") n++;
    }
    return n;
  }

  showStatus(msg, duration = 2.4) {
    this.statusMessage = msg;
    this.statusTimer = duration;
    this.updateLayoutMode();
  }

  buildStageShell() {
    const shell = document.createElement("div");
    shell.id = "owa-ooze-stage";
    shell.className = "owa-ooze-stage";
    shell.innerHTML = `
      <canvas id="owa-ooze-gl" aria-label="Interactive 3D Real-Color DIC Optical Microscope"></canvas>
      <div class="owa-ooze-hud-top-left" id="owa-hud-tl">
        <div class="owa-hud-res-card">
          <div class="owa-hud-species">
            <span class="owa-ooze-dot"></span>
            <span id="owa-hud-stage-name">Primordial Wet-Mount</span>
          </div>
          <div class="owa-hud-res-row" id="owa-hud-rna-row">
            <div class="owa-hud-res-meta">
              <span class="lbl is-sage">RNA</span>
              <span class="val" id="owa-hud-rna-val">0 / 100</span>
              <span class="rate" id="owa-hud-rna-rate">0/s</span>
            </div>
            <div class="owa-hud-bar"><div class="owa-hud-bar-fill is-sage" id="owa-hud-rna-bar"></div></div>
          </div>
          <div class="owa-hud-res-row is-hidden" id="owa-hud-dna-row">
            <div class="owa-hud-res-meta">
              <span class="lbl is-amber">DNA</span>
              <span class="val" id="owa-hud-dna-val">0 / 100</span>
              <span class="rate" id="owa-hud-dna-rate">0/s</span>
            </div>
            <div class="owa-hud-bar"><div class="owa-hud-bar-fill is-amber" id="owa-hud-dna-bar"></div></div>
          </div>
          <div class="owa-hud-vent-row" id="owa-hud-vent-row">
            <div class="owa-hud-vent-meta">
              <span class="lbl">Nutrients</span>
              <span class="val" id="owa-hud-vent-val">16 / 20</span>
              <span class="rate" id="owa-hud-vent-timer">+4 / 3s</span>
            </div>
            <div class="owa-hud-vent-bar"><div class="owa-hud-bar-fill is-vent" id="owa-hud-vent-bar"></div></div>
          </div>
          <div class="owa-hud-counts" id="owa-hud-counts"></div>
        </div>
      </div>

      <div class="owa-ooze-hud-top-right">
        <span class="owa-hud-mag-pill" id="owa-hud-mag">600× · DIC OIL</span>
        <button type="button" class="owa-hud-pill-btn" id="owa-hud-log-btn" title="Toggle Message Log">Log</button>
        <button type="button" class="owa-hud-pill-btn" id="owa-hud-settings-btn" title="Open Settings">Settings</button>
      </div>

      <div class="owa-scale-bar" id="owa-scale-bar" aria-hidden="true">
        <span class="owa-scale-label" id="owa-scale-lbl">20 μm</span>
        <div class="owa-scale-rule" id="owa-scale-rule"></div>
      </div>

      <div class="owa-ooze-inspect-bar" id="owa-ooze-inspect">Drag: Pan Slide · Scroll: Zoom · Right-Drag: 3D Tilt · Click items to inspect · Click golden droplets: +RNA</div>

      <div class="owa-bio-popover" id="owa-bio-popover" role="dialog" aria-live="polite">
        <div class="owa-bio-pop-head">
          <div>
            <div class="owa-bio-pop-kicker" id="owa-pop-kicker"></div>
            <div class="owa-bio-pop-title" id="owa-pop-title"></div>
          </div>
          <button type="button" class="owa-bio-pop-close" id="owa-pop-close" aria-label="Close inspector">×</button>
        </div>
        <div class="owa-bio-pop-desc" id="owa-pop-desc"></div>
        <div class="owa-bio-pop-stats" id="owa-pop-stats"></div>
        <div class="owa-bio-pop-foot" id="owa-pop-foot"></div>
      </div>

      <div class="owa-ooze-cam-bar">
        <button type="button" class="owa-cam-btn" id="owa-cam-out" title="Zoom out (−)">−</button>
        <button type="button" class="owa-cam-btn is-readout" id="owa-cam-reset" title="Reset stage view">100%</button>
        <button type="button" class="owa-cam-btn" id="owa-cam-in" title="Zoom in (+)">+</button>
      </div>
    `;
    document.body.appendChild(shell);

    this.shell = shell;
    this.canvas = shell.querySelector("#owa-ooze-gl");
    this.stageNameEl = shell.querySelector("#owa-hud-stage-name");
    this.rnaRowEl = shell.querySelector("#owa-hud-rna-row");
    this.rnaValEl = shell.querySelector("#owa-hud-rna-val");
    this.rnaRateEl = shell.querySelector("#owa-hud-rna-rate");
    this.rnaBarEl = shell.querySelector("#owa-hud-rna-bar");
    this.dnaRowEl = shell.querySelector("#owa-hud-dna-row");
    this.dnaValEl = shell.querySelector("#owa-hud-dna-val");
    this.dnaRateEl = shell.querySelector("#owa-hud-dna-rate");
    this.dnaBarEl = shell.querySelector("#owa-hud-dna-bar");
    this.ventValEl = shell.querySelector("#owa-hud-vent-val");
    this.ventTimerEl = shell.querySelector("#owa-hud-vent-timer");
    this.ventBarEl = shell.querySelector("#owa-hud-vent-bar");
    this.countsEl = shell.querySelector("#owa-hud-counts");
    this.magEl = shell.querySelector("#owa-hud-mag");
    this.scaleLblEl = shell.querySelector("#owa-scale-lbl");
    this.scaleRuleEl = shell.querySelector("#owa-scale-rule");
    this.inspectEl = shell.querySelector("#owa-ooze-inspect");
    this.camResetBtn = shell.querySelector("#owa-cam-reset");
    this.logBtn = shell.querySelector("#owa-hud-log-btn");
    this.settingsBtn = shell.querySelector("#owa-hud-settings-btn");

    this.popoverEl = shell.querySelector("#owa-bio-popover");
    this.popKickerEl = shell.querySelector("#owa-pop-kicker");
    this.popTitleEl = shell.querySelector("#owa-pop-title");
    this.popDescEl = shell.querySelector("#owa-pop-desc");
    this.popStatsEl = shell.querySelector("#owa-pop-stats");
    this.popFootEl = shell.querySelector("#owa-pop-foot");
    shell.querySelector("#owa-pop-close")?.addEventListener("click", () => this.closeBioPopover());
  }

  showBioPopover(kind, clientX, clientY) {
    if (!this.popoverEl) return;
    this.inspectedKind = kind;
    this.refreshBioPopover();

    this.popoverEl.classList.add("is-open");
    const popW = this.popoverEl.offsetWidth || 292;
    const popH = this.popoverEl.offsetHeight || 195;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = clientX + 18;
    if (left + popW > vw - 16) left = clientX - popW - 18;
    left = clamp(left, 16, Math.max(16, vw - popW - 16));

    let top = clientY - popH * 0.42;
    top = clamp(top, 56, Math.max(56, vh - popH - 148));

    this.popoverEl.style.left = `${Math.round(left)}px`;
    this.popoverEl.style.top = `${Math.round(top)}px`;
  }

  refreshBioPopover() {
    if (!this.inspectedKind || !this.popoverEl) return;
    const info = getBioDetails(this.inspectedKind, this.state, this.getAvailableNutrientCount(), this.MAX_VENT_POOL);
    this.popoverEl.classList.remove("is-amber", "is-terracotta");
    if (info.accent === "amber") this.popoverEl.classList.add("is-amber");
    else if (info.accent === "terracotta") this.popoverEl.classList.add("is-terracotta");

    this.popKickerEl.textContent = info.kicker;
    this.popTitleEl.textContent = info.title;
    this.popDescEl.textContent = info.desc;
    this.popStatsEl.innerHTML = info.stats
      .map(
        ([k, v]) =>
          `<div class="owa-bio-pop-stat"><span class="owa-bio-pop-stat-lbl">${k}</span><span class="owa-bio-pop-stat-val">${v}</span></div>`
      )
      .join("");
    this.popFootEl.textContent = info.foot;
  }

  closeBioPopover() {
    this.inspectedKind = null;
    if (this.popoverEl) this.popoverEl.classList.remove("is-open");
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.NoToneMapping;

    // WebGL2 4× MSAA Real Optical Microscope Lens & Sensor Pipeline (alias bloomPipeline for QA telemetry!)
    this.bloomPipeline = new OpticalMicroscopePipeline(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcad1c2);

    this.scene.environment = createMicroscopyEnv(this.renderer);
    this.bumpTex = createOrganicBumpTexture();
    this.texLoader = new THREE.TextureLoader();

    // Load real-life 1000× optical cytoplasm, chromatin, and flat-fielded wet-mount slide textures
    const loadTex = (url, repeat = true) => {
      const tx = this.texLoader.load(url);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      if (repeat) {
        tx.wrapS = THREE.MirroredRepeatWrapping;
        tx.wrapT = THREE.MirroredRepeatWrapping;
      }
      return tx;
    };
    this.slideTex = loadTex("evolve/assets/bio/microscope_field_dic.webp", true);
    this.cytoTex = loadTex("evolve/assets/bio/cytoplasm_optical_tex.webp", true);
    this.chromatinTex = loadTex("evolve/assets/bio/chromatin_optical_tex.webp", true);
    this.coacPhotoTex = loadTex("evolve/assets/bio/coacervate_sample_dic.webp", false);

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 65);
    this.camera.position.set(0, 0, 12.6);

    // Balanced transmitted-light illumination for standard helper meshes
    this.scene.add(new THREE.AmbientLight(0xeef2e6, 1.35));
    const key = new THREE.DirectionalLight(0xfffef6, 1.4);
    key.position.set(-5.5, 5.5, 8.0);
    this.scene.add(key);

    // 1. INFINITE SEAMLESS FLAT-FIELDED WET-MOUNT GLASS SLIDE (pans naturally under stationary Köhler light cone!)
    const slideMat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        tSlide: { value: this.slideTex },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tSlide;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          // Dual-scale seamless wet-mount sampling so panning reveals infinite real microscopic glass slide
          vec2 uvA = vUv * vec2(4.2, 2.8);
          vec2 uvB = vUv * vec2(2.3, 1.6) + vec2(0.37, 0.61);
          vec3 tA = texture2D(tSlide, uvA).rgb;
          vec3 tB = texture2D(tSlide, uvB).rgb;
          vec3 col = mix(tA, tB, 0.34);
          // Subtle living aqueous medium refractive variation
          float drift = sin(vUv.x * 26.0 + uTime * 0.22) * cos(vUv.y * 19.0 - uTime * 0.18) * 0.012;
          col += vec3(drift);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.slideMat = slideMat;
    const slideMesh = new THREE.Mesh(new THREE.PlaneGeometry(92, 62), slideMat);
    slideMesh.position.set(0, 0, -3.6);
    this.scene.add(slideMesh);

    // 2. REAL MULTI-PLANE OUT-OF-FOCUS WET-MOUNT MICRO-FLORA (Diatoms, Mucilage Strands, Silica Micro-Crystals)
    this.wetMountFlora = createWetMountMicroFlora();
    this.scene.add(this.wetMountFlora);

    // 3. REAL STOCHASTIC BROWNIAN SUB-MICRON COLLOIDS & SHALLOW-DOF OPTICAL AIRY BOKEH
    this.bokehField = createBrownianField();
    this.scene.add(this.bokehField);

    // Anchored at (0,0,0) in world space — camera moves for true full-world mechanical-stage pan!
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Subtle optical phase-ripple shader (replaces neon arcade rings for endocytosis & DNA fusion!)
    this.waveQuadGeo = new THREE.PlaneGeometry(2.0, 2.0);
    this.createOpticalRippleMat = (darkHex = 0x3b453a) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color(darkHex) },
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
        },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uProgress;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float d = length(p);
            if (d > 1.0 || uOpacity <= 0.001) discard;
            float r = mix(0.14, 0.92, uProgress);
            // Authentic thin optical phase-interference wave (bright inner crest + delicate dark outer trough)
            float crest = exp(-pow((d - (r - 0.03)) / 0.032, 2.0));
            float trough = exp(-pow((d - (r + 0.03)) / 0.036, 2.0));
            float edgeFade = smoothstep(1.0, 0.80, d);
            vec3 col = mix(uColor, vec3(0.95, 0.97, 0.90), crest / max(crest + trough, 0.001));
            float a = (crest * 0.42 + trough * 0.36) * edgeFade * uOpacity;
            gl_FragColor = vec4(col, a);
          }
        `,
      });

    this.ventRings = [];
    for (let i = 0; i < VENT_POSITIONS.length; i++) {
      const mat = this.createOpticalRippleMat(0x5a6452);
      const ring = new THREE.Mesh(this.waveQuadGeo, mat);
      ring.position.copy(VENT_POSITIONS[i]);
      ring.position.z = -1.2;
      ring.scale.setScalar(1.3);
      ring.userData.pulse = 0;
      this.worldGroup.add(ring);
      this.ventRings.push(ring);
    }

    this.shockwaveGroup = new THREE.Group();
    this.worldGroup.add(this.shockwaveGroup);

    this.cellGroup = new THREE.Group();
    this.worldGroup.add(this.cellGroup);

    // Soft SE Nomarski cast shadow beneath the living cell on the glass slide
    this.cellSlideShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.3),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uOpacity: { value: 0.24 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float d = length((vUv - 0.5) * 2.0);
            float a = smoothstep(1.0, 0.18, d) * uOpacity;
            gl_FragColor = vec4(0.16, 0.20, 0.16, a);
          }
        `,
      })
    );
    this.cellSlideShadow.position.set(0.22, -0.22, -1.6);
    this.cellSlideShadow.visible = false;
    this.worldGroup.add(this.cellSlideShadow);

    // 4. STAGE-1 FOCAL SUBJECT (Even at 0 RNA!): Real 600× Nomarski DIC Primordial Coacervate Specimen!
    // Seamlessly composited onto the calibrated backlit wet-mount slide with living organic 3D undulation!
    this.coacPhotoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        tCoac: { value: this.coacPhotoTex },
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
        uRippleAmp: { value: 0 },
        uRippleTime: { value: 0 },
        uWarnFlash: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPulse;
        uniform float uRippleAmp;
        uniform float uRippleTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          vec2 c = (uv - 0.5) * 2.0;
          float r = length(c);
          // Subtle living organic membrane undulation & breathing (strictly localized to droplet interior!)
          float mask = smoothstep(0.90, 0.25, r);
          float w1 = sin(p.x * 1.4 + uTime * 0.9) * cos(p.y * 1.3 - uTime * 0.75) * 0.045;
          float w2 = sin(r * 7.5 - uRippleTime * 7.5) * exp(-r * 1.8) * uRippleAmp * 0.055;
          float breathe = (sin(uTime * 1.1) * 0.015 + uPulse * 0.04) * mask;
          p.xy *= (1.0 + breathe);
          p.x += w1 * mask;
          p.y += (cos(p.x * 1.5 - uTime * 0.8) * 0.038 + w2) * mask;
          p.z += (w1 * 0.5 + w2) * mask;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tCoac;
        uniform float uWarnFlash;
        varying vec2 vUv;
        void main() {
          vec3 tex = texture2D(tCoac, vUv).rgb;
          vec2 c = (vUv - 0.5) * 2.0;
          float r = length(c);
          // Smooth radial feather well outside the specimen & its gossamer mucilage strands -> ZERO square seam!
          float radialAlpha = smoothstep(0.97, 0.76, r);
          // Preserve crisp micro-granules, vacuoles & wispy strands while fading matching flat background cleanly
          vec3 bgRef = vec3(0.617, 0.644, 0.565); // exact linear equivalent of calibrated sRGB (205,209,197)
          float diff = length(tex - bgRef);
          float detailAlpha = smoothstep(0.008, 0.045, diff);
          float innerCore = smoothstep(0.68, 0.42, r);
          float alpha = radialAlpha * max(innerCore, detailAlpha);
          vec3 col = mix(tex, vec3(0.84, 0.58, 0.24), uWarnFlash * innerCore * 0.25);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const coacPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2, 28, 28), this.coacPhotoMat);
    coacPlane.position.set(0, 0, -0.18);
    coacPlane.renderOrder = 1;

    // Subtle live thermal Brownian micro-granules trembling inside the coacervate focal slice
    this.coacGranuleCount = 36;
    this.micelleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.016, 1),
      createDICOrganelleMaterial({
        baseColor: new THREE.Color(0x9ca490),
        darkColor: new THREE.Color(0x3a4236),
        beckeColor: new THREE.Color(0x232a21),
        alpha: 0.62,
      }),
      this.coacGranuleCount
    );
    this.micelleMesh.renderOrder = 3;

    this.coacervateGroup = new THREE.Group();
    this.coacervateGroup.add(coacPlane, this.micelleMesh);
    this.cellGroup.add(this.coacervateGroup);

    // 5. LIVING PROTOCELL / EUKARYOTIC CELL MEMBRANE & REAL GRANULAR CYTOPLASM
    const memGeo = new THREE.IcosahedronGeometry(1.0, 5);
    this.memInnerMat = createDICCytoplasmMaterial(this.cytoTex, 0.90, 0xe8ece0);
    this.memOuterMat = createDICMembraneMaterial({
      isCoacervate: false,
      tint: new THREE.Color(0xc8d1be),
      beckeColor: new THREE.Color(0x161c17),
      highlightColor: new THREE.Color(0xf8fbf2),
      centerAlpha: 0.02,
      edgeAlpha: 0.96,
      wobbleAmp: 0.92,
    });

    // Exact matched scale (1.04, 0.96, 0.63) & BackSide cytoplasm bed -> ZERO trench gap & ZERO fog over organelles!
    this.memInnerMesh = new THREE.Mesh(memGeo, this.memInnerMat);
    this.memInnerMesh.scale.set(1.036, 0.956, 0.625);
    this.memInnerMesh.renderOrder = 1;

    this.memOuterMesh = new THREE.Mesh(memGeo, this.memOuterMat);
    this.memOuterMesh.scale.set(1.04, 0.96, 0.63);
    this.memOuterMesh.renderOrder = 10;
    this.memOuterMesh.userData.bioKind = "membrane";

    this.cytoskeletonGroup = createCytoskeletonGroup();

    // Authentic recessed concave lower-RI refractive vacuoles behind organelles (inverted DIC polarity!)
    this.cytoVacuoles = new THREE.Group();
    const vacMat = createDICOrganelleMaterial({ isVacuole: true, beckeColor: new THREE.Color(0x283127), alpha: 0.85 });
    const vacSpecs = [
      [-0.44, 0.40, 0.14], [0.49, 0.31, 0.10], [-0.54, -0.28, 0.11],
      [0.39, -0.46, 0.13], [-0.16, -0.58, 0.09],
    ];
    for (const [vx, vy, vr] of vacSpecs) {
      const vm = new THREE.Mesh(new THREE.IcosahedronGeometry(vr, 3), vacMat);
      vm.position.set(vx, vy, -0.24);
      vm.scale.set(1.06, 0.95, 0.55);
      vm.renderOrder = 2;
      this.cytoVacuoles.add(vm);
    }

    this.membraneGroup = new THREE.Group();
    this.membraneGroup.add(this.memInnerMesh, this.cytoVacuoles, this.cytoskeletonGroup, this.memOuterMesh);
    this.membraneGroup.visible = false;
    this.cellGroup.add(this.membraneGroup);

    // Microscopic refractive membrane granules along inner periphery
    this.MAX_NODULES = 96;
    this.noduleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.015, 1),
      createDICOrganelleMaterial({ isVacuole: true, beckeColor: new THREE.Color(0x323a31), alpha: 0.65 }),
      this.MAX_NODULES
    );
    this.noduleMesh.count = 0;
    this.noduleMesh.renderOrder = 9;
    this.membraneGroup.add(this.noduleMesh);

    this.nucleusGroup = createNucleusGroup(this.chromatinTex);
    this.nucleusGroup.visible = false;
    this.nucleusGroup.scale.setScalar(0.001);
    this.cellGroup.add(this.nucleusGroup);

    this.erGroup = createRoughERGroup();
    this.erGroup.visible = false;
    this.erGroup.scale.setScalar(0.001);
    this.cellGroup.add(this.erGroup);

    this.organellesRoot = new THREE.Group();
    this.cellGroup.add(this.organellesRoot);

    this.colonyRoot = new THREE.Group();
    this.worldGroup.add(this.colonyRoot);

    this.ciliaMesh = new THREE.InstancedMesh(
      buildCurvedCiliumGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x3b4439, transparent: true, opacity: 0.62 }),
      108
    );
    this.ciliaMesh.visible = false;
    this.cellGroup.add(this.ciliaMesh);

    this.chitinGroup = new THREE.Group();
    const chMat = createDICOrganelleMaterial({
      baseColor: new THREE.Color(0xb69554),
      darkColor: new THREE.Color(0x634d22),
      beckeColor: new THREE.Color(0x2e2614),
      alpha: 0.85,
    });
    for (let r = 0; r < 3; r++) {
      const pts = [];
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const rad = 1.05 + r * 0.022 + Math.sin(a * (7 + r * 2) + r) * 0.032;
        pts.push(new THREE.Vector3(Math.cos(a) * rad * 1.04, Math.sin(a) * rad * 0.96, Math.cos(a * (5 + r)) * 0.07));
      }
      this.chitinGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.020 - r * 0.004, 6, true), chMat));
    }
    this.chitinGroup.visible = false;
    this.cellGroup.add(this.chitinGroup);

    this.hourglassGeo = buildHourglassBridgeGeometry();
    this.bridgeMat = createDICMembraneMaterial({
      centerAlpha: 0.14,
      edgeAlpha: 0.78,
      wobbleAmp: 0.08,
    });

    // 1-to-1 Instanced 3D RNA & 3D Spinning B-DNA Helices with Real Transmitted-Light DIC Shaders
    this.rnaMesh = new THREE.InstancedMesh(buildRnaGeometry(), createOpticalPolymerMaterial(0.90), this.MAX_RNA);
    this.rnaMesh.frustumCulled = false;
    this.rnaMesh.count = 0;
    this.rnaMesh.renderOrder = 5;
    this.rnaMesh.userData.bioKind = "rna";
    this.cellGroup.add(this.rnaMesh);

    this.dnaMesh = new THREE.InstancedMesh(buildDnaGeometry(), createOpticalPolymerMaterial(0.94), this.MAX_DNA);
    this.dnaMesh.frustumCulled = false;
    this.dnaMesh.count = 0;
    this.dnaMesh.renderOrder = 6;
    this.dnaMesh.userData.bioKind = "dna";
    this.cellGroup.add(this.dnaMesh);

    // Subtle Optical Refractive Reaction Micro-Droplets (replaces glowing video-game sparks!)
    this.MAX_SPARKS = 140;
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.034, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, depthWrite: false }),
      this.MAX_SPARKS
    );
    this.sparkMesh.count = 0;
    this.sparkMesh.renderOrder = 11;
    this.worldGroup.add(this.sparkMesh);
  }

  /* Initialize 1-to-1 Physics Bodies for RNA & DNA (real velocity, mass, radius, angular momentum) */
  initMolecularPools() {
    this.rnaData = [];
    for (let i = 0; i < this.MAX_RNA; i++) {
      const ang = i * 2.3999632 + hash1(i * 3.1) * 0.32;
      const r = 0.22 + Math.sqrt(((i + 0.5) % 80) / 80) * 1.65;
      const z = (hash1(i * 7.3 + 2) - 0.5) * 0.52;
      const targetScale = 0.42 + hash1(i * 16.9) * 0.15;
      this.rnaData.push({
        kind: "rna",
        pos: new THREE.Vector3(Math.cos(ang) * r * 1.02, Math.sin(ang) * r * 0.92, z),
        vel: new THREE.Vector3((hash1(i * 4.1) - 0.5) * 0.42, (hash1(i * 6.3) - 0.5) * 0.42, (hash1(i * 8.7) - 0.5) * 0.14),
        rot: new THREE.Euler(hash1(i * 2.1) * 6, hash1(i * 3.7) * 6, hash1(i * 5.9) * 6),
        vrot: new THREE.Vector3((hash1(i * 9.1) - 0.5) * 0.85, (hash1(i * 11.7) - 0.5) * 0.85, (hash1(i * 14.3) - 0.5) * 1.0),
        radius: 0.21 * (targetScale / 0.50),
        mass: 1.0,
        scale: 0,
        targetScale,
        phase: hash1(i * 21.3) * Math.PI * 2,
      });
    }

    this.dnaData = [];
    for (let i = 0; i < this.MAX_DNA; i++) {
      const ang = i * 2.3999632 + 1.2 + hash1(i * 5.3) * 0.32;
      const r = 0.18 + Math.sqrt(((i + 0.5) % 52) / 52) * 1.50;
      const z = (hash1(i * 9.7 + 6) - 0.5) * 0.46;
      const targetScale = 0.48 + hash1(i * 18.3) * 0.15;
      this.dnaData.push({
        kind: "dna",
        pos: new THREE.Vector3(Math.cos(ang) * r * 1.02, Math.sin(ang) * r * 0.92, z),
        vel: new THREE.Vector3((hash1(i * 5.1) - 0.5) * 0.30, (hash1(i * 7.7) - 0.5) * 0.30, (hash1(i * 9.9) - 0.5) * 0.10),
        rot: new THREE.Euler(hash1(i * 3.3) * 6, hash1(i * 4.9) * 6, hash1(i * 6.7) * 6),
        vrot: new THREE.Vector3(1.3 + hash1(i * 12.7) * 1.1, 0, 0.16),
        radius: 0.27 * (targetScale / 0.56),
        mass: 2.5,
        scale: 0,
        targetScale,
        phase: hash1(i * 29.1) * Math.PI * 2,
      });
    }
  }

  /* Initialize Finite Golden-Amber Refractive Lipid Droplets (tight jewel-like real microscope scale + Becke halo!) */
  initHydrothermalNutrients() {
    this.nutMat = createOpticalLipidDropletMaterial();
    const nutGeo = new THREE.SphereGeometry(0.112, 22, 18);
    // Subtle outer optical Becke diffraction ring + SE refractive cast shadow (matches real hero micrograph droplets!)
    const haloGeo = new THREE.PlaneGeometry(0.32, 0.32);
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          // Hair-thin luminous optical diffraction halo just outside dark Becke ring (r ~ 0.72)
          float brightHalo = exp(-pow((d - 0.72) / 0.10, 2.0)) * 0.42;
          // Soft SE cast refractive shadow
          float shD = length(p - vec2(0.14, -0.14));
          float sh = smoothstep(0.92, 0.45, shD) * 0.24;
          vec3 col = mix(vec3(0.14, 0.17, 0.12), vec3(0.96, 0.98, 0.91), brightHalo / max(brightHalo + sh, 0.001));
          gl_FragColor = vec4(col, clamp(brightHalo + sh, 0.0, 0.55));
        }
      `,
    });

    this.nutrientsRoot = new THREE.Group();
    this.worldGroup.add(this.nutrientsRoot);

    for (let i = 0; i < this.MAX_VENT_POOL; i++) {
      const grp = new THREE.Group();
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(0, 0, -0.05);
      const drop = new THREE.Mesh(nutGeo, this.nutMat);
      drop.userData.bioKind = "nutrient";
      grp.add(halo, drop);

      const isInitiallyActive = i < 16;
      const a = (i / 16) * Math.PI * 2 + hash1(i * 4.3) * 0.45;
      const dist = 2.35 + hash1(i * 7.9) * 1.95;
      grp.position.set(Math.cos(a) * dist * 1.24, Math.sin(a) * dist * 0.80, (hash1(i * 11.3) - 0.5) * 0.45);
      const baseScale = 0.64 + hash1(i * 13.1) * 0.56;
      grp.scale.setScalar(isInitiallyActive ? baseScale : 0.001);
      grp.visible = isInitiallyActive;

      grp.userData.bioKind = "nutrient";
      grp.userData.state = isInitiallyActive ? "active" : "dormant";
      grp.userData.baseScale = baseScale;
      grp.userData.curScale = isInitiallyActive ? baseScale : 0.001;
      grp.userData.vel = new THREE.Vector3((hash1(i * 5.9) - 0.5) * 0.32, (hash1(i * 8.1) - 0.5) * 0.32, 0);
      grp.userData.phase = hash1(i * 19.7) * Math.PI * 2;
      grp.userData.captureT = 0;
      grp.userData.captureStart = new THREE.Vector3();
      grp.userData.captureTarget = new THREE.Vector3();
      this.nutrientsRoot.add(grp);
      this.nutrients.push(grp);
    }
  }

  eruptHydrothermalVent(count = this.VENT_BATCH) {
    let spawned = 0;
    const ventsTriggered = new Set();
    for (const orb of this.nutrients) {
      if (spawned >= count) break;
      if (orb.userData.state !== "dormant") continue;

      const vIdx = (this.ventWaveIndex + spawned) % VENT_POSITIONS.length;
      const ventPos = VENT_POSITIONS[vIdx];
      ventsTriggered.add(vIdx);

      orb.userData.state = "active";
      orb.userData.curScale = 0.05;
      orb.visible = true;
      orb.position.set(
        ventPos.x + (Math.random() - 0.5) * 0.7,
        ventPos.y + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.5
      );
      const toCenter = new THREE.Vector3(-ventPos.x, -ventPos.y, 0).normalize();
      const perp = new THREE.Vector3(-toCenter.y, toCenter.x, 0);
      orb.userData.vel
        .copy(toCenter)
        .multiplyScalar(1.35 + Math.random() * 0.55)
        .addScaledVector(perp, (Math.random() - 0.5) * 0.7);
      spawned++;
    }
    this.ventWaveIndex = (this.ventWaveIndex + 1) % VENT_POSITIONS.length;

    for (const vIdx of ventsTriggered) {
      this.ventRings[vIdx].userData.pulse = 1.0;
    }
    return spawned;
  }

  spawnShockwave(pos, colorHex = 0x3b453a, maxRadius = 1.1, dur = 0.48) {
    const mat = this.createOpticalRippleMat(colorHex);
    const mesh = new THREE.Mesh(this.waveQuadGeo, mat);
    mesh.position.copy(pos);
    mesh.position.z += 0.14;
    mesh.scale.setScalar(maxRadius);
    this.shockwaveGroup.add(mesh);
    this.shockwaves.push({ mesh, mat, t: 0, dur, maxRadius });
  }

  spawnSparkBurst(pos, count, colorHex = 0x7b6a34, speed = 1.35) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.MAX_SPARKS) this.sparks.shift();
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.4).normalize();
      this.sparks.push({
        pos: pos.clone(),
        vel: dir.multiplyScalar(speed * (0.4 + Math.random() * 0.8)),
        color: col,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 0.55 + Math.random() * 0.65,
      });
    }
  }

  consumePhysicalNutrient(preferredOrb = null, tapWorldPos = null) {
    let orb = preferredOrb && preferredOrb.userData.state === "active" ? preferredOrb : null;
    if (!orb) {
      let bestDist = Infinity;
      const refPos = tapWorldPos || new THREE.Vector3(0, 0, 0);
      for (const cand of this.nutrients) {
        if (cand.userData.state !== "active") continue;
        const d = cand.position.distanceTo(refPos);
        if (d < bestDist) {
          bestDist = d;
          orb = cand;
        }
      }
    }
    if (!orb) return false;

    const rad = Math.max(1.2, this.cellRadius || 1.5);
    const start = orb.position.clone();
    const entryDir = start.lengthSq() > 0.01 ? start.clone().normalize() : new THREE.Vector3(1, 0, 0);
    const membranePoint = entryDir.clone().multiplyScalar(this.state.membranes > 0 ? rad * 0.92 : 1.15);
    const target = entryDir.clone().multiplyScalar(Math.max(0.28, rad * 0.58));

    orb.userData.state = "capturing";
    orb.userData.captureT = 0;
    orb.userData.captureStart.copy(start);
    orb.userData.captureTarget.copy(target);
    orb.userData.membranePoint = membranePoint;
    orb.userData.entryDir = entryDir;
    orb.userData.impactFired = false;

    if (this.pendingRnaSpawns.length < 24) {
      this.pendingRnaSpawns.push({
        pos: membranePoint.clone().multiplyScalar(0.84),
        vel: entryDir.clone().multiplyScalar(-2.2),
      });
    }
    this.spawnSparkBurst(start, 4, 0x8f7a38, 0.95);
    return true;
  }

  triggerStorageFullBounce(tapWorldPos = null) {
    const dir = tapWorldPos && tapWorldPos.lengthSq() > 0.01 ? tapWorldPos.clone().normalize() : new THREE.Vector3(0, 1, 0);
    this.ripplePos.copy(dir);
    this.rippleAmp = 0.85;
    this.rippleTime = 0;
    this.warnFlash = 0.95;
    this.pulseShock = Math.min(1, this.pulseShock + 0.32);
    const hitPos = dir.multiplyScalar(Math.max(1.2, this.cellRadius * 0.98));
    this.spawnShockwave(hitPos, 0x8c5c22, 0.85, 0.38);
    this.spawnSparkBurst(hitPos, 6, 0x9c6e2a, 1.2);
    this.showStatus(
      `RNA STORAGE FULL (${this.state.rna}/${this.state.rnaMax}) · Build Membrane (+5 cap) or Form DNA`,
      2.6
    );
  }

  triggerPoolDepletedFeedback() {
    const rem = Math.max(0.1, this.VENT_INTERVAL - this.ventTimer).toFixed(1);
    for (const r of this.ventRings) r.userData.pulse = Math.max(r.userData.pulse, 0.65);
    this.showStatus(`HYDROTHERMAL NUTRIENTS DEPLETED · Next +${this.VENT_BATCH} erupting in ${rem}s`, 2.0);
  }

  triggerDnaFusion() {
    const rad = Math.max(0.9, (this.cellRadius || 1.6) * 0.55);
    const a = Math.random() * Math.PI * 2;
    const nRna = this.rnaMesh.count;
    let pA, pB, center;
    if (nRna >= 2) {
      pA = this.rnaData[nRna - 1].pos.clone();
      pB = this.rnaData[nRna - 2].pos.clone();
      center = pA.clone().add(pB).multiplyScalar(0.5);
      const maxLen = Math.max(0.45, rad * 0.92);
      if (center.length() > maxLen) center.setLength(maxLen * 0.72);
    } else {
      center = new THREE.Vector3(Math.cos(a) * rad * 0.45, Math.sin(a) * rad * 0.45, (Math.random() - 0.5) * 0.22);
      const offset = new THREE.Vector3(Math.cos(a + 1.2) * 0.62, Math.sin(a + 1.2) * 0.62, 0.12);
      pA = center.clone().add(offset);
      pB = center.clone().sub(offset);
    }
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(center.clone());
    this.fusionAnims.push({ pA, pB, center, t: 0, dur: 0.46 });
    this.pulseShock = Math.min(1, this.pulseShock + 0.36);
    this.applyRadialImpulse(center, 1.75, 2.0);
  }

  triggerNucleusExport() {
    const a = Math.random() * Math.PI * 2;
    const porePos = new THREE.Vector3(Math.cos(a) * 0.74, Math.sin(a) * 0.70, (Math.random() - 0.5) * 0.20);
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(porePos.clone());
    this.spawnSparkBurst(porePos, 5, 0x8f7432, 1.15);
    this.spawnShockwave(porePos, 0x6e5a2b, 0.68, 0.40);
  }

  triggerMembraneExpand() {
    this.membraneFlash = 0.40;
    this.cellRadiusVel += 3.8;
    this.rippleAmp = 0.62;
    this.rippleTime = 0;
    const r = Math.max(1.5, this.cellRadius);
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.1), 0x3b523d, r * 1.18, 0.54);
    this.applyRadialImpulse(new THREE.Vector3(0, 0, 0), r * 1.05, 1.45);
  }

  triggerOrganelleBuild(color = 0x5c6852) {
    this.pulseShock = 0.65;
    this.spawnSparkBurst(new THREE.Vector3(0, 0, 0.24), 10, color, 1.6);
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.18), color, 1.45, 0.48);
    this.applyRadialImpulse(new THREE.Vector3(0, 0, 0), 2.0, 1.6);
  }

  applyRadialImpulse(origin, maxRadius, strength) {
    const r2Max = maxRadius * maxRadius;
    const pushBody = (body) => {
      const dx = body.pos.x - origin.x;
      const dy = body.pos.y - origin.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.0004 && d2 < r2Max) {
        const d = Math.sqrt(d2);
        const f = (1 - d / maxRadius) * (strength / body.mass);
        body.vel.x += (dx / d) * f;
        body.vel.y += (dy / d) * f;
      }
    };
    for (let i = 0; i < this.rnaMesh.count; i++) pushBody(this.rnaData[i]);
    for (let i = 0; i < this.dnaMesh.count; i++) pushBody(this.dnaData[i]);
  }

  syncWorld(initial = false) {
    const s = this.state;
    const targetRnaCount = clamp(s.rna, 0, this.MAX_RNA);
    const targetDnaCount = clamp(s.dna, 0, this.MAX_DNA);

    if (!initial) {
      for (let idx = this.rnaMesh.count; idx < targetRnaCount; idx++) {
        const spawn = this.pendingRnaSpawns.shift();
        const r = this.rnaData[idx];
        if (spawn) {
          r.pos.copy(spawn.pos);
          r.vel.copy(spawn.vel);
        } else {
          const a = Math.random() * Math.PI * 2;
          const rad = Math.max(0.5, (this.cellRadius || 1.45) * 0.72);
          r.pos.set(Math.cos(a) * rad, Math.sin(a) * rad * 0.92, (Math.random() - 0.5) * 0.30);
          r.vel.set(-Math.cos(a) * 1.3, -Math.sin(a) * 1.3, 0);
        }
        r.scale = 0.06;
      }
      for (let idx = this.dnaMesh.count; idx < targetDnaCount; idx++) {
        const spawn = this.pendingDnaSpawns.shift();
        const d = this.dnaData[idx];
        if (spawn) {
          d.pos.copy(spawn);
          d.vel.set((Math.random() - 0.5) * 0.75, (Math.random() - 0.5) * 0.75, 0);
        }
        d.scale = d.targetScale * 1.44;
      }
    } else {
      for (let i = 0; i < targetRnaCount; i++) this.rnaData[i].scale = this.rnaData[i].targetScale;
      for (let i = 0; i < targetDnaCount; i++) this.dnaData[i].scale = this.dnaData[i].targetScale;
    }

    this.rnaMesh.count = targetRnaCount;
    this.dnaMesh.count = targetDnaCount;

    this.membraneGroup.visible = s.membranes > 0;
    this.cellSlideShadow.visible = s.membranes > 0;
    this.cytoskeletonGroup.visible = s.membranes >= 2;
    this.coacervateGroup.visible = s.membranes === 0;
    this.noduleMesh.count = s.membranes > 0 ? clamp(s.membranes * 10, 10, this.MAX_NODULES) : 0;

    const targetOrg = clamp(s.organelles, 0, 14);
    while (this.organelleMeshes.length < targetOrg) {
      const i = this.organelleMeshes.length;
      const isGolgi = i % 3 === 0;
      const g = isGolgi ? createGolgiGroup() : createVesicleGroup(i % 3 === 1, this.cytoTex);
      const ang = i * 2.39996 + 0.5;
      const rr = Math.max(1.2, this.cellRadius || 2.1) * (0.56 + (i % 3) * 0.08);
      g.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 11.7) - 0.5) * 0.36);
      g.userData.vel = new THREE.Vector3();
      g.userData.orbitDir = i % 2 === 0 ? 1 : -1;
      g.userData.orbitFrac = 0.56 + (i % 3) * 0.09;
      g.userData.zOff = (hash1(i * 11.7) - 0.5) * 0.36;
      g.userData.colRadius = isGolgi ? 0.40 : 0.27;
      g.userData.curScale = initial ? 1 : 0.01;
      g.userData.baseScale = isGolgi ? 0.88 : 0.90;
      this.organellesRoot.add(g);
      this.organelleMeshes.push(g);
    }
    while (this.organelleMeshes.length > targetOrg) this.organellesRoot.remove(this.organelleMeshes.pop());

    const targetMito = clamp(s.mitochondria, 0, 10);
    while (this.mitoMeshes.length < targetMito) {
      const i = this.mitoMeshes.length;
      const m = createMitochondrionGroup(this.chromatinTex);
      const ang = i * 2.39996 + 1.8;
      const rr = Math.max(1.4, this.cellRadius || 2.3) * (0.58 + (i % 2) * 0.11);
      m.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 13.9) - 0.5) * 0.36);
      m.userData.vel = new THREE.Vector3();
      m.userData.orbitDir = i % 2 === 0 ? -1 : 1;
      m.userData.orbitFrac = 0.60 + (i % 2) * 0.11;
      m.userData.zOff = (hash1(i * 13.9) - 0.5) * 0.38;
      m.userData.colRadius = 0.42;
      m.userData.curScale = initial ? 1 : 0.01;
      m.userData.atpTimer = hash1(i * 17.3) * 1.5;
      this.organellesRoot.add(m);
      this.mitoMeshes.push(m);
    }
    while (this.mitoMeshes.length > targetMito) this.organellesRoot.remove(this.mitoMeshes.pop());

    const targetChloro = s.kingdom === "plant" ? clamp(4 + s.evoTier, 4, 8) : 0;
    while (this.chloroMeshes.length < targetChloro) {
      const i = this.chloroMeshes.length;
      const c = createChloroplastGroup(this.cytoTex);
      const ang = (i / Math.max(1, targetChloro)) * Math.PI * 2 + 0.3;
      const rr = Math.max(1.5, this.cellRadius || 2.4) * 0.64;
      c.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 15.1) - 0.5) * 0.36);
      c.userData.vel = new THREE.Vector3();
      c.userData.orbitDir = 1;
      c.userData.orbitFrac = 0.62 + (i % 2) * 0.08;
      c.userData.zOff = (hash1(i * 15.1) - 0.5) * 0.36;
      c.userData.colRadius = 0.42;
      c.userData.curScale = initial ? 1 : 0.01;
      this.organellesRoot.add(c);
      this.chloroMeshes.push(c);
    }
    while (this.chloroMeshes.length > targetChloro) this.organellesRoot.remove(this.chloroMeshes.pop());

    this.ciliaMesh.visible = s.membranes > 0 && s.kingdom === "animal";
    this.chitinGroup.visible = s.membranes > 0 && s.kingdom === "fungi";

    const targetDaughters = s.evoTier >= 4 ? 6 : s.evoTier >= 2 ? 2 : 0;
    while (this.daughterMeshes.length < targetDaughters) {
      const i = this.daughterMeshes.length;
      const dc = createDaughterCellGroup(this.cytoTex, this.chromatinTex);
      dc.userData.baseAngle = targetDaughters === 6 ? (i / 6) * Math.PI * 2 : i * Math.PI + 0.34;
      dc.userData.angle = dc.userData.baseAngle;
      dc.userData.curScale = initial ? 1 : 0.01;
      dc.userData.size = s.evoTier >= 4 ? 0.45 + (i % 2) * 0.04 : 0.46;
      this.colonyRoot.add(dc);
      this.daughterMeshes.push(dc);

      const bridge = new THREE.Mesh(this.hourglassGeo, this.bridgeMat);
      this.colonyRoot.add(bridge);
      this.bridgeMeshes.push(bridge);
    }
    while (this.daughterMeshes.length > targetDaughters) {
      this.colonyRoot.remove(this.daughterMeshes.pop());
      this.colonyRoot.remove(this.bridgeMeshes.pop());
    }
    for (let i = 0; i < this.daughterMeshes.length; i++) {
      this.daughterMeshes[i].userData.baseAngle =
        targetDaughters === 6 ? (i / 6) * Math.PI * 2 : i * Math.PI + 0.34;
    }
  }

  updateLayoutMode() {
    const s = this.state;
    const isOozeFull = s.isOozeAct && !this.settingsMode;
    document.body.classList.toggle("owa-ooze-fullscreen", isOozeFull);
    document.body.classList.toggle("owa-ooze-log-open", isOozeFull && this.drawerOpen);
    this.shell.style.display = isOozeFull ? "block" : "none";

    const info = getStageInfo(s);
    const rnaFull = s.rna >= s.rnaMax;
    const availNutrients = this.getAvailableNutrientCount();

    if (this.stageNameEl) this.stageNameEl.textContent = info.stage;
    if (this.rnaRowEl) this.rnaRowEl.classList.toggle("is-full", rnaFull);
    if (this.rnaValEl) this.rnaValEl.textContent = rnaFull ? `${s.rna} / ${s.rnaMax} MAX` : `${s.rna} / ${s.rnaMax}`;
    const fmtRate = (v) => (v === 0 ? "0/s" : `${v > 0 ? "+" : ""}${v.toFixed(v % 1 ? 1 : 0)}/s`);
    if (this.rnaRateEl) {
      this.rnaRateEl.textContent = fmtRate(s.rnaRate);
      this.rnaRateEl.classList.toggle("is-pos-sage", s.rnaRate > 0);
    }
    if (this.rnaBarEl) this.rnaBarEl.style.width = `${clamp((s.rna / s.rnaMax) * 100, 0, 100)}%`;

    const showDna = s.dna > 0 || Boolean(getEvolveGlobal()?.resource?.DNA?.display);
    if (this.dnaRowEl) this.dnaRowEl.classList.toggle("is-hidden", !showDna);
    if (this.dnaValEl) this.dnaValEl.textContent = `${s.dna} / ${s.dnaMax}`;
    if (this.dnaRateEl) {
      this.dnaRateEl.textContent = fmtRate(s.dnaRate);
      this.dnaRateEl.classList.toggle("is-pos-amber", s.dnaRate > 0);
    }
    if (this.dnaBarEl) this.dnaBarEl.style.width = `${clamp((s.dna / s.dnaMax) * 100, 0, 100)}%`;

    if (this.ventValEl) this.ventValEl.textContent = `${availNutrients} / ${this.MAX_VENT_POOL}`;
    if (this.ventTimerEl) {
      if (availNutrients >= this.MAX_VENT_POOL) {
        this.ventTimerEl.textContent = "FULL";
      } else {
        const rem = Math.max(0.1, this.VENT_INTERVAL - this.ventTimer).toFixed(1);
        this.ventTimerEl.textContent = `+${this.VENT_BATCH} in ${rem}s`;
      }
    }
    if (this.ventBarEl) {
      const pct = availNutrients >= this.MAX_VENT_POOL ? 100 : clamp((this.ventTimer / this.VENT_INTERVAL) * 100, 0, 100);
      this.ventBarEl.style.width = `${pct}%`;
    }

    const rnaAction = document.getElementById("evolution-rna");
    if (rnaAction) {
      rnaAction.classList.toggle("owa-rna-capped", rnaFull);
      rnaAction.classList.toggle("owa-rna-recharging", !rnaFull && availNutrients === 0);
    }

    const counts = [];
    if (s.membranes > 0) counts.push(`Mem ×${s.membranes}`);
    if (s.organelles > 0) counts.push(`Org ×${s.organelles}`);
    if (s.nucleus > 0) counts.push(`Nuc ×${s.nucleus}`);
    if (s.eukaryotic > 0) counts.push(`ER ×${s.eukaryotic}`);
    if (s.mitochondria > 0) counts.push(`Mito ×${s.mitochondria}`);
    if (s.kingdom !== "none") counts.push(s.kingdom.toUpperCase());
    if (this.countsEl) {
      this.countsEl.textContent = counts.join(" · ");
      this.countsEl.style.display = counts.length ? "block" : "none";
    }

    const effMag = Math.round(info.baseMag * this.camZoom);
    if (this.magEl) this.magEl.textContent = `${effMag}× · ${info.mode}`;
    if (this.camResetBtn) this.camResetBtn.textContent = `${Math.round(this.camZoom * 100)}%`;

    // Dynamically update calibrated Zeiss micron scale bar with exact magnification
    if (this.scaleLblEl && this.scaleRuleEl) {
      const rawUm = 12000 / Math.max(80, effMag);
      const niceSteps = [5, 10, 20, 25, 50, 100];
      let chosen = niceSteps[0];
      for (const st of niceSteps) {
        if (Math.abs(st - rawUm) < Math.abs(chosen - rawUm)) chosen = st;
      }
      const pxWidth = clamp(Math.round(72 * (chosen / rawUm)), 46, 112);
      this.scaleLblEl.textContent = `${chosen} μm`;
      this.scaleRuleEl.style.width = `${pxWidth}px`;
    }

    if (this.inspectEl) {
      if (this.statusTimer > 0 && this.statusMessage) {
        this.inspectEl.textContent = this.statusMessage;
        this.inspectEl.classList.add("is-active");
      } else if (this.hoveredBioKind && BIO_NOTES[this.hoveredBioKind]) {
        this.inspectEl.textContent = BIO_NOTES[this.hoveredBioKind];
        this.inspectEl.classList.add("is-active");
      } else {
        this.inspectEl.classList.remove("is-active");
        this.inspectEl.textContent =
          "Drag: Pan Slide  ·  Scroll: Zoom  ·  Right-Drag: 3D Tilt  ·  Click items to inspect  ·  Click golden droplets: +RNA";
      }
    }
    if (this.inspectedKind) this.refreshBioPopover();
  }

  bindEvents() {
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.inspectedKind) this.closeBioPopover();
    });

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        this.targetZoom = clamp(this.targetZoom * factor, 0.42, 3.6);
      },
      { passive: false }
    );

    const updateNdc = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      updateNdc(e);
      this.canvas.setPointerCapture(e.pointerId);
      this.dragMode = e.button === 2 || e.shiftKey ? "tilt" : "pan";
      this.dragMoved = 0;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.canvas.classList.add("is-dragging");
    });

    this.canvas.addEventListener("pointermove", (e) => {
      updateNdc(e);
      this.pointerInside = true;

      if (!this.dragMode) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.dragMoved += Math.hypot(dx, dy);

      if (this.dragMoved > 6 && this.inspectedKind) this.closeBioPopover();

      if (this.dragMode === "pan") {
        // Mechanical-stage full-world pan across the infinite microscope slide
        const panSpeed = 0.013 / this.camZoom;
        this.targetPanX = clamp(this.targetPanX - dx * panSpeed, -8.5, 8.5);
        this.targetPanY = clamp(this.targetPanY + dy * panSpeed, -5.5, 5.5);
      } else {
        this.targetTiltY = clamp(this.targetTiltY - dx * 0.006, -0.58, 0.58);
        this.targetTiltX = clamp(this.targetTiltX + dy * 0.006, -0.52, 0.52);
      }
    });

    this.canvas.addEventListener("pointerup", (e) => {
      updateNdc(e);
      const wasQuickTap = this.dragMoved < 6 && e.button === 0;
      this.dragMode = null;
      this.canvas.classList.remove("is-dragging");
      if (wasQuickTap) this.handleQuickTap(e.clientX, e.clientY);
    });

    this.canvas.addEventListener("pointerleave", () => {
      this.pointerInside = false;
      this.hoveredBioKind = null;
      this.canvas.classList.remove("is-inspectable");
    });

    this.shell.querySelector("#owa-cam-in")?.addEventListener("click", () => {
      this.targetZoom = clamp(this.targetZoom * 1.28, 0.42, 3.6);
    });
    this.shell.querySelector("#owa-cam-out")?.addEventListener("click", () => {
      this.targetZoom = clamp(this.targetZoom / 1.28, 0.42, 3.6);
    });
    this.camResetBtn?.addEventListener("click", () => {
      this.targetZoom = 1.0;
      this.targetPanX = 0;
      this.targetPanY = 0;
      this.targetTiltX = 0.05;
      this.targetTiltY = 0;
    });

    this.logBtn?.addEventListener("click", () => {
      this.drawerOpen = !this.drawerOpen;
      this.logBtn.classList.toggle("is-on", this.drawerOpen);
      this.updateLayoutMode();
    });

    this.settingsBtn?.addEventListener("click", () => {
      const settingsTab = Array.from(document.querySelectorAll("#mainColumn .tabs li a")).find((a) =>
        a.textContent?.includes("Settings")
      );
      if (settingsTab) {
        this.settingsMode = true;
        settingsTab.click();
        this.updateLayoutMode();
      }
    });

    // CAPTURE-PHASE GUARD: enforce finite lipid nutrient pool & hard RNA storage cap on #evolution-rna
    document.addEventListener(
      "click",
      (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        const rnaWrap = target.closest("#evolution-rna");
        if (!rnaWrap || this._fromTap) return;
        if (!document.body.classList.contains("owa-ooze-fullscreen")) return;

        const cur = readBioState();
        this.state = cur;
        if (cur.rna >= cur.rnaMax) {
          e.preventDefault();
          e.stopPropagation();
          this.triggerStorageFullBounce();
          return;
        }
        if (this.getAvailableNutrientCount() <= 0) {
          e.preventDefault();
          e.stopPropagation();
          this.triggerPoolDepletedFeedback();
          return;
        }
        this.consumePhysicalNutrient();
      },
      true
    );

    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      const tabLink = target.closest("#mainColumn .tabs li a");
      if (tabLink) {
        this.settingsMode = Boolean(tabLink.textContent?.includes("Settings"));
        setTimeout(() => this.updateLayoutMode(), 30);
        return;
      }

      const actionWrap = target.closest("#mainColumn .action");
      if (!actionWrap || actionWrap.classList.contains("cna")) return;
      const id = actionWrap.id || "";
      if (id === "evolution-dna") this.triggerDnaFusion();
      else if (id === "evolution-membrane") this.triggerMembraneExpand();
      else if (id === "evolution-organelles") this.triggerOrganelleBuild(0x526b48);
      else if (id === "evolution-nucleus") this.triggerOrganelleBuild(0x7c6838);
      else if (id === "evolution-eukaryotic_cell") this.triggerOrganelleBuild(0x4b6450);
      else if (id === "evolution-mitochondria") this.triggerOrganelleBuild(0x885c34);
      else if (id.startsWith("evolution-") && id !== "evolution-rna") this.triggerMembraneExpand();
    });

    window.addEventListener("resize", () => this.resize());
  }

  /* Unified 3D ray-to-target biological picker (NEVER shadowed by translucent outer cell membrane!) */
  pickBiologicalTarget(forClick = false) {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const ray = this.raycaster.ray;

    // 1. Active extracellular golden Lipid Nutrient Droplets
    let bestNut = null;
    let bestNutDist = forClick ? 0.56 : 0.40;
    for (const orb of this.nutrients) {
      if (orb.userData.state !== "active") continue;
      const d = ray.distanceToPoint(orb.position);
      if (d < bestNutDist) {
        bestNutDist = d;
        bestNut = orb;
      }
    }
    if (bestNut) return { kind: "nutrient", orb: bestNut, point: bestNut.position.clone() };

    // 2. Nucleus
    if (this.nucleusGroup.visible && this.nucleusGroup.scale.x > 0.15) {
      const nucR = 0.76 * this.nucleusGroup.scale.x;
      if (ray.distanceToPoint(this.nucleusGroup.position) < nucR) {
        return { kind: "nucleus", point: new THREE.Vector3(0, 0, 0.25) };
      }
    }

    // 3. Organelles (Mitochondria, Chloroplasts, Golgi, Vacuoles/Vesicles)
    let bestOrg = null;
    let bestOrgDist = Infinity;
    const orgList = [...this.mitoMeshes, ...this.chloroMeshes, ...this.organelleMeshes];
    for (const o of orgList) {
      const pickR = ((o.userData.colRadius || 0.36) + 0.08) * (o.userData.curScale || 1);
      const d = ray.distanceToPoint(o.position);
      if (d < pickR && d < bestOrgDist) {
        bestOrgDist = d;
        bestOrg = o;
      }
    }
    if (bestOrg) {
      return { kind: bestOrg.userData.bioKind || "vesicle", point: bestOrg.position.clone() };
    }

    // 4. Daughter Blastomeres
    for (const dc of this.daughterMeshes) {
      const dcR = (dc.userData.curScale || 0.5) * 0.96;
      if (ray.distanceToPoint(dc.position) < dcR) {
        return { kind: "daughter", point: dc.position.clone() };
      }
    }

    // 5. Spinning B-DNA Double Helices & RNA Strands
    let bestMol = null;
    let bestMolDist = Infinity;
    const dnaPickR = forClick ? 0.36 : 0.30;
    for (let i = 0; i < this.dnaMesh.count; i++) {
      const d = ray.distanceToPoint(this.dnaData[i].pos);
      if (d < dnaPickR && d < bestMolDist) {
        bestMolDist = d;
        bestMol = { kind: "dna", point: this.dnaData[i].pos.clone() };
      }
    }
    const rnaPickR = forClick ? 0.32 : 0.26;
    for (let i = 0; i < this.rnaMesh.count; i++) {
      const d = ray.distanceToPoint(this.rnaData[i].pos);
      if (d < rnaPickR && d < bestMolDist) {
        bestMolDist = d;
        bestMol = { kind: "rna", point: this.rnaData[i].pos.clone() };
      }
    }
    if (bestMol) return bestMol;

    // 6. Rough ER
    if (this.erGroup.visible && this.erGroup.scale.x > 0.15) {
      const erHits = this.raycaster.intersectObject(this.erGroup, true);
      if (erHits.length > 0) return { kind: "er", point: erHits[0].point.clone() };
    }

    // 7. Outer Phospholipid Bilayer (fallback ONLY when no internal organelle/molecule was hit!)
    if (this.membraneGroup.visible) {
      const memHits = this.raycaster.intersectObject(this.memOuterMesh, false);
      if (memHits.length > 0) return { kind: "membrane", point: memHits[0].point.clone() };
    }

    return null;
  }

  handleQuickTap(clientX = window.innerWidth * 0.5, clientY = window.innerHeight * 0.5) {
    const cur = readBioState();
    this.state = cur;

    const hit = this.pickBiologicalTarget(true);

    // 1. Clicked a golden Lipid Nutrient Droplet -> absorb +1 RNA (strictly respecting storage cap!)
    if (hit && hit.kind === "nutrient" && hit.orb) {
      this.closeBioPopover();
      if (cur.rna >= cur.rnaMax) {
        this.triggerStorageFullBounce(hit.point);
        return;
      }
      const rnaBtn = document.querySelector("#evolution-rna:not(.cna) a.button, #evolution-rna:not(.cna) button");
      if (rnaBtn && this.consumePhysicalNutrient(hit.orb, hit.point)) {
        this._fromTap = true;
        rnaBtn.click();
        this._fromTap = false;
        this.state = readBioState();
        this.syncWorld(false);
        this.updateLayoutMode();
      }
      return;
    }

    // 2. Clicked ANY organelle, RNA, DNA, Daughter Cell, or Membrane -> open Biological Details Popover!
    if (hit && hit.kind) {
      this.showBioPopover(hit.kind, clientX, clientY);
      if (hit.point) {
        this.spawnShockwave(hit.point, 0x3b4639, 0.55, 0.34);
      }
      return;
    }

    // 3. Clicking empty slide closes open Inspector Popover
    if (this.inspectedKind) {
      this.closeBioPopover();
    }
  }

  /* ==========================================================================
     REAL-TIME O(N) SPATIAL-HASH SOFT-BODY CELLULAR PHYSICS (ZERO MOUSE WAKE!)
     ========================================================================== */
  stepMolecularPhysics(dt) {
    const s = this.state;
    const nRna = this.rnaMesh.count;
    const nDna = this.dnaMesh.count;
    const hasMem = s.membranes > 0;
    const cellR = hasMem ? Math.max(1.4, this.cellRadius) : 1.48;
    const boundRx = cellR * (hasMem ? 0.86 : 0.90) * 1.04;
    const boundRy = cellR * (hasMem ? 0.86 : 0.84) * 0.95;
    const boundRz = hasMem ? cellR * 0.42 : 0.42;

    const colliders = [];
    if (this.nucleusGroup.visible && this.nucleusGroup.scale.x > 0.1) {
      colliders.push({ x: 0, y: 0, r: 0.82 * this.nucleusGroup.scale.x });
    }
    if (this.erGroup.visible && this.erGroup.scale.x > 0.1) {
      colliders.push({ x: 0, y: 0, r: 1.28 * this.erGroup.scale.x });
    }

    const allOrgs = [...this.organelleMeshes, ...this.mitoMeshes, ...this.chloroMeshes];
    const minOrgR = s.eukaryotic > 0 ? 1.50 : s.nucleus > 0 ? 1.12 : 0.45;
    const maxOrgR = Math.max(minOrgR + 0.3, cellR * 0.77);
    for (let i = 0; i < allOrgs.length; i++) {
      const o = allOrgs[i];
      const u = o.userData;
      const targetS = u.baseScale !== undefined ? u.baseScale : o.userData.bioKind === "chloro" ? 0.95 : 1.0;
      u.curScale = lerp(u.curScale, targetS, clamp(dt * 5, 0, 1));
      o.scale.setScalar(u.curScale);

      const rCur = Math.hypot(o.position.x, o.position.y) || 0.001;
      const desiredR = clamp(cellR * u.orbitFrac, minOrgR, maxOrgR);
      const nx = o.position.x / rCur;
      const ny = o.position.y / rCur;
      u.vel.x += (-ny * u.orbitDir * 0.30 + nx * (desiredR - rCur) * 1.5) * dt;
      u.vel.y += (nx * u.orbitDir * 0.30 + ny * (desiredR - rCur) * 1.5) * dt;

      for (let j = i + 1; j < allOrgs.length; j++) {
        const o2 = allOrgs[j];
        const dx = o.position.x - o2.position.x;
        const dy = o.position.y - o2.position.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minSep = (u.colRadius + o2.userData.colRadius) * 1.12;
        if (dist < minSep) {
          const push = (minSep - dist) * 4.5 * dt;
          const px = (dx / dist) * push;
          const py = (dy / dist) * push;
          u.vel.x += px;
          u.vel.y += py;
          o2.userData.vel.x -= px;
          o2.userData.vel.y -= py;
        }
      }

      const damp = Math.exp(-2.8 * dt);
      u.vel.multiplyScalar(damp);
      o.position.x += u.vel.x * dt;
      o.position.y += u.vel.y * dt;
      o.position.z = u.zOff + Math.sin(this.t * 1.1 + i * 1.7) * 0.06;

      const ex = o.position.x / (boundRx * 0.88);
      const ey = o.position.y / (boundRy * 0.88);
      const emag = Math.hypot(ex, ey);
      if (emag > 1) {
        o.position.x /= emag;
        o.position.y /= emag;
      }

      const ang = Math.atan2(o.position.y, o.position.x);
      if (o.userData.bioKind === "mito") {
        o.rotation.z = ang + Math.PI * 0.5;
        o.rotation.y = Math.sin(this.t * 0.9 + i) * 0.25;
      } else if (o.userData.bioKind === "chloro") {
        o.rotation.z = ang + 0.6;
      } else {
        o.rotation.z = ang * 0.7;
        o.rotation.x = Math.sin(this.t * 0.8 + i) * 0.20;
      }

      colliders.push({ x: o.position.x, y: o.position.y, r: u.colRadius * u.curScale });
    }

    const bodies = [];
    for (let i = 0; i < nRna; i++) {
      const r = this.rnaData[i];
      r.scale = lerp(r.scale, r.targetScale, clamp(dt * 6, 0, 1));
      bodies.push(r);
    }
    for (let i = 0; i < nDna; i++) {
      const d = this.dnaData[i];
      const desired = s.nucleus > 0 ? d.targetScale * 0.78 : d.targetScale;
      d.scale = lerp(d.scale, desired, clamp(dt * 5.2, 0, 1));
      bodies.push(d);
    }

    const subSteps = 2;
    const subDt = dt / subSteps;
    const drag = Math.exp(-2.2 * subDt);
    const cellSize = 0.65;
    const grid = this.spatialGrid;

    for (let step = 0; step < subSteps; step++) {
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const r = Math.hypot(b.pos.x, b.pos.y) + 0.001;
        const swirl = (b.kind === "rna" ? 0.20 : -0.14) * clamp(r / cellR, 0.2, 1.0);
        const brownX = Math.sin(this.t * 2.1 + b.phase + b.pos.y * 1.9) * 0.30;
        const brownY = Math.cos(this.t * 1.9 + b.phase * 1.3 + b.pos.x * 1.9) * 0.30;
        b.vel.x += ((-b.pos.y / r) * swirl + brownX) * subDt;
        b.vel.y += ((b.pos.x / r) * swirl + brownY) * subDt;

        if (!hasMem) {
          b.vel.x -= b.pos.x * 0.45 * subDt;
          b.vel.y -= b.pos.y * 0.45 * subDt;
        }
        const targetZ = Math.sin(this.t * 0.8 + b.phase) * boundRz * 0.62;
        b.vel.z += (targetZ - b.pos.z) * 2.4 * subDt;

        b.vel.multiplyScalar(drag);
        b.vel.clampLength(0, 4.4);
        b.pos.addScaledVector(b.vel, subDt);
      }

      grid.clear();
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const cx = Math.floor(b.pos.x / cellSize);
        const cy = Math.floor(b.pos.y / cellSize);
        const key = (cx + 512) * 1024 + (cy + 512);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(i);
      }

      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        const cx = Math.floor(a.pos.x / cellSize);
        const cy = Math.floor(a.pos.y / cellSize);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const bucket = grid.get((cx + ox + 512) * 1024 + (cy + oy + 512));
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j <= i) continue;
              const b = bodies[j];
              const dx = b.pos.x - a.pos.x;
              const dy = b.pos.y - a.pos.y;
              const dz = (b.pos.z - a.pos.z) * 0.45;
              const minDist = a.radius + b.radius;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 > 0.00001 && d2 < minDist * minDist) {
                const dist = Math.sqrt(d2);
                const overlap = minDist - dist;
                const nx = dx / dist;
                const ny = dy / dist;
                const nz = dz / dist;

                const invA = 1 / a.mass;
                const invB = 1 / b.mass;
                const invSum = invA + invB;

                const sep = overlap * 0.56;
                a.pos.x -= nx * sep * (invA / invSum);
                a.pos.y -= ny * sep * (invA / invSum);
                b.pos.x += nx * sep * (invB / invSum);
                b.pos.y += ny * sep * (invB / invSum);

                const rvx = b.vel.x - a.vel.x;
                const rvy = b.vel.y - a.vel.y;
                const rvz = b.vel.z - a.vel.z;
                const velAlongN = rvx * nx + rvy * ny + rvz * nz;
                if (velAlongN < 0) {
                  const jImp = (-(1 + 0.68) * velAlongN) / invSum;
                  a.vel.x -= jImp * invA * nx;
                  a.vel.y -= jImp * invA * ny;
                  b.vel.x += jImp * invB * nx;
                  b.vel.y += jImp * invB * ny;
                  const spinKick = clamp(Math.abs(velAlongN) * 0.4, 0, 1.4);
                  a.vrot.z += (nx * rvy - ny * rvx) * spinKick;
                  b.vrot.z -= (nx * rvy - ny * rvx) * spinKick;
                }
                this.physicsCollisionCount++;
              }
            }
          }
        }
      }

      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        for (let c = 0; c < colliders.length; c++) {
          const col = colliders[c];
          const dx = b.pos.x - col.x;
          const dy = b.pos.y - col.y;
          const minDist = col.r + b.radius * 0.85;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.00001 && d2 < minDist * minDist) {
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const ny = dy / d;
            const push = minDist - d;
            b.pos.x += nx * push * 0.82;
            b.pos.y += ny * push * 0.82;
            const vn = b.vel.x * nx + b.vel.y * ny;
            if (vn < 0) {
              b.vel.x -= 1.55 * vn * nx;
              b.vel.y -= 1.55 * vn * ny;
            }
          }
        }
        // Keep molecules softly contained inside the Stage-1 coacervate droplet OR elastic plasma membrane!
        {
          const rx = boundRx - b.radius * 0.45;
          const ry = boundRy - b.radius * 0.45;
          const ex = b.pos.x / rx;
          const ey = b.pos.y / ry;
          const emag = Math.hypot(ex, ey);
          if (emag > 1.0) {
            const nx = ex / emag;
            const ny = ey / emag;
            b.pos.x = nx * rx * 0.995;
            b.pos.y = ny * ry * 0.995;
            const vn = b.vel.x * nx + b.vel.y * ny;
            if (vn > 0) {
              b.vel.x -= (hasMem ? 1.55 : 1.25) * vn * nx;
              b.vel.y -= (hasMem ? 1.55 : 1.25) * vn * ny;
            }
          }
          if (Math.abs(b.pos.z) > boundRz) {
            b.pos.z = Math.sign(b.pos.z) * boundRz;
            b.vel.z *= -0.5;
          }
        }
      }
    }

    for (let i = 0; i < nRna; i++) {
      const r = this.rnaData[i];
      r.rot.x += r.vrot.x * dt;
      r.rot.y += r.vrot.y * dt;
      r.rot.z += r.vrot.z * dt;
      r.vrot.z = lerp(r.vrot.z, Math.sign(r.vrot.z || 1) * 0.42, dt * 1.5);

      this.dummy.position.copy(r.pos);
      this.dummy.rotation.copy(r.rot);
      const wiggle = 1 + Math.sin(this.t * 3.8 + r.phase) * 0.07;
      this.dummy.scale.set(r.scale * wiggle, r.scale / wiggle, r.scale);
      this.dummy.updateMatrix();
      this.rnaMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rnaMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < nDna; i++) {
      const d = this.dnaData[i];
      d.rot.x += d.vrot.x * dt;
      d.rot.z += d.vrot.z * dt;
      this.dummy.position.copy(d.pos);
      this.dummy.rotation.copy(d.rot);
      this.dummy.scale.setScalar(d.scale);
      this.dummy.updateMatrix();
      this.dnaMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dnaMesh.instanceMatrix.needsUpdate = true;
  }

  /* Update Finite Golden Lipid Droplets Physics & Replenishment */
  stepNutrients(dt) {
    const avail = this.getAvailableNutrientCount();
    if (avail < this.MAX_VENT_POOL) {
      this.ventTimer += dt;
      if (this.ventTimer >= this.VENT_INTERVAL) {
        this.ventTimer -= this.VENT_INTERVAL;
        this.eruptHydrothermalVent(this.VENT_BATCH);
      }
    } else {
      this.ventTimer = 0;
    }

    const minOuterR = (this.state.membranes > 0 ? Math.max(1.8, this.cellRadius) : 1.72) + 0.72;
    const maxOuterR = this.state.membranes > 0 ? Math.max(5.2, minOuterR + 2.1) : 4.0;
    const activeList = [];

    for (const orb of this.nutrients) {
      const u = orb.userData;
      if (u.state === "dormant") {
        orb.visible = false;
        continue;
      }

      if (u.state === "capturing") {
        u.captureT += dt / 0.36;
        if (u.captureT >= 0.58 && !u.impactFired) {
          u.impactFired = true;
          this.ripplePos.copy(u.entryDir);
          this.rippleAmp = 1.25;
          this.rippleTime = 0;
          this.pulseShock = Math.min(1, this.pulseShock + 0.25);
          this.spawnShockwave(u.membranePoint, 0x3b483a, 0.75, 0.36);
          this.spawnSparkBurst(u.membranePoint, 5, 0x8f7c3c, 1.15);
        }
        if (u.captureT >= 1.0) {
          u.state = "dormant";
          orb.visible = false;
        } else {
          const ease = u.captureT * u.captureT * (3 - 2 * u.captureT);
          orb.position.lerpVectors(u.captureStart, u.captureTarget, ease);
          const stretch = 1 + Math.sin(u.captureT * Math.PI) * 0.65;
          const shrink = 1 - u.captureT * 0.55;
          const dir = u.captureTarget.clone().sub(u.captureStart);
          orb.rotation.z = Math.atan2(dir.y, dir.x);
          orb.scale.set(u.baseScale * stretch * shrink, u.baseScale * (shrink / Math.sqrt(stretch)), u.baseScale * shrink);
        }
        continue;
      }

      orb.visible = true;
      u.curScale = lerp(u.curScale, u.baseScale, clamp(dt * 4.5, 0, 1));
      orb.scale.setScalar(u.curScale);
      orb.rotation.z = 0;

      const r = Math.hypot(orb.position.x / 1.26, orb.position.y / 0.84) + 0.001;
      const nx = orb.position.x / (r * 1.26);
      const ny = orb.position.y / (r * 0.84);
      u.vel.x += (-ny * 0.18 + Math.sin(this.t * 0.85 + u.phase) * 0.24) * dt;
      u.vel.y += (nx * 0.18 + Math.cos(this.t * 0.78 + u.phase) * 0.22) * dt;
      if (r > maxOuterR) {
        u.vel.x -= nx * (r - maxOuterR) * 1.35 * dt;
        u.vel.y -= ny * (r - maxOuterR) * 1.35 * dt;
      }
      const cellDist = Math.hypot(orb.position.x, orb.position.y);
      if (cellDist < minOuterR && cellDist > 0.01) {
        const push = (minOuterR - cellDist) * 4.0 * dt;
        u.vel.x += (orb.position.x / cellDist) * push;
        u.vel.y += (orb.position.y / cellDist) * push;
      }
      u.vel.z += (Math.sin(this.t * 0.7 + u.phase) * 0.25 - orb.position.z) * 1.8 * dt;
      u.vel.multiplyScalar(Math.exp(-1.55 * dt));
      orb.position.addScaledVector(u.vel, dt);
      activeList.push(orb);
    }

    for (let i = 0; i < activeList.length; i++) {
      const a = activeList[i];
      for (let j = i + 1; j < activeList.length; j++) {
        const b = activeList[j];
        const dx = b.position.x - a.position.x;
        const dy = b.position.y - a.position.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.001 && d < 0.62) {
          const push = (0.62 - d) * 0.35;
          const nx = dx / d;
          const ny = dy / d;
          a.position.x -= nx * push;
          a.position.y -= ny * push;
          b.position.x += nx * push;
          b.position.y += ny * push;
        }
      }
    }
  }

  resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight - 40);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.bloomPipeline.resize(w, h, dpr);
  }

  update(dt) {
    this.t += dt;

    if (this.statusTimer > 0) {
      this.statusTimer = Math.max(0, this.statusTimer - dt);
      if (this.statusTimer === 0) this.statusMessage = null;
    }

    this._pollAcc = (this._pollAcc || 0) + dt;
    if (this._pollAcc >= 0.14) {
      this._pollAcc = 0;
      const next = readBioState();
      if (next.membranes > this.state.membranes) this.triggerMembraneExpand();
      if (next.organelles > this.state.organelles) this.triggerOrganelleBuild(0x526b48);
      if (next.nucleus > this.state.nucleus) this.triggerOrganelleBuild(0x7c6838);
      if (next.eukaryotic > this.state.eukaryotic) this.triggerOrganelleBuild(0x4b6450);
      if (next.mitochondria > this.state.mitochondria) this.triggerOrganelleBuild(0x885c34);
      if (next.organelles > 0 && next.rna > this.state.rna && next.rna <= next.rnaMax && Math.random() < 0.72) {
        if (!this.consumePhysicalNutrient()) {
          const ang = Math.random() * Math.PI * 2;
          const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
          this.ripplePos.copy(dir);
          this.rippleAmp = 0.70;
          this.rippleTime = 0;
        }
      }
      if (next.nucleus > 0 && next.dna > this.state.dna && this.fusionAnims.length === 0) {
        this.triggerNucleusExport();
      }
      this.state = next;
      this.syncWorld(false);
      this.updateLayoutMode();
    }

    const s = this.state;

    this.camZoom = lerp(this.camZoom, this.targetZoom, clamp(dt * 8.5, 0, 1));
    this.panX = lerp(this.panX, this.targetPanX, clamp(dt * 9.5, 0, 1));
    this.panY = lerp(this.panY, this.targetPanY, clamp(dt * 9.5, 0, 1));
    this.tiltX = lerp(this.tiltX, this.targetTiltX, clamp(dt * 8.5, 0, 1));
    this.tiltY = lerp(this.tiltY, this.targetTiltY, clamp(dt * 8.5, 0, 1));

    const compact = window.innerHeight < 700;
    const baseDist =
      (s.evoTier >= 4 ? 17.6 : s.evoTier >= 2 ? 15.6 : s.membranes > 0 ? 12.8 : 9.8) * (compact ? 1.12 : 1.0);
    const camDist = baseDist / this.camZoom;
    const effTiltX = this.tiltX + Math.sin(this.t * 0.25) * 0.012;
    const effTiltY = this.tiltY + Math.cos(this.t * 0.21) * 0.012;
    const targetX = this.panX;
    const targetY = this.panY + 0.04;

    // True full-world 3D mechanical stage pan & tilt
    this.camera.position.set(
      targetX + Math.sin(effTiltY) * Math.cos(effTiltX) * camDist,
      targetY - Math.sin(effTiltX) * camDist,
      Math.cos(effTiltY) * Math.cos(effTiltX) * camDist
    );
    this.camera.lookAt(targetX, targetY, 0);
    this.worldGroup.position.set(0, 0, 0);
    this.worldGroup.rotation.set(0, 0, 0);

    const targetR = s.membranes > 0 ? clamp(1.85 + Math.log2(s.membranes + 1) * 0.52, 1.85, 3.45) : 0;
    const accel = (targetR - this.cellRadius) * 26 - this.cellRadiusVel * 7.4;
    this.cellRadiusVel += accel * dt;
    this.cellRadius = Math.max(0, this.cellRadius + this.cellRadiusVel * dt);

    this.pulseShock = Math.max(0, this.pulseShock - dt * 1.5);
    this.membraneFlash = Math.max(0, this.membraneFlash - dt * 1.4);
    this.warnFlash = Math.max(0, this.warnFlash - dt * 1.9);
    this.rippleAmp = Math.max(0, this.rippleAmp - dt * 1.5);
    this.rippleTime += dt;

    this.slideMat.uniforms.uTime.value = this.t;
    this.bokehField.material.uniforms.uTime.value = this.t;
    this.bridgeMat.uniforms.uTime.value = this.t;
    this.nutMat.uniforms.uTime.value = this.t;

    const updateMemUniforms = (mat) => {
      mat.uniforms.uTime.value = this.t;
      mat.uniforms.uPulse.value = this.pulseShock;
      if (mat.uniforms.uFlash) mat.uniforms.uFlash.value = this.membraneFlash;
      if (mat.uniforms.uWarnFlash) mat.uniforms.uWarnFlash.value = this.warnFlash;
      mat.uniforms.uRipplePos.value.copy(this.ripplePos);
      mat.uniforms.uRippleAmp.value = this.rippleAmp;
      mat.uniforms.uRippleTime.value = this.rippleTime;
    };
    updateMemUniforms(this.memOuterMat);
    updateMemUniforms(this.memInnerMat);
    updateMemUniforms(this.coacPhotoMat);

    if (this.membraneGroup.visible) {
      const r = Math.max(0.1, this.cellRadius);
      this.membraneGroup.scale.setScalar(r);
      this.membraneGroup.rotation.z = Math.sin(this.t * 0.20) * 0.06;

      this.cellSlideShadow.scale.set(r * 1.06, r * 0.98, 1);
      this.cellSlideShadow.position.set(r * 0.14, -r * 0.14, -1.5);

      const breathe = Math.sin(this.t * 1.1) * 0.014 + this.pulseShock * 0.04;
      for (let i = 0; i < this.noduleMesh.count; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / this.noduleMesh.count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + this.t * 0.03;
        const nx = Math.sin(phi) * Math.cos(theta);
        const ny = Math.sin(phi) * Math.sin(theta);
        const nz = Math.cos(phi);
        const seat = 0.88 + (Math.sin(nx * 2.4 + this.t * 0.9) * 0.035 + breathe) * 0.7;
        this.dummy.position.set(nx * 0.96 * seat, ny * 0.88 * seat, nz * 0.54 * seat);
        this.dummy.scale.setScalar((0.68 + hash1(i * 4.9) * 0.45) / Math.max(1.2, r * 0.65));
        this.dummy.updateMatrix();
        this.noduleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.noduleMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate Stage-1 Prebiotic Coacervate Photo-Specimen & subtle thermal Brownian micro-granules
    if (this.coacervateGroup.visible) {
      const prog = clamp((s.rna + s.dna * 2) / 18, 0.0, 1.0);
      const coacScale = 0.96 + prog * 0.14;
      this.coacervateGroup.scale.setScalar(coacScale);
      for (let i = 0; i < this.coacGranuleCount; i++) {
        const a = hash1(i * 5.7) * Math.PI * 2 + this.t * (0.04 + (i % 3) * 0.015);
        const rr = 0.12 + Math.sqrt(hash1(i * 9.1)) * 1.08;
        const jx = Math.sin(this.t * 8.2 + i * 3.1) * 0.022;
        const jy = Math.cos(this.t * 7.4 + i * 2.7) * 0.022;
        this.dummy.position.set(Math.cos(a) * rr * 1.06 + jx, Math.sin(a) * rr * 0.86 + jy, 0.04 + (hash1(i * 13.3) - 0.5) * 0.14);
        this.dummy.scale.setScalar(0.55 + hash1(i * 4.1) * 0.72);
        this.dummy.updateMatrix();
        this.micelleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.micelleMesh.instanceMatrix.needsUpdate = true;
    }

    // Nucleus & Rough ER
    const wantNuc = s.nucleus > 0 && s.membranes > 0;
    this.nucleusGroup.visible = wantNuc || this.nucleusGroup.scale.x > 0.02;
    const nucTarget = wantNuc ? 0.96 + Math.min(s.nucleus - 1, 6) * 0.04 : 0.001;
    this.nucleusGroup.scale.setScalar(lerp(this.nucleusGroup.scale.x, nucTarget, clamp(dt * 5, 0, 1)));
    if (this.nucleusGroup.visible) {
      this.nucleusGroup.rotation.y += 0.08 * dt;
      this.nucleusGroup.rotation.z = Math.sin(this.t * 0.35) * 0.08;
      this.nucleusGroup.userData.nucleolus.scale.setScalar(1 + Math.sin(this.t * 1.8) * 0.035);
    }

    const wantER = s.eukaryotic > 0 && s.membranes > 0;
    this.erGroup.visible = wantER || this.erGroup.scale.x > 0.02;
    const erTarget = wantER ? 0.96 + Math.min(s.eukaryotic - 1, 5) * 0.04 : 0.001;
    this.erGroup.scale.setScalar(lerp(this.erGroup.scale.x, erTarget, clamp(dt * 4.5, 0, 1)));
    if (this.erGroup.visible) this.erGroup.rotation.z += 0.04 * dt;

    this.stepMolecularPhysics(dt);
    this.stepNutrients(dt);

    if (this.ciliaMesh.visible) {
      const r = this.cellRadius;
      for (let i = 0; i < 108; i++) {
        const a = (i / 108) * Math.PI * 2;
        const wave = Math.sin(a * 5 - this.t * 4.2) * 0.28;
        this.dummy.position.set(Math.cos(a) * r * 1.01, Math.sin(a) * r * 0.93, Math.sin(i * 1.9) * 0.20 * r);
        this.dummy.rotation.set(0, 0, a - Math.PI * 0.5 + wave);
        this.dummy.scale.setScalar(r * 0.35);
        this.dummy.updateMatrix();
        this.ciliaMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.ciliaMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.chitinGroup.visible) {
      this.chitinGroup.scale.setScalar(this.cellRadius);
      this.chitinGroup.rotation.z = Math.sin(this.t * 0.2) * 0.05;
    }

    for (let i = 0; i < this.daughterMeshes.length; i++) {
      const dc = this.daughterMeshes[i];
      const br = this.bridgeMeshes[i];
      dc.userData.curScale = lerp(dc.userData.curScale, dc.userData.size * Math.max(1.3, this.cellRadius * 0.44), clamp(dt * 3.5, 0, 1));
      dc.userData.angle = dc.userData.baseAngle + Math.sin(this.t * 0.30 + i * 1.4) * 0.08;
      const dist = this.cellRadius * (s.evoTier >= 4 ? 1.32 + (i % 2) * 0.08 : 1.44);
      dc.position.set(Math.cos(dc.userData.angle) * dist * 1.08, Math.sin(dc.userData.angle) * dist * 0.90, Math.sin(this.t * 0.6 + i) * 0.18);
      dc.scale.setScalar(dc.userData.curScale);
      dc.userData.memMat.uniforms.uTime.value = this.t + i;
      if (dc.userData.cytoMat) dc.userData.cytoMat.uniforms.uTime.value = this.t + i;

      const dir = dc.position.clone().normalize();
      const pStart = dir.clone().multiplyScalar(this.cellRadius * 0.90);
      const pEnd = dc.position.clone().addScaledVector(dir, -dc.userData.curScale * 0.82);
      const span = pStart.distanceTo(pEnd);
      br.visible = span > 0.08;
      if (br.visible) {
        br.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
        br.scale.set(span * 1.15, 1.0, 1.0);
        br.rotation.set(0, 0, Math.atan2(dir.y, dir.x));
      }
    }

    for (const ring of this.ventRings) {
      if (ring.userData.pulse > 0) {
        ring.userData.pulse = Math.max(0, ring.userData.pulse - dt * 1.1);
        const p = 1 - ring.userData.pulse;
        ring.material.uniforms.uProgress.value = p;
        ring.material.uniforms.uOpacity.value = Math.sin(p * Math.PI) * 0.34;
      } else {
        ring.material.uniforms.uOpacity.value = 0;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.t += dt / sw.dur;
      if (sw.t >= 1) {
        this.shockwaveGroup.remove(sw.mesh);
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - sw.t, 2.4);
        sw.mat.uniforms.uProgress.value = ease;
        sw.mat.uniforms.uOpacity.value = (1 - sw.t) * (1 - sw.t) * 0.62;
      }
    }

    let sparkIdx = 0;
    const writeSpark = (pos, size, color) => {
      if (sparkIdx >= this.MAX_SPARKS) return;
      this.dummy.position.copy(pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(size);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(sparkIdx, this.dummy.matrix);
      this.sparkMesh.setColorAt(sparkIdx, color);
      sparkIdx++;
    };

    const goldCol = new THREE.Color(0x967532);
    const sageCol = new THREE.Color(0x4b7042);
    for (let i = this.fusionAnims.length - 1; i >= 0; i--) {
      const f = this.fusionAnims[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        this.spawnSparkBurst(f.center, 8, 0x8f7432, 1.35);
        this.spawnShockwave(f.center, 0x6b5c2c, 1.05, 0.44);
        this.fusionAnims.splice(i, 1);
      } else {
        const u = f.t * f.t * (3 - 2 * f.t);
        const spin = f.t * Math.PI * 3.0;
        const spiralR = (1 - u) * 0.32;
        const posA = f.pA.clone().lerp(f.center, u);
        posA.x += Math.cos(spin) * spiralR;
        posA.y += Math.sin(spin) * spiralR;
        const posB = f.pB.clone().lerp(f.center, u);
        posB.x -= Math.cos(spin) * spiralR;
        posB.y -= Math.sin(spin) * spiralR;
        writeSpark(posA, 1.25, sageCol);
        writeSpark(posB, 1.25, goldCol);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.pos.addScaledVector(sp.vel, dt);
      sp.vel.multiplyScalar(Math.pow(0.16, dt));
      writeSpark(sp.pos, sp.size * clamp(sp.life / sp.maxLife, 0, 1), sp.color);
    }
    this.sparkMesh.count = sparkIdx;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    this._rayAcc = (this._rayAcc || 0) + dt;
    if (this._rayAcc >= 0.08 && this.pointerInside && !this.dragMode) {
      this._rayAcc = 0;
      const picked = this.pickBiologicalTarget(false);
      const found = picked ? picked.kind : null;
      if (found !== this.hoveredBioKind) {
        this.hoveredBioKind = found;
        this.canvas.classList.toggle("is-inspectable", Boolean(found));
        this.updateLayoutMode();
      }
    }
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (this.shell.style.display !== "none") {
      this.update(dt);
      this.bloomPipeline.render(this.scene, this.camera, this.t);
    }
    this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
  }
}

const boot3D = () => {
  const tryMount = () => {
    const mainCol = document.getElementById("mainColumn");
    if (!mainCol || document.getElementById("owa-ooze-stage")) {
      if (!mainCol) setTimeout(tryMount, 80);
      return;
    }
    window.__owaOoze3D = new OozeMicroscope3D();
  };
  tryMount();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot3D, { once: true });
} else {
  boot3D();
}
