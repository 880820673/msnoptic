import * as THREE from 'three';

type Point = { x: number; y: number; z: number };

export interface CaptureView {
  landmarks: Point[];
  texture: HTMLCanvasElement;
  aspect: number;
  yaw: number;
  mask?: HTMLCanvasElement | null;
}

export function measureScanPose(lm: Point[], aspect: number): { yaw: number; roll: number } {
  const a = lm[33];
  const b = lm[263];
  const x = (b.x - a.x) * aspect;
  const y = (a.y - b.y);
  return { yaw: Math.atan2((b.z - a.z) * aspect, Math.hypot(x, y)), roll: Math.atan2(y, x) };
}

type V2 = [number, number];
type Projector = { u: THREE.Vector3; v: THREE.Vector3; bias: THREE.Vector2; yaw: number; texture: THREE.CanvasTexture; rows: (V2 | null)[]; landmarks: Point[] };
const ROWS = 100;
const SIDES = 96;
const TOP = 2.5;
const BOTTOM = -4;
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;

/** Extend clean foreground colour into the soft matte without enlarging the matte itself. */
function foregroundTexture(ctx: CanvasRenderingContext2D, width: number, height: number, mask: Uint8ClampedArray): void {
  const image = ctx.getImageData(0, 0, width, height);
  const rgb = image.data;
  const nearest = new Int32Array(width * height).fill(-1);
  for (let i = 0; i < nearest.length; i++) {
    if (mask[i * 4 + 3] >= 240) nearest[i] = i;
  }
  const distance = (x: number, y: number, i: number) => (x - i % width) ** 2 + (y - Math.floor(i / width)) ** 2;
  for (const step of [1, -1]) {
    for (let y = step > 0 ? 0 : height - 1; y >= 0 && y < height; y += step) {
      for (let x = step > 0 ? 0 : width - 1; x >= 0 && x < width; x += step) {
        const i = y * width + x;
        if (nearest[i] === i || mask[i * 4 + 3] < 8) continue;
        let best = nearest[i];
        let bestDist = best < 0 ? Infinity : distance(x, y, best);
        const vertical = y - step >= 0 && y - step < height ? nearest[i - step * width] : -1;
        if (vertical >= 0) {
          const d = distance(x, y, vertical);
          if (d < bestDist) { best = vertical; bestDist = d; }
        }
        const horizontal = x - step >= 0 && x - step < width ? nearest[i - step] : -1;
        if (horizontal >= 0 && distance(x, y, horizontal) < bestDist) best = horizontal;
        nearest[i] = best;
      }
    }
  }
  const reach = Math.max(4, width * 0.035);
  for (let i = 0; i < nearest.length; i++) {
    const p = i * 4;
    const alpha = mask[p + 3];
    const source = nearest[i];
    if (source >= 0 && source !== i && distance(i % width, Math.floor(i / width), source) <= reach * reach) {
      const amount = 1 - smooth(alpha, 130, 240);
      for (let c = 0; c < 3; c++) rgb[p + c] = THREE.MathUtils.lerp(rgb[p + c], rgb[source * 4 + c], amount);
    }
    rgb[p + 3] = alpha;
  }
  ctx.putImageData(image, 0, 0);
}

