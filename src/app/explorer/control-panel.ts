import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { mdiChevronUp, mdiTuneVariant } from '@mdi/js';
import { EDGE_TYPES, NODE_TYPES, SITUATIONS } from '../core/graph-schema';
import { Icon } from '../ui/icon';
import {
  ColorMode,
  GraphExplorerService,
  SizeMode,
  ViewOptions,
  WidthMode,
} from './graph-explorer.service';
import { badgeUri, edgeWidthForAmount, edgeWidthForCount, PIN_IMAGE } from './graph-style';

type Tab = 'legend' | 'style' | 'filters';
type BooleanOption = 'groupEdges' | 'badges' | 'nodeLabels' | 'edgeLabels';

/** Panneau flottant : légende, réglages de style et filtres. */
@Component({
  selector: 'app-control-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './control-panel.html',
  styleUrl: './control-panel.css',
})
export class ControlPanel {
  protected readonly service = inject(GraphExplorerService);
  protected readonly icons = { tune: mdiTuneVariant, collapse: mdiChevronUp };
  protected readonly open = signal(
    typeof matchMedia === 'function' ? !matchMedia('(max-width: 899px)').matches : true,
  );
  protected readonly tab = signal<Tab>('legend');
  protected readonly options = this.service.options;

  protected readonly badgeSample = badgeUri(3);
  protected readonly pinSample = PIN_IMAGE;

  protected readonly situations = Object.values(SITUATIONS);
  protected readonly nodeTypes = Object.entries(NODE_TYPES).map(([key, def]) => ({ key, ...def }));
  protected readonly edgeTypes = Object.entries(EDGE_TYPES).map(([key, def]) => ({ key, ...def }));

  protected readonly colorOptions: { value: ColorMode; label: string }[] = [
    { value: 'situation', label: 'Situation' },
    { value: 'type', label: 'Type' },
    { value: 'risk', label: 'Risque' },
  ];
  protected readonly sizeOptions: { value: SizeMode; label: string }[] = [
    { value: 'degree', label: 'Connexions' },
    { value: 'risk', label: 'Risque' },
    { value: 'uniform', label: 'Identique' },
  ];
  protected readonly widthOptions: { value: WidthMode; label: string }[] = [
    { value: 'count', label: 'Nb de liens' },
    { value: 'amount', label: 'Montant' },
    { value: 'uniform', label: 'Identique' },
  ];
  protected readonly toggles: { key: BooleanOption; label: string }[] = [
    { key: 'groupEdges', label: 'Regrouper les liens parallèles' },
    { key: 'badges', label: 'Pastilles des voisins cachés' },
    { key: 'nodeLabels', label: 'Noms des nœuds' },
    { key: 'edgeLabels', label: 'Noms des liens' },
  ];

  protected readonly widthSamples = computed(() =>
    this.options().widthBy === 'amount'
      ? [
          { label: '5 000 €', width: edgeWidthForAmount(5_000) },
          { label: '50 000 €', width: edgeWidthForAmount(50_000) },
          { label: '500 000 €', width: edgeWidthForAmount(500_000) },
        ]
      : [
          { label: '1 lien', width: edgeWidthForCount(1) },
          { label: '3 liens', width: edgeWidthForCount(3) },
          { label: '10 liens', width: edgeWidthForCount(10) },
        ],
  );

  protected readonly colorTitle = computed(
    () =>
      ({ situation: 'situation', type: "type d'entité", risk: 'score de risque' })[
        this.options().colorBy
      ],
  );
  protected readonly sizeTitle = computed(
    () =>
      ({ degree: 'nombre de connexions', risk: 'score de risque', uniform: 'identique' })[
        this.options().sizeBy
      ],
  );
  protected readonly widthTitle = computed(
    () =>
      ({
        count: 'nombre de liens entre deux nœuds',
        amount: 'montant total des virements',
        uniform: 'identique',
      })[this.options().widthBy],
  );

  protected readonly filteredCount = computed(
    () => this.service.hiddenNodeTypes().size + this.service.hiddenEdgeTypes().size,
  );

  constructor() {
    // Sur grand écran, le panneau masque le bord gauche du graphe : le cadrage en tient compte.
    effect(() => {
      const desktop = typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches;
      this.service.setLeftInset(this.open() && desktop ? 302 : 0);
    });
  }

  protected setOption<K extends keyof ViewOptions>(key: K, value: ViewOptions[K]): void {
    this.service.updateOptions({ [key]: value } as Partial<ViewOptions>);
  }

  protected toggle(key: BooleanOption): void {
    this.setOption(key, !this.options()[key]);
  }
}
