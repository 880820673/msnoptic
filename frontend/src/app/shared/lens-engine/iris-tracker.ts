import { LensLandmark } from './lens-types';

type TrackerInput = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

interface FaceMeshResults {
  multiFaceLandmarks?: LensLandmark[][];
}

interface FaceMeshLike {
  setOptions(options: {
    selfieMode?: boolean;
    maxNumFaces?: number;
    refineLandmarks?: boolean;
    minDetectionConfidence?: number;
    minTrackingConfidence?: number;
  }): void;
  onResults(listener: (results: FaceMeshResults) => void): void;
  initialize(): Promise<void>;
  send(inputs: { image: TrackerInput }): Promise<void>;
  /** Clears the internal tracking state so the next frame runs full face detection. */
  reset?(): void;
  close(): Promise<void>;
}

const MESH_DIR = 'assets/mediapipe/face_mesh/';
const INIT_TIMEOUT_MS = 150000;

let scriptPromise: Promise<void> = null;

function assetUrl(file: string): string {
  return new URL(MESH_DIR + file, document.baseURI).href;
}

function loadFaceMeshScript(): Promise<void> {
  const w = window as unknown as { FaceMesh?: new (config: { locateFile: (file: string) => string }) => FaceMeshLike };
  if (w.FaceMesh) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = assetUrl('face_mesh.js');
    script.async = true;
    script.dataset['lensFaceMesh'] = '1';
    script.onload = () => {
      const ctor = (window as unknown as { FaceMesh?: unknown }).FaceMesh;
      if (ctor) resolve();
      else {
        scriptPromise = null;
        reject(new Error('face-mesh-unavailable'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('face-mesh-load-failed'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Dedicated MediaPipe FaceMesh instance for the lens engine.
 *
 * It requests `refineLandmarks: true` so the solution also returns the ten iris
 * landmarks (468..477). The glasses try-on has its own FaceTracker instance and
 * keeps `refineLandmarks: false`, so this heavier model never slows it down.
 */
export class IrisTracker {
  private mesh: FaceMeshLike = null;
  private initPromise: Promise<void> = null;
  private waiter: ((landmarks: LensLandmark[] | null) => void) | null = null;
  private sending = false;
  private disposed = false;
  private refineActive = false;
  private lastCount = 0;

  get ready(): boolean {
    return !!this.mesh;
  }

  get busy(): boolean {
    return this.sending;
  }

  get returnsIrisLandmarks(): boolean {
    return this.refineActive;
  }

  get lastLandmarkCount(): number {
    return this.lastCount;
  }

  init(): Promise<void> {
    if (this.mesh) return Promise.resolve();
    if (!this.initPromise) {
      this.initPromise = this.create().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async createWithOptions(refine: boolean): Promise<FaceMeshLike> {
    const w = window as unknown as { FaceMesh?: new (config: { locateFile: (file: string) => string }) => FaceMeshLike };
    const Ctor = w.FaceMesh;
    if (!Ctor) throw new Error('face-mesh-unavailable');
    const mesh = new Ctor({ locateFile: assetUrl });
    mesh.setOptions({
      selfieMode: false,
      maxNumFaces: 1,
      refineLandmarks: refine,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    mesh.onResults((results) => {
      const landmarks = results?.multiFaceLandmarks?.[0] || null;
      if (landmarks) {
        this.lastCount = landmarks.length;
        if (landmarks.length >= 478) this.refineActive = true;
      }
      if (this.waiter) {
        const waiting = this.waiter;
        this.waiter = null;
        waiting(landmarks);
      }
    });
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('lens-mesh-init-timeout'));
      }, INIT_TIMEOUT_MS);
      mesh.initialize().then(
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve();
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      );
    });
    return mesh;
  }

  private async create(): Promise<void> {
    await loadFaceMeshScript();
    this.refineActive = false;
    try {
      this.mesh = await this.createWithOptions(true);
    } catch (err) {
      // Some older packed assets cannot build the refinement subgraph. Fall back
      // to plain 468 landmark FaceMesh so the PoC still runs and reports it.
      console.warn('[lens-engine] refineLandmarks unavailable, falling back:', err);
      this.mesh = await this.createWithOptions(false);
    }
    if (this.disposed) {
      const mesh = this.mesh;
      this.mesh = null;
      if (mesh) mesh.close().catch(() => undefined);
      throw new Error('lens-tracker-disposed');
    }
  }

  /**
   * Detect a single face in a still or video frame. Concurrent calls return null.
   *
   * `resetTracking` clears FaceMesh's frame-to-frame tracking state before the
   * send. Still photos must always set it: otherwise the graph reuses the ROI
   * of the previous image (or drops the frame entirely) and returns drifted
   * landmarks. Live video leaves it off so tracking stays smooth.
   */
  async detect(
    source: TrackerInput,
    timeoutMs = 15000,
    resetTracking = false
  ): Promise<{ landmarks: LensLandmark[] | null; landmarkCount: number }> {
    await this.init();
    if (!this.mesh) return { landmarks: null, landmarkCount: 0 };
    if (this.sending) return { landmarks: null, landmarkCount: 0 };
    if (resetTracking && this.mesh.reset) {
      try {
        this.mesh.reset();
      } catch {
        // Reset is best-effort; detection below still runs without it.
      }
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (landmarks: LensLandmark[] | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.waiter === waiting) this.waiter = null;
        resolve({ landmarks, landmarkCount: landmarks ? landmarks.length : 0 });
      };
      const waiting = (landmarks: LensLandmark[] | null) => finish(landmarks);
      const timer = setTimeout(() => finish(null), timeoutMs);
      this.waiter = waiting;
      this.sending = true;
      this.mesh
        .send({ image: source })
        .catch(() => finish(null))
        .finally(() => {
          this.sending = false;
        });
    });
  }

  dispose(): void {
    this.disposed = true;
    this.waiter = null;
    const mesh = this.mesh;
    this.mesh = null;
    this.initPromise = null;
    if (mesh) mesh.close().catch(() => undefined);
  }
}
