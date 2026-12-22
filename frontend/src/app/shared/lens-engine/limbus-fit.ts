import { EyeGeometry, LensLandmark, Vec2 } from './lens-types';

export interface PixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

interface EyeSpec {
  side: 'image-left' | 'image-right';
  irisCenter: number;
  irisRing: [number, number, number, number];
  /** Corner landmark that sits on the left side of the image for this eye. */
  leftCorner: number;
  /** Corner landmark that sits on the right side of the image for this eye. */
  rightCorner: number;
  upperLid: number[];
  lowerLid: number[];
  upperLidCenter: number;
  lowerLidCenter: number;
}

/**
 * MediaPipe FaceMesh indices (canonical, non-mirrored image coordinates).
 * The iris ring 468..472 belongs to the subject's right eye (image left),
 * 473..477 to the subject's left eye (image right).
 */
const EYE_SPECS: EyeSpec[] = [
  {
    side: 'image-left',
    irisCenter: 468,
    irisRing: [469, 470, 471, 472],
    leftCorner: 33,
    rightCorner: 133,
    upperLid: [159, 160, 161, 158],
    lowerLid: [145, 144, 153, 154],
    upperLidCenter: 159,
    lowerLidCenter: 145
  },
  {
    side: 'image-right',
    irisCenter: 473,
    irisRing: [474, 475, 476, 477],
    leftCorner: 362,
    rightCorner: 263,
    upperLid: [386, 385, 387, 384],
    lowerLid: [374, 373, 380, 381],
    upperLidCenter: 386,
    lowerLidCenter: 374
  }
];

/** Local ray angles (degrees, 0 = image-right, positive = down) along the exposed sides of the iris. */
const LIMBUS_ANGLES_DEG = [-27, -14, 0, 14, 27, 153, 166, 180, 194, 207];
/** Pixel-space ray angles for the pupil (kept away from the eyelids). */
const PUPIL_ANGLES_DEG = [0, 38, 142, 180, 218, 322];

const R_MIN = 0.72;
const R_MAX = 1.34;
const R_STEPS = 31;
const PUPIL_RATIO_FALLBACK = 0.36;

function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

class LumaSampler {
  private readonly data: Uint8ClampedArray;
  private readonly width: number;
  private readonly height: number;

  constructor(image: PixelImage) {
    this.data = image.data;
    this.width = image.width;
    this.height = image.height;
  }

  private pixelLuma(x: number, y: number): number {
    const idx = (y * this.width + x) * 4;
    const d = this.data;
    return (0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]) / 255;
  }

  /** Bilinear luminance sample in image pixels, returns NaN outside the frame. */
  at(x: number, y: number): number {
    if (x < 0 || y < 0 || x > this.width - 1 || y > this.height - 1) return NaN;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, this.width - 1);
    const y1 = Math.min(y0 + 1, this.height - 1);
    const fx = x - x0;
    const fy = y - y0;
    const top = this.pixelLuma(x0, y0) * (1 - fx) + this.pixelLuma(x1, y0) * fx;
    const bottom = this.pixelLuma(x0, y1) * (1 - fx) + this.pixelLuma(x1, y1) * fx;
    return top * (1 - fy) + bottom * fy;
  }
}

function smoothProfile(values: number[], passes: number): number[] {
  let out = values.slice();
  for (let p = 0; p < passes; p++) {
    const next = out.slice();
    for (let i = 1; i < out.length - 1; i++) {
      next[i] = 0.25 * out[i - 1] + 0.5 * out[i] + 0.25 * out[i + 1];
    }
    out = next;
  }
  return out;
}

interface LocalRayPeak {
  /** Position of the strongest positive outward gradient, in profile sample units. */
  index: number;
  gradient: number;
  innerMean: number;
  outerMean: number;
}

/**
 * Finds the strongest positive radial gradient (dark inside -> bright outside).
 * Used for both the limbus (iris -> sclera) and the pupil (pupil -> iris) edges.
 */
