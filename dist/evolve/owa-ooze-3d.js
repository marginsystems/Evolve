import * as THREE from "../vendor/three.module.min.js";

/* ==========================================================================
   EVOLVE — ACT 1 HYPER-REALISTIC 3D CELLULAR BIOLOGY MICROSCOPE (WebGL2)
   Pass 3: Photorealistic dark-field pearl-jade phospholipid bilayer, dispersed
   1-to-1 3D RNA & B-DNA counts, concave hourglass blastomere bridges, curved
   metachronal 3D micro-cilia, glossy wet organelles, smooth Zoom / Pan / 3D Tilt.
   ========================================================================== */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hash1 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

const BIO_NOTES = {
  nucleus: "NUCLEUS · Recessed nuclear pores, chromatin & nucleolus synthesizing DNA",
  mito: "MITOCHONDRION · Folded inner cristae generating ATP energy",
  chloro: "CHLOROPLAST · Stacked thylakoid grana harvesting light energy",
  golgi: "GOLGI APPARATUS · Stacked cisternae sorting & cycling RNA",
  vesicle: "SECRETORY VESICLE · Translucent lipid vacuole & enzyme core",
  er: "ROUGH ER · Ribosome-studded cisternae expanding genetic capacity",
  dna: "B-DNA DOUBLE HELIX · Antiparallel base-paired genetic polymer",
  rna: "RNA STRAND · Active single-stranded ribonucleotide molecule",
  daughter: "BLASTOMERE · Mitotic daughter cell in developing colony",
  membrane: "PHOSPHOLIPID BILAYER · Selective undulating double membrane",
  nutrient: "HYDROTHERMAL NUTRIENT · Click to draw ribonucleotides into cell",
};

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
  addPanel(0xfff0d6, 2.6, [-9, 8, 9], [5.0, 5.0, 2.2]);
  addPanel(0x52e092, 2.2, [10, -4, -3], [5.4, 5.4, 2.8]);
  addPanel(0xf2c578, 1.8, [-3, 10, -4], [5.8, 3.2, 2.8]);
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
  parts.push({ geo: new THREE.TubeGeometry(curve, 20, 0.022, 7, false), color: 0x3ec878 });

  const baseCols = [0xf2be5c, 0x5be394, 0xe87354, 0xf2ebd2];
  for (let i = 1; i < n - 1; i += 2) {
    const t = i / (n - 1);
    const pt = curve.getPoint(t);
    const tang = curve.getTangent(t);
    const side = new THREE.Vector3(0, 0, 1).cross(tang).normalize();
    const tip = pt.clone().addScaledVector(side, (i % 4 === 1 ? 1 : -1) * 0.09);

    const phos = new THREE.IcosahedronGeometry(0.029, 1);
    phos.translate(pt.x, pt.y, pt.z);
    parts.push({ geo: phos, color: 0xe6b963 });

    parts.push({ geo: new THREE.TubeGeometry(new THREE.LineCurve3(pt, tip), 1, 0.012, 5, false), color: baseCols[i % 4] });
    const tipBall = new THREE.IcosahedronGeometry(0.022, 1);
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
  parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 26, 0.023, 7, false), color: 0xeab552 });
  parts.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 26, 0.023, 7, false), color: 0x42cc80 });

  const rungCols = [0xffcf6e, 0xe87354, 0x5be896, 0xf5ecd6];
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

/* Gracefully curved tapered silky biological cilium hair (NO stiff sea-urchin spikes!) */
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
  // Taper radius smoothly from base to ultra-fine tip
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

