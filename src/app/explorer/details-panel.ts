import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  mdiArrowExpandAll,
  mdiClose,
  mdiCrosshairsGps,
  mdiEyeOffOutline,
  mdiPin,
  mdiPinOff,
} from '@mdi/js';
import { formatCompactAmount, formatValue, plural } from '../core/formatters';
import { Icon } from '../ui/icon';
import { GraphExplorerService } from './graph-explorer.service';

/** Panneau latéral : métadonnées du nœud ou du lien sélectionné. */
@Component({
  selector: 'app-details-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './details-panel.html',
  styleUrl: './details-panel.css',
  host: {
    '[class.open]': 'open()',
  },
})
export class DetailsPanel {
  protected readonly service = inject(GraphExplorerService);
  protected readonly icons = {
    close: mdiClose,
    expand: mdiArrowExpandAll,
    center: mdiCrosshairsGps,
    pin: mdiPin,
    unpin: mdiPinOff,
    hide: mdiEyeOffOutline,
  };
  protected readonly plural = plural;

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

  protected readonly open = computed(() => !!this.node() || !!this.edge());

  protected amount(value: number): string {
    return formatValue(value, 'amount');
  }

  protected compactAmount(value: number): string {
    return formatCompactAmount(value);
  }

  protected close(): void {
    this.service.select(null);
  }

  protected goTo(id: string): void {
    this.service.focusNode(id);
  }
}