function findOutwardEdge(profile: number[], stepSize: number, searchFrom: number, searchTo: number): LocalRayPeak | null {
  const n = profile.length;
  const from = clamp(searchFrom, 2, n - 4);
  const to = clamp(searchTo, 2, n - 4);
  if (to < from) return null;
  let best = -1;
  let bestGrad = 0;
  for (let i = from; i <= to; i++) {
    const grad = (profile[i + 1] - profile[i - 1]) / (2 * stepSize);
    if (grad > bestGrad) {
      bestGrad = grad;
      best = i;
    }
  }
  if (best < 0) return null;
  // Parabolic sub-sample interpolation around the peak.
  let peakIndex = best;
  const gPrev = (profile[best] - profile[best - 2]) / (2 * stepSize);
  const gNext = (profile[best + 2] - profile[best]) / (2 * stepSize);
  const denom = gPrev - 2 * bestGrad + gNext;
  if (Math.abs(denom) > 1e-6) {
    const offset = clamp((0.5 * (gPrev - gNext)) / denom, -1, 1);
    peakIndex = best + offset;
  }
  const innerLo = clamp(Math.floor(peakIndex) - 6, 0, n - 1);
  const innerHi = clamp(Math.floor(peakIndex) - 2, 0, n - 1);
  const outerLo = clamp(Math.ceil(peakIndex) + 2, 0, n - 1);
  const outerHi = clamp(Math.ceil(peakIndex) + 6, 0, n - 1);
  let innerSum = 0;
  let innerCount = 0;
  for (let i = innerLo; i <= innerHi; i++) {
    innerSum += profile[i];
    innerCount++;
  }
  let outerSum = 0;
  let outerCount = 0;
  for (let i = outerLo; i <= outerHi; i++) {
    outerSum += profile[i];
    outerCount++;
  }
  return {
    index: peakIndex,
    gradient: bestGrad,
    innerMean: innerCount ? innerSum / innerCount : 0,
    outerMean: outerCount ? outerSum / outerCount : 0
  };
}

function solveLinearSystem(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    }
    if (Math.abs(a[pivot][col]) < 1e-12) return null;
    if (pivot !== col) {
      const tmp = a[col];
      a[col] = a[pivot];
      a[pivot] = tmp;
    }
    const div = a[col][col];
    for (let c = col; c <= n; c++) a[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = a[r][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) a[r][c] -= factor * a[col][c];
    }
  }
  return a.map((row) => row[n]);
}

interface FitPoint {
  x: number;
  y: number;
  weight: number;
}

interface EllipseFitResult {
  cx: number;
  cy: number;
  a: number;
  b: number;
  rms: number;
}

/**
 * Weighted Gauss-Newton fit of an axis-aligned ellipse in the eye-local frame:
 *   ((x - cx) / a)^2 + ((y - cy) / b)^2 = 1
 * Parameters stay close to the landmark prior; the prior bounds make the fit
 * robust even when only a handful of rays found a clean limbus edge.
 */
