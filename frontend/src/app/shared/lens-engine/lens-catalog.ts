import { LensCatalogModel } from './lens-types';

/**
 * Reference data transcribed from the Rainbow 2020 "Color Contact Eye Lens" catalog
 * (manufacturer: EOS Co., Ltd, South Korea — www.eoscl.co.kr).
 * It is used for the PoC lens picker and to prefill the manufacturer spec sheet.
 */
export const RAINBOW_CATALOG = {
  brand: 'Rainbow',
  edition: '2020',
  series: 'P-Con Series',
  manufacturer: 'EOS Co., Ltd',
  country: 'کره جنوبی',
  website: 'www.eoscl.co.kr',
  certifications: ['CE 1293', 'ISO 13485', 'GMP'],
  material: '2-HEMA',
  waterContent: 38,
  baseCurve: 8.6,
  colorLens: {
    diaRange: '14.0 تا 14.5 میلی‌متر',
    sphRange: '0.00 تا −5.00 (گام 0.25) · −5.00 تا −10.00 (گام 0.50)'
  },
  clearLens: { dia: 14.0, baseCurve: 8.6, sphRange: '0.00 تا −20.00' },
  toricLens: {
    dia: 14.0,
    baseCurve: 8.6,
    sphRange: '0.00 تا −12.00',
    cylRange: '−0.75 تا −3.75',
    axisRange: '10° تا 180° (گام ۱۰°)'
  },
  irisColorCodes: 'A1–A8 و R1–R8',
  /** The model pages print the power range without a minus sign ("SPH : 0.00 ~ 10.00"); the general spec page states 0.00 ~ −10.00. */
  sphPrintNote: 'در صفحات محصول کاتالوگ بازهٔ توان «0.00 ~ 10.00» چاپ شده (بدون علامت منفی)؛ با توجه به صفحهٔ مشخصات فنی (0.00 تا −10.00) علامت منفی در نظر گرفته شد و بهتر است در سفارش با سازنده تأیید شود.'
} as const;

const SPH_FULL = '0.00 ~ −10.00';
const SPH_PLANO = 'فقط 0.00';
const SPH_NOT_STATED = 'در کاتالوگ درج نشده';

/** Models in catalog order (catalog index 2…21) followed by the four newer Fuzzy pages. */
export const RAINBOW_CATALOG_MODELS: LensCatalogModel[] = [
  { id: 'mr-mr', name: 'Mr Mr', colorLabel: 'خاکستری-آبی', swatch: '#7f8b96', tones: null, dia: 15.0, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-hazel-3t', name: 'Sole Hazel 3T', colorLabel: 'قهوه‌ای عسلی', swatch: '#8b7a47', tones: 3, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-hazel-2t', name: 'Sole Hazel 2T', colorLabel: 'قهوه‌ای روشن', swatch: '#9c8752', tones: 2, dia: 14.2, bc: 8.6, sph: SPH_PLANO, collection: 'pcon' },
  { id: 'sandy-gray', name: 'Sandy Gray', colorLabel: 'خاکستری روشن', swatch: '#9aa3ab', tones: null, dia: 14.5, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sandy-brown', name: 'Sandy Brown', colorLabel: 'قهوه‌ای گرم', swatch: '#7d5f40', tones: null, dia: 14.5, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-ivory-3t', name: 'Sole Ivory 3T', colorLabel: 'عاجی-خاکستری', swatch: '#a8a797', tones: 3, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-ivory-1t', name: 'Sole Ivory 1T', colorLabel: 'عاجی روشن', swatch: '#b4b1a5', tones: 1, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'vega-gray', name: 'Vega Gray', colorLabel: 'خاکستری-سبز', swatch: '#8b968f', tones: null, dia: 14.5, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'vega-blue', name: 'Vega Blue', colorLabel: 'آبی روشن', swatch: '#5f88b0', tones: null, dia: 14.5, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'vega-brown', name: 'Vega Brown', colorLabel: 'قهوه‌ای', swatch: '#7d6147', tones: null, dia: 14.5, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'crystal-b', name: 'Crystal B', colorLabel: 'آبی-خاکستری کریستالی', swatch: '#8fa7bd', tones: null, dia: 14.0, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'white-gray-3t', name: 'White Gray 3T', colorLabel: 'خاکستری روشن', swatch: '#a8b1b6', tones: 3, dia: 14.2, bc: 8.6, sph: SPH_PLANO, collection: 'pcon' },
  { id: 'white-gray-2t', name: 'White Gray 2T', colorLabel: 'خاکستری-آبی روشن', swatch: '#9baab6', tones: 2, dia: 14.2, bc: 8.6, sph: SPH_PLANO, collection: 'pcon' },
  { id: 'sole-brown-3t', name: 'Sole Brown 3T', colorLabel: 'قهوه‌ای', swatch: '#7b5c3d', tones: 3, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-brown-2t', name: 'Sole Brown 2T', colorLabel: 'قهوه‌ای تیره', swatch: '#70583f', tones: 2, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-blue-3t', name: 'Sole Blue 3T', colorLabel: 'آبی', swatch: '#607fa4', tones: 3, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-blue-1t', name: 'Sole Blue 1T', colorLabel: 'آبی روشن', swatch: '#6f90b3', tones: 1, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-blue-2t', name: 'Sole Blue 2T', colorLabel: 'آبی عمیق', swatch: '#506e94', tones: 2, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'sole-ivory-2t', name: 'Sole Ivory 2T', colorLabel: 'عاجی-خاکستری', swatch: '#aaa99c', tones: 2, dia: 14.2, bc: 8.6, sph: SPH_PLANO, collection: 'pcon' },
  { id: 'sole-green-3t', name: 'Sole Green 3T', colorLabel: 'سبز-خاکستری', swatch: '#708b81', tones: 3, dia: 14.2, bc: 8.6, sph: SPH_FULL, collection: 'pcon' },
  { id: 'fuzzy-olive', name: 'Olive', colorLabel: 'زیتونی', swatch: '#6f6b3f', tones: null, dia: null, bc: null, sph: SPH_NOT_STATED, collection: 'fuzzy', isNew: true },
  { id: 'fuzzy-green', name: 'Fuzzy Green', colorLabel: 'سبز-خاکستری', swatch: '#6f8a7f', tones: null, dia: null, bc: null, sph: SPH_NOT_STATED, collection: 'fuzzy', isNew: true },
  { id: 'fuzzy-brown', name: 'Fuzzy Brown', colorLabel: 'قهوه‌ای روشن', swatch: '#8a7458', tones: null, dia: null, bc: null, sph: SPH_NOT_STATED, collection: 'fuzzy', isNew: true },
  { id: 'fuzzy-gray', name: 'Fuzzy Gray', colorLabel: 'خاکستری-سبز', swatch: '#7f8a84', tones: null, dia: null, bc: null, sph: SPH_NOT_STATED, collection: 'fuzzy', isNew: true }
];
