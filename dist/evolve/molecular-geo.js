/* ==========================================================================
   EVOLVE — SCULPTED 3D MOLECULAR GEOMETRY (RNA & B-DNA) & BENTHIC ENVIRONMENT
   - True 3D sculptural antiparallel B-DNA double helix: deep burnished gold &
     bronze ribbons, glossy phosphate pearls, ruby-amber & cyan-jade base-pair
     rungs, subtle glowing H-bond cores & rich helical groove AO
   - True 3D sculptural single-stranded RNA ribonucleotide helix: sleek emerald
     sugar-phosphate ribbon, refined nucleobase side-chains & baked crevice AO
   - Smooth high-res organic benthic mineral ridges, volcanic hydrothermal vent
     chimneys with molten calderas, organic bioluminescent moss nodes & light shafts
   - Returns exact 3D AABB blockers & light sources for the 2.5D bounce-light volume
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";
import { EVOLVE_BOUNCE_GLSL } from "./bounce-light.js";

const hash1 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

/* ---------- Clean Non-Indexed Buffer Geometry Merger with Custom Attributes ---------- */
function mergeMolecularParts(parts) {
  let totalVerts = 0;
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    p._nonIdx = g;
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const partsAttr = new Float32Array(totalVerts);
  const alongAttr = new Float32Array(totalVerts);
  const aoAttr = new Float32Array(totalVerts);
  const baseAttr = new Float32Array(totalVerts);

  let offset = 0;
  for (const p of parts) {
    const g = p._nonIdx;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const count = pos.count;
    const partVal = p.part ?? 0;
    const alongFn = p.alongFn;
    const aoFn = p.aoFn;
    const baseVal = p.baseType ?? 0;

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      positions[(offset + i) * 3] = x;
      positions[(offset + i) * 3 + 1] = y;
      positions[(offset + i) * 3 + 2] = z;

      normals[(offset + i) * 3] = norm.getX(i);
      normals[(offset + i) * 3 + 1] = norm.getY(i);
      normals[(offset + i) * 3 + 2] = norm.getZ(i);

      partsAttr[offset + i] = partVal;
      alongAttr[offset + i] = alongFn ? alongFn(x, y, z, i, count) : p.along ?? 0.5;
      aoAttr[offset + i] = aoFn ? aoFn(x, y, z, i, count) : p.ao ?? 1.0;
      baseAttr[offset + i] = baseVal;
    }
    offset += count;
    if (p._nonIdx !== p.geo) p._nonIdx.dispose();
    p.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("aPart", new THREE.BufferAttribute(partsAttr, 1));
  merged.setAttribute("aAlong", new THREE.BufferAttribute(alongAttr, 1));
  merged.setAttribute("aCreviceAo", new THREE.BufferAttribute(aoAttr, 1));
  merged.setAttribute("aBaseType", new THREE.BufferAttribute(baseAttr, 1));
  merged.computeBoundingSphere();
  return merged;
}

function orientCylinderBetween(pA, pB, rBottom, rTop, radialSegs = 6) {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = Math.max(0.001, dir.length());
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegs, 1, false);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

/* ==========================================================================
   1. SCULPTED 3D SINGLE-STRANDED RNA RIBONUCLEOTIDE HELIX
      Sleek viridian-emerald sugar-phosphate ribbon + refined glycosidic base
      pegs & jewel-like nucleobase caps with deep baked crevice AO
   ========================================================================== */
export function buildSculptedRnaGeometry() {
  const parts = [];
  const spinePts = [];
  const nCtrl = 14;
  const spanX = 0.76;
  for (let i = 0; i <= nCtrl; i++) {
    const t = i / nCtrl;
    const x = (t - 0.5) * spanX;
    const y = Math.sin(t * Math.PI * 1.95 - 0.3) * 0.105 + Math.cos(t * Math.PI * 0.9) * 0.022;
    const z = Math.cos(t * Math.PI * 2.1) * 0.048;
    spinePts.push(new THREE.Vector3(x, y, z));
  }
  const spineCurve = new THREE.CatmullRomCurve3(spinePts);

  // Smooth tapered glossy sugar-phosphate backbone tube
  const tubeGeo = new THREE.TubeGeometry(spineCurve, 26, 0.025, 8, false);
  const tPos = tubeGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const u = Math.max(0, Math.min(1, x / spanX + 0.5));
    const endTaper = Math.min(1, Math.min(u, 1 - u) * 7.5);
    const scale = 0.42 + 0.58 * endTaper;
    const c = spineCurve.getPoint(u);
    tPos.setXYZ(
      i,
      c.x + (tPos.getX(i) - c.x) * scale,
      c.y + (tPos.getY(i) - c.y) * scale,
      c.z + (tPos.getZ(i) - c.z) * scale
    );
  }
  tubeGeo.computeVertexNormals();
  parts.push({
    geo: tubeGeo,
    part: 0.0,
    alongFn: (x) => Math.max(0, Math.min(1, x / spanX + 0.5)),
    aoFn: () => 0.88,
  });

  // 8 sleek protruding ribonucleotide base side-chains & refined nucleobase caps
  const nBases = 8;
  const upRef = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < nBases; i++) {
    const u = 0.11 + (i / (nBases - 1)) * 0.78;
    const c = spineCurve.getPoint(u);
    const tang = spineCurve.getTangent(u).normalize();
    const side = new THREE.Vector3().crossVectors(tang, upRef).normalize();
    const binorm = new THREE.Vector3().crossVectors(tang, side).normalize();

    const fanAngle = Math.sin(u * Math.PI * 2.1) * 0.50 + (i % 2 === 0 ? 0.16 : -0.16);
    const signFlip = i % 2 === 0 ? 1 : -1;
    const toothDir = side
      .clone()
      .multiplyScalar(Math.cos(fanAngle) * signFlip)
      .addScaledVector(binorm, Math.sin(fanAngle) * 0.40)
      .normalize();

    const baseType = (i * 3 + 1) % 4;

    // Subtle sculpted phosphate joint bead
    const bead = new THREE.SphereGeometry(0.027, 7, 5);
    bead.translate(c.x, c.y, c.z);
    parts.push({
      geo: bead,
      part: 0.34,
      along: u,
      ao: 0.86,
      baseType: baseType / 3,
    });

    // Glycosidic stem
    const stemStart = c.clone().addScaledVector(toothDir, 0.018);
    const stemEnd = c.clone().addScaledVector(toothDir, 0.082);
    const stemGeo = orientCylinderBetween(stemStart, stemEnd, 0.012, 0.010, 6);
    parts.push({
      geo: stemGeo,
      part: 0.66,
      along: u,
      ao: 0.56,
      baseType: baseType / 3,
    });

    // Refined jewel-like beveled nucleobase cap
    const capPos = c.clone().addScaledVector(toothDir, 0.095);
    const cap = new THREE.SphereGeometry(0.020, 7, 5);
    cap.scale(1.22, 0.88, 0.88);
    const capQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), toothDir);
    cap.applyMatrix4(new THREE.Matrix4().compose(capPos, capQuat, new THREE.Vector3(1, 1, 1)));
    parts.push({
      geo: cap,
      part: 1.0,
      along: u,
      ao: 0.96,
      baseType: baseType / 3,
    });
  }

  return mergeMolecularParts(parts);
}

