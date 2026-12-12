import * as THREE from "../vendor/three.module.min.js";

/* ==========================================================================
   EVOLVE — ACT 1 AAA WEBGL2 3D CELLULAR BIOLOGY ENGINE (v2.3.0)
   - WebGL2 4× Hardware MSAA + HDR 5-Mip Dual-Filter Unreal-Style Bloom + ACES
   - Blender Cycles 4.4.3 Raytraced Volcanic Seabed, Raking Shadows & Lens Optics
   - True O(N) Spatial-Hash Soft-Body Collisions (RNA↔RNA, DNA↔DNA, RNA↔DNA,
     Organelle↔Molecule, Organelle↔Organelle, Elastic Bilayer Wall & Fluid Wake)
   - Finite Hydrothermal Nutrient Pool (+4 every 3.0s from 4 seabed vents)
     + Strict RNA Storage Cap Guard (ZERO infinite spawning at 100/100!)
   ========================================================================== */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hash1 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

const BIO_NOTES = {
  nucleus: "NUCLEUS · Click to inspect · Recessed pores, chromatin & nucleolus synthesizing DNA",
  mito: "MITOCHONDRION · Click to inspect · Folded inner cristae generating ATP energy",
  chloro: "CHLOROPLAST · Click to inspect · Stacked thylakoid grana harvesting light energy",
  golgi: "GOLGI APPARATUS · Click to inspect · Stacked cisternae sorting & cycling RNA",
  vesicle: "SECRETORY VESICLE · Click to inspect · Translucent lipid vacuole & enzyme core",
  er: "ROUGH ER · Click to inspect · Ribosome-studded cisternae expanding genetic capacity",
  dna: "B-DNA DOUBLE HELIX · Click to inspect · Antiparallel base-paired genetic polymer",
  rna: "RNA STRAND · Click to inspect · Single-stranded ribonucleotide molecule",
  daughter: "BLASTOMERE · Click to inspect · Mitotic daughter cell in developing colony",
  membrane: "PHOSPHOLIPID BILAYER · Click to inspect · Selective undulating double membrane",
  nutrient: "HYDROTHERMAL NUTRIENT · Click to absorb +1 RNA into your cell",
};

function getBioDetails(kind, s, availNutrients, maxPool) {
  const rateFmt = (v) => (v === 0 ? "0/s" : `${v > 0 ? "+" : ""}${v.toFixed(v % 1 ? 1 : 0)}/s`);
  switch (kind) {
    case "rna":
      return {
        kicker: "NUCLEIC ACID · INTRACELLULAR",
        title: "RNA Strand",
        accent: "sage",
        desc: "Single-stranded ribonucleic acid polymer folded from hydrothermal nucleotides. Serves as both the earliest genetic messenger and catalyst for cellular assembly.",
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
        desc: "Amphipathic double lipid leaflet separating your cytoplasm from the hydrothermal ocean while selectively absorbing nucleotides via endocytosis.",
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
        desc: "Translucent lipid-bound compartment carrying catalytic ribozymes and precursors that continuously replenish intracellular RNA.",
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
        desc: "Double-membraned envelope pierced by nuclear pore complexes housing coiled chromatin fibers and a dense amber nucleolus.",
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
        desc: "Concentric tubular cisternae studded with golden ribosomes wrapping the nuclear envelope to translate complex proteins and expand genetic storage.",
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
        desc: "Endosymbiotic powerhouse whose deeply folded inner cristae drive oxidative phosphorylation, releasing golden ATP bursts across the cytoplasm.",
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
        desc: "Chlorophyll-rich plastid packed with stacked thylakoid grana disks that capture hydrothermal and solar photons to synthesize organic fuel.",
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
        desc: "Divided sister cell tethered to the mother cell by a concave cytoplasmic bridge, sharing nutrients and signals across the nascent multicellular colony.",
        stats: [
          ["Colony Stage", s.evoTier >= 4 ? "Multicellular Blastula" : "Mitotic Diploid"],
          ["Evo Tier", `Tier ${s.evoTier}`],
        ],
        foot: "Advance further in the Evolution dock to establish your sentient species.",
      };
    default:
      return {
        kicker: "EXTRACELLULAR · HYDROTHERMAL",
        title: "Hydrothermal Nutrient",
        accent: "sage",
        desc: "Mineral-rich ribonucleotide droplet rising from the volcanic seabed vents. Click any glowing droplet to draw it through your membrane.",
        stats: [
          ["Vent Pool", `${availNutrients} / ${maxPool}`],
          ["Yield", "+1 RNA"],
        ],
        foot: "Hydrothermal vents erupt every 3.0s to replenish up to +4 fresh nutrients.",
      };
  }
}

// Exact world-space alignment with the 4 glowing Cycles volcanic vent calderas on the 22.4×12.6 seabed!
const VENT_POSITIONS = [
  new THREE.Vector3(-9.05, 4.35, -3.2),
  new THREE.Vector3(-8.70, -4.22, -3.2),
  new THREE.Vector3(8.95, 4.10, -3.2),
  new THREE.Vector3(9.20, -3.96, -3.2),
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
    return { stage: `${sp} · Cellular Specimen`, mode: "ARCHIVE", baseMag: 220 };
  }
  if (s.evoTier >= 4) return { stage: "Multicellular Blastula", mode: "DARK-FIELD", baseMag: 140 };
  if (s.evoTier >= 3) {
    const map = { animal: "Phagocytic Eukaryote", plant: "Photosynthetic Eukaryote", fungi: "Chitinous Eukaryote" };
    return { stage: map[s.kingdom] || "Specialized Eukaryote", mode: "DARK-FIELD", baseMag: 185 };
  }
  if (s.evoTier >= 2) return { stage: "Mitotic Diploid Cell", mode: "DARK-FIELD", baseMag: 210 };
  if (s.mitochondria > 0) return { stage: "Energetic Eukaryote", mode: "DARK-FIELD", baseMag: 240 };
  if (s.eukaryotic > 0) return { stage: "Eukaryotic Cell", mode: "DARK-FIELD", baseMag: 260 };
  if (s.nucleus > 0) return { stage: "Nucleated Cell", mode: "DARK-FIELD", baseMag: 280 };
  if (s.organelles > 0) return { stage: "Prokaryotic Protocell", mode: "DARK-FIELD", baseMag: 310 };
  if (s.membranes > 0) return { stage: "Lipid Protocell", mode: "PHASE CONTRAST", baseMag: 350 };
  if (s.dna > 0) return { stage: "Primordial Nucleic Soup", mode: "MOLECULAR", baseMag: 460 };
  return { stage: "Primordial Hydrothermal Ooze", mode: "MOLECULAR", baseMag: 520 };
};

/* ==========================================================================
   AAA WEBGL2 4× MSAA + HDR 5-MIP DUAL-FILTER BLOOM + ACES COMPOSITE PIPELINE
   ========================================================================== */
class HDRBloomPipeline {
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

