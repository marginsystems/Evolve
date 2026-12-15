/* ==========================================================================
   EVOLVE — BAKED 2.5D PAGED BOUNCE-LIGHT VOLUME ENGINE
   Synced from marginsystems/bounce-light (Coastline & The Lost Storm pipeline):
   - 3D AABB blocker occlusion grid (segmentVisible, raycastBlocker, isInsideBlocker)
   - Automatic secondary floor/wall bounce patch emitter synthesis
   - Deterministic, time-sliced (<= 7 ms) 4-layer 2.5D paged irradiance +
     dominant-direction probe volume baker with perceptual sqrt HDR encoding
   - WebGL2 Data3DTexture GPU upload + page table + smooth arrival controller
   - Both MeshStandardMaterial patching and custom ShaderMaterial GLSL sampling
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

export const BOUNCE_DEFAULTS = Object.freeze({
  sliceMs: 7,
  pageMetres: 4.0,
  innerCells: 10,
  dirInnerCells: 5,
  maxMemoryBytes: 4 * 1024 * 1024,
  heights: Object.freeze([0.35, 1.55, 3.25, 4.85]),
  topFade: Object.freeze([5.4, 8.8]),
  maxIrradiance: 10.0,
  softening: 1.35,
  pageThreshold: 0.004,
  multiVisDist: 8.0,
  emitterCell: 12.0,
  lineSamples: 3,
  rectSamplesU: 2,
  rectSamplesV: 2,
  ambientFloor: 0.16,
  bounceWrap: 0.54,
  lumaWeights: Object.freeze([0.2126, 0.7152, 0.0722]),
});

export const BOUNCE_OCCLUSION = Object.freeze({
  blockCell: 8,
  blockInset: 0.03,
  rayMargin: 0.002,
  epsilon: 1e-8,
  stride: 6,
  hashOffset: 32768,
  hashStride: 65536,
});

export const BOUNCE_PATCHES = Object.freeze({
  floorOutsets: Object.freeze([1.4, 3.4]),
  floorLift: 0.10,
  floorArea: 6.5,
  floorAlbedo: 0.40,
  wallOutset: 0.16,
  wallBackOffset: 0.24,
  wallDrop: 0.65,
  wallArea: 4.2,
  wallAlbedo: 0.44,
  oppositeReach: 14.0,
  oppositeMinDist: 1.2,
  oppositeArea: 7.5,
  pointWallReach: 7.5,
  pointWallMinDist: 0.35,
  pointFloorArea: 5.5,
  pointWallArea: 3.4,
  bounceReach: 11.0,
  softening: 1.35,
  minFloorGap: 0.15,
  minWallHeight: 0.25,
  wallTopMargin: 0.25,
  minIncidentDist: 0.35,
  upDotCutoff: 0.7,
  verticalLineThreshold: 0.7,
  verticalWallAreaScale: 0.65,
  rectWallLift: 0.4,
});

export const BOUNCE_PACK = Object.freeze({
  minInnerCells: 4,
  minDirInnerCells: 2,
  innerStepDown: 2,
  pagePresentByte: 255,
  dirNeutralByte: 128,
  dirByteScale: 127,
  groundTexelBytes: 2,
  maxPageTableDim: 1024,
  maxAtlasDim: 255,
});

export const BOUNCE_BAKE = Object.freeze({
  defaultBackCutoff: -0.55,
  floorBackCutoff: 0.02,
  wallBackCutoff: 0.01,
  minDistance: 1e-5,
  boundsEpsilon: 1e-6,
});

export const BOUNCE_ARRIVAL = Object.freeze({
  seconds: 0.6,
});

export const BOUNCE_SHADER = Object.freeze({
  sampleOffset: 0.22,
  groundSampleOffset: 0.14,
  diffuseGain: 1.85,
  ambientFloor: 0.16,
  bounceWrap: 0.54,
  specularGain: 0.72,
  wetSpecularBoost: 1.55,
  clearcoatGain: 0.82,
  wetRoadSheen: 0.62,
  specPowerMin: 5.0,
  specPowerMax: 28.0,
  specIsoFloor: 0.25,
  coatPowerMin: 6.0,
  coatPowerMax: 32.0,
  coatIsoFloor: 0.22,
  fresnelBase: 0.06,
  fresnelScale: 0.94,
  fresnelPower: 4.0,
  specTintMix: 0.35,
  wetUpLow: 0.55,
  wetUpHigh: 0.92,
  minStrength: 0.001,
  minTopAtten: 0.0001,
  minDirLen: 0.001,
  layerCount: 4,
});

export const BOUNCE_THREE = Object.freeze({
  programKey: "bounce-light",
  vertexCommon: "#include <common>",
  vertexProject: "#include <project_vertex>",
  fragmentCommon: "#include <common>",
  fragmentTotalDiffuse: "vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;",
  dirNeutralByte: 128,
});

/* ---------- Occlusion Grid ---------- */

export function cellHash(x, z) {
  return (x + BOUNCE_OCCLUSION.hashOffset) * BOUNCE_OCCLUSION.hashStride + (z + BOUNCE_OCCLUSION.hashOffset);
}

export function buildBlockerGrid(blockers) {
  const lists = new Map();
  const size = BOUNCE_OCCLUSION.blockCell;
  for (const box of blockers) {
    if (box.maxX <= box.minX || box.maxY <= box.minY || box.maxZ <= box.minZ) continue;
    const x0 = Math.floor(box.minX / size);
    const x1 = Math.floor(box.maxX / size);
    const z0 = Math.floor(box.minZ / size);
    const z1 = Math.floor(box.maxZ / size);
    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const key = cellHash(x, z);
        const list = lists.get(key);
        if (list !== undefined) list.push(box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ);
        else lists.set(key, [box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ]);
      }
    }
  }
  const packed = new Map();
  for (const [key, values] of lists) packed.set(key, Float32Array.from(values));
  return packed;
}

export function isInsideBlocker(grid, x, y, z) {
  const arr = grid.get(cellHash(Math.floor(x / BOUNCE_OCCLUSION.blockCell), Math.floor(z / BOUNCE_OCCLUSION.blockCell)));
  if (arr === undefined) return false;
  const inset = BOUNCE_OCCLUSION.blockInset;
  for (let i = 0; i < arr.length; i += BOUNCE_OCCLUSION.stride) {
    const minX = arr[i];
    const maxX = arr[i + 1];
    const minY = arr[i + 2];
    const maxY = arr[i + 3];
    const minZ = arr[i + 4];
    const maxZ = arr[i + 5];
    if (x > minX + inset && x < maxX - inset && y > minY + inset && y < maxY - inset && z > minZ + inset && z < maxZ - inset) {
      return true;
    }
  }
  return false;
}

function segmentHitsBox(ax, ay, az, bx, by, bz, minX, maxX, minY, maxY, minZ, maxZ) {
  if ((ay <= minY && by <= minY) || (ay >= maxY && by >= maxY)) return false;
  if ((ax <= minX && bx <= minX) || (ax >= maxX && bx >= maxX)) return false;
  if ((az <= minZ && bz <= minZ) || (az >= maxZ && bz >= maxZ)) return false;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  let t0 = BOUNCE_OCCLUSION.rayMargin;
  let t1 = 1 - BOUNCE_OCCLUSION.rayMargin;
  if (Math.abs(dx) < BOUNCE_OCCLUSION.epsilon) {
    if (ax <= minX || ax >= maxX) return false;
  } else {
    let s0 = (minX - ax) / dx;
    let s1 = (maxX - ax) / dx;
    if (s0 > s1) { const sw = s0; s0 = s1; s1 = sw; }
    if (s0 > t0) t0 = s0;
    if (s1 < t1) t1 = s1;
    if (t0 >= t1) return false;
  }
  if (Math.abs(dz) < BOUNCE_OCCLUSION.epsilon) {
    if (az <= minZ || az >= maxZ) return false;
  } else {
    let s0 = (minZ - az) / dz;
    let s1 = (maxZ - az) / dz;
    if (s0 > s1) { const sw = s0; s0 = s1; s1 = sw; }
    if (s0 > t0) t0 = s0;
    if (s1 < t1) t1 = s1;
    if (t0 >= t1) return false;
  }
  if (Math.abs(dy) < BOUNCE_OCCLUSION.epsilon) {
    if (ay <= minY || ay >= maxY) return false;
  } else {
    let s0 = (minY - ay) / dy;
    let s1 = (maxY - ay) / dy;
    if (s0 > s1) { const sw = s0; s0 = s1; s1 = sw; }
    if (s0 > t0) t0 = s0;
    if (s1 < t1) t1 = s1;
    if (t0 >= t1) return false;
  }
  return true;
}