function projector(view: CaptureView, neutralYaw: number): Projector {
  const { roll } = measureScanPose(view.landmarks, view.aspect);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const a = view.landmarks[33];
  const b = view.landmarks[263];
  const anchor = view.landmarks[168];
  const scale = Math.hypot((b.x - a.x) * view.aspect, b.y - a.y, (b.z - a.z) * view.aspect);
  if (!view.mask || !Number.isFinite(scale) || scale < 0.02) throw new Error('incomplete-scan');
  const yaw = view.yaw - neutralYaw;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const u = new THREE.Vector3(c * cy, -s, c * sy).multiplyScalar(scale / view.aspect);
  const v = new THREE.Vector3(s * cy, c, s * sy).multiplyScalar(scale);
  const bias = new THREE.Vector2(anchor.x, 1 - anchor.y);
  const canvas = document.createElement('canvas');
  canvas.width = view.texture.width;
  canvas.height = view.texture.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(view.mask, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(view.texture, 0, 0);
  foregroundTexture(ctx, canvas.width, canvas.height, pixels);
  const rows: (V2 | null)[] = [];
  for (let j = 0; j <= ROWS; j++) {
    const height = THREE.MathUtils.lerp(TOP, BOTTOM, j / ROWS);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = -210; i <= 210; i++) {
      const x = i / 50;
      const px = Math.floor((bias.x + (c * x - s * height) * scale / view.aspect) * canvas.width);
      const py = Math.floor((1 - bias.y - (s * x + c * height) * scale) * canvas.height);
      if (px < 0 || px >= canvas.width || py < 0 || py >= canvas.height) continue;
      if (pixels[(py * canvas.width + px) * 4 + 3] < 128) continue;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    rows.push(hi - lo > 0.08 ? [lo, hi] : null);
  }
  // Suppress isolated mask spikes without shrinking sustained silhouettes.
  const filtered = rows.map((row, i): V2 | null => {
    const before = rows[i - 1];
    const after = rows[i + 1];
    if (!before || !after) return row;
    if (!row) return [(before[0] + after[0]) / 2, (before[1] + after[1]) / 2];
    const median = (a: number, b: number, c: number) => a + b + c - Math.max(a, b, c) - Math.min(a, b, c);
    return [median(before[0], row[0], after[0]), median(before[1], row[1], after[1])];
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { u, v, bias, yaw, texture, rows: filtered, landmarks: view.landmarks };
}

function clip(poly: V2[], nx: number, nz: number, limit: number): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = a[0] * nx + a[1] * nz - limit;
    const db = b[0] * nx + b[1] * nz - limit;
    if (da <= 0) out.push(a);
    if ((da <= 0) !== (db <= 0)) {
      const t = da / (da - db);
      out.push([THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t)]);
    }
  }
  return out;
}

/** A silhouette hull for the head and shoulders, with a tracked facial surface on its front. */
export function buildMultiViewBust(front: CaptureView, sides: [CaptureView, CaptureView]) {
  const views: Projector[] = [];
  try {
    for (const capture of [front, ...sides]) views.push(projector(capture, front.yaw));
    return makeBust(front, views);
  } catch (error) {
    views.forEach((view) => view.texture.dispose());
    throw error;
  }
}

