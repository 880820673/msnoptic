import { RAINBOW_CATALOG_MODELS } from './lens-catalog';
import { BlendMode, LensCalibration, LensCatalogModel, LensPreset } from './lens-types';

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

function hexToRgb01(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [0.5, 0.5, 0.5];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}

/**
 * Derives render calibration for a catalog model from its swatch colour: light / pastel
 * tints use a softer blend so the natural iris shows through, deeper colours use direct
 * pigment coverage; the limbal ring is always a darkened version of the lens colour.
 */
export function calibrationForModel(model: LensCatalogModel): LensCalibration {
  const [r, g, b] = hexToRgb01(model.swatch);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const light = luma > 0.42;
  return {
    ...DEFAULT_CALIBRATION,
    opacity: light ? 0.8 : 0.87,
    blendMode: light ? 'soft-light' : 'normal',
    limbusStrength: 0.56,
    limbusColor: [r * 0.3, g * 0.3, b * 0.28],
    limbusFeather: 0.07,
    highlightPreserve: 0.7,
    saturation: 1.06,
    brightness: 1
  };
}

/**
 * Lens presets are built from the Rainbow 2020 catalog models. Textures are
 * still procedural placeholders (generated from each model's swatch colour by
 * tools/lens-poc/gen-lens-textures.mjs); later phases can swap in licensed print scans.
 */
export const LENS_PRESETS: LensPreset[] = RAINBOW_CATALOG_MODELS.map((model) => ({
  id: model.id,
  name: model.name,
  colorLabel: model.colorLabel,
  swatch: model.swatch,
  textureUrl: `assets/lens-poc/lenses/${model.id}.png`,
  calibration: calibrationForModel(model),
  catalog: model
}));

/** Default model highlighted on load (a natural hazel that reads well on the default portrait). */
export const DEFAULT_LENS_PRESET: LensPreset =
  LENS_PRESETS.find((preset) => preset.id === 'sole-hazel-3t') ?? LENS_PRESETS[0];

export function cloneCalibration(calibration: LensCalibration): LensCalibration {
  return {
    ...calibration,
    limbusColor: [...calibration.limbusColor] as [number, number, number]
  };
}
