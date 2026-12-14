import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { mdiFitToScreenOutline, mdiMinus, mdiPlus } from '@mdi/js';
import { plural } from '../core/formatters';
import { Icon } from '../ui/icon';
import { ContextMenu } from './context-menu';
import { DetailsPanel } from './details-panel';
import { ExpandDialog } from './expand-dialog';
import { GraphCanvas } from './graph-canvas';
import { GraphExplorerService } from './graph-explorer.service';
import { HelpDialog } from './help-dialog';
import { LassoOverlay } from './lasso-overlay';
import { QuickActions } from './quick-actions';
import { SearchBox } from './search-box';
import { SidePanel } from './side-panel';
import { SideRail } from './side-rail';
import { Toolbar } from './toolbar';

/** Page principale : barre du haut, barre d'icônes, zone du graphe et panneaux. */
@Component({
  selector: 'app-graph-explorer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GraphCanvas,
    ContextMenu,
    DetailsPanel,
    SearchBox,
    SideRail,
    SidePanel,
    Toolbar,
    QuickActions,
    ExpandDialog,
    HelpDialog,
    LassoOverlay,
    Icon,
  ],
  templateUrl: './graph-explorer.html',
  styleUrl: './graph-explorer.css',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class GraphExplorer {
  protected readonly service = inject(GraphExplorerService);
  protected readonly icons = { plus: mdiPlus, minus: mdiMinus, fit: mdiFitToScreenOutline };
  protected readonly touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  protected readonly nodeCount = computed(() => plural(this.service.counts().nodes, 'nœud'));
  protected readonly linkCount = computed(() => plural(this.service.counts().links, 'lien'));

  constructor() {
    // Sur mobile, un seul panneau du bas à la fois : la sélection ferme le panneau de gauche.
    effect(() => {
      const selected = this.service.selectedIds().length > 0;
      if (selected && typeof window !== 'undefined' && window.innerWidth < 900) this.service.sidePanel.set(null);
    });
  }

  /** Raccourcis clavier proches de ceux de Linkurious. */
  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (this.service.expandDialog() || this.service.helpOpen()) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.service.redo();
      else this.service.undo();
    } else if (mod && key === 'y') {
      event.preventDefault();
      this.service.redo();
    } else if (mod && key === 'a') {
      event.preventDefault();
      this.service.selectAllNodes();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.service.selectedIds().length) {
        event.preventDefault();
        this.service.removeSelection();
      }
    } else if (event.key === 'Escape') {
      if (!this.service.menu() && !this.service.lassoMode()) this.service.clearSelection();
    }
  }
}