export function segmentVisible(grid, ax, ay, az, bx, by, bz) {
  if (grid.size === 0) return true;
  const size = BOUNCE_OCCLUSION.blockCell;
  const x0 = Math.floor(Math.min(ax, bx) / size);
  const x1 = Math.floor(Math.max(ax, bx) / size);
  const z0 = Math.floor(Math.min(az, bz) / size);
  const z1 = Math.floor(Math.max(az, bz) / size);
  for (let z = z0; z <= z1; z += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const arr = grid.get(cellHash(x, z));
      if (arr === undefined) continue;
      for (let i = 0; i < arr.length; i += BOUNCE_OCCLUSION.stride) {
        if (segmentHitsBox(ax, ay, az, bx, by, bz, arr[i], arr[i + 1], arr[i + 2], arr[i + 3], arr[i + 4], arr[i + 5])) {
          return false;
        }
      }
    }
  }
  return true;
}

export function raycastBlocker(grid, ox, oy, oz, dx, dy, dz, maxDist, minDist) {
  const len = Math.hypot(dx, dy, dz);
  if (len < BOUNCE_OCCLUSION.epsilon || maxDist <= minDist || grid.size === 0) return null;
  const ndx = dx / len;
  const ndy = dy / len;
  const ndz = dz / len;
  const ex = ox + ndx * maxDist;
  const ez = oz + ndz * maxDist;
  const size = BOUNCE_OCCLUSION.blockCell;
  const x0 = Math.floor(Math.min(ox, ex) / size);
  const x1 = Math.floor(Math.max(ox, ex) / size);
  const z0 = Math.floor(Math.min(oz, ez) / size);
  const z1 = Math.floor(Math.max(oz, ez) / size);
  let bestDist = maxDist;
  let bestNx = -ndx;
  let bestNy = -ndy;
  let bestNz = -ndz;
  let bestMinY = 0;
  let bestMaxY = 0;
  let found = false;
  for (let z = z0; z <= z1; z += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const arr = grid.get(cellHash(x, z));
      if (arr === undefined) continue;
      for (let i = 0; i < arr.length; i += BOUNCE_OCCLUSION.stride) {
        const minX = arr[i], maxX = arr[i + 1];
        const minY = arr[i + 2], maxY = arr[i + 3];
        const minZ = arr[i + 4], maxZ = arr[i + 5];
        let tMin = minDist;
        let tMax = bestDist;
        let hitAxis = 0;
        if (Math.abs(ndx) < BOUNCE_OCCLUSION.epsilon) {
          if (ox <= minX || ox >= maxX) continue;
        } else {
          let s0 = (minX - ox) / ndx, s1 = (maxX - ox) / ndx;
          if (s0 > s1) { const sw = s0; s0 = s1; s1 = sw; }
          if (s0 > tMin) { tMin = s0; hitAxis = 1; }
          if (s1 < tMax) tMax = s1;
          if (tMin >= tMax) continue;
        }
        if (Math.abs(ndy) < BOUNCE_OCCLUSION.epsilon) {
          if (oy <= minY || oy >= maxY) continue;
        } else {
          let s0 = (minY - oy) / ndy, s1 = (maxY - oy) / ndy;
          if (s0 > s1) { const sw = s0; s0 = s1; s1 = sw; }
          if (s0 > tMin) { tMin = s0; hitAxis = 2; }
          if (s1 < tMax) tMax = s1;
          if (tMin >= tMax) continue;
        }
        if (Math.abs(ndz) < BOUNCE_OCCLUSION.epsilon) {
          if (oz <= minZ || oz >= maxZ) continue;
        } else {
          let s0 = (minZ - oz) / ndz, s1 = (maxZ - oz) / ndz;
          if (s0 > s1) { const sw = s0; s0 = s1; s1 = sw; }
          if (s0 > tMin) { tMin = s0; hitAxis = 3; }
          if (s1 < tMax) tMax = s1;
          if (tMin >= tMax) continue;
        }
        if (hitAxis > 0 && tMin < bestDist) {
          bestDist = tMin;
          bestNx = hitAxis === 1 ? (ndx > 0 ? -1 : 1) : 0;
          bestNy = hitAxis === 2 ? (ndy > 0 ? -1 : 1) : 0;
          bestNz = hitAxis === 3 ? (ndz > 0 ? -1 : 1) : 0;
          bestMinY = minY;
          bestMaxY = maxY;
          found = true;
        }
      }
    }
  }
  return found ? { dist: bestDist, nx: bestNx, ny: bestNy, nz: bestNz, minY: bestMinY, maxY: bestMaxY } : null;
}

/* ---------- Automatic Secondary Bounce Patches ---------- */

const CARDINALS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function sampleGroundHeight(ground, x, z) {
  if (!ground || ground.cols <= 0 || ground.rows <= 0 || ground.spanX <= 0 || ground.spanZ <= 0) return 0;
  const u = Math.min(1, Math.max(0, (x - ground.minX) / ground.spanX));
  const v = Math.min(1, Math.max(0, (z - ground.minZ) / ground.spanZ));
  const gx = u * (ground.cols - 1);
  const gz = v * (ground.rows - 1);
  const x0 = Math.min(ground.cols - 1, Math.floor(gx));
  const z0 = Math.min(ground.rows - 1, Math.floor(gz));
  const x1 = Math.min(ground.cols - 1, x0 + 1);
  const z1 = Math.min(ground.rows - 1, z0 + 1);
  const fx = gx - x0;
  const fz = gz - z0;
  const h00 = ground.heights[z0 * ground.cols + x0] ?? 0;
  const h10 = ground.heights[z0 * ground.cols + x1] ?? 0;
  const h01 = ground.heights[z1 * ground.cols + x0] ?? 0;
  const h11 = ground.heights[z1 * ground.cols + x1] ?? 0;
  return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
}

function lightCenter(light) {
  if (light.kind === "point") return light.position;
  if (light.kind === "line") {
    return [
      (light.start[0] + light.end[0]) * 0.5,
      (light.start[1] + light.end[1]) * 0.5,
      (light.start[2] + light.end[2]) * 0.5,
    ];
  }
  return light.center;
}

function isVerticalLine(light) {
  if (light.kind !== "line") return false;
  const dx = light.end[0] - light.start[0];
  const dy = light.end[1] - light.start[1];
  const dz = light.end[2] - light.start[2];
  const len = Math.hypot(dx, dy, dz);
  return len > 1e-5 && Math.abs(dy) / len >= BOUNCE_PATCHES.verticalLineThreshold;
}

function normalized(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-5 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 1, 0];
}

