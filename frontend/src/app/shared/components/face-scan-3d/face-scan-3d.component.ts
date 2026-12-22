import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { FrameDesign, LensKind } from '../../three/frame-designs';
import { FaceScanData, FaceScanScene } from '../../three/face-scan-scene';

@Component({
  selector: 'app-face-scan-3d',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './face-scan-3d.component.html',
  styleUrls: ['./face-scan-3d.component.scss']
})
export class FaceScan3DComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() scan: FaceScanData = null;
  @Input() design: FrameDesign = null;
  @Input() lens: LensKind = 'clear';
  @Input() autoRotate = true;
  @Input() frameScale = 100;
  @Input() showGlasses = true;

  @Output() unavailable = new EventEmitter<void>();

  @ViewChild('canvas') canvasRef: ElementRef<HTMLCanvasElement>;

  ready = false;
  webglError = false;

  private scene: FaceScanScene = null;
  private io: IntersectionObserver = null;

  constructor(private zone: NgZone, private el: ElementRef<HTMLElement>, private cdr: ChangeDetectorRef) {}

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      try {
        const canvas = this.canvasRef?.nativeElement;
        if (!canvas || !this.scan || !this.design) return;
        const reduced =
          typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.scene = new FaceScanScene({
          canvas,
          scan: this.scan,
          design: this.design,
          lens: this.lens || 'clear',
          autoRotate: this.autoRotate !== false,
          frameScale: this.frameScale,
          reducedMotion: reduced
        });
        this.scene.setShowGlasses(this.showGlasses !== false);
        if (typeof IntersectionObserver !== 'undefined') {
          this.io = new IntersectionObserver(
            (entries) => {
              this.scene?.setRunning(entries.some((e) => e.isIntersecting));
            },
            { threshold: 0.02 }
          );
          this.io.observe(this.el.nativeElement);
        }
        this.zone.run(() => {
          this.webglError = false;
          this.ready = true;
          this.cdr.detectChanges();
        });
      } catch {
        this.zone.run(() => {
          this.webglError = true;
          this.unavailable.emit();
          this.cdr.detectChanges();
        });
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['design'] && !changes['design'].firstChange && this.design && this.scene) {
      this.scene.setDesign(this.design);
    }
    if (changes['lens'] && !changes['lens'].firstChange && this.scene) {
      this.scene.setLens(this.lens || 'clear');
    }
    if (changes['frameScale'] && !changes['frameScale'].firstChange && this.scene) {
      this.scene.setFrameScale(this.frameScale);
    }
    if (changes['autoRotate'] && !changes['autoRotate'].firstChange && this.scene) {
      this.scene.setAutoRotate(this.autoRotate !== false);
    }
    if (changes['showGlasses'] && !changes['showGlasses'].firstChange && this.scene) {
      this.scene.setShowGlasses(this.showGlasses !== false);
    }
  }

  resetView(): void {
    this.scene?.resetView();
  }

  /** Smoothly turns the model to a yaw/pitch (radians) with an optional zoom factor. */
  setView(yaw: number, pitch = 0, zoom?: number): void {
    this.scene?.setViewAngle(yaw, pitch, zoom);
  }

  zoomBy(factor: number): void {
    this.scene?.zoomBy(factor);
  }

  /** PNG data URL of the rendered 3D scan with the frame on the face. */
  snapshot(): string | null {
    return this.scene?.snapshot() ?? null;
  }

  ngOnDestroy(): void {
    if (this.io) {
      this.io.disconnect();
      this.io = null;
    }
    this.scene?.dispose();
    this.scene = null;
  }
}
