import { EyeGeometry, LensLandmark, QualityIssue, QualityReport } from './lens-types';

export interface FrameStats {
  brightness: number;
  contrast: number;
  sharpness: number;
}

export interface QualityThresholds {
  minBrightness: number;
  maxBrightness: number;
  minContrast: number;
  minSharpness: number;
  /** Below this iris diameter the fit is rejected (error). */
  minIrisDiameterPx: number;
  /** Below this iris diameter the fit is accepted with a warning. */
  warnIrisDiameterPx: number;
  maxYawDeg: number;
  warnYawDeg: number;
  minEyeAspect: number;
  warnEyeAspect: number;
}

export const DEFAULT_QUALITY_THRESHOLDS: QualityThresholds = {
  minBrightness: 0.2,
  maxBrightness: 0.9,
  minContrast: 0.09,
  minSharpness: 0.0006,
  minIrisDiameterPx: 16,
  warnIrisDiameterPx: 22,
  maxYawDeg: 20,
  warnYawDeg: 12,
  minEyeAspect: 0.13,
  warnEyeAspect: 0.17
};

/** Thumbnail analysis canvas is scaled so its longest edge is this many pixels. */
export const ANALYSIS_MAX_EDGE = 256;

/**
 * Computes brightness, contrast (luma std-dev) and sharpness (variance of the
 * 4-neighbour Laplacian) from a small RGBA thumbnail.
 */
export function computeFrameStats(data: Uint8ClampedArray, width: number, height: number): FrameStats {
  const luma = new Float32Array(width * height);
  let sum = 0;
  let sumSq = 0;
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    const v = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
    luma[i] = v;
    sum += v;
    sumSq += v * v;
  }
  const n = luma.length || 1;
  const brightness = sum / n;
  const contrast = Math.sqrt(Math.max(0, sumSq / n - brightness * brightness));

  let lapSum = 0;
  let lapSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const lap = 4 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - width] - luma[idx + width];
      lapSum += lap;
      lapSq += lap * lap;
      count++;
    }
  }
  const meanLap = count ? lapSum / count : 0;
  const sharpness = count ? Math.max(0, lapSq / count - meanLap * meanLap) : 0;
  return { brightness, contrast, sharpness };
}

/**
 * Estimates head yaw in degrees from cheek landmarks (234 / 454) using the
 * depth component of the FaceMesh landmarks. Frontal faces are near zero.
 */
export function estimateYawDeg(landmarks: LensLandmark[]): number {
  if (!landmarks || landmarks.length < 455) return 0;
  const left = landmarks[234];
  const right = landmarks[454];
  // x and z share the image-width scale in MediaPipe; y is irrelevant for yaw.
  const dx = right.x - left.x;
  const dz = right.z - left.z;
  if (Math.abs(dx) < 1e-5 && Math.abs(dz) < 1e-5) return 0;
  return (Math.atan2(dz, dx) * 180) / Math.PI;
}

export interface AssessQualityInput {
  landmarks: LensLandmark[];
  eyes: EyeGeometry[];
  stats: FrameStats | null;
  refineAvailable: boolean;
  skipSharpness?: boolean;
  thresholds?: QualityThresholds;
}