export function generateBouncePatches(lights, blockersGrid, ground = null, options = undefined) {
  const patches = [];
  const floorOutsets = options?.floorOutsets ?? BOUNCE_PATCHES.floorOutsets;
  const floorLift = options?.floorLift ?? BOUNCE_PATCHES.floorLift;
  const floorArea = options?.floorArea ?? BOUNCE_PATCHES.floorArea;
  const floorAlbedo = options?.floorAlbedo ?? BOUNCE_PATCHES.floorAlbedo;
  const wallBackOffset = options?.wallBackOffset ?? BOUNCE_PATCHES.wallBackOffset;
  const wallDrop = options?.wallDrop ?? BOUNCE_PATCHES.wallDrop;
  const wallArea = options?.wallArea ?? BOUNCE_PATCHES.wallArea;
  const wallAlbedo = options?.wallAlbedo ?? BOUNCE_PATCHES.wallAlbedo;
  const oppositeReach = options?.oppositeReach ?? BOUNCE_PATCHES.oppositeReach;
  const oppositeMinDist = options?.oppositeMinDist ?? BOUNCE_PATCHES.oppositeMinDist;
  const oppositeArea = options?.oppositeArea ?? BOUNCE_PATCHES.oppositeArea;
  const pointWallReach = options?.pointWallReach ?? BOUNCE_PATCHES.pointWallReach;
  const pointFloorArea = options?.pointFloorArea ?? BOUNCE_PATCHES.pointFloorArea;
  const pointWallArea = options?.pointWallArea ?? BOUNCE_PATCHES.pointWallArea;
  const bounceReach = options?.bounceReach ?? BOUNCE_PATCHES.bounceReach;
  const softening = options?.softening ?? BOUNCE_PATCHES.softening;
  const r0Sq = softening * softening;

  for (const light of lights) {
    if (light.power <= 0 || light.reach <= 0) continue;
    const [cx, cy, cz] = lightCenter(light);
    const localReach = Math.min(bounceReach, light.reach);

    if (light.facing !== undefined) {
      const [nx, ny, nz] = normalized(light.facing.normal);
      if (ny >= BOUNCE_PATCHES.upDotCutoff) {
        const probeY = cy + BOUNCE_PATCHES.rectWallLift;
        const maxWallDist = Math.min(pointWallReach, light.reach);
        for (const [dx, dz] of CARDINALS) {
          const hit = raycastBlocker(blockersGrid, cx, probeY, cz, dx, 0, dz, maxWallDist, BOUNCE_PATCHES.pointWallMinDist);
          if (!hit) continue;
          const hitX = cx + dx * hit.dist + hit.nx * BOUNCE_PATCHES.wallOutset;
          const hitZ = cz + dz * hit.dist + hit.nz * BOUNCE_PATCHES.wallOutset;
          const hitY = Math.min(hit.maxY - BOUNCE_PATCHES.wallTopMargin, Math.max(hit.minY + BOUNCE_PATCHES.minWallHeight, probeY));
          if (hitY <= hit.minY || isInsideBlocker(blockersGrid, hitX, hitY, hitZ)) continue;
          const incident = light.power / (hit.dist * hit.dist + r0Sq);
          patches.push({ kind: "wall", position: [hitX, hitY, hitZ], normal: [hit.nx, 0, hit.nz], color: light.color, incident, area: pointWallArea, albedo: wallAlbedo, reach: localReach });
        }
        continue;
      }

      const horizLen = Math.hypot(nx, nz);
      if (ny <= -BOUNCE_PATCHES.upDotCutoff || horizLen < 1e-4) {
        const downSpotY = sampleGroundHeight(ground, cx, cz) + floorLift;
        if (cy > downSpotY + BOUNCE_PATCHES.minFloorGap && !isInsideBlocker(blockersGrid, cx, downSpotY, cz) && segmentVisible(blockersGrid, cx, downSpotY, cz, cx, cy, cz)) {
          const dy = cy - downSpotY;
          const incident = light.power / (dy * dy + r0Sq);
          patches.push({ kind: "floor", position: [cx, downSpotY, cz], normal: [0, 1, 0], color: light.color, incident, area: pointFloorArea, albedo: floorAlbedo, reach: localReach });
        }
        continue;
      }

      const hnx = nx / horizLen;
      const hnz = nz / horizLen;
      const vertical = isVerticalLine(light);
      if (!vertical) {
        for (const outset of floorOutsets) {
          const spotX = cx + hnx * outset;
          const spotZ = cz + hnz * outset;
          const spotY = sampleGroundHeight(ground, spotX, spotZ) + floorLift;
          if (cy <= spotY + BOUNCE_PATCHES.minFloorGap) continue;
          if (isInsideBlocker(blockersGrid, spotX, spotY, spotZ)) continue;
          if (!segmentVisible(blockersGrid, spotX, spotY, spotZ, cx, cy, cz)) continue;
          const dx = cx - spotX, dy = cy - spotY, dz = cz - spotZ;
          const d2 = dx * dx + dy * dy + dz * dz;
          const incident = (light.power * (dy / Math.max(BOUNCE_PATCHES.minIncidentDist, Math.sqrt(d2)))) / (d2 + r0Sq);
          patches.push({ kind: "floor", position: [spotX, spotY, spotZ], normal: [0, 1, 0], color: light.color, incident, area: floorArea, albedo: floorAlbedo, reach: localReach });
        }
      }

      const wallSpotX = cx - hnx * wallBackOffset;
      const wallSpotZ = cz - hnz * wallBackOffset;
      const baseFloorY = sampleGroundHeight(ground, wallSpotX, wallSpotZ);
      const wallY = vertical ? cy : Math.max(baseFloorY + 0.5, cy - wallDrop);
      if (!isInsideBlocker(blockersGrid, wallSpotX, wallY, wallSpotZ)) {
        const dropUsed = cy - wallY;
        const wallD2 = dropUsed * dropUsed + wallBackOffset * wallBackOffset;
        const area = vertical ? wallArea * BOUNCE_PATCHES.verticalWallAreaScale : wallArea;
        patches.push({
          kind: "wall",
          position: [wallSpotX, wallY, wallSpotZ],
          normal: [hnx, 0, hnz],
          color: light.color,
          incident: light.power / (wallD2 + r0Sq),
          area,
          albedo: wallAlbedo,
          reach: localReach,
        });
      }

      if (!vertical) {
        const hit = raycastBlocker(blockersGrid, cx, cy, cz, hnx, 0, hnz, Math.min(oppositeReach, light.reach), oppositeMinDist);
        if (hit) {
          const hitX = cx + hnx * hit.dist + hit.nx * BOUNCE_PATCHES.wallOutset;
          const hitZ = cz + hnz * hit.dist + hit.nz * BOUNCE_PATCHES.wallOutset;
          const hitY = Math.min(hit.maxY - BOUNCE_PATCHES.wallTopMargin, cy);
          if (hitY > hit.minY + BOUNCE_PATCHES.minWallHeight && !isInsideBlocker(blockersGrid, hitX, hitY, hitZ)) {
            patches.push({
              kind: "wall",
              position: [hitX, hitY, hitZ],
              normal: [hit.nx, 0, hit.nz],
              color: light.color,
              incident: light.power / (hit.dist * hit.dist + r0Sq),
              area: oppositeArea,
              albedo: wallAlbedo,
              reach: localReach,
            });
          }
        }
      }
      continue;
    }

    const spotY = sampleGroundHeight(ground, cx, cz) + floorLift;
    if (cy > spotY + BOUNCE_PATCHES.minFloorGap && !isInsideBlocker(blockersGrid, cx, spotY, cz) && segmentVisible(blockersGrid, cx, spotY, cz, cx, cy, cz)) {
      const dy = cy - spotY;
      const incident = light.power / (dy * dy + r0Sq);
      patches.push({ kind: "floor", position: [cx, spotY, cz], normal: [0, 1, 0], color: light.color, incident, area: pointFloorArea, albedo: floorAlbedo, reach: localReach });
    }
    const maxWallDist = Math.min(pointWallReach, light.reach);
    for (const [dx, dz] of CARDINALS) {
      const hit = raycastBlocker(blockersGrid, cx, cy, cz, dx, 0, dz, maxWallDist, BOUNCE_PATCHES.pointWallMinDist);
      if (!hit) continue;
      const hitX = cx + dx * hit.dist + hit.nx * BOUNCE_PATCHES.wallOutset;
      const hitZ = cz + dz * hit.dist + hit.nz * BOUNCE_PATCHES.wallOutset;
      const hitY = Math.min(hit.maxY - BOUNCE_PATCHES.wallTopMargin, Math.max(hit.minY + BOUNCE_PATCHES.minWallHeight, cy));
      if (hitY <= hit.minY || isInsideBlocker(blockersGrid, hitX, hitY, hitZ)) continue;
      const incident = light.power / (hit.dist * hit.dist + r0Sq);
      patches.push({ kind: "wall", position: [hitX, hitY, hitZ], normal: [hit.nx, 0, hit.nz], color: light.color, incident, area: pointWallArea, albedo: wallAlbedo, reach: localReach });
    }
  }
  return patches;
}