/* Sculpted concave hourglass cytoplasmic neck between mother & daughter cells! */
function buildHourglassBridgeGeometry() {
  const profile = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0..1 along bridge length
    const y = t - 0.5;  // -0.5..+0.5
    const u = (t - 0.5) * 2; // -1..+1
    // Flared organic rim at both ends, slender pinched waist in middle!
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
        float breathe = sin(uTime * 1.3) * 0.018 + uPulse * 0.05;

        float dRip = distance(normalize(p), normalize(uRipplePos));
        float rip = sin(dRip * 8.5 - uRippleTime * 8.0) * exp(-dRip * 2.1) * uRippleAmp * 0.042;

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

        // Subtle organic micro-lipid refraction
        float micro = sin(vLocalPos.x * 28.0 + uTime * 0.4) * cos(vLocalPos.y * 28.0 - uTime * 0.3) * 0.5 + 0.5;
        float iridPhase = clamp(fresnel * 1.1 + vWave * 3.0 + micro * 0.14, 0.0, 1.0);
        vec3 rimCol = mix(uRimA, uRimB, smoothstep(0.45, 0.96, iridPhase));

        // Silky curved upper-left optical meniscus sheen + subtle rim bounce
        vec3 H1 = normalize(uLightDir + V);
        float spec1 = pow(max(dot(N, H1), 0.0), 28.0) * 0.46;
        float broadSheen = pow(max(dot(N, H1), 0.0), 6.0) * 0.18;

        vec3 H2 = normalize(uRimDir + V);
        float spec2 = pow(max(dot(N, H2), 0.0), 14.0) * 0.22;

        vec3 col = uTint * (0.85 + broadSheen)
                 + rimCol * (fresnel * uRimIntensity + tightRim * 0.55)
                 + vec3(0.98, 0.96, 0.90) * spec1
                 + uRimA * spec2
                 + vec3(0.58, 0.96, 0.74) * uFlash * (0.14 + fresnel * 0.42);

        float alpha = mix(uCenterAlpha, uEdgeAlpha, pow(1.0 - ndv, max(1.4, uFresnelPow * 0.82)))
                    + spec1 * 0.40 + uFlash * 0.08;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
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
        float n1 = noise(p + vec2(t * 0.16, -t * 0.13));
        float n2 = noise(p * 1.7 - vec2(t * 0.11, t * 0.19) + n1 * 1.4);
        float ridge = 1.0 - abs(n2 * 2.0 - 1.0);
        return pow(clamp(ridge, 0.0, 1.0), 4.2);
      }
      void main() {
        float c1 = caustic(vUv, uTime);
        float c2 = caustic(vUv * 1.25 + 0.37, -uTime * 0.78);
        float c = (c1 + c2) * 0.5;
        float radialFade = smoothstep(0.68, 0.08, length(vUv - 0.5));
        vec3 col = mix(vec3(0.14, 0.44, 0.28), vec3(0.68, 0.52, 0.24), c1);
        gl_FragColor = vec4(col * c * radialFade * 0.26, 1.0);
      }
    `,
  });
}

function createBokehField() {
  const count = 280;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const hues = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (hash1(i * 3.1 + 1) - 0.5) * 26;
    positions[i * 3 + 1] = (hash1(i * 5.3 + 2) - 0.5) * 18;
    positions[i * 3 + 2] = (hash1(i * 7.7 + 3) - 0.5) * 8.2;
    sizes[i] = 0.55 + hash1(i * 11.9) * 1.5;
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
        p.x += sin(uTime * 0.20 + aPhase + p.y * 0.28) * 0.48;
        p.y += cos(uTime * 0.17 + aPhase + p.x * 0.24) * 0.36;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float focusDist = abs(p.z);
        vBlur = clamp(focusDist / 3.8, 0.0, 1.0);
        vHue = aHue;
        float twinkle = 0.65 + 0.35 * sin(uTime * 1.1 + aPhase);
        vAlpha = mix(0.42, 0.15, vBlur) * twinkle;
        float ptSize = aSize * (9.0 + vBlur * 38.0) * (10.5 / max(2.5, -mv.z)) * uDpr;
        gl_PointSize = clamp(ptSize, 2.0, 92.0);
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
        vec3 col = mix(vec3(0.42, 0.86, 0.58), vec3(0.94, 0.74, 0.38), step(0.62, vHue));
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

/* ---------- 3D Organelle Builders (Glossy Wet Biological Capsules!) ---------- */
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
      color: 0xea8f2e,
      emissive: 0xd9741e,
      emissiveIntensity: 0.78,
      roughness: 0.3,
      clearcoat: 0.75,
      bumpMap: bumpTex,
      bumpScale: 0.015,
    })
  );
  nucleolus.position.set(0.08, -0.05, 0.05);
  nucleolus.userData.bioKind = "nucleus";
  group.add(nucleolus);
  group.userData.nucleolus = nucleolus;

  const chrMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2a84e,
    emissive: 0x9c681c,
    emissiveIntensity: 0.5,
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

  // Sculpted Nuclear Envelope with REAL recessed dimple pores!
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
    rimIntensity: 0.82,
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
    emissiveIntensity: 0.48,
    roughness: 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
    iridescence: 0.5,
    bumpMap: bumpTex,
    bumpScale: 0.012,
  });
  const riboMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4c464,
    emissive: 0x8f6014,
    emissiveIntensity: 0.42,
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
      color: 0xf07828,
      emissive: 0xd45812,
      emissiveIntensity: 0.78,
      roughness: 0.25,
      clearcoat: 0.8,
    })
  );
  crMesh.scale.set(1, 1, 1.5);
  crMesh.userData.bioKind = "mito";
  group.add(crMesh);

  // Lush glossy translucent copper-amber capsule (clearly visible wet glass body!)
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
      rimIntensity: 0.88,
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
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xd1983e,
    emissive: 0x6b4610,
    emissiveIntensity: 0.42,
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
  const granMat = new THREE.MeshPhysicalMaterial({
    color: isAmber ? 0xf0a840 : 0x45d686,
    emissive: isAmber ? 0x91540d : 0x19693d,
    emissiveIntensity: 0.5,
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
  const diskMat = new THREE.MeshPhysicalMaterial({
    color: 0x1eb352,
    emissive: 0x0f692e,
    emissiveIntensity: 0.62,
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
      rimIntensity: 0.86,
      wobbleAmp: 0.15,
    })
  );
  lens.scale.set(1.06, 0.54, 0.45);
  lens.castShadow = true;
  lens.userData.bioKind = "chloro";
  group.add(lens);
  return group;
}

function createDaughterCellGroup(bumpTex) {
  const group = new THREE.Group();
  const nuc = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 3),
    createMembraneMaterial({
      tint: new THREE.Color(0x5c1a20),
      rimA: new THREE.Color(0xd65e40),
      rimB: new THREE.Color(0xffc978),
      centerAlpha: 0.45,
      edgeAlpha: 0.94,
      fresnelPow: 1.8,
      rimIntensity: 0.8,
      wobbleAmp: 0.15,
    })
  );
  nuc.userData.bioKind = "daughter";
  group.add(nuc);
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.12, 2),
    new THREE.MeshBasicMaterial({ color: 0xf7be62 })
  );
  core.position.set(0.05, -0.04, 0.08);
  group.add(core);

  const mMatA = new THREE.MeshPhysicalMaterial({ color: 0xe3842b, emissive: 0x73360a, emissiveIntensity: 0.5, roughness: 0.24 });
  const mMatG = new THREE.MeshPhysicalMaterial({ color: 0x3ec478, emissive: 0x135932, emissiveIntensity: 0.5, roughness: 0.24 });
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

/* Soft translucent optical shadow decal cast onto the hydrothermal floor (NO hard black disc!) */
function createSoftShadowDecal() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uOpacity: { value: 0.34 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        if (d > 1.0) discard;
        // Soft Gaussian dark-emerald optical refraction shadow with subtle bright caustic center
        float outerShadow = exp(-d * d * 2.9);
        float causticFocus = exp(-d * d * 11.0) * 0.22;
        float alpha = clamp((outerShadow - causticFocus) * uOpacity, 0.0, 0.45);
        gl_FragColor = vec4(0.01, 0.035, 0.022, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.0), mat);
  mesh.renderOrder = 1;
  return mesh;
}

/* Delicate gossamer internal actin cytoskeleton microfilaments */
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
   MAIN 3D FULL-SCREEN OOZE MICROSCOPE CONTROLLER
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
    this.rippleAmp = 0;
    this.rippleTime = 0;
    this.ripplePos = new THREE.Vector3(1, 0, 0);

    this.MAX_RNA = 180;
    this.MAX_DNA = 150;
    this.rnaData = [];
    this.dnaData = [];
    this.fusionAnims = [];
    this.endocytosisAnims = [];
    this.pendingRnaSpawns = [];
    this.pendingDnaSpawns = [];
    this.sparks = [];
    this.nutrients = [];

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
    this.raycaster = new THREE.Raycaster();
    this.dummy = new THREE.Object3D();

    this.buildStageShell();
    this.initThree();
    this.initMolecularPools();
    this.initAmbientNutrients();
    this.syncWorld(true);
    this.bindEvents();
    this.resize();
    this.updateLayoutMode();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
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
          <div class="owa-hud-counts" id="owa-hud-counts"></div>
        </div>
      </div>

      <div class="owa-ooze-hud-top-right">
        <span class="owa-hud-mag-pill" id="owa-hud-mag">520× · MOLECULAR</span>
        <button type="button" class="owa-hud-pill-btn" id="owa-hud-log-btn" title="Toggle Message Log">Log</button>
        <button type="button" class="owa-hud-pill-btn" id="owa-hud-settings-btn" title="Open Settings">Settings</button>
      </div>

      <div class="owa-ooze-inspect-bar" id="owa-ooze-inspect">Drag: Pan · Scroll: Zoom · Right-Drag: 3D Tilt · Click nutrients or cell: +RNA</div>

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
    this.rnaValEl = shell.querySelector("#owa-hud-rna-val");
    this.rnaRateEl = shell.querySelector("#owa-hud-rna-rate");
    this.rnaBarEl = shell.querySelector("#owa-hud-rna-bar");
    this.dnaRowEl = shell.querySelector("#owa-hud-dna-row");
    this.dnaValEl = shell.querySelector("#owa-hud-dna-val");
    this.dnaRateEl = shell.querySelector("#owa-hud-dna-rate");
    this.dnaBarEl = shell.querySelector("#owa-hud-dna-bar");
    this.countsEl = shell.querySelector("#owa-hud-counts");
    this.magEl = shell.querySelector("#owa-hud-mag");
    this.inspectEl = shell.querySelector("#owa-ooze-inspect");
    this.camResetBtn = shell.querySelector("#owa-cam-reset");
    this.logBtn = shell.querySelector("#owa-hud-log-btn");
    this.settingsBtn = shell.querySelector("#owa-hud-settings-btn");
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
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070c09);
    this.scene.fog = new THREE.FogExp2(0x070c09, 0.042);

    this.scene.environment = createMicroscopyEnv(this.renderer);
    this.bumpTex = createOrganicBumpTexture();

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 65);
    this.camera.position.set(0, 0, 12.0);

    const amb = new THREE.AmbientLight(0x2c4d3a, 1.05);
    this.scene.add(amb);

    const key = new THREE.DirectionalLight(0xfff0d4, 2.35);
    key.position.set(-5.5, 5.2, 9.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    const d = 8.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0012;
    key.shadow.radius = 6;
    this.scene.add(key);

    const rimEmerald = new THREE.DirectionalLight(0x52e694, 1.8);
    rimEmerald.position.set(6.5, -3.5, -2.5);
    this.scene.add(rimEmerald);

    const rimGold = new THREE.PointLight(0xffb85c, 5.5, 20, 1.5);
    rimGold.position.set(-4.5, 4.5, 2.5);
    this.scene.add(rimGold);

    const floorGeo = new THREE.PlaneGeometry(42, 30, 32, 24);
    const fp = floorGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i), y = fp.getY(i);
      fp.setZ(i, Math.sin(x * 0.45) * Math.cos(y * 0.45) * 0.35);
    }
    floorGeo.computeVertexNormals();
    const floor = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({
        color: 0x0d1912,
        roughness: 0.92,
        metalness: 0.04,
        bumpMap: this.bumpTex,
        bumpScale: 0.08,
      })
    );
    floor.position.z = -3.8;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.causticsMat = createCausticsMaterial();
    const caustics = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), this.causticsMat);
    caustics.position.z = -3.4;
    this.scene.add(caustics);

    this.bokehField = createBokehField();
    this.scene.add(this.bokehField);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.softShadowDecal = createSoftShadowDecal();
    this.softShadowDecal.position.set(0.55, -0.45, -3.25);
    this.softShadowDecal.visible = false;
    this.worldGroup.add(this.softShadowDecal);

    this.cellGroup = new THREE.Group();
    this.worldGroup.add(this.cellGroup);

    // Refined Nikon Small World dark-field pearl-jade double phospholipid bilayer!
    const memGeo = new THREE.IcosahedronGeometry(1.0, 5);
    this.memOuterMat = createMembraneMaterial({
      isInner: false,
      tint: new THREE.Color(0x0c281b),
      rimA: new THREE.Color(0x52c484),
      rimB: new THREE.Color(0xe6ecc8),
      centerAlpha: 0.042,
      edgeAlpha: 0.85,
      fresnelPow: 2.8,
      rimIntensity: 0.74,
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

    // Delicate embedded micro lipid-raft channels (NO big opaque marbles!)
    this.MAX_NODULES = 96;
    this.noduleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.017, 1),
      new THREE.MeshPhysicalMaterial({
        color: 0xbef2d2,
        emissive: 0x2f7d52,
        emissiveIntensity: 0.48,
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

    // Silky CURVED 3D tapered micro-cilia hairs (Animal kingdom)
    this.ciliaMesh = new THREE.InstancedMesh(
      buildCurvedCiliumGeometry(),
      new THREE.MeshPhysicalMaterial({
        color: 0x74e8a4,
        emissive: 0x1c693e,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.85,
        roughness: 0.18,
        clearcoat: 0.85,
      }),
      108
    );
    this.ciliaMesh.visible = false;
    this.cellGroup.add(this.ciliaMesh);

    // Woven Chitin Fibril Wall (Fungi kingdom)
    this.chitinGroup = new THREE.Group();
    const chMat = new THREE.MeshPhysicalMaterial({
      color: 0xd99634,
      emissive: 0x6e420a,
      emissiveIntensity: 0.42,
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

    // Pre-built shared Hourglass Cytoplasmic Bridge geometry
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

    // 1-to-1 Instanced 3D RNA & 3D Spinning B-DNA Helices
    const molMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      emissive: 0x1b3a24,
      emissiveIntensity: 0.46,
    });
    const dnaMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      emissive: 0x3b2c10,
      emissiveIntensity: 0.56,
    });

    this.rnaMesh = new THREE.InstancedMesh(buildRnaGeometry(), molMat, this.MAX_RNA);
    this.rnaMesh.castShadow = true;
    this.rnaMesh.count = 0;
    this.rnaMesh.userData.bioKind = "rna";
    this.cellGroup.add(this.rnaMesh);

    this.dnaMesh = new THREE.InstancedMesh(buildDnaGeometry(), dnaMat, this.MAX_DNA);
    this.dnaMesh.castShadow = true;
    this.dnaMesh.count = 0;
    this.dnaMesh.userData.bioKind = "dna";
    this.cellGroup.add(this.dnaMesh);

    this.MAX_SPARKS = 140;
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.045, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }),
      this.MAX_SPARKS
    );
    this.sparkMesh.count = 0;
    this.worldGroup.add(this.sparkMesh);
  }

  /* Even golden-angle dispersed home orbits across FULL cell cytoplasm (NO clumped ball, NO empty donut hole!) */
  initMolecularPools() {
    this.rnaData = [];
    for (let i = 0; i < this.MAX_RNA; i++) {
      const ang = i * 2.3999632 + hash1(i * 3.1) * 0.32;
      const uRadial = Math.sqrt(((i + 0.35) % 72) / 72);
      const zFrac = (hash1(i * 7.3 + 2) - 0.5) * 0.72;
      this.rnaData.push({
        homeAng: ang,
        uRadial,
        zFrac,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.09 + hash1(i * 11.7) * 0.11),
        pos: new THREE.Vector3(Math.cos(ang) * uRadial * 1.95, Math.sin(ang) * uRadial * 1.80, zFrac * 0.55),
        rot: new THREE.Euler(hash1(i * 2.1) * 6, hash1(i * 3.7) * 6, hash1(i * 5.9) * 6),
        vrot: new THREE.Vector3((hash1(i * 9.1) - 0.5) * 0.85, (hash1(i * 11.7) - 0.5) * 0.85, (hash1(i * 14.3) - 0.5) * 1.0),
        scale: 0,
        targetScale: 0.44 + hash1(i * 16.9) * 0.18,
        phase: hash1(i * 21.3) * Math.PI * 2,
      });
    }

    this.dnaData = [];
    for (let i = 0; i < this.MAX_DNA; i++) {
      const ang = i * 2.3999632 + 1.2 + hash1(i * 5.3) * 0.32;
      const uRadial = Math.sqrt(((i + 0.35) % 45) / 45);
      const zFrac = (hash1(i * 9.7 + 6) - 0.5) * 0.65;
      this.dnaData.push({
        homeAng: ang,
        uRadial,
        zFrac,
        orbitSpeed: (i % 2 === 0 ? -1 : 1) * (0.07 + hash1(i * 13.1) * 0.08),
        pos: new THREE.Vector3(Math.cos(ang) * uRadial * 1.75, Math.sin(ang) * uRadial * 1.60, zFrac * 0.45),
        rot: new THREE.Euler(hash1(i * 3.3) * 6, hash1(i * 4.9) * 6, hash1(i * 6.7) * 6),
        spinRate: 1.4 + hash1(i * 12.7) * 1.4,
        scale: 0,
        targetScale: 0.50 + hash1(i * 18.3) * 0.18,
        phase: hash1(i * 29.1) * Math.PI * 2,
      });
    }
  }

  initAmbientNutrients() {
    // Delicate translucent organic micro-droplets outside the cell (NOT opaque mint ping-pong balls!)
    const nutMat = createMembraneMaterial({
      tint: new THREE.Color(0x165232),
      rimA: new THREE.Color(0x66e89c),
      rimB: new THREE.Color(0xf2d99b),
      centerAlpha: 0.18,
      edgeAlpha: 0.85,
      fresnelPow: 1.7,
      rimIntensity: 0.9,
      wobbleAmp: 0.22,
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xa2f5c2, transparent: true, opacity: 0.72 });
    const nutGeo = new THREE.IcosahedronGeometry(0.115, 2);
    const coreGeo = new THREE.IcosahedronGeometry(0.036, 1);

    this.nutrientsRoot = new THREE.Group();
    this.worldGroup.add(this.nutrientsRoot);

    for (let i = 0; i < 16; i++) {
      const grp = new THREE.Group();
      const shell = new THREE.Mesh(nutGeo, nutMat);
      shell.userData.bioKind = "nutrient";
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.userData.bioKind = "nutrient";
      grp.add(shell, core);

      const a = (i / 16) * Math.PI * 2 + hash1(i * 4.3) * 0.35;
      const dist = 3.9 + hash1(i * 7.9) * 2.9;
      grp.position.set(Math.cos(a) * dist * 1.28, Math.sin(a) * dist * 0.88, (hash1(i * 11.3) - 0.5) * 1.6);
      grp.scale.setScalar(0.62 + hash1(i * 13.1) * 0.52);
      grp.userData.bioKind = "nutrient";
      grp.userData.baseAngle = a;
      grp.userData.dist = dist;
      grp.userData.phase = hash1(i * 19.7) * Math.PI * 2;
      this.nutrientsRoot.add(grp);
      this.nutrients.push(grp);
    }
  }

  spawnSparkBurst(pos, count, colorHex, speed = 1.6) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.MAX_SPARKS) this.sparks.shift();
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.6).normalize();
      this.sparks.push({
        pos: pos.clone(),
        vel: dir.multiplyScalar(speed * (0.45 + Math.random() * 0.85)),
        color: col,
        life: 0.65 + Math.random() * 0.45,
        maxLife: 1.1,
        size: 0.65 + Math.random() * 0.85,
      });
    }
  }

  triggerEndocytosis(fromWorldPos = null) {
    const rad = Math.max(1.2, this.cellRadius);
    const angle = Math.random() * Math.PI * 2;
    const start = fromWorldPos
      ? fromWorldPos.clone()
      : new THREE.Vector3(Math.cos(angle) * (rad + 1.85), Math.sin(angle) * (rad + 1.45), (Math.random() - 0.5) * 0.45);
    const entryDir = start.clone().normalize();
    const membranePoint = entryDir.clone().multiplyScalar(this.state.membranes > 0 ? rad * 0.94 : 0.9);
    const target = entryDir.clone().multiplyScalar(Math.max(0.28, rad * 0.62));

    this.ripplePos.copy(entryDir);
    this.rippleAmp = 1.35;
    this.rippleTime = 0;
    this.pulseShock = Math.min(1, this.pulseShock + 0.28);

    // Spawn brand-new 3D RNA right at the membrane entry point!
    if (this.pendingRnaSpawns.length < 16) this.pendingRnaSpawns.push(membranePoint.clone());
    this.endocytosisAnims.push({ start, target, t: 0, dur: 0.44, color: new THREE.Color(0x6df2a0) });
  }

  triggerDnaFusion() {
    const rad = Math.max(0.9, this.cellRadius * 0.52);
    const a = Math.random() * Math.PI * 2;
    const nRna = this.rnaMesh.count;
    let pA, pB, center;
    if (nRna >= 2) {
      pA = this.rnaData[nRna - 1].pos.clone();
      pB = this.rnaData[nRna - 2].pos.clone();
      center = pA.clone().add(pB).multiplyScalar(0.5);
      // Keep fusion neatly inside cell
      const maxLen = Math.max(0.5, rad * 1.15);
      if (center.length() > maxLen) center.setLength(maxLen * 0.72);
    } else {
      center = new THREE.Vector3(Math.cos(a) * rad * 0.52, Math.sin(a) * rad * 0.52, (Math.random() - 0.5) * 0.3);
      const offset = new THREE.Vector3(Math.cos(a + 1.2) * 0.72, Math.sin(a + 1.2) * 0.72, 0.14);
      pA = center.clone().add(offset);
      pB = center.clone().sub(offset);
    }
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(center.clone());
    this.fusionAnims.push({ pA, pB, center, t: 0, dur: 0.50 });
    this.pulseShock = Math.min(1, this.pulseShock + 0.38);
  }

  triggerNucleusExport() {
    const a = Math.random() * Math.PI * 2;
    const porePos = new THREE.Vector3(Math.cos(a) * 0.74, Math.sin(a) * 0.70, (Math.random() - 0.5) * 0.28);
    if (this.pendingDnaSpawns.length < 16) this.pendingDnaSpawns.push(porePos.clone());
    this.spawnSparkBurst(porePos, 7, 0xffc666, 1.35);
  }

  triggerMembraneExpand() {
    this.membraneFlash = 0.58;
    this.cellRadiusVel += 4.0;
    this.rippleAmp = 0.68;
    this.rippleTime = 0;
    const r = Math.max(1.5, this.cellRadius);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
      this.spawnSparkBurst(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.92, 0.2), 4, 0x8ef5b4, 2.2);
    }
  }

  triggerOrganelleBuild(color = 0xf2c265) {
    this.pulseShock = 0.72;
    this.spawnSparkBurst(new THREE.Vector3(0, 0, 0.3), 18, color, 2.2);
  }

  syncWorld(initial = false) {
    const s = this.state;
    const targetRnaCount = clamp(s.rna, 0, this.MAX_RNA);
    const targetDnaCount = clamp(s.dna, 0, this.MAX_DNA);

    if (!initial) {
      for (let idx = this.rnaMesh.count; idx < targetRnaCount; idx++) {
        const spawn = this.pendingRnaSpawns.shift();
        if (spawn) this.rnaData[idx].pos.copy(spawn);
        this.rnaData[idx].scale = 0.05;
      }
      for (let idx = this.dnaMesh.count; idx < targetDnaCount; idx++) {
        const spawn = this.pendingDnaSpawns.shift();
        if (spawn) this.dnaData[idx].pos.copy(spawn);
        // Juicy spring-pop overshoot when brand-new DNA forms!
        this.dnaData[idx].scale = this.dnaData[idx].targetScale * 1.48;
      }
    } else {
      for (let i = 0; i < targetRnaCount; i++) this.rnaData[i].scale = this.rnaData[i].targetScale;
      for (let i = 0; i < targetDnaCount; i++) this.dnaData[i].scale = this.dnaData[i].targetScale;
    }

    this.rnaMesh.count = targetRnaCount;
    this.dnaMesh.count = targetDnaCount;

    this.membraneGroup.visible = s.membranes > 0;
    this.softShadowDecal.visible = s.membranes > 0;
    this.cytoskeletonGroup.visible = s.membranes >= 2;
    this.micelleMesh.visible = s.membranes === 0;
    this.noduleMesh.count = s.membranes > 0 ? clamp(s.membranes * 10, 10, this.MAX_NODULES) : 0;

    const targetOrg = clamp(s.organelles, 0, 14);
    while (this.organelleMeshes.length < targetOrg) {
      const i = this.organelleMeshes.length;
      const isGolgi = i % 3 === 0;
      const g = isGolgi ? createGolgiGroup(this.bumpTex) : createVesicleGroup(i % 3 === 2);
      g.userData.orbitAngle = i * 2.39996 + 0.5;
      g.userData.orbitFrac = 0.56 + (i % 3) * 0.10;
      g.userData.orbitSpeed = (i % 2 === 0 ? 1 : -1) * (0.14 + hash1(i * 6.3) * 0.10);
      g.userData.zOff = (hash1(i * 11.7) - 0.5) * 0.52;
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
      m.userData.orbitAngle = i * 2.39996 + 1.8;
      m.userData.orbitFrac = 0.58 + (i % 2) * 0.12;
      m.userData.orbitSpeed = (i % 2 === 0 ? -1 : 1) * (0.15 + hash1(i * 8.1) * 0.08);
      m.userData.zOff = (hash1(i * 13.9) - 0.5) * 0.48;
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
      c.userData.orbitAngle = (i / Math.max(1, targetChloro)) * Math.PI * 2 + 0.3;
      c.userData.orbitFrac = 0.62 + (i % 2) * 0.08;
      c.userData.orbitSpeed = 0.11 + hash1(i * 5.7) * 0.06;
      c.userData.zOff = (hash1(i * 15.1) - 0.5) * 0.45;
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
      const dc = createDaughterCellGroup(this.bumpTex);
      // Avoid 12 o'clock and 6 o'clock so blastomeres never hide behind top guide bar or bottom action dock!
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
    // Keep angles cleanly spaced whenever transitioning 2 -> 6 or 6 -> 2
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
    if (this.stageNameEl) this.stageNameEl.textContent = info.stage;
    if (this.rnaValEl) this.rnaValEl.textContent = `${s.rna} / ${s.rnaMax}`;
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
      if (this.hoveredBioKind && BIO_NOTES[this.hoveredBioKind]) {
        this.inspectEl.textContent = BIO_NOTES[this.hoveredBioKind];
        this.inspectEl.classList.add("is-active");
      } else {
        this.inspectEl.classList.remove("is-active");
        this.inspectEl.textContent =
          "Drag: Pan  ·  Scroll: Zoom  ·  Right-Drag: 3D Tilt  ·  Click nutrients or cell: +RNA";
      }
    }
  }

  bindEvents() {
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        this.targetZoom = clamp(this.targetZoom * factor, 0.42, 3.6);
      },
      { passive: false }
    );

    this.canvas.addEventListener("pointerdown", (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      this.dragMode = e.button === 2 || e.shiftKey ? "tilt" : "pan";
      this.dragMoved = 0;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.canvas.classList.add("is-dragging");
    });

    this.canvas.addEventListener("pointermove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerInside = true;

      if (!this.dragMode) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.dragMoved += Math.hypot(dx, dy);

      if (this.dragMode === "pan") {
        const panSpeed = 0.012 / this.camZoom;
        this.targetPanX = clamp(this.targetPanX + dx * panSpeed, -7.0, 7.0);
        this.targetPanY = clamp(this.targetPanY - dy * panSpeed, -4.8, 4.8);
      } else {
        this.targetTiltY = clamp(this.targetTiltY + dx * 0.006, -0.65, 0.65);
        this.targetTiltX = clamp(this.targetTiltX + dy * 0.006, -0.58, 0.58);
      }
    });

    this.canvas.addEventListener("pointerup", (e) => {
      const wasQuickTap = this.dragMoved < 6 && e.button === 0;
      this.dragMode = null;
      this.canvas.classList.remove("is-dragging");
      if (wasQuickTap) this.handleQuickTap();
    });

    this.canvas.addEventListener("pointerleave", () => {
      this.pointerInside = false;
      this.hoveredBioKind = null;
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
      if (id === "evolution-rna") {
        if (this._fromTap) this._fromTap = false;
        else this.triggerEndocytosis();
      } else if (id === "evolution-dna") this.triggerDnaFusion();
      else if (id === "evolution-membrane") this.triggerMembraneExpand();
      else if (id === "evolution-organelles") this.triggerOrganelleBuild(0x7be8a0);
      else if (id === "evolution-nucleus") this.triggerOrganelleBuild(0xffbe62);
      else if (id === "evolution-eukaryotic_cell") this.triggerOrganelleBuild(0x52e0a8);
      else if (id === "evolution-mitochondria") this.triggerOrganelleBuild(0xff8e42);
      else if (id.startsWith("evolution-")) this.triggerMembraneExpand();
    });

    window.addEventListener("resize", () => this.resize());
  }

  handleQuickTap() {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const nutHits = this.raycaster.intersectObjects(this.nutrients, true);
    let tapWorldPos = null;
    if (nutHits.length > 0) {
      let orb = nutHits[0].object;
      while (orb.parent && orb.parent !== this.nutrientsRoot) orb = orb.parent;
      tapWorldPos = orb.position.clone();
      const a = Math.random() * Math.PI * 2;
      orb.userData.baseAngle = a;
      orb.position.set(Math.cos(a) * 6.0, Math.sin(a) * 4.4, (Math.random() - 0.5) * 1.4);
    } else {
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const pt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(plane, pt)) {
        tapWorldPos = this.worldGroup.worldToLocal(pt);
      }
    }

    const rnaBtn = document.querySelector("#evolution-rna:not(.cna) a.button, #evolution-rna:not(.cna) button");
    if (rnaBtn) {
      this._fromTap = true;
      rnaBtn.click();
      this._fromTap = false;
      this.triggerEndocytosis(tapWorldPos);
    } else if (tapWorldPos) {
      this.spawnSparkBurst(tapWorldPos, 8, 0xe8b962, 1.2);
    }
  }

  resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight - 40);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  update(dt) {
    this.t += dt;

    this._pollAcc = (this._pollAcc || 0) + dt;
    if (this._pollAcc >= 0.16) {
      this._pollAcc = 0;
      const next = readBioState();
      if (next.membranes > this.state.membranes) this.triggerMembraneExpand();
      if (next.organelles > this.state.organelles) this.triggerOrganelleBuild(0x7be8a0);
      if (next.nucleus > this.state.nucleus) this.triggerOrganelleBuild(0xffbe62);
      if (next.eukaryotic > this.state.eukaryotic) this.triggerOrganelleBuild(0x52e0a8);
      if (next.mitochondria > this.state.mitochondria) this.triggerOrganelleBuild(0xff8e42);
      if (next.organelles > 0 && next.rna > this.state.rna && Math.random() < 0.72) {
        this.triggerEndocytosis();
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

    // Generous framing clearance between compact top guide bar & bottom action dock at ALL aspect ratios!
    const compact = window.innerHeight < 700;
    const baseDist =
      (s.evoTier >= 4 ? 17.6 : s.evoTier >= 2 ? 15.6 : s.membranes > 0 ? 12.8 : 9.8) * (compact ? 1.12 : 1.0);
    this.camera.position.set(0, 0, baseDist / this.camZoom);
    this.worldGroup.position.set(this.panX, this.panY - 0.04, 0);
    this.worldGroup.rotation.set(this.tiltX + Math.sin(this.t * 0.25) * 0.022, this.tiltY + Math.cos(this.t * 0.21) * 0.022, 0);

    const targetR = s.membranes > 0 ? clamp(1.85 + Math.log2(s.membranes + 1) * 0.52, 1.85, 3.45) : 0;
    const accel = (targetR - this.cellRadius) * 26 - this.cellRadiusVel * 7.4;
    this.cellRadiusVel += accel * dt;
    this.cellRadius = Math.max(0, this.cellRadius + this.cellRadiusVel * dt);

    this.pulseShock = Math.max(0, this.pulseShock - dt * 1.5);
    this.membraneFlash = Math.max(0, this.membraneFlash - dt * 1.3);
    this.rippleAmp = Math.max(0, this.rippleAmp - dt * 1.4);
    this.rippleTime += dt;

    this.causticsMat.uniforms.uTime.value = this.t;
    this.bokehField.material.uniforms.uTime.value = this.t;
    this.bridgeMat.uniforms.uTime.value = this.t;

    const updateMemUniforms = (mat) => {
      mat.uniforms.uTime.value = this.t;
      mat.uniforms.uPulse.value = this.pulseShock;
      mat.uniforms.uFlash.value = this.membraneFlash;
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

      // Soft optical floor shadow smoothly tracks cell scale (ZERO hard black circle!)
      this.softShadowDecal.scale.set(r * 0.92, r * 0.86, 1);
      this.softShadowDecal.position.set(r * 0.24, -r * 0.20, -3.25);

      const breathe = Math.sin(this.t * 1.3) * 0.018 + this.pulseShock * 0.05;
      for (let i = 0; i < this.noduleMesh.count; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / this.noduleMesh.count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + this.t * 0.04;
        const nx = Math.sin(phi) * Math.cos(theta);
        const ny = Math.sin(phi) * Math.sin(theta);
        const nz = Math.cos(phi);
        // Exact match to outer membrane vertex displacement so beads NEVER float detached in space!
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

    // Update 1-to-1 DISPERSED Living 3D RNA Swarm across FULL cytoplasm (ZERO empty donut hole when Nucleus=0!)
    const activeR = s.membranes > 0 ? Math.max(1.4, this.cellRadius) : 2.15;
    const rnaMinFrac = s.nucleus > 0 ? (s.eukaryotic > 0 ? 0.50 : 0.42) : 0.06;
    const rnaMaxFrac = s.membranes > 0 ? 0.84 : 0.92;
    for (let i = 0; i < this.rnaMesh.count; i++) {
      const r = this.rnaData[i];
      r.scale = lerp(r.scale, r.targetScale, clamp(dt * 6, 0, 1));
      r.homeAng += r.orbitSpeed * dt;
      const frac = lerp(rnaMinFrac, rnaMaxFrac, r.uRadial);
      const rad = activeR * frac;
      const tx = Math.cos(r.homeAng) * rad * 1.02 + Math.sin(this.t * 1.3 + r.phase) * 0.14;
      const ty = Math.sin(r.homeAng) * rad * 0.92 + Math.cos(this.t * 1.1 + r.phase) * 0.14;
      const tz = r.zFrac * activeR * 0.34 + Math.sin(this.t * 1.2 + r.phase) * 0.08;
      r.pos.x = lerp(r.pos.x, tx, clamp(dt * 3.4, 0, 1));
      r.pos.y = lerp(r.pos.y, ty, clamp(dt * 3.4, 0, 1));
      r.pos.z = lerp(r.pos.z, tz, clamp(dt * 3.4, 0, 1));

      r.rot.x += r.vrot.x * dt;
      r.rot.y += r.vrot.y * dt;
      r.rot.z += r.vrot.z * dt;

      this.dummy.position.copy(r.pos);
      this.dummy.rotation.copy(r.rot);
      const wiggle = 1 + Math.sin(this.t * 4.2 + r.phase) * 0.08;
      this.dummy.scale.set(r.scale * wiggle, r.scale / wiggle, r.scale);
      this.dummy.updateMatrix();
      this.rnaMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rnaMesh.instanceMatrix.needsUpdate = true;

    // Update 1-to-1 DISPERSED Living 3D Spinning B-DNA Helices (fills center when Nucleus=0, clears around Nucleus when built!)
    const dnaMinFrac = s.nucleus > 0 ? 0.36 : 0.03;
    const dnaMaxFrac = s.membranes > 0 ? 0.72 : 0.80;
    for (let i = 0; i < this.dnaMesh.count; i++) {
      const d = this.dnaData[i];
      const desiredScale = s.nucleus > 0 ? d.targetScale * 0.78 : d.targetScale;
      d.scale = lerp(d.scale, desiredScale, clamp(dt * 5.2, 0, 1));
      d.homeAng += d.orbitSpeed * dt;
      const frac = lerp(dnaMinFrac, dnaMaxFrac, d.uRadial);
      const rad = activeR * frac;
      const tx = Math.cos(d.homeAng) * rad * 1.02 + Math.cos(this.t * 1.0 + d.phase) * 0.12;
      const ty = Math.sin(d.homeAng) * rad * 0.92 + Math.sin(this.t * 0.9 + d.phase) * 0.12;
      const tz = d.zFrac * activeR * 0.30 + Math.cos(this.t * 0.8 + d.phase) * 0.06;
      d.pos.x = lerp(d.pos.x, tx, clamp(dt * 3.2, 0, 1));
      d.pos.y = lerp(d.pos.y, ty, clamp(dt * 3.2, 0, 1));
      d.pos.z = lerp(d.pos.z, tz, clamp(dt * 3.2, 0, 1));

      d.rot.x += d.spinRate * dt;
      d.rot.z += 0.16 * dt;

      this.dummy.position.copy(d.pos);
      this.dummy.rotation.copy(d.rot);
      this.dummy.scale.setScalar(d.scale);
      this.dummy.updateMatrix();
      this.dnaMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dnaMesh.instanceMatrix.needsUpdate = true;

    // Nucleus & Rough ER
    const wantNuc = s.nucleus > 0 && s.membranes > 0;
    this.nucleusGroup.visible = wantNuc || this.nucleusGroup.scale.x > 0.02;
    const nucTarget = wantNuc ? 0.96 + Math.min(s.nucleus - 1, 6) * 0.04 : 0.001;
    this.nucleusGroup.scale.setScalar(lerp(this.nucleusGroup.scale.x, nucTarget, clamp(dt * 5, 0, 1)));
    if (this.nucleusGroup.visible) {
      this.nucleusGroup.rotation.y += 0.14 * dt;
      this.nucleusGroup.rotation.z = Math.sin(this.t * 0.4) * 0.10;
      this.nucleusGroup.userData.envMat.uniforms.uTime.value = this.t;
      this.nucleusGroup.userData.nucleolus.scale.setScalar(1 + Math.sin(this.t * 2.2) * 0.04);
    }

    const wantER = s.eukaryotic > 0 && s.membranes > 0;
    this.erGroup.visible = wantER || this.erGroup.scale.x > 0.02;
    const erTarget = wantER ? 0.96 + Math.min(s.eukaryotic - 1, 5) * 0.04 : 0.001;
    this.erGroup.scale.setScalar(lerp(this.erGroup.scale.x, erTarget, clamp(dt * 4.5, 0, 1)));
    if (this.erGroup.visible) this.erGroup.rotation.z += 0.055 * dt;

    // Organelles, Mitochondria & Chloroplasts
    const innerR = Math.max(1.2, this.cellRadius);
    for (const o of this.organelleMeshes) {
      o.userData.curScale = lerp(o.userData.curScale, o.userData.baseScale, clamp(dt * 5, 0, 1));
      o.userData.orbitAngle += o.userData.orbitSpeed * dt;
      const rr = innerR * clamp(o.userData.orbitFrac, s.nucleus > 0 ? 0.58 : 0.36, 0.78);
      o.position.set(Math.cos(o.userData.orbitAngle) * rr * 1.02, Math.sin(o.userData.orbitAngle) * rr * 0.92, o.userData.zOff + Math.sin(this.t * 1.1 + o.userData.orbitAngle) * 0.08);
      o.rotation.z = o.userData.orbitAngle * 0.7;
      o.rotation.x = Math.sin(this.t * 0.8 + o.userData.orbitAngle) * 0.25;
      o.scale.setScalar(o.userData.curScale);
    }

    for (const m of this.mitoMeshes) {
      m.userData.curScale = lerp(m.userData.curScale, 1.0, clamp(dt * 5, 0, 1));
      m.userData.orbitAngle += m.userData.orbitSpeed * dt;
      const rr = innerR * clamp(m.userData.orbitFrac, 0.56, 0.78);
      m.position.set(Math.cos(m.userData.orbitAngle) * rr * 1.02, Math.sin(m.userData.orbitAngle) * rr * 0.92, m.userData.zOff + Math.cos(this.t * 1.2 + m.userData.orbitAngle) * 0.09);
      m.rotation.z = m.userData.orbitAngle + Math.PI * 0.5;
      m.rotation.y = Math.sin(this.t * 0.9 + m.userData.orbitAngle) * 0.32;
      m.scale.setScalar(m.userData.curScale);

      m.userData.atpTimer -= dt;
      if (m.userData.atpTimer <= 0) {
        m.userData.atpTimer = 1.6 + Math.random() * 1.4;
        this.spawnSparkBurst(m.position, 2, 0xffbe54, 0.75);
      }
    }

    for (const c of this.chloroMeshes) {
      c.userData.curScale = lerp(c.userData.curScale, 0.95, clamp(dt * 4.5, 0, 1));
      c.userData.orbitAngle += c.userData.orbitSpeed * dt;
      const rr = innerR * clamp(c.userData.orbitFrac, 0.58, 0.80);
      c.position.set(Math.cos(c.userData.orbitAngle) * rr * 1.02, Math.sin(c.userData.orbitAngle) * rr * 0.92, c.userData.zOff);
      c.rotation.z = c.userData.orbitAngle + 0.6;
      c.scale.setScalar(c.userData.curScale);
    }

    // Silky Curved Metachronal Wave Micro-Cilia (Animal)
    if (this.ciliaMesh.visible) {
      const r = this.cellRadius;
      for (let i = 0; i < 108; i++) {
        const a = (i / 108) * Math.PI * 2;
        const wave = Math.sin(a * 5 - this.t * 4.2) * 0.28;
        const px = Math.cos(a) * r * 1.01;
        const py = Math.sin(a) * r * 0.93;
        const pz = Math.sin(i * 1.9) * 0.22 * r;
        this.dummy.position.set(px, py, pz);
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

    // Mitotic Daughter Cells nestled organically with concave hourglass cytoplasmic necks!
    for (let i = 0; i < this.daughterMeshes.length; i++) {
      const dc = this.daughterMeshes[i];
      const br = this.bridgeMeshes[i];
      dc.userData.curScale = lerp(dc.userData.curScale, dc.userData.size * Math.max(1.3, this.cellRadius * 0.44), clamp(dt * 3.5, 0, 1));
      // Gentle living sway in cleavage pocket (NEVER rotates behind top Guide bar or bottom Action Dock!)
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

    for (const orb of this.nutrients) {
      orb.userData.baseAngle += 0.038 * dt;
      const dist = Math.max(orb.userData.dist, this.cellRadius + 1.6);
      orb.position.x = Math.cos(orb.userData.baseAngle) * dist * 1.28 + Math.sin(this.t * 0.9 + orb.userData.phase) * 0.25;
      orb.position.y = Math.sin(orb.userData.baseAngle) * dist * 0.88 + Math.cos(this.t * 0.8 + orb.userData.phase) * 0.22;
    }

    // Update Luminous Endocytosis Ribbons, Twisting Double-Helix DNA Fusions & Sparks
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

    for (let i = this.endocytosisAnims.length - 1; i >= 0; i--) {
      const e = this.endocytosisAnims[i];
      e.t += dt / e.dur;
      if (e.t >= 1) {
        this.spawnSparkBurst(e.target, 7, 0x72f2a4, 1.35);
        this.endocytosisAnims.splice(i, 1);
      } else {
        // 4-bead glowing ribbon trail crossing the membrane!
        for (let k = 0; k < 4; k++) {
          const tk = clamp(e.t - k * 0.055, 0, 1);
          const u = tk * tk * (3 - 2 * tk);
          writeSpark(e.start.clone().lerp(e.target, u), (1.85 - k * 0.34) * (1 - tk * 0.25), e.color);
        }
      }
    }

    const goldCol = new THREE.Color(0xffd272);
    const sageCol = new THREE.Color(0x66f09e);
    for (let i = this.fusionAnims.length - 1; i >= 0; i--) {
      const f = this.fusionAnims[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        this.spawnSparkBurst(f.center, 16, 0xffd272, 2.0);
        this.fusionAnims.splice(i, 1);
      } else {
        // Twisting double-spiral convergence of 2 RNA strands into 1 DNA helix!
        const u = f.t * f.t * (3 - 2 * f.t);
        const spin = f.t * Math.PI * 3.0;
        const spiralR = (1 - u) * 0.36;
        const posA = f.pA.clone().lerp(f.center, u);
        posA.x += Math.cos(spin) * spiralR;
        posA.y += Math.sin(spin) * spiralR;
        const posB = f.pB.clone().lerp(f.center, u);
        posB.x -= Math.cos(spin) * spiralR;
        posB.y -= Math.sin(spin) * spiralR;
        writeSpark(posA, 1.65, sageCol);
        writeSpark(posB, 1.65, goldCol);
        // Trailing helical spark beads
        const uPrev = clamp(u - 0.12, 0, 1);
        writeSpark(f.pA.clone().lerp(f.center, uPrev), 1.0, sageCol);
        writeSpark(f.pB.clone().lerp(f.center, uPrev), 1.0, goldCol);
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
    if (this._rayAcc >= 0.10 && this.pointerInside && !this.dragMode) {
      this._rayAcc = 0;
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const targets = [
        ...(this.nucleusGroup.visible ? [this.nucleusGroup] : []),
        ...this.mitoMeshes,
        ...this.chloroMeshes,
        ...this.organelleMeshes,
        ...(this.erGroup.visible ? [this.erGroup] : []),
        this.dnaMesh,
        this.rnaMesh,
        ...this.daughterMeshes,
        ...this.nutrients,
        ...(this.membraneGroup.visible ? [this.memOuterMesh] : []),
      ];
      const hits = this.raycaster.intersectObjects(targets, true);
      let found = null;
      for (const h of hits) {
        const k = h.object.userData?.bioKind || h.object.parent?.userData?.bioKind;
        if (k) {
          found = k;
          break;
        }
      }
      if (found !== this.hoveredBioKind) {
        this.hoveredBioKind = found;
        this.updateLayoutMode();
      }
    }
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (this.shell.style.display !== "none") {
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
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