function makeBust(front: CaptureView, views: Projector[]) {
  const anchor = front.landmarks[168];
  const { roll } = measureScanPose(front.landmarks, front.aspect);
  const a = front.landmarks[33];
  const b = front.landmarks[263];
  const scale = Math.hypot((b.x - a.x) * front.aspect, b.y - a.y, (b.z - a.z) * front.aspect);
  const points = front.landmarks.map((p) => {
    const x = (p.x - anchor.x) * front.aspect / scale;
    const y = (anchor.y - p.y) / scale;
    return new THREE.Vector3(x * Math.cos(roll) + y * Math.sin(roll), y * Math.cos(roll) - x * Math.sin(roll),
      clamp((anchor.z - p.z) * front.aspect / scale, -0.85, 0.55));
  });
  // Align only relative depths from the other captures: x/y remain registered to the front image.
  const sideViews = views.slice(1);
  for (const [i, p] of points.entries()) {
    let z = p.z * 2;
    for (const view of sideViews) {
      const projectedU = view.u.dot(p) + view.bias.x;
      // The corrected side projection is more reliable for central landmarks than for the occluded cheek.
      const observed = view.landmarks[i]?.x;
      const k = view.u.z;
      z += observed == null || Math.abs(k) < 0.03 || Math.abs(p.x) > 0.45 ? p.z
        : clamp(p.z + (observed - projectedU) / k, p.z - 0.12, p.z + 0.12);
    }
    p.z = z / 4;
  }
  const tip = points[1];
  tip.z = Math.max(tip.z, points[4].z, 0.12);
  const faceY = (points[10].y + points[152].y) * 0.5;
  const faceX = (points[234].x + points[454].x) * 0.5;
  const faceH = Math.max(0.35, (points[10].y - points[152].y) * 0.5);
  const faceW = Math.max(0.35, (points[454].x - points[234].x) * 0.5);
  const nose = Math.max(tip.z, points[4].z);
  const firstHair = views[0].rows.findIndex((row, i, rows) => !!row && !!rows[i + 1] && !!rows[i + 2]);
  if (firstHair < 0) throw new Error('inconsistent-silhouettes');
  const hairTop = THREE.MathUtils.lerp(TOP, BOTTOM, firstHair / ROWS);
  const crownDepth = clamp((hairTop - points[10].y) * 0.48, 0, 0.42);
  const grid: THREE.Vector3[][] = [];
  let first = -1;
  let last = -1;
  for (let row = 0; row <= ROWS; row++) {
    const bounds = views.map((view) => view.rows[row]);
    const y = THREE.MathUtils.lerp(TOP, BOTTOM, row / ROWS);
    if (!bounds[0] || row < firstHair || (y < points[10].y && y > points[152].y - 0.35 && !bounds[1] && !bounds[2])) continue;
    // Three front-facing silhouettes do not constrain the full depth. Bound the hull
    // near the tracked face, tapering toward the crown and into the shoulders.
    const head = smooth(y, points[152].y - 0.45, points[152].y + 0.2);
    const crown = smooth(y, points[10].y, points[10].y + 0.7);
    const noseBand = Math.exp(-((y - tip.y) ** 2) / 0.11);
    let near = THREE.MathUtils.lerp(0.34, 0.12 + nose * noseBand * 0.9 - crown * 0.28, head);
    let far = THREE.MathUtils.lerp(-1.65, -1.75 + crown * 0.25, head);
    if (crownDepth > 0.08 && hairTop - y < crownDepth) {
      const center = (near + far) * 0.5;
      const t = clamp((hairTop - y) / crownDepth, 0, 1);
      const radius = (near - far) * 0.5 * Math.sqrt(0.035 + 0.965 * t * (2 - t));
      near = center + radius;
      far = center - radius;
    }
    let outline: V2[] = [[-4.2, far], [4.2, far], [4.2, near], [-4.2, near]];
    views.forEach((view, i) => {
      if (!bounds[i]) return;
      const x = Math.cos(view.yaw);
      const z = Math.sin(view.yaw);
      const slack = i === 0 ? 0.018 : 0.035 + 0.1 * (1 - head);
      outline = clip(clip(outline, x, z, bounds[i][1] + slack), -x, -z, -bounds[i][0] + slack);
    });
    if (outline.length < 3) continue;
    const cx = outline.reduce((sum, p) => sum + p[0], 0) / outline.length;
    const cz = outline.reduce((sum, p) => sum + p[1], 0) / outline.length;
    grid[row] = Array.from({ length: SIDES }, (_, j) => {
      const angle = j * Math.PI * 2 / SIDES;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      let r = 9;
      for (let k = 0; k < outline.length; k++) {
        const p = outline[k];
        const q = outline[(k + 1) % outline.length];
        const nx = q[1] - p[1];
        const nz = p[0] - q[0];
        const d = nx * dx + nz * dz;
        if (d > 1e-6) r = Math.min(r, (nx * (p[0] - cx) + nz * (p[1] - cz)) / d);
      }
      // Round the planar corners of the silhouette intersection before adding facial detail.
      const shoulder = 1 - head;
      const x = cx + r * dx * (1 - 0.045 * shoulder * dz * dz);
      let z = cz + r * dz * (1 - (0.08 + 0.13 * shoulder) * dx * dx);
      if (dz > 0) {
        const oval = Math.hypot((x - faceX) / faceW, (y - faceY) / faceH);
        const mix = (1 - smooth(oval, 0.72, 1.12)) * smooth(dz, 0.08, 0.55);
        if (mix > 0) {
          let sum = 0;
          let weight = 0;
          for (const p of points) {
            const d = (p.x - x) ** 2 + (p.y - y) ** 2;
            if (d > 0.06) continue;
            const w = (1 - d / 0.06) ** 2 / (0.0015 + d);
            sum += w * p.z;
            weight += w;
          }
          if (weight) {
            const tipInfluence = Math.exp(-((x - tip.x) ** 2 + (y - tip.y) ** 2) / 0.012);
            z = THREE.MathUtils.lerp(z, Math.max(sum / weight, (sum / weight) * (1 - tipInfluence) + nose * tipInfluence), mix);
          }
        }
      }
      return new THREE.Vector3(x, y, z);
    });
    if (first < 0) first = row;
    last = row;
  }
  if (first < 0 || last - first < 22 || first >= (TOP / (TOP - BOTTOM)) * ROWS || last <= (TOP / (TOP - BOTTOM)) * ROWS) {
    throw new Error('inconsistent-silhouettes');
  }
  for (let row = first + 1; row < last; row++) {
    if (grid[row]) continue;
    let next = row + 1;
    while (!grid[next]) next++;
    grid[row] = grid[row - 1].map((p, j) => p.clone().lerp(grid[next][j], 1 / (next - row + 1)));
  }
  const positions: number[] = [];
  const indices: number[] = [];
  const bounds = new THREE.Box3();
  for (let row = first; row <= last; row++) {
    for (let j = 0; j < SIDES; j++) {
      const ring = grid[row];
      const p = ring[j].clone().multiplyScalar(0.6)
        .addScaledVector(ring[(j + SIDES - 1) % SIDES], 0.2)
        .addScaledVector(ring[(j + 1) % SIDES], 0.2);
      // Smooth segmentation steps vertically without flattening the central facial relief.
      if (row > first && row < last) {
        const front = Math.cos(j * Math.PI * 2 / SIDES);
        const amount = 0.42 * (1 - smooth(front, 0.55, 0.95) * (1 - smooth(Math.abs(p.y - faceY) / faceH, 0.8, 1.15)));
        const adjacent = grid[row - 1][j].clone().lerp(grid[row + 1][j], 0.5);
        p.lerp(adjacent, amount);
      }
      positions.push(p.x, p.y, p.z);
      bounds.expandByPoint(p);
      if (row === last) continue;
      const i = (row - first) * SIDES + j;
      const next = (row - first) * SIDES + (j + 1) % SIDES;
      indices.push(i, i + SIDES, next, next, i + SIDES, next + SIDES);
    }
  }
  // Close the scan at both ends. Lift the narrow crown cap between sampled rows.
  for (const row of [first, last]) {
    const center = grid[row].reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(SIDES);
    if (row === first && crownDepth > 0.08) center.y += (TOP - BOTTOM) / ROWS * 0.65;
    const c = positions.length / 3;
    positions.push(center.x, center.y, center.z);
    bounds.expandByPoint(center);
    const start = (row - first) * SIDES;
    for (let j = 0; j < SIDES; j++) {
      const next = start + (j + 1) % SIDES;
      indices.push(c, row === first ? start + j : next, row === first ? next : start + j);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Captured pixels already contain illumination; keep their original exposure.
  const material = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, alphaTest: 0.018 });
  // Register each side photograph to the mesh around eyes, nose, cheeks and lips.
  // This is computed once per scan rather than evaluating landmarks per fragment.
  const anchors = [10, 33, 133, 159, 145, 263, 362, 386, 374, 168, 1, 4, 98, 327, 61, 291, 13, 14, 152, 50, 280, 234, 454];
  sideViews.forEach((view, index) => {
    const offsets = anchors.map((id) => {
      const p = points[id];
      const q = view.landmarks[id];
      return { p, u: clamp(q.x - view.u.dot(p) - view.bias.x, -0.07, 0.07),
        v: clamp(1 - q.y - view.v.dot(p) - view.bias.y, -0.07, 0.07) };
    });
    const uv = new Float32Array(positions.length / 3 * 2);
    const p = new THREE.Vector3();
    for (let i = 0; i < positions.length / 3; i++) {
      p.fromArray(positions, i * 3);
      let u = 0;
      let v = 0;
      let total = 0.12;
      for (const anchor of offsets) {
        const d = p.distanceToSquared(anchor.p);
        if (d >= 0.15) continue;
        const weight = (1 - d / 0.15) ** 2 / (0.008 + d);
        u += anchor.u * weight;
        v += anchor.v * weight;
        total += weight;
      }
      uv[i * 2] = view.u.dot(p) + view.bias.x + u / total;
      uv[i * 2 + 1] = view.v.dot(p) + view.bias.y + v / total;
    }
    geometry.setAttribute(`scanSide${index + 1}`, new THREE.BufferAttribute(uv, 2));
  });
  material.onBeforeCompile = (shader) => {
    const varyings = 'varying vec3 scanPosition; varying vec3 scanNormal; varying vec3 scanView; varying vec2 sideUV1, sideUV2;\n';
    shader.vertexShader = varyings + 'attribute vec2 scanSide1, scanSide2;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      scanPosition = position;
      scanNormal = normal;
      scanView = transpose(mat3(modelMatrix)) * (cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);
      sideUV1 = scanSide1;
      sideUV2 = scanSide2;`);
    let declarations = varyings + 'uniform float scanBase;\n';
    shader.uniforms['scanBase'] = { value: bounds.min.y };
    let sample = 'vec3 n = normalize(scanNormal); vec3 sight = normalize(scanView);\n';
    views.forEach((view, i) => {
      shader.uniforms[`scanImage${i}`] = { value: view.texture };
      if (i === 0) {
        shader.uniforms['scanU0'] = { value: view.u };
        shader.uniforms['scanV0'] = { value: view.v };
        shader.uniforms['scanBias0'] = { value: view.bias };
        declarations += 'uniform vec3 scanU0, scanV0; uniform vec2 scanBias0;\n';
      }
      shader.uniforms[`scanDir${i}`] = { value: new THREE.Vector3(-Math.sin(view.yaw), 0, Math.cos(view.yaw)) };
      declarations += `uniform sampler2D scanImage${i}; uniform vec3 scanDir${i};\n`;
      const uv = i === 0 ? 'vec2(dot(scanPosition, scanU0), dot(scanPosition, scanV0)) + scanBias0' : `sideUV${i}`;
      sample += `vec2 uv${i} = ${uv};
        vec4 tex${i} = texture2D(scanImage${i}, uv${i});
        float inside${i} = step(0.0, uv${i}.x) * step(uv${i}.x, 1.0) * step(0.0, uv${i}.y) * step(uv${i}.y, 1.0);
        float coverage${i} = smoothstep(0.24, 0.7, tex${i}.a) * inside${i};
        float facing${i} = smoothstep(-0.4, 0.8, dot(n, scanDir${i}));
        float match${i} = max(0.0, dot(sight, scanDir${i}));
        float priority${i} = coverage${i} * (0.45 + 0.55 * smoothstep(0.55, 0.95, tex${i}.a)) * (0.24 + 0.76 * facing${i}) * (0.12 + 0.88 * pow(match${i}, 12.0));\n`;
    });
    shader.fragmentShader = declarations + shader.fragmentShader.replace('#include <map_fragment>',
      sample + `float best = max(priority0, max(priority1, priority2));
        vec3 weights = vec3(priority0, priority1, priority2) / max(best, 0.00001);
        weights = pow(weights, vec3(5.0));
        diffuseColor.rgb = (tex0.rgb * weights.x + tex1.rgb * weights.y + tex2.rgb * weights.z) / max(dot(weights, vec3(1.0)), 0.00001);
        float coverage = max(coverage0, max(coverage1, coverage2));
        diffuseColor.a *= coverage * smoothstep(scanBase + 0.015, scanBase + 0.5, scanPosition.y);`);
  };
  return { geometry, material, points, bounds, textures: views.map((view) => view.texture) };
}