/* ---------- Packing ---------- */

function encodeIrrad(value, maxIrradiance) {
  if (maxIrradiance <= 0) return 0;
  return Math.round(Math.sqrt(Math.max(0, Math.min(1, value / maxIrradiance))) * 255);
}

function encodeDir(value) {
  return Math.round(Math.max(-1, Math.min(1, value)) * BOUNCE_PACK.dirByteScale + BOUNCE_PACK.dirNeutralByte);
}

function chooseAtlasResolution(pageCount, pageTableBytes, groundBytes, config) {
  let inner = config.innerCells;
  let dirInner = config.dirInnerCells;
  const layers = config.heights.length;
  const cols = Math.max(1, Math.ceil(Math.sqrt(pageCount)));
  const rows = Math.max(1, Math.ceil(pageCount / cols));
  const bytes = (ic, dc) =>
    pageTableBytes + groundBytes + (cols * (ic + 1) * rows * (ic + 1) + cols * (dc + 1) * rows * (dc + 1)) * layers * 4;
  while (inner > BOUNCE_PACK.minInnerCells && bytes(inner, dirInner) > config.maxMemoryBytes) {
    inner = Math.max(BOUNCE_PACK.minInnerCells, inner - BOUNCE_PACK.innerStepDown);
    dirInner = Math.max(BOUNCE_PACK.minDirInnerCells, Math.floor(inner / 2));
  }
  return { innerCells: inner, dirInnerCells: dirInner };
}

function samplePageFloat(src, stride, layer, u, v, out) {
  const x = u * (stride - 1);
  const z = v * (stride - 1);
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const x1 = Math.min(stride - 1, x0 + 1);
  const z1 = Math.min(stride - 1, z0 + 1);
  const fx = x - x0;
  const fz = z - z0;
  const base = layer * stride * stride;
  const i00 = (base + z0 * stride + x0) * 4;
  const i10 = (base + z0 * stride + x1) * 4;
  const i01 = (base + z1 * stride + x0) * 4;
  const i11 = (base + z1 * stride + x1) * 4;
  const w00 = (1 - fx) * (1 - fz);
  const w10 = fx * (1 - fz);
  const w01 = (1 - fx) * fz;
  const w11 = fx * fz;
  for (let c = 0; c < 4; c += 1) {
    out[c] = (src[i00 + c] ?? 0) * w00 + (src[i10 + c] ?? 0) * w10 + (src[i01 + c] ?? 0) * w01 + (src[i11 + c] ?? 0) * w11;
  }
}

function packLayerVolume(pages, pick, srcStride, outInner, atlasCols, atlasRows, layerCount, encodeRgb, fillDefault) {
  const outStride = outInner + 1;
  const w = atlasCols * outStride;
  const h = atlasRows * outStride;
  const data = new Uint8Array(w * h * layerCount * 4);
  if (fillDefault !== 0) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = fillDefault;
      data[i + 1] = fillDefault;
      data[i + 2] = fillDefault;
    }
  }
  const tmp = [0, 0, 0, 0];
  for (let slot = 0; slot < pages.length; slot += 1) {
    const page = pages[slot];
    const src = pick(page);
    const col = slot % atlasCols;
    const row = Math.floor(slot / atlasCols);
    for (let ly = 0; ly < layerCount; ly += 1) {
      const layerBase = ly * w * h;
      for (let z = 0; z < outStride; z += 1) {
        const dstY = row * outStride + z;
        const v = z / outInner;
        for (let x = 0; x < outStride; x += 1) {
          const dstX = col * outStride + x;
          const u = x / outInner;
          if (outStride === srcStride) {
            const s = ((ly * srcStride + z) * srcStride + x) * 4;
            tmp[0] = src[s] ?? 0;
            tmp[1] = src[s + 1] ?? 0;
            tmp[2] = src[s + 2] ?? 0;
            tmp[3] = src[s + 3] ?? 0;
          } else {
            samplePageFloat(src, srcStride, ly, u, v, tmp);
          }
          const d = (layerBase + dstY * w + dstX) * 4;
          data[d] = encodeRgb(tmp[0]);
          data[d + 1] = encodeRgb(tmp[1]);
          data[d + 2] = encodeRgb(tmp[2]);
          data[d + 3] = Math.round(Math.max(0, Math.min(1, tmp[3])) * 255);
        }
      }
    }
  }
  return data;
}

export function createEmptyVolume(config, bakeMs, lightCount, patchCount) {
  const irradianceData = new Uint8Array(4);
  const directionData = new Uint8Array([BOUNCE_PACK.dirNeutralByte, BOUNCE_PACK.dirNeutralByte, BOUNCE_PACK.dirNeutralByte, 0]);
  const pageData = new Uint8Array(4);
  return {
    pageCols: 0,
    pageRows: 0,
    minPageX: 0,
    minPageZ: 0,
    atlasCols: 1,
    atlasRows: 1,
    innerCells: config.innerCells,
    dirInnerCells: config.dirInnerCells,
    layerCount: config.heights.length,
    pageMetres: config.pageMetres,
    maxIrradiance: config.maxIrradiance,
    heights: config.heights,
    topFade: config.topFade,
    irradianceData,
    directionData,
    pageData,
    ground: null,
    stats: {
      pageCount: 0,
      textureBytes: irradianceData.byteLength + directionData.byteLength + pageData.byteLength,
      bakeMs,
      innerCells: config.innerCells,
      dirInnerCells: config.dirInnerCells,
      lightCount,
      patchCount,
    },
  };
}

function pageSpan(pages) {
  let minPageX = Infinity, maxPageX = -Infinity, minPageZ = Infinity, maxPageZ = -Infinity;
  for (const p of pages) {
    if (p.tx < minPageX) minPageX = p.tx;
    if (p.tx > maxPageX) maxPageX = p.tx;
    if (p.tz < minPageZ) minPageZ = p.tz;
    if (p.tz > maxPageZ) maxPageZ = p.tz;
  }
  return { minPageX, maxPageX, minPageZ, maxPageZ };
}

export function packLitPages(litPages, stride, dirStride, config, bakeMs, lightCount, patchCount) {
  const groundBytes = !config.ground ? 0 : config.ground.cols * config.ground.rows * BOUNCE_PACK.groundTexelBytes;
  if (litPages.length === 0) return createEmptyVolume(config, bakeMs, lightCount, patchCount);
  const { minPageX, maxPageX, minPageZ, maxPageZ } = pageSpan(litPages);
  const pageCols = maxPageX - minPageX + 1;
  const pageRows = maxPageZ - minPageZ + 1;
  const pageTableBytes = pageCols * pageRows * 4;
  const { innerCells: outInner, dirInnerCells: outDirInner } = chooseAtlasResolution(litPages.length, pageTableBytes, groundBytes, config);
  const atlasCols = Math.max(1, Math.ceil(Math.sqrt(litPages.length)));
  const atlasRows = Math.max(1, Math.ceil(litPages.length / atlasCols));
  const pageData = new Uint8Array(pageTableBytes);
  for (let slot = 0; slot < litPages.length; slot += 1) {
    const p = litPages[slot];
    const off = ((p.tz - minPageZ) * pageCols + (p.tx - minPageX)) * 4;
    pageData[off] = slot % atlasCols;
    pageData[off + 1] = Math.floor(slot / atlasCols);
    pageData[off + 2] = BOUNCE_PACK.pagePresentByte;
    pageData[off + 3] = BOUNCE_PACK.pagePresentByte;
  }
  const layerCount = config.heights.length;
  const irradianceData = packLayerVolume(
    litPages, (p) => p.irrad, stride, outInner, atlasCols, atlasRows, layerCount,
    (v) => encodeIrrad(v, config.maxIrradiance), 0
  );
  const directionData = packLayerVolume(
    litPages, (p) => p.dir, dirStride, outDirInner, atlasCols, atlasRows, layerCount,
    encodeDir, BOUNCE_PACK.dirNeutralByte
  );
  const textureBytes = pageData.byteLength + irradianceData.byteLength + directionData.byteLength + groundBytes;
  return {
    pageCols, pageRows, minPageX, minPageZ, atlasCols, atlasRows,
    innerCells: outInner, dirInnerCells: outDirInner, layerCount,
    pageMetres: config.pageMetres, maxIrradiance: config.maxIrradiance,
    heights: config.heights, topFade: config.topFade,
    irradianceData, directionData, pageData, ground: config.ground,
    stats: {
      pageCount: litPages.length,
      textureBytes,
      bakeMs,
      innerCells: outInner,
      dirInnerCells: outDirInner,
      lightCount,
      patchCount,
    },
  };
}

