declare module 'delaunator' {
  export default class Delaunator<P = number[]> {
    constructor(coords: ArrayLike<number>, getX?: (p: P) => number, getY?: (p: P) => number);
    triangles: Uint32Array;
    coords: Float64Array;
    static from(points: ArrayLike<P>, getX?: (p: P) => number, getY?: (p: P) => number): Delaunator<P>;
  }
}
