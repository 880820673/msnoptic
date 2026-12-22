export interface Vec2 {
  x: number;
  y: number;
}

export interface LensLandmark {
  x: number;
  y: number;
  z: number;
}

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft-light';

export interface LensCalibration {
  /** Overall overlay opacity multiplier (0..1.4). */
  opacity: number;
  /** How the printed lens colour is combined with the natural iris. */
  blendMode: BlendMode;
  /** Extra limbal ring darkening (0..1). */
  limbusStrength: number;
  /** Colour of the extra limbal ring, sRGB 0..1. */
  limbusColor: [number, number, number];
  /** Soft edge at the limbus boundary, relative to iris radius. */
  limbusFeather: number;
  /** How much natural specular highlights are preserved (0..1). */
  highlightPreserve: number;
  /** Colour saturation multiplier (0.4..1.6). */
  saturation: number;
  /** Brightness multiplier (0.5..1.5). */
  brightness: number;
  /** Softness of the pupil opening edge. */
  pupilSoftness: number;
}

export interface LensPreset {
  id: string;
  name: string;
  colorLabel: string;
  swatch: string;
  textureUrl: string;
  calibration: LensCalibration;
}

export interface EyeGeometry {
  side: 'image-left' | 'image-right';
  /** Refined limbus ellipse center in source pixels. */
  center: Vec2;
  /** Refined limbus ellipse radii along local x (eye axis) and y. */
  radii: Vec2;
  /** Eye axis angle in radians (top-left image coordinates). */
  rotation: number;
  /** Pupil radius as a fraction of the local limbus radius. */
  pupilRadiusRatio: number;
  /** Upper/lower eyelid boundary in local y units (limbus radius = 1). */
  lidTop: number;
  lidBottom: number;
  /** Landmark-only estimate, kept for debug rendering and comparison. */
  landmarkCenter: Vec2;
  landmarkRadii: Vec2;
  landmarkRotation: number;
  landmarkRing: Vec2[];
  refined: boolean;
  fitScore: number;
  fitPoints: Vec2[];
  eyeAspect: number;
  eyeWidthPx: number;
  irisDiameterPx: number;
  upperLid: Vec2;
  lowerLid: Vec2;
  innerCorner: Vec2;
  outerCorner: Vec2;
}

export interface QualityIssue {
  code: string;
  severity: 'error' | 'warn' | 'info';
  message: string;
}

export interface QualityReport {
  pass: boolean;
  issues: QualityIssue[];
  brightness: number;
  contrast: number;
  sharpness: number;
  irisDiameterPx: number;
  minIrisDiameterPx: number;
  yawDeg: number;
  eyeOpenness: number;
  bothEyesOpen: boolean;
  faceDetected: boolean;
  bothEyesDetected: boolean;
  refineAvailable: boolean;
}

export interface AnalyzeOptions {
  /** Skip expensive quality metrics (used for live preview frames). */
  skipQuality?: boolean;
}

export interface LensFrameAnalysis {
  eyes: EyeGeometry[];
  quality: QualityReport;
  landmarkCount: number;
  refineEnabled: boolean;
  timeline: {
    detectMs: number;
    geometryMs: number;
    qualityMs: number;
    totalMs: number;
  };
}

export interface RenderOptions {
  calibration: LensCalibration;
  showDebug?: boolean;
}

export interface EyeEllipseDebug {
  label: string;
  center: Vec2;
  radii: Vec2;
  rotation: number;
  pupilRadiusRatio: number;
  lidTop: number;
  lidBottom: number;
  refined: boolean;
}

export const BLEND_MODE_CODE: Record<BlendMode, number> = {
  normal: 0,
  multiply: 1,
  screen: 2,
  overlay: 3,
  'soft-light': 4
};
