export type FrameShapeKind = 'round' | 'square' | 'clubmaster' | 'aviator' | 'cateye' | 'butterfly' | 'rect';
export type FrameFinish = 'acetate' | 'metal' | 'mixed';
export type LensKind = 'clear' | 'sun' | 'blue' | 'none';

export interface FrameDesign {
  shape: FrameShapeKind;
  color: number;
  color2?: number;
  finish: FrameFinish;
  rim: number;
  brow?: number;
  doubleBridge?: boolean;
  accent?: number;
}

export const FRAME_DESIGNS: { [key: number]: FrameDesign } = {
  1: { shape: 'round', color: 0x9a9ba3, color2: 0xc7c8d0, finish: 'metal', rim: 7, accent: 0xd9dbe2 },
  2: { shape: 'square', color: 0xe9a68e, color2: 0xc47458, finish: 'metal', rim: 6, accent: 0xf3c9b8 },
  3: { shape: 'clubmaster', color: 0xc9a45c, color2: 0x8a6a2c, finish: 'mixed', rim: 4.5, brow: 0x1b1916, accent: 0xe2c27c },
  4: { shape: 'aviator', color: 0xa0602f, color2: 0xd39a5c, finish: 'metal', rim: 5, doubleBridge: true, accent: 0xe0b06a },
  5: { shape: 'butterfly', color: 0x1a1815, color2: 0x453d32, finish: 'acetate', rim: 10, accent: 0xd9b06a },
  6: { shape: 'square', color: 0x2f9e6e, color2: 0x3d7fd2, finish: 'acetate', rim: 8 },
  7: { shape: 'round', color: 0x16151a, color2: 0x3b3944, finish: 'acetate', rim: 8, accent: 0xb9bcc4 },
  8: { shape: 'cateye', color: 0x6d7077, color2: 0xa3a6ae, finish: 'acetate', rim: 7 },
  9: { shape: 'cateye', color: 0x3c6bb3, color2: 0x2b4f86, finish: 'acetate', rim: 7, accent: 0xd4af37 },
  10: { shape: 'round', color: 0xef98b3, color2: 0xf9c6d5, finish: 'acetate', rim: 7, accent: 0xf7d27a },
  11: { shape: 'square', color: 0x5c6269, color2: 0x8d949c, finish: 'acetate', rim: 7 },
  12: { shape: 'rect', color: 0x171512, color2: 0x3a342d, finish: 'acetate', rim: 9, accent: 0xe2a48e }
};

export function resolveFrameDesign(productId: number): FrameDesign {
  const mapped = FRAME_DESIGNS[Number(productId)];
  if (mapped) return mapped;
  const id = Number(productId) || 1;
  const shape: FrameShapeKind = id % 3 === 0 ? 'cateye' : id % 2 === 0 ? 'round' : 'square';
  return { shape, color: 0x1a1916, color2: 0x4a443b, finish: 'acetate', rim: 8, accent: 0xd9b06a };
}

export const LENS_KIND_LABELS: { [key in LensKind]: string } = {
  clear: 'عدسی شفاف',
  sun: 'عدسی آفتابی',
  blue: 'فیلتر نور آبی',
  none: 'بدون عدسی'
};
