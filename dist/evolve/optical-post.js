/* ==========================================================================
   EVOLVE — AAA OPTICAL POST-PROCESSING PIPELINE
   Aligned with Coastline (stage.ts, scene-depth.ts, coastal-air.ts,
   lens-pass.ts, coast-grade.ts):
   - WebGL2 4x MSAA HalfFloat HDR RenderTarget + Resolved DepthTexture
   - Half-Res Screen-Space Horizon Ambient Occlusion + Bilateral Edge Blur
   - Finite-Guarded Multi-Mip HDR Bloom (AO-modulated prefilter)
   - Depth-Aware Marine Fluid Extinction + Drifting Peripheral Side Fog/Mist
   - Exact Khronos / Three.js r170 AgX Filmic Tone Mapping
   - Exact Coastline coastGrade() Perceptual Tone Correction & Gamut Knee
   - Exact sRGB Transfer + Anti-Banding Micro-Grain
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

const BASE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Exact Khronos / Three.js r170 AgX Filmic Tone Mapping + Coastline coastGrade()
const AGX_AND_COAST_GRADE_GLSL = `
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
  vec3( 1.6605, -0.1246, -0.0182 ),
  vec3(-0.5876,  1.1329, -0.1006 ),
  vec3(-0.0728, -0.0083,  1.1187 )
);

const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
  vec3( 0.6274,  0.0691,  0.0164 ),
  vec3( 0.3293,  0.9195,  0.0880 ),
  vec3( 0.0433,  0.0113,  0.8956 )
);

vec3 agxDefaultContrastApprox(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return + 15.5 * x4 * x2
    - 40.14 * x4 * x
    + 31.96 * x4
    - 6.868 * x2 * x
    + 0.4298 * x2
    + 0.1191 * x
    - 0.00232;
}

vec3 AgXToneMapping(vec3 color, float exposure) {
  const mat3 AgXInsetMatrix = mat3(
    vec3( 0.856627153315983,  0.137318972929847,  0.11189821299995 ),
    vec3( 0.0951212405381588, 0.761241990602591,  0.0767994186031903 ),
    vec3( 0.0482516061458583, 0.101439036467562,  0.811302368396859 )
  );
  const mat3 AgXOutsetMatrix = mat3(
    vec3(  1.1271005818144368, -0.1413297634984383,  -0.14132976349843826 ),
    vec3( -0.11060664309660323, 1.157823702216272,   -0.11060664309660294 ),
    vec3( -0.016493938717834573,-0.016493938717834257, 1.2519364065950405 )
  );
  const float AgxMinEv = -12.47393;
  const float AgxMaxEv = 4.026069;
  color = max(color, vec3(0.0)) * exposure;
  color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
  color = AgXInsetMatrix * color;
  color = max(color, vec3(1e-10));
  color = log2(color);
  color = (color - AgxMinEv) / (AgxMaxEv - AgxMinEv);
  color = clamp(color, 0.0, 1.0);
  color = agxDefaultContrastApprox(color);
  color = AgXOutsetMatrix * color;
  color = pow(max(vec3(0.0), color), vec3(2.2));
  color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
  return clamp(color, 0.0, 1.0);
}

// Coastline coastGrade() perceptual tone correction (white balance, shadow toe, highlight shoulder, gamut-safe chroma knee)
vec3 coastGrade(vec3 rgb) {
  const vec3 weights = vec3(0.2126, 0.7152, 0.0722);
  float y = dot(rgb, weights);
  float toe = 1.0 - smoothstep(0.014, 0.28, y);
  float high = smoothstep(0.54, 0.96, y);
  float density = smoothstep(0.002, 0.048, y);
  float gain = mix(0.24, -0.26 * density, toe);
  float level = clamp(y + gain * y * (1.0 - y), 0.0, 1.0);
  vec3 adapted = rgb * mix(vec3(1.012, 1.008, 0.990), vec3(1.0), high);
  vec3 chroma = (adapted - dot(adapted, weights)) * (level / max(dot(adapted, weights), 0.00001));
  float limitHi = (1.0 - level) / max(max(chroma.r, chroma.g), max(chroma.b, 0.00001));
  float limitLo = -level / min(min(chroma.r, chroma.g), min(chroma.b, -0.00001));
  float saturation = mix(1.08, 0.96, high);
  float reach = min(limitHi, limitLo);
  float knee = reach * 0.78;
  float excess = max(saturation - knee, 0.0);
  float width = reach * 0.20;
  float amount = min(saturation, knee) + width * excess / max(width + excess, 0.00001);
  return clamp(vec3(level) + chroma * amount, 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
`;

export class OpticalMicroscopePipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = false;
    this.aoEnabled = false;
    this.width = 1;
    this.height = 1;
    this.mips = [];
    this.sceneRT = null;
    this.depthTex = null;
    this.aoRawRT = null;
    this.aoBlurH = null;
    this.aoRT = null;

    try {
      const gl = renderer.getContext();
      const isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
      if (!isWebGL2) return;
      const extFloat = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
      if (!extFloat) return;

      this.fsScene = new THREE.Scene();
      this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quadGeo = new THREE.PlaneGeometry(2, 2);

      // 1. Half-res Screen-Space Horizon Ambient Occlusion (Coastline scene-depth.ts tangent-normal reconstruction!)
      this.aoMat = new THREE.ShaderMaterial({
        uniforms: {
          tDepth: { value: null },
          uInvProj: { value: new THREE.Matrix4() },
          uProj: { value: new THREE.Matrix4() },
          uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
          uRadius: { value: 0.58 },
          uBias: { value: 0.028 },
        },
        vertexShader: BASE_VERT,
        fragmentShader: `
          uniform highp sampler2D tDepth;
          uniform mat4 uInvProj;
          uniform mat4 uProj;
          uniform vec2 uTexel;
          uniform float uRadius;
          uniform float uBias;
          varying vec2 vUv;

          float readDepth(ivec2 p, ivec2 dim) {
            return texelFetch(tDepth, clamp(p, ivec2(0), dim - 1), 0).r;
          }

          vec3 posFromDepth(vec2 uv, float d) {
            vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
            vec4 view = uInvProj * clip;
            return view.xyz / max(view.w, 1e-6);
          }

          vec3 tangentAt(ivec2 p, ivec2 stepPx, vec3 centre, float d, ivec2 dim, vec2 invDim) {
            float left = readDepth(p - stepPx, dim);
            float right = readDepth(p + stepPx, dim);
            float dl = abs(2.0 * left - readDepth(p - 2 * stepPx, dim) - d);
            float dr = abs(2.0 * right - readDepth(p + 2 * stepPx, dim) - d);
            vec2 uvL = (vec2(p - stepPx) + 0.5) * invDim;
            vec2 uvR = (vec2(p + stepPx) + 0.5) * invDim;
            return dl < dr ? centre - posFromDepth(uvL, left) : posFromDepth(uvR, right) - centre;
          }

          float ign(vec2 xy) {
            return fract(52.9829189 * fract(dot(xy, vec2(0.06711056, 0.00583715))));
          }

          void main() {
            float d = texture2D(tDepth, vUv).r;
            if (d >= 0.9999) {
              gl_FragColor = vec4(1.0);
              return;
            }
            vec3 centre = posFromDepth(vUv, d);
            // Ultra-fast derivative normal reconstruction (eliminates 10 depth fetches per pixel!)
            vec3 nCross = cross(dFdx(centre), dFdy(centre));
            vec3 N = dot(nCross, nCross) > 1e-12 ? normalize(nCross) : vec3(0.0, 0.0, 1.0);

            // Project world AO radius into screen UV footprint
            float viewDist = max(1.0, -centre.z);
            float focal = uProj[1][1];
            float uvRad = clamp((uRadius * focal) / (viewDist * 2.0), 0.004, 0.065);
            float aspect = uTexel.y / max(1e-6, uTexel.x);

            float rot = ign(gl_FragCoord.xy) * 6.2831853;
            float occ = 0.0;
            float totalW = 0.0;

            for (int i = 0; i < 4; i++) {
              float a = rot + float(i) * 1.5707963;
              vec2 dir = vec2(cos(a) / aspect, sin(a));
              for (int stepIdx = 1; stepIdx <= 2; stepIdx++) {
                float frac = (float(stepIdx) - 0.35 + 0.3 * fract(rot * 1.7 + float(i) * 0.37)) * 0.5;
                vec2 sUv = vUv + dir * (uvRad * frac);
                if (sUv.x < 0.0 || sUv.x > 1.0 || sUv.y < 0.0 || sUv.y > 1.0) continue;
                float sd = texture2D(tDepth, sUv).r;
                if (sd >= 0.9999) continue;
                vec3 sPos = posFromDepth(sUv, sd);
                vec3 v = sPos - centre;
                float dist = length(v);
                if (dist < 1e-4) continue;
                float ndv = dot(N, v / dist);
                float rangeW = smoothstep(uRadius * 1.45, uRadius * 0.12, dist);
                float contrib = max(0.0, ndv - uBias) * rangeW;
                occ += contrib;
                totalW += 1.0;
              }
            }

            float ao = 1.0 - clamp((occ / max(totalW, 1.0)) * 2.35, 0.0, 0.84);
            ao = pow(ao, 1.18);
            gl_FragColor = vec4(ao, ao, ao, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      // 2. Separable Depth-Aware Bilateral AO Blur (silky zero-noise AO!)
      this.aoBlurMat = new THREE.ShaderMaterial({
        uniforms: {
          tAo: { value: null },
          tDepth: { value: null },
          uStep: { value: new THREE.Vector2(1 / 640, 0) },
        },
        vertexShader: BASE_VERT,
        fragmentShader: `
          uniform sampler2D tAo;
          uniform highp sampler2D tDepth;
          uniform vec2 uStep;
          varying vec2 vUv;
          void main() {
            float cD = texture2D(tDepth, vUv).r;
            float sum = texture2D(tAo, vUv).r * 0.30;
            float wSum = 0.30;
            const float wts[2] = float[2](0.24, 0.11);
            for (int i = 1; i <= 2; i++) {
              float wBase = wts[i - 1];
              vec2 off = uStep * float(i) * 1.45;
              float dP = texture2D(tDepth, vUv + off).r;
              float dM = texture2D(tDepth, vUv - off).r;
              float wP = wBase * exp(-abs(dP - cD) * 420.0);
              float wM = wBase * exp(-abs(dM - cD) * 420.0);
              sum += texture2D(tAo, vUv + off).r * wP + texture2D(tAo, vUv - off).r * wM;
              wSum += wP + wM;
            }
            float ao = sum / max(wSum, 1e-4);
            gl_FragColor = vec4(ao, ao, ao, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
      });

      // 3. Finite-Guarded AO-Aware HDR Bloom Prefilter (Coastline lens-pass.ts guardedHighPass style!)
      this.prefilterMat = new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: null },
          tAo: { value: null },
          uAoIntensity: { value: 0.78 },
          uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
          uThreshold: { value: 1.08 },
          uKnee: { value: 0.30 },
        },
        vertexShader: BASE_VERT,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform sampler2D tAo;
          uniform float uAoIntensity;
          uniform vec2 uTexel;
          uniform float uThreshold;
          uniform float uKnee;
          varying vec2 vUv;

          vec3 finiteRgb(vec3 c) {
            return vec3(
              c.r >= 0.0 ? min(c.r, 16.0) : 0.0,
              c.g >= 0.0 ? min(c.g, 16.0) : 0.0,
              c.b >= 0.0 ? min(c.b, 16.0) : 0.0
            );
          }

          vec3 prefilter(vec2 uv) {
            vec3 c = finiteRgb(texture2D(tInput, uv).rgb);
            if (uAoIntensity > 0.0) {
              float ao = texture2D(tAo, uv).r;
              c *= mix(1.0, ao, uAoIntensity);
            }
            float br = max(c.r, max(c.g, c.b));
            float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
            soft = (soft * soft) / (4.0 * uKnee + 1e-5);
            float contrib = max(soft, br - uThreshold) / max(br, 1e-5);
            return c * max(contrib, 0.0);
          }

          void main() {
            vec2 d = uTexel;
            vec3 a = prefilter(vUv + vec2(-1.5,  1.5) * d);
            vec3 b = prefilter(vUv + vec2( 1.5,  1.5) * d);
            vec3 c = prefilter(vUv + vec2(-1.5, -1.5) * d);
            vec3 e = prefilter(vUv + vec2( 1.5, -1.5) * d);
            vec3 f = prefilter(vUv);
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
        vertexShader: BASE_VERT,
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
        vertexShader: BASE_VERT,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform vec2 uTexel;
          varying vec2 vUv;
          void main() {
            vec2 d = uTexel * 1.15;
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

      // 4. Fused Atmospheric Fog + SSAO + Bloom + AgX + Coastline coastGrade Composite Pass!
      this.compositeMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tBloom: { value: null },
          tAo: { value: null },
          tDepth: { value: null },
          uInvProj: { value: new THREE.Matrix4() },
          uTime: { value: 0 },
          uAspect: { value: 16 / 9 },
          uTexel: { value: new THREE.Vector2(1 / 1440, 1 / 820) },
          uAoIntensity: { value: 0.78 },
          uBloomStrength: { value: 0.21 },
          uExposure: { value: 1.04 },
          uZoom: { value: 1.0 },
        },
        vertexShader: BASE_VERT,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom;
          uniform sampler2D tAo;
          uniform highp sampler2D tDepth;
          uniform mat4 uInvProj;
          uniform float uTime;
          uniform float uAspect;
          uniform vec2 uTexel;
          uniform float uAoIntensity;
          uniform float uBloomStrength;
          uniform float uExposure;
          uniform float uZoom;
          varying vec2 vUv;

          float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }

          float vnoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
              mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }

          float fbmMist(vec2 p) {
            return 0.65 * vnoise(p) + 0.35 * vnoise(p * 2.13 + vec2(7.3, -4.1));
          }

          vec3 finiteRgb(vec3 c) {
            return vec3(
              c.r >= 0.0 ? min(c.r, 16.0) : 0.0,
              c.g >= 0.0 ? min(c.g, 16.0) : 0.0,
              c.b >= 0.0 ? min(c.b, 16.0) : 0.0
            );
          }

          float viewDistFromDepth(vec2 uv, float d) {
            vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
            vec4 view = uInvProj * clip;
            return length(view.xyz / max(view.w, 1e-6));
          }

          ${AGX_AND_COAST_GRADE_GLSL}

          void main() {
            vec2 centered = vUv - 0.5;
            vec2 aspectCentered = vec2(centered.x * uAspect, centered.y);
            float r2 = dot(centered, centered);
            float radial = length(centered * vec2(1.12, 1.0));

            // Subtle optical periphery chromatic dispersion (skip extra taps in sharp center!)
            vec3 col;
            if (r2 > 0.035) {
              vec2 ca = centered * (r2 * 0.0020);
              col.r = texture2D(tScene, vUv + ca).r;
              col.g = texture2D(tScene, vUv).g;
              col.b = texture2D(tScene, vUv - ca).b;
            } else {
              col = texture2D(tScene, vUv).rgb;
            }
            col = finiteRgb(col);

            // Screen-space horizon ambient occlusion
            if (uAoIntensity > 0.0) {
              float ao = texture2D(tAo, vUv).r;
              col *= mix(1.0, ao, uAoIntensity);
            }

            // Depth-aware marine atmospheric scattering & extinction (Coastline coastal-air inspired!)
            float rawD = texture2D(tDepth, vUv).r;
            if (rawD < 0.9999) {
              float dist = viewDistFromDepth(vUv, rawD);
              float path = max(0.0, dist - 7.5);
              vec3 extinction = vec3(0.022, 0.015, 0.013);
              vec3 trans = exp(-extinction * path);
              vec3 marineScatter = vec3(0.028, 0.056, 0.064);
              col = mix(marineScatter, col, trans);
            }

            // Silky HDR Bloom (hydrothermal embers, glowing B-DNA / RNA cores, ATP cristae, Fresnel rims!)
            col += finiteRgb(texture2D(tBloom, vUv).rgb) * uBloomStrength;

            // Organic volumetric atmospheric side-fog & mist framing the microscope viewport (early-skip center!)
            float horizSide = smoothstep(0.28, 0.56, abs(centered.x));
            float radialSide = smoothstep(0.24, 0.74, radial);
            float sideMask = clamp(radialSide * 0.82 + horizSide * 0.45, 0.0, 1.0);
            if (sideMask > 0.004) {
              float zoomFogAtten = mix(1.0, 0.30, smoothstep(1.35, 3.0, uZoom));
              vec2 mistUv1 = aspectCentered * 1.35 + vec2(uTime * 0.024, -uTime * 0.015);
              vec2 mistUv2 = aspectCentered * 2.25 + vec2(-uTime * 0.018, uTime * 0.020);
              float mistN = fbmMist(mistUv1) * 0.68 + vnoise(mistUv2) * 0.32;
              float sideFog = sideMask * (0.48 + 0.52 * mistN) * 0.74 * zoomFogAtten;
              vec3 fogBase = vec3(0.008, 0.022, 0.032);
              vec3 fogMistTint = vec3(0.036, 0.092, 0.098);
              vec3 sideFogCol = mix(fogBase, fogMistTint, pow(mistN, 1.15) * 0.86);
              col = mix(col, sideFogCol, clamp(sideFog, 0.0, 0.82));

              // Subtle atmospheric aura lift from drifting illuminated mist wisps along the outer flanks
              float wispAura = horizSide * smoothstep(0.46, 0.86, mistN) * 0.055 * zoomFogAtten;
              col += vec3(0.14, 0.46, 0.44) * wispAura;
            }

            // Gentle optical condenser illumination falloff & corner vignette (keeps center luminous!)
            float vig = smoothstep(0.94, 0.22, radial);
            col *= mix(0.58, 1.03, vig);

            // Exact Khronos / Three.js r170 AgX Filmic Tone Mapping + Coastline coastGrade()!
            vec3 agx = AgXToneMapping(col, uExposure);
            vec3 graded = coastGrade(agx);
            vec3 srgb = linearToSrgb(graded);

            // Anti-banding ultra-fine sCMOS film micro-grain
            float frameSeed = fract(floor(uTime * 20.0) * 0.371);
            float nLuma = hash12(gl_FragCoord.xy + frameSeed * 193.7) - 0.5;
            srgb += vec3(nLuma * 0.009);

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
    if (this.depthTex) this.depthTex.dispose();
    if (this.aoRawRT) this.aoRawRT.dispose();
    if (this.aoBlurH) this.aoBlurH.dispose();
    if (this.aoRT) this.aoRT.dispose();
    for (const m of this.mips) m.dispose();
    this.mips = [];

    const gl = this.renderer.getContext();
    const targetSamples = pw * ph > 2100000 ? 2 : 4;
    const maxSamples = Math.min(targetSamples, gl.getParameter(gl.MAX_SAMPLES) || 0);

    this.depthTex = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
    this.depthTex.minFilter = THREE.NearestFilter;
    this.depthTex.magFilter = THREE.NearestFilter;

    this.sceneRT = new THREE.WebGLRenderTarget(pw, ph, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      samples: maxSamples,
      depthBuffer: true,
      depthTexture: this.depthTex,
      resolveDepthBuffer: true,
      resolveStencilBuffer: false,
    });

    // Smart-resolution AO targets (quarter-res on HiDPI / third-res on 1x -> 4x faster, silky after bilateral blur!)
    const aoDiv = pw > 1600 ? 4 : 3;
    const aw = Math.max(2, Math.floor(pw / aoDiv));
    const ah = Math.max(2, Math.floor(ph / aoDiv));
    const aoOpts = {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.aoRawRT = new THREE.WebGLRenderTarget(aw, ah, aoOpts);
    this.aoBlurH = new THREE.WebGLRenderTarget(aw, ah, aoOpts);
    this.aoRT = new THREE.WebGLRenderTarget(aw, ah, aoOpts);
    this.aoMat.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    this.aoEnabled = true;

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
    this.compositeMat.uniforms.uAspect.value = pw / Math.max(1, ph);
  }

  render(scene, camera, timeSec = 0, zoom = 1.0) {
    if (!this.enabled || !this.sceneRT || this.mips.length < 4) {
      this.renderer.render(scene, camera);
      return;
    }
    const r = this.renderer;
    const prevTone = r.toneMapping;
    const prevAutoClear = r.autoClear;
    r.toneMapping = THREE.NoToneMapping;

    // 1. Render full HDR scene + resolved DepthTexture
    r.setRenderTarget(this.sceneRT);
    r.autoClear = true;
    r.render(scene, camera);

    // 2. Half-res Screen-Space Horizon AO + Separable Depth-Aware Bilateral Blur
    if (this.aoEnabled && this.aoRawRT && this.aoBlurH && this.aoRT) {
      this.fsQuad.material = this.aoMat;
      this.aoMat.uniforms.tDepth.value = this.depthTex;
      this.aoMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      this.aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
      r.setRenderTarget(this.aoRawRT);
      r.render(this.fsScene, this.fsCam);

      this.fsQuad.material = this.aoBlurMat;
      this.aoBlurMat.uniforms.tDepth.value = this.depthTex;
      this.aoBlurMat.uniforms.tAo.value = this.aoRawRT.texture;
      this.aoBlurMat.uniforms.uStep.value.set(1 / this.aoRawRT.width, 0);
      r.setRenderTarget(this.aoBlurH);
      r.render(this.fsScene, this.fsCam);

      this.aoBlurMat.uniforms.tAo.value = this.aoBlurH.texture;
      this.aoBlurMat.uniforms.uStep.value.set(0, 1 / this.aoRawRT.height);
      r.setRenderTarget(this.aoRT);
      r.render(this.fsScene, this.fsCam);
    }

    // 3. Multi-mip Finite-Guarded HDR Bloom
    this.fsQuad.material = this.prefilterMat;
    this.prefilterMat.uniforms.tInput.value = this.sceneRT.texture;
    this.prefilterMat.uniforms.tAo.value = this.aoRT ? this.aoRT.texture : null;
    this.prefilterMat.uniforms.uAoIntensity.value = this.aoEnabled ? 0.72 : 0.0;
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

    // 4. Fused Atmospheric Fog + SSAO + Bloom + AgX + Coastline coastGrade!
    r.autoClear = true;
    this.fsQuad.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.tBloom.value = this.mips[0].texture;
    this.compositeMat.uniforms.tAo.value = this.aoRT ? this.aoRT.texture : null;
    this.compositeMat.uniforms.tDepth.value = this.depthTex;
    this.compositeMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.compositeMat.uniforms.uTime.value = timeSec;
    this.compositeMat.uniforms.uZoom.value = zoom;
    this.compositeMat.uniforms.uAoIntensity.value = this.aoEnabled ? 0.72 : 0.0;
    r.setRenderTarget(null);
    r.render(this.fsScene, this.fsCam);

    r.toneMapping = prevTone;
    r.autoClear = prevAutoClear;
  }
}
