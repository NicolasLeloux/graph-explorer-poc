import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal } from '@angular/core';
import { GraphExplorerService } from './graph-explorer.service';

interface Point {
  x: number;
  y: number;
}

/** Calque du lasso : capte le tracé à main levée au-dessus du graphe. */
@Component({
  selector: 'app-lasso-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (service.lassoMode()) {
      <svg
        class="layer"
        (pointerdown)="start($event)"
        (pointermove)="move($event)"
        (pointerup)="end($event)"
        (pointercancel)="cancel()"
        aria-label="Lasso : entourer les nœuds à sélectionner"
      >
        @if (path()) {
          <path [attr.d]="path()" />
        }
      </svg>
      <p class="banner">Lasso : entourer les nœuds à sélectionner. Échap pour quitter.</p>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .layer {
      position: absolute;
      inset: 0;
      z-index: 21;
      width: 100%;
      height: 100%;
      cursor: crosshair;
      touch-action: none;
    }
    path {
      fill: rgba(30, 111, 217, 0.08);
      stroke: #1e6fd9;
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
    }
    .banner {
      position: absolute;
      top: 64px;
      left: 50%;
      z-index: 22;
      margin: 0;
      padding: 6px 12px;
      transform: translateX(-50%);
      border-radius: 4px;
      background: #1f2328;
      color: #fff;
      font-size: 13px;
      pointer-events: none;
      white-space: nowrap;
    }
  `,
  host: { '(document:keydown.escape)': 'quit()' },
})
export class LassoOverlay {
  protected readonly service = inject(GraphExplorerService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly points = signal<Point[]>([]);
  private drawing = false;
  private additive = false;

  protected readonly path = computed(() => {
    const pts = this.points();
    if (pts.length < 2) return '';
    return `M${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')}Z`;
  });

  protected start(event: PointerEvent): void {
    this.drawing = true;
    this.additive = event.shiftKey;
    (event.target as Element).setPointerCapture?.(event.pointerId);
    this.points.set([this.local(event)]);
  }

  protected move(event: PointerEvent): void {
    if (!this.drawing) return;
    const p = this.local(event);
    const last = this.points().at(-1);
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 4) return;
    this.points.update((pts) => [...pts, p]);
  }

  protected end(event: PointerEvent): void {
    if (!this.drawing) return;
    this.drawing = false;
    const pts = [...this.points(), this.local(event)];
    this.points.set([]);
    this.service.selectInPolygon(pts, this.additive || event.shiftKey);
  }

  protected cancel(): void {
    this.drawing = false;
    this.points.set([]);
  }

  protected quit(): void {
    if (!this.service.lassoMode()) return;
    this.cancel();
    this.service.lassoMode.set(false);
  }

  private local(event: PointerEvent): Point {
    const stage = this.element.nativeElement.parentElement!.getBoundingClientRect();
    return { x: event.clientX - stage.left, y: event.clientY - stage.top };
  }
}
