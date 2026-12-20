export interface VectorFrameShape {
  lens: string;
  bridge: string;
  doubleBridge?: string;
  temple: string;
  brow?: string;
  lensScale: number;
  browScale: number;
  hingeX: number;
  hingeY: number;
}

export interface VectorFrameDesign {
  shape: string;
  color: string;
  color2?: string;
  rim: number;
  brow?: string;
  doubleBridge?: boolean;
  accent?: string;
}

export const VECTOR_SHAPES: { [key: string]: VectorFrameShape } = {
  round: {
    lens: 'M 112 38 A 47 47 0 1 1 112 132 A 47 47 0 1 1 112 38 Z',
    bridge: 'M 164 74 Q 200 58 236 74',
    temple: 'M 54 64 Q 30 56 6 48',
    lensScale: 1.26,
    browScale: 1,
    hingeX: 56,
    hingeY: 65
  },
  square: {
    lens: 'M 76 44 H 148 Q 164 44 164 60 V 104 Q 164 122 146 122 H 78 Q 60 122 60 104 V 60 Q 60 44 76 44 Z',
    bridge: 'M 170 72 Q 200 58 230 72',
    temple: 'M 46 62 Q 26 55 6 48',
    lensScale: 1.26,
    browScale: 1,
    hingeX: 47,
    hingeY: 62
  },
  clubmaster: {
    lens: 'M 54 54 Q 64 38 112 38 Q 160 38 168 52 Q 168 90 154 108 Q 140 124 108 124 Q 76 124 66 104 Q 54 84 54 54 Z',
    brow: 'M 44 52 Q 58 26 112 28 Q 166 26 176 46 L 174 56 Q 116 42 48 64 Z',
    bridge: 'M 176 62 Q 200 48 224 62',
    temple: 'M 40 58 Q 24 52 6 46',
    lensScale: 1.26,
    browScale: 1.22,
    hingeX: 41,
    hingeY: 58
  },
  aviator: {
    lens: 'M 60 54 Q 80 34 112 36 Q 150 38 164 54 Q 160 92 138 112 Q 112 128 88 114 Q 62 96 60 54 Z',
    bridge: 'M 172 60 Q 200 46 228 60',
    doubleBridge: 'M 168 70 H 232',
    temple: 'M 46 56 Q 26 50 6 44',
    lensScale: 1.26,
    browScale: 1,
    hingeX: 48,
    hingeY: 56
  },
  cateye: {
    lens: 'M 50 46 Q 76 36 112 44 Q 148 50 168 44 Q 166 78 146 102 Q 124 124 96 116 Q 66 106 58 80 Q 52 62 50 46 Z',
    bridge: 'M 176 62 Q 200 50 224 62',
    temple: 'M 36 52 Q 22 47 6 42',
    lensScale: 1.26,
    browScale: 1,
    hingeX: 37,
    hingeY: 52
  },
  butterfly: {
    lens: 'M 42 36 Q 72 30 112 46 Q 148 54 170 46 Q 168 84 146 108 Q 122 128 92 118 Q 60 106 52 76 Q 46 54 42 36 Z',
    bridge: 'M 180 64 Q 200 52 220 64',
    temple: 'M 26 44 Q 16 41 5 38',
    lensScale: 1.26,
    browScale: 1,
    hingeX: 27,
    hingeY: 44
  },
  rect: {
    lens: 'M 74 34 H 150 Q 170 34 170 54 V 112 Q 170 134 148 134 H 76 Q 54 134 54 112 V 54 Q 54 34 74 34 Z',
    bridge: 'M 178 68 Q 200 56 222 68',
    temple: 'M 42 56 Q 24 50 6 44',
    lensScale: 1.26,
    browScale: 1,
    hingeX: 42,
    hingeY: 56
  }
};

export const VECTOR_DESIGNS: { [key: number]: VectorFrameDesign } = {
  1: { shape: 'round', color: '#8b8c94', color2: '#c7c8d0', rim: 7 },
  2: { shape: 'square', color: '#e9a68e', color2: '#c47458', rim: 6 },
  3: { shape: 'clubmaster', color: '#c9a45c', color2: '#8a6a2c', rim: 4.5, brow: '#1b1916', accent: '#e2c27c' },
  4: { shape: 'aviator', color: '#a0602f', color2: '#d39a5c', rim: 5, doubleBridge: true },
  5: { shape: 'butterfly', color: '#16140f', color2: '#453d32', rim: 10, accent: '#d9b06a' },
  6: { shape: 'square', color: '#2f9e6e', color2: '#3d7fd2', rim: 8 },
  7: { shape: 'round', color: '#16151a', color2: '#3b3944', rim: 8, accent: '#b9bcc4' },
  8: { shape: 'cateye', color: '#6d7077', color2: '#a3a6ae', rim: 7 },
  9: { shape: 'cateye', color: '#3c6bb3', color2: '#2b4f86', rim: 7, accent: '#d4af37' },
  10: { shape: 'round', color: '#ef98b3', color2: '#f9c6d5', rim: 7, accent: '#f7d27a' },
  11: { shape: 'square', color: '#5c6269', color2: '#8d949c', rim: 7 },
  12: { shape: 'rect', color: '#171512', color2: '#3a342d', rim: 9, accent: '#e2a48e' }
};