function fitEllipse(points: FitPoint[], a0: number, b0: number): EllipseFitResult | null {
  if (points.length < 4) return null;
  let cx = 0;
  let cy = 0;
  let a = a0;
  let b = b0;
  let maxWeight = 0;
  for (const p of points) maxWeight = Math.max(maxWeight, p.weight);
  if (maxWeight <= 0) return null;

  let lastRms = Infinity;
  const damping = 0.035;
  for (let iter = 0; iter < 10; iter++) {
    const jtj: number[][] = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ];
    const jtr = [0, 0, 0, 0];
    let weightedResidual = 0;

    for (const pt of points) {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const ux = dx / a;
      const uy = dy / b;
      const q = Math.hypot(ux, uy);
      if (q < 1e-4) continue;
      const residual = q - 1;
      const w = pt.weight;
      weightedResidual += w * residual * residual;

      // d(q)/d(cx, cy, a, b)
      const jac = [-(ux / (q * a)), -(uy / (q * b)), -(ux * ux) / (q * a), -(uy * uy) / (q * b)];
      for (let r = 0; r < 4; r++) {
        jtr[r] += w * jac[r] * residual;
        for (let c = 0; c < 4; c++) {
          jtj[r][c] += w * jac[r] * jac[c];
        }
      }
    }

    const meanWeight = points.reduce((s, p) => s + p.weight, 0) / points.length || 1;
    // Scale-relative damping keeps the normal equations well-conditioned.
    jtj[0][0] += damping * meanWeight * 1;
    jtj[1][1] += damping * meanWeight * 1;
    jtj[2][2] += damping * meanWeight * 0.5;
    jtj[3][3] += damping * meanWeight * 0.5;

    const delta = solveLinearSystem(jtj, jtr.map((v) => -v));
    if (!delta) break;

    cx = clamp(cx + delta[0], -0.24 * a0, 0.24 * a0);
    cy = clamp(cy + delta[1], -0.26 * b0, 0.26 * b0);
    a = clamp(a + delta[2], 0.76 * a0, 1.28 * a0);
    b = clamp(b + delta[3], 0.74 * b0, 1.32 * b0);

    const rms = Math.sqrt(weightedResidual / points.length);
    if (Math.abs(lastRms - rms) < 1e-6) break;
    lastRms = rms;
  }

  const totalWeight = points.reduce((s, p) => s + p.weight, 0) || 1;
  let finalSum = 0;
  for (const pt of points) {
    const q = Math.hypot((pt.x - cx) / a, (pt.y - cy) / b);
    finalSum += pt.weight * (q - 1) * (q - 1);
  }
  const rms = Math.sqrt(finalSum / totalWeight);
  return { cx, cy, a, b, rms };
}

function refineLimbusFromPixels(
  sampler: LumaSampler,
  center: Vec2,
  axisU: Vec2,
  axisV: Vec2,
  a0: number,
  b0: number
): { fit: EllipseFitResult | null; ring: Vec2[]; points: Vec2[]; fitScore: number } {
  const step = (R_MAX - R_MIN) / (R_STEPS - 1);
  const fitPoints: FitPoint[] = [];
  const debugRing: Vec2[] = [];
  const fitPointsPx: Vec2[] = [];
  let goodRays = 0;
  let qualitySum = 0;

  for (const angleDeg of LIMBUS_ANGLES_DEG) {
    const phi = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    const raw: number[] = [];
    for (let i = 0; i < R_STEPS; i++) {
      const r = R_MIN + i * step;
      const px = center.x + axisU.x * a0 * r * cos + axisV.x * b0 * r * sin;
      const py = center.y + axisU.y * a0 * r * cos + axisV.y * b0 * r * sin;
      raw.push(sampler.at(px, py));
    }
    if (raw.some((v) => Number.isNaN(v))) continue;
    const profile = smoothProfile(raw, 2);
    const peak = findOutwardEdge(profile, step, 3, R_STEPS - 5);
    if (!peak) continue;
    if (peak.gradient < 0.35) continue;
    if (peak.outerMean - peak.innerMean < 0.02) continue;

    const rPeak = R_MIN + peak.index * step;
    const x = a0 * rPeak * cos;
    const y = b0 * rPeak * sin;
    // Convert the local-frame offset back into a pixel-space debug point.
    const px = center.x + axisU.x * x + axisV.x * y;
    const py = center.y + axisU.y * x + axisV.y * y;
    debugRing.push({ x: px, y: py });
    fitPointsPx.push({ x: px, y: py });

    const contrast = clamp((peak.outerMean - peak.innerMean) / 0.25, 0, 1.5);
    const weight = clamp(peak.gradient, 0, 4) * (0.4 + 0.6 * contrast);
    fitPoints.push({ x, y, weight });
    const rayQuality = clamp(peak.gradient / 2.2, 0, 1);
    qualitySum += rayQuality;
    if (rayQuality > 0.2) goodRays++;
  }

  const rayCount = LIMBUS_ANGLES_DEG.length;
  if (fitPoints.length < 4 || goodRays < 3) {
    return { fit: null, ring: [], points: fitPointsPx, fitScore: 0 };
  }

  const fit = fitEllipse(fitPoints, a0, b0);
  if (!fit) return { fit: null, ring: [], points: fitPointsPx, fitScore: 0 };

  const consistency = clamp(1 - fit.rms / 0.09, 0, 1);
  const coverage = clamp(fitPoints.length / rayCount + 0.25, 0, 1);
  const quality = qualitySum / rayCount;
  const fitScore = clamp(0.55 * consistency + 0.25 * quality + 0.2 * coverage, 0, 1);
  return { fit, ring: debugRing, points: fitPointsPx, fitScore };
}

