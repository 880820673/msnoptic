import { BlendMode, LensCalibration, LensPreset } from './lens-types';

export const BLEND_MODES: Array<{ id: BlendMode; label: string }> = [
  { id: 'normal', label: 'معمولی (Normal)' },
  { id: 'multiply', label: 'تیره‌کننده (Multiply)' },
  { id: 'screen', label: 'روشن‌کننده (Screen)' },
  { id: 'overlay', label: 'تضادی (Overlay)' },
  { id: 'soft-light', label: 'نرم (Soft Light)' }
];

export const DEFAULT_CALIBRATION: LensCalibration = {
  opacity: 0.84,
  blendMode: 'normal',
  limbusStrength: 0.55,
  limbusColor: [0.05, 0.12, 0.1],
  limbusFeather: 0.07,
  highlightPreserve: 0.7,
  saturation: 1.05,
  brightness: 1,
  pupilSoftness: 0.045
};

function preset(
  id: string,
  name: string,
  colorLabel: string,
  swatch: string,
  overrides: Partial<LensCalibration>
): LensPreset {
  return {
    id,
    name,
    colorLabel,
    swatch,
    textureUrl: `assets/lens-poc/lenses/${id}.png`,
    calibration: { ...DEFAULT_CALIBRATION, ...overrides }
  };
}

/**
 * Curated placeholder designs for the Phase 1 PoC. Textures are procedurally
 * generated (see scripts in the project history); in later phases these will be
 * replaced by licensed product scans / print masters stored via the admin panel.
 */
export const LENS_PRESETS: LensPreset[] = [
  preset('emerald', 'زمردی', 'سبز زمردی', '#1c7a5a', {
    opacity: 0.86,
    blendMode: 'normal',
    limbusStrength: 0.62,
    limbusColor: [0.03, 0.13, 0.1],
    saturation: 1.08,
    brightness: 0.98
  }),
  preset('honey', 'عسلی', 'قهوه‌ای روشن', '#a56a2c', {
    opacity: 0.8,
    blendMode: 'soft-light',
    limbusStrength: 0.5,
    limbusColor: [0.13, 0.07, 0.03],
    saturation: 1.12,
    brightness: 1.12
  }),
  preset('ocean', 'اقیانوسی', 'آبی اقیانوسی', '#1e5f96', {
    opacity: 0.86,
    blendMode: 'normal',
    limbusStrength: 0.6,
    limbusColor: [0.03, 0.08, 0.17],
    saturation: 1.08,
    brightness: 1
  }),
  preset('smoke', 'دودی', 'خاکستری دودی', '#6b737a', {
    opacity: 0.82,
    blendMode: 'normal',
    limbusStrength: 0.58,
    limbusColor: [0.07, 0.08, 0.09],
    saturation: 0.72,
    brightness: 0.98
  }),
  preset('hazel', 'فندقی', 'سبز-قهوه‌ای فندقی', '#7d6a2f', {
    opacity: 0.84,
    blendMode: 'overlay',
    limbusStrength: 0.55,
    limbusColor: [0.1, 0.09, 0.04],
    saturation: 1.12,
    brightness: 1.04
  })
];

export function cloneCalibration(calibration: LensCalibration): LensCalibration {
  return {
    ...calibration,
    limbusColor: [...calibration.limbusColor] as [number, number, number]
  };
}