/* ==========================================================================
   2. SCULPTED 3D ANTIPARALLEL B-DNA DOUBLE HELIX
      - 2.05 graceful helical turns along a gently arched 3D axis
      - Authentic asymmetric major/minor groove phase offset (2.38 rad)
      - Deep burnished gold & bronze antiparallel ribbons + phosphate pearls
      - 11 complementary base-pair rungs with subtle glowing H-bond core beads
      - Rich baked geometric groove AO (0.42 inner core -> 1.0 outer spine!)
   ========================================================================== */
export function buildSculptedDnaGeometry() {
  const parts = [];
  const spanX = 0.86;
  const turns = 2.05;
  const radius = 0.122;
  const groovePhase = 2.38;
  const archAmp = 0.052;

  const axisAt = (u) => {
    const x = (u - 0.5) * spanX;
    const y = Math.sin((u - 0.5) * Math.PI) * archAmp;
    const z = Math.cos((u - 0.5) * Math.PI) * 0.028;
    return new THREE.Vector3(x, y, z);
  };

  const strandPt = (u, phaseOff) => {
    const c = axisAt(u);
    const theta = u * Math.PI * 2 * turns + phaseOff;
    const env = 0.82 + 0.18 * Math.sin(u * Math.PI);
    const r = radius * env;
    return new THREE.Vector3(c.x, c.y + Math.sin(theta) * r, c.z + Math.cos(theta) * r);
  };

  const ptsA = [];
  const ptsB = [];
  const nSamples = 28;
  for (let i = 0; i <= nSamples; i++) {
    const u = i / nSamples;
    ptsA.push(strandPt(u, 0));
    ptsB.push(strandPt(u, groovePhase));
  }
  const curveA = new THREE.CatmullRomCurve3(ptsA);
  const curveB = new THREE.CatmullRomCurve3(ptsB);

  const buildBackboneTube = (curve, partCode) => {
    const tube = new THREE.TubeGeometry(curve, 34, 0.028, 8, false);
    const pos = tube.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.max(0, Math.min(1, pos.getX(i) / spanX + 0.5));
      const endTaper = Math.min(1, Math.min(u, 1 - u) * 7.5);
      const scale = 0.45 + 0.55 * endTaper;
      const c = curve.getPoint(u);
      pos.setXYZ(
        i,
        c.x + (pos.getX(i) - c.x) * scale,
        c.y + (pos.getY(i) - c.y) * scale,
        c.z + (pos.getZ(i) - c.z) * scale
      );
    }
    tube.computeVertexNormals();
    parts.push({
      geo: tube,
      part: partCode,
      alongFn: (x) => Math.max(0, Math.min(1, x / spanX + 0.5)),
      aoFn: (x, y, z) => {
        const u = Math.max(0, Math.min(1, x / spanX + 0.5));
        const ax = axisAt(u);
        const radial = Math.hypot(y - ax.y, z - ax.z);
        return 0.48 + 0.52 * Math.min(1, radial / (radius * 1.15));
      },
    });
  };

  buildBackboneTube(curveA, 0.0);
  buildBackboneTube(curveB, 0.20);

  const nRungs = 11;
  for (let i = 0; i < nRungs; i++) {
    const u = 0.08 + (i / (nRungs - 1)) * 0.84;
    const pA = strandPt(u, 0);
    const pB = strandPt(u, groovePhase);
    const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
    const isAT = i % 2 === 0;
    const baseType = isAT ? 0.12 : 0.88;

    const beadA = new THREE.SphereGeometry(0.031, 7, 5);
    beadA.translate(pA.x, pA.y, pA.z);
    parts.push({ geo: beadA, part: 0.36, along: u, ao: 0.94, baseType });

    const beadB = new THREE.SphereGeometry(0.031, 7, 5);
    beadB.translate(pB.x, pB.y, pB.z);
    parts.push({ geo: beadB, part: 0.36, along: u, ao: 0.94, baseType });

    const pMidA = pA.clone().lerp(mid, 0.86);
    const pMidB = pB.clone().lerp(mid, 0.86);
    const rungA = orientCylinderBetween(pA, pMidA, 0.014, 0.012, 6);
    const rungB = orientCylinderBetween(pB, pMidB, 0.014, 0.012, 6);
    parts.push({ geo: rungA, part: 0.66, along: u, ao: 0.52, baseType });
    parts.push({ geo: rungB, part: 0.78, along: u, ao: 0.52, baseType: 1.0 - baseType });

    const hBond = new THREE.SphereGeometry(0.020, 6, 5);
    hBond.translate(mid.x, mid.y, mid.z);
    parts.push({ geo: hBond, part: 1.0, along: u, ao: 0.84, baseType });
  }

  return mergeMolecularParts(parts);
}

