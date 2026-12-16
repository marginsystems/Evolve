import * as THREE from "../vendor/three.module.min.js";
import {
  EVOLVE_BOUNCE_GLSL,
  bakeBounceLightInSlices,
  createBounceArrival,
  createBounceUniforms,
  installBounceVolume,
  setBounceStrength,
  setBounceWetness,
} from "./bounce-light.js";
import {
  buildSculptedDnaGeometry,
  buildSculptedRnaGeometry,
  createBenthicEnvironment,
  createSculptedBiopolymerMaterial,
} from "./molecular-geo.js";
import { OpticalMicroscopePipeline } from "./optical-post.js";
import { BenthicTwistsController } from "./owa-twists.js";

/* ==========================================================================
   EVOLVE — ACT 1 AAA DARKFIELD-DIC OPTICAL MICROSCOPY & BOUNCE-LIGHT ENGINE (v2.7.0)
   - WebGL2 4x MSAA HalfFloat HDR + Resolved Depth SSAO + Guarded Multi-Mip Bloom
   - Khronos/Three.js r170 AgX Filmic Tone Mapping + Coastline coastGrade()
   - Baked 2.5D Paged Bounce-Light Volume (synced from marginsystems/bounce-light)
   - True Sculpted 3D Antiparallel B-DNA Double Helices & 3D RNA Ribonucleotide Ribbons
   - Rich Benthic Hydrothermal Vent Environment, Water Caustics & Atmospheric Side Fog
   - Viscous Low-Reynolds-Number Stokes Cytoplasmic Flow + Brownian Micro-Tremor
   ========================================================================== */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep01 = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOutCubic = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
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
  golgi: "GOLGI APPARATUS · Click to inspect · Layered membrane cisternae sorting & cycling RNA",
  vesicle: "PLASTID / VACUOLE · Click to inspect · Refractive organelle vacuole & catalytic granules",
  er: "ROUGH ER · Click to inspect · Lacy ribosome-studded cisternae expanding genetic storage",
  dna: "B-DNA DOUBLE HELIX · Click to inspect · Supercoiled antiparallel chromatin polymer",
  rna: "RNA STRAND · Click to inspect · Single-stranded ribonucleotide biopolymer filament",
  daughter: "BLASTOMERE · Click to inspect · Mitotic daughter cell tethered in developing colony",
  membrane: "PHOSPHOLIPID BILAYER · Click to inspect · Selective refractive double lipid membrane",
  nutrient: "LIPID NUTRIENT DROPLET · Click to engulf (+1 RNA via endocytosis)",
  cluster: "LIPID MICELLE CLUSTER · Click for double endocytosis (+2 RNA burst!)",
  phage: "BACTERIOPHAGE · Click to lyse (+2 DNA) before it siphons RNA from your membrane!",
  plasmid: "ANCIENT PLASMID · Click to absorb & draft a permanent Adaptive Genetic Mutation!",
};

const ACTION_BIO_REASONS = {
  "evolution-rna": "RNA SYNTHESIS · Engulf dissolved ribonucleotides (+1 RNA) to fuel DNA folding & cellular assembly",
  "evolution-dna": "BASE-PAIR HYBRIDIZATION · Zip 2 RNA strands into 1 stable B-DNA double helix (unlocks Organelles & Nucleus)",
  "evolution-membrane": "BILAYER ASSEMBLY · Fuse phospholipid vesicles to expand plasma membrane (+5 RNA storage capacity)",
  "evolution-organelles": "ENDOMEMBRANE BUDDING · Grow Golgi & secretory vesicles to synthesize RNA automatically every second",
  "evolution-nucleus": "NUCLEAR ENVELOPE · Condense chromatin into a double-membraned vault transcribing DNA automatically",
  "evolution-eukaryotic_cell": "ROUGH ER LABYRINTH · Unfurl ribosome-studded perinuclear cisternae boosting RNA & DNA capacity",
  "evolution-mitochondria": "ENDOSYMBIOSIS & FISSION · Power oxidative ATP metabolism (+20% cellular activity per mitochondrion)",
  "evolution-sexual_reproduction": "MEIOTIC RECOMBINATION · Evolve diploid genetic exchange to unlock multicellular lineages",
  "evolution-phagocytosis": "ANIMALIA LINEAGE · Develop active ciliary motility & phagocytic engulfment",
  "evolution-chloroplasts": "PLANTAE LINEAGE · Acquire chlorophyll thylakoid plastids to harvest transmitted light",
  "evolution-chitin": "FUNGI LINEAGE · Reinforce the outer envelope with a resilient fibrous chitin wall",
  "evolution-multicellular": "MITOTIC CLEAVAGE · Divide into tethered daughter blastomeres forming a living multicellular colony",
};

function getBioDetails(kind, s, availNutrients, maxPool) {
  const rateFmt = (v) => (v === 0 ? "0/s" : `${v > 0 ? "+" : ""}${v.toFixed(v % 1 ? 1 : 0)}/s`);
  switch (kind) {
    case "rna":
      return {
        kicker: "NUCLEIC ACID · INTRACELLULAR",
        title: "RNA Strand",
        accent: "sage",
        desc: "Single-stranded ribonucleic acid filament folded from dissolved prebiotic nucleotides. Serves as both the earliest genetic messenger and catalyst for cellular assembly.",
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
        desc: "Supercoiled twin sugar-phosphate backbones linked by complementary base pairs. Stores stable hereditary blueprints required for complex cellular structures.",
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
        foot: "Each Membrane fuses fresh lipid vesicles into the bilayer and raises RNA storage by +5.",
      };
    case "golgi":
      return {
        kicker: "ORGANELLE · BIOSYNTHESIS",
        title: "Golgi Apparatus",
        accent: "amber",
        desc: "Curved stack of flattened translucent membrane cisternae that sorts, modifies, and buds enzymatic vesicles across the cytoplasm.",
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
        desc: "Refractive lipid-bound vacuole and pigment granule carrying catalytic precursors that continuously replenish intracellular RNA.",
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
        desc: "Double-membraned nuclear envelope enclosing mottled heterochromatin granules and a dense refractive spherical nucleolus.",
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
        desc: "Concentric lacy membrane cisternae studded with microscopic ribosomes wrapping the nuclear envelope to translate proteins and expand genetic capacity.",
        stats: [
          ["Eukaryotic Cells", `×${s.eukaryotic}`],
          ["DNA Capacity", `${s.dnaMax}`],
        ],
        foot: "Each Eukaryotic Cell upgrade unfurls richer lamellar tiers and boosts storage ceilings.",
      };
    case "mito":
      return {
        kicker: "ORGANELLE · BIOENERGETICS",
        title: "Mitochondrion",
        accent: "terracotta",
        desc: "Endosymbiotic powerhouse whose densely folded inner lamellar cristae drive oxidative phosphorylation, dividing by binary fission as metabolism scales.",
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
        desc: "Chlorophyll-rich plastid packed with stacked thylakoid grana capturing transmitted light to synthesize organic fuel.",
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
    case "cluster":
      return {
        kicker: "EXTRACELLULAR · LIPID EMULSION",
        title: "Lipid Micelle Cluster",
        accent: "amber",
        desc: "Coalesced doublet of high-refractive-index ribonucleotide lipid droplets suspended in the wet-mount slide. Click to trigger double endocytosis for +2 RNA.",
        stats: [
          ["Slide Pool", `${availNutrients} / ${maxPool}`],
          ["Burst Yield", "+2 RNA"],
        ],
        foot: "Watch for golden twin-droplet doublets drifting across the slide as hydrothermal vents erupt.",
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
    return { stage: `${sp} · Slide Archive`, mode: "DARKFIELD DIC", baseMag: 220 };
  }
  if (s.evoTier >= 4) return { stage: "Multicellular Blastula", mode: "DARKFIELD DIC", baseMag: 200 };
  if (s.evoTier >= 3) {
    const map = { animal: "Phagocytic Eukaryote", plant: "Photosynthetic Eukaryote", fungi: "Chitinous Eukaryote" };
    return { stage: map[s.kingdom] || "Specialized Eukaryote", mode: "DARKFIELD DIC", baseMag: 320 };
  }
  if (s.evoTier >= 2) return { stage: "Mitotic Diploid Cell", mode: "DARKFIELD DIC", baseMag: 360 };
  if (s.mitochondria > 0) return { stage: "Energetic Eukaryote", mode: "DARKFIELD DIC", baseMag: 420 };
  if (s.eukaryotic > 0) return { stage: "Eukaryotic Cell", mode: "DARKFIELD DIC", baseMag: 460 };
  if (s.nucleus > 0) return { stage: "Nucleated Cell", mode: "DARKFIELD DIC", baseMag: 500 };
  if (s.organelles > 0) return { stage: "Prokaryotic Protocell", mode: "DARKFIELD DIC", baseMag: 540 };
  if (s.membranes > 0) return { stage: "Lipid Protocell", mode: "DARKFIELD OIL", baseMag: 580 };
  if (s.dna > 0) return { stage: "Primordial Nucleic Soup", mode: "DARKFIELD OIL", baseMag: 630 };
  return { stage: "Primordial Wet-Mount", mode: "DARKFIELD OIL", baseMag: 600 };
};

/* OpticalMicroscopePipeline imported from ./optical-post.js */

/* ---------- Helper Geometries ---------- */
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
  const geo = new THREE.TubeGeometry(curve, 10, 0.010, 5, false);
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

// Gently pillowed 3D biological specimen relief geometry (adds true 3D tilt depth to 1000× photogrammetry plates!)
function buildOrganicReliefGeo(width, height, segs = 12, dome = 0.07) {
  const geo = new THREE.PlaneGeometry(width, height, segs, segs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / (width * 0.5);
    const ny = pos.getY(i) / (height * 0.5);
    const r2 = Math.min(1, nx * nx + ny * ny);
    pos.setZ(i, (1 - r2) * dome);
  }
  geo.computeVertexNormals();
  return geo;
}

/* ==========================================================================
   SHARED 2.5D BAKED BOUNCE-LIGHT UNIFORMS + AAA DARKFIELD-DIC OPTICAL SHADERS
   ========================================================================== */

const BOUNCE_UNIFORMS = createBounceUniforms({
  diffuseGain: 1.38,
  ambientFloor: 0.14,
  specularGain: 0.68,
  wetSpecularBoost: 1.55,
  wetRoadSheen: 0.58,
  clearcoatGain: 0.78,
});

// Soft grounded cytoplasmic contact Ambient Occlusion shadow disc underneath organelles
const _sharedAoQuadGeo = new THREE.PlaneGeometry(1.0, 1.0);
function createContactAoMesh(width, height, opacity = 0.44, zOffset = -0.055) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        if (d > 1.0) discard;
        float falloff = smoothstep(1.0, 0.12, d);
        float a = falloff * falloff * uOpacity;
        gl_FragColor = vec4(0.014, 0.032, 0.028, a);
      }
    `,
  });
  const m = new THREE.Mesh(_sharedAoQuadGeo, mat);
  m.scale.set(width, height, 1);
  m.position.set(0.055, -0.055, zOffset);
  m.renderOrder = 2;
  return m;
}

// 2. 1000x Photogrammetry Organelle Relief Material (Bounce-lit + Oblique Key/Rim + ATP/Chlorophyll Glow + Drp1 Pinch!)
function createOrganellePhotoMaterial(
  tex,
  {
    opacity = 0.96,
    wobbleAmp = 0.014,
    pulseAmp = 0.0,
    radialUnfurl = false,
    innerHole = 0.0,
    tint = 0xffffff,
    emissiveTint = 0x000000,
    emissiveGain = 0.0,
    rimColor = 0x7ad4b6,
    rimStrength = 0.28,
  } = {}
) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      ...BOUNCE_UNIFORMS,
      tMap: { value: tex },
      uTime: { value: 0 },
      uPhase: { value: Math.random() * 6.28 },
      uOpacity: { value: opacity },
      uWobbleAmp: { value: wobbleAmp },
      uPulseAmp: { value: pulseAmp },
      uUnfurl: { value: 1.0 },
      uRadialUnfurl: { value: radialUnfurl ? 1.0 : 0.0 },
      uInnerHole: { value: innerHole },
      uPinch: { value: 0.0 },
      uFlash: { value: 0.0 },
      uTint: { value: new THREE.Color(tint) },
      uEmissiveTint: { value: new THREE.Color(emissiveTint) },
      uEmissiveGain: { value: emissiveGain },
      uRimCol: { value: new THREE.Color(rimColor) },
      uRimStrength: { value: rimStrength },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPhase;
      uniform float uWobbleAmp;
      uniform float uPulseAmp;
      uniform float uPinch;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      void main() {
        vUv = uv;
        vec3 p = position;
        if (uPinch > 0.001) {
          float waist = exp(-pow(p.x * 4.6, 2.0));
          p.y *= (1.0 - uPinch * 0.66 * waist);
          p.x *= (1.0 + uPinch * 0.24);
        }
        float w1 = sin(p.x * 3.8 + uTime * 1.1 + uPhase) * cos(p.y * 3.6 - uTime * 0.9 + uPhase) * uWobbleAmp;
        float breathe = 1.0 + sin(uTime * 1.5 + uPhase) * uPulseAmp;
        p.xy *= breathe;
        p.x += w1;
        p.y += cos(p.x * 3.4 - uTime * 0.95 + uPhase) * uWobbleAmp * 0.8;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform sampler2D tMap;
      uniform float uTime;
      uniform float uPhase;
      uniform float uOpacity;
      uniform float uUnfurl;
      uniform float uRadialUnfurl;
      uniform float uInnerHole;
      uniform float uPinch;
      uniform float uFlash;
      uniform vec3 uTint;
      uniform vec3 uEmissiveTint;
      uniform float uEmissiveGain;
      uniform vec3 uRimCol;
      uniform float uRimStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      void main() {
        vec4 s = texture2D(tMap, vUv);
        if (s.a < 0.012) discard;

        // Adaptive subtle unsharp micro-detail keeps cristae, ER ribosomes & nuclear pores crisp at 360% zoom!
        vec3 sBlur = (
          texture2D(tMap, vUv + vec2(0.0026, 0.0)).rgb +
          texture2D(tMap, vUv - vec2(0.0026, 0.0)).rgb +
          texture2D(tMap, vUv + vec2(0.0, 0.0026)).rgb +
          texture2D(tMap, vUv - vec2(0.0, 0.0026)).rgb
        ) * 0.25;
        vec3 sharpRgb = clamp(s.rgb + (s.rgb - sBlur) * 0.45, vec3(0.0), vec3(1.2));

        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);

        float unfurlMask = 1.0;
        float growthCrest = 0.0;
        if (uRadialUnfurl > 0.5 && uUnfurl < 0.999) {
          float front = mix(uInnerHole, 1.08, uUnfurl);
          unfurlMask = smoothstep(front + 0.14, front - 0.06, r);
          growthCrest = exp(-pow((r - front) / 0.055, 2.0)) * (1.0 - uUnfurl) * 0.55;
        } else if (uUnfurl < 0.999) {
          unfurlMask = smoothstep(0.0, 1.0, uUnfurl);
        }

        // World-space procedural cellular micro-membrane relief (infinitely sharp at 360% magnification!)
        vec2 mp = vWorldPos.xy * 11.5;
        float mA = sin(mp.x * 1.7 + cos(mp.y * 1.9 + uPhase)) * cos(mp.y * 1.6 - sin(mp.x * 1.5));
        float mB = sin(mp.x * 3.9 - mp.y * 3.4 + uPhase * 2.0) * 0.45;
        float microGrain = (mA * 0.65 + mB * 0.35);
        vec3 N = normalize(vWorldNormal + vec3(
          cos(mp.x * 1.7 + mp.y * 1.2) * 0.16,
          sin(mp.y * 1.6 - mp.x * 1.3) * 0.16,
          0.0
        ));
        vec3 V = normalize(vViewDirW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.5);

        // Cohesive darkfield-translucent organelle tone harmonized with deep jade-emerald cytosol
        vec3 baseCol = max(sharpRgb, vec3(0.0)) * uTint * (0.94 + microGrain * 0.08);
        vec3 Lkey = normalize(vec3(-0.56, 0.58, 0.59));
        float keyDiff = 0.52 + 0.58 * max(dot(N, Lkey), 0.0);
        vec3 H = normalize(Lkey + V);
        float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.32 * (0.78 + 0.22 * microGrain);

        // Baked 2.5D Paged Bounce Light (catches warm ATP / hydrothermal amber & emerald bounce!)
        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, N, V, baseCol, 0.30, 0.95, bDiff, bSpec);

        // Curved-dome peripheral AO tuck + subtle jade fluid absorption at outer membrane edge
        float rimAo = mix(0.56, 1.0, smoothstep(0.96, 0.34, r));
        vec3 col = baseCol * vec3(0.56, 0.64, 0.58) * keyDiff * rimAo
                 + bDiff * 0.62
                 + vec3(0.92, 0.98, 0.90) * spec
                 + bSpec * 0.72
                 + uRimCol * fresnel * (uRimStrength * 1.15);

        // Living bioenergetic inner glow (ATP mitochondrial cristae / chlorophyll thylakoids!)
        if (uEmissiveGain > 0.001) {
          float pulse = 0.84 + 0.16 * sin(uTime * 2.1 + uPhase);
          float lumaTex = dot(sharpRgb, vec3(0.3, 0.55, 0.15));
          float coreMask = smoothstep(0.88, 0.18, r);
          col += uEmissiveTint * uEmissiveGain * 0.78 * pulse * coreMask * (0.45 + 0.75 * lumaTex);
        }

        if (uPinch > 0.01) {
          float septum = exp(-pow(c.x * 7.0, 2.0)) * uPinch;
          float septumEdge = exp(-pow((abs(c.x) - 0.07) * 14.0, 2.0)) * uPinch;
          col = mix(col, vec3(0.14, 0.08, 0.03), septum * 0.68);
          col += vec3(1.15, 0.92, 0.52) * septumEdge * 0.48;
        }
        col += vec3(0.85, 0.96, 0.76) * growthCrest;
        col += vec3(0.96, 0.88, 0.62) * uFlash * 0.34;

        float alpha = s.a * uOpacity * unfurlMask;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// 3. Glowing Golden-Amber Refractive Lipid Nutrient Droplet (IOR=1.47 ball-lens + bounce light + HDR caustic core!)
function createOpticalLipidDropletMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      ...BOUNCE_UNIFORMS,
      uTime: { value: 0 },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      void main() {
        vec3 p = position;
        float wobble = sin(p.x * 8.0 + uTime * 1.8) * cos(p.y * 8.0 - uTime * 1.5) * 0.010;
        vec3 displaced = p + normal * wobble;
        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vec4 mvPos = viewMatrix * wp;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        vNormalV = normalize(normalMatrix * normal);
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);

        vec3 richGold = vec3(0.95, 0.72, 0.16);
        vec3 deepAmber = vec3(0.28, 0.16, 0.03);
        vec3 causticCream = vec3(1.55, 1.32, 0.72);

        float grad = clamp(0.42 + dic * 0.42 + ndv * 0.34, 0.0, 1.0);
        vec3 body = mix(deepAmber, richGold, grad);
        float lensFocus = pow(clamp(ndv * 0.80 + dic * 0.38, 0.0, 1.0), 2.8);
        body = mix(body, causticCream, lensFocus * 0.82);

        // Luminous iridescent darkfield refraction rim (replaces dark flat ring on deep backdrop!)
        float fresnel = pow(1.0 - ndv, 2.8);
        vec3 rimGlow = vec3(1.38, 1.05, 0.42) * fresnel * (0.72 + max(dic, 0.0) * 0.45);

        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, normalize(vWorldNormal), normalize(vViewDirW), richGold, 0.14, 1.15, bDiff, bSpec);

        float spec = pow(max(dot(N, normalize(vec3(uDicDir * 0.72, 0.70))), 0.0), 34.0);
        vec3 col = body + bDiff * 0.55 + bSpec + rimGlow + vec3(1.25, 1.15, 0.68) * spec;

        gl_FragColor = vec4(col, 0.98);
      }
    `,
  });
}

// 4. Living Iridescent Bio-Glass Cell Plasma Membrane Envelope (Bounce-lit + Clearcoat Fresnel + Double Bilayer!)
function createDICMembraneMaterial({
  tint = new THREE.Color(0x6fb89e),
  beckeColor = new THREE.Color(0x0c1e1b),
  highlightColor = new THREE.Color(0xd8f6e8),
  centerAlpha = 0.03,
  edgeAlpha = 0.95,
  wobbleAmp = 0.90,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      ...BOUNCE_UNIFORMS,
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uUpgradeWave: { value: 0 },
      uMemLevel: { value: 1.0 },
      uCrystallize: { value: 1.0 },
      uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
      uRippleAmp: { value: 0 },
      uRippleTime: { value: 0 },
      uCupPos: { value: new THREE.Vector3(1, 0, 0) },
      uCupDepth: { value: 0 },
      uTint: { value: tint },
      uBeckeCol: { value: beckeColor },
      uHighCol: { value: highlightColor },
      uCenterAlpha: { value: centerAlpha },
      uEdgeAlpha: { value: edgeAlpha },
      uWobbleAmp: { value: wobbleAmp },
      uFlash: { value: 0 },
      uWarnFlash: { value: 0 },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform float uUpgradeWave;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;
      uniform float uRippleTime;
      uniform vec3 uCupPos;
      uniform float uCupDepth;
      uniform float uWobbleAmp;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying vec3 vLocalPos;
      varying float vAng;

      void main() {
        vec3 p = position;
        p.x += sin(p.y * 1.85 + 0.55) * 0.062 + cos(p.y * 3.1 - 0.4) * 0.024;
        p.y += cos(p.x * 1.65 - 0.35) * 0.048 - sin(p.x * 2.8 + 0.7) * 0.020;

        float ang = atan(p.y, p.x);
        vAng = ang;

        float w1 = sin(p.x * 2.4 + uTime * 0.75) * cos(p.y * 2.2 - uTime * 0.65) * 0.030;
        float w2 = sin(p.y * 4.1 + p.z * 3.4 + uTime * 1.05) * 0.013;
        float breathe = sin(uTime * 0.95) * 0.010 + uPulse * 0.032;

        float upWave = (sin(ang * 5.0 - uTime * 9.5) * 0.034 + cos(ang * 8.0 + uTime * 7.2) * 0.018) * uUpgradeWave;

        float dRip = distance(normalize(p), normalize(uRipplePos));
        float rip = sin(dRip * 8.5 - uRippleTime * 7.5) * exp(-dRip * 2.1) * uRippleAmp * 0.045;

        float rXY = length(p.xy);
        vec2 pDir = p.xy / max(rXY, 1e-4);
        vec2 cDir = normalize(uCupPos.xy + vec2(1e-4));
        float angCup = acos(clamp(dot(pDir, cDir), -1.0, 1.0));
        float rimWeight = smoothstep(0.35, 0.92, rXY);
        float cupPocket = -exp(-pow(angCup / 0.30, 2.0)) * 0.145 * uCupDepth * rimWeight;
        float cupLips = exp(-pow((angCup - 0.44) / 0.22, 2.0)) * 0.022 * uCupDepth * rimWeight;

        float disp = (w1 + w2 + breathe) * uWobbleAmp + rip + upWave + cupPocket + cupLips;
        vec3 displaced = p + normal * disp;
        vLocalPos = displaced;

        vec3 nPerturb = normalize(normal + vec3(
          cos(p.x * 2.4 + uTime * 0.75) * 0.05 * uWobbleAmp,
          -sin(p.y * 2.2 - uTime * 0.65) * 0.05 * uWobbleAmp,
          sin(p.z * 3.6 + uTime * 0.9) * 0.03 * uWobbleAmp
        ));
        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vec4 mvPos = viewMatrix * wp;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * nPerturb);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        vNormalV = normalize(normalMatrix * nPerturb);
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform float uTime;
      uniform float uUpgradeWave;
      uniform float uMemLevel;
      uniform float uCrystallize;
      uniform vec3 uTint;
      uniform vec3 uBeckeCol;
      uniform vec3 uHighCol;
      uniform float uCenterAlpha;
      uniform float uEdgeAlpha;
      uniform float uFlash;
      uniform float uWarnFlash;
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying vec3 vLocalPos;
      varying float vAng;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);
        float fresnel = pow(1.0 - ndv, 3.0);

        float lvl = clamp((uMemLevel - 1.0) / 5.0, 0.0, 1.0);
        float rimThick = mix(0.24, 0.34, lvl);

        float innerBright = exp(-pow((ndv - (rimThick + 0.05)) / 0.085, 2.0));
        float secondLeaflet = exp(-pow((ndv - (rimThick + 0.13)) / 0.035, 2.0)) * lvl * 0.58;
        float beckeBand = smoothstep(rimThick, 0.10, ndv) * smoothstep(0.0, 0.055, ndv);
        float outerRim = smoothstep(0.24, 0.02, ndv);

        float micro = sin(vLocalPos.x * 42.0 + vLocalPos.y * 34.0 + uTime * 0.3) * 0.5 + 0.5;
        vec3 col = uTint * 0.62;

        // Luminous iridescent glass-lipid outer bilayer (catches darkfield rim light & HDR shimmer!)
        col = mix(col, uHighCol * 1.15, innerBright * (0.48 + max(dic, 0.0) * 0.44));
        col = mix(col, uBeckeCol, beckeBand * 0.56);
        col = mix(col, uHighCol * 0.72, secondLeaflet * 0.65);

        // Thin-film iridescent aquamarine-emerald outer Fresnel aura
        vec3 iridOuter = mix(vec3(0.32, 0.78, 0.68), vec3(1.18, 1.24, 1.02), smoothstep(-0.35, 0.55, dic));
        col = mix(col, iridOuter, outerRim * 0.82);

        // Crisp oblique wet-membrane dome highlight + Baked 2.5D Bounce Light!
        vec3 Nw = normalize(vWorldNormal);
        vec3 Vw = normalize(vViewDirW);
        vec3 Lkey = normalize(vec3(-0.56, 0.58, 0.59));
        float domeSpec = pow(max(dot(Nw, normalize(Lkey + Vw)), 0.0), 42.0) * 0.55;
        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, Nw, Vw, uTint, 0.16, 1.25, bDiff, bSpec);
        col += bDiff * 0.65 + bSpec * 1.35 + vec3(0.85, 0.96, 0.88) * domeSpec + iridOuter * fresnel * 0.42;

        // Luminous traveling lipid-fusion wave around the rim on Membrane upgrade!
        float shimmerWave = (0.5 + 0.5 * sin(vAng * 4.0 - uTime * 10.0)) * uUpgradeWave;
        col += vec3(1.15, 1.32, 0.96) * shimmerWave * (innerBright * 0.85 + outerRim * 0.72);

        col = mix(col, vec3(0.45, 0.95, 0.62), uFlash * (0.14 + outerRim * 0.45));
        col = mix(col, vec3(1.18, 0.72, 0.24), uWarnFlash * (0.18 + outerRim * 0.62));

        float rimMask = max(max(beckeBand * 0.85, outerRim * 0.92), secondLeaflet * 0.62);
        float alpha = mix(uCenterAlpha + domeSpec * 0.22, uEdgeAlpha, clamp(rimMask + innerBright * 0.48 + fresnel * 0.35, 0.0, 1.0));
        alpha *= (0.94 + micro * 0.06) * uCrystallize;
        alpha = clamp(alpha + (uFlash + uWarnFlash + shimmerWave * 0.4) * 0.14, 0.0, 0.96);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// 5. Infinite-Resolution Volumetric Multi-Layer Parallax Living Cytosol (Razor-Sharp at 360%+ Zoom!)
