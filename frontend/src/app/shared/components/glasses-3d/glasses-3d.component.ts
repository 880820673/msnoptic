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
import { FrameDesign, LensKind, resolveFrameDesign } from '../../three/frame-designs';
import { GlassesPlacement, GlassesScene, SceneVariant } from '../../three/glasses-scene';

@Component({
  selector: 'app-glasses-3d',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Default,
  templateUrl: './glasses-3d.component.html',
  styleUrls: ['./glasses-3d.component.scss']
})
export class Glasses3DComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() productId = 1;
  @Input() variant: SceneVariant = 'viewer';
  @Input() lens: LensKind = 'clear';
  @Input() interactive = true;
  @Input() autoRotate = true;
  @Input() showHint = true;
  @Input() showBadge = true;
  @Input() showLensToggle = false;
  @Input() designOverride: FrameDesign = null;

  /** Render the frame as a transparent overlay that sits on top of a photo. */
  @Input() overlay = false;
  @Input() overlayX = 50;
  @Input() overlayY = 45;
  @Input() overlayWidth = 36;
  @Input() overlayRoll = 0;
  @Input() overlayYaw = 0;
  @Input() overlayFlip = false;

  /** Emitted when WebGL is unavailable so the host page can fall back to 2D. */
  @Output() unavailable = new EventEmitter<void>();

  @ViewChild('canvas') canvasRef: ElementRef<HTMLCanvasElement>;

  webglError = false;
  ready = false;
  activeLens: LensKind = 'clear';

  readonly lensOptions: { key: LensKind; label: string; icon: string }[] = [
    { key: 'clear', label: 'شفاف', icon: 'fa-circle' },
    { key: 'sun', label: 'آفتابی', icon: 'fa-sun' },
    { key: 'blue', label: 'نور آبی', icon: 'fa-laptop' },
    { key: 'none', label: 'بدون عدسی', icon: 'fa-ban' }
  ];

  private scene: GlassesScene = null;
  private io: IntersectionObserver = null;

  constructor(private zone: NgZone, private el: ElementRef<HTMLElement>, private cdr: ChangeDetectorRef) {}

  private get currentDesign(): FrameDesign {
    return this.designOverride || resolveFrameDesign(this.productId);
  }

  ngAfterViewInit(): void {
    this.activeLens = this.lens || 'clear';
    this.zone.runOutsideAngular(() => {
      try {
        const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.scene = new GlassesScene({
          canvas: this.canvasRef.nativeElement,
          variant: this.variant,
          design: this.currentDesign,
          lens: this.activeLens,
          interactive: this.interactive,
          autoRotate: this.autoRotate,
          reducedMotion: reduced,
          overlay: this.overlay
        });
        if (this.overlay) this.scene.setPlacement(this.overlayPlacement());
        this.scene.setRunning(false);

        if (typeof IntersectionObserver !== 'undefined') {
          this.io = new IntersectionObserver(
            (entries) => {
              const visible = entries.some((e) => e.isIntersecting);
              this.scene?.setRunning(visible);
            },
            { threshold: 0.04 }
          );
          this.io.observe(this.el.nativeElement);
        } else {
          this.scene.setRunning(true);
        }

        this.zone.run(() => {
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

  private overlayPlacement(): GlassesPlacement {
    return {
      x: this.overlayX,
      y: this.overlayY,
      width: this.overlayWidth,
      roll: this.overlayRoll,
      yaw: this.overlayYaw,
      flip: this.overlayFlip
    };
  }

  private syncPlacement(): void {
    if (this.overlay && this.scene) this.scene.setPlacement(this.overlayPlacement());
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['lens'] && !changes['lens'].firstChange) {
      this.activeLens = changes['lens'].currentValue || 'clear';
      this.scene?.setLens(this.activeLens);
    }
    if ((changes['productId'] || changes['designOverride']) && !changes['productId']?.firstChange && this.scene) {
      this.scene.setDesign(this.currentDesign);
    }
    if (changes['interactive'] && !changes['interactive'].firstChange) {
      this.scene?.setInteractive(changes['interactive'].currentValue !== false);
    }
    if (changes['autoRotate'] && !changes['autoRotate'].firstChange) {
      this.scene?.setAutoRotate(changes['autoRotate'].currentValue !== false);
    }
    if (
      changes['overlayX'] ||
      changes['overlayY'] ||
      changes['overlayWidth'] ||
      changes['overlayRoll'] ||
      changes['overlayYaw'] ||
      changes['overlayFlip']
    ) {
      this.syncPlacement();
    }
  }

  setLens(kind: LensKind): void {
    this.activeLens = kind;
    this.scene?.setLens(kind);
  }

  resetView(): void {
    this.scene?.resetView();
  }

  /** Transparent PNG of the current 3D canvas (used to export the try-on photo). */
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