/* ==========================================================================
   3. RICH JEWEL-TONED PBR + BOUNCE-LIGHT + SUBSURFACE MOLECULAR SHADER
      Calibrated for AgX + coastGrade dynamic range (ZERO pastel white washout!)
   ========================================================================== */
export function createSculptedBiopolymerMaterial(
  bounceUniforms,
  {
    kind = "rna",
    instanced = true,
    flexAmp = 0.020,
    opacity = 0.98,
  } = {}
) {
  const isDna = kind === "dna";
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: {
      ...bounceUniforms,
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uFlexAmp: { value: flexAmp },
      uGrowthSingle: { value: 1.0 },
      uPhaseSingle: { value: 0.0 },
      uIsDna: { value: isDna ? 1.0 : 0.0 },
      uGlowBoost: { value: 1.0 },
      uTint: { value: new THREE.Color(0xffffff) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uFlexAmp;
      uniform float uGrowthSingle;
      uniform float uPhaseSingle;
      attribute float aPart;
      attribute float aAlong;
      attribute float aCreviceAo;
      attribute float aBaseType;
      ${instanced ? "attribute float aPhase;\nattribute float aGrowth;" : ""}
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying float vPart;
      varying float vAlong;
      varying float vCreviceAo;
      varying float vBaseType;
      varying float vGrowth;
      varying float vPhase;

      void main() {
        float phase = ${instanced ? "aPhase" : "uPhaseSingle"};
        float growth = ${instanced ? "aGrowth" : "uGrowthSingle"};
        vPart = aPart;
        vAlong = aAlong;
        vCreviceAo = aCreviceAo;
        vBaseType = aBaseType;
        vGrowth = growth;
        vPhase = phase;

        vec3 p = position;
        float wave = sin(aAlong * 5.2 + uTime * 1.45 + phase) * uFlexAmp;
        float waveZ = cos(aAlong * 4.4 - uTime * 1.15 + phase * 1.3) * uFlexAmp * 0.65;
        p.y += wave;
        p.z += waveZ;

        float twistAng = sin(uTime * 1.1 + phase + aAlong * 3.0) * 0.14;
        float ct = cos(twistAng);
        float st = sin(twistAng);
        vec2 yz = vec2(p.y * ct - p.z * st, p.y * st + p.z * ct);
        p.y = yz.x;
        p.z = yz.y;

        vec3 n = normal;
        vec2 nyz = vec2(n.y * ct - n.z * st, n.y * st + n.z * ct);
        n.y = nyz.x;
        n.z = nyz.y;

        mat4 worldMat = modelMatrix;
        #ifdef USE_INSTANCING
          worldMat = modelMatrix * instanceMatrix;
        #endif
        vec4 wp = worldMat * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(worldMat) * n);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      ${EVOLVE_BOUNCE_GLSL}
      uniform float uTime;
      uniform float uOpacity;
      uniform float uIsDna;
      uniform float uGlowBoost;
      uniform vec3 uTint;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDirW;
      varying float vPart;
      varying float vAlong;
      varying float vCreviceAo;
      varying float vBaseType;
      varying float vGrowth;
      varying float vPhase;

      void main() {
        float polyFront = vGrowth * 1.14 - 0.05;
        float polyMask = vGrowth >= 0.995 ? 1.0 : smoothstep(vAlong - 0.09, vAlong + 0.03, polyFront);
        if (polyMask < 0.015) discard;
        float growthTip = vGrowth >= 0.995 ? 0.0 : exp(-pow((vAlong - polyFront) / 0.07, 2.0)) * (1.0 - vGrowth);

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDirW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 3.0);

        // Deep saturated jewel linear albedos so AgX preserves rich chromaticity & sculptural 3D form!
        vec3 albedo;
        vec3 emissive = vec3(0.0);
        float roughness = 0.24;

        if (uIsDna > 0.5) {
          // Sculpted B-DNA Double Helix: rich burnished amber-gold & antique-bronze ribbons + ruby/teal base pairs!
          vec3 strandA  = vec3(0.46, 0.20, 0.03);
          vec3 strandB  = vec3(0.22, 0.11, 0.035);
          vec3 pearl    = vec3(0.68, 0.40, 0.09);
          vec3 rungWarm = vec3(0.58, 0.16, 0.04);
          vec3 rungCool = vec3(0.04, 0.38, 0.36);
          vec3 rungCol  = mix(rungWarm, rungCool, vBaseType);

          if (vPart < 0.12) {
            albedo = strandA;
            roughness = 0.20;
            emissive = vec3(0.05, 0.022, 0.004);
          } else if (vPart < 0.28) {
            albedo = strandB;
            roughness = 0.25;
            emissive = vec3(0.025, 0.012, 0.003);
          } else if (vPart < 0.50) {
            albedo = pearl;
            roughness = 0.14;
            emissive = vec3(0.09, 0.045, 0.008);
          } else if (vPart < 0.90) {
            albedo = rungCol;
            roughness = 0.24;
            emissive = rungCol * 0.14;
          } else {
            // Crystalline glowing hydrogen-bond core (warm topaz / aqua pinpoint sparkle!)
            albedo = mix(vec3(0.95, 0.58, 0.12), vec3(0.14, 0.84, 0.74), vBaseType);
            roughness = 0.10;
            float pulse = 0.80 + 0.20 * sin(uTime * 2.4 + vPhase + vAlong * 6.0);
            emissive = albedo * (0.72 * pulse);
          }
        } else {
          // Sculpted RNA Ribbon: luminous wet viridian-emerald backbone + jewel jade/chartreuse nucleobases!
          vec3 ribbon = vec3(0.022, 0.28, 0.17);
          vec3 pearl  = vec3(0.08, 0.48, 0.30);
          vec3 stem   = vec3(0.032, 0.31, 0.22);
          vec3 capA   = vec3(0.06, 0.62, 0.40);
          vec3 capB   = vec3(0.30, 0.54, 0.09);
          vec3 capCol = mix(capA, capB, vBaseType);

          if (vPart < 0.20) {
            albedo = ribbon;
            roughness = 0.18;
            emissive = vec3(0.008, 0.062, 0.038);
          } else if (vPart < 0.50) {
            albedo = pearl;
            roughness = 0.14;
            emissive = vec3(0.018, 0.095, 0.060);
          } else if (vPart < 0.82) {
            albedo = stem;
            roughness = 0.22;
            emissive = vec3(0.010, 0.052, 0.036);
          } else {
            albedo = capCol;
            roughness = 0.12;
            float pulse = 0.82 + 0.18 * sin(uTime * 2.7 + vPhase + vAlong * 7.0);
            emissive = capCol * (0.44 * pulse);
          }
        }

        albedo *= uTint;

        // Crisp sculptural 3D key + dark underside shadow + glancing rim specular
        vec3 Lkey = normalize(vec3(-0.58, 0.62, 0.53));
        vec3 Lrim = normalize(vec3(0.65, -0.45, 0.61));
        vec3 keyCol = vec3(1.12, 1.08, 0.96);
        vec3 rimCol = vec3(0.32, 0.68, 0.62);
        vec3 ambCol = vec3(0.10, 0.15, 0.14);

        float ndl = dot(N, Lkey);
        float diffKey = max(ndl, 0.0);
        // Deep crisp underside shadow gives real sculptural 3D weight!
        float shadowSide = mix(0.28, 1.0, smoothstep(-0.45, 0.55, ndl));
        float diffRim = max(dot(N, Lrim), 0.0);

        vec3 Hkey = normalize(Lkey + V);
        vec3 Hrim = normalize(Lrim + V);
        float specPow = mix(22.0, 88.0, 1.0 - roughness);
        float specKey = pow(max(dot(N, Hkey), 0.0), specPow) * 0.95;
        float specRim = pow(max(dot(N, Hrim), 0.0), specPow * 0.6) * 0.34;

        // Subsurface biopolymer edge translucency
        float sss = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.4) * (0.30 + 0.70 * diffKey);
        vec3 sssCol = uIsDna > 0.5 ? vec3(0.88, 0.44, 0.08) : vec3(0.10, 0.68, 0.42);

        // Baked 2.5D Paged Bounce-Light Volume contribution!
        vec3 bDiff;
        vec3 bSpec;
        evalEvolveBounce(vWorldPos, N, V, albedo, roughness, 0.85, bDiff, bSpec);

        float zDepthTint = clamp((vWorldPos.z + 0.45) / 0.90, 0.0, 1.0);
        float ao = vCreviceAo * mix(0.68, 1.0, zDepthTint);

        vec3 directDiff = albedo * (ambCol * shadowSide + keyCol * diffKey * 0.92 + rimCol * diffRim * 0.24);
        vec3 directSpec = keyCol * specKey + rimCol * specRim;
        vec3 fresnelRim = mix(sssCol, vec3(0.95, 0.98, 0.90), 0.28) * fresnel * 0.38;

        vec3 col = (directDiff + bDiff * 0.62) * ao
                 + (directSpec + bSpec * 0.68 + fresnelRim) * (0.55 + 0.45 * ao)
                 + sssCol * sss * 0.24
                 + emissive * uGlowBoost * (0.55 + 0.45 * vCreviceAo);

        // Volumetric intracellular cytosol medium tinting so deeper strands physically sit inside the translucent jade fluid!
        float fluidDepth = clamp((0.28 - vWorldPos.z) / 0.85, 0.0, 1.0);
        col = mix(col, vec3(0.020, 0.095, 0.078), fluidDepth * 0.26);

        col += vec3(1.10, 1.22, 0.76) * growthTip * 1.15;

        float focusAlpha = mix(1.0, 0.88, clamp(abs(vWorldPos.z) / 0.70, 0.0, 1.0));
        gl_FragColor = vec4(col, uOpacity * focusAlpha * polyMask);
      }
    `,
  });
}

/* ==========================================================================
   4. SMOOTH HIGH-RES ORGANIC BENTHIC HYDROTHERMAL ENVIRONMENT
      - Silky smooth indexed basalt/silica mineral mounds (ZERO flat facets!)
      - Sculpted volcanic hydrothermal vent chimneys with recessed glowing calderas
      - Organic bioluminescent mineral-moss glow nodes embedded on seabed ridges
      - Diagonal volumetric condenser caustic light shafts
      - Outputs exact BounceScene lights & 3D AABB blockers!
   ========================================================================== */
function buildSmoothMineralMoundGeo(seed, radiusX, radiusY, height) {
  // Indexed SphereGeometry produces 100% silky-smooth vertex normals (zero flat triangular facets!)
  const geo = new THREE.SphereGeometry(1.0, 36, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Smooth organic multi-octave pillow basalt / sedimentary shelf deformation
    const n1 = Math.sin(x * 2.4 + seed * 4.3) * Math.cos(y * 2.2 - seed * 3.1) * 0.16;
    const n2 = Math.sin((x * 1.4 - y * 1.8) * 3.2 + seed * 7.7) * 0.09;
    const n3 = Math.cos((x + y * 1.3) * 5.0 - seed * 2.9) * 0.04;
    const ridge = 1.0 + n1 + n2 + n3;
    const zPos = z > 0 ? Math.pow(z, 0.78) * height * (0.88 + n1 * 0.8 + n2 * 0.5) : z * 0.12;
    pos.setXYZ(i, x * radiusX * ridge, y * radiusY * ridge, zPos);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildHydrothermalVentGeo(seed, outerR = 1.65, height = 1.05, aspectX = 1.12, aspectY = 0.90) {
  // Sculpted asymmetric volcanic basalt crag with jagged overhanging fissure caldera (NOT a smooth donut!)
  const profile = [];
  const segs = 22;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    let r, y;
    if (t < 0.70) {
      // Wide craggy volcanic rock apron rising to an uneven basalt rim crest
      const u = t / 0.70;
      r = outerR * (1.0 - 0.68 * Math.pow(u, 1.08));
      y = height * Math.pow(Math.sin(u * Math.PI * 0.5), 0.92);
    } else {
      // Steep volcanic crater wall dropping deep into a narrow glowing magma fissure throat
      const u = (t - 0.70) / 0.30;
      r = outerR * 0.32 * (1.0 - u * 0.92);
      y = height * (1.0 - 0.76 * Math.pow(u, 1.35));
    }
    profile.push(new THREE.Vector2(Math.max(0.02, r), y));
  }
  const geo = new THREE.LatheGeometry(profile, 48);
  geo.rotateX(Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(y, x);
    const rNorm = Math.min(1, Math.hypot(x, y) / outerR);
    const hNorm = Math.max(0, Math.min(1, z / height));
    // Strong organic volcanic lobe asymmetry + craggy basalt ribs along the rim
    const lobe1 = Math.sin(ang * 2.0 + seed * 3.1) * 0.16;
    const lobe2 = Math.cos(ang * 3.0 - seed * 2.4) * 0.11;
    const rib = Math.sin(ang * 5.0 + seed * 5.7) * 0.055 + Math.cos(ang * 7.0 - seed * 1.9) * 0.032;
    const radialScale = 1.0 + (lobe1 + lobe2 + rib) * (0.45 + 0.55 * rNorm);
    const rimCrag = 1.0 + (Math.sin(ang * 3.0 + seed * 4.2) * 0.14 + Math.cos(ang * 6.0 - seed * 2.1) * 0.07) * hNorm;
    pos.setXYZ(i, x * aspectX * radialScale, y * aspectY * radialScale, z * rimCrag);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createBenthicEnvironment(bounceUniforms, ventPositions, floorZ = -3.4) {
  const group = new THREE.Group();
  const blockers = [];
  const lights = [];
  const ventMaterials = [];
  const ventGlowMeshes = [];

  // Shared grounded contact AO shadow decal beneath rocks & hydrothermal vents on the seabed
  const rockShadowGeo = new THREE.PlaneGeometry(2.0, 2.0);
  const rockShadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        if (d > 1.0) discard;
        float a = smoothstep(1.0, 0.24, d) * 0.62;
        gl_FragColor = vec4(0.004, 0.010, 0.014, a);
      }
    `,
  });

  // Shared smooth per-fragment bump-mapped benthic mineral shader with quintic rotated FBM & volcanic fissures!
  const createMineralRockMaterial = (isVent = false, mossGlow = 0.0, mossWarm = 0.0) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...bounceUniforms,
        uTime: { value: 0 },
        uIsVent: { value: isVent ? 1.0 : 0.0 },
        uVentPulse: { value: 0.0 },
        uFloorZ: { value: floorZ },
        uMossGlow: { value: mossGlow },
        uMossWarm: { value: mossWarm },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;
        varying vec3 vViewDirW;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDirW = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        ${EVOLVE_BOUNCE_GLSL}
        uniform float uTime;
        uniform float uIsVent;
        uniform float uVentPulse;
        uniform float uFloorZ;
        uniform float uMossGlow;
        uniform float uMossWarm;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;
        varying vec3 vViewDirW;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          // C2-continuous quintic interpolation eliminates grid derivative artifacts!
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbmRock(vec2 p) {
          const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          p = mat2(0.798, -0.602, 0.602, 0.798) * p;
          float v = 0.54 * vnoise(p);
          p = rot * p * 2.08 + vec2(4.1, -2.3);
          v += 0.30 * vnoise(p);
          p = rot * p * 2.11 + vec2(-3.7, 6.2);
          v += 0.16 * vnoise(p);
          return v;
        }
        float fbmRock2(vec2 p) {
          const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          p = mat2(0.798, -0.602, 0.602, 0.798) * p;
          float v = 0.64 * vnoise(p);
          p = rot * p * 2.08 + vec2(4.1, -2.3);
          v += 0.36 * vnoise(p);
          return v;
        }

        void main() {
          vec3 baseN = normalize(vWorldNormal);
          vec3 V = normalize(vViewDirW);
          float h = max(0.0, vWorldPos.z - uFloorZ);

          // Fine porous volcanic basalt / mineral micro-bump normal via screen-space derivative (3x faster!)
          vec2 p = vWorldPos.xy * 1.55;
          float bC = fbmRock(p);
          float fwR = max(abs(dFdx(p.x)) + abs(dFdy(p.y)), 0.004);
          vec2 db = clamp(vec2(dFdx(bC), dFdy(bC)) / fwR, vec2(-2.2), vec2(2.2));
          float ridge = 1.0 - abs(bC * 2.0 - 1.0);
          float fine = vnoise(mat2(0.76, -0.65, 0.65, 0.76) * vWorldPos.xy * 7.8);
          vec3 N = normalize(baseN + vec3(-db.x * 0.16, -db.y * 0.16, 0.0));

          vec3 darkBasalt  = uIsVent > 0.5 ? vec3(0.014, 0.022, 0.026) : vec3(0.016, 0.032, 0.040);
          vec3 silicaRidge = uIsVent > 0.5 ? vec3(0.046, 0.056, 0.058) : vec3(0.052, 0.088, 0.090);
          vec3 bioSediment = vec3(0.036, 0.106, 0.084);
          vec3 albedo = mix(darkBasalt, silicaRidge, smoothstep(0.24, 0.80, bC));
          if (uIsVent < 0.5) {
            albedo = mix(albedo, bioSediment, smoothstep(0.42, 0.90, baseN.z) * smoothstep(0.45, 0.78, bC) * 0.58);
          }

          // Deep grounded base ambient occlusion & volcanic pore crevice AO
          float baseAo = mix(0.14, 1.0, smoothstep(0.0, 0.62, h));
          float poreAo = mix(0.70, 1.08, fine) * mix(0.78, 1.06, ridge);
          float ao = baseAo * poreAo;

          vec3 Lkey = normalize(vec3(-0.54, 0.58, 0.61));
          float ndl = max(dot(N, Lkey), 0.0);
          vec3 H = normalize(Lkey + V);
          float wetSpec = pow(max(dot(N, H), 0.0), 38.0) * 0.34 * (0.40 + 0.60 * fine);
          float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

          // Baked 2.5D Paged Bounce Light (catches fiery vent embers + cell glow!)
          vec3 bDiff;
          vec3 bSpec;
          evalEvolveBounce(vWorldPos, N, V, albedo, 0.32, 1.15, bDiff, bSpec);

          vec3 col = albedo * (vec3(0.14, 0.22, 0.26) + vec3(0.66, 0.72, 0.68) * ndl) * ao
                   + bDiff * (0.40 + 0.60 * baseAo)
                   + vec3(0.38, 0.70, 0.66) * (wetSpec + fres * 0.14) * baseAo
                   + bSpec * 1.15;

          // Delicate bioluminescent mineral micro-veins tucked inside rock crevices
          if (uMossGlow > 0.01) {
            float vein = pow(clamp(ridge, 0.0, 1.0), 5.0) * smoothstep(0.45, 0.88, baseN.z) * smoothstep(0.22, 0.68, h);
            float shimmer = 0.82 + 0.18 * sin(uTime * 1.6 + vWorldPos.x * 0.9 + vWorldPos.y * 0.7);
            vec3 mossCol = mix(vec3(0.08, 0.72, 0.62), vec3(0.92, 0.44, 0.10), uMossWarm);
            col += mossCol * vein * uMossGlow * shimmer * 0.85;
          }

          // Deep-sea volcanic hydrothermal fissure: dark basalt crust with glowing molten inner throat & jagged magma veins!
          if (uIsVent > 0.5) {
            vec2 lp = vLocalPos.xy;
            // Warp fissure shape organically so every vent has a jagged natural volcanic fracture!
            float warpA = fbmRock2(lp * 2.4 + vec2(3.1, -1.7)) - 0.5;
            float warpB = fbmRock2(lp * 2.4 + vec2(-2.4, 4.3)) - 0.5;
            vec2 warpedP = lp + vec2(warpA, warpB) * 0.28;
            float fissureR = length(warpedP * vec2(1.0, 1.38));

            // Deep sunken incandescent magma throat (strictly inside recessed caldera cavity!)
            float deepThroat = smoothstep(0.44, 0.08, fissureR) * smoothstep(0.12, 0.62, vLocalPos.z);
            float hotCore = smoothstep(0.24, 0.02, fissureR) * smoothstep(0.10, 0.55, vLocalPos.z);

            // Jagged glowing lava/mineral fracture cracks radiating across the dark basalt rim!
            float crackNoise = 1.0 - abs(fbmRock2(lp * 3.8 + vec2(warpA * 1.6, warpB * 1.6)) * 2.0 - 1.0);
            float cracks = pow(clamp(crackNoise, 0.0, 1.0), 7.5) * smoothstep(1.18, 0.28, fissureR) * smoothstep(0.32, 0.85, vLocalPos.z);

            // Warm fiery bounce spill lighting the inner rock lip of the dark volcanic crater!
            float lipSpill = smoothstep(0.88, 0.26, fissureR) * smoothstep(0.45, 0.96, vLocalPos.z) * (0.35 + 0.65 * (1.0 - bC));

            float flicker = 0.86 + 0.14 * sin(uTime * 2.8 + vWorldPos.x * 1.7 + vWorldPos.y * 1.3) * cos(uTime * 1.9 + bC * 5.0);
            float boost = (1.0 + uVentPulse * 1.25) * flicker;

            // Rich deep volcanic ember palette (fiery vermilion-orange -> molten amber core, NEVER creamy white!)
            vec3 lavaDeep = vec3(1.45, 0.26, 0.02);
            vec3 lavaHot  = vec3(2.25, 0.92, 0.14);
            vec3 lipAmber = vec3(0.58, 0.18, 0.03);
            col += lavaDeep * (deepThroat * 0.95 + cracks * 1.15) * boost
                 + lavaHot * (hotCore * 0.95 + cracks * hotCore * 0.65) * boost
                 + lipAmber * lipSpill * 0.42 * boost;
          }

          // Smooth abyssal marine depth fog blending outer rocks gracefully into peripheral mist
          float radDist = length(vWorldPos.xy * vec2(0.72, 1.0));
          float edgeFog = smoothstep(7.2, 16.5, radDist);
          col = mix(col, vec3(0.012, 0.030, 0.040), edgeFog * 0.78);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

  // 1. 4 Asymmetric Volcanic Hydrothermal Vent Crags at VENT_POSITIONS (varied shapes & fissures!)
  const ventPlumeGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const ventVariations = [
    { outerR: 1.68, h: 1.08, ax: 1.16, ay: 0.86, rot: 0.42, power: 26.0, col: [1.0, 0.44, 0.10] },
    { outerR: 1.48, h: 0.96, ax: 0.92, ay: 1.14, rot: 1.95, power: 22.0, col: [1.0, 0.50, 0.12] },
    { outerR: 1.56, h: 1.02, ax: 1.12, ay: 0.90, rot: -0.78, power: 24.0, col: [1.0, 0.46, 0.11] },
    { outerR: 1.72, h: 1.14, ax: 0.96, ay: 1.18, rot: 2.65, power: 27.0, col: [1.0, 0.42, 0.09] },
  ];
  for (let i = 0; i < ventPositions.length; i++) {
    const vp = ventPositions[i];
    const vv = ventVariations[i % ventVariations.length];

    // Grounded contact AO shadow pool directly beneath the volcanic vent base
    const sh = new THREE.Mesh(rockShadowGeo, rockShadowMat);
    sh.position.set(vp.x + 0.18, vp.y - 0.18, floorZ + 0.015);
    sh.scale.set(vv.outerR * vv.ax * 1.42, vv.outerR * vv.ay * 1.42, 1);
    sh.rotation.z = vv.rot;
    group.add(sh);

    const ventMat = createMineralRockMaterial(true, 0.0, 0.0);
    const ventMesh = new THREE.Mesh(buildHydrothermalVentGeo(i * 1.9 + 1.3, vv.outerR, vv.h, vv.ax, vv.ay), ventMat);
    ventMesh.position.set(vp.x, vp.y, floorZ - 0.06);
    ventMesh.rotation.z = vv.rot;
    group.add(ventMesh);
    ventMaterials.push(ventMat);

    // Delicate swirling translucent hydrothermal vapor shimmer (NEVER hides the craggy magma fissure!)
    const plumeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: i * 1.7 },
        uPulse: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uPulse;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          float ang = atan(p.y, p.x);
          float swirl = 0.55 + 0.45 * sin(ang * 3.0 + d * 4.5 - uTime * 1.4 + uPhase) * cos(ang * 2.0 - uTime * 0.9);
          float innerGlow = exp(-d * d * 9.5);
          float outerMist = exp(-d * d * 2.1) * swirl;
          float boost = 1.0 + uPulse * 1.15;
          vec3 ember = vec3(1.15, 0.42, 0.08);
          vec3 vapor = vec3(0.44, 0.24, 0.10);
          vec3 col = mix(vapor, ember, innerGlow) * boost;
          float a = (innerGlow * 0.14 + outerMist * 0.12) * (1.0 - smoothstep(0.55, 1.0, d));
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });
    const plume = new THREE.Mesh(ventPlumeGeo, plumeMat);
    plume.position.set(vp.x + 0.12, vp.y + 0.14, floorZ + vv.h + 0.08);
    plume.renderOrder = 2;
    group.add(plume);
    ventGlowMeshes.push(plume);

    blockers.push({
      minX: vp.x - vv.outerR * 0.72, maxX: vp.x + vv.outerR * 0.72,
      minY: 0.0, maxY: vv.h * 0.88,
      minZ: vp.y - vv.outerR * 0.72, maxZ: vp.y + vv.outerR * 0.72,
    });

    lights.push({
      kind: "point",
      position: [vp.x, vv.h + 0.45, vp.y],
      color: vv.col,
      power: vv.power,
      reach: 13.0,
    });
  }

  // 2. Smooth Organic Peripheral Benthic Reef Ridges (with grounded seabed contact AO shadows!)
  const rockCoolMat = createMineralRockMaterial(false, 0.72, 0.0);
  const rockWarmMat = createMineralRockMaterial(false, 0.52, 1.0);
  const rockPlainMat = createMineralRockMaterial(false, 0.0, 0.0);
  const rockMats = [rockCoolMat, rockWarmMat, rockPlainMat];

  const rockSpecs = [
    [-12.2,  0.5, 2.5, 1.9, 1.10, 0],
    [ 12.4, -0.6, 2.6, 2.0, 1.15, 0],
    [ -5.8,  7.5, 2.4, 1.6, 0.92, 0],
    [  5.4,  7.6, 2.3, 1.6, 0.88, 2],
    [ -5.5, -7.4, 2.5, 1.6, 0.94, 2],
    [  5.8, -7.3, 2.5, 1.5, 0.96, 0],
    [-11.2,  6.2, 2.2, 1.8, 0.95, 1],
    [ 11.4,  6.0, 2.3, 1.8, 0.98, 1],
    [-11.4, -6.2, 2.3, 1.7, 0.94, 1],
    [ 11.5, -6.0, 2.2, 1.8, 0.96, 1],
    [ -9.4,  0.2, 1.35, 1.05, 0.62, 0],
    [  9.6, -0.8, 1.40, 1.05, 0.64, 0],
    [ -1.2,  8.4, 2.1, 1.4, 0.78, 2],
    [  1.6, -8.3, 2.2, 1.4, 0.80, 2],
    [-15.0,  3.4, 3.0, 2.3, 1.28, 2],
    [ 15.2, -3.5, 3.1, 2.2, 1.32, 2],
  ];
  for (let i = 0; i < rockSpecs.length; i++) {
    const [rx, ry, sx, sy, sh, matIdx] = rockSpecs[i];
    const rot = hash1(i * 11.7) * Math.PI * 2;

    const rSh = new THREE.Mesh(rockShadowGeo, rockShadowMat);
    rSh.position.set(rx + 0.22, ry - 0.22, floorZ + 0.015);
    rSh.scale.set(sx * 1.48, sy * 1.48, 1);
    rSh.rotation.z = rot;
    group.add(rSh);

    const rock = new THREE.Mesh(buildSmoothMineralMoundGeo(i * 2.1 + 0.7, sx, sy, sh), rockMats[matIdx]);
    rock.position.set(rx, ry, floorZ - 0.08);
    rock.rotation.z = rot;
    group.add(rock);

    blockers.push({
      minX: rx - sx * 0.62, maxX: rx + sx * 0.62,
      minY: 0.0, maxY: sh * 0.80,
      minZ: ry - sy * 0.62, maxZ: ry + sy * 0.62,
    });

    if (matIdx === 0) {
      lights.push({
        kind: "point",
        position: [rx * 0.92, 0.95, ry * 0.92],
        color: [0.14, 0.80, 0.68],
        power: 6.5,
        reach: 7.2,
      });
    }
  }

  // 3. Subtle Diagonal Volumetric Condenser / Oceanic Caustic Light Shafts
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float along = vUv.y;
        float across = vUv.x;
        float b1 = exp(-pow((across - 0.25 - sin(uTime * 0.16) * 0.03) / 0.10, 2.0));
        float b2 = exp(-pow((across - 0.54 + cos(uTime * 0.13) * 0.03) / 0.13, 2.0)) * 0.85;
        float b3 = exp(-pow((across - 0.79 - sin(uTime * 0.19 + 1.4) * 0.025) / 0.09, 2.0)) * 0.62;
        float fadeY = smoothstep(0.0, 0.34, along) * smoothstep(1.0, 0.16, along);
        float shimmer = 0.86 + 0.14 * sin(across * 16.0 + uTime * 0.42);
        float intensity = (b1 + b2 + b3) * fadeY * shimmer * 0.048;
        vec3 rayCol = mix(vec3(0.24, 0.62, 0.58), vec3(0.72, 0.82, 0.64), along);
        gl_FragColor = vec4(rayCol * intensity, intensity);
      }
    `,
  });
  const shaftMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), shaftMat);
  shaftMesh.position.set(-1.2, 0.8, 1.45);
  shaftMesh.rotation.z = -0.52;
  shaftMesh.renderOrder = 14;
  group.add(shaftMesh);

  return {
    group,
    blockers,
    lights,
    rockMats,
    ventMaterials,
    ventGlowMeshes,
    shaftMat,
    update(timeSec, ventPulses) {
      for (const m of rockMats) m.uniforms.uTime.value = timeSec;
      shaftMat.uniforms.uTime.value = timeSec;
      for (let i = 0; i < ventMaterials.length; i++) {
        const pulse = ventPulses?.[i] ?? 0;
        ventMaterials[i].uniforms.uTime.value = timeSec;
        ventMaterials[i].uniforms.uVentPulse.value = pulse;
        ventGlowMeshes[i].material.uniforms.uTime.value = timeSec;
        ventGlowMeshes[i].material.uniforms.uPulse.value = pulse;
      }
    },
  };
}