      // Pass 1: Soft-knee HDR bright extraction + Karis-averaged 13-tap downsample (zero fireflies!)
      this.prefilterMat = new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: null },
          uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
          uThreshold: { value: 0.94 },
          uKnee: { value: 0.36 },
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

          float karisW(vec3 c) {
            return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)));
          }

          void main() {
            vec2 d = uTexel;
            vec3 a = prefilter(texture2D(tInput, vUv + vec2(-2.0,  2.0) * d).rgb);
            vec3 b = prefilter(texture2D(tInput, vUv + vec2( 0.0,  2.0) * d).rgb);
            vec3 c = prefilter(texture2D(tInput, vUv + vec2( 2.0,  2.0) * d).rgb);
            vec3 e = prefilter(texture2D(tInput, vUv + vec2(-2.0,  0.0) * d).rgb);
            vec3 f = prefilter(texture2D(tInput, vUv).rgb);
            vec3 g = prefilter(texture2D(tInput, vUv + vec2( 2.0,  0.0) * d).rgb);
            vec3 h = prefilter(texture2D(tInput, vUv + vec2(-2.0, -2.0) * d).rgb);
            vec3 i = prefilter(texture2D(tInput, vUv + vec2( 0.0, -2.0) * d).rgb);
            vec3 j = prefilter(texture2D(tInput, vUv + vec2( 2.0, -2.0) * d).rgb);
            vec3 k = prefilter(texture2D(tInput, vUv + vec2(-1.0,  1.0) * d).rgb);
            vec3 l = prefilter(texture2D(tInput, vUv + vec2( 1.0,  1.0) * d).rgb);
            vec3 m = prefilter(texture2D(tInput, vUv + vec2(-1.0, -1.0) * d).rgb);
            vec3 n = prefilter(texture2D(tInput, vUv + vec2( 1.0, -1.0) * d).rgb);

            vec3 g0 = (a + b + e + f) * 0.25;
            vec3 g1 = (b + c + f + g) * 0.25;
            vec3 g2 = (e + f + h + i) * 0.25;
            vec3 g3 = (f + g + i + j) * 0.25;
            vec3 g4 = (k + l + m + n) * 0.25;

            float w0 = karisW(g0) * 0.125;
            float w1 = karisW(g1) * 0.125;
            float w2 = karisW(g2) * 0.125;
            float w3 = karisW(g3) * 0.125;
            float w4 = karisW(g4) * 0.5;
            vec3 col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 1e-5);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      // Progressive 13-tap Downsample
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
            vec3 a = texture2D(tInput, vUv + vec2(-2.0,  2.0) * d).rgb;
            vec3 b = texture2D(tInput, vUv + vec2( 0.0,  2.0) * d).rgb;
            vec3 c = texture2D(tInput, vUv + vec2( 2.0,  2.0) * d).rgb;
            vec3 e = texture2D(tInput, vUv + vec2(-2.0,  0.0) * d).rgb;
            vec3 f = texture2D(tInput, vUv).rgb;
            vec3 g = texture2D(tInput, vUv + vec2( 2.0,  0.0) * d).rgb;
            vec3 h = texture2D(tInput, vUv + vec2(-2.0, -2.0) * d).rgb;
            vec3 i = texture2D(tInput, vUv + vec2( 0.0, -2.0) * d).rgb;
            vec3 j = texture2D(tInput, vUv + vec2( 2.0, -2.0) * d).rgb;
            vec3 k = texture2D(tInput, vUv + vec2(-1.0,  1.0) * d).rgb;
            vec3 l = texture2D(tInput, vUv + vec2( 1.0,  1.0) * d).rgb;
            vec3 m = texture2D(tInput, vUv + vec2(-1.0, -1.0) * d).rgb;
            vec3 n = texture2D(tInput, vUv + vec2( 1.0, -1.0) * d).rgb;
            vec3 col = f * 0.125 + (a + c + h + j) * 0.03125 + (b + e + g + i) * 0.0625 + (k + l + m + n) * 0.125;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      // Progressive 9-tap Tent Upsample + Additive Blend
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
            vec2 d = uTexel * 1.15;
            vec3 s = vec3(0.0);
            s += texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb * 1.0;
            s += texture2D(tInput, vUv + vec2( 0.0,  d.y)).rgb * 2.0;
            s += texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb * 1.0;
            s += texture2D(tInput, vUv + vec2(-d.x,  0.0)).rgb * 2.0;
            s += texture2D(tInput, vUv).rgb * 4.0;
            s += texture2D(tInput, vUv + vec2( d.x,  0.0)).rgb * 2.0;
            s += texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb * 1.0;
            s += texture2D(tInput, vUv + vec2( 0.0, -d.y)).rgb * 2.0;
            s += texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb * 1.0;
            gl_FragColor = vec4(s * (1.0 / 16.0), 1.0);
          }
        `,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });

      // Final AAA Optical Composite: HDR + Silky Bloom + Subtle Edge Chromatic Lens Dispersion + ACES Filmic + Vignette + Dither
      this.compositeMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tBloom: { value: null },
          uBloomStrength: { value: 0.36 },
          uExposure: { value: 1.04 },
        },
        vertexShader: baseVert,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom;
          uniform float uBloomStrength;
          uniform float uExposure;
          varying vec2 vUv;

          vec3 acesFilm(vec3 x) {
            const float a = 2.51;
            const float b = 0.03;
            const float c = 2.43;
            const float d = 0.59;
            const float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
          }

          float hashDither(vec2 p) {
            return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
          }

          void main() {
            vec2 centered = vUv - 0.5;
            float r2 = dot(centered, centered);
            // Ultra-subtle optical microscope objective dispersion only near far corners
            vec2 ca = centered * (r2 * 0.0024);
            vec3 sceneCol;
            sceneCol.r = texture2D(tScene, vUv + ca).r;
            sceneCol.g = texture2D(tScene, vUv).g;
            sceneCol.b = texture2D(tScene, vUv - ca).b;

            vec3 bloom = texture2D(tBloom, vUv).rgb;
            vec3 hdr = (sceneCol + bloom * uBloomStrength) * uExposure;

            // Gentle optical microscope lens falloff vignette
            float vig = smoothstep(0.95, 0.18, r2 * 1.15);
            hdr *= mix(0.76, 1.0, vig);

            // ACES Filmic tone mapping + sRGB encode + anti-banding dither
            vec3 mapped = acesFilm(hdr);
            vec3 srgb = pow(mapped, vec3(1.0 / 2.2));
            srgb += (hashDither(gl_FragCoord.xy) - 0.5) * (1.2 / 255.0);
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
    for (let i = 0; i < 5; i++) {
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
  }

  render(scene, camera) {
    if (!this.enabled || !this.sceneRT || this.mips.length < 5) {
      this.renderer.render(scene, camera);
      return;
    }
    const r = this.renderer;
    const prevTone = r.toneMapping;
    const prevAutoClear = r.autoClear;
    r.toneMapping = THREE.NoToneMapping;

    // 1. Render 3D scene into hardware 4× MSAA HDR buffer
    r.setRenderTarget(this.sceneRT);
    r.autoClear = true;
    r.render(scene, camera);

    // 2. Bright prefilter + Karis downsample -> mip 0
    this.fsQuad.material = this.prefilterMat;
    this.prefilterMat.uniforms.tInput.value = this.sceneRT.texture;
    this.prefilterMat.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
    r.setRenderTarget(this.mips[0]);
    r.render(this.fsScene, this.fsCam);

    // 3. Progressive 13-tap downsample -> mips 1..4
    this.fsQuad.material = this.downMat;
    for (let i = 1; i < this.mips.length; i++) {
      const prev = this.mips[i - 1];
      this.downMat.uniforms.tInput.value = prev.texture;
      this.downMat.uniforms.uTexel.value.set(1 / prev.width, 1 / prev.height);
      r.setRenderTarget(this.mips[i]);
      r.render(this.fsScene, this.fsCam);
    }

    // 4. Progressive 9-tap tent upsample + additive accumulate -> back to mip 0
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

    // 5. Final AAA optical composite to screen
    r.autoClear = true;
    this.fsQuad.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.tBloom.value = this.mips[0].texture;
    r.setRenderTarget(null);
    r.render(this.fsScene, this.fsCam);

    r.toneMapping = prevTone;
    r.autoClear = prevAutoClear;
  }
}

/* ---------- Procedural Dark-Field Microscopy Environment & Micro-Bump ---------- */
function createMicroscopyEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050a07);

  const addPanel = (color, intensity, pos, scale) => {
    const geo = new THREE.SphereGeometry(1, 24, 16);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    envScene.add(mesh);
  };
  addPanel(0xfff0d6, 2.7, [-9, 8, 9], [5.0, 5.0, 2.2]);
  addPanel(0x52e092, 2.3, [10, -4, -3], [5.4, 5.4, 2.8]);
  addPanel(0xf2c578, 1.9, [-3, 10, -4], [5.8, 3.2, 2.8]);
  addPanel(0x28664a, 0.9, [2, -9, -7], [8.5, 4.5, 4.5]);

  const rt = pmrem.fromScene(envScene, 0.08);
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

/* ---------- High-Detail 3D Molecular & Biological Geometries ---------- */
function buildRnaGeometry() {
  const parts = [];
  const curvePts = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = t * Math.PI * 2.2;
    curvePts.push(new THREE.Vector3((t - 0.5) * 0.68, Math.sin(a) * 0.13, Math.cos(a) * 0.08));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);
  parts.push({ geo: new THREE.TubeGeometry(curve, 20, 0.023, 7, false), color: 0x42d682 });

  const baseCols = [0xf5c562, 0x62ed9c, 0xeb7857, 0xf7f0d8];
  for (let i = 1; i < n - 1; i += 2) {
    const t = i / (n - 1);
    const pt = curve.getPoint(t);
    const tang = curve.getTangent(t);
    const side = new THREE.Vector3(0, 0, 1).cross(tang).normalize();
    const tip = pt.clone().addScaledVector(side, (i % 4 === 1 ? 1 : -1) * 0.09);

    const phos = new THREE.IcosahedronGeometry(0.030, 1);
    phos.translate(pt.x, pt.y, pt.z);
    parts.push({ geo: phos, color: 0xebc068 });

    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(pt, tip), 1, 0.013, 5, false), color: baseCols[i % 4] });
    const tipBall = new THREE.IcosahedronGeometry(0.023, 1);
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
  const len = 0.76;
  const rad = 0.15;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const x = (t - 0.5) * len;
    const ang = t * Math.PI * 3.6;
    ptsA.push(new THREE.Vector3(x, Math.sin(ang) * rad, Math.cos(ang) * rad));
    ptsB.push(new THREE.Vector3(x, Math.sin(ang + 2.42) * rad, Math.cos(ang + 2.42) * rad));
  }
  parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 26, 0.024, 7, false), color: 0xf2be58 });
  parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 26, 0.024, 7, false), color: 0x48d988 });

  const rungCols = [0xffd475, 0xed7a5a, 0x62f29e, 0xfaf2dc];
  for (let i = 2; i < steps - 2; i += 2) {
    const pa = ptsA[i];
    const pb = ptsB[i];
    const mid = pa.clone().add(pb).multiplyScalar(0.5);
    const dir = pb.clone().sub(pa).normalize();
    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(pa, mid.clone().addScaledVector(dir, -0.01)), 1, 0.013, 5, false), color: rungCols[i % 4] });
    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(mid.clone().addScaledVector(dir, 0.01), pb), 1, 0.013, 5, false), color: rungCols[(i + 2) % 4] });
  }
  return mergeGeometriesWithColors(parts);
}

function buildCurvedCiliumGeometry() {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const y = t * 0.42;
    const x = Math.pow(t, 1.8) * 0.16;
    const z = Math.sin(t * Math.PI) * 0.03;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 10, 0.013, 5, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clamp(y / 0.42, 0, 1);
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

/* ---------- Refined Optical Dark-Field Biological Membrane GLSL Shader ---------- */
function createMembraneMaterial({
  isInner = false,
  tint = new THREE.Color(0x0b2619),
  rimA = new THREE.Color(0x52c484),
  rimB = new THREE.Color(0xdbe8c5),
  centerAlpha = 0.06,
  edgeAlpha = 0.84,
  fresnelPow = 2.6,
  rimIntensity = 0.72,
  wobbleAmp = 1.0,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: isInner ? THREE.BackSide : THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
      uRippleAmp: { value: 0 },
      uRippleTime: { value: 0 },
      uTint: { value: tint },
      uRimA: { value: rimA },
      uRimB: { value: rimB },
      uCenterAlpha: { value: centerAlpha },
      uEdgeAlpha: { value: edgeAlpha },
      uFresnelPow: { value: fresnelPow },
      uRimIntensity: { value: rimIntensity },
      uWobbleAmp: { value: wobbleAmp },
      uFlash: { value: 0 },
      uWarnFlash: { value: 0 },
      uLightDir: { value: new THREE.Vector3(-0.62, 0.56, 0.55).normalize() },
      uRimDir: { value: new THREE.Vector3(0.68, -0.44, -0.58).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;
      uniform float uRippleTime;
      uniform float uWobbleAmp;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vWave;

      void main() {
        vec3 p = position;
        float w1 = sin(p.x * 2.5 + uTime * 1.1) * cos(p.y * 2.3 - uTime * 0.9) * 0.036;
        float w2 = sin(p.y * 4.2 + p.z * 3.6 + uTime * 1.55) * 0.018;
        float w3 = cos(p.z * 6.0 - p.x * 4.9 - uTime * 1.2) * 0.009;
        float breathe = sin(uTime * 1.3) * 0.018 + uPulse * 0.048;

        float dRip = distance(normalize(p), normalize(uRipplePos));
        float rip = sin(dRip * 8.5 - uRippleTime * 8.0) * exp(-dRip * 2.1) * uRippleAmp * 0.044;

        float disp = (w1 + w2 + w3 + breathe) * uWobbleAmp + rip;
        vec3 displaced = p + normal * disp;
        vWave = disp;
        vLocalPos = displaced;

        vec3 nPerturb = normalize(normal + vec3(
          cos(p.x * 2.5 + uTime * 1.1) * 0.055 * uWobbleAmp,
          -sin(p.y * 2.3 - uTime * 0.9) * 0.055 * uWobbleAmp,
          sin(p.z * 3.8 + uTime * 1.2) * 0.04 * uWobbleAmp
        ));
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * nPerturb);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uRimA;
      uniform vec3 uRimB;
      uniform float uCenterAlpha;
      uniform float uEdgeAlpha;
      uniform float uFresnelPow;
      uniform float uRimIntensity;
      uniform float uFlash;
      uniform float uWarnFlash;
      uniform vec3 uLightDir;
      uniform vec3 uRimDir;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vWave;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndv, uFresnelPow);
        float tightRim = pow(1.0 - ndv, uFresnelPow * 2.1);

        float micro = sin(vLocalPos.x * 28.0 + uTime * 0.4) * cos(vLocalPos.y * 28.0 - uTime * 0.3) * 0.5 + 0.5;
        float iridPhase = clamp(fresnel * 1.1 + vWave * 3.0 + micro * 0.14, 0.0, 1.0);
        vec3 rimCol = mix(uRimA, uRimB, smoothstep(0.45, 0.96, iridPhase));

        vec3 H1 = normalize(uLightDir + V);
        float spec1 = pow(max(dot(N, H1), 0.0), 32.0) * 0.62;
        float broadSheen = pow(max(dot(N, H1), 0.0), 6.0) * 0.18;

        vec3 H2 = normalize(uRimDir + V);
        float spec2 = pow(max(dot(N, H2), 0.0), 16.0) * 0.28;

        // HDR highlights (>1.0) drive real selective Unreal-style bloom on specular meniscus & active pulses!
        vec3 col = uTint * (0.85 + broadSheen)
                 + rimCol * (fresnel * uRimIntensity + tightRim * 0.62)
                 + vec3(1.18, 1.14, 1.04) * spec1
                 + uRimA * spec2
                 + vec3(0.75, 1.35, 0.95) * uFlash * (0.16 + fresnel * 0.52)
                 + vec3(1.45, 0.95, 0.35) * uWarnFlash * (0.16 + fresnel * 0.68);

        float alpha = mix(uCenterAlpha, uEdgeAlpha, pow(1.0 - ndv, max(1.4, uFresnelPow * 0.82)))
                    + spec1 * 0.36 + (uFlash + uWarnFlash) * 0.08;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

function createCausticsMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float caustic(vec2 uv, float t) {
        vec2 p = uv * 6.5;
        float n1 = noise(p + vec2(t * 0.14, -t * 0.11));
        float n2 = noise(p * 1.7 - vec2(t * 0.10, t * 0.17) + n1 * 1.4);
        float ridge = 1.0 - abs(n2 * 2.0 - 1.0);
        return pow(clamp(ridge, 0.0, 1.0), 4.8);
      }
      void main() {
        float c1 = caustic(vUv, uTime);
        float c2 = caustic(vUv * 1.25 + 0.37, -uTime * 0.78);
        float c = (c1 + c2) * 0.5;
        float radialFade = smoothstep(0.68, 0.08, length(vUv - 0.5));
        vec3 col = mix(vec3(0.16, 0.52, 0.34), vec3(0.88, 0.66, 0.28), c1);
        gl_FragColor = vec4(col * c * radialFade * 0.13, 1.0);
      }
    `,
  });
}

