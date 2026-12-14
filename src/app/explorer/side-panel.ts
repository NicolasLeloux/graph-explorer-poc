import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import {
  mdiChevronDown,
  mdiChevronRight,
  mdiClose,
  mdiGraphOutline,
  mdiSelectionDrag,
  mdiVectorLine,
} from '@mdi/js';
import { formatNumber, plural } from '../core/formatters';
import {
  CATEGORIES,
  CATEGORY_KEYS,
  categoryDef,
  EDGE_TYPE_KEYS,
  edgeTypeDef,
  NodeColors,
  nodeColors,
  textOn,
} from '../core/graph-schema';
import { Icon } from '../ui/icon';
import { NodeGlyph } from '../ui/node-glyph';
import { ColorMode, GraphExplorerService, SizeMode, ViewOptions, WidthMode } from './graph-explorer.service';
import { badgeUri, edgeWidthForCount, PIN_IMAGE } from './graph-style';

type BooleanOption = 'groupEdges' | 'nodeLabels' | 'edgeCounts' | 'edgeLabels' | 'badges';

interface StatusRow {
  value: string;
  label: string;
  color: string;
  count: number;
  hidden: boolean;
}

interface CategoryRow {
  key: string;
  label: string;
  color: string;
  count: number;
  hidden: boolean;
  statuses: StatusRow[];
}

interface LegendCase {
  colors: NodeColors;
  matricule: string;
  bce: string;
  note?: string;
}

