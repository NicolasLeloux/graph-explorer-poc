import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { GraphExplorerService } from './graph-explorer.service';

/**
 * Conteneur de l'instance Cytoscape. Le quadrillage de fond suit le
 * déplacement et le zoom du graphe, comme une feuille de papier millimétré.
 */
@Component({
  selector: 'app-graph-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #host class="cy-host" role="application" aria-label="Graphe interactif"></div>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      display: block;
    }
    .cy-host {
      position: absolute;
      inset: 0;
    }
  `,
})
export class GraphCanvas {
  private readonly service = inject(GraphExplorerService);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const container = this.host().nativeElement;
      this.service.init(container);

      const stage = this.element.nativeElement.parentElement as HTMLElement | null;
      this.service.onViewport((pan, zoom) => {
        if (!stage) return;
        let size = 28 * zoom;
        while (size < 14) size *= 4;
        stage.style.setProperty('--grid-size', `${size}px`);
        stage.style.setProperty('--grid-x', `${pan.x}px`);
        stage.style.setProperty('--grid-y', `${pan.y}px`);
      });

      const observer = new ResizeObserver(() => this.service.resize());
      observer.observe(container);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        this.service.destroy();
      });
    });
  }
}