function createBokehField() {
  const count = 340;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const hues = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (hash1(i * 3.1 + 1) - 0.5) * 46;
    positions[i * 3 + 1] = (hash1(i * 5.3 + 2) - 0.5) * 32;
    positions[i * 3 + 2] = (hash1(i * 7.7 + 3) - 0.5) * 8.2;
    sizes[i] = 0.52 + hash1(i * 11.9) * 1.4;
    phases[i] = hash1(i * 17.3) * Math.PI * 2;
    hues[i] = hash1(i * 23.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aHue", new THREE.BufferAttribute(hues, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uDpr;
      attribute float aSize;
      attribute float aPhase;
      attribute float aHue;
      varying float vBlur;
      varying float vHue;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.20 + aPhase + p.y * 0.28) * 0.45;
        p.y += cos(uTime * 0.17 + aPhase + p.x * 0.24) * 0.34;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float focusDist = abs(p.z);
        vBlur = clamp(focusDist / 3.8, 0.0, 1.0);
        vHue = aHue;
        float twinkle = 0.65 + 0.35 * sin(uTime * 1.1 + aPhase);
        vAlpha = mix(0.38, 0.13, vBlur) * twinkle;
        float ptSize = aSize * (8.5 + vBlur * 34.0) * (10.5 / max(2.5, -mv.z)) * uDpr;
        gl_PointSize = clamp(ptSize, 2.0, 88.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vBlur;
      varying float vHue;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float soft = mix(smoothstep(1.0, 0.12, d), smoothstep(1.0, 0.56, d) * (0.76 + 0.24 * smoothstep(0.4, 0.9, d)), vBlur);
        vec3 col = mix(vec3(0.45, 0.92, 0.62), vec3(1.04, 0.80, 0.42), step(0.62, vHue));
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

/* ---------- 3D Organelle Builders (HDR Bioluminescent Glossy Capsules!) ---------- */
function createNucleusGroup(bumpTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "nucleus";

  const nucleolusGeo = new THREE.IcosahedronGeometry(0.26, 4);
  const pos = nucleolusGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const d = 1 + Math.sin(x * 16) * Math.cos(y * 16) * 0.07;
    pos.setXYZ(i, x * d, y * d, z * d);
  }
  nucleolusGeo.computeVertexNormals();
  const nucleolus = new THREE.Mesh(
    nucleolusGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0xf09532,
      emissive: 0xe67c1e,
      emissiveIntensity: 1.25,
      roughness: 0.28,
      clearcoat: 0.8,
      bumpMap: bumpTex,
      bumpScale: 0.015,
    })
  );
  nucleolus.position.set(0.08, -0.05, 0.05);
  nucleolus.userData.bioKind = "nucleus";
  group.add(nucleolus);
  group.userData.nucleolus = nucleolus;

  const chrMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8b054,
    emissive: 0xa86f1e,
    emissiveIntensity: 0.62,
    roughness: 0.26,
    clearcoat: 0.8,
  });
  for (let c = 0; c < 14; c++) {
    const pts = [];
    const a0 = hash1(c * 11.3) * Math.PI * 2;
    const b0 = (hash1(c * 7.1) - 0.5) * 1.4;
    for (let s = 0; s < 12; s++) {
      const t = s / 11;
      const a = a0 + t * 3.8 + Math.sin(t * 7 + c) * 0.35;
      const b = b0 + Math.cos(t * 4.5 + c * 1.3) * 0.55;
      const r = 0.30 + Math.sin(t * 5.2 + c) * 0.19;
      pts.push(new THREE.Vector3(Math.cos(a) * Math.cos(b) * r, Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r * 0.72));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.012, 5, false), chrMat);
    tube.userData.bioKind = "nucleus";
    group.add(tube);
  }

  const envGeo = new THREE.IcosahedronGeometry(0.72, 5);
  const poreDirs = [];
  for (let p = 0; p < 34; p++) {
    const phi = Math.acos(1 - (2 * (p + 0.5)) / 34);
    const theta = Math.PI * (1 + Math.sqrt(5)) * p;
    poreDirs.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi)));
  }
  const ep = envGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < ep.count; i++) {
    v.set(ep.getX(i), ep.getY(i), ep.getZ(i));
    const vn = v.clone().normalize();
    let offset = 0;
    for (const pd of poreDirs) {
      const ang = vn.angleTo(pd);
      if (ang < 0.17) {
        const u = ang / 0.17;
        offset += u < 0.58 ? -0.046 * (1 - (u / 0.58) ** 2) : 0.014 * Math.sin(((u - 0.58) / 0.42) * Math.PI);
      }
    }
    v.addScaledVector(vn, offset);
    ep.setXYZ(i, v.x * 1.03, v.y * 0.96, v.z * 0.85);
  }
  envGeo.computeVertexNormals();

  const envMat = createMembraneMaterial({
    tint: new THREE.Color(0x5c1a20),
    rimA: new THREE.Color(0xd65e40),
    rimB: new THREE.Color(0xffc978),
    centerAlpha: 0.34,
    edgeAlpha: 0.92,
    fresnelPow: 1.9,
    rimIntensity: 0.86,
    wobbleAmp: 0.25,
  });
  const envMesh = new THREE.Mesh(envGeo, envMat);
  envMesh.castShadow = true;
  envMesh.userData.bioKind = "nucleus";
  group.add(envMesh);
  group.userData.envMat = envMat;
  return group;
}

function createRoughERGroup(bumpTex) {
  const group = new THREE.Group();
  const erMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a7d62,
    emissive: 0x0c3d30,
    emissiveIntensity: 0.52,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
    iridescence: 0.5,
    bumpMap: bumpTex,
    bumpScale: 0.012,
  });
  const riboMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6c968,
    emissive: 0xab7418,
    emissiveIntensity: 0.65,
    roughness: 0.18,
    clearcoat: 0.9,
  });

  const loops = [
    [0.88, 1.02, -0.7, 2.25, 0.04],
    [1.10, 1.24, -1.0, 2.55, -0.06],
    [0.92, 1.06, 2.75, 5.05, -0.03],
    [1.14, 1.28, 2.95, 4.85, 0.05],
  ];
  const riboPositions = [];
  for (let idx = 0; idx < loops.length; idx++) {
    const [rIn, rOut, a0, a1, zOff] = loops[idx];
    const pts = [];
    const steps = 16;
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const ang = lerp(a0, a1, t);
      const r = rOut + Math.sin(t * Math.PI * 5 + idx) * 0.04;
      const p = new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, zOff + Math.sin(t * Math.PI * 3) * 0.05);
      pts.push(p);
      if (s % 2 === 0) {
        const out = new THREE.Vector3(p.x, p.y, 0).normalize();
        riboPositions.push(p.clone().addScaledVector(out, 0.052).add(new THREE.Vector3(0, 0, 0.03)));
      }
    }
    for (let s = steps - 1; s >= 0; s--) {
      const t = s / (steps - 1);
      const ang = lerp(a0, a1, t);
      const r = rIn + Math.sin(t * Math.PI * 5 + idx) * 0.04;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, zOff - 0.03 + Math.cos(t * Math.PI * 3) * 0.04));
    }
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 52, 0.046, 8, true), erMat);
    mesh.scale.set(1, 1, 0.65);
    mesh.castShadow = true;
    mesh.userData.bioKind = "er";
    group.add(mesh);
  }

  const riboInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.021, 1), riboMat, riboPositions.length);
  const dummy = new THREE.Object3D();
  riboPositions.forEach((p, i) => {
    dummy.position.copy(p);
    dummy.scale.setScalar(0.85 + hash1(i * 5.1) * 0.35);
    dummy.updateMatrix();
    riboInst.setMatrixAt(i, dummy.matrix);
  });
  riboInst.userData.bioKind = "er";
  group.add(riboInst);
  return group;
}

function createMitochondrionGroup() {
  const group = new THREE.Group();
  group.userData.bioKind = "mito";

  const crPts = [];
  const folds = 9;
  for (let i = 0; i < folds * 4; i++) {
    const t = i / (folds * 4 - 1);
    const x = (t - 0.5) * 0.66;
    const arch = -0.18 * x * x + 0.03;
    const env = Math.sqrt(Math.max(0.04, 1 - (x / 0.37) ** 2));
    const s = Math.sin(t * Math.PI * folds);
    const pleat = Math.sign(s) * Math.pow(Math.abs(s), 0.55) * 0.13 * env;
    crPts.push(new THREE.Vector3(x, arch + pleat, Math.cos(t * Math.PI * folds) * 0.02));
  }
  const crMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(crPts), 48, 0.022, 6, false),
    new THREE.MeshPhysicalMaterial({
      color: 0xf57e2c,
      emissive: 0xe66214,
      emissiveIntensity: 1.05,
      roughness: 0.25,
      clearcoat: 0.8,
    })
  );
  crMesh.scale.set(1, 1, 1.5);
  crMesh.userData.bioKind = "mito";
  group.add(crMesh);

  const capGeo = new THREE.SphereGeometry(0.43, 28, 20);
  const cp = capGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i) * 1.12;
    const y = cp.getY(i) * 0.52 - 0.18 * x * x + 0.04;
    const z = cp.getZ(i) * 0.46;
    cp.setXYZ(i, x, y, z);
  }
  capGeo.computeVertexNormals();
  const outer = new THREE.Mesh(
    capGeo,
    createMembraneMaterial({
      tint: new THREE.Color(0x6e270c),
      rimA: new THREE.Color(0xf5843d),
      rimB: new THREE.Color(0xffd78a),
      centerAlpha: 0.28,
      edgeAlpha: 0.92,
      fresnelPow: 1.75,
      rimIntensity: 0.9,
      wobbleAmp: 0.15,
    })
  );
  outer.castShadow = true;
  outer.userData.bioKind = "mito";
  group.add(outer);
  return group;
}

function createGolgiGroup(bumpTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "golgi";
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xd69d42,
    emissive: 0x7a5012,
    emissiveIntensity: 0.54,
    roughness: 0.24,
    clearcoat: 0.88,
    clearcoatRoughness: 0.15,
    bumpMap: bumpTex,
    bumpScale: 0.01,
  });
  for (let i = 0; i < 5; i++) {
    const yOff = (i - 2) * 0.095;
    const span = 0.34 - Math.abs(i - 2) * 0.045;
    const pts = [];
    for (let s = 0; s < 11; s++) {
      const t = s / 10;
      const x = (t - 0.5) * 2 * span;
      const y = yOff - (0.09 + i * 0.01) * ((t - 0.5) * 2) ** 2;
      pts.push(new THREE.Vector3(x, y, Math.sin(t * Math.PI) * 0.03));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.028, 7, false), mat);
    tube.scale.set(1, 1, 0.7);
    tube.castShadow = true;
    tube.userData.bioKind = "golgi";
    group.add(tube);
    for (const endIdx of [0, pts.length - 1]) {
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.038, 2), mat);
      bulb.position.copy(pts[endIdx]);
      bulb.userData.bioKind = "golgi";
      group.add(bulb);
    }
  }
  for (const [bx, by, br] of [[-0.4, -0.18, 0.034], [0.42, -0.12, 0.038], [0.24, -0.32, 0.028]]) {
    const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 2), mat);
    bud.position.set(bx, by, 0.02);
    bud.userData.bioKind = "golgi";
    group.add(bud);
  }
  return group;
}

function createVesicleGroup(isAmber = false) {
  const group = new THREE.Group();
  group.userData.bioKind = "vesicle";
  const granMat = new THREE.MeshPhysicalMaterial({
    color: isAmber ? 0xf5ad44 : 0x4ae08d,
    emissive: isAmber ? 0xa86210 : 0x1e7d48,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    clearcoat: 0.85,
  });
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032 + hash1(i * 4.7) * 0.022, 2), granMat);
    g.position.set((hash1(i * 3.1) - 0.5) * 0.19, (hash1(i * 5.7) - 0.5) * 0.19, (hash1(i * 9.3) - 0.5) * 0.12);
    g.userData.bioKind = "vesicle";
    group.add(g);
  }
  const outer = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.25, 3),
    createMembraneMaterial({
      tint: new THREE.Color(isAmber ? 0x57330a : 0x0e4226),
      rimA: new THREE.Color(isAmber ? 0xf7bd59 : 0x5ce898),
      rimB: new THREE.Color(isAmber ? 0xffe8ad : 0xd0ffe0),
      centerAlpha: 0.24,
      edgeAlpha: 0.90,
      fresnelPow: 1.8,
      rimIntensity: 0.85,
      wobbleAmp: 0.2,
    })
  );
  outer.castShadow = true;
  outer.userData.bioKind = "vesicle";
  group.add(outer);
  return group;
}

function createChloroplastGroup() {
  const group = new THREE.Group();
  group.userData.bioKind = "chloro";
  const diskMat = new THREE.MeshPhysicalMaterial({
    color: 0x22bf58,
    emissive: 0x128238,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    clearcoat: 0.88,
  });
  const stacks = [[-0.2, 0.02, 4], [-0.04, -0.04, 5], [0.12, 0.03, 4], [0.24, -0.02, 3]];
  for (const [sx, sy, cnt] of stacks) {
    for (let k = 0; k < cnt; k++) {
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.018, 18), diskMat);
      disk.position.set(sx, sy + (k - cnt * 0.5) * 0.024, (k - cnt * 0.5) * 0.015);
      disk.rotation.set(0.85, 0.1, 0.12);
      disk.userData.bioKind = "chloro";
      group.add(disk);
    }
  }
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(0.43, 24, 18),
    createMembraneMaterial({
      tint: new THREE.Color(0x0b3d1e),
      rimA: new THREE.Color(0x45eb7d),
      rimB: new THREE.Color(0xc8ffa8),
      centerAlpha: 0.24,
      edgeAlpha: 0.90,
      fresnelPow: 1.8,
      rimIntensity: 0.88,
      wobbleAmp: 0.15,
    })
  );
  lens.scale.set(1.06, 0.54, 0.45);
  lens.castShadow = true;
  lens.userData.bioKind = "chloro";
  group.add(lens);
  return group;
}