/** Panneau de gauche : filtres, style et légende (ouvert depuis la barre d'icônes). */
@Component({
  selector: 'app-side-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, NodeGlyph],
  templateUrl: './side-panel.html',
  styleUrl: './side-panel.css',
  host: { '[class.open]': '!!service.sidePanel()' },
})
export class SidePanel {
  protected readonly service = inject(GraphExplorerService);
  protected readonly textOn = textOn;
  protected readonly formatNumber = formatNumber;
  protected readonly icons = {
    close: mdiClose,
    select: mdiSelectionDrag,
    open: mdiChevronDown,
    closed: mdiChevronRight,
    nodes: mdiGraphOutline,
    edges: mdiVectorLine,
  };
  /** Nom tronqué au milieu, comme Linkurious (« Duplica...sonGroup »). */
  protected readonly shortName = (name: string) => (name.length > 16 ? `${name.slice(0, 7)}...${name.slice(-8)}` : name);
  protected readonly options = this.service.options;
  protected readonly filterTab = signal<'nodes' | 'edges'>('nodes');
  /** Catégories dépliées dans le panneau Filtres. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set(['Enterprise', 'NssoEmployer']));

  protected readonly title = computed(
    () => ({ filters: 'Filtres', style: 'Style', legend: 'Légende' })[this.service.sidePanel() ?? 'filters'],
  );

  protected readonly categoryRows = computed<CategoryRow[]>(() => {
    const { categories, values } = this.service.filterCounts();
    const hidden = this.service.hiddenCategories();
    const hiddenValues = this.service.hiddenValues();
    return CATEGORY_KEYS.filter((key) => categories.get(key) || hidden.has(key)).map((key) => {
      const def = categoryDef(key);
      const statuses = Object.entries(def.statuses ?? {})
        .map(([value, s]) => ({
          value,
          label: s.label,
          color: s.color,
          count: values.get(`${key}|${value}`) ?? 0,
          hidden: hiddenValues.has(`${key}|${value}`),
        }))
        .filter((s) => s.count || s.hidden);
      return { key, label: def.label, color: def.color, count: categories.get(key) ?? 0, hidden: hidden.has(key), statuses };
    });
  });

  protected readonly edgeRows = computed(() => {
    const { edgeTypes } = this.service.filterCounts();
    const hidden = this.service.hiddenEdgeTypes();
    return EDGE_TYPE_KEYS.filter((key) => edgeTypes.get(key) || hidden.has(key)).map((key) => ({
      key,
      label: edgeTypeDef(key).label,
      color: edgeTypeDef(key).color,
      count: edgeTypes.get(key) ?? 0,
      hidden: hidden.has(key),
    }));
  });

  protected readonly filteredLabel = computed(() => {
    const n = this.service.filteredNodeCount();
    return n ? `${plural(n, 'nœud masqué', 'nœuds masqués')} par les filtres` : '';
  });

  // ---------------------------------------------------------------- Style

  protected readonly colorOptions: { value: ColorMode; label: string }[] = [
    { value: 'status', label: 'Statut' },
    { value: 'category', label: 'Catégorie' },
  ];
  protected readonly sizeOptions: { value: SizeMode; label: string }[] = [
    { value: 'category', label: 'Catégorie' },
    { value: 'degree', label: 'Voisins' },
    { value: 'uniform', label: 'Identique' },
  ];
  protected readonly widthOptions: { value: WidthMode; label: string }[] = [
    { value: 'count', label: 'Nombre de liens' },
    { value: 'uniform', label: 'Identique' },
  ];
  protected readonly toggles: { key: BooleanOption; label: string }[] = [
    { key: 'groupEdges', label: 'Regrouper les liens parallèles' },
    { key: 'nodeLabels', label: 'Libellés des nœuds' },
    { key: 'edgeCounts', label: 'Nombre de liens sur les traits (×N)' },
    { key: 'edgeLabels', label: 'Libellés des liens' },
    { key: 'badges', label: 'Pastilles des voisins non affichés' },
  ];
  protected readonly widthSamples = [1, 4, 16].map((count) => ({
    label: plural(count, 'lien'),
    width: edgeWidthForCount(count),
  }));

  // ---------------------------------------------------------------- Légende

  private readonly enterprise = CATEGORIES['Enterprise'];
  private readonly employer = CATEGORIES['NssoEmployer'];
  protected readonly employerIcon = this.enterprise.icon;
  protected readonly leftStatuses = Object.values(this.employer.statuses ?? {});
  protected readonly rightStatuses = Object.values(this.enterprise.statuses ?? {});
  /** Les cinq cas des captures Linkurious. */
  protected readonly cases: LegendCase[] = [
    ['INACTIVE', 'ACTIVE'],
    ['INACTIVE', 'INACTIVE', 'Icône noire sur fond clair'],
    ['ACTIVE', 'BANKRUPT'],
    ['CATEGORY_B', 'ACTIVE'],
    ['CATEGORY_B', 'BANKRUPT'],
  ].map(([nsso, bce, note]) => ({
    colors: nodeColors(['Enterprise', 'NssoEmployer'], { nssoStatus: nsso, bceStatus: bce }),
    matricule: this.employer.statuses![nsso].label,
    bce: this.enterprise.statuses![bce].label,
    note,
  }));
  protected readonly otherCategories = CATEGORY_KEYS.filter((k) => !CATEGORIES[k].half).map((key) => {
    const def = CATEGORIES[key];
    return { key, label: def.label, description: def.description, icon: def.icon, colors: nodeColors([key], {}) };
  });
  protected readonly relations = EDGE_TYPE_KEYS.map((key) => ({ key, ...edgeTypeDef(key) }));
  protected readonly badgeSample = badgeUri(27);
  protected readonly pinSample = PIN_IMAGE;

  constructor() {
    // Sur grand écran, le panneau recouvre le bord gauche du graphe : le cadrage en tient compte.
    effect(() => {
      const desktop = typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches;
      this.service.setLeftInset(this.service.sidePanel() && desktop ? 320 : 0);
    });
  }

  protected close(): void {
    this.service.sidePanel.set(null);
  }

  protected toggleExpanded(key: string): void {
    this.expanded.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected setOption<K extends keyof ViewOptions>(key: K, value: ViewOptions[K]): void {
    this.service.updateOptions({ [key]: value } as Partial<ViewOptions>);
  }

  protected toggle(key: BooleanOption): void {
    this.setOption(key, !this.options()[key]);
  }
}
