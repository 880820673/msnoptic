import { EyeGeometry } from './lens-types';

function alpha(ms: number, timeConstantMs: number): number {
  return 1 - Math.exp(-Math.max(0, ms) / Math.max(1, timeConstantMs));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Exponential smoothing for live camera frames. Still-image analysis bypasses
 * this filter entirely so uploaded photos stay pixel-exact.
 */
export class TemporalEyeFilter {
  private lastTime = 0;
  private previous: EyeGeometry[] = [];

  reset(): void {
    this.lastTime = 0;
    this.previous = [];
  }

  apply(eyes: EyeGeometry[], now: number, positionTau = 45, sizeTau = 80): EyeGeometry[] {
    const dt = this.lastTime ? now - this.lastTime : 0;
    const prev = this.previous;
    // Re-acquire quickly after a blink, a cut, or when the face moves across the frame.
    let jump = dt <= 0 || dt > 320 || prev.length !== eyes.length;
    if (!jump) {
      for (let i = 0; i < eyes.length; i++) {
        const d = Math.hypot(eyes[i].center.x - prev[i].center.x, eyes[i].center.y - prev[i].center.y);
        if (d > eyes[i].radii.x * 0.9) {
          jump = true;
          break;
        }
      }
    }
    this.lastTime = now;

    if (jump) {
      this.previous = eyes.map((e) => ({ ...e, center: { ...e.center }, radii: { ...e.radii } }));
      return eyes;
    }

    const pa = alpha(dt, positionTau);
    const sa = alpha(dt, sizeTau);
    const smoothed = eyes.map((eye, i) => {
      const p = prev[i];
      return {
        ...eye,
        center: {
          x: lerp(p.center.x, eye.center.x, pa),
          y: lerp(p.center.y, eye.center.y, pa)
        },
        radii: {
          x: lerp(p.radii.x, eye.radii.x, sa),
          y: lerp(p.radii.y, eye.radii.y, sa)
        },
        rotation: lerp(p.rotation, eye.rotation, pa),
        pupilRadiusRatio: lerp(p.pupilRadiusRatio, eye.pupilRadiusRatio, sa),
        lidTop: lerp(p.lidTop, eye.lidTop, sa),
        lidBottom: lerp(p.lidBottom, eye.lidBottom, sa),
        irisLuminance:
          typeof p.irisLuminance === 'number' && typeof eye.irisLuminance === 'number'
            ? lerp(p.irisLuminance, eye.irisLuminance, sa)
            : eye.irisLuminance
      };
    });
    this.previous = smoothed.map((e) => ({ ...e, center: { ...e.center }, radii: { ...e.radii } }));
    return smoothed;
  }
}