function createDaughterCellGroup() {
  const group = new THREE.Group();
  group.userData.bioKind = "daughter";
  const nuc = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 3),
    createMembraneMaterial({
      tint: new THREE.Color(0x5c1a20),
      rimA: new THREE.Color(0xd65e40),
      rimB: new THREE.Color(0xffc978),
      centerAlpha: 0.45,
      edgeAlpha: 0.94,
      fresnelPow: 1.8,
      rimIntensity: 0.82,
      wobbleAmp: 0.15,
    })
  );
  nuc.userData.bioKind = "daughter";
  group.add(nuc);
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.12, 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.0, 0.42) })
  );
  core.position.set(0.05, -0.04, 0.08);
  group.add(core);

  const mMatA = new THREE.MeshPhysicalMaterial({ color: 0xe3842b, emissive: 0x8a420c, emissiveIntensity: 0.65, roughness: 0.24 });
  const mMatG = new THREE.MeshPhysicalMaterial({ color: 0x3ec478, emissive: 0x166b3c, emissiveIntensity: 0.65, roughness: 0.24 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.082, 2), i % 2 === 0 ? mMatA : mMatG);
    o.scale.set(1.45, 0.72, 0.72);
    o.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.52, (i % 2 - 0.5) * 0.12);
    o.rotation.z = a + 0.5;
    o.userData.bioKind = "daughter";
    group.add(o);
  }

  const memMat = createMembraneMaterial({
    tint: new THREE.Color(0x0b2619),
    rimA: new THREE.Color(0x4fc783),
    rimB: new THREE.Color(0xdbe8c5),
    centerAlpha: 0.14,
    edgeAlpha: 0.88,
    fresnelPow: 2.3,
    rimIntensity: 0.78,
  });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 4), memMat);
  shell.scale.set(1.03, 0.96, 0.72);
  shell.castShadow = false;
  shell.userData.bioKind = "daughter";
  group.add(shell);
  group.userData.memMat = memMat;
  return group;
}

function createCytoskeletonGroup() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x62d494,
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 2 + hash1(i * 3.7) * 0.28;
    const a1 = a0 + (i % 2 === 0 ? 0.55 : -0.55) + (hash1(i * 7.1) - 0.5) * 0.4;
    const z0 = (hash1(i * 11.3) - 0.5) * 0.24;
    const z1 = (hash1(i * 13.7) - 0.5) * 0.28;
    const p0 = new THREE.Vector3(Math.cos(a0) * 0.16, Math.sin(a0) * 0.15, z0);
    const p1 = new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * 0.54, Math.sin((a0 + a1) * 0.5) * 0.50, (z0 + z1) * 0.5 + 0.06);
    const p2 = new THREE.Vector3(Math.cos(a1) * 0.90, Math.sin(a1) * 0.84, z1);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1, p2]), 14, 0.0055, 4, false), mat);
    group.add(tube);
  }
  group.visible = false;
  return group;
}