function refinePupilFromPixels(
  sampler: LumaSampler,
  center: Vec2,
  a: number,
  b: number
): number {
  const rMin = 0.2 * a;
  const rMax = 0.54 * a;
  const step = (rMax - rMin) / 24;
  const radii: number[] = [];
  for (const angleDeg of PUPIL_ANGLES_DEG) {
    const phi = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    const raw: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const r = rMin + i * step;
      raw.push(sampler.at(center.x + cos * r, center.y + sin * r));
    }
    if (raw.some((v) => Number.isNaN(v))) continue;
    const profile = smoothProfile(raw, 2);
    const peak = findOutwardEdge(profile, step, 2, 22);
    if (!peak) continue;
    if (peak.gradient < 0.25) continue;
    if (peak.outerMean - peak.innerMean < 0.015) continue;
    const r = rMin + peak.index * step;
    radii.push(r / a);
  }
  if (radii.length < 2) return PUPIL_RATIO_FALLBACK;
  radii.sort((x, y) => x - y);
  const median = radii[Math.floor(radii.length / 2)];
  return clamp(median, 0.24, 0.5);
}

function synthesizeFallbackGeometry(spec: EyeSpec, landmarks: LensLandmark[], width: number, height: number): EyeGeometry {
  const left: Vec2 = { x: landmarks[spec.leftCorner].x * width, y: landmarks[spec.leftCorner].y * height };
  const right: Vec2 = { x: landmarks[spec.rightCorner].x * width, y: landmarks[spec.rightCorner].y * height };
  const upper: Vec2 = { x: landmarks[spec.upperLidCenter].x * width, y: landmarks[spec.upperLidCenter].y * height };
  const lower: Vec2 = { x: landmarks[spec.lowerLidCenter].x * width, y: landmarks[spec.lowerLidCenter].y * height };
  const center: Vec2 = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const eyeWidth = Math.max(1, Math.hypot(dx, dy));
  const rotation = Math.atan2(dy, dx);
  const radius = 0.22 * eyeWidth;
  const ring: Vec2[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ring.push({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
  }
  const axisV: Vec2 = { x: -Math.sin(rotation), y: Math.cos(rotation) };
  const project = (p: Vec2): number => ((p.x - center.x) * axisV.x + (p.y - center.y) * axisV.y) / radius;
  let lidTop = -1.5;
  let lidBottom = 1.5;
  for (const idx of spec.upperLid) {
    const p = { x: landmarks[idx].x * width, y: landmarks[idx].y * height };
    lidTop = Math.min(lidTop, project(p));
  }
  for (const idx of spec.lowerLid) {
    const p = { x: landmarks[idx].x * width, y: landmarks[idx].y * height };
    lidBottom = Math.max(lidBottom, project(p));
  }
  lidTop = clamp(lidTop, -1.5, -0.35);
  lidBottom = clamp(lidBottom, 0.35, 1.5);
  const eyeAspect = Math.abs(lower.y - upper.y) / eyeWidth;
  return {
    side: spec.side,
    center,
    radii: { x: radius, y: radius },
    rotation,
    pupilRadiusRatio: PUPIL_RATIO_FALLBACK,
    lidTop,
    lidBottom,
    landmarkCenter: { ...center },
    landmarkRadii: { x: radius, y: radius },
    landmarkRotation: rotation,
    landmarkRing: ring,
    refined: false,
    fitScore: 0,
    fitPoints: [],
    eyeAspect,
    eyeWidthPx: eyeWidth,
    irisDiameterPx: radius * 2,
    upperLid: upper,
    lowerLid: lower,
    innerCorner: { ...left },
    outerCorner: { ...right }
  };
}

function buildGeometry(
  spec: EyeSpec,
  landmarks: LensLandmark[],
  pixels: PixelImage | null,
  width: number,
  height: number,
  hasIrisLandmarks: boolean
): EyeGeometry | null {
  const toPx = (idx: number): Vec2 => ({ x: landmarks[idx].x * width, y: landmarks[idx].y * height });
  const leftCorner = toPx(spec.leftCorner);
  const rightCorner = toPx(spec.rightCorner);
  const upperLid = toPx(spec.upperLidCenter);
  const lowerLid = toPx(spec.lowerLidCenter);
  const eyeWidthPx = Math.max(1, dist(leftCorner, rightCorner));
  const eyeAspect = Math.abs(lowerLid.y - upperLid.y) / eyeWidthPx;

  if (!hasIrisLandmarks) {
    const fb = synthesizeFallbackGeometry(spec, landmarks, width, height);
    fb.eyeAspect = eyeAspect;
    fb.upperLid = upperLid;
    fb.lowerLid = lowerLid;
    return fb;
  }

  // Eye axis always points toward image-right so local +y is "down" for both eyes.
  const axisUx = (rightCorner.x - leftCorner.x) / eyeWidthPx;
  const axisUy = (rightCorner.y - leftCorner.y) / eyeWidthPx;
  const axisU: Vec2 = { x: axisUx, y: axisUy };
  const axisV: Vec2 = { x: -axisUy, y: axisUx };
  const rotation = Math.atan2(axisUy, axisUx);

  const ringPts: Vec2[] = spec.irisRing.map(toPx);
  const centerLandmark = toPx(spec.irisCenter);
  // Use the mean of the ring and the center landmark: MediaPipe's ring can jitter during blinks.
  let lxSum = 0;
  let lySum = 0;
  const localRing: Array<{ x: number; y: number }> = [];
  for (const p of ringPts) {
    const dx = p.x - centerLandmark.x;
    const dy = p.y - centerLandmark.y;
    const x = dx * axisU.x + dy * axisU.y;
    const y = dx * axisV.x + dy * axisV.y;
    localRing.push({ x, y });
    lxSum += x;
    lySum += y;
  }
  const meanOffsetX = lxSum / ringPts.length;
  const meanOffsetY = lySum / ringPts.length;
  const lmCenter: Vec2 = {
    x: centerLandmark.x + axisU.x * meanOffsetX + axisV.x * meanOffsetY,
    y: centerLandmark.y + axisU.y * meanOffsetX + axisV.y * meanOffsetY
  };
  let rxLand = 0;
  let ryLand = 0;
  for (const p of localRing) {
    rxLand = Math.max(rxLand, Math.abs(p.x));
    ryLand = Math.max(ryLand, Math.abs(p.y));
  }
  // Ring points are not guaranteed to be ordered; fall back to RMS extents if degenerate.
  if (rxLand < 2 || ryLand < 2) {
    rxLand = Math.sqrt(localRing.reduce((s, p) => s + p.x * p.x, 0) / localRing.length) * 1.15;
    ryLand = Math.sqrt(localRing.reduce((s, p) => s + p.y * p.y, 0) / localRing.length) * 1.15;
  }
  // Keep the prior within plausible iris/eye proportions.
  rxLand = clamp(rxLand, 0.1 * eyeWidthPx, 0.32 * eyeWidthPx);
  ryLand = clamp(ryLand, 0.06 * eyeWidthPx, 0.32 * eyeWidthPx);

  let finalCenter: Vec2 = { ...lmCenter };
  let finalA = rxLand;
  let finalB = ryLand;
  let refined = false;
  let fitScore = 0;
  let fitPoints: Vec2[] = [];
  let landmarkRing = ringPts;

  if (pixels && pixels.width > 0 && pixels.height > 0) {
    const sampler = new LumaSampler(pixels);
    const result = refineLimbusFromPixels(sampler, lmCenter, axisU, axisV, rxLand, ryLand);
    fitPoints = result.points;
    fitScore = result.fitScore;
    if (result.fit && result.fitScore >= 0.3) {
      refined = true;
      finalA = result.fit.a;
      finalB = result.fit.b;
      finalCenter = {
        x: lmCenter.x + axisU.x * result.fit.cx + axisV.x * result.fit.cy,
        y: lmCenter.y + axisU.y * result.fit.cx + axisV.y * result.fit.cy
      };
      if (result.ring.length >= 4) landmarkRing = result.ring;
    }
  }

  let pupilRatio = PUPIL_RATIO_FALLBACK;
  if (pixels && pixels.width > 0 && pixels.height > 0) {
    const sampler = new LumaSampler(pixels);
    pupilRatio = refinePupilFromPixels(sampler, finalCenter, finalA, finalB);
  }

  // Eyelid bounds measured in normalized limbus units (limbus radius = 1).
  const projectLid = (p: Vec2): { x: number; y: number } => {
    const dx = p.x - finalCenter.x;
    const dy = p.y - finalCenter.y;
    return {
      x: (dx * axisU.x + dy * axisU.y) / finalA,
      y: (dx * axisV.x + dy * axisV.y) / finalB
    };
  };
  let lidTop = 1.5;
  let lidBottom = -1.5;
  for (const idx of spec.upperLid) {
    lidTop = Math.min(lidTop, projectLid(toPx(idx)).y);
  }
  for (const idx of spec.lowerLid) {
    lidBottom = Math.max(lidBottom, projectLid(toPx(idx)).y);
  }
  lidTop = clamp(lidTop, -1.5, -0.35);
  lidBottom = clamp(lidBottom, 0.35, 1.5);

  return {
    side: spec.side,
    center: finalCenter,
    radii: { x: finalA, y: finalB },
    rotation,
    pupilRadiusRatio: pupilRatio,
    lidTop,
    lidBottom,
    landmarkCenter: lmCenter,
    landmarkRadii: { x: rxLand, y: ryLand },
    landmarkRotation: rotation,
    landmarkRing,
    refined,
    fitScore,
    fitPoints,
    eyeAspect,
    eyeWidthPx,
    irisDiameterPx: finalA * 2,
    upperLid,
    lowerLid,
    // Image-left eye: 33 is the outer (temporal) corner, 133 the inner one.
    // Image-right eye: 362 is the inner corner, 263 the outer one.
    innerCorner: spec.side === 'image-left' ? rightCorner : leftCorner,
    outerCorner: spec.side === 'image-left' ? leftCorner : rightCorner
  };
}

/**
 * Builds limbus + pupil + eyelid geometry for both eyes.
 *
 * When `pixels` is provided the landmark ellipses are refined against the
 * actual image gradients (limbus ring and pupil edge). If the refinement is not
 * confident the landmark estimate is kept and `refined` stays false.
 */
export function computeEyeGeometry(
  landmarks: LensLandmark[],
  pixels: PixelImage | null,
  width: number,
  height: number
): EyeGeometry[] {
  if (!landmarks || landmarks.length < 468) return [];
  const hasIris = landmarks.length >= 478 && !!landmarks[468] && !!landmarks[473];
  const eyes: EyeGeometry[] = [];
  for (const spec of EYE_SPECS) {
    const eye = buildGeometry(spec, landmarks, pixels, width, height, hasIris);
    if (eye) eyes.push(eye);
  }
  return eyes;
}

/** Pixel-space debug helper: point on the limbus ellipse at a local angle. */
export function eyeLocalToPixel(eye: EyeGeometry, lx: number, ly: number, center = eye.center, radii = eye.radii): Vec2 {
  const cos = Math.cos(eye.rotation);
  const sin = Math.sin(eye.rotation);
  const x = lx * radii.x;
  const y = ly * radii.y;
  return {
    x: center.x + cos * x - sin * y,
    y: center.y + sin * x + cos * y
  };
}
