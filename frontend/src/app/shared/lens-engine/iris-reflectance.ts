import { EyeGeometry } from './lens-types';
import { PixelImage } from './limbus-fit';

export interface IrisReflectanceEstimate {
  /** Relative luminance in linear light (0..1). Dark brown irises sit around 0.02–0.06, light blue/grey around 0.25–0.45. */
  luminance: number;
  /** Mean linear RGB reflectance of the natural iris (0..1). */
  color: [number, number, number];
  /** Number of iris pixels used after trimming highlights and deep shadows. */
  samples: number;
}

const SRGB_TO_LINEAR = (() => {
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lut[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return lut;
})();

/**
 * Estimates the natural iris reflectance from the visible annulus between the pupil and the
 * limbus, skipping corneal highlights and the eyelid/lash margins. The renderer uses this to
 * adapt lens pigment coverage and brightness to how dark the wearer's iris is: a dark iris
 * absorbs most of the light returning through the clear gaps of a printed lens, while a light
 * iris returns more of it and makes the same lens read lighter and more pastel.
 */
export function estimateIrisReflectance(pixels: PixelImage | null, eye: EyeGeometry): IrisReflectanceEstimate | null {
  if (!pixels) return null;
  const { data, width, height } = pixels;
  const cos = Math.cos(eye.rotation);
  const sin = Math.sin(eye.rotation);
  const rInner = Math.max(0.2, eye.pupilRadiusRatio + 0.14);
  const rOuter = 0.86;
  const lidTop = Math.max(eye.lidTop + 0.08, -0.9);
  const lidBottom = Math.min(eye.lidBottom - 0.08, 0.9);
  if (lidBottom <= lidTop) return null;

  const samples: Array<{ r: number; g: number; b: number; l: number }> = [];
  const stepsR = 6;
  const stepsA = 28;
  for (let ir = 0; ir < stepsR; ir++) {
    const rho = rInner + ((rOuter - rInner) * (ir + 0.5)) / stepsR;
    for (let ia = 0; ia < stepsA; ia++) {
      const ang = (ia / stepsA) * Math.PI * 2;
      const lx = rho * Math.cos(ang);
      const ly = rho * Math.sin(ang);
      if (ly < lidTop || ly > lidBottom) continue;
      const x = Math.round(eye.center.x + lx * eye.radii.x * cos - ly * eye.radii.y * sin);
      const y = Math.round(eye.center.y + lx * eye.radii.x * sin + ly * eye.radii.y * cos);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const idx = (y * width + x) * 4;
      const r = SRGB_TO_LINEAR[data[idx]];
      const g = SRGB_TO_LINEAR[data[idx + 1]];
      const b = SRGB_TO_LINEAR[data[idx + 2]];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      samples.push({ r, g, b, l });
    }
  }
  if (samples.length < 12) return null;

  // Trim the darkest 15% (lashes / deep shadow) and brightest 15% (specular highlights and reflections).
  const sorted = samples.map((s) => s.l).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.15)];
  const hi = sorted[Math.floor(sorted.length * 0.85)];
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let n = 0;
  for (const s of samples) {
    if (s.l < lo || s.l > hi) continue;
    sr += s.r;
    sg += s.g;
    sb += s.b;
    n++;
  }
  if (!n) return null;
  const color: [number, number, number] = [sr / n, sg / n, sb / n];
  const luminance = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
  return { luminance, color, samples: n };
}

/** Reference iris reflectance (linear luminance) of a mid-brown eye. */
export const IRIS_REFERENCE_LUMINANCE = 0.16;