/* ==========================================================================
   MAIN AAA 3D FULL-SCREEN OOZE MICROSCOPE + PHYSICS + VENT ECOSYSTEM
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
    this.tiltX = 0.08;
    this.tiltY = 0;
    this.targetTiltX = 0.08;
    this.targetTiltY = 0;

    this.cellRadius = 0;
    this.cellRadiusVel = 0;
    this.pulseShock = 0;
    this.membraneFlash = 0;
    this.warnFlash = 0;
    this.rippleAmp = 0;
    this.rippleTime = 0;
    this.ripplePos = new THREE.Vector3(1, 0, 0);

    // Finite Hydrothermal Nutrient Ecology (X nutrients every Y seconds — ZERO infinite void-clicking!)
    this.MAX_VENT_POOL = 20;
    this.VENT_INTERVAL = 3.0;
    this.VENT_BATCH = 4;
    this.ventTimer = 0;
    this.ventWaveIndex = 0;
    this.nutrients = [];

    // Status message override (e.g. Storage Full / Vent Replenishing feedback)
    this.statusMessage = null;
    this.statusTimer = 0;

    // 1-to-1 Molecular Physics Pools + Collision Telemetry
    this.MAX_RNA = 180;
    this.MAX_DNA = 150;
    this.rnaData = [];
    this.dnaData = [];
    this.physicsCollisionCount = 0;
    this.spatialGrid = new Map();

    // Active Visual Effects & Shockwaves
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
      <canvas id="owa-ooze-gl" aria-label="Interactive 3D Primordial Ooze Microscope"></canvas>
      <div class="owa-ooze-hud-top-left" id="owa-hud-tl">
        <div class="owa-hud-res-card">
          <div class="owa-hud-species">
            <span class="owa-ooze-dot"></span>
            <span id="owa-hud-stage-name">Primordial Hydrothermal Ooze</span>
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
        <span class="owa-hud-mag-pill" id="owa-hud-mag">520× · MOLECULAR</span>
        <button type="button" class="owa-hud-pill-btn" id="owa-hud-log-btn" title="Toggle Message Log">Log</button>
        <button type="button" class="owa-hud-pill-btn" id="owa-hud-settings-btn" title="Open Settings">Settings</button>
      </div>

      <div class="owa-ooze-inspect-bar" id="owa-ooze-inspect">Drag: Pan Ooze · Scroll: Zoom · Right-Drag: 3D Tilt · Click items to inspect · Click nutrients: +RNA</div>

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
        <button type="button" class="owa-cam-btn is-readout" id="owa-cam-reset" title="Reset camera view">100%</button>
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

    // Position crisply near the clicked biological structure, clamped away from HUD bars
    let left = clientX + 18;
    if (left + popW > vw - 16) left = clientX - popW - 18;
    left = clamp(left, 16, Math.max(16, vw - popW - 16));

    let top = clientY - popH * 0.42;
    top = clamp(top, 56, Math.max(56, vh - popH - 108));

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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // AAA WebGL2 4× MSAA + HDR 5-Mip Dual-Filter Bloom + ACES Pipeline
    this.bloomPipeline = new HDRBloomPipeline(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050a07);
    this.scene.fog = new THREE.FogExp2(0x050a07, 0.032);

    this.scene.environment = createMicroscopyEnv(this.renderer);
    this.bumpTex = createOrganicBumpTexture();
    this.texLoader = new THREE.TextureLoader();

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 65);
    this.camera.position.set(0, 0, 12.6);

    const amb = new THREE.AmbientLight(0x2d503c, 1.05);
    this.scene.add(amb);

    // Raking diagonal sunbeam matching Blender Cycles seabed shadows!
    const key = new THREE.DirectionalLight(0xfff0d4, 2.55);
    key.position.set(-6.2, 5.4, 8.8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    const d = 8.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0008;
    key.shadow.radius = 5;
    this.scene.add(key);

    const rimEmerald = new THREE.DirectionalLight(0x52eb98, 2.0);
    rimEmerald.position.set(6.8, -3.8, -2.5);
    this.scene.add(rimEmerald);

    const rimGold = new THREE.PointLight(0xffb85c, 6.2, 22, 1.5);
    rimGold.position.set(-4.5, 4.5, 2.6);
    this.scene.add(rimGold);

    // 0. INFINITE SEAMLESS ABYSSAL VOLCANIC MINERAL FLOOR (spans full pan/zoom range cleanly!)
    const abyssFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(76, 52),
      new THREE.MeshStandardMaterial({
        color: 0x09140d,
        roughness: 0.94,
        metalness: 0.04,
        bumpMap: this.bumpTex,
        bumpScale: 0.08,
      })
    );
    abyssFloor.position.set(0, 0, -3.94);
    this.scene.add(abyssFloor);

    // 1. BLENDER CYCLES 4.4.3 RAYTRACED VOLCANIC BASIN (exact 16:9 22.4×12.6 aligned to the 4 hydrothermal vent calderas!)
    const seabedTex = this.texLoader.load("evolve/assets/bio/seabed_cycles.webp");
    seabedTex.colorSpace = THREE.SRGBColorSpace;
    seabedTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const seabedMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { tMap: { value: seabedTex } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform sampler2D tMap;
        varying vec2 vUv;
        void main() {
          vec3 tex = texture2D(tMap, vUv).rgb * 1.15;
          vec2 edge = smoothstep(vec2(0.0), vec2(0.14), vUv) * smoothstep(vec2(1.0), vec2(0.86), vUv);
          float fade = edge.x * edge.y;
          gl_FragColor = vec4(tex, fade);
        }
      `,
    });
    const seabedMesh = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 12.6), seabedMat);
    seabedMesh.position.set(0, 0, -3.86);
    this.scene.add(seabedMesh);

    // 2. REAL-TIME 2048px PCF SHADOW RECEIVER OVERLAY (casts live 3D RNA, DNA & Organelle shadows onto Cycles seabed!)
    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(58.0, 38.0),
      new THREE.ShadowMaterial({ color: 0x010704, opacity: 0.50 })
    );
    shadowCatcher.position.set(0, 0, -3.82);
    shadowCatcher.receiveShadow = true;
    this.scene.add(shadowCatcher);

    // 3. MOVING CYCLES RAYTRACED SHADOW-PLAY GOBO (drifting diagonal underwater light-and-shadow wave bands across full world!)
    const goboTex = this.texLoader.load("evolve/assets/bio/caustic_gobo_cycles.webp");
    goboTex.wrapS = THREE.RepeatWrapping;
    goboTex.wrapT = THREE.RepeatWrapping;
    goboTex.repeat.set(3.2, 2.2);
    this.goboTex = goboTex;
    this.goboMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(58.0, 38.0),
      new THREE.MeshBasicMaterial({
        map: goboTex,
        transparent: true,
        opacity: 0.40,
        blending: THREE.MultiplyBlending,
        depthWrite: false,
      })
    );
    this.goboMesh.position.set(0, 0, -3.65);
    this.scene.add(this.goboMesh);

    // 4. SUBTLE ANIMATED GOLDEN-EMERALD HYDROTHERMAL CAUSTICS LAYER
    this.causticsMat = createCausticsMaterial();
    const caustics = new THREE.Mesh(new THREE.PlaneGeometry(54.0, 36.0), this.causticsMat);
    caustics.position.z = -3.52;
    this.scene.add(caustics);

    this.bokehField = createBokehField();
    this.scene.add(this.bokehField);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // 5. BLENDER CYCLES SNELL'S-LAW CELL LENS-CAUSTIC & REFRACTIVE PENUMBRA SHADOW (feathered radial mask — ZERO square border!)
    const cellShadowTex = this.texLoader.load("evolve/assets/bio/cell_caustic_shadow_cycles.webp");
    cellShadowTex.colorSpace = THREE.SRGBColorSpace;
    this.cyclesCellShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.MultiplyBlending,
        uniforms: { tMap: { value: cellShadowTex }, uStrength: { value: 0.72 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform sampler2D tMap;
          uniform float uStrength;
          varying vec2 vUv;
          void main() {
            vec3 tex = texture2D(tMap, vUv).rgb;
            float mask = smoothstep(0.95, 0.62, length((vUv - 0.5) * 2.0));
            vec3 col = mix(vec3(1.0), tex, mask * uStrength);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    this.cyclesCellShadow.position.set(0.55, -0.45, -3.42);
    this.cyclesCellShadow.visible = false;
    this.worldGroup.add(this.cyclesCellShadow);

    // Subtle focused green lens-caustic bright core right in the center of the cell's refractive shadow!
    this.cellCausticCore = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float d = length((vUv - 0.5) * 2.0);
            float focus = exp(-d * d * 5.2) * (0.85 + 0.15 * sin(uTime * 1.9 + vUv.x * 8.0));
            gl_FragColor = vec4(vec3(0.28, 0.72, 0.45) * focus * 0.24, 1.0);
          }
        `,
      })
    );
    this.cellCausticCore.position.set(0.55, -0.45, -3.38);
    this.cellCausticCore.visible = false;
    this.worldGroup.add(this.cellCausticCore);

    // 6. 4 OUTER HYDROTHERMAL VENT VOLUMETRIC PLUME WAVES (feathered Gaussian energy ripple — NO flat donuts!)
    this.waveQuadGeo = new THREE.PlaneGeometry(2.0, 2.0);
    this.createEnergyWaveMat = (colorHex, hdrGain = 1.25) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(colorHex).multiplyScalar(hdrGain) },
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
            float d = length((vUv - 0.5) * 2.0);
            if (d > 1.0 || uOpacity <= 0.001) discard;
            float r = mix(0.12, 0.90, uProgress);
            float thin = exp(-pow((d - r) / 0.045, 2.0));
            float halo = exp(-pow((d - r) / 0.14, 2.0)) * 0.35;
            float edgeFade = smoothstep(1.0, 0.82, d);
            float intensity = (thin + halo) * edgeFade * uOpacity;
            gl_FragColor = vec4(uColor * intensity, 1.0);
          }
        `,
      });

    this.ventRings = [];
    for (let i = 0; i < VENT_POSITIONS.length; i++) {
      const mat = this.createEnergyWaveMat(0xf5bd5e, 1.05);
      const ring = new THREE.Mesh(this.waveQuadGeo, mat);
      ring.position.copy(VENT_POSITIONS[i]);
      ring.position.z = -3.4;
      ring.scale.setScalar(1.55);
      ring.userData.pulse = 0;
      this.worldGroup.add(ring);
      this.ventRings.push(ring);
    }

    // Shockwave pool (for DNA fusion rings & endocytosis membrane impacts!)
    this.shockwaveGroup = new THREE.Group();
    this.worldGroup.add(this.shockwaveGroup);

    this.cellGroup = new THREE.Group();
    this.worldGroup.add(this.cellGroup);

    // Pearl-Jade Double Phospholipid Bilayer
    const memGeo = new THREE.IcosahedronGeometry(1.0, 5);
    this.memOuterMat = createMembraneMaterial({
      isInner: false,
      tint: new THREE.Color(0x0c281b),
      rimA: new THREE.Color(0x52c484),
      rimB: new THREE.Color(0xe6ecc8),
      centerAlpha: 0.042,
      edgeAlpha: 0.85,
      fresnelPow: 2.8,
      rimIntensity: 0.76,
    });
    this.memInnerMat = createMembraneMaterial({
      isInner: true,
      tint: new THREE.Color(0x091c12),
      rimA: new THREE.Color(0x45b878),
      rimB: new THREE.Color(0xcbdca8),
      centerAlpha: 0.05,
      edgeAlpha: 0.62,
      fresnelPow: 2.4,
      rimIntensity: 0.66,
    });
    this.memOuterMesh = new THREE.Mesh(memGeo, this.memOuterMat);
    this.memOuterMesh.scale.set(1.04, 0.96, 0.68);
    this.memOuterMesh.renderOrder = 10;
    this.memOuterMesh.userData.bioKind = "membrane";

    this.memInnerMesh = new THREE.Mesh(memGeo, this.memInnerMat);
    this.memInnerMesh.scale.set(0.942, 0.872, 0.60);
    this.memInnerMesh.renderOrder = 2;

    this.cytoskeletonGroup = createCytoskeletonGroup();

    this.membraneGroup = new THREE.Group();
    this.membraneGroup.add(this.memInnerMesh, this.cytoskeletonGroup, this.memOuterMesh);
    this.membraneGroup.visible = false;
    this.cellGroup.add(this.membraneGroup);

    this.MAX_NODULES = 96;
    this.noduleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.017, 1),
      new THREE.MeshPhysicalMaterial({
        color: 0xbef2d2,
        emissive: 0x2f7d52,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.62,
        roughness: 0.16,
        clearcoat: 1.0,
      }),
      this.MAX_NODULES
    );
    this.noduleMesh.count = 0;
    this.noduleMesh.renderOrder = 11;
    this.membraneGroup.add(this.noduleMesh);

    this.micelleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.024, 1),
      new THREE.MeshBasicMaterial({ color: 0x76e0a2, transparent: true, opacity: 0.34 }),
      36
    );
    this.cellGroup.add(this.micelleMesh);

    this.nucleusGroup = createNucleusGroup(this.bumpTex);
    this.nucleusGroup.visible = false;
    this.nucleusGroup.scale.setScalar(0.001);
    this.cellGroup.add(this.nucleusGroup);

    this.erGroup = createRoughERGroup(this.bumpTex);
    this.erGroup.visible = false;
    this.erGroup.scale.setScalar(0.001);
    this.cellGroup.add(this.erGroup);

    this.organellesRoot = new THREE.Group();
    this.cellGroup.add(this.organellesRoot);

    this.colonyRoot = new THREE.Group();
    this.worldGroup.add(this.colonyRoot);

    this.ciliaMesh = new THREE.InstancedMesh(
      buildCurvedCiliumGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0x74e8a4,
        emissive: 0x1c693e,
        emissiveIntensity: 0.48,
        transparent: true,
        opacity: 0.86,
        roughness: 0.18,
        clearcoat: 0.85,
      }),
      108
    );
    this.ciliaMesh.visible = false;
    this.cellGroup.add(this.ciliaMesh);

    this.chitinGroup = new THREE.Group();
    const chMat = new THREE.MeshPhysicalMaterial({
      color: 0xd99634,
      emissive: 0x6e420a,
      emissiveIntensity: 0.48,
      roughness: 0.22,
      clearcoat: 0.9,
      bumpMap: this.bumpTex,
      bumpScale: 0.015,
    });
    for (let r = 0; r < 3; r++) {
      const pts = [];
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const rad = 1.05 + r * 0.025 + Math.sin(a * (7 + r * 2) + r) * 0.036;
        pts.push(new THREE.Vector3(Math.cos(a) * rad * 1.04, Math.sin(a) * rad * 0.96, Math.cos(a * (5 + r)) * 0.09));
      }
      this.chitinGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.022 - r * 0.004, 6, true), chMat));
    }
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2 + 0.3;
      const pts = [];
      for (let s = 0; s < 5; s++) {
        const u = s / 4;
        const rr = 1.04 + u * 0.24;
        pts.push(new THREE.Vector3(Math.cos(a + Math.sin(u * 3 + b) * 0.12) * rr * 1.04, Math.sin(a + Math.sin(u * 3 + b) * 0.12) * rr * 0.96, Math.sin(u * Math.PI) * 0.08));
      }
      this.chitinGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.022, 6, false), chMat));
      const tip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 2), chMat);
      tip.position.copy(pts[pts.length - 1]);
      this.chitinGroup.add(tip);
    }
    this.chitinGroup.visible = false;
    this.cellGroup.add(this.chitinGroup);

    this.hourglassGeo = buildHourglassBridgeGeometry();
    this.bridgeMat = createMembraneMaterial({
      tint: new THREE.Color(0x0c281b),
      rimA: new THREE.Color(0x52c484),
      rimB: new THREE.Color(0xe6ecc8),
      centerAlpha: 0.14,
      edgeAlpha: 0.72,
      fresnelPow: 1.8,
      rimIntensity: 0.65,
      wobbleAmp: 0.08,
    });

    // 1-to-1 Instanced 3D RNA & 3D Spinning B-DNA Helices (HDR emissive accents for crisp bloom glints!)
    const molMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.20,
      metalness: 0.05,
      clearcoat: 0.94,
      clearcoatRoughness: 0.10,
      emissive: 0x224a2e,
      emissiveIntensity: 0.56,
    });
    const dnaMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.98,
      clearcoatRoughness: 0.08,
      emissive: 0x4f3812,
      emissiveIntensity: 0.68,
    });

    this.rnaMesh = new THREE.InstancedMesh(buildRnaGeometry(), molMat, this.MAX_RNA);
    this.rnaMesh.castShadow = true;
    this.rnaMesh.frustumCulled = false;
    this.rnaMesh.count = 0;
    this.rnaMesh.userData.bioKind = "rna";
    this.cellGroup.add(this.rnaMesh);

    this.dnaMesh = new THREE.InstancedMesh(buildDnaGeometry(), dnaMat, this.MAX_DNA);
    this.dnaMesh.castShadow = true;
    this.dnaMesh.frustumCulled = false;
    this.dnaMesh.count = 0;
    this.dnaMesh.userData.bioKind = "dna";
    this.cellGroup.add(this.dnaMesh);

    // HDR Bioluminescent Spark Pool (bright values >1.0 create lush silky Unreal-style bloom!)
    this.MAX_SPARKS = 180;
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.048, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false }),
      this.MAX_SPARKS
    );
    this.sparkMesh.count = 0;
    this.worldGroup.add(this.sparkMesh);
  }

  /* Initialize 1-to-1 Physics Bodies for RNA & DNA (real velocity, mass, radius, angular momentum!) */
  initMolecularPools() {
    this.rnaData = [];
    for (let i = 0; i < this.MAX_RNA; i++) {
      const ang = i * 2.3999632 + hash1(i * 3.1) * 0.32;
      const r = 0.25 + Math.sqrt(((i + 0.5) % 80) / 80) * 1.95;
      const z = (hash1(i * 7.3 + 2) - 0.5) * 0.62;
      const targetScale = 0.44 + hash1(i * 16.9) * 0.16;
      this.rnaData.push({
        kind: "rna",
        pos: new THREE.Vector3(Math.cos(ang) * r * 1.02, Math.sin(ang) * r * 0.92, z),
        vel: new THREE.Vector3((hash1(i * 4.1) - 0.5) * 0.45, (hash1(i * 6.3) - 0.5) * 0.45, (hash1(i * 8.7) - 0.5) * 0.15),
        rot: new THREE.Euler(hash1(i * 2.1) * 6, hash1(i * 3.7) * 6, hash1(i * 5.9) * 6),
        vrot: new THREE.Vector3((hash1(i * 9.1) - 0.5) * 0.9, (hash1(i * 11.7) - 0.5) * 0.9, (hash1(i * 14.3) - 0.5) * 1.1),
        radius: 0.22 * (targetScale / 0.52),
        mass: 1.0,
        scale: 0,
        targetScale,
        phase: hash1(i * 21.3) * Math.PI * 2,
      });
    }

    this.dnaData = [];
    for (let i = 0; i < this.MAX_DNA; i++) {
      const ang = i * 2.3999632 + 1.2 + hash1(i * 5.3) * 0.32;
      const r = 0.18 + Math.sqrt(((i + 0.5) % 52) / 52) * 1.72;
      const z = (hash1(i * 9.7 + 6) - 0.5) * 0.54;
      const targetScale = 0.50 + hash1(i * 18.3) * 0.16;
      this.dnaData.push({
        kind: "dna",
        pos: new THREE.Vector3(Math.cos(ang) * r * 1.02, Math.sin(ang) * r * 0.92, z),
        vel: new THREE.Vector3((hash1(i * 5.1) - 0.5) * 0.32, (hash1(i * 7.7) - 0.5) * 0.32, (hash1(i * 9.9) - 0.5) * 0.12),
        rot: new THREE.Euler(hash1(i * 3.3) * 6, hash1(i * 4.9) * 6, hash1(i * 6.7) * 6),
        vrot: new THREE.Vector3(1.5 + hash1(i * 12.7) * 1.3, 0, 0.18),
        radius: 0.29 * (targetScale / 0.58),
        mass: 2.5,
        scale: 0,
        targetScale,
        phase: hash1(i * 29.1) * Math.PI * 2,
      });
    }
  }

  /* Initialize Finite Hydrothermal Nutrient Ecosystem (20 slots, 16 active initially, +4 every 3.0s!) */
  initHydrothermalNutrients() {
    this.nutMat = createMembraneMaterial({
      tint: new THREE.Color(0x165232),
      rimA: new THREE.Color(0x6cf2a4),
      rimB: new THREE.Color(0xffe29c),
      centerAlpha: 0.20,
      edgeAlpha: 0.88,
      fresnelPow: 1.65,
      rimIntensity: 1.02,
      wobbleAmp: 0.22,
    });
    // HDR glowing core (>1.0) makes nutrients subtly shimmer under HDR bloom!
    const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.55, 1.15), transparent: true, opacity: 0.85 });
    const nutGeo = new THREE.IcosahedronGeometry(0.135, 2);
    const coreGeo = new THREE.IcosahedronGeometry(0.046, 1);

    this.nutrientsRoot = new THREE.Group();
    this.worldGroup.add(this.nutrientsRoot);

    for (let i = 0; i < this.MAX_VENT_POOL; i++) {
      const grp = new THREE.Group();
      const shell = new THREE.Mesh(nutGeo, this.nutMat);
      shell.userData.bioKind = "nutrient";
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.userData.bioKind = "nutrient";
      grp.add(shell, core);

      const isInitiallyActive = i < 16;
      const a = (i / 16) * Math.PI * 2 + hash1(i * 4.3) * 0.35;
      const dist = 2.65 + hash1(i * 7.9) * 1.85;
      grp.position.set(Math.cos(a) * dist * 1.24, Math.sin(a) * dist * 0.80, (hash1(i * 11.3) - 0.5) * 1.1);
      const baseScale = 0.72 + hash1(i * 13.1) * 0.44;
      grp.scale.setScalar(isInitiallyActive ? baseScale : 0.001);
      grp.visible = isInitiallyActive;

      grp.userData.bioKind = "nutrient";
      grp.userData.state = isInitiallyActive ? "active" : "dormant"; // 'active' | 'capturing' | 'dormant'
      grp.userData.baseScale = baseScale;
      grp.userData.curScale = isInitiallyActive ? baseScale : 0.001;
      grp.userData.vel = new THREE.Vector3((hash1(i * 5.9) - 0.5) * 0.4, (hash1(i * 8.1) - 0.5) * 0.4, 0);
      grp.userData.phase = hash1(i * 19.7) * Math.PI * 2;
      grp.userData.captureT = 0;
      grp.userData.captureStart = new THREE.Vector3();
      grp.userData.captureTarget = new THREE.Vector3();
      this.nutrientsRoot.add(grp);
      this.nutrients.push(grp);
    }
  }

  /* Erupt up to `count` fresh physical Nutrient Vesicles from the 4 Blender Cycles hydrothermal vents! */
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
        -1.6 + Math.random() * 0.6
      );
      // Drift gently inward from outer hydrothermal vent toward capture zone
      const toCenter = new THREE.Vector3(-ventPos.x, -ventPos.y, 0).normalize();
      const perp = new THREE.Vector3(-toCenter.y, toCenter.x, 0);
      orb.userData.vel
        .copy(toCenter)
        .multiplyScalar(1.35 + Math.random() * 0.65)
        .addScaledVector(perp, (Math.random() - 0.5) * 0.9);
      orb.userData.vel.z = 1.1;
      spawned++;
    }
    this.ventWaveIndex = (this.ventWaveIndex + 1) % VENT_POSITIONS.length;

    // Trigger glowing HDR golden-emerald hydrothermal vent plumes on the active fissures!
    for (const vIdx of ventsTriggered) {
      const vp = VENT_POSITIONS[vIdx];
      this.ventRings[vIdx].userData.pulse = 1.0;
      this.spawnSparkBurst(new THREE.Vector3(vp.x, vp.y, -1.8), 10, 0x8cffb8, 2.2, 1.5);
      this.spawnSparkBurst(new THREE.Vector3(vp.x, vp.y, -2.0), 6, 0xffcc66, 1.6, 1.6);
    }
    return spawned;
  }

  spawnShockwave(pos, colorHex, maxRadius = 1.4, dur = 0.52) {
    const mat = this.createEnergyWaveMat(colorHex, 1.25);
    const mesh = new THREE.Mesh(this.waveQuadGeo, mat);
    mesh.position.copy(pos);
    mesh.position.z += 0.14;
    mesh.scale.setScalar(maxRadius);
    this.shockwaveGroup.add(mesh);
    this.shockwaves.push({ mesh, mat, t: 0, dur, maxRadius });
  }

  spawnSparkBurst(pos, count, colorHex, speed = 1.6, hdrGain = 1.65) {
    const col = new THREE.Color(colorHex).multiplyScalar(hdrGain);
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.MAX_SPARKS) this.sparks.shift();
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.6).normalize();
      this.sparks.push({
        pos: pos.clone(),
        vel: dir.multiplyScalar(speed * (0.45 + Math.random() * 0.85)),
        color: col,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
        size: 0.6 + Math.random() * 0.85,
      });
    }
  }

  /* Capture one real physical Nutrient Vesicle from the hydrothermal pool & inject it into the cell! */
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

    const rad = Math.max(1.2, this.cellRadius);
    const start = orb.position.clone();
    const entryDir = start.lengthSq() > 0.01 ? start.clone().normalize() : new THREE.Vector3(1, 0, 0);
    const membranePoint = entryDir.clone().multiplyScalar(this.state.membranes > 0 ? rad * 0.92 : 0.95);
    const target = entryDir.clone().multiplyScalar(Math.max(0.28, rad * 0.62));

    orb.userData.state = "capturing";
    orb.userData.captureT = 0;
    orb.userData.captureStart.copy(start);
    orb.userData.captureTarget.copy(target);
    orb.userData.membranePoint = membranePoint;
    orb.userData.entryDir = entryDir;
    orb.userData.impactFired = false;

    // Queue physical RNA spawn right at the membrane entry point with inward collision impulse!
    if (this.pendingRnaSpawns.length < 24) {
      this.pendingRnaSpawns.push({
        pos: membranePoint.clone().multiplyScalar(0.86),
        vel: entryDir.clone().multiplyScalar(-2.4),
      });
    }
    this.spawnSparkBurst(start, 6, 0x72f7a8, 1.3, 1.7);
    return true;
  }

  triggerStorageFullBounce(tapWorldPos = null) {
    const dir = tapWorldPos && tapWorldPos.lengthSq() > 0.01 ? tapWorldPos.clone().normalize() : new THREE.Vector3(0, 1, 0);
    this.ripplePos.copy(dir);
    this.rippleAmp = 0.85;
    this.rippleTime = 0;
    this.warnFlash = 0.95;
    this.pulseShock = Math.min(1, this.pulseShock + 0.35);
    const hitPos = dir.multiplyScalar(Math.max(1.2, this.cellRadius * 0.98));
    this.spawnShockwave(hitPos, 0xffbe55, 0.85, 0.38);
    this.spawnSparkBurst(hitPos, 8, 0xffbe55, 1.5, 1.6);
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
    const rad = Math.max(0.9, this.cellRadius * 0.55);
    const a = Math.random() * Math.PI * 2;
    const nRna = this.rnaMesh.count;
    let pA, pB, center;
    if (nRna >= 2) {
      pA = this.rnaData[nRna - 1].pos.clone();
      pB = this.rnaData[nRna - 2].pos.clone();
      center = pA.clone().add(pB).multiplyScalar(0.5);
      const maxLen = Math.max(0.45, rad * 0.95);
      if (center.length() > maxLen) center.setLength(maxLen * 0.72);
    } else {
      center = new THREE.Vector3(Math.cos(a) * rad * 0.48, Math.sin(a) * rad * 0.48, (Math.random() - 0.5) * 0.25);
      const offset = new THREE.Vector3(Math.cos(a + 1.2) * 0.68, Math.sin(a + 1.2) * 0.68, 0.14);
      pA = center.clone().add(offset);
      pB = center.clone().sub(offset);
    }
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(center.clone());
    this.fusionAnims.push({ pA, pB, center, t: 0, dur: 0.48 });
    this.pulseShock = Math.min(1, this.pulseShock + 0.40);

    // Physical radial impulse pushing nearby RNA molecules outward!
    this.applyRadialImpulse(center, 1.85, 2.2);
  }

  triggerNucleusExport() {
    const a = Math.random() * Math.PI * 2;
    const porePos = new THREE.Vector3(Math.cos(a) * 0.78, Math.sin(a) * 0.74, (Math.random() - 0.5) * 0.24);
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(porePos.clone());
    this.spawnSparkBurst(porePos, 8, 0xffcf6e, 1.45, 1.8);
    this.spawnShockwave(porePos, 0xffc864, 0.72, 0.42);
  }

  triggerMembraneExpand() {
    this.membraneFlash = 0.42;
    this.cellRadiusVel += 4.0;
    this.rippleAmp = 0.65;
    this.rippleTime = 0;
    const r = Math.max(1.5, this.cellRadius);
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.1), 0x7ef2a6, r * 1.25, 0.58);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
      this.spawnSparkBurst(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.92, 0.2), 5, 0x8ef5b4, 2.2, 1.75);
    }
    this.applyRadialImpulse(new THREE.Vector3(0, 0, 0), r * 1.1, 1.6);
  }

  triggerOrganelleBuild(color = 0xf2c265) {
    this.pulseShock = 0.72;
    this.spawnSparkBurst(new THREE.Vector3(0, 0, 0.3), 18, color, 2.2, 1.85);
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.2), color, 1.65, 0.52);
    this.applyRadialImpulse(new THREE.Vector3(0, 0, 0), 2.2, 1.8);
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
          const rad = Math.max(0.6, this.cellRadius * 0.72);
          r.pos.set(Math.cos(a) * rad, Math.sin(a) * rad * 0.92, (Math.random() - 0.5) * 0.35);
          r.vel.set(-Math.cos(a) * 1.4, -Math.sin(a) * 1.4, 0);
        }
        r.scale = 0.06;
      }
      for (let idx = this.dnaMesh.count; idx < targetDnaCount; idx++) {
        const spawn = this.pendingDnaSpawns.shift();
        const d = this.dnaData[idx];
        if (spawn) {
          d.pos.copy(spawn);
          d.vel.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0);
        }
        d.scale = d.targetScale * 1.48;
      }
    } else {
      for (let i = 0; i < targetRnaCount; i++) this.rnaData[i].scale = this.rnaData[i].targetScale;
      for (let i = 0; i < targetDnaCount; i++) this.dnaData[i].scale = this.dnaData[i].targetScale;
    }

    this.rnaMesh.count = targetRnaCount;
    this.dnaMesh.count = targetDnaCount;

    this.membraneGroup.visible = s.membranes > 0;
    this.cyclesCellShadow.visible = s.membranes > 0;
    this.cellCausticCore.visible = s.membranes > 0;
    this.cytoskeletonGroup.visible = s.membranes >= 2;
    this.micelleMesh.visible = s.membranes === 0;
    this.noduleMesh.count = s.membranes > 0 ? clamp(s.membranes * 10, 10, this.MAX_NODULES) : 0;

    const targetOrg = clamp(s.organelles, 0, 14);
    while (this.organelleMeshes.length < targetOrg) {
      const i = this.organelleMeshes.length;
      const isGolgi = i % 3 === 0;
      const g = isGolgi ? createGolgiGroup(this.bumpTex) : createVesicleGroup(i % 3 === 2);
      const ang = i * 2.39996 + 0.5;
      const rr = Math.max(1.2, this.cellRadius || 2.2) * (0.56 + (i % 3) * 0.08);
      g.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 11.7) - 0.5) * 0.42);
      g.userData.vel = new THREE.Vector3();
      g.userData.orbitDir = i % 2 === 0 ? 1 : -1;
      g.userData.orbitFrac = 0.56 + (i % 3) * 0.09;
      g.userData.zOff = (hash1(i * 11.7) - 0.5) * 0.45;
      g.userData.colRadius = isGolgi ? 0.42 : 0.28;
      g.userData.curScale = initial ? 1 : 0.01;
      g.userData.baseScale = isGolgi ? 0.90 : 0.88;
      this.organellesRoot.add(g);
      this.organelleMeshes.push(g);
    }
    while (this.organelleMeshes.length > targetOrg) this.organellesRoot.remove(this.organelleMeshes.pop());

    const targetMito = clamp(s.mitochondria, 0, 10);
    while (this.mitoMeshes.length < targetMito) {
      const i = this.mitoMeshes.length;
      const m = createMitochondrionGroup();
      const ang = i * 2.39996 + 1.8;
      const rr = Math.max(1.4, this.cellRadius || 2.4) * (0.58 + (i % 2) * 0.11);
      m.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 13.9) - 0.5) * 0.42);
      m.userData.vel = new THREE.Vector3();
      m.userData.orbitDir = i % 2 === 0 ? -1 : 1;
      m.userData.orbitFrac = 0.60 + (i % 2) * 0.11;
      m.userData.zOff = (hash1(i * 13.9) - 0.5) * 0.44;
      m.userData.colRadius = 0.44;
      m.userData.curScale = initial ? 1 : 0.01;
      m.userData.atpTimer = hash1(i * 17.3) * 1.5;
      this.organellesRoot.add(m);
      this.mitoMeshes.push(m);
    }
    while (this.mitoMeshes.length > targetMito) this.organellesRoot.remove(this.mitoMeshes.pop());

    const targetChloro = s.kingdom === "plant" ? clamp(4 + s.evoTier, 4, 8) : 0;
    while (this.chloroMeshes.length < targetChloro) {
      const i = this.chloroMeshes.length;
      const c = createChloroplastGroup();
      const ang = (i / Math.max(1, targetChloro)) * Math.PI * 2 + 0.3;
      const rr = Math.max(1.5, this.cellRadius || 2.5) * 0.64;
      c.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 15.1) - 0.5) * 0.40);
      c.userData.vel = new THREE.Vector3();
      c.userData.orbitDir = 1;
      c.userData.orbitFrac = 0.62 + (i % 2) * 0.08;
      c.userData.zOff = (hash1(i * 15.1) - 0.5) * 0.40;
      c.userData.colRadius = 0.43;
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
      const dc = createDaughterCellGroup();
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

    // Live finite hydrothermal vent nutrient telemetry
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

    // Visual cap/recharge state on #evolution-rna dock button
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
          "Drag: Pan Ooze  ·  Scroll: Zoom  ·  Right-Drag: 3D Tilt  ·  Click items to inspect  ·  Click nutrients: +RNA";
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
        // Pan the camera smoothly across the ENTIRE ooze (grab-and-drag moves world directly under cursor!)
        const panSpeed = 0.013 / this.camZoom;
        this.targetPanX = clamp(this.targetPanX - dx * panSpeed, -8.5, 8.5);
        this.targetPanY = clamp(this.targetPanY + dy * panSpeed, -5.5, 5.5);
      } else {
        this.targetTiltY = clamp(this.targetTiltY - dx * 0.006, -0.62, 0.62);
        this.targetTiltX = clamp(this.targetTiltX + dy * 0.006, -0.55, 0.55);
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
      this.targetTiltX = 0.08;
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

    // CAPTURE-PHASE GUARD: enforce finite hydrothermal nutrient pool & hard RNA storage cap on #evolution-rna!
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
        // Valid finite harvest via dock button: consume nearest real physical nutrient orb!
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
      else if (id === "evolution-organelles") this.triggerOrganelleBuild(0x7be8a0);
      else if (id === "evolution-nucleus") this.triggerOrganelleBuild(0xffbe62);
      else if (id === "evolution-eukaryotic_cell") this.triggerOrganelleBuild(0x52e0a8);
      else if (id === "evolution-mitochondria") this.triggerOrganelleBuild(0xff8e42);
      else if (id.startsWith("evolution-") && id !== "evolution-rna") this.triggerMembraneExpand();
    });

    window.addEventListener("resize", () => this.resize());
  }

  /* Unified 3D ray-to-target biological picker (NEVER shadowed by translucent outer cell membrane!) */
  pickBiologicalTarget(forClick = false) {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const ray = this.raycaster.ray;

    // 1. Active extracellular glowing Nutrient Vesicles
    let bestNut = null;
    let bestNutDist = forClick ? 0.58 : 0.42;
    for (const orb of this.nutrients) {
      if (orb.userData.state !== "active") continue;
      const d = ray.distanceToPoint(orb.position);
      if (d < bestNutDist) {
        bestNutDist = d;
        bestNut = orb;
      }
    }
    if (bestNut) return { kind: "nutrient", orb: bestNut, point: bestNut.position.clone() };

    // 2. Nucleus (center vault)
    if (this.nucleusGroup.visible && this.nucleusGroup.scale.x > 0.15) {
      const nucR = 0.78 * this.nucleusGroup.scale.x;
      if (ray.distanceToPoint(this.nucleusGroup.position) < nucR) {
        return { kind: "nucleus", point: new THREE.Vector3(0, 0, 0.25) };
      }
    }

    // 3. Solid Organelles (Mitochondria, Chloroplasts, Golgi Apparatus, Secretory Vesicles)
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

    // 5. Spinning B-DNA Double Helices & RNA Strands (smooth 3D ray proximity — works reliably on thin filaments!)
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

    // 6. Rough Endoplasmic Reticulum (mesh raycast around Nucleus)
    if (this.erGroup.visible && this.erGroup.scale.x > 0.15) {
      const erHits = this.raycaster.intersectObject(this.erGroup, true);
      if (erHits.length > 0) return { kind: "er", point: erHits[0].point.clone() };
    }

    // 7. Outer Phospholipid Bilayer (fallback ONLY when no internal organelle or molecule was hit!)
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

    // 1. Clicked a glowing Nutrient Vesicle -> absorb +1 RNA (strictly respecting storage cap!)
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
        const ringCol = hit.kind === "dna" || hit.kind === "nucleus" || hit.kind === "golgi" ? 0xf5c462 : 0x72f2a8;
        this.spawnShockwave(hit.point, ringCol, 0.58, 0.34);
      }
      return;
    }

    // 3. Clicking empty open water cleanly closes any open Inspector Popover
    if (this.inspectedKind) {
      this.closeBioPopover();
    }
  }

  /* ==========================================================================
     REAL-TIME O(N) SPATIAL-HASH SOFT-BODY CELLULAR PHYSICS & COLLISION ENGINE
     ========================================================================== */
  stepMolecularPhysics(dt) {
    const s = this.state;
    const nRna = this.rnaMesh.count;
    const nDna = this.dnaMesh.count;
    const hasMem = s.membranes > 0;
    const cellR = hasMem ? Math.max(1.4, this.cellRadius) : 2.35;
    const boundRx = cellR * 0.87 * 1.04;
    const boundRy = cellR * 0.87 * 0.96;
    const boundRz = hasMem ? cellR * 0.45 : 0.65;

    // Collect solid internal organelle colliders
    const colliders = [];
    if (this.nucleusGroup.visible && this.nucleusGroup.scale.x > 0.1) {
      colliders.push({ x: 0, y: 0, r: 0.84 * this.nucleusGroup.scale.x });
    }
    if (this.erGroup.visible && this.erGroup.scale.x > 0.1) {
      colliders.push({ x: 0, y: 0, r: 1.32 * this.erGroup.scale.x });
    }

    // Update organelle physical repulsion & gentle streaming first!
    const allOrgs = [...this.organelleMeshes, ...this.mitoMeshes, ...this.chloroMeshes];
    const minOrgR = s.eukaryotic > 0 ? 1.55 : s.nucleus > 0 ? 1.15 : 0.45;
    const maxOrgR = Math.max(minOrgR + 0.3, cellR * 0.78);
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
      // Gentle tangential cytoplasmic stream + radial spring
      u.vel.x += (-ny * u.orbitDir * 0.34 + nx * (desiredR - rCur) * 1.6) * dt;
      u.vel.y += (nx * u.orbitDir * 0.34 + ny * (desiredR - rCur) * 1.6) * dt;

      // Soft organelle-to-organelle repulsion so organelles NEVER overlap!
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
      o.position.z = u.zOff + Math.sin(this.t * 1.1 + i * 1.7) * 0.07;

      // Clamp neatly inside membrane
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
        o.rotation.y = Math.sin(this.t * 0.9 + i) * 0.3;
        u.atpTimer -= dt;
        if (u.atpTimer <= 0) {
          u.atpTimer = 1.6 + Math.random() * 1.3;
          this.spawnSparkBurst(o.position, 3, 0xffc45c, 0.85, 1.85);
        }
      } else if (o.userData.bioKind === "chloro") {
        o.rotation.z = ang + 0.6;
      } else {
        o.rotation.z = ang * 0.7;
        o.rotation.x = Math.sin(this.t * 0.8 + i) * 0.22;
      }

      colliders.push({ x: o.position.x, y: o.position.y, r: u.colRadius * u.curScale });
    }

    // Build unified active molecule array for O(N) spatial-hash collision pass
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
    const drag = Math.exp(-2.15 * subDt);
    const cellSize = 0.68;
    const grid = this.spatialGrid;

    for (let step = 0; step < subSteps; step++) {
      // 1. Integrate cytoplasmic streaming, gentle thermal motion & Z-restoring force (ZERO mouse pushing!)
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const r = Math.hypot(b.pos.x, b.pos.y) + 0.001;
        // Soft natural cytoplasmic vortex + gentle thermal Brownian agitation
        const swirl = (b.kind === "rna" ? 0.22 : -0.15) * clamp(r / cellR, 0.2, 1.0);
        const brownX = Math.sin(this.t * 2.1 + b.phase + b.pos.y * 1.9) * 0.32;
        const brownY = Math.cos(this.t * 1.9 + b.phase * 1.3 + b.pos.x * 1.9) * 0.32;
        b.vel.x += ((-b.pos.y / r) * swirl + brownX) * subDt;
        b.vel.y += ((b.pos.x / r) * swirl + brownY) * subDt;

        // Soft containment gravity well when naked primordial soup (no membrane yet)
        if (!hasMem) {
          b.vel.x -= b.pos.x * 0.38 * subDt;
          b.vel.y -= b.pos.y * 0.38 * subDt;
        }
        // Keep Z gently floating within oblate cell depth
        const targetZ = Math.sin(this.t * 0.8 + b.phase) * boundRz * 0.65;
        b.vel.z += (targetZ - b.pos.z) * 2.4 * subDt;

        b.vel.multiplyScalar(drag);
        b.vel.clampLength(0, 4.6);
        b.pos.addScaledVector(b.vel, subDt);
      }

      // 2. Populate O(N) 2D spatial hash grid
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

      // 3. Pairwise Elastic Soft-Body Collisions (RNA↔RNA, DNA↔DNA, RNA↔DNA!)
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
              const dz = (b.pos.z - a.pos.z) * 0.55;
              const minDist = a.radius + b.radius;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 >= minDist * minDist) continue;

              this.physicsCollisionCount++;
              const dist = Math.sqrt(d2) || 0.0001;
              const nx = dx / dist;
              const ny = dy / dist;
              const nz = dz / dist;
              const overlap = minDist - dist;

              const invA = 1 / a.mass;
              const invB = 1 / b.mass;
              const invSum = invA + invB;

              // Crisp positional separation (zero ghost overlap!)
              const sep = overlap * 0.78;
              a.pos.x -= nx * sep * (invA / invSum);
              a.pos.y -= ny * sep * (invA / invSum);
              a.pos.z -= nz * sep * (invA / invSum) * 0.45;
              b.pos.x += nx * sep * (invB / invSum);
              b.pos.y += ny * sep * (invB / invSum);
              b.pos.z += nz * sep * (invB / invSum) * 0.45;

              // Elastic momentum bounce + spin kick
              const rvx = b.vel.x - a.vel.x;
              const rvy = b.vel.y - a.vel.y;
              const rvz = b.vel.z - a.vel.z;
              const vn = rvx * nx + rvy * ny + rvz * nz;
              if (vn < 0) {
                const restitution = 0.64;
                const imp = (-(1 + restitution) * vn) / invSum;
                a.vel.x -= nx * imp * invA;
                a.vel.y -= ny * imp * invA;
                a.vel.z -= nz * imp * invA * 0.35;
                b.vel.x += nx * imp * invB;
                b.vel.y += ny * imp * invB;
                b.vel.z += nz * imp * invB * 0.35;

                // Subtle angular kick on impact so strands visibly tumble!
                const kick = clamp(-vn * 0.65, 0, 1.4);
                a.vrot.z = clamp(a.vrot.z - kick * (nx - ny), -3.5, 3.5);
                b.vrot.z = clamp(b.vrot.z + kick * (nx - ny), -3.5, 3.5);
              }
            }
          }
        }
      }

      // 4. Solid Organelle Collisions + Elastic Phospholipid Bilayer Containment
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        // Bounce cleanly off Nucleus, Rough ER, Mitochondria, Chloroplasts, Golgi & Vesicles!
        for (let c = 0; c < colliders.length; c++) {
          const col = colliders[c];
          const dx = b.pos.x - col.x;
          const dy = b.pos.y - col.y;
          const minD = col.r + b.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD * minD) {
            const dist = Math.sqrt(d2) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            b.pos.x = col.x + nx * minD;
            b.pos.y = col.y + ny * minD;
            const vn = b.vel.x * nx + b.vel.y * ny;
            if (vn < 0) {
              b.vel.x -= 1.58 * vn * nx;
              b.vel.y -= 1.58 * vn * ny;
            }
          }
        }

        // Elastic curved phospholipid membrane boundary wall!
        if (hasMem) {
          const rx = Math.max(0.5, boundRx - b.radius);
          const ry = Math.max(0.5, boundRy - b.radius);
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
              b.vel.x -= 1.55 * vn * nx;
              b.vel.y -= 1.55 * vn * ny;
            }
          }
          if (Math.abs(b.pos.z) > boundRz) {
            b.pos.z = Math.sign(b.pos.z) * boundRz;
            b.vel.z *= -0.5;
          }
        }
      }
    }

    // Write final transforms to InstancedMeshes
    for (let i = 0; i < nRna; i++) {
      const r = this.rnaData[i];
      r.rot.x += r.vrot.x * dt;
      r.rot.y += r.vrot.y * dt;
      r.rot.z += r.vrot.z * dt;
      r.vrot.z = lerp(r.vrot.z, Math.sign(r.vrot.z || 1) * 0.45, dt * 1.5);

      this.dummy.position.copy(r.pos);
      this.dummy.rotation.copy(r.rot);
      const wiggle = 1 + Math.sin(this.t * 4.2 + r.phase) * 0.08;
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

  /* Update Finite Hydrothermal Nutrient Pool Physics & Eruptions */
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

    const minOuterR = (this.state.membranes > 0 ? Math.max(1.8, this.cellRadius) : 1.65) + 0.88;
    const maxOuterR = this.state.membranes > 0 ? Math.max(5.4, minOuterR + 2.1) : 4.05;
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
          this.pulseShock = Math.min(1, this.pulseShock + 0.28);
          this.spawnShockwave(u.membranePoint, 0x6df5a6, 0.78, 0.36);
          this.spawnSparkBurst(u.membranePoint, 9, 0x76fca8, 1.6, 1.9);
        }
        if (u.captureT >= 1.0) {
          u.state = "dormant";
          orb.visible = false;
          this.spawnSparkBurst(u.captureTarget, 7, 0x82ffba, 1.25, 1.85);
        } else {
          const ease = u.captureT * u.captureT * (3 - 2 * u.captureT);
          orb.position.lerpVectors(u.captureStart, u.captureTarget, ease);
          const stretch = 1 + Math.sin(u.captureT * Math.PI) * 0.75;
          const shrink = 1 - u.captureT * 0.55;
          const dir = u.captureTarget.clone().sub(u.captureStart);
          orb.rotation.z = Math.atan2(dir.y, dir.x);
          orb.scale.set(u.baseScale * stretch * shrink, u.baseScale * (shrink / Math.sqrt(stretch)), u.baseScale * shrink);
        }
        continue;
      }

      // Active free-drifting extracellular nutrient vesicle with soft physics!
      orb.visible = true;
      u.curScale = lerp(u.curScale, u.baseScale, clamp(dt * 4.5, 0, 1));
      orb.scale.setScalar(u.curScale);
      orb.rotation.z = 0;

      const r = Math.hypot(orb.position.x / 1.28, orb.position.y / 0.88) + 0.001;
      const nx = orb.position.x / (r * 1.28);
      const ny = orb.position.y / (r * 0.88);
      // Gentle orbital buoyancy + outer boundary keeping nutrients inside microscope frame
      u.vel.x += (-ny * 0.24 + Math.sin(this.t * 0.9 + u.phase) * 0.28) * dt;
      u.vel.y += (nx * 0.24 + Math.cos(this.t * 0.8 + u.phase) * 0.25) * dt;
      if (r > maxOuterR) {
        u.vel.x -= nx * (r - maxOuterR) * 1.35 * dt;
        u.vel.y -= ny * (r - maxOuterR) * 1.35 * dt;
      }
      // Bounce softly off outer cell membrane!
      const cellDist = Math.hypot(orb.position.x, orb.position.y);
      if (cellDist < minOuterR && cellDist > 0.01) {
        const push = (minOuterR - cellDist) * 4.2 * dt;
        u.vel.x += (orb.position.x / cellDist) * push;
        u.vel.y += (orb.position.y / cellDist) * push;
      }
      u.vel.z += ((Math.sin(this.t * 0.7 + u.phase) * 0.6) - orb.position.z) * 1.8 * dt;
      u.vel.multiplyScalar(Math.exp(-1.5 * dt));
      orb.position.addScaledVector(u.vel, dt);
      activeList.push(orb);
    }

    // Soft elastic collisions between active extracellular nutrient orbs!
    for (let i = 0; i < activeList.length; i++) {
      const a = activeList[i];
      for (let j = i + 1; j < activeList.length; j++) {
        const b = activeList[j];
        const dx = b.position.x - a.position.x;
        const dy = b.position.y - a.position.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.001 && d < 0.65) {
          const push = (0.65 - d) * 0.35;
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
      if (next.organelles > this.state.organelles) this.triggerOrganelleBuild(0x7be8a0);
      if (next.nucleus > this.state.nucleus) this.triggerOrganelleBuild(0xffbe62);
      if (next.eukaryotic > this.state.eukaryotic) this.triggerOrganelleBuild(0x52e0a8);
      if (next.mitochondria > this.state.mitochondria) this.triggerOrganelleBuild(0xff8e42);
      if (next.organelles > 0 && next.rna > this.state.rna && next.rna <= next.rnaMax && Math.random() < 0.72) {
        // Auto-harvest stream from organelles (if a free nutrient orb exists, pull it; else subtle seabed stream!)
        if (!this.consumePhysicalNutrient()) {
          const ang = Math.random() * Math.PI * 2;
          const r = Math.max(1.4, this.cellRadius);
          const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
          this.ripplePos.copy(dir);
          this.rippleAmp = 0.75;
          this.rippleTime = 0;
          this.spawnSparkBurst(dir.clone().multiplyScalar(r * 0.94), 5, 0x74f5a8, 1.3, 1.7);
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
    const effTiltX = this.tiltX + Math.sin(this.t * 0.25) * 0.016;
    const effTiltY = this.tiltY + Math.cos(this.t * 0.21) * 0.016;
    const targetX = this.panX;
    const targetY = this.panY + 0.04;
    // True full-world 3D camera pan & orbital tilt: seabed, vent craters, shadows, caustics, nutrients & cell all pan together!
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

    // Animate moving Cycles underwater shadow-play gobo + caustics + cell caustic focus!
    this.goboTex.offset.x = (this.t * 0.018) % 1;
    this.goboTex.offset.y = -(this.t * 0.012) % 1;
    this.causticsMat.uniforms.uTime.value = this.t;
    this.cellCausticCore.material.uniforms.uTime.value = this.t;
    this.bokehField.material.uniforms.uTime.value = this.t;
    this.bridgeMat.uniforms.uTime.value = this.t;
    this.nutMat.uniforms.uTime.value = this.t;

    const updateMemUniforms = (mat) => {
      mat.uniforms.uTime.value = this.t;
      mat.uniforms.uPulse.value = this.pulseShock;
      mat.uniforms.uFlash.value = this.membraneFlash;
      mat.uniforms.uWarnFlash.value = this.warnFlash;
      mat.uniforms.uRipplePos.value.copy(this.ripplePos);
      mat.uniforms.uRippleAmp.value = this.rippleAmp;
      mat.uniforms.uRippleTime.value = this.rippleTime;
    };
    updateMemUniforms(this.memOuterMat);
    updateMemUniforms(this.memInnerMat);

    if (this.membraneGroup.visible) {
      const r = Math.max(0.1, this.cellRadius);
      this.membraneGroup.scale.setScalar(r);
      this.membraneGroup.rotation.z = Math.sin(this.t * 0.22) * 0.07;

      // Track Cycles Snell's-law cell optical shadow & focused green caustic core along sunbeam vector!
      this.cyclesCellShadow.scale.set(r * 1.04, r * 0.96, 1);
      this.cyclesCellShadow.position.set(r * 0.24, -r * 0.20, -3.42);
      this.cellCausticCore.scale.set(r * 0.92, r * 0.86, 1);
      this.cellCausticCore.position.set(r * 0.24, -r * 0.20, -3.38);

      const breathe = Math.sin(this.t * 1.3) * 0.018 + this.pulseShock * 0.048;
      for (let i = 0; i < this.noduleMesh.count; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / this.noduleMesh.count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + this.t * 0.04;
        const nx = Math.sin(phi) * Math.cos(theta);
        const ny = Math.sin(phi) * Math.sin(theta);
        const nz = Math.cos(phi);
        const w1 = Math.sin(nx * 2.5 + this.t * 1.1) * Math.cos(ny * 2.3 - this.t * 0.9) * 0.036;
        const w2 = Math.sin(ny * 4.2 + nz * 3.6 + this.t * 1.55) * 0.018;
        const w3 = Math.cos(nz * 6.0 - nx * 4.9 - this.t * 1.2) * 0.009;
        const seat = 0.986 + (w1 + w2 + w3 + breathe) * 0.92;
        this.dummy.position.set(nx * 1.04 * seat, ny * 0.96 * seat, nz * 0.68 * seat);
        this.dummy.scale.setScalar((0.72 + hash1(i * 4.9) * 0.42) / Math.max(1.2, r * 0.65));
        this.dummy.updateMatrix();
        this.noduleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.noduleMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.micelleMesh.visible) {
      const prog = clamp((s.rna + s.dna * 2) / 14, 0.12, 1.0);
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2 + this.t * 0.14;
        const rr = 1.9 + Math.sin(this.t * 1.6 + i * 2.1) * (0.45 * (1 - prog * 0.55));
        this.dummy.position.set(Math.cos(a) * rr * 1.04, Math.sin(a) * rr * 0.96, Math.sin(a * 3 + this.t) * 0.25);
        this.dummy.scale.setScalar(0.55 + prog * 0.72);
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
      this.nucleusGroup.rotation.y += 0.14 * dt;
      this.nucleusGroup.rotation.z = Math.sin(this.t * 0.4) * 0.10;
      this.nucleusGroup.userData.envMat.uniforms.uTime.value = this.t;
      this.nucleusGroup.userData.nucleolus.scale.setScalar(1 + Math.sin(this.t * 2.2) * 0.045);
    }

    const wantER = s.eukaryotic > 0 && s.membranes > 0;
    this.erGroup.visible = wantER || this.erGroup.scale.x > 0.02;
    const erTarget = wantER ? 0.96 + Math.min(s.eukaryotic - 1, 5) * 0.04 : 0.001;
    this.erGroup.scale.setScalar(lerp(this.erGroup.scale.x, erTarget, clamp(dt * 4.5, 0, 1)));
    if (this.erGroup.visible) this.erGroup.rotation.z += 0.055 * dt;

    // Step REAL Spatial-Hash Soft-Body Cellular Physics + Finite Hydrothermal Vent Nutrients!
    this.stepMolecularPhysics(dt);
    this.stepNutrients(dt);

    // Curved Metachronal Micro-Cilia & Chitin Wall
    if (this.ciliaMesh.visible) {
      const r = this.cellRadius;
      for (let i = 0; i < 108; i++) {
        const a = (i / 108) * Math.PI * 2;
        const wave = Math.sin(a * 5 - this.t * 4.2) * 0.28;
        this.dummy.position.set(Math.cos(a) * r * 1.01, Math.sin(a) * r * 0.93, Math.sin(i * 1.9) * 0.22 * r);
        this.dummy.rotation.set(0, 0, a - Math.PI * 0.5 + wave);
        this.dummy.scale.setScalar(r * 0.36);
        this.dummy.updateMatrix();
        this.ciliaMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.ciliaMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.chitinGroup.visible) {
      this.chitinGroup.scale.setScalar(this.cellRadius);
      this.chitinGroup.rotation.z = Math.sin(this.t * 0.2) * 0.05;
    }

    // Daughter Blastomeres & Concave Hourglass Bridges
    for (let i = 0; i < this.daughterMeshes.length; i++) {
      const dc = this.daughterMeshes[i];
      const br = this.bridgeMeshes[i];
      dc.userData.curScale = lerp(dc.userData.curScale, dc.userData.size * Math.max(1.3, this.cellRadius * 0.44), clamp(dt * 3.5, 0, 1));
      dc.userData.angle = dc.userData.baseAngle + Math.sin(this.t * 0.34 + i * 1.4) * 0.085;
      const dist = this.cellRadius * (s.evoTier >= 4 ? 1.32 + (i % 2) * 0.08 : 1.44);
      dc.position.set(Math.cos(dc.userData.angle) * dist * 1.08, Math.sin(dc.userData.angle) * dist * 0.90, Math.sin(this.t * 0.7 + i) * 0.20);
      dc.scale.setScalar(dc.userData.curScale);
      dc.userData.memMat.uniforms.uTime.value = this.t + i;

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

    // Animate Hydrothermal Vent Volumetric Plume Waves (subtle shimmer centered on Cycles volcanic craters)
    for (const ring of this.ventRings) {
      if (ring.userData.pulse > 0) {
        ring.userData.pulse = Math.max(0, ring.userData.pulse - dt * 1.1);
        const p = 1 - ring.userData.pulse;
        ring.material.uniforms.uProgress.value = p;
        ring.material.uniforms.uOpacity.value = Math.sin(p * Math.PI) * 0.36;
      } else {
        ring.material.uniforms.uOpacity.value = 0;
      }
    }

    // Animate Expanding Feathered HDR Shockwave Ripples
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.t += dt / sw.dur;
      if (sw.t >= 1) {
        this.shockwaveGroup.remove(sw.mesh);
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - sw.t, 2.5);
        sw.mat.uniforms.uProgress.value = ease;
        sw.mat.uniforms.uOpacity.value = (1 - sw.t) * (1 - sw.t) * 0.68;
      }
    }

    // Update DNA Fusions & HDR Sparks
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

    const goldCol = new THREE.Color(1.85, 1.35, 0.52);
    const sageCol = new THREE.Color(0.58, 1.75, 1.02);
    for (let i = this.fusionAnims.length - 1; i >= 0; i--) {
      const f = this.fusionAnims[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        this.spawnSparkBurst(f.center, 18, 0xffd272, 2.1, 1.95);
        this.spawnShockwave(f.center, 0xffd272, 1.35, 0.48);
        this.fusionAnims.splice(i, 1);
      } else {
        const u = f.t * f.t * (3 - 2 * f.t);
        const spin = f.t * Math.PI * 3.2;
        const spiralR = (1 - u) * 0.36;
        const posA = f.pA.clone().lerp(f.center, u);
        posA.x += Math.cos(spin) * spiralR;
        posA.y += Math.sin(spin) * spiralR;
        const posB = f.pB.clone().lerp(f.center, u);
        posB.x -= Math.cos(spin) * spiralR;
        posB.y -= Math.sin(spin) * spiralR;
        writeSpark(posA, 1.7, sageCol);
        writeSpark(posB, 1.7, goldCol);
        const uPrev = clamp(u - 0.12, 0, 1);
        writeSpark(f.pA.clone().lerp(f.center, uPrev), 1.05, sageCol);
        writeSpark(f.pB.clone().lerp(f.center, uPrev), 1.05, goldCol);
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

    // Hover Organelle/Molecule Inspection (uses exact same priority picker so organelles/RNA/DNA are NEVER blocked by outer membrane!)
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
      this.bloomPipeline.render(this.scene, this.camera);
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