/* ---------- Core Volume Baker ---------- */

function resolveConfig(scene) {
  const s = scene.settings;
  return {
    bounds: s?.bounds ?? null,
    ground: s?.ground ?? null,
    pageMetres: s?.pageMetres ?? BOUNCE_DEFAULTS.pageMetres,
    innerCells: s?.innerCells ?? BOUNCE_DEFAULTS.innerCells,
    dirInnerCells: s?.dirInnerCells ?? BOUNCE_DEFAULTS.dirInnerCells,
    heights: s?.heights ?? BOUNCE_DEFAULTS.heights,
    topFade: s?.topFade ?? BOUNCE_DEFAULTS.topFade,
    maxMemoryBytes: s?.maxMemoryBytes ?? BOUNCE_DEFAULTS.maxMemoryBytes,
    maxIrradiance: s?.maxIrradiance ?? BOUNCE_DEFAULTS.maxIrradiance,
    softening: s?.softening ?? BOUNCE_DEFAULTS.softening,
    pageThreshold: s?.pageThreshold ?? BOUNCE_DEFAULTS.pageThreshold,
    multiVisDist: s?.multiVisDist ?? BOUNCE_DEFAULTS.multiVisDist,
    sliceMs: s?.sliceMs ?? BOUNCE_DEFAULTS.sliceMs,
    emitterCell: s?.emitterCell ?? BOUNCE_DEFAULTS.emitterCell,
    includeAutoBounce: s?.includeAutoBounce ?? false,
  };
}

function lumaOf(r, g, b) {
  return r * BOUNCE_DEFAULTS.lumaWeights[0] + g * BOUNCE_DEFAULTS.lumaWeights[1] + b * BOUNCE_DEFAULTS.lumaWeights[2];
}

function compileLight(light) {
  if (light.power <= 0 || light.reach <= 0) return null;
  const [r, g, b] = light.color;
  const luma = lumaOf(r, g, b);
  if (luma <= 0) return null;
  const hasFacing = light.facing !== undefined;
  const [nx, ny, nz] = hasFacing ? normalized(light.facing.normal) : [0, 1, 0];
  const frontBias = hasFacing ? Math.min(1, Math.max(0, light.facing.frontBias)) : 1;
  const backCutoff = light.facing?.backCutoff ?? BOUNCE_BAKE.defaultBackCutoff;

  let cx = 0, cy = 0, cz = 0, extent = 0;
  const points = [];
  if (light.kind === "point") {
    [cx, cy, cz] = light.position;
    points.push({ x: cx, y: cy, z: cz });
  } else if (light.kind === "line") {
    const [sx, sy, sz] = light.start;
    const [ex, ey, ez] = light.end;
    cx = (sx + ex) * 0.5; cy = (sy + ey) * 0.5; cz = (sz + ez) * 0.5;
    const dx = ex - sx, dy = ey - sy, dz = ez - sz;
    extent = Math.hypot(dx, dy, dz) * 0.5;
    const count = Math.max(1, Math.round(light.samples ?? BOUNCE_DEFAULTS.lineSamples));
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      points.push({ x: sx + dx * t, y: sy + dy * t, z: sz + dz * t });
    }
  } else if (light.kind === "rect") {
    [cx, cy, cz] = light.center;
    const [ux, uy, uz] = light.axisU;
    const [vx, vy, vz] = light.axisV;
    extent = Math.hypot(Math.abs(ux) + Math.abs(vx), Math.abs(uy) + Math.abs(vy), Math.abs(uz) + Math.abs(vz)) * 0.5;
    const su = Math.max(1, Math.round(light.samplesU ?? BOUNCE_DEFAULTS.rectSamplesU));
    const sv = Math.max(1, Math.round(light.samplesV ?? BOUNCE_DEFAULTS.rectSamplesV));
    for (let iv = 0; iv < sv; iv += 1) {
      const tv = (iv + 0.5) / sv - 0.5;
      for (let iu = 0; iu < su; iu += 1) {
        const tu = (iu + 0.5) / su - 0.5;
        points.push({ x: cx + ux * tu + vx * tv, y: cy + uy * tu + vy * tv, z: cz + uz * tu + vz * tv });
      }
    }
  }

  return {
    x: cx, y: cy, z: cz, hasFacing, nx, ny, nz, frontBias, backCutoff,
    r, g, b, power: light.power / points.length, luma,
    reach: light.reach, reachSq: light.reach * light.reach, extent, bounce: false, points,
  };
}

function compilePatch(patch) {
  const power = patch.incident * patch.area * patch.albedo;
  if (power <= 0 || patch.reach <= 0) return null;
  const [r, g, b] = patch.color;
  const luma = lumaOf(r, g, b);
  if (luma <= 0) return null;
  const [x, y, z] = patch.position;
  const [nx, ny, nz] = normalized(patch.normal);
  const backCutoff = patch.kind === "floor" ? BOUNCE_BAKE.floorBackCutoff : BOUNCE_BAKE.wallBackCutoff;
  return {
    x, y, z, hasFacing: true, nx, ny, nz, frontBias: 0, backCutoff,
    r, g, b, power, luma, reach: patch.reach, reachSq: patch.reach * patch.reach,
    extent: 0, bounce: true, points: [{ x, y, z }],
  };
}

function buildEmitterGrid(emitters, cellSize) {
  const grid = new Map();
  for (const e of emitters) {
    const key = cellHash(Math.floor(e.x / cellSize), Math.floor(e.z / cellSize));
    const bucket = grid.get(key);
    if (bucket !== undefined) bucket.push(e);
    else grid.set(key, [e]);
  }
  return grid;
}

function collectCandidatePages(emitters, pageMetres, bounds) {
  const seen = new Set();
  const pages = [];
  const clampMinX = !bounds ? -Infinity : Math.floor(bounds.minX / pageMetres);
  const clampMaxX = !bounds ? Infinity : Math.floor((bounds.maxX - BOUNCE_BAKE.boundsEpsilon) / pageMetres);
  const clampMinZ = !bounds ? -Infinity : Math.floor(bounds.minZ / pageMetres);
  const clampMaxZ = !bounds ? Infinity : Math.floor((bounds.maxZ - BOUNCE_BAKE.boundsEpsilon) / pageMetres);
  for (const e of emitters) {
    const r = e.reach + e.extent;
    const x0 = Math.max(clampMinX, Math.floor((e.x - r) / pageMetres));
    const x1 = Math.min(clampMaxX, Math.floor((e.x + r) / pageMetres));
    const z0 = Math.max(clampMinZ, Math.floor((e.z - r) / pageMetres));
    const z1 = Math.min(clampMaxZ, Math.floor((e.z + r) / pageMetres));
    for (let tz = z0; tz <= z1; tz += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        const key = cellHash(tx, tz);
        if (seen.has(key)) continue;
        seen.add(key);
        pages.push([tx, tz]);
      }
    }
  }
  pages.sort((a, b) => (a[1] !== b[1] ? a[1] - b[1] : a[0] - b[0]));
  return pages;
}

