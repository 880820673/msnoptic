import { IrisTracker } from './iris-tracker';
import { estimateIrisReflectance } from './iris-reflectance';
import { computeEyeGeometry, PixelImage } from './limbus-fit';
import { ANALYSIS_MAX_EDGE, assessQuality, computeFrameStats, FrameStats } from './quality-gate';
import { TemporalEyeFilter } from './temporal-filter';
import { AnalyzeOptions, LensFrameAnalysis, LensLandmark, QualityReport } from './lens-types';

export type EngineSource = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

export interface FrameSize {
  width: number;
  height: number;
}

export function getSourceSize(source: EngineSource): FrameSize {
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  const canvas = source as HTMLCanvasElement;
  return { width: canvas.width, height: canvas.height };
}

function emptyReport(faceDetected: boolean): QualityReport {
  return {
    pass: false,
    issues: faceDetected
      ? []
      : [
          {
            code: 'no-face',
            severity: 'error',
            message: 'چهره‌ای در تصویر پیدا نشد. تصویر باید روبه‌رو، با نور کافی و بدون بریدگی صورت باشد.'
          }
        ],
    brightness: 0,
    contrast: 0,
    sharpness: 0,
    irisDiameterPx: 0,
    minIrisDiameterPx: 0,
    yawDeg: 0,
    eyeOpenness: 0,
    bothEyesOpen: false,
    faceDetected,
    bothEyesDetected: false,
    refineAvailable: false
  };
}

/**
 * Framework-agnostic lens try-on engine.
 *
 * Pipeline: MediaPipe FaceMesh (refineLandmarks) -> iris/limbus/pupil geometry
 * with image-based limbus refinement -> quality gate -> optional temporal
 * smoothing (live video only). Rendering is handled separately by LensRenderer.
 */
export class LensEngine {
  private readonly tracker = new IrisTracker();
  private readonly workCanvas = document.createElement('canvas');
  private readonly workCtx: CanvasRenderingContext2D | null;
  private readonly thumbCanvas = document.createElement('canvas');
  private readonly thumbCtx: CanvasRenderingContext2D | null;
  private readonly filter = new TemporalEyeFilter();
  private initPromise: Promise<void> | null = null;
  private liveTrackingActive = false;

  constructor() {
    this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });
    this.thumbCtx = this.thumbCanvas.getContext('2d', { willReadFrequently: true });
  }

  get initialized(): boolean {
    return this.tracker.ready;
  }

  get refineRequested(): boolean {
    return this.tracker.returnsIrisLandmarks;
  }

  get lastLandmarkCount(): number {
    return this.tracker.lastLandmarkCount;
  }

  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.tracker.init().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  resetTemporal(): void {
    this.filter.reset();
    this.liveTrackingActive = false;
  }

  async analyze(source: EngineSource, options: AnalyzeOptions & { temporal?: boolean } = {}): Promise<LensFrameAnalysis> {
    const t0 = performance.now();
    const size = getSourceSize(source);
    if (!size.width || !size.height || !this.workCtx || !this.thumbCtx) {
      return {
        eyes: [],
        quality: { ...emptyReport(false), refineAvailable: this.tracker.returnsIrisLandmarks },
        landmarkCount: 0,
        refineEnabled: this.tracker.returnsIrisLandmarks,
        timeline: { detectMs: 0, geometryMs: 0, qualityMs: 0, totalMs: performance.now() - t0 }
      };
    }

    // Still photos always reset tracking so every image is detected fresh.
    // Live video only resets on its first frame, then tracks frame to frame.
    const resetTracking = !options.temporal || !this.liveTrackingActive;
    this.liveTrackingActive = !!options.temporal;
    const detection = await this.tracker.detect(source, 15000, resetTracking);
    const t1 = performance.now();
    const landmarks: LensLandmark[] | null = detection.landmarks;
    const refineAvailable = !!landmarks && landmarks.length >= 478;

    if (!landmarks || landmarks.length < 468) {
      this.filter.reset();
      return {
        eyes: [],
        quality: { ...emptyReport(false), refineAvailable },
        landmarkCount: detection.landmarkCount,
        refineEnabled: refineAvailable,
        timeline: { detectMs: t1 - t0, geometryMs: 0, qualityMs: 0, totalMs: performance.now() - t0 }
      };
    }

    // Draw the exact frame MediaPipe analysed and read its pixels for limbus fit.
    this.workCanvas.width = size.width;
    this.workCanvas.height = size.height;
    this.workCtx.drawImage(source, 0, 0, size.width, size.height);
    const pixels: PixelImage = {
      data: this.workCtx.getImageData(0, 0, size.width, size.height).data,
      width: size.width,
      height: size.height
    };
    let eyes = computeEyeGeometry(landmarks, pixels, size.width, size.height);
    for (const eye of eyes) {
      const estimate = estimateIrisReflectance(pixels, eye);
      if (estimate) {
        eye.irisLuminance = estimate.luminance;
        eye.irisColor = estimate.color;
      }
    }
    const t2 = performance.now();

    // Small thumbnail for exposure / contrast / sharpness metrics.
    const scale = Math.min(1, ANALYSIS_MAX_EDGE / Math.max(size.width, size.height));
    const tw = Math.max(8, Math.round(size.width * scale));
    const th = Math.max(8, Math.round(size.height * scale));
    this.thumbCanvas.width = tw;
    this.thumbCanvas.height = th;
    this.thumbCtx.drawImage(source, 0, 0, tw, th);
    const thumbData = this.thumbCtx.getImageData(0, 0, tw, th).data;
    const stats: FrameStats = computeFrameStats(thumbData, tw, th);

    const quality = assessQuality({
      landmarks,
      eyes,
      stats,
      refineAvailable,
      skipSharpness: options.skipQuality
    });
    const t3 = performance.now();

    if (options.temporal) {
      eyes = this.filter.apply(eyes, performance.now());
    } else {
      this.filter.reset();
    }

    return {
      eyes,
      quality,
      landmarkCount: landmarks.length,
      refineEnabled: refineAvailable || this.tracker.returnsIrisLandmarks,
      timeline: {
        detectMs: t1 - t0,
        geometryMs: t2 - t1,
        qualityMs: t3 - t2,
        totalMs: t3 - t0
      }
    };
  }

  dispose(): void {
    this.filter.reset();
    this.tracker.dispose();
    this.initPromise = null;
  }
}
