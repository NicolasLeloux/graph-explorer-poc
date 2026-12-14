import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  mdiArrowExpandAll,
  mdiArrowRight,
  mdiClose,
  mdiCrosshairsGps,
  mdiMinusCircleOutline,
  mdiPin,
  mdiPinOff,
  mdiSelectionRemove,
  mdiTarget,
} from '@mdi/js';
import { formatNumber, plural } from '../core/formatters';
import { textOn } from '../core/graph-schema';
import { Icon } from '../ui/icon';
import { NodeGlyph } from '../ui/node-glyph';
import { GraphExplorerService, LARGE_EXPAND } from './graph-explorer.service';

/** Panneau de droite : propriétés du nœud, du lien ou de la sélection multiple. */
@Component({
  selector: 'app-details-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, NodeGlyph],
  templateUrl: './details-panel.html',
  styleUrl: './details-panel.css',
  host: {
    '[class.open]': 'open()',
  },
})
export class DetailsPanel {
  protected readonly service = inject(GraphExplorerService);
  protected readonly textOn = textOn;
  protected readonly plural = plural;
  protected readonly formatNumber = formatNumber;
  protected readonly icons = {
    close: mdiClose,
    expand: mdiArrowExpandAll,
    center: mdiCrosshairsGps,
    pin: mdiPin,
    unpin: mdiPinOff,
    remove: mdiMinusCircleOutline,
    isolate: mdiTarget,
    arrow: mdiArrowRight,
    clear: mdiSelectionRemove,
  };

  protected readonly node = computed(() => {
    this.service.revision();
    this.service.options();
    const sel = this.service.selection();
    return sel?.kind === 'node' ? this.service.nodeDetails(sel.id) : null;
  });

  protected readonly edge = computed(() => {
    this.service.revision();
    this.service.options();
    const sel = this.service.selection();
    return sel?.kind === 'edge' ? this.service.edgeDetails(sel.id) : null;
  });

  protected readonly multi = computed(() => {
    this.service.revision();
    this.service.options();
    const sel = this.service.selection();
    return sel?.kind === 'multi' ? this.service.multiDetails(sel.ids) : null;
  });

  protected readonly open = computed(() => !!this.node() || !!this.edge() || !!this.multi());

  protected close(): void {
    this.service.clearSelection();
  }

  protected goTo(id: string): void {
    this.service.focusNode(id);
  }

  protected expandAll(id: string): void {
    void this.service.expand(id);
  }

  protected expandCategory(id: string, category: string): void {
    void this.service.expand(id, { categories: [category] });
  }

  protected expandSelection(): void {
    const ids = this.service.selectedIds().filter((id) => this.service.hasNode(id));
    const hidden = ids.reduce((sum, id) => sum + this.service.hiddenCount(id), 0);
    if (hidden > LARGE_EXPAND) this.service.openExpandDialog(ids);
    else void this.service.expand(ids, { confirmed: true });
  }

  protected selectionIds(): string[] {
    return this.service.selectedIds().filter((id) => this.service.hasNode(id));
  }
}
