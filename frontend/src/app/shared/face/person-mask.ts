export type MaskInput = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

interface SegmentationMaskLike {
  width?: number;
  height?: number;
}

interface SelfieSegmentationLike {
  setOptions(options: { modelSelection?: 0 | 1; selfieMode?: boolean }): void;
  onResults(listener: (results: { segmentationMask?: SegmentationMaskLike }) => void): void;
  initialize(): Promise<void>;
  send(inputs: { image: MaskInput }): Promise<void>;
  close(): Promise<void>;
}

declare global {
  interface Window {
    SelfieSegmentation?: new (config: { locateFile: (file: string) => string }) => SelfieSegmentationLike;
  }
}

const SEG_DIR = 'assets/mediapipe/selfie_segmentation/';
let scriptPromise: Promise<void> = null;

function assetUrl(file: string): string {
  return new URL(SEG_DIR + file, document.baseURI).href;
}

function loadSegScript(): Promise<void> {
  if (window.SelfieSegmentation) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = assetUrl('selfie_segmentation.js');
    script.async = true;
    script.dataset['selfieSeg'] = '1';
    script.onload = () => {
      if (window.SelfieSegmentation) resolve();
      else {
        scriptPromise = null;
        reject(new Error('selfie-seg-unavailable'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('selfie-seg-load-failed'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * MediaPipe Selfie Segmentation wrapper that turns one captured frame into a soft
 * person matte (white = hair, skin, clothes; transparent = background).
 */
export class PersonMask {
  private seg: SelfieSegmentationLike = null;
  private initPromise: Promise<void> = null;
  private pending: ((mask: SegmentationMaskLike | null) => void)[] = [];
  private sending = false;

  init(): Promise<void> {
    if (this.seg) return Promise.resolve();
    if (!this.initPromise) {
      this.initPromise = this.create().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async create(): Promise<void> {
    await loadSegScript();
    const Ctor = window.SelfieSegmentation;
    if (!Ctor) throw new Error('selfie-seg-unavailable');
    const seg = new Ctor({ locateFile: assetUrl });
    seg.setOptions({ modelSelection: 0, selfieMode: false });
    seg.onResults((results) => {
      const waiting = this.pending.splice(0);
      const mask = results?.segmentationMask || null;
      waiting.forEach((w) => w(mask));
    });
    await seg.initialize();
    this.seg = seg;
  }

  /** Segments the source and returns a canvas with alpha = person confidence. */
  async segment(source: MaskInput, width: number, height: number, timeoutMs = 7000): Promise<HTMLCanvasElement | null> {
    await this.init();
    for (let i = 0; i < 40 && this.sending; i++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const mask = await new Promise<SegmentationMaskLike | null>((resolve) => {
      let settled = false;
      const finish = (m: SegmentationMaskLike | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(m);
      };
      const timer = setTimeout(() => finish(null), timeoutMs);
      this.pending.push(finish);
      if (!this.seg || this.sending) {
        finish(null);
        return;
      }
      this.sending = true;
      this.seg
        .send({ image: source })
        .catch(() => finish(null))
        .finally(() => {
          this.sending = false;
        });
    });
    if (!mask) return null;
    return this.toSoftAlpha(mask, width, height);
  }

  private toSoftAlpha(mask: SegmentationMaskLike, width: number, height: number): HTMLCanvasElement | null {
    try {
      const mw = Math.max(1, mask.width || 256);
      const mh = Math.max(1, mask.height || 256);
      // Downsample the mask before upscaling with blur so its low-res blocks turn into a
      // smooth, continuous alpha edge instead of staircase steps.
      const sw = Math.min(mw, width, 128);
      const sh = Math.max(8, Math.round((sw * height) / Math.max(1, width)));
      const small = document.createElement('canvas');
      small.width = sw;
      small.height = sh;
      const sctx = small.getContext('2d');
      if (!sctx) return null;
      sctx.imageSmoothingEnabled = true;
      sctx.drawImage(mask as unknown as CanvasImageSource, 0, 0, mw, mh, 0, 0, sw, sh);
      const img = sctx.getImageData(0, 0, sw, sh);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = Math.round((d[i] * d[i + 3]) / 255);
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = a;
      }
      sctx.putImageData(img, 0, 0);

      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      const octx = out.getContext('2d');
      if (!octx) return null;
      octx.imageSmoothingEnabled = true;
      try {
        octx.filter = `blur(${Math.max(2, Math.round(width * 0.005))}px)`;
      } catch {
        // filter unsupported: keep hard edges
      }
      octx.drawImage(small, 0, 0, sw, sh, 0, 0, width, height);
      octx.filter = 'none';
      return out;
    } catch {
      return null;
    }
  }

  dispose(): void {
    this.pending = [];
    const seg = this.seg;
    this.seg = null;
    this.initPromise = null;
    if (seg) {
      seg.close().catch(() => undefined);
    }
  }
}
