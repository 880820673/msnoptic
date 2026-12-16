import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { FrameDesign, LensKind, resolveFrameDesign } from '../../three/frame-designs';
import { GlassesScene, SceneVariant } from '../../three/glasses-scene';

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
          reducedMotion: reduced
        });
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
          this.cdr.detectChanges();
        });
      }
    });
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
  }

  setLens(kind: LensKind): void {
    this.activeLens = kind;
    this.scene?.setLens(kind);
  }

  resetView(): void {
    this.scene?.resetView();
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