export function* bakeBounceVolume(scene) {
  const startMs = performance.now();
  const config = resolveConfig(scene);
  const blockersGrid = buildBlockerGrid(scene.blockers || []);

  const emitters = [];
  let lightCount = 0;
  for (const light of scene.lights || []) {
    const compiled = compileLight(light);
    if (compiled !== null) {
      emitters.push(compiled);
      lightCount += 1;
    }
  }
  const autoPatches = config.includeAutoBounce
    ? generateBouncePatches(scene.lights || [], blockersGrid, config.ground, scene.settings?.autoBounce)
    : [];
  const allPatches = scene.patches ? [...autoPatches, ...scene.patches] : autoPatches;
  let patchCount = 0;
  for (const patch of allPatches) {
    const compiled = compilePatch(patch);
    if (compiled !== null) {
      emitters.push(compiled);
      patchCount += 1;
    }
  }
  if (emitters.length === 0) return createEmptyVolume(config, performance.now() - startMs, lightCount, patchCount);

  let maxQueryReach = 0;
  for (const e of emitters) {
    const r = e.reach + e.extent;
    if (r > maxQueryReach) maxQueryReach = r;
  }

  const emitterGrid = buildEmitterGrid(emitters, config.emitterCell);
  const candidates = collectCandidatePages(emitters, config.pageMetres, config.bounds);

  const pm = config.pageMetres;
  const inner = config.innerCells;
  const stride = inner + 1;
  const dirStep = Math.max(1, Math.round(inner / config.dirInnerCells));
  const dirStride = Math.floor(inner / dirStep) + 1;
  const step = pm / inner;
  const layers = config.heights;
  const layerCount = layers.length;
  const multiVisR2 = config.multiVisDist * config.multiVisDist;
  const r0Sq = config.softening * config.softening;
  const eCell = config.emitterCell;
  const litPages = [];

  for (let pIdx = 0; pIdx < candidates.length; pIdx += 1) {
    const [tx, tz] = candidates[pIdx];
    const px0 = tx * pm, pz0 = tz * pm;
    const px1 = px0 + pm, pz1 = pz0 + pm;
    const gx0 = Math.floor((px0 - maxQueryReach) / eCell);
    const gx1 = Math.floor((px1 + maxQueryReach) / eCell);
    const gz0 = Math.floor((pz0 - maxQueryReach) / eCell);
    const gz1 = Math.floor((pz1 + maxQueryReach) / eCell);
    const near = [];
    for (let gz = gz0; gz <= gz1; gz += 1) {
      for (let gx = gx0; gx <= gx1; gx += 1) {
        const bucket = emitterGrid.get(cellHash(gx, gz));
        if (bucket === undefined) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const e = bucket[i];
          const lim = e.reach + e.extent;
          const dx = e.x < px0 ? px0 - e.x : e.x > px1 ? e.x - px1 : 0;
          const dz = e.z < pz0 ? pz0 - e.z : e.z > pz1 ? e.z - pz1 : 0;
          if (dx * dx + dz * dz < lim * lim) near.push(e);
        }
      }
    }
    if (near.length === 0) {
      yield;
      continue;
    }

    const irrad = new Float32Array(layerCount * stride * stride * 4);
    const dir = new Float32Array(layerCount * dirStride * dirStride * 4);
    let pageMax = 0;

    for (let lz = 0; lz < stride; lz += 1) {
      const wz = pz0 + lz * step;
      const storeDirZ = lz % dirStep === 0;
      const dzIdx = Math.floor(lz / dirStep);
      for (let lx = 0; lx < stride; lx += 1) {
        const wx = px0 + lx * step;
        const storeDir = storeDirZ && lx % dirStep === 0;
        const dxIdx = Math.floor(lx / dirStep);
        const groundY = sampleGroundHeight(config.ground, wx, wz);
        for (let ly = 0; ly < layerCount; ly += 1) {
          const wy = groundY + (layers[ly] ?? 0.5);
          if (isInsideBlocker(blockersGrid, wx, wy, wz)) continue;
          let sumR = 0, sumG = 0, sumB = 0, totalLuma = 0, bounceLuma = 0;
          let dirX = 0, dirY = 0, dirZ = 0;

          for (let i = 0; i < near.length; i += 1) {
            const e = near[i];
            const cdx = wx - e.x, cdy = wy - e.y, cdz = wz - e.z;
            if (e.hasFacing && cdx * e.nx + cdy * e.ny + cdz * e.nz <= e.backCutoff) continue;

            const roughR = e.reach + e.extent;
            const cd2 = cdx * cdx + cdy * cdy + cdz * cdz;
            if (cd2 >= roughR * roughR) continue;
            const testEachSample = e.points.length === 1 || cd2 < multiVisR2;
            if (!testEachSample && !segmentVisible(blockersGrid, wx, wy, wz, e.x, e.y, e.z)) continue;

            const points = e.points;
            for (let s = 0; s < points.length; s += 1) {
              const pt = points[s];
              const toEx = pt.x - wx, toEy = pt.y - wy, toEz = pt.z - wz;
              const d2 = toEx * toEx + toEy * toEy + toEz * toEz;
              if (d2 >= e.reachSq) continue;
              const d = Math.sqrt(d2);
              const invD = d > BOUNCE_BAKE.minDistance ? 1 / d : 0;
              let emitWeight = 1;
              if (e.hasFacing) {
                const cosOut = Math.max(0, -(toEx * e.nx + toEy * e.ny + toEz * e.nz) * invD);
                emitWeight = e.frontBias + (1 - e.frontBias) * cosOut;
                if (emitWeight <= 0) continue;
              }
              if (testEachSample && !segmentVisible(blockersGrid, wx, wy, wz, pt.x, pt.y, pt.z)) continue;
              const cutoff = 1 - d2 / e.reachSq;
              const weight = (e.power * emitWeight * (cutoff * cutoff)) / (d2 + r0Sq);
              sumR += e.r * weight;
              sumG += e.g * weight;
              sumB += e.b * weight;
              const wLuma = e.luma * weight;
              totalLuma += wLuma;
              if (e.bounce) bounceLuma += wLuma;
              dirX += toEx * invD * wLuma;
              dirY += toEy * invD * wLuma;
              dirZ += toEz * invD * wLuma;
            }
          }

          if (totalLuma > 0) {
            const peak = Math.max(sumR, sumG, sumB);
            if (peak > pageMax) pageMax = peak;
            const outIdx = ((ly * stride + lz) * stride + lx) * 4;
            irrad[outIdx] = sumR;
            irrad[outIdx + 1] = sumG;
            irrad[outIdx + 2] = sumB;
            irrad[outIdx + 3] = Math.min(1, bounceLuma / totalLuma);
            if (storeDir) {
              const dIdx = ((ly * dirStride + dzIdx) * dirStride + dxIdx) * 4;
              dir[dIdx] = dirX / totalLuma;
              dir[dIdx + 1] = dirY / totalLuma;
              dir[dIdx + 2] = dirZ / totalLuma;
              dir[dIdx + 3] = 1;
            }
          }
        }
      }
    }
    if (pageMax > config.pageThreshold) litPages.push({ tx, tz, irrad, dir });
    yield;
  }

  return litPages.length === 0
    ? createEmptyVolume(config, performance.now() - startMs, lightCount, patchCount)
    : packLitPages(litPages, stride, dirStride, config, performance.now() - startMs, lightCount, patchCount);
}

export function bakeBounceLight(scene) {
  const gen = bakeBounceVolume(scene);
  let next = gen.next();
  while (!next.done) next = gen.next();
  return next.value;
}