function createDICCytoplasmMaterial(_unusedCytoTex, opacityScale = 0.94, tintHex = 0xcfdcc8) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      ...BOUNCE_UNIFORMS,
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uUpgradeWave: { value: 0 },
      uCrystallize: { value: 1.0 },
      uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
      uRippleAmp: { value: 0 },
      uRippleTime: { value: 0 },
      uCupPos: { value: new THREE.Vector3(1, 0, 0) },
      uCupDepth: { value: 0 },
      uWobbleAmp: { value: 0.90 },
      uOpacity: { value: opacityScale },
      uTint: { value: new THREE.Color(tintHex) },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform float uUpgradeWave;
      uniform vec3 uRipplePos;
      uniform float uRippleAmp;
      uniform float uRippleTime;
      uniform vec3 uCupPos;
      uniform float uCupDepth;
      uniform float uWobbleAmp;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying vec3 vLocalPos;
      void main() {
        vec3 p = position;
        p.x += sin(p.y * 1.85 + 0.55) * 0.062 + cos(p.y * 3.1 - 0.4) * 0.024;
        p.y += cos(p.x * 1.65 - 0.35) * 0.048 - sin(p.x * 2.8 + 0.7) * 0.020;

        float ang = atan(p.y, p.x);
        float w1 = sin(p.x * 2.4 + uTime * 0.75) * cos(p.y * 2.2 - uTime * 0.65) * 0.030;
        float w2 = sin(p.y * 4.1 + p.z * 3.4 + uTime * 1.05) * 0.013;
        float breathe = sin(uTime * 0.95) * 0.010 + uPulse * 0.032;
        float upWave = (sin(ang * 5.0 - uTime * 9.5) * 0.034 + cos(ang * 8.0 + uTime * 7.2) * 0.018) * uUpgradeWave;

        float dRip = distance(normalize(p), normalize(uRipplePos));
        float rip = sin(dRip * 8.5 - uRippleTime * 7.5) * exp(-dRip * 2.1) * uRippleAmp * 0.045;
        float rXY = length(p.xy);
        vec2 pDir = p.xy / max(rXY, 1e-4);
        vec2 cDir = normalize(uCupPos.xy + vec2(1e-4));
        float angCup = acos(clamp(dot(pDir, cDir), -1.0, 1.0));
        float rimWeight = smoothstep(0.35, 0.92, rXY);
        float cupPocket = -exp(-pow(angCup / 0.30, 2.0)) * 0.145 * uCupDepth * rimWeight;
        float cupLips = exp(-pow((angCup - 0.44) / 0.22, 2.0)) * 0.022 * uCupDepth * rimWeight;
        vec3 displaced = p + normal * ((w1 + w2 + breathe) * uWobbleAmp + rip + upWave + cupPocket + cupLips);
        vLocalPos = displaced;
        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vec4 mvPos = viewMatrix * wp;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * (-normal));
        vViewDirW = normalize(cameraPosition - wp.xyz);
        vNormalV = normalize(normalMatrix * (-normal));
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform float uTime;
      uniform float uOpacity;
      uniform float uCrystallize;
      uniform vec3 uTint;
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying vec3 vLocalPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      vec2 hash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbmCyto2(vec2 p) {
        const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        p = mat2(0.798, -0.602, 0.602, 0.798) * p;
        float v = 0.64 * vnoise(p);
        p = rot * p * 2.09 + vec2(3.7, -5.1);
        v += 0.36 * vnoise(p);
        return v;
      }
      float fbmCyto3(vec2 p) {
        const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        p = mat2(0.798, -0.602, 0.602, 0.798) * p;
        float v = 0.54 * vnoise(p);
        p = rot * p * 2.09 + vec2(3.7, -5.1);
        v += 0.30 * vnoise(p);
        p = rot * p * 2.11 + vec2(-4.2, 2.9);
        v += 0.16 * vnoise(p);
        return v;
      }

      // Razor-sharp Voronoi actin / microtubule cytoskeletal web (continuous fwidth anti-aliasing, zero grid seams!)
      float actinWeb(vec2 p, float t) {
        float px = max(fwidth(p.x), fwidth(p.y));
        vec2 n = floor(p);
        vec2 f = fract(p);
        float d1 = 8.0;
        float d2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 h = hash22(n + g);
            vec2 o = 0.5 + 0.38 * sin(t * 0.28 + 6.2831 * h);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < d1) {
              d2 = d1;
              d1 = d;
            } else if (d < d2) {
              d2 = d;
            }
          }
        }
        float edge = sqrt(d2) - sqrt(d1);
        float fw = max(px * 1.35, 0.008);
        return smoothstep(0.068 + fw, max(0.004, 0.014 - fw * 0.4), edge);
      }

      // Fast 1-tap analytical 3D spherical micro-vesicle & ribosome layer (continuous fwidth, zero grid seams, 9x faster!)
      vec4 microVesicleLayer(vec2 p, float t, float seedOff, float densityCut, float minR, float maxR, vec3 Lkey, vec3 V) {
        // Continuous pixel width BEFORE fract() completely eliminates 2x2 quad boundary grid hairlines!
        float fw = max(max(fwidth(p.x), fwidth(p.y)) * 1.15, 0.003);
        vec2 cell = floor(p);
        vec2 f = fract(p);
        float presence = hash21(cell * 1.37 + seedOff * 2.1);
        if (presence < densityCut) return vec4(0.0);

        vec2 rnd = hash22(cell + seedOff);
        vec2 drift = 0.045 * vec2(sin(t * 0.65 + rnd.x * 6.28), cos(t * 0.58 + rnd.y * 6.28));
        // Confined to [0.27..0.73] with rad <= 0.21 so every sphere fits strictly inside its cell with zero clipping!
        vec2 center = mix(vec2(0.31), vec2(0.69), rnd) + drift;
        vec2 delta = f - center;
        float rad = mix(minR, maxR, hash21(cell * 2.71 + seedOff));
        float dist = length(delta);
        if (dist > rad + fw * 1.5) return vec4(0.0);

        float mask = smoothstep(rad + fw, max(0.0, rad - fw), dist);
        vec2 nXY = delta / max(rad, 1e-4);
        float nZ = sqrt(max(0.02, 1.0 - min(0.98, dot(nXY, nXY))));
        vec3 Ns = normalize(vec3(nXY, nZ));
        float ndl = max(dot(Ns, Lkey), 0.0);
        float spec = pow(max(dot(Ns, normalize(Lkey + V)), 0.0), 34.0);
        float rim = pow(1.0 - nZ, 2.2);

        float warmPick = hash21(cell * 4.13 + seedOff);
        vec3 base = warmPick > 0.78
          ? vec3(0.32, 0.25, 0.08)
          : mix(vec3(0.05, 0.24, 0.19), vec3(0.11, 0.34, 0.27), rnd.x);
        vec3 sCol = base * (0.34 + 0.92 * ndl)
                  + vec3(0.36, 0.82, 0.68) * rim * 0.38
                  + vec3(0.95, 1.0, 0.88) * spec * 0.72;
        float a = mask * mix(0.42, 0.78, rim * 0.55 + ndl * 0.45);
        return vec4(sCol * a, a);
      }

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        vec3 Vw = normalize(vViewDirW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);
        vec3 Lkey = normalize(vec3(-0.56, 0.58, 0.59));

        // World-space coordinates keep intracellular micro-biology consistent across cell growth & razor-sharp at 360%+ zoom!
        vec2 wp = vWorldPos.xy;
        vec2 swirl = vec2(sin(uTime * 0.14 + wp.y * 0.45), cos(uTime * 0.12 - wp.x * 0.45)) * 0.06;

        // 3D parallax tangent offsets (depth-layered fluid volume inside the curved membrane!)
        vec2 pDeep = wp * 1.45 + swirl * 0.6 + Vw.xy * 0.34;
        vec2 pMid  = wp * 1.15 + swirl * 1.0 + Vw.xy * 0.18;
        vec2 pVes1 = mat2(0.86, -0.51, 0.51, 0.86) * (wp * 3.25 + swirl * 1.3 + Vw.xy * 0.12);
        vec2 pVes2 = mat2(0.54, 0.84, -0.84, 0.54) * (wp * 7.60 - swirl * 0.9 + Vw.xy * 0.05);

        // Mid-layer domain-warped volumetric protoplasm & fast analytical liquid micro-normals
        vec2 q = vec2(fbmCyto2(pMid * 0.75 + vec2(1.4, -2.3)), fbmCyto2(pMid * 0.75 + vec2(-3.1, 4.7))) - 0.5;
        vec2 mp = pMid + q * 0.85;
        float hC = fbmCyto3(mp * 1.25 + vec2(uTime * 0.025, -uTime * 0.018));
        float fwM = max(abs(dFdx(mp.x)) + abs(dFdy(mp.y)), 0.0025);
        vec2 dH = clamp(vec2(dFdx(hC), dFdy(hC)) / fwM, vec2(-2.4), vec2(2.4));
        vec3 liquidN = normalize(normalize(vWorldNormal) + vec3(-dH.x * 0.12, -dH.y * 0.12, 0.0));

        // Refracted intracellular condenser caustic shimmer (harmonizes with ocean caustics outside!)
        float caustA = abs(fbmCyto2(mp * 1.6 + vec2(uTime * 0.055, -uTime * 0.04)) * 2.0 - 1.0);
        float caustB = abs(vnoise(mp * 2.35 + vec2(-uTime * 0.045, uTime * 0.05) + 3.4) * 2.0 - 1.0);
        float innerCaustic = pow(clamp(1.0 - min(caustA, caustB), 0.0, 1.0), 4.6);

        // Cohesive deep translucent living jade-emerald cytosol (never muddy flat oatmeal!)
        vec3 deepCavity   = vec3(0.012, 0.048, 0.044);
        vec3 livingJade   = vec3(0.036, 0.132, 0.102);
        vec3 backlitHeart = vec3(0.074, 0.205, 0.140);
        float innerBowl = smoothstep(0.04, 0.72, ndv);
        vec3 gelCol = mix(deepCavity, livingJade, 0.25 + 0.75 * hC);
        gelCol = mix(gelCol, backlitHeart, smoothstep(0.32, 0.82, hC) * innerBowl * 0.65);
        gelCol *= mix(vec3(1.0), uTint, 0.45);

        // Translucent hyaline aquamarine ectoplasm collar hugging the inner membrane wall
        float ectoplasm = smoothstep(0.42, 0.08, ndv);
        gelCol = mix(gelCol, vec3(0.042, 0.175, 0.158), ectoplasm * 0.58);

        // Layer 1: Deep translucent cytoskeletal actin / microtubule lattice (Voronoi + derived ridged filament sheen!)
        float web1 = actinWeb(pDeep + q * 0.65, uTime);
        float fineFib = pow(clamp(1.0 - abs((hC * 0.65 + caustB * 0.35) * 2.0 - 1.0), 0.0, 1.0), 5.0);
        vec3 actinCol = vec3(0.08, 0.28, 0.22) * (web1 * 0.62 + fineFib * 0.38) * (0.35 + 0.65 * innerBowl);

        // Oblique darkfield illumination + cortical cavity AO + wet liquid specular
        float corticalAo = mix(0.42, 1.04, smoothstep(0.05, 0.54, ndv));
        float ndl = max(dot(liquidN, Lkey), 0.0);
        float liqSpec = pow(max(dot(liquidN, normalize(Lkey + Vw)), 0.0), 36.0) * 0.16;

        // Baked 2.5D Paged Bounce Light (warm hydrothermal & ATP light glowing through the gel!)
        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, liquidN, Vw, gelCol, 0.42, 0.65, bDiff, bSpec);

        vec3 lit = gelCol * (0.58 + ndl * 0.48 + dic * 0.16) * corticalAo
                 + actinCol * corticalAo
                 + vec3(0.14, 0.42, 0.34) * innerCaustic * (0.14 + 0.24 * innerBowl) * corticalAo
                 + bDiff * 0.72
                 + vec3(0.45, 0.84, 0.74) * liqSpec
                 + bSpec * 0.42;

        // Layer 2 & 3: Infinitely sharp analytical 3D micro-vesicles & catalytic ribosomes (zero grid seams!)
        vec4 vesDeep = microVesicleLayer(pVes1, uTime, 11.3, 0.52, 0.10, 0.21, Lkey, Vw);
        vec4 vesFine = microVesicleLayer(pVes2, uTime * 1.2, 47.9, 0.48, 0.08, 0.20, Lkey, Vw);
        float innerMask = smoothstep(0.06, 0.30, ndv);
        lit = lit * (1.0 - vesDeep.a * 0.48 * innerMask) + vesDeep.rgb * (0.72 * innerMask);
        lit = lit * (1.0 - vesFine.a * 0.55 * innerMask) + vesFine.rgb * (0.88 * innerMask);

        float edgeMask = smoothstep(0.01, 0.14, ndv);
        float alpha = uOpacity * edgeMask * uCrystallize;
        gl_FragColor = vec4(lit, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

// 6. Recessed Concave Vacuole, Vesicle & Cortical Nodule Shader (Bounce-lit + #ifdef USE_INSTANCING!)
function createDICOrganelleMaterial({
  baseColor = new THREE.Color(0x9ca492),
  darkColor = new THREE.Color(0x28362e),
  beckeColor = new THREE.Color(0x101c17),
  alpha = 0.85,
  isVacuole = false,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: !isVacuole,
    uniforms: {
      ...BOUNCE_UNIFORMS,
      uBase: { value: baseColor },
      uDark: { value: darkColor },
      uBecke: { value: beckeColor },
      uAlpha: { value: alpha },
      uIsVacuole: { value: isVacuole ? 1.0 : 0.0 },
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying vec3 vInstCol;
      void main() {
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        vInstCol = vec3(1.0);
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vInstCol = instanceColor;
        #endif
        vec4 wp = modelMatrix * lp;
        vec4 mvPos = viewMatrix * wp;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * ln);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        vNormalV = normalize(normalMatrix * ln);
        vViewDirV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform vec3 uBase;
      uniform vec3 uDark;
      uniform vec3 uBecke;
      uniform float uAlpha;
      uniform float uIsVacuole;
      uniform vec2 uDicDir;
      varying vec3 vNormalV;
      varying vec3 vViewDirV;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying vec3 vInstCol;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewDirV);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float dic = dot(normalize(N.xy + vec2(1e-4)), uDicDir);
        float fresnel = pow(1.0 - ndv, 2.6);

        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, normalize(vWorldNormal), normalize(vViewDirW), uBase * vInstCol, 0.25, 0.95, bDiff, bSpec);

        if (uIsVacuole > 0.5) {
          float rim = smoothstep(0.56, 0.08, ndv);
          vec3 glassCore = mix(vec3(0.018, 0.075, 0.068), vec3(0.08, 0.26, 0.22), smoothstep(0.25, -0.45, dic));
          vec3 edgeCol = mix(vec3(0.36, 0.84, 0.72), uBecke, smoothstep(-0.35, 0.45, dic));
          float spec = pow(max(dot(N, normalize(vec3(uDicDir * 0.7, 0.72))), 0.0), 42.0) * 0.65;
          vec3 col = mix(glassCore, edgeCol, rim * 0.76) * vInstCol + bDiff * 0.48 + bSpec * 0.90 + vec3(0.82, 0.98, 0.92) * spec;
          float a = mix(0.14, 0.66, rim) * uAlpha;
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.74));
          return;
        }

        vec3 col = mix(uDark, uBase, 0.50 + dic * 0.40) * vInstCol;
        float becke = smoothstep(0.46, 0.14, ndv);
        col = mix(col, uBecke, becke * (0.62 - dic * 0.22));
        col += bDiff * 0.72 + bSpec * 1.05 + vec3(0.88, 0.96, 0.86) * fresnel * (0.40 + max(dic, 0.0) * 0.40);
        gl_FragColor = vec4(col, clamp(mix(uAlpha * 0.88, 0.96, becke), 0.0, 0.96));
      }
    `,
  });
}

// 7. Luminous Suspended Marine Snow, Bioluminescent Micro-Spores & Shallow-DOF Bokeh
function createBrownianField() {
  const count = 420;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const tones = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (hash1(i * 3.1 + 1) - 0.5) * 44;
    positions[i * 3 + 1] = (hash1(i * 5.3 + 2) - 0.5) * 30;
    const inFocus = i < count * 0.52;
    positions[i * 3 + 2] = inFocus
      ? (hash1(i * 7.7 + 3) - 0.5) * 1.1
      : (hash1(i * 7.7 + 3) > 0.5 ? 1 : -1) * (0.9 + hash1(i * 13.3) * 2.2);
    sizes[i] = inFocus ? 0.65 + hash1(i * 11.9) * 1.15 : 1.35 + hash1(i * 11.9) * 2.3;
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
      attribute float aTone;
      varying float vBlur;
      varying float vTone;
      varying float vShimmer;

      void main() {
        vec3 p = position;
        float focusDist = abs(p.z);
        vBlur = clamp((focusDist - 0.45) / 2.2, 0.0, 1.0);

        float jitterAmp = mix(0.024, 0.005, vBlur);
        p.x += sin(uTime * 0.14 + aPhase) * 0.28 + sin(uTime * 10.5 + aPhase * 7.1) * jitterAmp;
        p.y += cos(uTime * 0.12 + aPhase) * 0.22 + cos(uTime * 12.1 + aPhase * 5.7) * jitterAmp;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vTone = aTone;
        vShimmer = 0.62 + 0.38 * sin(uTime * 2.6 + aPhase);
        float ptSize = aSize * mix(4.0, 20.0, vBlur) * (10.2 / max(2.8, -mv.z)) * uDpr;
        gl_PointSize = clamp(ptSize, 2.0, 48.0);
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

        // Warm amber spore vs cool bioluminescent aquamarine marine snow
        vec3 sporeCol = vTone > 0.72
          ? vec3(1.15, 0.78, 0.32)
          : mix(vec3(0.32, 0.82, 0.74), vec3(0.76, 0.94, 0.84), vTone);

        float sharp = exp(-d * d * 4.2) * 0.36;
        float ring = smoothstep(1.0, 0.68, d) * (0.45 + 0.55 * smoothstep(0.28, 0.74, d)) * 0.12;
        float a = mix(sharp, ring, vBlur) * vShimmer;
        gl_FragColor = vec4(sporeCol * a, a);
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

// 8. Iridescent Darkfield Crystal-Glass Wet-Mount Micro-Flora (Navicula Diatoms & Luminous Mucilage Filaments)
function createWetMountMicroFlora() {
  const group = new THREE.Group();
  const diatomMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      ...BOUNCE_UNIFORMS,
      uDicDir: { value: DIC_SHEAR_DIR },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vDepthBlur;
      varying vec3 vWorldPos;
      varying vec3 vViewDirW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vViewDirW = normalize(cameraPosition - wp.xyz);
        vDepthBlur = clamp(abs(wp.z) / 2.2, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform vec2 uDicDir;
      varying vec2 vUv;
      varying float vDepthBlur;
      varying vec3 vWorldPos;
      varying vec3 vViewDirW;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float halfW = max(0.0, pow(max(0.0, 1.0 - p.x * p.x), 1.25) * 0.28);
        float distEdge = abs(p.y) - halfW;
        float softness = mix(0.048, 0.115, vDepthBlur);
        float inside = smoothstep(softness, -softness, distEdge);
        if (inside < 0.01) discard;

        // Soft translucent silica frustule shell (replaces stark wireframe sticker outline!)
        float outerWall = exp(-pow(distEdge / mix(0.040, 0.078, vDepthBlur), 2.0));
        float innerWall = exp(-pow((distEdge + 0.062) / mix(0.036, 0.072, vDepthBlur), 2.0)) * 0.42;
        float raphe = exp(-pow(p.y / 0.022, 2.0)) * smoothstep(0.84, 0.48, abs(p.x)) * 0.42;
        float striae = 0.85 + 0.15 * sin(p.x * 46.0);

        float dicSign = p.y * uDicDir.y;
        vec3 glass = vec3(0.04, 0.12, 0.13);
        vec3 wallCol = mix(vec3(0.09, 0.30, 0.30), vec3(0.26, 0.52, 0.48), smoothstep(-0.16, 0.16, dicSign));
        vec3 col = mix(glass, wallCol, clamp((outerWall * 0.68 + innerWall) * striae, 0.0, 1.0));
        col += vec3(0.14, 0.36, 0.34) * raphe * 0.32;

        // Subtle translucent golden-olive plastid lobes inside the diatom shell
        float lobeA = exp(-dot((p - vec2(-0.22, 0.0)) * vec2(3.2, 7.6), (p - vec2(-0.22, 0.0)) * vec2(3.2, 7.6)));
        float lobeB = exp(-dot((p - vec2(0.22, 0.0)) * vec2(3.2, 7.6), (p - vec2(0.22, 0.0)) * vec2(3.2, 7.6)));
        col = mix(col, vec3(0.42, 0.38, 0.12), (lobeA + lobeB) * 0.52);

        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, vec3(0.0, 0.0, 1.0), normalize(vViewDirW), col, 0.28, 0.8, bDiff, bSpec);
        col += bDiff * 0.45 + bSpec * 0.55;

        float alpha = clamp(inside * mix(0.26, 0.14, vDepthBlur) + (outerWall * 0.42 + innerWall * 0.24 + raphe * 0.22) * mix(0.68, 0.34, vDepthBlur), 0.0, 0.58);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const diatomPlacements = [
    [-4.8, -2.1, -0.55, 0.52, 0.58],
    [5.3, -1.2, -0.48, 0.46, -1.28],
    [-6.6, 2.4, -1.35, 0.58, -0.45],
    [6.4, 2.7, -1.40, 0.54, 0.92],
    [-3.4, 4.3, -1.55, 0.48, 2.05],
    [4.2, -3.9, -1.45, 0.52, -0.32],
    [-8.8, -1.6, -1.70, 0.62, 0.24],
    [8.6, 1.5, -1.65, 0.56, -0.78],
  ];
  const quadGeo = new THREE.PlaneGeometry(1.0, 1.0);
  for (const [x, y, z, s, rot] of diatomPlacements) {
    const m = new THREE.Mesh(quadGeo, diatomMat);
    m.position.set(x, y, z);
    m.scale.set(s, s, 1);
    m.rotation.z = rot;
    group.add(m);
  }

  const strandMat = new THREE.MeshBasicMaterial({
    color: 0x3b766c,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + hash1(i * 4.7) * 0.5;
    const rad = 4.6 + hash1(i * 9.3) * 6.5;
    const cx = Math.cos(a) * rad * 1.28;
    const cy = Math.sin(a) * rad * 0.85;
    const cz = -1.2 - hash1(i * 11.1) * 1.6;
    const pts = [];
    const dir = hash1(i * 15.7) * Math.PI * 2;
    for (let s = 0; s < 8; s++) {
      const u = (s / 7 - 0.5) * (1.2 + hash1(i * 6.1) * 1.3);
      const bend = Math.sin(s * 0.85 + i) * 0.22;
      pts.push(new THREE.Vector3(cx + Math.cos(dir) * u - Math.sin(dir) * bend, cy + Math.sin(dir) * u + Math.cos(dir) * bend, cz));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.006, 4, false), strandMat));
  }
  return group;
}

/* ---------- 1000x Photogrammetry 3D Organelle Builders (with Grounded Cytoplasmic Contact AO!) ---------- */
function createNucleusGroup(nucleusTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "nucleus";
  group.add(createContactAoMesh(1.98, 1.98, 0.50, -0.06));
  const mat = createOrganellePhotoMaterial(nucleusTex, {
    opacity: 0.96,
    wobbleAmp: 0.014,
    pulseAmp: 0.012,
    radialUnfurl: true,
    innerHole: 0.0,
    emissiveTint: 0xd8c38a,
    emissiveGain: 0.14,
    rimColor: 0xe8dcb2,
    rimStrength: 0.32,
  });
  const mesh = new THREE.Mesh(buildOrganicReliefGeo(1.78, 1.78, 14, 0.14), mat);
  mesh.renderOrder = 4;
  mesh.userData.bioKind = "nucleus";
  group.add(mesh);
  group.userData.photoMat = mat;
  return group;
}

function createRoughERGroup(erTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "er";
  const tiers = [];
  const tierSpecs = [
    { size: 2.86, rot: 0.0, z: -0.06, opacity: 0.78 },
    { size: 3.38, rot: 0.72, z: -0.10, opacity: 0.64 },
    { size: 3.84, rot: -0.58, z: -0.14, opacity: 0.52 },
  ];
  for (let i = 0; i < tierSpecs.length; i++) {
    const sp = tierSpecs[i];
    const mat = createOrganellePhotoMaterial(erTex, {
      opacity: sp.opacity,
      wobbleAmp: 0.018,
      pulseAmp: 0.006,
      radialUnfurl: true,
      innerHole: 0.34,
      tint: 0x9cd2be,
      emissiveTint: 0x42b494,
      emissiveGain: 0.10,
      rimColor: 0x7ce6cc,
      rimStrength: 0.28,
    });
    mat.uniforms.uUnfurl.value = 0.0;
    const mesh = new THREE.Mesh(buildOrganicReliefGeo(sp.size, sp.size, 14, 0.06), mat);
    mesh.position.z = sp.z;
    mesh.rotation.z = sp.rot;
    mesh.renderOrder = 3;
    mesh.visible = false;
    mesh.userData.bioKind = "er";
    mesh.userData.tierIdx = i;
    mesh.userData.unfurlTarget = 0;
    mesh.userData.unfurlVal = 0;
    mesh.userData.mat = mat;
    group.add(mesh);
    tiers.push(mesh);
  }
  group.userData.tiers = tiers;
  return group;
}

function createMitochondrionGroup(mitoTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "mito";
  group.add(createContactAoMesh(1.18, 0.96, 0.46, -0.05));
  const mat = createOrganellePhotoMaterial(mitoTex, {
    opacity: 0.97,
    wobbleAmp: 0.011,
    pulseAmp: 0.018,
    radialUnfurl: false,
    tint: 0xffecd2,
    emissiveTint: 0xf29338,
    emissiveGain: 0.34,
    rimColor: 0xf8c672,
    rimStrength: 0.38,
  });
  const mesh = new THREE.Mesh(buildOrganicReliefGeo(1.08, 1.08, 10, 0.08), mat);
  mesh.renderOrder = 5;
  mesh.userData.bioKind = "mito";
  group.add(mesh);
  group.userData.photoMat = mat;
  return group;
}

function createGolgiGroup(golgiTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "golgi";
  group.add(createContactAoMesh(1.12, 1.12, 0.40, -0.05));
  const mat = createOrganellePhotoMaterial(golgiTex, {
    opacity: 0.94,
    wobbleAmp: 0.012,
    pulseAmp: 0.010,
    radialUnfurl: true,
    innerHole: 0.0,
    tint: 0xf2eedc,
    emissiveTint: 0x9ec98a,
    emissiveGain: 0.14,
    rimColor: 0xd8f0c8,
    rimStrength: 0.28,
  });
  const mesh = new THREE.Mesh(buildOrganicReliefGeo(1.06, 1.06, 10, 0.06), mat);
  mesh.renderOrder = 5;
  mesh.userData.bioKind = "golgi";
  group.add(mesh);
  group.userData.photoMat = mat;
  return group;
}

function createVesicleGroup(isClearVacuole = false, plastidTex = null) {
  const group = new THREE.Group();
  group.userData.bioKind = "vesicle";
  if (isClearVacuole) {
    const vac = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.23, 3),
      createDICOrganelleMaterial({
        isVacuole: true,
        beckeColor: new THREE.Color(0x162822),
        alpha: 0.80,
      })
    );
    vac.scale.set(1.06, 0.94, 0.65);
    vac.renderOrder = 3;
    vac.userData.bioKind = "vesicle";
    group.add(vac);
  } else {
    group.add(createContactAoMesh(0.84, 0.84, 0.40, -0.045));
    const mat = createOrganellePhotoMaterial(plastidTex, {
      opacity: 0.96,
      wobbleAmp: 0.008,
      pulseAmp: 0.010,
      radialUnfurl: false,
      emissiveTint: 0x56c872,
      emissiveGain: 0.22,
      rimColor: 0x98e6a8,
      rimStrength: 0.30,
    });
    const mesh = new THREE.Mesh(buildOrganicReliefGeo(0.76, 0.76, 8, 0.06), mat);
    mesh.renderOrder = 5;
    mesh.userData.bioKind = "vesicle";
    group.add(mesh);
    group.userData.photoMat = mat;
  }
  return group;
}

function createChloroplastGroup(plastidTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "chloro";
  group.add(createContactAoMesh(1.12, 1.00, 0.44, -0.05));
  const mat = createOrganellePhotoMaterial(plastidTex, {
    opacity: 0.97,
    wobbleAmp: 0.010,
    pulseAmp: 0.012,
    radialUnfurl: false,
    emissiveTint: 0x48d06c,
    emissiveGain: 0.28,
    rimColor: 0x96f0aa,
    rimStrength: 0.36,
  });
  const mesh = new THREE.Mesh(buildOrganicReliefGeo(1.02, 1.02, 10, 0.07), mat);
  mesh.renderOrder = 5;
  mesh.userData.bioKind = "chloro";
  group.add(mesh);
  group.userData.photoMat = mat;
  return group;
}

function createDaughterCellGroup(cytoTex, nucleusTex, plastidTex, mitoTex) {
  const group = new THREE.Group();
  group.userData.bioKind = "daughter";

  const cyto = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.94, 4),
    createDICCytoplasmMaterial(cytoTex, 0.90, 0xcfdcc8)
  );
  cyto.scale.set(1.03, 0.95, 0.62);
  cyto.renderOrder = 1;
  cyto.userData.bioKind = "daughter";
  group.add(cyto);

  const nuc = new THREE.Mesh(
    buildOrganicReliefGeo(0.82, 0.82, 8, 0.05),
    createOrganellePhotoMaterial(nucleusTex, { opacity: 0.94, wobbleAmp: 0.008, emissiveTint: 0xd8c38a, emissiveGain: 0.12 })
  );
  nuc.position.z = 0.05;
  nuc.renderOrder = 3;
  nuc.userData.bioKind = "daughter";
  group.add(nuc);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    const isMito = i === 0;
    const o = new THREE.Mesh(
      buildOrganicReliefGeo(0.38, 0.38, 6, 0.03),
      createOrganellePhotoMaterial(isMito ? mitoTex : plastidTex, {
        opacity: 0.94,
        wobbleAmp: 0.006,
        emissiveTint: isMito ? 0xf29338 : 0x56c872,
        emissiveGain: isMito ? 0.28 : 0.18,
      })
    );
    o.position.set(Math.cos(a) * 0.48, Math.sin(a) * 0.44, 0.08);
    o.rotation.z = a + 0.4;
    o.renderOrder = 4;
    o.userData.bioKind = "daughter";
    group.add(o);
  }

  const memMat = createDICMembraneMaterial({
    centerAlpha: 0.03,
    edgeAlpha: 0.94,
    wobbleAmp: 0.72,
  });
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 4), memMat);
  shell.scale.set(1.04, 0.96, 0.63);
  shell.renderOrder = 10;
  shell.userData.bioKind = "daughter";
  group.add(shell);
  group.userData.memMat = memMat;
  group.userData.cytoMat = cyto.material;
  return group;
}

function createCytoskeletonGroup() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x76b8a0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2 + hash1(i * 3.7) * 0.28;
    const a1 = a0 + (i % 2 === 0 ? 0.52 : -0.52) + (hash1(i * 7.1) - 0.5) * 0.36;
    const z0 = (hash1(i * 11.3) - 0.5) * 0.16;
    const z1 = (hash1(i * 13.7) - 0.5) * 0.18;
    const p0 = new THREE.Vector3(Math.cos(a0) * 0.22, Math.sin(a0) * 0.20, z0);
    const p1 = new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * 0.56, Math.sin((a0 + a1) * 0.5) * 0.52, (z0 + z1) * 0.5 + 0.03);
    const p2 = new THREE.Vector3(Math.cos(a1) * 0.91, Math.sin(a1) * 0.85, z1);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, p1, p2]), 14, 0.005, 4, false), mat));
  }
  group.visible = false;
  return group;
}

/* ==========================================================================
   MAIN PHOTOGRAMMETRY DIC OPTICAL MICROSCOPE + MORPHOGENESIS ENGINE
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

    // Membrane & Coacervate crystallization state
    this.cellRadius = this.state.membranes > 0 ? clamp(1.85 + Math.log2(this.state.membranes + 1) * 0.52, 1.85, 3.45) : 1.56;
    this.cellRadiusVel = 0;
    this.coacFade = this.state.membranes > 0 ? 0.0 : 1.0;
    this.memCrystallize = this.state.membranes > 0 ? 1.0 : 0.0;
    this.memUpgradeWave = 0;
    this.pulseShock = 0;
    this.membraneFlash = 0;
    this.warnFlash = 0;
    this.rippleAmp = 0;
    this.rippleTime = 0;
    this.ripplePos = new THREE.Vector3(1, 0, 0);
    // Real phagocytic / endocytic invagination cup state!
    this.cupPos = new THREE.Vector3(1, 0, 0);
    this.cupDepth = 0;
    this.cupTarget = 0;

    // Nucleus condensation morphogenesis state
    this.nucUnfurl = this.state.nucleus > 0 ? 1.0 : 0.0;
    this.nucFlash = 0;

    // Finite Nutrient Pool (20 max, +4 every 3.0s)
    this.MAX_VENT_POOL = 20;
    this.VENT_INTERVAL = 3.0;
    this.VENT_BATCH = 4;
    this.ventTimer = 0;
    this.ventWaveIndex = 0;
    this.nutrients = [];

    this.statusMessage = null;
    this.statusTimer = 0;
    this.hoveredActionId = null;

    // 1-to-1 Molecular Physics Pools + Collision Telemetry
    this.MAX_RNA = 180;
    this.MAX_DNA = 150;
    this.rnaData = [];
    this.dnaData = [];
    this.physicsCollisionCount = 0;
    this.spatialGrid = new Map();

    // Biological Morphogenesis Animations & Live Intracellular Vesicular Trafficking
    this.fusionAnims = [];
    this.hybridPool = [];
    this.fusionVesicles = [];
    this.trafficPackets = [];
    this.trafficTimer = 0;
    this.shockwaves = [];
    this.pendingRnaSpawns = [];
    this.pendingDnaSpawns = [];
    this.sparks = [];
    this.activeUpgradeAnims = 0;
    this.activeCallouts = [];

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

    // Zero-allocation hot-loop scratch objects & spatial-grid bucket pool
    this._colCopii = new THREE.Color(0xf6f8ee);
    this._colRnaBud = new THREE.Color(0x9bc48e);
    this._colNucImp = new THREE.Color(0x88b878);
    this._colAtp = new THREE.Color(0xead278);
    this._colGold = new THREE.Color(0xdcb45c);
    this._colSage = new THREE.Color(0xa6cc8c);
    this._tmpV1 = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
    this._tmpV3 = new THREE.Vector3();
    this._bodiesScratch = [];
    this._allOrgsScratch = [];
    this._collidersScratch = [];
    this._activeNutScratch = [];
    this._ventPulsesScratch = [0, 0, 0, 0];
    this._gridPool = [];
    this._gridPoolIdx = 0;
    this._domCache = new WeakMap();
    this._canvasRect = { left: 0, top: 40, width: window.innerWidth, height: Math.max(240, window.innerHeight - 40) };
    this._effectiveDpr = Math.min(window.devicePixelRatio || 1, 1.35);

    this.buildStageShell();
    this.initThree();
    this.initMolecularPools();
    this.initHydrothermalNutrients();
    this.twists = new BenthicTwistsController(this);
    this.syncWorld(true);
    this.bindEvents();
    this.resize();
    this.updateLayoutMode();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  isMutationModalOpen() {
    return Boolean(this.twists?.modalOpen);
  }

  closeMutationModal() {
    this.twists?.closeMutationModal();
  }

  onEvoFinalAdvance(pct) {
    this.twists?.onEvoFinalAdvance(pct);
  }

  getAvailableNutrientCount() {
    let n = 0;
    for (const orb of this.nutrients) {
      if (orb.userData.state === "active") n++;
    }
    return n;
  }

  showStatus(msg, duration = 2.6) {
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

      <div class="owa-bio-callouts" id="owa-bio-callouts" aria-hidden="true"></div>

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
    this.calloutsEl = shell.querySelector("#owa-bio-callouts");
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
    const dockEl = document.getElementById("evolution");
    const dockTop = dockEl ? dockEl.getBoundingClientRect().top : vh - 148;

    let left = clientX + 18;
    if (left + popW > vw - 16) left = clientX - popW - 18;
    left = clamp(left, 16, Math.max(16, vw - popW - 16));

    let top = clientY - popH * 0.42;
    const maxTop = Math.max(56, Math.min(vh - popH - 20, dockTop - popH - 14));
    top = clamp(top, 56, maxTop);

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

  /* Whisper-subtle live Zeiss optical reticle micro-annotations anchored to 3D biological events */
  spawnBioCallout(worldPos, label, accent = "sage") {
    if (!this.calloutsEl || !this.camera || !this.canvas) return;
    while (this.activeCallouts.length >= 2) {
      const old = this.activeCallouts.shift();
      old.el.remove();
    }
    const el = document.createElement("div");
    el.className = `owa-bio-callout is-${accent}`;
    el.innerHTML = `<span class="owa-callout-tick"></span><span>${label}</span>`;
    this.calloutsEl.appendChild(el);
    const entry = {
      el,
      pos: worldPos ? worldPos.clone() : new THREE.Vector3(0, 0, 0.2),
      t: 0,
      dur: 1.45,
    };
    this.activeCallouts.push(entry);
    this.positionBioCallout(entry);
  }

  positionBioCallout(c) {
    const rect = this._canvasRect;
    const v = this._tmpV1.copy(c.pos).project(this.camera);
    const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
    const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height - 22 - c.t * 18;
    const clampedX = clamp(sx, 230, Math.max(230, window.innerWidth - 180));
    const clampedY = clamp(sy, 118, Math.max(118, window.innerHeight - 165));
    c.el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -100%)`;
    const fadeIn = clamp(c.t / 0.16, 0, 1);
    const fadeOut = clamp((1 - c.t) / 0.34, 0, 1);
    c.el.style.opacity = String((fadeIn * fadeOut * 0.92).toFixed(3));
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this._effectiveDpr = Math.min(window.devicePixelRatio || 1, 1.35);
    this.renderer.setPixelRatio(this._effectiveDpr);
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.bloomPipeline = new OpticalMicroscopePipeline(this.renderer);

    // Baked 2.5D Paged Bounce-Light Volume controller (Coastline & The Lost Storm architecture!)
    this.bounceUniforms = BOUNCE_UNIFORMS;
    this.bounceArrival = createBounceArrival({ seconds: 0.65 });
    this._bounceGpu = null;
    this._bounceBakeToken = 0;
    this._lastBounceSig = "";
    this.bounceLightStats = null;
    setBounceWetness(BOUNCE_UNIFORMS, 0.88);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040b0e);

    this.texLoader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const loadTex = (url, repeat = false) => {
      const tx = this.texLoader.load(url);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = maxAniso;
      if (repeat) {
        tx.wrapS = THREE.MirroredRepeatWrapping;
        tx.wrapT = THREE.MirroredRepeatWrapping;
      }
      return tx;
    };

    // Load photogrammetry cellular organelle textures (cytoplasm & coacervate are 100% procedural infinite-resolution!)
    this.cytoTex = null;
    this.mitoTex = loadTex("evolve/assets/bio/mito_dic.webp", false);
    this.nucleusTex = loadTex("evolve/assets/bio/nucleus_dic.webp", false);
    this.erTex = loadTex("evolve/assets/bio/er_dic.webp", false);
    this.golgiTex = loadTex("evolve/assets/bio/golgi_dic.webp", false);
    this.plastidTex = loadTex("evolve/assets/bio/plastid_dic.webp", false);

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 65);
    this.camera.position.set(0, 0, 12.6);

    this.scene.add(new THREE.AmbientLight(0x88b4a8, 0.9));

    // Anchored at (0,0,0) in world space — camera moves for true full-world mechanical-stage pan!
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // 1. RICH ANIMATED BENTHIC MINERAL SEABED + PROCEDURAL SPARKLING CAUSTICS + BOUNCE LIGHT + CELL CONTACT AO!
    const FLOOR_Z = -3.4;
    this.FLOOR_Z = FLOOR_Z;
    BOUNCE_UNIFORMS.uBounceFloorZ.value = FLOOR_Z;

    const slideMat = new THREE.ShaderMaterial({
      depthWrite: true,
      uniforms: {
        ...BOUNCE_UNIFORMS,
        uTime: { value: 0 },
        uCellRadius: { value: 2.0 },
        uCellPresence: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vViewDirW;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vViewDirW = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        ${EVOLVE_BOUNCE_GLSL}
        uniform float uTime;
        uniform float uCellRadius;
        uniform float uCellPresence;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vViewDirW;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          // Quintic C2 interpolation eliminates axis-aligned grid normal lines at all zoom levels!
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm2(vec2 p) {
          const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          p = mat2(0.798, -0.602, 0.602, 0.798) * p;
          float v = 0.64 * vnoise(p);
          p = rot * p * 2.07 + vec2(5.2, -3.7);
          v += 0.36 * vnoise(p);
          return v;
        }
        float fbm3(vec2 p) {
          const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          p = mat2(0.798, -0.602, 0.602, 0.798) * p;
          float v = 0.54 * vnoise(p);
          p = rot * p * 2.07 + vec2(5.2, -3.7);
          v += 0.30 * vnoise(p);
          p = rot * p * 2.11 + vec2(-2.9, 6.4);
          v += 0.16 * vnoise(p);
          return v;
        }

        // Fast sparkling lacy refractive underwater caustics (zero texture tiling, 3.5x faster!)
        float causticField(vec2 p, float t) {
          vec2 q = p * 0.44;
          vec2 w = vec2(
            sin(q.y * 1.9 + t * 0.48) + cos(q.x * 1.4 - t * 0.36),
            cos(q.x * 1.8 - t * 0.42) + sin(q.y * 1.5 + t * 0.33)
          ) * 0.38;
          float n1 = abs(fbm2(q + w + vec2(t * 0.07, -t * 0.05)) * 2.0 - 1.0);
          float n2 = abs(fbm2(q * 1.38 - w * 0.85 + vec2(-t * 0.06, t * 0.065) + vec2(4.7, -3.2)) * 2.0 - 1.0);
          float web = pow(clamp(1.0 - min(n1, n2), 0.0, 1.0), 4.0);
          float sparkle = pow(clamp(1.0 - (n1 + n2) * 0.5, 0.0, 1.0), 5.6);
          return web * 0.76 + sparkle * 0.66;
        }

        void main() {
          vec2 wp = vWorldPos.xy;
          // Domain-warped seamless organic sedimentary seabed floor
          vec2 warp = vec2(fbm2(wp * 0.17 + vec2(1.7, 9.2)), fbm2(wp * 0.17 + vec2(8.3, 2.8))) - 0.5;
          vec2 swp = wp + warp * 1.15;

          float hC = fbm3(swp * 0.42);
          float ridge = fbm2(wp * 0.18 + vec2(3.1, -1.7));
          float micro = vnoise(mat2(0.82, -0.57, 0.57, 0.82) * wp * 3.6);

          // Zoom-invariant analytical bump normal via screen-space derivative (zero extra FBM taps!)
          float fwS = max(abs(dFdx(swp.x)) + abs(dFdy(swp.y)), 0.004);
          vec2 dh = clamp(vec2(dFdx(hC), dFdy(hC)) / fwS, vec2(-2.2), vec2(2.2));
          vec3 N = normalize(vec3(-dh.x * 0.15, -dh.y * 0.15, 1.0));
          vec3 V = normalize(vViewDirW);

          // Rich dark primordial marine-slate & mineral-silica substrate palette
          vec3 deepTrench  = vec3(0.008, 0.022, 0.030);
          vec3 mineralSilt = vec3(0.028, 0.064, 0.068);
          vec3 bioSediment = vec3(0.044, 0.094, 0.084);
          vec3 albedo = mix(deepTrench, mineralSilt, smoothstep(0.20, 0.80, hC * 0.62 + ridge * 0.38));
          albedo = mix(albedo, bioSediment, smoothstep(0.46, 0.86, micro * hC) * 0.48);

          // Chromatic dispersive underwater caustic web (1 fast field + derivative spectral split!)
          float cG = causticField(wp, uTime);
          float dc = (dFdx(cG) * 1.55 + dFdy(cG) * 0.65);
          float cR = clamp(cG + dc, 0.0, 1.5);
          float cB = clamp(cG - dc, 0.0, 1.5);
          vec3 caustics = vec3(cR * 0.42, cG * 0.82, cB * 0.78);

          // Central oblique darkfield condenser illumination pool (soft organic chamber light, no artificial rings!)
          float coneDist = length(wp * vec2(0.76, 1.0));
          float condenserPool = exp(-pow(coneDist / 8.0, 2.0));
          vec3 Lkey = normalize(vec3(-0.48, 0.52, 0.70));
          float ndl = max(dot(N, Lkey), 0.0);
          vec3 H = normalize(Lkey + V);
          float wetSpec = pow(max(dot(N, H), 0.0), 42.0) * (0.20 + 0.42 * condenserPool) * (0.45 + 0.55 * micro);

          // Grounded analytical Ambient Occlusion + Transmitted Lens Caustic directly beneath the living cell!
          vec2 shadowDelta = (wp - vec2(0.45, -0.42)) / max(0.8, uCellRadius * 1.15);
          float shD = length(shadowDelta * vec2(0.96, 1.04));
          float cellContactAo = 1.0 - smoothstep(1.32, 0.18, shD) * 0.72 * uCellPresence;
          float lensRing = exp(-pow((shD - 0.54) / 0.28, 2.0)) * uCellPresence;
          vec3 transmittedCaustic = vec3(0.14, 0.40, 0.30) * lensRing * 0.42;

          // Baked 2.5D Paged Bounce-Light Volume (fiery vents + bioluminescent reef ridges + cell bounce!)
          vec3 bDiff;
          vec3 bSpec;
          evalEvolveBounce(vWorldPos, N, V, albedo, 0.32, 1.25, bDiff, bSpec);

          vec3 col = albedo * (vec3(0.26, 0.38, 0.42) + vec3(0.76, 0.86, 0.82) * ndl * (0.32 + 0.78 * condenserPool)) * cellContactAo
                   + caustics * (0.07 + 0.24 * condenserPool) * cellContactAo
                   + transmittedCaustic
                   + bDiff * (0.58 + 0.42 * cellContactAo)
                   + vec3(0.36, 0.74, 0.70) * wetSpec * cellContactAo
                   + bSpec * 1.20;

          // Smooth outer radial abyssal depth falloff into peripheral atmospheric fog
          float outerFalloff = smoothstep(7.0, 20.0, coneDist);
          col = mix(col, vec3(0.006, 0.018, 0.026), outerFalloff * 0.86);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.slideMat = slideMat;
    const slideMesh = new THREE.Mesh(new THREE.PlaneGeometry(96, 66), slideMat);
    slideMesh.position.set(0, 0, FLOOR_Z);
    this.worldGroup.add(slideMesh);

    // 2. 3D BENTHIC HYDROTHERMAL VENT CHIMNEYS, MINERAL REEF OUTCROPS, CRYSTALS & VOLUMETRIC LIGHT SHAFTS!
    this.benthicEnv = createBenthicEnvironment(BOUNCE_UNIFORMS, VENT_POSITIONS, FLOOR_Z);
    this.worldGroup.add(this.benthicEnv.group);

    this.wetMountFlora = createWetMountMicroFlora();
    this.worldGroup.add(this.wetMountFlora);

    this.bokehField = createBrownianField();
    this.scene.add(this.bokehField);

    // Delicate luminous optical phase-interference wave shader
    this.waveQuadGeo = new THREE.PlaneGeometry(2.0, 2.0);
    this.createOpticalRippleMat = (darkHex = 0x52c8a2) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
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
            float crest = exp(-pow((d - (r - 0.025)) / 0.036, 2.0));
            float trough = exp(-pow((d - (r + 0.035)) / 0.042, 2.0));
            float edgeFade = smoothstep(1.0, 0.78, d);
            vec3 col = mix(uColor, vec3(1.15, 1.24, 0.96), crest / max(crest + trough, 0.001));
            float a = (crest * 0.58 + trough * 0.28) * edgeFade * uOpacity;
            gl_FragColor = vec4(col * a, a);
          }
        `,
      });

    this.ventRings = [];
    for (let i = 0; i < VENT_POSITIONS.length; i++) {
      const mat = this.createOpticalRippleMat(0xe8a040);
      const ring = new THREE.Mesh(this.waveQuadGeo, mat);
      ring.position.copy(VENT_POSITIONS[i]);
      ring.position.z = FLOOR_Z + 1.15;
      ring.scale.setScalar(1.6);
      ring.userData.pulse = 0;
      this.worldGroup.add(ring);
      this.ventRings.push(ring);
    }

    this.shockwaveGroup = new THREE.Group();
    this.worldGroup.add(this.shockwaveGroup);

    // Lipid fusion micro-vesicle pool for Membrane upgrade morphogenesis animations!
    this.MAX_FUSION_VESICLES = 40;
    this.fusionVesicleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.092, 2),
      createDICOrganelleMaterial({
        isVacuole: false,
        baseColor: new THREE.Color(0xf2d988),
        darkColor: new THREE.Color(0x6e5420),
        beckeColor: new THREE.Color(0x1e281a),
        alpha: 0.96,
      }),
      this.MAX_FUSION_VESICLES
    );
    this.fusionVesicleMesh.count = 0;
    this.fusionVesicleMesh.frustumCulled = false;
    this.fusionVesicleMesh.renderOrder = 11;
    this.worldGroup.add(this.fusionVesicleMesh);

    this.cellGroup = new THREE.Group();
    this.worldGroup.add(this.cellGroup);

    // Deep Ambient Occlusion Shadow + Refracted Luminous Cell Aura hovering cleanly beneath the cell
    this.cellSlideShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 2.5),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uOpacity: { value: 0.52 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float d = length((vUv - 0.5) * 2.0);
            if (d > 1.0) discard;
            float shadow = smoothstep(1.0, 0.18, d) * uOpacity;
            float outerAura = exp(-pow((d - 0.78) / 0.16, 2.0)) * 0.20;
            vec3 col = mix(vec3(0.008, 0.020, 0.022), vec3(0.18, 0.52, 0.44), outerAura / max(shadow + outerAura, 0.001));
            gl_FragColor = vec4(col, clamp(shadow + outerAura, 0.0, 0.65));
          }
        `,
      })
    );
    this.cellSlideShadow.position.set(0.28, -0.28, -1.55);
    this.cellSlideShadow.visible = false;
    this.worldGroup.add(this.cellSlideShadow);

    // 4. STAGE-1 FOCAL SUBJECT (0 RNA -> smooth crystallization into Membrane x1): Infinite-Res Procedural Colloidal Coacervate!
    this.coacPhotoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...BOUNCE_UNIFORMS,
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uFade: { value: 1.0 },
        uRipplePos: { value: new THREE.Vector3(1, 0, 0) },
        uRippleAmp: { value: 0 },
        uRippleTime: { value: 0 },
        uCupPos: { value: new THREE.Vector3(1, 0, 0) },
        uCupDepth: { value: 0 },
        uWarnFlash: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPulse;
        uniform float uRippleAmp;
        uniform float uRippleTime;
        uniform vec3 uCupPos;
        uniform float uCupDepth;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vViewDirW;
        void main() {
          vUv = uv;
          vec3 p = position;
          vec2 c = (uv - 0.5) * 2.0;
          float r = length(c);
          float mask = smoothstep(0.90, 0.25, r);
          float w1 = sin(p.x * 1.4 + uTime * 0.8) * cos(p.y * 1.3 - uTime * 0.65) * 0.036;
          float w2 = sin(r * 7.5 - uRippleTime * 7.5) * exp(-r * 1.8) * uRippleAmp * 0.052;
          float breathe = (sin(uTime * 1.0) * 0.012 + uPulse * 0.035) * mask;
          p.xy *= (1.0 + breathe);
          if (uCupDepth > 0.001 && r > 0.08) {
            vec2 cupDir = normalize(uCupPos.xy + vec2(1e-4));
            vec2 dir = c / r;
            float align = max(dot(dir, cupDir), 0.0);
            float cupPocket = pow(align, 5.0) * exp(-pow((r - 0.50) / 0.24, 2.0)) * 0.26 * uCupDepth;
            p.xy -= cupDir * cupPocket;
          }
          p.x += w1 * mask;
          p.y += (cos(p.x * 1.5 - uTime * 0.7) * 0.030 + w2) * mask;
          p.z += (w1 * 0.4 + w2) * mask + smoothstep(0.62, 0.0, r) * 0.14;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vViewDirW = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        ${EVOLVE_BOUNCE_GLSL}
        uniform float uTime;
        uniform float uFade;
        uniform float uWarnFlash;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vViewDirW;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        vec2 hash22(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.xx + p3.yz) * p3.zy);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbmCoac(vec2 p) {
          const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          p = mat2(0.798, -0.602, 0.602, 0.798) * p;
          float v = 0.0;
          v += 0.50 * vnoise(p); p = rot * p * 2.08 + vec2(2.7, -4.1);
          v += 0.27 * vnoise(p); p = rot * p * 2.11 + vec2(-3.4, 2.2);
          v += 0.14 * vnoise(p); p = rot * p * 2.09 + vec2(5.1, 1.6);
          v += 0.09 * vnoise(p);
          return v;
        }

        void main() {
          vec2 c = (vUv - 0.5) * 2.0;
          float ca = cos(-0.72), sa = sin(-0.72);
          vec2 cr = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca);
          float ellR = length(cr * vec2(2.04, 2.38));
          float fwEdge = max(fwidth(ellR), 0.012);
          float alpha = smoothstep(1.0 + fwEdge * 2.0, 0.94 - fwEdge, ellR) * uFade;
          if (alpha < 0.008) discard;

          vec2 nXY = clamp(cr * 1.75, vec2(-0.96), vec2(0.96));
          float nZ = sqrt(max(0.08, 1.0 - min(0.94, dot(nXY, nXY))));
          vec3 N = normalize(vec3(nXY, nZ));
          vec3 V = normalize(vViewDirW);
          vec3 Lkey = normalize(vec3(-0.56, 0.58, 0.59));
          float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);

          // Infinite-resolution living colloidal hydrogel interior
          vec2 wp = vWorldPos.xy;
          float gelN = fbmCoac(wp * 1.55 + vec2(uTime * 0.04, -uTime * 0.03));
          float fineN = fbmCoac(wp * 4.4 - vec2(uTime * 0.03, uTime * 0.04));
          vec3 deepGel = vec3(0.018, 0.072, 0.064);
          vec3 midGel  = vec3(0.064, 0.188, 0.142);
          vec3 coreGel = vec3(0.125, 0.275, 0.188);
          float edgeBowl = smoothstep(1.00, 0.45, ellR);
          vec3 body = mix(deepGel, midGel, 0.30 + 0.70 * gelN);
          body = mix(body, coreGel, smoothstep(0.38, 0.84, fineN * gelN) * edgeBowl * 0.65);
          body *= mix(0.45, 1.06, edgeBowl);

          // Analytical 3D suspended coacervate micro-droplets inside the hydrogel (continuous fwidth, zero grid seams!)
          vec2 gp1 = mat2(0.84, -0.54, 0.54, 0.84) * (wp * 3.6 + V.xy * 0.10);
          vec2 gp2 = mat2(0.51, 0.86, -0.86, 0.51) * (wp * 6.8 - V.xy * 0.05);
          for (int layer = 0; layer < 2; layer++) {
            vec2 gp = layer == 0 ? gp1 : gp2;
            float fw = max(max(fwidth(gp.x), fwidth(gp.y)) * 1.15, 0.003);
            vec2 cell = floor(gp);
            vec2 gf = fract(gp);
            float seedL = layer == 0 ? 5.1 : 31.7;
            if (hash21(cell * 1.73 + seedL) > 0.44) {
              vec2 rnd = hash22(cell + seedL * 2.3);
              vec2 cen = mix(vec2(0.31), vec2(0.69), rnd)
                       + 0.045 * vec2(sin(uTime * 0.7 + rnd.x * 6.28), cos(uTime * 0.6 + rnd.y * 6.28));
              vec2 d = gf - cen;
              float rad = mix(0.08, 0.20, hash21(cell * 3.19 + seedL));
              float dl = length(d);
              if (dl < rad + fw * 1.5) {
                float m = smoothstep(rad + fw, max(0.0, rad - fw), dl) * edgeBowl;
                vec2 sn = d / max(rad, 1e-4);
                float sz = sqrt(max(0.04, 1.0 - min(0.96, dot(sn, sn))));
                vec3 Ns = normalize(vec3(sn, sz));
                float ndl = max(dot(Ns, Lkey), 0.0);
                float sp = pow(max(dot(Ns, normalize(Lkey + V)), 0.0), 34.0);
                vec3 dCol = mix(vec3(0.08, 0.28, 0.22), vec3(0.38, 0.34, 0.10), step(0.76, rnd.y)) * (0.40 + 0.90 * ndl)
                          + vec3(0.95, 1.0, 0.88) * sp * 0.65;
                body = mix(body, dCol, m * (layer == 0 ? 0.66 : 0.52));
              }
            }
          }

          float rimLine = exp(-pow((ellR - 0.94) / 0.052, 2.0));
          float domeSpec = pow(max(dot(N, normalize(Lkey + V)), 0.0), 40.0) * 0.32;

          vec3 bDiff;
          vec3 bSpec;
          evalEvolveBounce(vWorldPos, N, V, body, 0.22, 1.05, bDiff, bSpec);

          vec3 col = body * (0.78 + 0.42 * max(dot(N, Lkey), 0.0))
                   + bDiff * 0.65 + bSpec * 0.95
                   + vec3(0.78, 0.98, 0.88) * domeSpec
                   + vec3(0.30, 0.82, 0.68) * (rimLine * 0.56 + rim * 0.28);
          col = mix(col, vec3(1.05, 0.64, 0.20), uWarnFlash * edgeBowl * 0.35);
          gl_FragColor = vec4(col, alpha * 0.92);
        }
      `,
    });
    const coacPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2, 28, 28), this.coacPhotoMat);
    coacPlane.position.set(0, 0, -0.18);
    coacPlane.renderOrder = 1;

    this.coacGranuleCount = 32;
    this.micelleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.015, 1),
      createDICOrganelleMaterial({
        baseColor: new THREE.Color(0xc2dfc8),
        darkColor: new THREE.Color(0x3a584a),
        beckeColor: new THREE.Color(0x162820),
        alpha: 0.72,
      }),
      this.coacGranuleCount
    );
    this.micelleMesh.renderOrder = 3;

    this.coacervateGroup = new THREE.Group();
    this.coacervateGroup.add(coacPlane, this.micelleMesh);
    this.cellGroup.add(this.coacervateGroup);

    // 5. LIVING PROTOCELL / EUKARYOTIC CELL MEMBRANE & GRANULAR CYTOPLASM (subdiv 4 = 16x fewer verts, silky smooth!)
    const memGeo = new THREE.IcosahedronGeometry(1.0, 4);
    this.memInnerMat = createDICCytoplasmMaterial(this.cytoTex, 0.92, 0xcfdcc8);
    this.memOuterMat = createDICMembraneMaterial({
      tint: new THREE.Color(0x6fb89e),
      beckeColor: new THREE.Color(0x0c1e1b),
      highlightColor: new THREE.Color(0xd8f6e8),
      centerAlpha: 0.03,
      edgeAlpha: 0.95,
      wobbleAmp: 0.90,
    });

    this.memInnerMesh = new THREE.Mesh(memGeo, this.memInnerMat);
    this.memInnerMesh.scale.set(1.036, 0.956, 0.625);
    this.memInnerMesh.renderOrder = 1;

    this.memOuterMesh = new THREE.Mesh(memGeo, this.memOuterMat);
    this.memOuterMesh.scale.set(1.04, 0.96, 0.63);
    this.memOuterMesh.renderOrder = 10;
    this.memOuterMesh.userData.bioKind = "membrane";

    this.cytoskeletonGroup = createCytoskeletonGroup();

    this.cytoVacuoles = new THREE.Group();
    const vacMat = createDICOrganelleMaterial({ isVacuole: true, beckeColor: new THREE.Color(0x0c221d), alpha: 0.78 });
    const vacSpecs = [
      [-0.44, 0.40, 0.13], [0.49, 0.31, 0.10], [-0.54, -0.28, 0.11],
      [0.39, -0.46, 0.12], [-0.16, -0.58, 0.09],
    ];
    for (const [vx, vy, vr] of vacSpecs) {
      const vm = new THREE.Mesh(new THREE.SphereGeometry(vr, 28, 20), vacMat);
      vm.position.set(vx, vy, -0.24);
      vm.scale.set(1.06, 0.95, 0.55);
      vm.renderOrder = 2;
      this.cytoVacuoles.add(vm);
    }

    // Real 3D suspended intracellular ribosomes & micro-vesicles (GPU-animated viscous drift + true 3D parallax at 360% zoom!)
    const CYTO_DUST = 160;
    const dustGeo = new THREE.SphereGeometry(0.010, 10, 8);
    const dustSeed = new Float32Array(CYTO_DUST * 4);
    for (let i = 0; i < CYTO_DUST; i++) {
      const a = hash1(i * 13.7 + 1.1) * Math.PI * 2;
      const rad = Math.sqrt(hash1(i * 23.3 + 2.7)) * 0.84;
      dustSeed[i * 4 + 0] = Math.cos(a) * rad * 0.96;
      dustSeed[i * 4 + 1] = Math.sin(a) * rad * 0.88;
      dustSeed[i * 4 + 2] = (hash1(i * 31.1 + 3.9) - 0.5) * 0.44;
      dustSeed[i * 4 + 3] = hash1(i * 41.9 + 7.3);
    }
    dustGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(dustSeed, 4));
    this.cytoDustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...BOUNCE_UNIFORMS,
        uTime: { value: 0 },
        uCrystallize: { value: 1.0 },
      },
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vViewDirW;
        varying float vKind;
        varying float vDepth;
        void main() {
          float ph = aSeed.w * 6.28318;
          float ang = uTime * (0.045 + aSeed.w * 0.035) * (mod(aSeed.w * 100.0, 2.0) > 1.0 ? 1.0 : -1.0);
          float cs = cos(ang), sn = sin(ang);
          vec2 orb = vec2(aSeed.x * cs - aSeed.y * sn, aSeed.x * sn + aSeed.y * cs);
          vec3 center = vec3(
            orb.x + sin(uTime * 1.4 + ph) * 0.012,
            orb.y + cos(uTime * 1.2 - ph) * 0.012,
            aSeed.z + sin(uTime * 0.9 + ph * 1.7) * 0.018
          );
          float sc = 0.55 + aSeed.w * 1.15;
          vec3 p = position * sc + center;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDirW = normalize(cameraPosition - wp.xyz);
          vKind = aSeed.w;
          vDepth = clamp((aSeed.z + 0.25) / 0.50, 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        ${EVOLVE_BOUNCE_GLSL}
        uniform float uCrystallize;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vViewDirW;
        varying float vKind;
        varying float vDepth;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(vViewDirW);
          vec3 L = normalize(vec3(-0.56, 0.58, 0.59));
          float ndl = max(dot(N, L), 0.0);
          float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
          float spec = pow(max(dot(N, normalize(L + V)), 0.0), 36.0);
          float rim = pow(1.0 - ndv, 2.2);
          vec3 base = vKind > 0.78
            ? vec3(0.46, 0.34, 0.09)
            : mix(vec3(0.06, 0.30, 0.22), vec3(0.14, 0.44, 0.34), vKind);
          vec3 bDiff;
          vec3 bSpec;
          evalEvolveBounce(vWorldPos, N, V, base, 0.20, 0.85, bDiff, bSpec);
          vec3 col = base * (0.34 + 0.90 * ndl) + bDiff * 0.55 + vec3(0.92, 1.0, 0.90) * spec * 0.85 + base * rim * 0.70;
          col = mix(vec3(0.016, 0.068, 0.056), col, 0.45 + 0.55 * vDepth);
          float a = (0.42 + 0.44 * vDepth) * uCrystallize;
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this.cytoDustMesh = new THREE.InstancedMesh(dustGeo, this.cytoDustMat, CYTO_DUST);
    this.cytoDustMesh.frustumCulled = false;
    this.cytoDustMesh.renderOrder = 4;

    this.membraneGroup = new THREE.Group();
    this.membraneGroup.add(this.memInnerMesh, this.cytoVacuoles, this.cytoskeletonGroup, this.cytoDustMesh, this.memOuterMesh);
    this.membraneGroup.visible = false;
    this.cellGroup.add(this.membraneGroup);

    this.MAX_NODULES = 96;
    this.noduleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.015, 1),
      createDICOrganelleMaterial({ isVacuole: true, beckeColor: new THREE.Color(0x283e36), alpha: 0.70 }),
      this.MAX_NODULES
    );
    this.noduleMesh.count = 0;
    this.noduleMesh.renderOrder = 9;
    this.membraneGroup.add(this.noduleMesh);

    // Precompute Fibonacci-sphere nodule parameters once (zero per-frame acos/sqrt/hash!)
    this._noduleTable = new Array(this.MAX_NODULES);
    const goldenAng = Math.PI * (1 + Math.sqrt(5));
    for (let i = 0; i < this.MAX_NODULES; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / this.MAX_NODULES);
      this._noduleTable[i] = {
        sinPhi: Math.sin(phi),
        cosPhi: Math.cos(phi),
        baseTheta: goldenAng * i,
        scaleSeed: 0.68 + hash1(i * 4.9) * 0.45,
      };
    }

    // Precompute cilia ring geometry table once
    this._ciliaTable = new Array(108);
    for (let i = 0; i < 108; i++) {
      const a = (i / 108) * Math.PI * 2;
      this._ciliaTable[i] = {
        a,
        cosA: Math.cos(a),
        sinA: Math.sin(a),
        zFac: Math.sin(i * 1.9) * 0.18,
      };
    }

    this.nucleusGroup = createNucleusGroup(this.nucleusTex);
    this.nucleusGroup.visible = false;
    this.nucleusGroup.scale.setScalar(0.001);
    this.cellGroup.add(this.nucleusGroup);

    this.erGroup = createRoughERGroup(this.erTex);
    this.erGroup.visible = false;
    this.cellGroup.add(this.erGroup);

    this.organellesRoot = new THREE.Group();
    this.cellGroup.add(this.organellesRoot);

    this.colonyRoot = new THREE.Group();
    this.worldGroup.add(this.colonyRoot);

    this.ciliaMesh = new THREE.InstancedMesh(
      buildCurvedCiliumGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x8ccab4, transparent: true, opacity: 0.62 }),
      108
    );
    this.ciliaMesh.visible = false;
    this.cellGroup.add(this.ciliaMesh);

    this.chitinGroup = new THREE.Group();
    const chMat = createDICOrganelleMaterial({
      baseColor: new THREE.Color(0xd2a95c),
      darkColor: new THREE.Color(0x634a1e),
      beckeColor: new THREE.Color(0x241c0c),
      alpha: 0.88,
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
      edgeAlpha: 0.82,
      wobbleAmp: 0.08,
    });

    // 6. TRUE SCULPTED 3D RNA RIBONUCLEOTIDE HELICES & 3D ANTIPARALLEL B-DNA DOUBLE HELICES (NO MORE FLAT STRINGS!)
    const molShadowGeo = new THREE.PlaneGeometry(0.92, 0.34);
    const molShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          float a = smoothstep(1.0, 0.15, d);
          gl_FragColor = vec4(0.004, 0.020, 0.018, a * a * 0.42);
        }
      `,
    });

    const rnaGeo = buildSculptedRnaGeometry();
    const rnaPhases = new Float32Array(this.MAX_RNA);
    this.rnaGrowthArr = new Float32Array(this.MAX_RNA);
    for (let i = 0; i < this.MAX_RNA; i++) {
      rnaPhases[i] = hash1(i * 21.3) * Math.PI * 2;
      this.rnaGrowthArr[i] = 1.0;
    }
    rnaGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(rnaPhases, 1));
    this.rnaGrowthAttr = new THREE.InstancedBufferAttribute(this.rnaGrowthArr, 1);
    rnaGeo.setAttribute("aGrowth", this.rnaGrowthAttr);
    this.rnaPhotoMat = createSculptedBiopolymerMaterial(BOUNCE_UNIFORMS, {
      kind: "rna",
      instanced: true,
      flexAmp: 0.020,
      opacity: 0.98,
    });
    this.rnaMesh = new THREE.InstancedMesh(rnaGeo, this.rnaPhotoMat, this.MAX_RNA);
    this.rnaMesh.frustumCulled = false;
    this.rnaMesh.count = 0;
    this.rnaMesh.renderOrder = 6;
    this.rnaMesh.userData.bioKind = "rna";
    this.cellGroup.add(this.rnaMesh);

    this.rnaShadowMesh = new THREE.InstancedMesh(molShadowGeo, molShadowMat, this.MAX_RNA);
    this.rnaShadowMesh.frustumCulled = false;
    this.rnaShadowMesh.count = 0;
    this.rnaShadowMesh.renderOrder = 3;
    this.cellGroup.add(this.rnaShadowMesh);

    const dnaGeo = buildSculptedDnaGeometry();
    const dnaPhases = new Float32Array(this.MAX_DNA);
    this.dnaGrowthArr = new Float32Array(this.MAX_DNA);
    for (let i = 0; i < this.MAX_DNA; i++) {
      dnaPhases[i] = hash1(i * 29.1) * Math.PI * 2;
      this.dnaGrowthArr[i] = 1.0;
    }
    dnaGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(dnaPhases, 1));
    this.dnaGrowthAttr = new THREE.InstancedBufferAttribute(this.dnaGrowthArr, 1);
    dnaGeo.setAttribute("aGrowth", this.dnaGrowthAttr);
    this.dnaPhotoMat = createSculptedBiopolymerMaterial(BOUNCE_UNIFORMS, {
      kind: "dna",
      instanced: true,
      flexAmp: 0.012,
      opacity: 0.99,
    });
    this.dnaMesh = new THREE.InstancedMesh(dnaGeo, this.dnaPhotoMat, this.MAX_DNA);
    this.dnaMesh.frustumCulled = false;
    this.dnaMesh.count = 0;
    this.dnaMesh.renderOrder = 7;
    this.dnaMesh.userData.bioKind = "dna";
    this.cellGroup.add(this.dnaMesh);

    this.dnaShadowMesh = new THREE.InstancedMesh(molShadowGeo, molShadowMat, this.MAX_DNA);
    this.dnaShadowMesh.frustumCulled = false;
    this.dnaShadowMesh.count = 0;
    this.dnaShadowMesh.renderOrder = 3;
    this.cellGroup.add(this.dnaShadowMesh);

    // 7. REAL 3D 2-RNA -> 1-DNA BASE-PAIR HYBRIDIZATION POOL (sculpted 3D RNA strands zipping into 3D B-DNA!)
    this.hybridGroup = new THREE.Group();
    this.cellGroup.add(this.hybridGroup);
    const hybridRnaGeo = buildSculptedRnaGeometry();
    const hybridDnaGeo = buildSculptedDnaGeometry();
    const hybridRingGeo = new THREE.PlaneGeometry(1.25, 1.25);
    for (let i = 0; i < 4; i++) {
      const mA = createSculptedBiopolymerMaterial(BOUNCE_UNIFORMS, { kind: "rna", instanced: false, flexAmp: 0.022, opacity: 0.99 });
      const mB = createSculptedBiopolymerMaterial(BOUNCE_UNIFORMS, { kind: "rna", instanced: false, flexAmp: 0.022, opacity: 0.99 });
      const mD = createSculptedBiopolymerMaterial(BOUNCE_UNIFORMS, { kind: "dna", instanced: false, flexAmp: 0.012, opacity: 0.99 });
      mA.uniforms.uPhaseSingle.value = i * 1.4;
      mB.uniforms.uPhaseSingle.value = i * 1.4 + 2.1;
      mD.uniforms.uPhaseSingle.value = i * 1.7;
      const mR = this.createOpticalRippleMat(0xe5b24c);
      const sA = new THREE.Mesh(hybridRnaGeo, mA);
      const sB = new THREE.Mesh(hybridRnaGeo, mB);
      const sD = new THREE.Mesh(hybridDnaGeo, mD);
      const sR = new THREE.Mesh(hybridRingGeo, mR);
      sA.renderOrder = 9;
      sB.renderOrder = 9;
      sD.renderOrder = 10;
      sR.renderOrder = 8;
      const grp = new THREE.Group();
      grp.add(sR, sA, sB, sD);
      grp.visible = false;
      this.hybridGroup.add(grp);
      this.hybridPool.push({ grp, sA, sB, sD, sR, mA, mB, mD, mR, inUse: false });
    }

    // 8. LIVE INTRACELLULAR VESICULAR TRAFFICKING POOL (ER->Golgi COPII, Golgi->RNA, Nuclear Import, Mito ATP!)
    this.MAX_TRAFFIC = 48;
    this.trafficMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.058, 2),
      createDICOrganelleMaterial({
        isVacuole: false,
        baseColor: new THREE.Color(0xfcfef6),
        darkColor: new THREE.Color(0x425648),
        beckeColor: new THREE.Color(0x101c16),
        alpha: 0.97,
      }),
      this.MAX_TRAFFIC
    );
    this.trafficMesh.count = 0;
    this.trafficMesh.frustumCulled = false;
    this.trafficMesh.renderOrder = 8;
    const initCol = new THREE.Color(0xffffff);
    for (let i = 0; i < this.MAX_TRAFFIC; i++) this.trafficMesh.setColorAt(i, initCol);
    this.trafficMesh.instanceColor.needsUpdate = true;
    this.cellGroup.add(this.trafficMesh);

    // Subtle Optical Refractive Reaction Micro-Droplets
    this.MAX_SPARKS = 140;
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.026, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }),
      this.MAX_SPARKS
    );
    this.sparkMesh.count = 0;
    this.sparkMesh.renderOrder = 11;
    this.worldGroup.add(this.sparkMesh);
  }

  /* Build & asynchronously bake the 2.5D paged bounce-light volume (<= 7 ms slices + smooth arrival fade) */
  scheduleBounceBake(force = false) {
    const s = this.state;
    const radBucket = Math.round((this.cellRadius || 1.6) * 2);
    const sig = `${s.membranes > 0 ? 1 : 0}:${radBucket}:${s.organelles > 0 ? 1 : 0}:${s.nucleus > 0 ? 1 : 0}:${s.eukaryotic > 0 ? 1 : 0}:${Math.min(s.mitochondria, 6)}:${s.kingdom}:${s.evoTier}`;
    if (!force && sig === this._lastBounceSig) return;
    this._lastBounceSig = sig;

    const floorZ = this.FLOOR_Z ?? -3.4;
    const cellY = 0 - floorZ; // Height of focal cell plane above benthic floor (3.4)
    const r = Math.max(1.4, this.cellRadius || 1.8);

    const lights = [...(this.benthicEnv?.lights || [])];
    const blockers = [...(this.benthicEnv?.blockers || [])];

    // Oblique overhead darkfield condenser light area illuminating the central cell & bouncing off wet seabed!
    lights.push({
      kind: "rect",
      center: [-1.4, cellY + 2.2, 1.3],
      axisU: [3.0, 0, 0],
      axisV: [0, 0, 2.6],
      color: [0.46, 0.86, 0.78],
      power: 16.0,
      reach: 15.0,
      facing: { normal: [0.22, -0.94, -0.22], frontBias: 0.25 },
    });

    // Living cellular inner bioluminescence (restrained so colored bounce reads clearly without blowing out cytoplasm!)
    lights.push({
      kind: "point",
      position: [0, cellY + 0.15, 0],
      color: s.kingdom === "plant" ? [0.28, 0.94, 0.48] : s.kingdom === "fungi" ? [0.92, 0.64, 0.26] : [0.32, 0.88, 0.66],
      power: s.membranes > 0 ? 5.2 + Math.min(r, 3.5) * 1.1 : 4.2,
      reach: 7.5,
    });

    if (s.nucleus > 0 && s.membranes > 0) {
      lights.push({
        kind: "point",
        position: [0, cellY + 0.35, 0],
        color: [0.96, 0.78, 0.44],
        power: 4.5,
        reach: 5.5,
      });
      blockers.push({
        minX: -0.62, maxX: 0.62,
        minY: cellY - 0.35, maxY: cellY + 0.35,
        minZ: -0.62, maxZ: 0.62,
      });
    }

    // Warm ATP bioenergetic bounce emitters radiating from Mitochondria!
    const mitoCount = Math.min(this.mitoMeshes.length || s.mitochondria, 6);
    for (let i = 0; i < mitoCount; i++) {
      const m = this.mitoMeshes[i];
      const ang = i === 0 ? 0.24 : i * 2.39996 + 0.24;
      const mx = m ? m.position.x : Math.cos(ang) * r * 0.62;
      const my = m ? m.position.y : Math.sin(ang) * r * 0.58;
      lights.push({
        kind: "point",
        position: [mx, cellY + 0.28, my],
        color: [1.0, 0.50, 0.12],
        power: 6.4,
        reach: 4.8,
      });
    }

    // Chlorophyll plastid emitters in Plantae kingdom or Organelle network
    const greenCount = s.kingdom === "plant" ? 4 : Math.min(s.organelles, 3);
    for (let i = 0; i < greenCount; i++) {
      const ang = (i / Math.max(1, greenCount)) * Math.PI * 2 + 0.75;
      lights.push({
        kind: "point",
        position: [Math.cos(ang) * r * 0.64, cellY + 0.20, Math.sin(ang) * r * 0.58],
        color: [0.22, 0.90, 0.52],
        power: 3.4,
        reach: 4.4,
      });
    }

    // Daughter blastomere satellite aura bounce
    const daughterCount = s.evoTier >= 4 ? 6 : s.evoTier >= 2 ? 2 : 0;
    for (let i = 0; i < daughterCount; i++) {
      const ang = daughterCount === 6 ? (i / 6) * Math.PI * 2 : i * Math.PI + 0.34;
      const dist = r * (s.evoTier >= 4 ? 1.35 : 1.44);
      lights.push({
        kind: "point",
        position: [Math.cos(ang) * dist * 1.08, cellY + 0.18, Math.sin(ang) * dist * 0.90],
        color: [0.36, 0.88, 0.68],
        power: 4.2,
        reach: 4.8,
      });
    }

    const bounceScene = {
      lights,
      blockers,
      settings: {
        bounds: { minX: -18, maxX: 18, minZ: -12, maxZ: 12 },
        pageMetres: 4.0,
        innerCells: 10,
        dirInnerCells: 5,
        heights: [0.35, 1.55, 3.25, 4.85],
        topFade: [5.4, 8.8],
        maxIrradiance: 10.0,
        softening: 1.35,
        sliceMs: 7,
        includeAutoBounce: true,
      },
    };

    const bakeToken = ++this._bounceBakeToken;
    const arrivalToken = this.bounceArrival.begin();
    bakeBounceLightInSlices(bounceScene, () => bakeToken === this._bounceBakeToken)
      .then((volume) => {
        if (!volume || bakeToken !== this._bounceBakeToken) return;
        const alreadyArrived = this.bounceArrival.hasArrived();
        this._bounceGpu = installBounceVolume(BOUNCE_UNIFORMS, volume, this._bounceGpu, alreadyArrived);
        this.bounceArrival.markReady(arrivalToken);
        this.bounceLightStats = volume.stats;
        if (alreadyArrived) setBounceStrength(BOUNCE_UNIFORMS, 1.0);
      })
      .catch(() => {});
  }

  /* Initialize 1-to-1 Viscous Low-Reynolds-Number Physics Bodies (ZERO cartoon rapid spinning!) */
  initMolecularPools() {
    this.rnaData = [];
    for (let i = 0; i < this.MAX_RNA; i++) {
      const ang = i * 2.3999632 + hash1(i * 3.1) * 0.32;
      const r = 0.20 + Math.sqrt(((i + 0.5) % 80) / 80) * 1.48;
      const z = (hash1(i * 7.3 + 2) - 0.5) * 0.36;
      const targetScale = 0.72 + hash1(i * 16.9) * 0.34;
      this.rnaData.push({
        kind: "rna",
        pos: new THREE.Vector3(Math.cos(ang) * r * 1.02, Math.sin(ang) * r * 0.90, z),
        vel: new THREE.Vector3((hash1(i * 4.1) - 0.5) * 0.14, (hash1(i * 6.3) - 0.5) * 0.14, (hash1(i * 8.7) - 0.5) * 0.04),
        rot: new THREE.Euler((hash1(i * 2.1) - 0.5) * 0.32, (hash1(i * 3.7) - 0.5) * 0.32, hash1(i * 5.9) * Math.PI * 2),
        vrot: new THREE.Vector3(0, 0, (hash1(i * 14.3) - 0.5) * 0.16),
        radius: 0.21 * (targetScale / 0.88),
        mass: 1.0,
        scale: 0,
        growth: 1.0,
        targetScale,
        phase: hash1(i * 21.3) * Math.PI * 2,
      });
    }

    this.dnaData = [];
    for (let i = 0; i < this.MAX_DNA; i++) {
      const ang = i * 2.3999632 + 1.2 + hash1(i * 5.3) * 0.32;
      const r = 0.18 + Math.sqrt(((i + 0.5) % 52) / 52) * 1.38;
      const z = (hash1(i * 9.7 + 6) - 0.5) * 0.32;
      const targetScale = 0.78 + hash1(i * 18.3) * 0.28;
      this.dnaData.push({
        kind: "dna",
        pos: new THREE.Vector3(Math.cos(ang) * r * 1.02, Math.sin(ang) * r * 0.90, z),
        vel: new THREE.Vector3((hash1(i * 5.1) - 0.5) * 0.10, (hash1(i * 7.7) - 0.5) * 0.10, (hash1(i * 9.9) - 0.5) * 0.03),
        rot: new THREE.Euler((hash1(i * 3.3) - 0.5) * 0.26, (hash1(i * 4.9) - 0.5) * 0.26, hash1(i * 6.7) * Math.PI * 2),
        vrot: new THREE.Vector3(0, 0, (hash1(i * 12.7) - 0.5) * 0.11),
        radius: 0.26 * (targetScale / 0.90),
        mass: 2.5,
        scale: 0,
        growth: 1.0,
        targetScale,
        phase: hash1(i * 29.1) * Math.PI * 2,
      });
    }
  }

  /* Initialize Finite Golden-Amber Refractive Lipid Droplets + High-Yield Twin-Droplet Clusters */
  initHydrothermalNutrients() {
    this.nutMat = createOpticalLipidDropletMaterial();
    const nutGeo = new THREE.SphereGeometry(0.112, 22, 18);
    const haloGeo = new THREE.PlaneGeometry(0.46, 0.46);
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          float coreGlow = exp(-d * d * 4.5) * 0.42;
          float phaseRing = exp(-pow((d - 0.62) / 0.14, 2.0)) * 0.28;
          vec3 col = mix(vec3(0.86, 0.56, 0.14), vec3(1.25, 1.02, 0.52), coreGlow / max(coreGlow + phaseRing, 0.001));
          float a = clamp(coreGlow + phaseRing, 0.0, 0.58) * smoothstep(1.0, 0.72, d);
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });

    this.nutrientsRoot = new THREE.Group();
    this.worldGroup.add(this.nutrientsRoot);

    for (let i = 0; i < this.MAX_VENT_POOL; i++) {
      const isCluster = i % 7 === 3; // 3 natural coalescing twin-droplet lipid clusters (+2 RNA burst!)
      const grp = new THREE.Group();
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(0, 0, -0.05);
      if (isCluster) halo.scale.setScalar(1.38);
      const drop = new THREE.Mesh(nutGeo, this.nutMat);
      drop.userData.bioKind = isCluster ? "cluster" : "nutrient";
      grp.add(halo, drop);
      if (isCluster) {
        const drop2 = new THREE.Mesh(nutGeo, this.nutMat);
        drop2.position.set(0.105, 0.058, 0.015);
        drop2.scale.setScalar(0.76);
        drop2.userData.bioKind = "cluster";
        grp.add(drop2);
      }

      const isInitiallyActive = i < 16;
      const a = (i / 16) * Math.PI * 2 + hash1(i * 4.3) * 0.45;
      const dist = 2.35 + hash1(i * 7.9) * 1.95;
      grp.position.set(Math.cos(a) * dist * 1.24, Math.sin(a) * dist * 0.80, (hash1(i * 11.3) - 0.5) * 0.42);
      const baseScale = isCluster ? 0.98 : 0.64 + hash1(i * 13.1) * 0.56;
      grp.scale.setScalar(isInitiallyActive ? baseScale : 0.001);
      grp.visible = isInitiallyActive;

      grp.userData.bioKind = isCluster ? "cluster" : "nutrient";
      grp.userData.isCluster = isCluster;
      grp.userData.yield = isCluster ? 2 : 1;
      grp.userData.state = isInitiallyActive ? "active" : "dormant";
      grp.userData.baseScale = baseScale;
      grp.userData.curScale = isInitiallyActive ? baseScale : 0.001;
      grp.userData.vel = new THREE.Vector3((hash1(i * 5.9) - 0.5) * 0.24, (hash1(i * 8.1) - 0.5) * 0.24, 0);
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
      orb.userData.yield = orb.userData.isCluster || (this.twists?.hasMutation("coalesce") && Math.random() < 0.35) ? 2 : 1;
      orb.visible = true;
      orb.position.set(
        ventPos.x + (Math.random() - 0.5) * 0.7,
        ventPos.y + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.4
      );
      const toCenter = new THREE.Vector3(-ventPos.x, -ventPos.y, 0).normalize();
      const perp = new THREE.Vector3(-toCenter.y, toCenter.x, 0);
      orb.userData.vel
        .copy(toCenter)
        .multiplyScalar(1.25 + Math.random() * 0.45)
        .addScaledVector(perp, (Math.random() - 0.5) * 0.6);
      spawned++;
    }
    this.ventWaveIndex = (this.ventWaveIndex + 1) % VENT_POSITIONS.length;
    for (const vIdx of ventsTriggered) {
      this.ventRings[vIdx].userData.pulse = 1.0;
    }
    return spawned;
  }

  spawnShockwave(pos, colorHex = 0x3b453a, maxRadius = 1.1, dur = 0.54) {
    const mat = this.createOpticalRippleMat(colorHex);
    const mesh = new THREE.Mesh(this.waveQuadGeo, mat);
    mesh.position.copy(pos);
    mesh.position.z += 0.14;
    mesh.scale.setScalar(maxRadius);
    this.shockwaveGroup.add(mesh);
    this.shockwaves.push({ mesh, mat, t: 0, dur, maxRadius });
  }

  spawnSparkBurst(pos, count, colorHex = 0x7b6a34, speed = 1.1) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.MAX_SPARKS) this.sparks.shift();
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.3).normalize();
      this.sparks.push({
        pos: pos.clone(),
        vel: dir.multiplyScalar(speed * (0.35 + Math.random() * 0.75)),
        color: col,
        life: 0.42 + Math.random() * 0.34,
        maxLife: 0.76,
        size: 0.48 + Math.random() * 0.55,
      });
    }
  }

  spawnTrafficPacket(start, end, kind = "copii") {
    if (this.trafficPackets.length >= this.MAX_TRAFFIC) this.trafficPackets.shift();
    const mid = start.clone().lerp(end, 0.5);
    const dir = end.clone().sub(start);
    const len = Math.max(0.2, dir.length());
    const perp = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
    const bend = (Math.random() < 0.5 ? 1 : -1) * Math.min(0.42, len * 0.28);
    const ctrl = mid.addScaledVector(perp, bend);
    ctrl.z = 0.08 + (Math.random() - 0.5) * 0.10;
    const durMap = { copii: 0.95, rna_bud: 0.85, nuc_import: 0.72, atp: 0.80 };
    this.trafficPackets.push({
      start: start.clone(),
      ctrl,
      end: end.clone(),
      kind,
      t: 0,
      dur: (durMap[kind] || 0.85) * (0.85 + Math.random() * 0.30),
      size: kind === "atp" ? 0.78 : kind === "nuc_import" ? 0.92 : 0.88,
    });
  }

  consumePhysicalNutrient(preferredOrb = null, tapWorldPos = null, spawnCount = 1) {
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

    // Immediately initiate a real concave endocytic membrane cup facing the incoming droplet!
    this.cupPos.copy(entryDir);
    this.cupTarget = Math.max(this.cupTarget, orb.userData.isCluster ? 0.88 : 0.62);
    window.__owaBioSfx?.(orb.userData.isCluster ? "cluster" : "endocytosis");

    const nSpawns = Math.max(1, spawnCount);
    for (let k = 0; k < nSpawns; k++) {
      if (this.pendingRnaSpawns.length < 24) {
        const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22, 0);
        this.pendingRnaSpawns.push({
          pos: membranePoint.clone().multiplyScalar(0.80).add(jitter),
          vel: entryDir.clone().multiplyScalar(-0.95),
        });
      }
    }
    this.spawnSparkBurst(start, orb.userData.isCluster ? 5 : 3, 0x8f7a38, 0.72);
    return true;
  }

  triggerStorageFullBounce(tapWorldPos = null) {
    const dir = tapWorldPos && tapWorldPos.lengthSq() > 0.01 ? tapWorldPos.clone().normalize() : new THREE.Vector3(0, 1, 0);
    this.ripplePos.copy(dir);
    this.rippleAmp = 0.85;
    this.rippleTime = 0;
    this.warnFlash = 0.95;
    this.pulseShock = Math.min(1, this.pulseShock + 0.30);
    const hitPos = dir.multiplyScalar(Math.max(1.2, this.cellRadius * 0.98));
    this.spawnShockwave(hitPos, 0x8c5c22, 0.85, 0.40);
    window.__owaBioSfx?.("cap_bounce");
    this.showStatus(
      `RNA STORAGE FULL (${this.state.rna}/${this.state.rnaMax}) · Build Membrane (+5 cap) or Form DNA`,
      2.6
    );
  }

  triggerPoolDepletedFeedback() {
    const rem = Math.max(0.1, this.VENT_INTERVAL - this.ventTimer).toFixed(1);
    for (const r of this.ventRings) r.userData.pulse = Math.max(r.userData.pulse, 0.65);
    window.__owaBioSfx?.("cap_bounce");
    this.showStatus(`HYDROTHERMAL NUTRIENTS DEPLETED · Next +${this.VENT_BATCH} erupting in ${rem}s`, 2.0);
  }

  triggerDnaFusion() {
    const rad = Math.max(0.85, (this.cellRadius || 1.4) * 0.52);
    const a = Math.random() * Math.PI * 2;
    const nRna = this.rnaMesh.count;
    let pA, pB, center;
    if (nRna >= 2) {
      pA = this.rnaData[nRna - 1].pos.clone();
      pB = this.rnaData[nRna - 2].pos.clone();
      // Keep the two converging strands cleanly separated enough so base-pairing zipper reads clearly!
      if (pA.distanceTo(pB) < 0.55) {
        const sep = new THREE.Vector3(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.04);
        pA.add(sep);
        pB.sub(sep);
      }
      center = pA.clone().add(pB).multiplyScalar(0.5);
      const maxLen = Math.max(0.45, rad * 0.86);
      if (center.length() > maxLen) center.setLength(maxLen * 0.72);
    } else {
      center = new THREE.Vector3(Math.cos(a) * rad * 0.40, Math.sin(a) * rad * 0.40, (Math.random() - 0.5) * 0.14);
      const offset = new THREE.Vector3(Math.cos(a + 1.1) * 0.54, Math.sin(a + 1.1) * 0.54, 0.06);
      pA = center.clone().add(offset);
      pB = center.clone().sub(offset);
    }
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(center.clone());
    const triad = this.hybridPool.find((h) => !h.inUse) || null;
    if (triad) {
      triad.inUse = true;
      triad.grp.visible = true;
      triad.sA.visible = true;
      triad.sB.visible = true;
      triad.sD.visible = true;
      triad.mA.uniforms.uOpacity.value = 0.98;
      triad.mB.uniforms.uOpacity.value = 0.98;
      triad.mA.uniforms.uGrowthSingle.value = 1.0;
      triad.mB.uniforms.uGrowthSingle.value = 1.0;
      triad.mD.uniforms.uGrowthSingle.value = 0.0;
      triad.mD.uniforms.uOpacity.value = 0.0;
    }
    this.fusionAnims.push({ pA, pB, center, triad, baseAng: Math.atan2(pB.y - pA.y, pB.x - pA.x), t: 0, dur: 0.86 });
    this.pulseShock = Math.min(1, this.pulseShock + 0.24);
    this.applyRadialImpulse(center, 1.35, 0.85);
    this.spawnBioCallout(center, "2 RNA → B-DNA", "amber");
    window.__owaBioSfx?.("dna_zip");
    this.twists?.onDnaZip();
  }

  triggerNucleusExport() {
    const a = Math.random() * Math.PI * 2;
    const porePos = new THREE.Vector3(Math.cos(a) * 0.74, Math.sin(a) * 0.70, 0.10);
    // Draw a real RNA precursor micro-packet into an adjacent nuclear pore before chromatin export!
    const importAng = a + 0.9;
    const importStart = new THREE.Vector3(Math.cos(importAng) * 1.55, Math.sin(importAng) * 1.42, 0.08);
    const importPore = new THREE.Vector3(Math.cos(importAng) * 0.68, Math.sin(importAng) * 0.64, 0.08);
    this.spawnTrafficPacket(importStart, importPore, "nuc_import");
    this.nucFlash = Math.max(this.nucFlash, 0.42);
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(porePos.clone());
    this.spawnShockwave(porePos, 0x6e5a2b, 0.58, 0.44);
  }

  /* ==========================================================================
     REAL BIOLOGICAL MORPHOGENESIS UPGRADE ANIMATIONS
     ========================================================================== */

  // 1. MEMBRANE UPGRADE: Inward phospholipid fusion vesicles + traveling bilayer polymerization wave!
  triggerMembraneExpand(newLevel = this.state.membranes) {
    this.membraneFlash = 0.52;
    this.memUpgradeWave = 1.0;
    this.cellRadiusVel += 4.2;
    this.rippleAmp = 0.78;
    this.rippleTime = 0;

    const r = Math.max(1.65, this.cellRadius || 1.8);
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.12), 0x3b523d, r * 1.42, 0.72);
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.12), 0x5c6b55, r * 1.18, 0.52);

    const count = 16;
    for (let k = 0; k < count; k++) {
      if (this.fusionVesicles.length >= this.MAX_FUSION_VESICLES) this.fusionVesicles.shift();
      const ang = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const startR = r * (1.32 + Math.random() * 0.28);
      const endR = r * 0.99;
      this.fusionVesicles.push({
        ang,
        start: new THREE.Vector3(Math.cos(ang) * startR * 1.04, Math.sin(ang) * startR * 0.96, 0.14 + (Math.random() - 0.5) * 0.16),
        end: new THREE.Vector3(Math.cos(ang) * endR * 1.04, Math.sin(ang) * endR * 0.96, 0.10),
        t: -Math.random() * 0.16,
        dur: 0.86 + Math.random() * 0.24,
        size: 0.85 + Math.random() * 0.48,
        fused: false,
      });
    }
    this.applyRadialImpulse(new THREE.Vector3(0, 0, 0), r * 1.05, 0.85);
    this.spawnBioCallout(new THREE.Vector3(0, r * 0.82, 0.2), `BILAYER ASSEMBLY · ×${Math.max(1, newLevel)}`, "sage");
    window.__owaBioSfx?.("membrane_fuse");
    this.showStatus(`MEMBRANE ×${Math.max(1, newLevel)} · Phospholipid bilayer fused (+5 RNA capacity)`, 2.4);
  }

  // 2. NUCLEUS UPGRADE: Chromatin spiral condensation + double nuclear envelope unfurling!
  triggerNucleusUpgrade(newLevel = this.state.nucleus) {
    this.nucFlash = 1.0;
    this.pulseShock = 0.52;
    if (newLevel <= 1) {
      this.nucUnfurl = 0.0;
      this.nucleusGroup.scale.setScalar(0.32);
    } else {
      this.nucUnfurl = 0.45;
    }
    for (let i = 0; i < this.dnaMesh.count; i++) {
      const d = this.dnaData[i];
      const toC = d.pos.clone().negate();
      const len = toC.length();
      if (len > 0.3 && len < 2.4) {
        toC.normalize();
        d.vel.x += (toC.x * 0.95 - toC.y * 0.55);
        d.vel.y += (toC.y * 0.95 + toC.x * 0.55);
      }
    }
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.20), 0x7c6838, 1.55, 0.72);
    this.spawnBioCallout(new THREE.Vector3(0, 0.65, 0.25), "NUCLEAR ENVELOPE", "amber");
    window.__owaBioSfx?.("nucleus_condense");
    this.showStatus(`NUCLEUS ×${Math.max(1, newLevel)} · Chromatin condensed & nuclear envelope assembled`, 2.4);
  }

  // 3. EUKARYOTIC CELL (ROUGH ER) UPGRADE: Sequential radial perinuclear lamellar unfurling!
  triggerEukaryoticUpgrade(newLevel = this.state.eukaryotic) {
    this.pulseShock = 0.55;
    const tiers = this.erGroup.userData.tiers || [];
    const activeTiers = clamp(newLevel, 1, tiers.length);
    for (let i = 0; i < tiers.length; i++) {
      const tier = tiers[i];
      if (i < activeTiers) {
        tier.visible = true;
        tier.userData.unfurlTarget = 1.0;
        if (i === activeTiers - 1) {
          tier.userData.unfurlVal = 0.0;
          tier.userData.mat.uniforms.uUnfurl.value = 0.0;
        }
        tier.userData.mat.uniforms.uFlash.value = 1.0;
      }
    }
    // Immediate COPII secretory burst from the newly unfurled Rough ER outward to Golgi!
    for (let k = 0; k < Math.min(4, this.organelleMeshes.length); k++) {
      const target = this.organelleMeshes[k].position;
      const start = target.clone().normalize().multiplyScalar(1.22);
      this.spawnTrafficPacket(start, target, "copii");
    }
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.16), 0x4b6450, 2.05, 0.85);
    this.spawnBioCallout(new THREE.Vector3(0, 1.35, 0.2), "ROUGH ER UNFURLING", "sage");
    window.__owaBioSfx?.("er_unfurl");
    this.showStatus(`EUKARYOTIC CELL ×${Math.max(1, newLevel)} · Rough ER cisternae unfurled around nucleus`, 2.4);
  }

  // 4. ORGANELLE UPGRADE: Curved endomembrane budding feedback
  triggerOrganelleUpgrade(newLevel = this.state.organelles) {
    this.pulseShock = 0.45;
    this.spawnShockwave(new THREE.Vector3(0, 0, 0.16), 0x526b48, 1.35, 0.62);
    const latest = this.organelleMeshes[this.organelleMeshes.length - 1];
    const callPos = latest?.userData?.morph?.end || latest?.position || new THREE.Vector3(0, 0.9, 0.2);
    this.spawnBioCallout(callPos, "ENDOMEMBRANE BUD", "sage");
    window.__owaBioSfx?.("organelle_bud");
    this.twists?.onOrganelleOrMitoUpgrade();
    this.showStatus(`ORGANELLES ×${Math.max(1, newLevel)} · Endomembrane budding active (+auto RNA)`, 2.2);
  }

  // 5. MITOCHONDRIA UPGRADE: Endosymbiosis engulfment (0->1) & Drp1 Binary Fission (x2+)
  triggerMitochondriaUpgrade(newLevel = this.state.mitochondria) {
    this.pulseShock = 0.52;
    const isEndo = newLevel <= 1;
    const label = isEndo
      ? `MITOCHONDRIA ×1 · Endosymbiotic engulfment across bilayer`
      : `MITOCHONDRIA ×${newLevel} · Drp1 binary fission (+${newLevel * 20}% metabolism)`;
    const latest = this.mitoMeshes[this.mitoMeshes.length - 1];
    const pos = latest ? latest.position.clone() : new THREE.Vector3(1.8, 0.4, 0.2);
    this.spawnBioCallout(pos, isEndo ? "ENDOSYMBIOSIS" : "DRP1 BINARY FISSION", "amber");
    window.__owaBioSfx?.(isEndo ? "mito_endo" : "mito_fission");
    this.twists?.onOrganelleOrMitoUpgrade();
    this.showStatus(label, 2.6);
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
          const rad = Math.max(0.45, (this.cellRadius || 1.35) * 0.68);
          r.pos.set(Math.cos(a) * rad, Math.sin(a) * rad * 0.90, (Math.random() - 0.5) * 0.24);
          r.vel.set(-Math.cos(a) * 0.65, -Math.sin(a) * 0.65, 0);
        }
        r.scale = r.targetScale * 0.85;
        r.growth = 0.04;
      }
      for (let idx = this.dnaMesh.count; idx < targetDnaCount; idx++) {
        const spawn = this.pendingDnaSpawns.shift();
        const d = this.dnaData[idx];
        if (spawn) {
          d.pos.copy(spawn);
          d.vel.set((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.35, 0);
        }
        d.scale = d.targetScale * 0.82;
        d.growth = 0.06;
      }
    } else {
      for (let i = 0; i < targetRnaCount; i++) {
        this.rnaData[i].scale = this.rnaData[i].targetScale;
        this.rnaData[i].growth = 1.0;
      }
      for (let i = 0; i < targetDnaCount; i++) {
        this.dnaData[i].scale = this.dnaData[i].targetScale;
        this.dnaData[i].growth = 1.0;
      }
    }

    this.rnaMesh.count = targetRnaCount;
    this.dnaMesh.count = targetDnaCount;

    if (initial) {
      this.coacFade = s.membranes > 0 ? 0.0 : 1.0;
      this.memCrystallize = s.membranes > 0 ? 1.0 : 0.0;
      this.nucUnfurl = s.nucleus > 0 ? 1.0 : 0.0;
    }
    this.cytoskeletonGroup.visible = s.membranes >= 2;
    this.noduleMesh.count = s.membranes > 0 ? clamp(s.membranes * 12, 12, this.MAX_NODULES) : 0;

    // Sync multi-tier Rough ER cisternae (if initial or jumped in QA, set directly!)
    const erTiers = this.erGroup.userData.tiers || [];
    const wantER = s.eukaryotic > 0 && s.membranes > 0;
    this.erGroup.visible = wantER;
    const activeTiers = wantER ? clamp(s.eukaryotic, 1, erTiers.length) : 0;
    for (let i = 0; i < erTiers.length; i++) {
      const tier = erTiers[i];
      if (i < activeTiers) {
        if (!tier.visible && !initial) {
          tier.visible = true;
          tier.userData.unfurlVal = 0.0;
          tier.userData.unfurlTarget = 1.0;
          tier.userData.mat.uniforms.uUnfurl.value = 0.0;
        } else if (initial) {
          tier.visible = true;
          tier.userData.unfurlVal = 1.0;
          tier.userData.unfurlTarget = 1.0;
          tier.userData.mat.uniforms.uUnfurl.value = 1.0;
        }
      } else {
        tier.visible = false;
        tier.userData.unfurlVal = 0.0;
        tier.userData.unfurlTarget = 0.0;
      }
    }

    // Organelles (Golgi, Plastids, Clear Vacuoles) — with curved endomembrane budding animation!
    const targetOrg = clamp(s.organelles, 0, 14);
    while (this.organelleMeshes.length < targetOrg) {
      const i = this.organelleMeshes.length;
      const isGolgi = i % 3 === 0;
      const g = isGolgi ? createGolgiGroup(this.golgiTex) : createVesicleGroup(i % 3 === 1, this.plastidTex);
      const ang = i * 2.39996 + 0.5;
      const rr = Math.max(1.2, this.cellRadius || 2.1) * (0.56 + (i % 3) * 0.08);
      const targetPos = new THREE.Vector3(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, (hash1(i * 11.7) - 0.5) * 0.22);
      g.userData.vel = new THREE.Vector3();
      g.userData.orbitDir = i % 2 === 0 ? 1 : -1;
      g.userData.orbitFrac = 0.56 + (i % 3) * 0.09;
      g.userData.zOff = 0.04 + (hash1(i * 11.7) - 0.5) * 0.14;
      g.userData.colRadius = isGolgi ? 0.42 : 0.30;
      g.userData.baseScale = isGolgi ? 0.88 : 0.92;

      if (initial) {
        g.position.copy(targetPos);
        g.userData.curScale = g.userData.baseScale;
      } else {
        // Curved endomembrane budding from near the center out into the streaming cytoplasm!
        const startPos = targetPos.clone().multiplyScalar(0.22);
        g.position.copy(startPos);
        g.userData.curScale = 0.12;
        g.userData.morph = {
          type: "bud",
          t: 0,
          dur: 1.15,
          start: startPos,
          end: targetPos,
        };
        if (g.userData.photoMat) g.userData.photoMat.uniforms.uUnfurl.value = 0.0;
      }
      this.organellesRoot.add(g);
      this.organelleMeshes.push(g);
    }
    while (this.organelleMeshes.length > targetOrg) this.organellesRoot.remove(this.organelleMeshes.pop());

    // Mitochondria — Endosymbiosis Engulfment (0->1) & Real Binary Fission (x2+)!
    const targetMito = clamp(s.mitochondria, 0, 10);
    while (this.mitoMeshes.length < targetMito) {
      const i = this.mitoMeshes.length;
      const m = createMitochondrionGroup(this.mitoTex);
      // Clear right-flank endosymbiosis entry for i===0 (never hidden under top Step banner!)
      const ang = i === 0 ? 0.24 : i * 2.39996 + 0.24;
      const rr = Math.max(1.4, this.cellRadius || 2.3) * (0.62 + (i % 2) * 0.09);
      const targetPos = new THREE.Vector3(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, 0.08 + (hash1(i * 13.9) - 0.5) * 0.12);
      m.userData.vel = new THREE.Vector3();
      m.userData.orbitDir = i % 2 === 0 ? -1 : 1;
      m.userData.orbitFrac = 0.62 + (i % 2) * 0.09;
      m.userData.zOff = 0.08 + (hash1(i * 13.9) - 0.5) * 0.12;
      m.userData.colRadius = 0.44;
      m.userData.baseScale = 0.96;

      if (initial) {
        m.position.copy(targetPos);
        m.userData.curScale = m.userData.baseScale;
      } else if (i === 0) {
        // Real ENDOSYMBIOSIS: approaches from open right wet-mount medium & indents membrane as it enters!
        const entryDir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0).normalize();
        const startPos = entryDir.clone().multiplyScalar(Math.max(2.2, this.cellRadius) * 1.46);
        m.position.copy(startPos);
        m.userData.curScale = 0.88;
        m.userData.morph = {
          type: "endosymbiosis",
          t: 0,
          dur: 1.55,
          start: startPos,
          end: targetPos,
          entryDir,
          crossed: false,
        };
      } else {
        // Real BINARY FISSION: buds & pinches directly off a parent Mitochondrion & spreads along the ring!
        const parent = this.mitoMeshes[(i - 1) % this.mitoMeshes.length];
        const pPos = parent.position.clone();
        const pAng = Math.atan2(pPos.y, pPos.x);
        const dirSign = i % 2 === 1 ? 1 : -1;
        const destAng = pAng + dirSign * (Math.PI * 0.58);
        const destR = Math.max(1.5, this.cellRadius || 2.3) * m.userData.orbitFrac;
        const destPos = new THREE.Vector3(Math.cos(destAng) * destR, Math.sin(destAng) * destR * 0.92, m.userData.zOff);
        m.position.copy(pPos);
        m.userData.curScale = 0.35;
        m.userData.morph = {
          type: "fission",
          t: 0,
          dur: 1.25,
          parent,
          start: pPos,
          end: destPos,
          splitDone: false,
        };
      }
      this.organellesRoot.add(m);
      this.mitoMeshes.push(m);
    }
    while (this.mitoMeshes.length > targetMito) this.organellesRoot.remove(this.mitoMeshes.pop());

    // Chloroplasts (Plantae kingdom)
    const targetChloro = s.kingdom === "plant" ? clamp(4 + s.evoTier, 4, 8) : 0;
    while (this.chloroMeshes.length < targetChloro) {
      const i = this.chloroMeshes.length;
      const c = createChloroplastGroup(this.plastidTex);
      const ang = (i / Math.max(1, targetChloro)) * Math.PI * 2 + 0.3;
      const rr = Math.max(1.5, this.cellRadius || 2.4) * 0.64;
      c.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.92, 0.06);
      c.userData.vel = new THREE.Vector3();
      c.userData.orbitDir = 1;
      c.userData.orbitFrac = 0.62 + (i % 2) * 0.08;
      c.userData.zOff = 0.06;
      c.userData.colRadius = 0.42;
      c.userData.curScale = initial ? 0.95 : 0.05;
      c.userData.baseScale = 0.95;
      this.organellesRoot.add(c);
      this.chloroMeshes.push(c);
    }
    while (this.chloroMeshes.length > targetChloro) this.organellesRoot.remove(this.chloroMeshes.pop());

    this.ciliaMesh.visible = s.membranes > 0 && s.kingdom === "animal";
    this.chitinGroup.visible = s.membranes > 0 && s.kingdom === "fungi";

    const targetDaughters = s.evoTier >= 4 ? 6 : s.evoTier >= 2 ? 2 : 0;
    while (this.daughterMeshes.length < targetDaughters) {
      const i = this.daughterMeshes.length;
      const dc = createDaughterCellGroup(this.cytoTex, this.nucleusTex, this.plastidTex, this.mitoTex);
      dc.userData.baseAngle = targetDaughters === 6 ? (i / 6) * Math.PI * 2 : i * Math.PI + 0.34;
      dc.userData.angle = dc.userData.baseAngle;
      dc.userData.curScale = initial ? 1 : 0.14;
      dc.userData.budT = initial ? 1.0 : 0.0;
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
    this.scheduleBounceBake(initial);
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

    const setTxt = (el, txt) => {
      if (!el) return;
      if (this._domCache.get(el) !== txt) {
        this._domCache.set(el, txt);
        el.textContent = txt;
      }
    };
    const setW = (el, pct) => {
      if (!el) return;
      const wStr = `${pct.toFixed(1)}%`;
      if (this._domCache.get(el) !== wStr) {
        this._domCache.set(el, wStr);
        el.style.width = wStr;
      }
    };

    setTxt(this.stageNameEl, info.stage);
    if (this.rnaRowEl) this.rnaRowEl.classList.toggle("is-full", rnaFull);
    setTxt(this.rnaValEl, rnaFull ? `${s.rna} / ${s.rnaMax} MAX` : `${s.rna} / ${s.rnaMax}`);
    const fmtRate = (v) => (v === 0 ? "0/s" : `${v > 0 ? "+" : ""}${v.toFixed(v % 1 ? 1 : 0)}/s`);
    if (this.rnaRateEl) {
      setTxt(this.rnaRateEl, fmtRate(s.rnaRate));
      this.rnaRateEl.classList.toggle("is-pos-sage", s.rnaRate > 0);
    }
    setW(this.rnaBarEl, clamp((s.rna / s.rnaMax) * 100, 0, 100));

    const showDna = s.dna > 0 || Boolean(getEvolveGlobal()?.resource?.DNA?.display);
    if (this.dnaRowEl) this.dnaRowEl.classList.toggle("is-hidden", !showDna);
    setTxt(this.dnaValEl, `${s.dna} / ${s.dnaMax}`);
    if (this.dnaRateEl) {
      setTxt(this.dnaRateEl, fmtRate(s.dnaRate));
      this.dnaRateEl.classList.toggle("is-pos-amber", s.dnaRate > 0);
    }
    setW(this.dnaBarEl, clamp((s.dna / s.dnaMax) * 100, 0, 100));

    const effBatch = this.VENT_BATCH + (this.twists?.getVentBatchBonus?.() || 0);
    setTxt(this.ventValEl, `${availNutrients} / ${this.MAX_VENT_POOL}`);
    if (this.ventTimerEl) {
      if (availNutrients >= this.MAX_VENT_POOL) {
        setTxt(this.ventTimerEl, "FULL");
      } else {
        const rateMult = this.twists?.getVentRateMultiplier?.() || 1.0;
        const rem = Math.max(0.1, (this.VENT_INTERVAL - this.ventTimer) / rateMult).toFixed(1);
        setTxt(this.ventTimerEl, `+${effBatch} in ${rem}s`);
      }
    }
    setW(
      this.ventBarEl,
      availNutrients >= this.MAX_VENT_POOL ? 100 : clamp((this.ventTimer / this.VENT_INTERVAL) * 100, 0, 100)
    );

    const rnaAction = document.getElementById("evolution-rna");
    if (rnaAction) {
      rnaAction.classList.toggle("owa-rna-capped", rnaFull);
      rnaAction.classList.toggle("owa-rna-recharging", !rnaFull && availNutrients === 0);
    }

    const counts = [];
    if (s.membranes > 0) counts.push(["Mem", `×${s.membranes}`, false]);
    if (s.organelles > 0) counts.push(["Org", `×${s.organelles}`, false]);
    if (s.nucleus > 0) counts.push(["Nuc", `×${s.nucleus}`, false]);
    if (s.eukaryotic > 0) counts.push(["ER", `×${s.eukaryotic}`, false]);
    if (s.mitochondria > 0) counts.push(["Mito", `×${s.mitochondria}`, false]);
    if (s.kingdom !== "none") counts.push([s.kingdom.toUpperCase(), "", true]);
    if (this.countsEl) {
      const countKey = counts.map((c) => `${c[0]}${c[1]}`).join("|");
      if (this._domCache.get(this.countsEl) !== countKey) {
        this._domCache.set(this.countsEl, countKey);
        this.countsEl.style.display = counts.length ? "flex" : "none";
        this.countsEl.innerHTML = counts
          .map(
            ([k, v, isK]) =>
              `<span class="owa-hud-count-chip${isK ? " is-kingdom" : ""}">${k}${v ? ` ${v}` : ""}</span>`
          )
          .join("");
      }
    }

    const effMag = Math.round(info.baseMag * this.camZoom);
    setTxt(this.magEl, `${effMag}× · ${info.mode}`);
    setTxt(this.camResetBtn, `${Math.round(this.camZoom * 100)}%`);

    if (this.scaleLblEl && this.scaleRuleEl) {
      const rawUm = 12000 / Math.max(80, effMag);
      const niceSteps = [5, 10, 20, 25, 50, 100];
      let chosen = niceSteps[0];
      for (const st of niceSteps) {
        if (Math.abs(st - rawUm) < Math.abs(chosen - rawUm)) chosen = st;
      }
      const pxWidth = clamp(Math.round(64 * (chosen / rawUm)), 44, 104);
      setTxt(this.scaleLblEl, `${chosen} μm`);
      const pxStr = `${pxWidth}px`;
      if (this._domCache.get(this.scaleRuleEl) !== pxStr) {
        this._domCache.set(this.scaleRuleEl, pxStr);
        this.scaleRuleEl.style.width = pxStr;
      }
    }

    if (this.inspectEl) {
      let nextInspect =
        "Drag: Pan Slide  ·  Scroll: Zoom  ·  Right-Drag: 3D Tilt  ·  Click droplets: +RNA  ·  Space: Metabolic Pulse";
      let isActive = false;
      if (this.hoveredActionId && ACTION_BIO_REASONS[this.hoveredActionId]) {
        nextInspect = ACTION_BIO_REASONS[this.hoveredActionId];
        isActive = true;
      } else if (this.statusTimer > 0 && this.statusMessage) {
        nextInspect = this.statusMessage;
        isActive = true;
      } else if (this.hoveredBioKind && BIO_NOTES[this.hoveredBioKind]) {
        nextInspect = BIO_NOTES[this.hoveredBioKind];
        isActive = true;
      }
      this.inspectEl.classList.toggle("is-active", isActive);
      setTxt(this.inspectEl, nextInspect);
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
        this.twists?.addPulseCharge(5);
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
      else if (id === "evolution-membrane") {
        setTimeout(() => {
          const cur = readBioState();
          this.triggerMembraneExpand(cur.membranes);
        }, 20);
      } else if (id === "evolution-organelles") {
        setTimeout(() => this.triggerOrganelleUpgrade(readBioState().organelles), 20);
      } else if (id === "evolution-nucleus") {
        setTimeout(() => this.triggerNucleusUpgrade(readBioState().nucleus), 20);
      } else if (id === "evolution-eukaryotic_cell") {
        setTimeout(() => this.triggerEukaryoticUpgrade(readBioState().eukaryotic), 20);
      } else if (id === "evolution-mitochondria") {
        setTimeout(() => this.triggerMitochondriaUpgrade(readBioState().mitochondria), 20);
      } else if (id.startsWith("evolution-") && id !== "evolution-rna") {
        this.triggerMembraneExpand(this.state.membranes);
      }
    });

    // Show crisp biological mechanism & reason whenever the player hovers an evolution dock action!
    document.addEventListener("pointerover", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const actionWrap = target.closest("#mainColumn .action");
      const id = actionWrap?.id || null;
      if (id !== this.hoveredActionId) {
        this.hoveredActionId = id && ACTION_BIO_REASONS[id] ? id : null;
        this.updateLayoutMode();
      }
    });
    document.addEventListener("pointerout", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest("#mainColumn .action")) {
        const rel = e.relatedTarget instanceof Element ? e.relatedTarget.closest("#mainColumn .action") : null;
        if (!rel) {
          this.hoveredActionId = null;
          this.updateLayoutMode();
        }
      }
    });

    window.addEventListener("resize", () => this.resize());
  }

  /* Unified 3D ray-to-target biological picker (NEVER shadowed by translucent outer cell membrane!) */
  pickBiologicalTarget(forClick = false) {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const ray = this.raycaster.ray;

    // 0. Priority Interactive Twist Targets (Ancient Plasmid Drifter & Bacteriophage Swarm!)
    const twistHit = this.twists?.pickTwistTarget(ray, forClick);
    if (twistHit) return twistHit;

    // 1. Active extracellular golden Lipid Nutrient Droplets & Twin-Droplet Clusters
    const pickMult = this.twists?.getPickRadiusMultiplier?.() || 1.0;
    let bestNut = null;
    let bestNutDist = (forClick ? 0.58 : 0.42) * pickMult;
    for (const orb of this.nutrients) {
      if (orb.userData.state !== "active") continue;
      const d = ray.distanceToPoint(orb.position);
      if (d < bestNutDist) {
        bestNutDist = d;
        bestNut = orb;
      }
    }
    if (bestNut) {
      return {
        kind: bestNut.userData.isCluster ? "cluster" : "nutrient",
        orb: bestNut,
        point: bestNut.position.clone(),
      };
    }

    // 2. Nucleus
    if (this.nucleusGroup.visible && this.nucleusGroup.scale.x > 0.15) {
      const nucR = 0.78 * this.nucleusGroup.scale.x;
      if (ray.distanceToPoint(this.nucleusGroup.position) < nucR) {
        return { kind: "nucleus", point: new THREE.Vector3(0, 0, 0.25) };
      }
    }

    // 3. Organelles (Mitochondria, Chloroplasts, Golgi, Vacuoles/Plastids)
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

    // 5. Supercoiled B-DNA & RNA Filaments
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

    // 6. Rough ER (ring check around nucleus)
    if (this.erGroup.visible) {
      const erHits = this.raycaster.intersectObject(this.erGroup, true);
      if (erHits.length > 0) {
        const p = erHits[0].point;
        const r = Math.hypot(p.x, p.y);
        if (r > 0.72 && r < 1.95) return { kind: "er", point: p.clone() };
      }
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

    if (hit && (hit.kind === "phage" || hit.kind === "plasmid")) {
      this.closeBioPopover();
      if (this.twists?.handleTwistClick(hit)) {
        this.state = readBioState();
        this.syncWorld(false);
        this.updateLayoutMode();
      }
      return;
    }

    if (hit && (hit.kind === "nutrient" || hit.kind === "cluster") && hit.orb) {
      this.closeBioPopover();
      if (cur.rna >= cur.rnaMax) {
        if (this.twists?.hasMutation("capacitor")) {
          const yld = hit.orb.userData.yield || 1;
          if (this.consumePhysicalNutrient(hit.orb, hit.point, 1)) {
            this.twists.grantRna(yld); // Routes overflow directly into Osmotic Capacitor -> DNA!
            this.twists.onNutrientClicked(hit.orb, hit.point);
            this.state = readBioState();
            this.syncWorld(false);
            this.updateLayoutMode();
          }
          return;
        }
        this.triggerStorageFullBounce(hit.point);
        return;
      }
      const rnaBtn = document.querySelector("#evolution-rna:not(.cna) a.button, #evolution-rna:not(.cna) button");
      const maxGain = Math.min(hit.orb.userData.yield || 1, cur.rnaMax - cur.rna);
      if (rnaBtn && maxGain > 0 && this.consumePhysicalNutrient(hit.orb, hit.point, maxGain)) {
        this._fromTap = true;
        for (let k = 0; k < maxGain; k++) rnaBtn.click();
        this._fromTap = false;
        if (hit.orb.userData.isCluster && maxGain >= 2) {
          this.spawnBioCallout(hit.point, "LIPID CLUSTER · +2 RNA", "amber");
        }
        this.twists?.onNutrientClicked(hit.orb, hit.point);
        this.state = readBioState();
        this.syncWorld(false);
        this.updateLayoutMode();
      }
      return;
    }

    if (hit && hit.kind) {
      this.showBioPopover(hit.kind, clientX, clientY);
      window.__owaBioSfx?.("inspect_click");
      if (hit.point) {
        this.spawnShockwave(hit.point, 0x3b4639, 0.52, 0.36);
      }
      return;
    }

    if (this.inspectedKind) {
      this.closeBioPopover();
    }
  }

  /* ==========================================================================
     VISCOUS LOW-REYNOLDS-NUMBER STOKES PHYSICS & SOFT-BODY COLLISIONS
     ========================================================================== */
  stepMolecularPhysics(dt) {
    const s = this.state;
    const nRna = this.rnaMesh.count;
    const nDna = this.dnaMesh.count;
    const hasMem = s.membranes > 0;
    const cellR = hasMem ? Math.max(1.4, this.cellRadius) : 1.48;
    const boundRx = cellR * (hasMem ? 0.86 : 0.90) * 1.04;
    const boundRy = cellR * (hasMem ? 0.86 : 0.84) * 0.95;
    const boundRz = hasMem ? cellR * 0.34 : 0.32;

    const colliders = this._collidersScratch;
    colliders.length = 0;
    if (this.nucleusGroup.visible && this.nucleusGroup.scale.x > 0.15) {
      colliders.push({ x: 0, y: 0, r: 0.82 * this.nucleusGroup.scale.x });
    }
    if (this.erGroup.visible) {
      colliders.push({ x: 0, y: 0, r: 1.24 });
    }

    // Update Organelles + Run Biological Morphogenesis Animations (Budding, Endosymbiosis, Binary Fission!)
    const allOrgs = this._allOrgsScratch;
    allOrgs.length = 0;
    for (let i = 0; i < this.organelleMeshes.length; i++) allOrgs.push(this.organelleMeshes[i]);
    for (let i = 0; i < this.mitoMeshes.length; i++) allOrgs.push(this.mitoMeshes[i]);
    for (let i = 0; i < this.chloroMeshes.length; i++) allOrgs.push(this.chloroMeshes[i]);
    const minOrgR = s.eukaryotic > 0 ? 1.52 : s.nucleus > 0 ? 1.12 : 0.45;
    const maxOrgR = Math.max(minOrgR + 0.3, cellR * 0.77);
    let morphCount = 0;

    for (let i = 0; i < allOrgs.length; i++) {
      const o = allOrgs[i];
      const u = o.userData;
      const targetS = u.baseScale !== undefined ? u.baseScale : 0.95;
      if (u.photoMat) {
        u.photoMat.uniforms.uTime.value = this.t;
        if (u.photoMat.uniforms.uFlash.value > 0) {
          u.photoMat.uniforms.uFlash.value = Math.max(0, u.photoMat.uniforms.uFlash.value - dt * 1.2);
        }
      }

      // Active Morphogenesis State Machine!
      if (u.morph) {
        morphCount++;
        const m = u.morph;
        m.t += dt / m.dur;

        if (m.type === "bud") {
          const e = easeOutCubic(m.t);
          // Smooth curved cytoplasmic arc outward from endomembrane zone
          const mid = m.start.clone().lerp(m.end, 0.5);
          const perp = new THREE.Vector3(-mid.y, mid.x, 0).normalize().multiplyScalar(0.32 * Math.sin(e * Math.PI));
          o.position.lerpVectors(m.start, m.end, e).add(perp);
          const overshoot = 1 + Math.sin(clamp(m.t, 0, 1) * Math.PI) * 0.08;
          u.curScale = lerp(0.14, targetS, e) * overshoot;
          o.scale.setScalar(u.curScale);
          if (u.photoMat) u.photoMat.uniforms.uUnfurl.value = easeOutCubic(m.t * 1.15);
          if (m.t >= 1) {
            if (u.photoMat) u.photoMat.uniforms.uUnfurl.value = 1.0;
            u.morph = null;
          }
          colliders.push({ x: o.position.x, y: o.position.y, r: u.colRadius * u.curScale });
          continue;
        }

        if (m.type === "endosymbiosis") {
          const e = easeInOutCubic(m.t);
          o.position.lerpVectors(m.start, m.end, e);
          const moveDir = m.end.clone().sub(m.start);
          o.rotation.z = Math.atan2(moveDir.y, moveDir.x);
          // Deep phagocytic membrane invagination cup hugging the entering proto-mitochondrion!
          if (m.t > 0.12 && m.t < 0.74) {
            const cupPhase = Math.sin(clamp((m.t - 0.12) / 0.62, 0, 1) * Math.PI);
            this.cupPos.copy(m.entryDir);
            this.cupTarget = Math.max(this.cupTarget, cupPhase * 0.95);
          }
          const crossing = Math.exp(-Math.pow((m.t - 0.45) / 0.14, 2));
          u.curScale = lerp(0.84, targetS, e);
          o.scale.set(u.curScale * (1 + crossing * 0.22), u.curScale * (1 - crossing * 0.16), u.curScale);

          if (m.t >= 0.42 && !m.crossed) {
            m.crossed = true;
            this.ripplePos.copy(m.entryDir);
            this.rippleAmp = 1.35;
            this.rippleTime = 0;
            const hitPt = m.entryDir.clone().multiplyScalar(Math.max(1.5, this.cellRadius) * 0.96);
            this.spawnShockwave(hitPt, 0x6e4b22, 1.05, 0.56);
            if (u.photoMat) u.photoMat.uniforms.uFlash.value = 0.85;
          }
          if (m.t >= 1) {
            o.scale.setScalar(targetS);
            u.morph = null;
          }
          colliders.push({ x: o.position.x, y: o.position.y, r: u.colRadius * u.curScale });
          continue;
        }

        if (m.type === "fission") {
          const parent = m.parent;
          const pMat = parent?.userData?.photoMat;
          if (m.t < 0.46) {
            // Phase 1: Real Drp1 fission constriction furrow pinching parent waist into a figure-8 dumbbell!
            const p = easeInOutCubic(m.t / 0.46);
            const pPos = parent && parent.parent ? parent.position : m.start;
            o.position.copy(pPos);
            o.rotation.z = parent ? parent.rotation.z : 0;
            if (parent) {
              const ps = parent.userData.baseScale || 0.96;
              parent.scale.setScalar(ps);
              if (pMat) {
                pMat.uniforms.uPinch.value = p;
                pMat.uniforms.uFlash.value = p * 0.45;
              }
            }
            // Keep daughter concealed until exact Drp1 cleavage instant so zero ghost overlap!
            u.curScale = 0.001;
            o.scale.setScalar(0.001);
          } else {
            // Phase 2: Clean scission + elastic recoil of parent + smooth curved polar-arc separation!
            const p = easeOutCubic((m.t - 0.46) / 0.54);
            if (!m.splitDone) {
              m.splitDone = true;
              const origin = parent && parent.parent ? parent.position.clone() : m.start.clone();
              m.start.copy(origin);
              m.startAng = Math.atan2(origin.y, origin.x);
              m.startR = Math.max(1.3, Math.hypot(origin.x, origin.y));
              let dAng = Math.atan2(m.end.y, m.end.x) - m.startAng;
              while (dAng > Math.PI) dAng -= Math.PI * 2;
              while (dAng < -Math.PI) dAng += Math.PI * 2;
              m.deltaAng = dAng;
              m.endR = Math.max(1.3, Math.hypot(m.end.x, m.end.y));
              this.spawnShockwave(origin, 0x6e4b22, 0.92, 0.52);
              if (u.photoMat) u.photoMat.uniforms.uFlash.value = 0.95;
            }
            if (parent) {
              const ps = parent.userData.baseScale || 0.96;
              parent.scale.setScalar(ps);
              if (pMat) pMat.uniforms.uPinch.value = Math.max(0, 1.0 - p * 3.2);
            }
            const curAng = (m.startAng || 0) + (m.deltaAng || 0) * p;
            const curR = lerp(m.startR || 1.6, m.endR || 1.8, p);
            o.position.set(Math.cos(curAng) * curR, Math.sin(curAng) * curR * 0.92, u.zOff);
            o.rotation.z = curAng + Math.PI * 0.5;
            u.curScale = lerp(targetS * 0.62, targetS, p);
            o.scale.setScalar(u.curScale);
          }
          if (m.t >= 1) {
            if (parent) {
              parent.scale.setScalar(parent.userData.baseScale || 0.96);
              if (pMat) pMat.uniforms.uPinch.value = 0.0;
            }
            o.scale.setScalar(targetS);
            u.morph = null;
          }
          colliders.push({ x: o.position.x, y: o.position.y, r: u.colRadius * Math.max(0.25, u.curScale) });
          continue;
        }
      }

      // Steady-state viscous cytoplasmic cyclosis coupled to Mitochondrial ATP metabolic output!
      const metaMult = 1.0 + Math.min(s.mitochondria, 8) * 0.16;
      u.curScale = lerp(u.curScale, targetS, clamp(dt * 4.5, 0, 1));
      o.scale.setScalar(u.curScale);

      const rCur = Math.hypot(o.position.x, o.position.y) || 0.001;
      const desiredR = clamp(cellR * u.orbitFrac, minOrgR, maxOrgR);
      const nx = o.position.x / rCur;
      const ny = o.position.y / rCur;
      u.vel.x += (-ny * u.orbitDir * 0.16 * metaMult + nx * (desiredR - rCur) * 1.25) * dt;
      u.vel.y += (nx * u.orbitDir * 0.16 * metaMult + ny * (desiredR - rCur) * 1.25) * dt;

      for (let j = i + 1; j < allOrgs.length; j++) {
        const o2 = allOrgs[j];
        if (o2.userData.morph) continue;
        const dx = o.position.x - o2.position.x;
        const dy = o.position.y - o2.position.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const sameMito = o.userData.bioKind === "mito" && o2.userData.bioKind === "mito";
        const minSep = (u.colRadius + o2.userData.colRadius) * (sameMito ? 1.85 : 1.22);
        if (dist < minSep) {
          const push = (minSep - dist) * (sameMito ? 5.2 : 4.2) * dt;
          const px = (dx / dist) * push;
          const py = (dy / dist) * push;
          u.vel.x += px;
          u.vel.y += py;
          o2.userData.vel.x -= px;
          o2.userData.vel.y -= py;
        }
      }

      const damp = Math.exp(-3.4 * dt);
      u.vel.multiplyScalar(damp);
      o.position.x += u.vel.x * dt;
      o.position.y += u.vel.y * dt;
      o.position.z = u.zOff + Math.sin(this.t * 0.75 + i * 1.7) * 0.03;

      const ex = o.position.x / (boundRx * 0.88);
      const ey = o.position.y / (boundRy * 0.88);
      const emag = Math.hypot(ex, ey);
      if (emag > 1) {
        o.position.x /= emag;
        o.position.y /= emag;
      }

      // Gentle viscous orientation (aligned softly with cytoplasmic flow — ZERO fast spinning!)
      const ang = Math.atan2(o.position.y, o.position.x);
      if (o.userData.bioKind === "mito") {
        o.rotation.z = ang + Math.PI * 0.5 + Math.sin(this.t * 0.45 + i) * 0.12;
      } else if (o.userData.bioKind === "chloro") {
        o.rotation.z = ang + 0.55;
      } else if (o.userData.bioKind === "golgi") {
        o.rotation.z = ang - Math.PI * 0.5;
      } else {
        o.rotation.z = ang * 0.45 + Math.sin(this.t * 0.35 + i) * 0.10;
      }

      colliders.push({ x: o.position.x, y: o.position.y, r: u.colRadius * u.curScale });
    }
    this.activeUpgradeAnims = morphCount + this.fusionVesicles.length;

    // 1-to-1 Molecular Viscous Stokes Flow & Soft-Body Collisions (ZERO per-frame array allocations!)
    const bodies = this._bodiesScratch;
    bodies.length = 0;
    for (let i = 0; i < nRna; i++) {
      const r = this.rnaData[i];
      r.scale = lerp(r.scale, r.targetScale, clamp(dt * 4.5, 0, 1));
      bodies.push(r);
    }
    for (let i = 0; i < nDna; i++) {
      const d = this.dnaData[i];
      const desired = s.nucleus > 0 ? d.targetScale * 0.82 : d.targetScale;
      d.scale = lerp(d.scale, desired, clamp(dt * 4.0, 0, 1));
      bodies.push(d);
    }

    const subSteps = 2;
    const subDt = dt / subSteps;
    // Higher viscous Stokes damping so molecules glide serenely like real microscopic filaments!
    const drag = Math.exp(-3.4 * subDt);
    const cellSize = 0.65;
    const grid = this.spatialGrid;

    for (let step = 0; step < subSteps; step++) {
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const r = Math.hypot(b.pos.x, b.pos.y) + 0.001;
        const swirl = (b.kind === "rna" ? 0.11 : -0.07) * clamp(r / cellR, 0.2, 1.0);
        // Subtle organic Brownian drift + micro-tremor (calm, realistic cytoplasm viscosity!)
        const brownX = Math.sin(this.t * 1.45 + b.phase + b.pos.y * 1.8) * 0.14 + Math.sin(this.t * 9.5 + b.phase * 5.1) * 0.045;
        const brownY = Math.cos(this.t * 1.32 + b.phase * 1.3 + b.pos.x * 1.8) * 0.14 + Math.cos(this.t * 8.7 + b.phase * 4.3) * 0.045;
        b.vel.x += ((-b.pos.y / r) * swirl + brownX) * subDt;
        b.vel.y += ((b.pos.x / r) * swirl + brownY) * subDt;

        if (!hasMem) {
          b.vel.x -= b.pos.x * 0.36 * subDt;
          b.vel.y -= b.pos.y * 0.36 * subDt;
        }
        const targetZ = Math.sin(this.t * 0.55 + b.phase) * boundRz * 0.58;
        b.vel.z += (targetZ - b.pos.z) * 2.0 * subDt;

        b.vel.multiplyScalar(drag);
        b.vel.clampLength(0, 2.2);
        b.pos.addScaledVector(b.vel, subDt);
      }

      grid.clear();
      this._gridPoolIdx = 0;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const cx = Math.floor(b.pos.x / cellSize);
        const cy = Math.floor(b.pos.y / cellSize);
        const key = (cx + 512) * 1024 + (cy + 512);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = this._gridPool[this._gridPoolIdx];
          if (!bucket) {
            bucket = [];
            this._gridPool[this._gridPoolIdx] = bucket;
          } else {
            bucket.length = 0;
          }
          this._gridPoolIdx++;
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

                const sep = overlap * 0.54;
                a.pos.x -= nx * sep * (invA / invSum);
                a.pos.y -= ny * sep * (invA / invSum);
                b.pos.x += nx * sep * (invB / invSum);
                b.pos.y += ny * sep * (invB / invSum);

                const rvx = b.vel.x - a.vel.x;
                const rvy = b.vel.y - a.vel.y;
                const rvz = b.vel.z - a.vel.z;
                const velAlongN = rvx * nx + rvy * ny + rvz * nz;
                if (velAlongN < 0) {
                  // Soft viscous biological restitution (0.38 instead of arcade 0.68!)
                  const jImp = (-(1 + 0.38) * velAlongN) / invSum;
                  a.vel.x -= jImp * invA * nx;
                  a.vel.y -= jImp * invA * ny;
                  b.vel.x += jImp * invB * nx;
                  b.vel.y += jImp * invB * ny;
                  const spinKick = clamp(Math.abs(velAlongN) * 0.14, 0, 0.25);
                  a.vrot.z = clamp(a.vrot.z + (nx * rvy - ny * rvx) * spinKick, -0.32, 0.32);
                  b.vrot.z = clamp(b.vrot.z - (nx * rvy - ny * rvx) * spinKick, -0.32, 0.32);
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
          const minDist = col.r + b.radius * 0.82;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.00001 && d2 < minDist * minDist) {
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const ny = dy / d;
            const push = minDist - d;
            b.pos.x += nx * push * 0.80;
            b.pos.y += ny * push * 0.80;
            const vn = b.vel.x * nx + b.vel.y * ny;
            if (vn < 0) {
              b.vel.x -= 1.30 * vn * nx;
              b.vel.y -= 1.30 * vn * ny;
            }
          }
        }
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
            b.vel.x -= (hasMem ? 1.32 : 1.15) * vn * nx;
            b.vel.y -= (hasMem ? 1.32 : 1.15) * vn * ny;
          }
        }
        if (Math.abs(b.pos.z) > boundRz) {
          b.pos.z = Math.sign(b.pos.z) * boundRz;
          b.vel.z *= -0.45;
        }
      }
    }

    // Write calm, viscous transforms + 5'->3' linear polymerization growth + contact AO shadows for sculpted 3D RNA & DNA!
    // Gently adapt visual scale at high molecular counts so cytoplasm & organelles stay crisp and breathable!
    const rnaDensityScale = lerp(0.84, 0.54, smoothstep01(24, 150, nRna));
    const dnaDensityScale = lerp(0.96, 0.74, smoothstep01(18, 90, nDna));
    let rnaGrowthDirty = false;
    for (let i = 0; i < nRna; i++) {
      const r = this.rnaData[i];
      r.rot.z += r.vrot.z * dt;
      r.vrot.z = lerp(r.vrot.z, Math.sign(r.vrot.z || 1) * 0.06, dt * 1.4);
      if (r.growth < 1.0) {
        r.growth = Math.min(1.0, r.growth + dt / 0.62);
        this.rnaGrowthArr[i] = easeOutCubic(r.growth);
        rnaGrowthDirty = true;
      } else if (this.rnaGrowthArr[i] !== 1.0) {
        this.rnaGrowthArr[i] = 1.0;
        rnaGrowthDirty = true;
      }

      const rollX = r.rot.x + Math.sin(this.t * 0.65 + r.phase) * 0.16;
      const rollY = r.rot.y + Math.cos(this.t * 0.55 + r.phase) * 0.14;
      const sc = r.scale * rnaDensityScale;
      this.dummy.position.copy(r.pos);
      this.dummy.rotation.set(rollX, rollY, r.rot.z);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.rnaMesh.setMatrixAt(i, this.dummy.matrix);

      // Grounded cytoplasmic contact AO shadow slightly SE & beneath the floating 3D RNA helix
      this.dummy.position.set(r.pos.x + 0.04, r.pos.y - 0.04, r.pos.z - 0.085);
      this.dummy.rotation.set(0, 0, r.rot.z);
      this.dummy.scale.set(sc * 0.95 * r.growth, sc * 0.85, 1);
      this.dummy.updateMatrix();
      this.rnaShadowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rnaMesh.instanceMatrix.needsUpdate = true;
    this.rnaShadowMesh.count = nRna;
    this.rnaShadowMesh.instanceMatrix.needsUpdate = true;
    if (rnaGrowthDirty) this.rnaGrowthAttr.needsUpdate = true;

    let dnaGrowthDirty = false;
    for (let i = 0; i < nDna; i++) {
      const d = this.dnaData[i];
      d.rot.z += d.vrot.z * dt;
      d.vrot.z = lerp(d.vrot.z, Math.sign(d.vrot.z || 1) * 0.05, dt * 1.4);
      if (d.growth < 1.0) {
        d.growth = Math.min(1.0, d.growth + dt / 0.55);
        this.dnaGrowthArr[i] = easeOutCubic(d.growth);
        dnaGrowthDirty = true;
      } else if (this.dnaGrowthArr[i] !== 1.0) {
        this.dnaGrowthArr[i] = 1.0;
        dnaGrowthDirty = true;
      }

      const rollX = d.rot.x + this.t * 0.24 + d.phase * 0.4;
      const rollY = d.rot.y + Math.sin(this.t * 0.45 + d.phase) * 0.16;
      const sc = d.scale * dnaDensityScale;
      this.dummy.position.copy(d.pos);
      this.dummy.rotation.set(rollX, rollY, d.rot.z);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.dnaMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(d.pos.x + 0.05, d.pos.y - 0.05, d.pos.z - 0.10);
      this.dummy.rotation.set(0, 0, d.rot.z);
      this.dummy.scale.set(sc * 1.04 * d.growth, sc * 1.12, 1);
      this.dummy.updateMatrix();
      this.dnaShadowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dnaMesh.instanceMatrix.needsUpdate = true;
    this.dnaShadowMesh.count = nDna;
    this.dnaShadowMesh.instanceMatrix.needsUpdate = true;
    if (dnaGrowthDirty) this.dnaGrowthAttr.needsUpdate = true;
  }

  stepNutrients(dt) {
    const avail = this.getAvailableNutrientCount();
    if (avail < this.MAX_VENT_POOL) {
      const rateMult = this.twists?.getVentRateMultiplier?.() || 1.0;
      this.ventTimer += dt * rateMult;
      if (this.ventTimer >= this.VENT_INTERVAL) {
        this.ventTimer -= this.VENT_INTERVAL;
        const batch = this.VENT_BATCH + (this.twists?.getVentBatchBonus?.() || 0);
        this.eruptHydrothermalVent(batch);
      }
    } else {
      this.ventTimer = 0;
    }

    const minOuterR = (this.state.membranes > 0 ? Math.max(1.8, this.cellRadius) : 1.72) + 0.72;
    const maxOuterR = this.state.membranes > 0 ? Math.max(5.2, minOuterR + 2.1) : 4.0;
    const activeList = this._activeNutScratch;
    activeList.length = 0;

    for (const orb of this.nutrients) {
      const u = orb.userData;
      if (u.state === "dormant") {
        orb.visible = false;
        continue;
      }

      if (u.state === "capturing") {
        u.captureT += dt / 0.44;
        // Actively maintain concave endocytic membrane cup as the droplet crosses the lipid bilayer!
        if (u.captureT > 0.14 && u.captureT < 0.72) {
          const cupPhase = Math.sin(clamp((u.captureT - 0.14) / 0.58, 0, 1) * Math.PI);
          this.cupPos.copy(u.entryDir);
          this.cupTarget = Math.max(this.cupTarget, cupPhase * (u.isCluster ? 0.92 : 0.65));
        }
        if (u.captureT >= 0.58 && !u.impactFired) {
          u.impactFired = true;
          this.ripplePos.copy(u.entryDir);
          this.rippleAmp = 1.25;
          this.rippleTime = 0;
          this.pulseShock = Math.min(1, this.pulseShock + 0.22);
          this.spawnShockwave(u.membranePoint, 0x3b483a, 0.75, 0.38);
        }
        if (u.captureT >= 1.0) {
          u.state = "dormant";
          orb.visible = false;
        } else {
          const ease = easeInOutCubic(u.captureT);
          orb.position.lerpVectors(u.captureStart, u.captureTarget, ease);
          const stretch = 1 + Math.sin(u.captureT * Math.PI) * 0.55;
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
      orb.rotation.z = u.isCluster ? u.phase + this.t * 0.14 : 0;

      const r = Math.hypot(orb.position.x / 1.26, orb.position.y / 0.84) + 0.001;
      const nx = orb.position.x / (r * 1.26);
      const ny = orb.position.y / (r * 0.84);
      u.vel.x += (-ny * 0.14 + Math.sin(this.t * 0.75 + u.phase) * 0.18) * dt;
      u.vel.y += (nx * 0.14 + Math.cos(this.t * 0.68 + u.phase) * 0.16) * dt;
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
      u.vel.z += (Math.sin(this.t * 0.6 + u.phase) * 0.20 - orb.position.z) * 1.8 * dt;
      u.vel.multiplyScalar(Math.exp(-1.75 * dt));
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
    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    this._effectiveDpr = dpr;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.bloomPipeline.resize(w, h, dpr);
    this._canvasRect = { left: 0, top: 40, width: w, height: h };
    if (this.inspectedKind && this.popoverEl) {
      const popW = this.popoverEl.offsetWidth || 292;
      const popH = this.popoverEl.offsetHeight || 195;
      const dockEl = document.getElementById("evolution");
      const dockTop = dockEl ? dockEl.getBoundingClientRect().top : window.innerHeight - 148;
      const curL = parseFloat(this.popoverEl.style.left) || 16;
      const curT = parseFloat(this.popoverEl.style.top) || 56;
      const maxTop = Math.max(56, Math.min(window.innerHeight - popH - 20, dockTop - popH - 14));
      this.popoverEl.style.left = `${Math.round(clamp(curL, 16, Math.max(16, window.innerWidth - popW - 16)))}px`;
      this.popoverEl.style.top = `${Math.round(clamp(curT, 56, maxTop))}px`;
    }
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
      const memInc = next.membranes > this.state.membranes;
      const orgInc = next.organelles > this.state.organelles;
      const nucInc = next.nucleus > this.state.nucleus;
      const eukInc = next.eukaryotic > this.state.eukaryotic;
      const mitoInc = next.mitochondria > this.state.mitochondria;

      if (next.organelles > 0 && next.rna > this.state.rna && next.rna <= next.rnaMax) {
        // Real Golgi / Endomembrane -> Cytoplasm secretory RNA biogenesis packet!
        if (this.organelleMeshes.length > 0) {
          const org = this.organelleMeshes[Math.floor(Math.random() * this.organelleMeshes.length)];
          const dest = org.position.clone().multiplyScalar(0.75).add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, 0));
          this.spawnTrafficPacket(org.position, dest, "rna_bud");
          if (this.pendingRnaSpawns.length < 24) {
            this.pendingRnaSpawns.push({ pos: dest.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0) });
          }
          if (org.userData.photoMat) org.userData.photoMat.uniforms.uFlash.value = 0.55;
        }
        if (Math.random() < 0.45) {
          this.consumePhysicalNutrient();
        }
      }
      if (next.nucleus > 0 && next.dna > this.state.dna && this.fusionAnims.length === 0) {
        this.triggerNucleusExport();
      }

      this.state = next;
      this.syncWorld(false);
      if (memInc) this.triggerMembraneExpand(next.membranes);
      if (orgInc) this.triggerOrganelleUpgrade(next.organelles);
      if (nucInc) this.triggerNucleusUpgrade(next.nucleus);
      if (eukInc) this.triggerEukaryoticUpgrade(next.eukaryotic);
      if (mitoInc) this.triggerMitochondriaUpgrade(next.mitochondria);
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
    const effTiltX = this.tiltX + Math.sin(this.t * 0.22) * 0.010;
    const effTiltY = this.tiltY + Math.cos(this.t * 0.18) * 0.010;
    const targetX = this.panX;
    const targetY = this.panY + 0.04;

    this.camera.position.set(
      targetX + Math.sin(effTiltY) * Math.cos(effTiltX) * camDist,
      targetY - Math.sin(effTiltX) * camDist,
      Math.cos(effTiltY) * Math.cos(effTiltX) * camDist
    );
    this.camera.lookAt(targetX, targetY, 0);
    this.worldGroup.position.set(0, 0, 0);
    this.worldGroup.rotation.set(0, 0, 0);

    // Smooth Coacervate -> Protocell crystallization & spring-damped Membrane expansion!
    const wantMem = s.membranes > 0;
    this.coacFade = lerp(this.coacFade, wantMem ? 0.0 : 1.0, clamp(dt * 2.4, 0, 1));
    this.memCrystallize = lerp(this.memCrystallize, wantMem ? 1.0 : 0.0, clamp(dt * 2.6, 0, 1));
    this.coacervateGroup.visible = this.coacFade > 0.015;
    this.membraneGroup.visible = this.memCrystallize > 0.015;
    this.cellSlideShadow.visible = this.memCrystallize > 0.05;

    const targetR = wantMem ? clamp(1.85 + Math.log2(s.membranes + 1) * 0.52, 1.85, 3.45) : 1.56;
    const accel = (targetR - this.cellRadius) * 24 - this.cellRadiusVel * 6.8;
    this.cellRadiusVel += accel * dt;
    this.cellRadius = Math.max(0.5, this.cellRadius + this.cellRadiusVel * dt);

    this.pulseShock = Math.max(0, this.pulseShock - dt * 1.4);
    this.membraneFlash = Math.max(0, this.membraneFlash - dt * 1.2);
    this.memUpgradeWave = Math.max(0, this.memUpgradeWave - dt * 0.82);
    this.warnFlash = Math.max(0, this.warnFlash - dt * 1.8);
    this.rippleAmp = Math.max(0, this.rippleAmp - dt * 1.35);
    this.rippleTime += dt;
    // Smooth elastic endocytic / phagocytic invagination cup response!
    this.cupDepth = lerp(this.cupDepth, this.cupTarget, clamp(dt * 11.0, 0, 1));
    this.cupTarget = Math.max(0, this.cupTarget - dt * 2.2);

    this.slideMat.uniforms.uTime.value = this.t;
    this.slideMat.uniforms.uCellRadius.value = wantMem ? this.cellRadius : 1.72;
    this.slideMat.uniforms.uCellPresence.value = Math.max(this.memCrystallize, this.coacFade * 0.85);
    this.bokehField.material.uniforms.uTime.value = this.t;
    this.bridgeMat.uniforms.uTime.value = this.t;
    this.nutMat.uniforms.uTime.value = this.t;
    this.rnaPhotoMat.uniforms.uTime.value = this.t;
    this.dnaPhotoMat.uniforms.uTime.value = this.t;

    // Smoothly ease baked 2.5D bounce-light volume in on arrival & animate hydrothermal vents
    if (this.bounceArrival) {
      setBounceStrength(BOUNCE_UNIFORMS, this.bounceArrival.update(1.0, this.t));
    }
    if (this.benthicEnv) {
      const pulses = this._ventPulsesScratch;
      for (let i = 0; i < this.ventRings.length; i++) {
        pulses[i] = this.ventRings[i].userData.pulse || 0;
      }
      this.benthicEnv.update(this.t, pulses);
    }

    const updateMemUniforms = (mat) => {
      mat.uniforms.uTime.value = this.t;
      mat.uniforms.uPulse.value = this.pulseShock;
      if (mat.uniforms.uUpgradeWave) mat.uniforms.uUpgradeWave.value = this.memUpgradeWave;
      if (mat.uniforms.uMemLevel) mat.uniforms.uMemLevel.value = Math.max(1, s.membranes);
      if (mat.uniforms.uCrystallize) mat.uniforms.uCrystallize.value = this.memCrystallize;
      if (mat.uniforms.uFade) mat.uniforms.uFade.value = this.coacFade;
      if (mat.uniforms.uFlash) mat.uniforms.uFlash.value = this.membraneFlash;
      if (mat.uniforms.uWarnFlash) mat.uniforms.uWarnFlash.value = this.warnFlash;
      if (mat.uniforms.uCupPos) mat.uniforms.uCupPos.value.copy(this.cupPos);
      if (mat.uniforms.uCupDepth) mat.uniforms.uCupDepth.value = this.cupDepth;
      mat.uniforms.uRipplePos.value.copy(this.ripplePos);
      mat.uniforms.uRippleAmp.value = this.rippleAmp;
      mat.uniforms.uRippleTime.value = this.rippleTime;
    };
    updateMemUniforms(this.memOuterMat);
    updateMemUniforms(this.memInnerMat);
    updateMemUniforms(this.coacPhotoMat);
    if (this.cytoDustMat) {
      this.cytoDustMat.uniforms.uTime.value = this.t;
      this.cytoDustMat.uniforms.uCrystallize.value = this.memCrystallize;
    }

    // Animate inward phospholipid fusion vesicles during Membrane upgrades!
    let fvIdx = 0;
    for (let i = this.fusionVesicles.length - 1; i >= 0; i--) {
      const fv = this.fusionVesicles[i];
      fv.t += dt / fv.dur;
      if (fv.t < 0) continue;
      if (fv.t >= 1) {
        if (!fv.fused) {
          fv.fused = true;
          const dir = fv.end.clone().normalize();
          this.ripplePos.copy(dir);
          this.rippleAmp = Math.max(this.rippleAmp, 0.72);
          this.rippleTime = 0;
          this.spawnShockwave(fv.end, 0x3b4d3c, 0.52, 0.36);
        }
        this.fusionVesicles.splice(i, 1);
        continue;
      }
      const e = easeInOutCubic(fv.t);
      const pos = this.dummy.position.lerpVectors(fv.start, fv.end, e);
      // Slight radial stretch as the lipid micro-vesicle merges into the bilayer
      const stretch = 1 + Math.sin(fv.t * Math.PI) * 0.45;
      const sc = fv.size * Math.sin(clamp(fv.t * 1.15, 0, 1) * Math.PI * 0.88);
      this.dummy.rotation.set(0, 0, fv.ang);
      this.dummy.scale.set(sc * stretch, sc / Math.sqrt(stretch), sc);
      this.dummy.updateMatrix();
      if (fvIdx < this.MAX_FUSION_VESICLES) {
        this.fusionVesicleMesh.setMatrixAt(fvIdx++, this.dummy.matrix);
      }
      void pos;
    }
    this.fusionVesicleMesh.count = fvIdx;
    this.fusionVesicleMesh.instanceMatrix.needsUpdate = true;

    if (this.membraneGroup.visible) {
      const r = Math.max(0.5, this.cellRadius);
      this.membraneGroup.scale.setScalar(r);
      this.membraneGroup.rotation.z = Math.sin(this.t * 0.16) * 0.05;

      this.cellSlideShadow.scale.set(r * 1.06, r * 0.98, 1);
      this.cellSlideShadow.position.set(r * 0.14, -r * 0.14, -1.5);

      const breathe = Math.sin(this.t * 0.95) * 0.012 + this.pulseShock * 0.032;
      const invRScale = 1.0 / Math.max(1.2, r * 0.65);
      const tRot = this.t * 0.025;
      const tWave = this.t * 0.75;
      const nCount = this.noduleMesh.count;
      for (let i = 0; i < nCount; i++) {
        const nt = this._noduleTable[i];
        const theta = nt.baseTheta + tRot;
        const nx = nt.sinPhi * Math.cos(theta);
        const ny = nt.sinPhi * Math.sin(theta);
        const nz = nt.cosPhi;
        const seat = 0.88 + (Math.sin(nx * 2.4 + tWave) * 0.03 + breathe) * 0.7;
        this.dummy.position.set(nx * 0.96 * seat, ny * 0.88 * seat, nz * 0.54 * seat);
        this.dummy.scale.setScalar(nt.scaleSeed * invRScale);
        this.dummy.updateMatrix();
        this.noduleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.noduleMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.coacervateGroup.visible) {
      const prog = clamp((s.rna + s.dna * 2) / 18, 0.0, 1.0);
      const coacScale = (0.96 + prog * 0.14) * lerp(1.16, 1.0, this.coacFade);
      this.coacervateGroup.scale.setScalar(coacScale);
      for (let i = 0; i < this.coacGranuleCount; i++) {
        const a = hash1(i * 5.7) * Math.PI * 2 + this.t * (0.03 + (i % 3) * 0.012);
        const rr = 0.12 + Math.sqrt(hash1(i * 9.1)) * 1.08;
        const jx = Math.sin(this.t * 7.8 + i * 3.1) * 0.020;
        const jy = Math.cos(this.t * 7.1 + i * 2.7) * 0.020;
        this.dummy.position.set(Math.cos(a) * rr * 1.06 + jx, Math.sin(a) * rr * 0.86 + jy, 0.04 + (hash1(i * 13.3) - 0.5) * 0.12);
        this.dummy.scale.setScalar((0.55 + hash1(i * 4.1) * 0.65) * this.coacFade);
        this.dummy.updateMatrix();
        this.micelleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.micelleMesh.instanceMatrix.needsUpdate = true;
    }

    // Nucleus condensation & calm organic rotation
    const wantNuc = s.nucleus > 0 && s.membranes > 0;
    this.nucleusGroup.visible = wantNuc || this.nucleusGroup.scale.x > 0.02;
    const nucTarget = wantNuc ? 0.96 + Math.min(s.nucleus - 1, 6) * 0.045 : 0.001;
    this.nucleusGroup.scale.setScalar(lerp(this.nucleusGroup.scale.x, nucTarget, clamp(dt * 3.2, 0, 1)));
    this.nucUnfurl = lerp(this.nucUnfurl, wantNuc ? 1.0 : 0.0, clamp(dt * 1.8, 0, 1));
    this.nucFlash = Math.max(0, this.nucFlash - dt * 1.1);
    if (this.nucleusGroup.visible && this.nucleusGroup.userData.photoMat) {
      this.nucleusGroup.rotation.z = Math.sin(this.t * 0.25) * 0.06;
      const pm = this.nucleusGroup.userData.photoMat;
      pm.uniforms.uTime.value = this.t;
      pm.uniforms.uUnfurl.value = easeOutCubic(this.nucUnfurl);
      pm.uniforms.uFlash.value = this.nucFlash;
    }

    // Multi-tier Rough ER sequential radial lamellar unfurling (coupled to Mitochondrial metabolic pace)!
    if (this.erGroup.visible) {
      const metaMult = 1.0 + Math.min(s.mitochondria, 8) * 0.16;
      this.erGroup.rotation.z += 0.018 * metaMult * dt;
      const tiers = this.erGroup.userData.tiers || [];
      for (const tier of tiers) {
        if (!tier.visible) continue;
        tier.userData.unfurlVal = lerp(tier.userData.unfurlVal, tier.userData.unfurlTarget, clamp(dt * 1.55, 0, 1));
        const mat = tier.userData.mat;
        mat.uniforms.uTime.value = this.t;
        mat.uniforms.uUnfurl.value = easeOutCubic(tier.userData.unfurlVal);
        if (mat.uniforms.uFlash.value > 0) mat.uniforms.uFlash.value = Math.max(0, mat.uniforms.uFlash.value - dt * 1.0);
      }
    }

    // Autonomous Live Intracellular Vesicular Trafficking (ER -> Golgi COPII & Mitochondria -> ATP diffusion!)
    if (this.membraneGroup.visible && (s.eukaryotic > 0 || s.mitochondria > 0)) {
      const metaRate = 1.0 + Math.min(s.mitochondria, 8) * 0.22;
      this.trafficTimer += dt * metaRate;
      if (this.trafficTimer >= 0.44) {
        this.trafficTimer = 0;
        // 1. COPII Secretory pathway: Rough ER outer margin -> Golgi Apparatus!
        if (s.eukaryotic > 0 && this.organelleMeshes.length > 0) {
          const targetOrg = this.organelleMeshes[Math.floor(Math.random() * this.organelleMeshes.length)];
          if (!targetOrg.userData.morph) {
            const dir = targetOrg.position.clone().normalize();
            const erStart = dir.multiplyScalar(1.22);
            this.spawnTrafficPacket(erStart, targetOrg.position, "copii");
          }
        }
        // 2. Bioenergetic ATP carrier micro-vesicles radiating from Mitochondria -> Nucleus / ER / Organelles!
        if (this.mitoMeshes.length > 0) {
          const mito = this.mitoMeshes[Math.floor(Math.random() * this.mitoMeshes.length)];
          if (!mito.userData.morph) {
            const dest =
              Math.random() < 0.55 || this.organelleMeshes.length === 0
                ? mito.position.clone().normalize().multiplyScalar(0.86)
                : this.organelleMeshes[Math.floor(Math.random() * this.organelleMeshes.length)].position;
            this.spawnTrafficPacket(mito.position, dest, "atp");
          }
        }
      }
    }

    // Step live intracellular vesicular transport along curved microtubule Bézier arcs
    let trIdx = 0;
    const colCopii = this._colCopii;
    const colRnaBud = this._colRnaBud;
    const colNucImp = this._colNucImp;
    const colAtp = this._colAtp;
    for (let i = this.trafficPackets.length - 1; i >= 0; i--) {
      const pk = this.trafficPackets[i];
      pk.t += dt / pk.dur;
      if (pk.t >= 1) {
        this.trafficPackets.splice(i, 1);
        continue;
      }
      const u = easeInOutCubic(pk.t);
      const inv = 1 - u;
      const px = inv * inv * pk.start.x + 2 * inv * u * pk.ctrl.x + u * u * pk.end.x;
      const py = inv * inv * pk.start.y + 2 * inv * u * pk.ctrl.y + u * u * pk.end.y;
      const pz = inv * inv * pk.start.z + 2 * inv * u * pk.ctrl.z + u * u * pk.end.z;
      // Tangent vector along the microtubule curve so each streaming vesicle gently elongates in travel direction!
      const tx = 2 * inv * (pk.ctrl.x - pk.start.x) + 2 * u * (pk.end.x - pk.ctrl.x);
      const ty = 2 * inv * (pk.ctrl.y - pk.start.y) + 2 * u * (pk.end.y - pk.ctrl.y);
      this.dummy.position.set(px, py, pz);
      const env = Math.sin(pk.t * Math.PI);
      const sc = pk.size * (0.55 + env * 0.65);
      this.dummy.rotation.set(0, 0, Math.atan2(ty, tx));
      this.dummy.scale.set(sc * 1.24, sc * 0.88, sc * 0.90);
      this.dummy.updateMatrix();
      if (trIdx < this.MAX_TRAFFIC) {
        this.trafficMesh.setMatrixAt(trIdx, this.dummy.matrix);
        const col = pk.kind === "atp" ? colAtp : pk.kind === "rna_bud" ? colRnaBud : pk.kind === "nuc_import" ? colNucImp : colCopii;
        this.trafficMesh.setColorAt(trIdx, col);
        trIdx++;
      }
    }
    this.trafficMesh.count = trIdx;
    this.trafficMesh.instanceMatrix.needsUpdate = true;
    if (this.trafficMesh.instanceColor) this.trafficMesh.instanceColor.needsUpdate = true;

    this.stepMolecularPhysics(dt);
    this.stepNutrients(dt);
    this.twists?.update(dt);

    if (this.ciliaMesh.visible) {
      const r = this.cellRadius;
      const sc = r * 0.35;
      const tCilia = this.t * 3.8;
      for (let i = 0; i < 108; i++) {
        const ct = this._ciliaTable[i];
        const wave = Math.sin(ct.a * 5 - tCilia) * 0.26;
        this.dummy.position.set(ct.cosA * r * 1.01, ct.sinA * r * 0.93, ct.zFac * r);
        this.dummy.rotation.set(0, 0, ct.a - Math.PI * 0.5 + wave);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.ciliaMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.ciliaMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.chitinGroup.visible) {
      this.chitinGroup.scale.setScalar(this.cellRadius);
      this.chitinGroup.rotation.z = Math.sin(this.t * 0.18) * 0.04;
    }

    for (let i = 0; i < this.daughterMeshes.length; i++) {
      const dc = this.daughterMeshes[i];
      const br = this.bridgeMeshes[i];
      // Real mitotic cytokinesis budding: daughter blastomere cleaves outward drawing out cytoplasmic bridge!
      if (dc.userData.budT === undefined) dc.userData.budT = 1.0;
      if (dc.userData.budT < 1.0) dc.userData.budT = Math.min(1.0, dc.userData.budT + dt / 1.45);
      const budE = easeOutCubic(dc.userData.budT);
      const targetScale = dc.userData.size * Math.max(1.3, this.cellRadius * 0.44);
      dc.userData.curScale = lerp(dc.userData.curScale, targetScale * (0.35 + 0.65 * budE), clamp(dt * 5.0, 0, 1));
      dc.userData.angle = dc.userData.baseAngle + Math.sin(this.t * 0.25 + i * 1.4) * 0.07;
      const finalDist = this.cellRadius * (s.evoTier >= 4 ? 1.32 + (i % 2) * 0.08 : 1.44);
      const dist = lerp(this.cellRadius * 0.72, finalDist, budE);
      dc.position.set(Math.cos(dc.userData.angle) * dist * 1.08, Math.sin(dc.userData.angle) * dist * 0.90, Math.sin(this.t * 0.5 + i) * 0.14);
      dc.scale.setScalar(dc.userData.curScale);
      dc.userData.memMat.uniforms.uTime.value = this.t + i;
      if (dc.userData.cytoMat) dc.userData.cytoMat.uniforms.uTime.value = this.t + i;

      const dir = this._tmpV1.copy(dc.position).normalize();
      const pStart = this._tmpV2.copy(dir).multiplyScalar(this.cellRadius * 0.90);
      const pEnd = this._tmpV3.copy(dc.position).addScaledVector(dir, -dc.userData.curScale * 0.82);
      const span = pStart.distanceTo(pEnd);
      br.visible = span > 0.06;
      if (br.visible) {
        br.position.copy(pStart).add(pEnd).multiplyScalar(0.5);
        br.scale.set(span * 1.15, 1.0, 1.0);
        br.rotation.set(0, 0, Math.atan2(dir.y, dir.x));
      }
    }

    for (const ring of this.ventRings) {
      if (ring.userData.pulse > 0) {
        ring.userData.pulse = Math.max(0, ring.userData.pulse - dt * 1.0);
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

    // Real 2-RNA -> 1-DNA Photogrammetry Base-Pairing Hybridization (two actual RNA filaments zipping into B-DNA!)
    const goldTint = this._colGold;
    const sageTint = this._colSage;
    for (let i = this.fusionAnims.length - 1; i >= 0; i--) {
      const f = this.fusionAnims[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        if (f.triad) {
          f.triad.grp.visible = false;
          f.triad.inUse = false;
        }
        this.spawnSparkBurst(f.center, 4, 0x8f7432, 0.72);
        this.spawnShockwave(f.center, 0x6b5c2c, 0.86, 0.44);
        this.fusionAnims.splice(i, 1);
      } else if (f.triad) {
        const tr = f.triad;
        const u = easeInOutCubic(clamp(f.t / 0.72, 0, 1));
        const zipPhase = clamp((f.t - 0.44) / 0.56, 0, 1);
        const twist = u * Math.PI * 1.55;
        const sepR = (1 - u) * 0.30;

        const posA = f.pA.clone().lerp(f.center, u);
        posA.x += Math.cos(f.baseAng + twist) * sepR;
        posA.y += Math.sin(f.baseAng + twist) * sepR;
        posA.z = 0.15;
        const posB = f.pB.clone().lerp(f.center, u);
        posB.x -= Math.cos(f.baseAng + twist) * sepR;
        posB.y -= Math.sin(f.baseAng + twist) * sepR;
        posB.z = 0.17;

        tr.sA.position.copy(posA);
        tr.sB.position.copy(posB);
        tr.sA.rotation.set(u * 1.2, 0.22, f.baseAng + twist * 0.45);
        tr.sB.rotation.set(-u * 1.2, -0.22, f.baseAng + Math.PI + twist * 0.45);
        const rnaSc = lerp(1.16, 0.90, u);
        tr.sA.scale.setScalar(rnaSc);
        tr.sB.scale.setScalar(rnaSc);

        const rnaAlpha = (1 - smoothstep01(0.56, 0.90, f.t)) * 0.99;
        tr.mA.uniforms.uTime.value = this.t;
        tr.mB.uniforms.uTime.value = this.t;
        tr.mA.uniforms.uOpacity.value = rnaAlpha;
        tr.mB.uniforms.uOpacity.value = rnaAlpha;
        tr.mA.uniforms.uGlowBoost.value = 1.0 + u * 1.4;
        tr.mB.uniforms.uGlowBoost.value = 1.0 + u * 1.4;
        tr.mA.uniforms.uTint.value.copy(sageTint).lerp(goldTint, u * 0.85);
        tr.mB.uniforms.uTint.value.copy(sageTint).lerp(goldTint, u * 0.85);

        // Converging optical phase compression halo right around the active hybridization zone!
        tr.sR.position.copy(f.center);
        tr.sR.position.z = 0.12;
        tr.mR.uniforms.uProgress.value = clamp(1.0 - u * 0.82, 0.12, 1.0);
        tr.mR.uniforms.uOpacity.value = Math.sin(clamp(f.t, 0, 1) * Math.PI) * 0.64;

        tr.sD.position.copy(f.center);
        tr.sD.position.z = 0.20;
        tr.sD.rotation.set(zipPhase * Math.PI * 1.1, 0.18, f.baseAng + twist * 0.35);
        tr.sD.scale.setScalar(lerp(0.84, 1.16, easeOutCubic(zipPhase)));
        tr.mD.uniforms.uTime.value = this.t;
        tr.mD.uniforms.uGrowthSingle.value = easeOutCubic(zipPhase);
        tr.mD.uniforms.uGlowBoost.value = 1.8 - zipPhase * 0.65;
        tr.mD.uniforms.uOpacity.value = smoothstep01(0.42, 0.74, f.t) * (1 - smoothstep01(0.88, 1.0, f.t)) * 0.99;
      }
    }

    // Update active Zeiss optical reticle micro-callouts
    for (let i = this.activeCallouts.length - 1; i >= 0; i--) {
      const c = this.activeCallouts[i];
      c.t += dt / c.dur;
      if (c.t >= 1) {
        c.el.remove();
        this.activeCallouts.splice(i, 1);
      } else {
        this.positionBioCallout(c);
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
      sp.vel.multiplyScalar(Math.pow(0.14, dt));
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
    if (!document.hidden && !window.__owaTitleVisible && this.shell.style.display !== "none") {
      this.update(dt);
      this.bloomPipeline.render(this.scene, this.camera, this.t, this.camZoom);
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
