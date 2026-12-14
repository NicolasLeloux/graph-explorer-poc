import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  mdiBackupRestore,
  mdiFitToScreenOutline,
  mdiImageOutline,
  mdiMinus,
  mdiPlus,
  mdiSitemapOutline,
  mdiVectorPolyline,
} from '@mdi/js';
import { plural } from '../core/formatters';
import { Icon } from '../ui/icon';
import { ContextMenu } from './context-menu';
import { ControlPanel } from './control-panel';
import { DetailsPanel } from './details-panel';
import { GraphCanvas } from './graph-canvas';
import { GraphExplorerService, LayoutName } from './graph-explorer.service';
import { SearchBox } from './search-box';

/** Page principale : barre d'outils, zone du graphe et panneaux. */
@Component({
  selector: 'app-graph-explorer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GraphCanvas, ContextMenu, DetailsPanel, SearchBox, ControlPanel, Icon],
  templateUrl: './graph-explorer.html',
  styleUrl: './graph-explorer.css',
})
export class GraphExplorer {
  protected readonly service = inject(GraphExplorerService);
  protected readonly icons = {
    layout: mdiSitemapOutline,
    relayout: mdiVectorPolyline,
    image: mdiImageOutline,
    reload: mdiBackupRestore,
    plus: mdiPlus,
    minus: mdiMinus,
    fit: mdiFitToScreenOutline,
  };
  protected readonly touch =
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  protected readonly layouts: { value: LayoutName; label: string }[] = [
    { value: 'fcose', label: 'Organique' },
    { value: 'concentric', label: 'Concentrique' },
    { value: 'breadthfirst', label: 'Hiérarchique' },
    { value: 'circle', label: 'Cercle' },
    { value: 'grid', label: 'Grille' },
  ];

  protected readonly nodeCount = computed(() => plural(this.service.counts().nodes, 'nœud'));
  protected readonly linkCount = computed(() => plural(this.service.counts().links, 'lien'));

  protected onLayoutChange(event: Event): void {
    this.service.runLayout((event.target as HTMLSelectElement).value as LayoutName);
  }
}
