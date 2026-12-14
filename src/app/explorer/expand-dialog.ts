import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { mdiAlertOutline } from '@mdi/js';
import { formatNumber, plural } from '../core/formatters';
import { textOn } from '../core/graph-schema';
import { Icon } from '../ui/icon';
import { GraphExplorerService } from './graph-explorer.service';

type Limit = 100 | 500 | 0;

/** Boîte « Plus d'options » : choisir quoi étendre quand un nœud a beaucoup de voisins. */
@Component({
  selector: 'app-expand-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './expand-dialog.html',
  styleUrl: './expand-dialog.css',
  host: { '(document:keydown.escape)': 'cancel()' },
})
export class ExpandDialog {
  protected readonly service = inject(GraphExplorerService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly textOn = textOn;
  protected readonly formatNumber = formatNumber;
  protected readonly warning = mdiAlertOutline;

  protected readonly state = this.service.expandDialog;
  protected readonly categories = signal<ReadonlySet<string>>(new Set());
  protected readonly edgeTypes = signal<ReadonlySet<string>>(new Set());
  protected readonly limit = signal<Limit>(100);

  /** Estimation du nombre de voisins qui seront ajoutés. */
  protected readonly estimate = computed(() => {
    const s = this.state();
    if (!s) return 0;
    const cats = s.categories.filter((c) => this.categories().has(c.key));
    const types = s.edgeTypes.filter((t) => this.edgeTypes().has(t.key));
    let total = s.hidden;
    if (cats.length < s.categories.length) total = Math.min(total, cats.reduce((sum, c) => sum + c.count, 0));
    if (types.length < s.edgeTypes.length) total = Math.min(total, types.reduce((sum, t) => sum + t.count, 0));
    const limit = this.limit();
    return limit ? Math.min(limit, total) : total;
  });

  protected readonly heavy = computed(() => this.estimate() > 1000);
  protected readonly nothing = computed(() => !this.categories().size || !this.edgeTypes().size);

  constructor() {
    // Chaque ouverture repart de tout coché, limité à 100.
    effect(() => {
      const s = this.state();
      if (!s) return;
      this.categories.set(new Set(s.preset.categories ?? s.categories.map((c) => c.key)));
      this.edgeTypes.set(new Set(s.preset.edgeTypes ?? s.edgeTypes.map((t) => t.key)));
      this.limit.set(100);
      afterNextRender(
        () => this.element.nativeElement.querySelector<HTMLElement>('.primary')?.focus(),
        { injector: this.injector },
      );
    });
  }

  protected toggle(set: 'categories' | 'edgeTypes', key: string): void {
    const target = set === 'categories' ? this.categories : this.edgeTypes;
    target.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected limitLabel(limit: Limit, hidden: number): string {
    return limit ? `${formatNumber(Math.min(limit, hidden))} premiers` : `Tous (${formatNumber(hidden)})`;
  }

  protected cancel(): void {
    if (this.state()) this.service.closeExpandDialog();
  }

  protected confirm(): void {
    const s = this.state();
    if (!s || this.nothing()) return;
    const allCategories = this.categories().size === s.categories.length;
    const allTypes = this.edgeTypes().size === s.edgeTypes.length;
    this.service.closeExpandDialog();
    void this.service.expand(s.nodeIds, {
      categories: allCategories ? undefined : [...this.categories()],
      edgeTypes: allTypes ? undefined : [...this.edgeTypes()],
      limit: this.limit() || undefined,
      confirmed: true,
    });
  }

  protected readonly plural = plural;
}