export function assessQuality(input: AssessQualityInput): QualityReport {
  const t = input.thresholds || DEFAULT_QUALITY_THRESHOLDS;
  const stats = input.stats || null;
  const eyes = input.eyes || [];
  const issues: QualityIssue[] = [];
  const faceDetected = !!input.landmarks && input.landmarks.length >= 468;
  const bothEyesDetected = faceDetected && eyes.length === 2;

  if (!faceDetected) {
    issues.push({
      code: 'no-face',
      severity: 'error',
      message: 'چهره‌ای در تصویر پیدا نشد. تصویر باید روبه‌رو، با نور کافی و بدون بریدگی صورت باشد.'
    });
  } else if (!bothEyesDetected) {
    issues.push({
      code: 'eyes-missing',
      severity: 'error',
      message: 'هر دو چشم تشخیص داده نشدند. از تصویری استفاده کنید که هر دو چشم کامل دیده شوند.'
    });
  }

  const yawDeg = faceDetected ? estimateYawDeg(input.landmarks) : 0;
  const absYaw = Math.abs(yawDeg);
  if (faceDetected && absYaw > t.maxYawDeg) {
    issues.push({
      code: 'yaw',
      severity: 'error',
      message: 'صورت بیش از حد چرخیده است. برای دقت مناسب، روبه‌روی دوربین عکس بگیرید.'
    });
  } else if (faceDetected && absYaw > t.warnYawDeg) {
    issues.push({
      code: 'yaw-warn',
      severity: 'warn',
      message: 'صورت کمی چرخیده است؛ نتیجه ممکن است با تغییر زاویه کمی متفاوت شود.'
    });
  }

  let minAspect = 1;
  let maxAspect = 0;
  let aspectSum = 0;
  let minDiameter = Infinity;
  let diameterSum = 0;
  for (const eye of eyes) {
    minAspect = Math.min(minAspect, eye.eyeAspect);
    maxAspect = Math.max(maxAspect, eye.eyeAspect);
    aspectSum += eye.eyeAspect;
    minDiameter = Math.min(minDiameter, eye.irisDiameterPx);
    diameterSum += eye.irisDiameterPx;
  }
  const eyeOpenness = eyes.length ? aspectSum / eyes.length : 0;
  const irisDiameterPx = eyes.length ? diameterSum / eyes.length : 0;
  const minIrisDiameterPx = eyes.length ? minDiameter : 0;
  const bothEyesOpen = eyes.length === 2 && minAspect >= t.minEyeAspect;

  if (bothEyesDetected && minAspect < t.minEyeAspect) {
    issues.push({
      code: 'eyes-closed',
      severity: 'error',
      message: 'چشم‌ها بسته یا نیمه‌بسته‌اند. برای تست لنز، تصویری با چشم‌های کاملاً باز انتخاب کنید.'
    });
  } else if (bothEyesDetected && minAspect < t.warnEyeAspect) {
    issues.push({
      code: 'eyes-narrow',
      severity: 'warn',
      message: 'چشم‌ها کمی جمع شده‌اند؛ ممکن است بخشی از لنز توسط پلک پوشیده شود.'
    });
  }

  if (bothEyesDetected && minIrisDiameterPx < t.minIrisDiameterPx) {
    issues.push({
      code: 'iris-small',
      severity: 'error',
      message: 'اندازهٔ عنبیه در تصویر برای تشخیص دقیق کافی نیست. تصویر نزدیک‌تر یا با کیفیت بالاتر بگیرید.'
    });
  } else if (bothEyesDetected && minIrisDiameterPx < t.warnIrisDiameterPx) {
    issues.push({
      code: 'iris-small-warn',
      severity: 'warn',
      message: 'عنبیه در تصویر کوچک است؛ دقت برازش ممکن است کاهش یابد. عکس نزدیک‌تر نتیجهٔ دقیق‌تری می‌دهد.'
    });
  }

  // One eye with a confident limbus fit while the other has none indicates
  // occlusion (hair, strong reflection, shadow) or a detection outlier.
  if (bothEyesDetected && input.refineAvailable) {
    const confident = eyes.some((e) => e.refined && e.fitScore >= 0.5);
    const weak = eyes.some((e) => !e.refined || e.fitScore < 0.2);
    if (confident && weak) {
      issues.push({
        code: 'iris-occluded',
        severity: 'error',
        message: 'مرز عنبیه در یکی از چشم‌ها با اطمینان پایین تشخیص داده شد؛ احتمال پوشیدگی با مو، بازتاب شدید نور یا سایه روی چشم وجود دارد.'
      });
    }
  }

  if (stats) {
    if (stats.brightness < t.minBrightness) {
      issues.push({
        code: 'dark',
        severity: 'error',
        message: 'تصویر بسیار تاریک است. با نور کافی و یکنواخت (مثلاً نور پنجره یا رینگ‌لایت) عکس بگیرید.'
      });
    } else if (stats.brightness > t.maxBrightness) {
      issues.push({
        code: 'overexposed',
        severity: 'error',
        message: 'تصویر بیش از حد روشن است و جزئیات عنبیه از بین رفته. نور مستقیم را کم کنید.'
      });
    }
    if (stats.contrast < t.minContrast) {
      issues.push({
        code: 'low-contrast',
        severity: 'warn',
        message: 'کنتراست تصویر پایین است؛ احتمال خطا در تشخیص مرز عنبیه افزایش می‌یابد.'
      });
    }
    if (!input.skipSharpness && stats.sharpness < t.minSharpness) {
      issues.push({
        code: 'blurry',
        severity: 'error',
        message: 'تصویر تار یا دارای لرزش است. دوربین را ثابت نگه دارید و دوباره عکس بگیرید.'
      });
    }
  }

  if (faceDetected && !input.refineAvailable) {
    issues.push({
      code: 'landmark-fallback',
      severity: 'info',
      message: 'نقاط داخلی عنبیه از مدل در دسترس نبود؛ موقعیت چشم‌ها با تخمین هندسی و برازش تصویری محاسبه شد.'
    });
  }

  const pass = issues.every((i) => i.severity !== 'error');
  return {
    pass,
    issues,
    brightness: stats ? stats.brightness : 0,
    contrast: stats ? stats.contrast : 0,
    sharpness: stats ? stats.sharpness : 0,
    irisDiameterPx,
    minIrisDiameterPx,
    yawDeg,
    eyeOpenness,
    bothEyesOpen,
    faceDetected,
    bothEyesDetected,
    refineAvailable: input.refineAvailable
  };
}
