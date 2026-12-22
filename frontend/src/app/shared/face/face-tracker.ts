export interface ScanLandmark {
  x: number;
  y: number;
  z: number;
}

export type ScanInput = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

type ResultListener = (landmarks: ScanLandmark[] | null) => void;

interface FaceMeshLike {
  setOptions(options: {
    selfieMode?: boolean;
    maxNumFaces?: number;
    refineLandmarks?: boolean;
    minDetectionConfidence?: number;
    minTrackingConfidence?: number;
  }): void;
  onResults(listener: (results: { multiFaceLandmarks?: ScanLandmark[][] }) => void): void;
  initialize(): Promise<void>;
  send(inputs: { image: ScanInput }): Promise<void>;
  close(): Promise<void>;
}

declare global {
  interface Window {
    FaceMesh?: new (config: { locateFile: (file: string) => string }) => FaceMeshLike;
  }
}

const MESH_DIR = 'assets/mediapipe/face_mesh/';
const MESH_INIT_TIMEOUT_MS = 150000;
let scriptPromise: Promise<void> = null;

function assetUrl(file: string): string {
  return new URL(MESH_DIR + file, document.baseURI).href;
}

function loadMeshScript(): Promise<void> {
  if (window.FaceMesh) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = assetUrl('face_mesh.js');
    script.async = true;
    script.dataset['faceMesh'] = '1';
    script.onload = () => {
      if (window.FaceMesh) resolve();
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
 * Thin wrapper around the bundled MediaPipe FaceMesh solution.
 * Runs fully in the browser; frames never leave the device.
 */
export class FaceTracker {
  private mesh: FaceMeshLike = null;
  private initPromise: Promise<void> = null;
  private listeners = new Set<ResultListener>();
  private waiters: ((landmarks: ScanLandmark[] | null) => void)[] = [];
  private sending = false;

  get ready(): boolean {
    return !!this.mesh;
  }

  get busy(): boolean {
    return this.sending;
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

  private async create(): Promise<void> {
    await loadMeshScript();
    const Ctor = window.FaceMesh;
    if (!Ctor) throw new Error('face-mesh-unavailable');
    const mesh = new Ctor({ locateFile: assetUrl });
    mesh.setOptions({
      selfieMode: false,
      maxNumFaces: 1,
      refineLandmarks: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    mesh.onResults((results) => {
      const landmarks = results?.multiFaceLandmarks?.[0] || null;
      this.listeners.forEach((cb) => cb(landmarks));
      if (this.waiters.length) {
        const waiting = this.waiters.splice(0);
        waiting.forEach((w) => w(landmarks));
      }
    });
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('face-mesh-init-timeout'));
      }, MESH_INIT_TIMEOUT_MS);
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
    this.mesh = mesh;
  }

  onResult(cb: ResultListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Sends one video frame while streaming; concurrent calls are dropped. */
  async sendFrame(source: ScanInput): Promise<void> {
    if (!this.mesh || this.sending) return;
    this.sending = true;
    try {
      await this.mesh.send({ image: source });
    } catch {
      // transient frame errors are ignored; the next frame retries
    } finally {
      this.sending = false;
    }
  }

  /** Detects a single face in a still image or canvas. */
  async detect(source: ScanInput, timeoutMs = 9000): Promise<ScanLandmark[] | null> {
    await this.init();
    for (let i = 0; i < 24 && this.sending; i++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (landmarks: ScanLandmark[] | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(landmarks);
      };
      const timer = setTimeout(() => finish(null), timeoutMs);
      this.waiters.push(finish);
      if (this.sending) {
        finish(null);
        return;
      }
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
    this.listeners.clear();
    this.waiters = [];
    const mesh = this.mesh;
    this.mesh = null;
    this.initPromise = null;
    if (mesh) {
      mesh.close().catch(() => undefined);
    }
  }
}