const nextMacrotask = () => new Promise((resolve) => setTimeout(resolve, 0));

export async function bakeBounceLightInSlices(scene, shouldContinue) {
  const sliceMs = scene.settings?.sliceMs ?? BOUNCE_DEFAULTS.sliceMs;
  await nextMacrotask();
  if (shouldContinue && !shouldContinue()) return null;
  const gen = bakeBounceVolume(scene);
  const step = async (current) => {
    if (shouldContinue && !shouldContinue()) return null;
    if (current.done) return current.value;
    const end = performance.now() + sliceMs;
    let next = current;
    do {
      next = gen.next();
    } while (!next.done && performance.now() < end);
    if (next.done) return shouldContinue && !shouldContinue() ? null : next.value;
    await nextMacrotask();
    return step(next);
  };
  return step(gen.next());
}

/* ---------- Smooth Arrival Controller ---------- */

function smoothstep01(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

export function bounceArrivalFactor(secondsSinceReady, durationSeconds = BOUNCE_ARRIVAL.seconds) {
  if (durationSeconds <= 0) return secondsSinceReady >= 0 ? 1 : 0;
  return smoothstep01(secondsSinceReady / durationSeconds);
}

export function createBounceArrival(options) {
  const duration = options?.seconds ?? BOUNCE_ARRIVAL.seconds;
  let generation = 0;
  let readyGeneration = -1;
  let readySince = null;
  let strength = 0;
  let hasArrivedOnce = false;

  return {
    begin() {
      generation += 1;
      if (!hasArrivedOnce) {
        readySince = null;
        strength = 0;
      }
      return generation;
    },
    isCurrent(token) {
      return token === generation;
    },
    markReady(token) {
      if (token !== generation) return false;
      readyGeneration = token;
      if (!hasArrivedOnce) {
        readySince = null;
        strength = 0;
      }
      return true;
    },
    isReady() {
      return readyGeneration === generation && generation > 0;
    },
    hasArrived() {
      return hasArrivedOnce;
    },
    reset() {
      generation += 1;
      readyGeneration = -1;
      readySince = null;
      strength = 0;
      hasArrivedOnce = false;
    },
    update(lightAmount, seconds) {
      const glow = Math.min(1, Math.max(0, lightAmount));
      if (hasArrivedOnce) {
        strength = glow;
        return strength;
      }
      if (readyGeneration !== generation || generation === 0 || glow <= 0) {
        strength = 0;
        return 0;
      }
      if (readySince === null || seconds < readySince) readySince = seconds;
      const f = bounceArrivalFactor(seconds - readySince, duration);
      if (f >= 0.999) hasArrivedOnce = true;
      strength = glow * f;
      return strength;
    },
    currentStrength() {
      return strength;
    },
  };
}

/* ---------- Three.js WebGL2 Data3DTexture GPU Adapter ---------- */

function make3DTexture(data, w, h, d, name) {
  const tex = new THREE.Data3DTexture(data, w, h, d);
  tex.name = name;
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

function makePageTexture(data, w, h, name) {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.name = name;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

const DUMMY_IRRADIANCE = make3DTexture(new Uint8Array(4), 1, 1, 1, "bounce-light placeholder irradiance");
const DUMMY_DIRECTION = make3DTexture(
  new Uint8Array([BOUNCE_THREE.dirNeutralByte, BOUNCE_THREE.dirNeutralByte, BOUNCE_THREE.dirNeutralByte, 0]),
  1, 1, 1, "bounce-light placeholder direction"
);
const DUMMY_PAGES = makePageTexture(new Uint8Array(4), 1, 1, "bounce-light placeholder pages");
const DUMMY_GROUND = makePageTexture(new Uint8Array(4), 1, 1, "bounce-light placeholder ground");

export function createBounceUniforms(tuning = undefined) {
  const [h0, h1, h2, h3] = BOUNCE_DEFAULTS.heights;
  const [fadeStart, fadeEnd] = BOUNCE_DEFAULTS.topFade;
  return {
    uBounceIrradiance: { value: DUMMY_IRRADIANCE },
    uBounceDirection: { value: DUMMY_DIRECTION },
    uBouncePages: { value: DUMMY_PAGES },
    uBounceGround: { value: DUMMY_GROUND },
    uBouncePageGrid: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBounceAtlas: { value: new THREE.Vector4(1, 1, 1, 1) },
    uBounceParams: { value: new THREE.Vector4(BOUNCE_DEFAULTS.pageMetres, BOUNCE_DEFAULTS.maxIrradiance, 1, 1) },
    uBounceHeights: { value: new THREE.Vector4(h0, h1, h2, h3) },
    uBounceFadeGains: { value: new THREE.Vector4(fadeStart, fadeEnd, tuning?.diffuseGain ?? BOUNCE_SHADER.diffuseGain, tuning?.ambientFloor ?? BOUNCE_SHADER.ambientFloor) },
    uBounceSpecGains: {
      value: new THREE.Vector4(
        tuning?.specularGain ?? BOUNCE_SHADER.specularGain,
        tuning?.wetSpecularBoost ?? BOUNCE_SHADER.wetSpecularBoost,
        tuning?.wetRoadSheen ?? BOUNCE_SHADER.wetRoadSheen,
        tuning?.clearcoatGain ?? BOUNCE_SHADER.clearcoatGain
      ),
    },
    uBounceGroundArea: { value: new THREE.Vector4(0, 0, 1, 1) },
    uBounceGroundScale: { value: new THREE.Vector4(0, 0, 0.5, 0.5) },
    uBounceGroundOn: { value: 0 },
    uBounceStrength: { value: 0 },
    uBounceWetness: { value: 0.85 },
    uBounceFloorZ: { value: -3.4 },
  };
}

export function createBounceGpuVolume(volume) {
  const empty = volume.pageCols <= 0 || volume.pageRows <= 0;
  const iStride = empty ? 1 : volume.innerCells + 1;
  const dStride = empty ? 1 : volume.dirInnerCells + 1;
  const iWidth = empty ? 1 : volume.atlasCols * iStride;
  const iHeight = empty ? 1 : volume.atlasRows * iStride;
  const dWidth = empty ? 1 : volume.atlasCols * dStride;
  const dHeight = empty ? 1 : volume.atlasRows * dStride;
  const depth = empty ? 1 : volume.layerCount;
  const irradiance = make3DTexture(volume.irradianceData, iWidth, iHeight, depth, "bounce-light irradiance");
  const direction = make3DTexture(volume.directionData, dWidth, dHeight, depth, "bounce-light direction");
  const pages = makePageTexture(volume.pageData, Math.max(1, volume.pageCols), Math.max(1, volume.pageRows), "bounce-light pages");
  return {
    irradiance,
    direction,
    pages,
    ground: null,
    volume,
    dispose() {
      irradiance.dispose();
      direction.dispose();
      pages.dispose();
    },
  };
}

export function installBounceVolume(uniforms, volume, previous = null, keepStrength = false) {
  const gpu = createBounceGpuVolume(volume);
  const empty = volume.pageCols <= 0 || volume.pageRows <= 0;
  const iStride = empty ? 1 : volume.innerCells + 1;
  const dStride = empty ? 1 : volume.dirInnerCells + 1;
  if (!keepStrength) uniforms.uBounceStrength.value = 0;
  uniforms.uBounceIrradiance.value = gpu.irradiance;
  uniforms.uBounceDirection.value = gpu.direction;
  uniforms.uBouncePages.value = gpu.pages;
  uniforms.uBouncePageGrid.value.set(volume.minPageX, volume.minPageZ, volume.pageCols, volume.pageRows);
  uniforms.uBounceAtlas.value.set(volume.atlasCols, volume.atlasRows, iStride, dStride);
  uniforms.uBounceParams.value.set(volume.pageMetres, volume.maxIrradiance, empty ? 1 : volume.innerCells, empty ? 1 : volume.dirInnerCells);
  uniforms.uBounceHeights.value.set(volume.heights[0], volume.heights[1], volume.heights[2], volume.heights[3]);
  uniforms.uBounceFadeGains.value.x = volume.topFade[0];
  uniforms.uBounceFadeGains.value.y = volume.topFade[1];
  uniforms.uBounceGround.value = DUMMY_GROUND;
  uniforms.uBounceGroundOn.value = 0;
  if (previous) previous.dispose();
  return gpu;
}

export function setBounceStrength(uniforms, strength) {
  uniforms.uBounceStrength.value = Math.min(1, Math.max(0, strength));
}

export function setBounceWetness(uniforms, wetness) {
  uniforms.uBounceWetness.value = Math.min(1, Math.max(0, wetness));
}

/* ---------- Shared GLSL Chunk for Custom Shaders (Evolve XY-plane / Z-height bridge!) ---------- */

export const EVOLVE_BOUNCE_GLSL = `
uniform mediump sampler3D uBounceIrradiance;
uniform mediump sampler3D uBounceDirection;
uniform sampler2D uBouncePages;
uniform vec4 uBouncePageGrid;
uniform vec4 uBounceAtlas;
uniform vec4 uBounceParams;
uniform vec4 uBounceHeights;
uniform vec4 uBounceFadeGains;
uniform vec4 uBounceSpecGains;
uniform float uBounceStrength;
uniform float uBounceWetness;
uniform float uBounceFloorZ;

float bounceHeightLayer(float y) {
  if (y <= uBounceHeights.x) return 0.0;
  if (y <= uBounceHeights.y) return (y - uBounceHeights.x) / max(uBounceHeights.y - uBounceHeights.x, 1e-4);
  if (y <= uBounceHeights.z) return 1.0 + (y - uBounceHeights.y) / max(uBounceHeights.z - uBounceHeights.y, 1e-4);
  if (y <= uBounceHeights.w) return 2.0 + (y - uBounceHeights.z) / max(uBounceHeights.w - uBounceHeights.z, 1e-4);
  return 3.0;
}

float sampleBounceVolumeGpu(vec3 bPos, out vec4 irradTap, out vec4 dirTap) {
  irradTap = vec4(0.0);
  dirTap = vec4(0.5, 0.5, 0.5, 0.0);
  if (uBounceStrength <= ${BOUNCE_SHADER.minStrength.toFixed(3)}) return 0.0;
  if (uBouncePageGrid.z <= 0.0 || uBouncePageGrid.w <= 0.0) return 0.0;
  float relY = max(0.0, bPos.y);
  float topAtten = 1.0 - smoothstep(uBounceFadeGains.x, uBounceFadeGains.y, relY);
  if (topAtten <= ${BOUNCE_SHADER.minTopAtten.toFixed(4)}) return 0.0;
  vec2 pageF = floor(bPos.xz / uBounceParams.x);
  vec2 page = pageF - uBouncePageGrid.xy;
  if (any(lessThan(page, vec2(0.0))) || any(greaterThanEqual(page, uBouncePageGrid.zw))) return 0.0;
  vec4 slot = texelFetch(uBouncePages, ivec2(page), 0);
  if (slot.b < 0.5) return 0.0;
  vec2 slotOrigin = floor(slot.rg * 255.0 + 0.5);
  vec2 frac = clamp((bPos.xz - pageF * uBounceParams.x) / uBounceParams.x, vec2(0.0), vec2(1.0));
  vec2 irradSize = uBounceAtlas.xy * uBounceAtlas.z;
  vec2 dirSize = uBounceAtlas.xy * uBounceAtlas.w;
  vec2 irradUv = (slotOrigin * uBounceAtlas.z + 0.5 + frac * uBounceParams.z) / irradSize;
  vec2 dirUv = (slotOrigin * uBounceAtlas.w + 0.5 + frac * uBounceParams.w) / dirSize;
  float layerW = (bounceHeightLayer(relY) + 0.5) / ${BOUNCE_SHADER.layerCount.toFixed(1)};
  irradTap = texture(uBounceIrradiance, vec3(irradUv, layerW));
  dirTap = texture(uBounceDirection, vec3(dirUv, layerW));
  return topAtten;
}

// Evaluates baked 2.5D bounce-light diffuse + wet Fresnel specular for Evolve world coordinates (XY plane, Z elevation)
void evalEvolveBounce(
  vec3 worldPos,
  vec3 worldNormal,
  vec3 viewDirW,
  vec3 albedo,
  float roughness,
  float specWeight,
  out vec3 outDiffuse,
  out vec3 outSpecular
) {
  outDiffuse = vec3(0.0);
  outSpecular = vec3(0.0);
  if (uBounceStrength <= ${BOUNCE_SHADER.minStrength.toFixed(3)}) return;
  vec3 nW = normalize(worldNormal);
  vec3 bPos = vec3(worldPos.x, worldPos.z - uBounceFloorZ, worldPos.y);
  vec3 bNorm = vec3(nW.x, nW.z, nW.y);
  vec3 sampleAt = bPos + bNorm * mix(${BOUNCE_SHADER.sampleOffset.toFixed(2)}, ${BOUNCE_SHADER.groundSampleOffset.toFixed(2)}, abs(bNorm.y));
  vec4 irradTap;
  vec4 dirTap;
  float topAtten = sampleBounceVolumeGpu(sampleAt, irradTap, dirTap);
  if (topAtten <= ${BOUNCE_SHADER.minTopAtten.toFixed(4)}) return;
  vec3 irrad = irradTap.rgb * irradTap.rgb * uBounceParams.y * topAtten;
  vec3 dirVec = clamp((dirTap.rgb * 255.0 - 128.0) / 127.0, -1.0, 1.0);
  float dirLen = min(length(dirVec), 1.0);
  vec3 dominant = dirLen > ${BOUNCE_SHADER.minDirLen.toFixed(3)} ? dirVec / dirLen : vec3(0.0, 1.0, 0.0);
  float facing = max(0.0, dot(bNorm, dominant));
  float wrap = max(uBounceFadeGains.w, irradTap.a * ${BOUNCE_SHADER.bounceWrap.toFixed(2)});
  float diffuseWeight = mix(wrap, 1.0, mix(1.0 - dirLen, facing, dirLen));
  outDiffuse = irrad * diffuseWeight * albedo * (0.31830988 * uBounceFadeGains.z) * uBounceStrength;

  float smoothF = clamp(1.0 - roughness, 0.0, 1.0);
  float wetBoost = mix(1.0, uBounceSpecGains.y, uBounceWetness);
  vec3 bView = normalize(vec3(viewDirW.x, viewDirW.z, viewDirW.y));
  vec3 refl = reflect(-bView, bNorm);
  float specPow = mix(${BOUNCE_SHADER.specPowerMin.toFixed(1)}, ${BOUNCE_SHADER.specPowerMax.toFixed(1)}, smoothF);
  float specLobe = pow(max(dot(refl, dominant), 0.0), specPow);
  float specIso = mix(${BOUNCE_SHADER.specIsoFloor.toFixed(2)}, specLobe, dirLen);
  float fresnel = ${BOUNCE_SHADER.fresnelBase.toFixed(2)} + ${BOUNCE_SHADER.fresnelScale.toFixed(2)} * pow(max(1.0 - max(dot(bNorm, bView), 0.0), 0.0), ${BOUNCE_SHADER.fresnelPower.toFixed(1)});
  float upWet = smoothstep(${BOUNCE_SHADER.wetUpLow.toFixed(2)}, ${BOUNCE_SHADER.wetUpHigh.toFixed(2)}, bNorm.y) * uBounceWetness;
  float specScale = (smoothF * smoothF * uBounceSpecGains.x * wetBoost + upWet * smoothF * uBounceSpecGains.z) * fresnel * specWeight * uBounceStrength;
  outSpecular = irrad * mix(albedo, vec3(1.0), ${BOUNCE_SHADER.specTintMix.toFixed(2)}) * specIso * specScale;
}
`;
