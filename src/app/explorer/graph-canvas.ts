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

/** Conteneur de l'instance Cytoscape. */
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

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const container = this.host().nativeElement;
      this.service.init(container);
      const observer = new ResizeObserver(() => this.service.resize());
      observer.observe(container);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        this.service.destroy();
      });
    });
  }
}
