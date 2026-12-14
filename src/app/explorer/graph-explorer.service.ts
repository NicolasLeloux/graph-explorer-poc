import { computed, inject, Injectable, signal } from '@angular/core';
import cytoscape, {
  Collection,
  Core,
  EventObject,
  LayoutOptions,
  NodeCollection,
  NodeSingular,
  Position,
} from 'cytoscape';
import fcose from 'cytoscape-fcose';
import { firstValueFrom, Observable } from 'rxjs';
import { formatNumber, formatValue, isEmpty, isPastDate, plural } from '../core/formatters';
import { GraphApi, INITIAL_NODE_ID } from '../core/graph-api';
import {
  CATEGORY_KEYS,
  categoryDef,
  EDGE_TYPE_KEYS,
  edgeTypeDef,
  FieldDef,
  FieldFormat,
  NodeColors,
  nodeColors,
  nodeTitle,
  primaryCategory,
} from '../core/graph-schema';
import { GraphEdgeDto, GraphNodeDto, GraphResponse, SearchHit } from '../core/graph.models';
import {
  arrowScaleForWidth,
  badgeSize,
  badgeUri,
  buildStylesheet,
  edgeWidthForCount,
  iconUri,
  MIN_EDGE_WIDTH,
  NO_IMAGE,
  PIN_IMAGE,
  sizeForDegree,
} from './graph-style';

cytoscape.use(fcose);

export type ColorMode = 'status' | 'category';
export type SizeMode = 'category' | 'degree' | 'uniform';
export type WidthMode = 'count' | 'uniform';
export type LayoutName = 'fcose' | 'concentric' | 'breadthfirst' | 'circle' | 'grid';
export type SidePanelKind = 'filters' | 'style' | 'legend';

export interface ViewOptions {
  colorBy: ColorMode;
  sizeBy: SizeMode;
  widthBy: WidthMode;
  /** Regroupe les liens de même type entre deux nœuds en un seul trait. */
  groupEdges: boolean;
  nodeLabels: boolean;
  /** Affiche « ×N » sur les traits qui regroupent plusieurs liens. */
  edgeCounts: boolean;
  edgeLabels: boolean;
  badges: boolean;
}

export type Selection =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'multi'; ids: string[] }
  | null;

export type MenuTarget = { kind: 'node'; id: string } | { kind: 'edge'; id: string } | { kind: 'canvas' };

export interface MenuState {
  /** Position en pixels dans la zone du graphe. */
  x: number;
  y: number;
  target: MenuTarget;
}

export interface Toast {
  id: number;
  text: string;
}

export interface CountItem {
  key: string;
  label: string;
  color: string;
  count: number;
}

export interface ExpandOptions {
  categories?: string[];
  edgeTypes?: string[];
  limit?: number;
  /** Ne pas proposer la boîte de dialogue des gros volumes. */
  confirmed?: boolean;
}

export interface ExpandDialogState {
  nodeIds: string[];
  title: string;
  hidden: number;
  categories: CountItem[];
  edgeTypes: CountItem[];
  preset: ExpandOptions;
}

export interface FieldView {
  key: string;
  label: string;
  value: string;
  color?: string;
}

export interface CategorySection {
  key: string;
  label: string;
  color: string;
  fields: FieldView[];
}

export interface RelationView {
  type: string;
  label: string;
  color: string;
  shown: number;
  total: number;
  hidden: number;
}

export interface NodeRef {
  id: string;
  title: string;
  categoryLabel: string;
  icon: string;
  colors: NodeColors;
}

export interface NeighborView extends NodeRef {
  relation: string;
}

export interface NodeDetails extends NodeRef {
  detail: string;
  categories: { key: string; label: string; color: string }[];
  statuses: { label: string; color: string }[];
  sections: CategorySection[];
  extra: FieldView[];
  relations: RelationView[];
  neighborCategories: (CountItem & { shown: number; hidden: number })[];
  neighbors: NeighborView[];
  neighborsTotal: number;
  hidden: number;
  degree: number;
  pinned: boolean;
  isOrigin: boolean;
}

export interface EdgeDetails {
  id: string;
  typeKey: string;
  typeLabel: string;
  color: string;
  directed: boolean;
  source: NodeRef;
  target: NodeRef;
  count: number;
  ended: boolean;
  columns: string[];
  rows: { id: string; cells: string[] }[];
}

export interface MultiDetails {
  nodes: number;
  edges: number;
  byCategory: CountItem[];
  hidden: number;
  items: NodeRef[];
  pinnedAll: boolean;
}

export interface NodeMenuModel {
  id: string;
  ref: NodeRef;
  /** Nœuds visés par les actions : la sélection si le nœud en fait partie. */
  targets: string[];
  hidden: number;
  expandCategories: (CountItem & { hidden: number })[];
  visibleNeighbors: number;
  selectCategories: CountItem[];
  pinned: boolean;
}

interface VisualEdge {
  id: string;
  type: string;
  source: string;
  target: string;
  rawIds: string[];
}

interface Snapshot {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
  positions: Record<string, Position>;
  pinned: string[];
  originId: string | null;
}

const ANIMATION_MS = 500;
const MAX_FIT_ZOOM = 1.35;
/** Au-delà, l'extension demande combien de voisins afficher (comme « More options » dans Linkurious). */
export const LARGE_EXPAND = 150;
/** Au-delà, les nouveaux nœuds sont posés en disque autour du nœud étendu, sans disposition par forces. */
const RING_THRESHOLD = 120;
/** Au-delà, on ne calcule plus les chevauchements ni la mise en évidence au survol. */
const BIG_GRAPH = 600;
const UNDO_DEPTH = 30;
/**
 * Au-delà de ce nombre de traits sur un même nœud, ses traits deviennent fins et
 * transparents, sans flèche : sinon l'éventail forme une tache pleine autour du nœud.
 */
const CROWD = 150;
/** Disque de voisins : rayon intérieur, écart entre nœuds et marge autour. */
const DISK_INNER = 170;
const DISK_SPACING = 76;
const DISK_MARGIN = 140;
const diskRadius = (index: number) => Math.sqrt(DISK_INNER ** 2 + (index * DISK_SPACING ** 2) / Math.PI);

/**
 * Cœur de l'explorateur : garde les nœuds et liens affichés, pilote l'instance
 * Cytoscape et expose l'état (sélection, menus, style, filtres, historique)
 * sous forme de signaux pour les composants Angular.
 */
@Injectable({ providedIn: 'root' })
export class GraphExplorerService {
  private readonly api = inject(GraphApi);
  private readonly initialNodeId = inject(INITIAL_NODE_ID);

  private cy?: Core;
  /** Nœuds et liens actuellement dans la visualisation (données brutes du backend). */
  private readonly nodes = new Map<string, GraphNodeDto>();
  private readonly edges = new Map<string, GraphEdgeDto>();
  private readonly pinned = new Set<string>();
  private visualEdges = new Map<string, VisualEdge>();
  /** Nombre de traits affichés par nœud : au-delà de CROWD, l'éventail de traits est allégé. */
  private visualDegree = new Map<string, number>();
  private neighbors = new Map<string, Set<string>>();
  private neighborsByType = new Map<string, Map<string, Set<string>>>();
  private originId: string | null = null;
  private toastSeq = 0;
  private hoverTimer?: ReturnType<typeof setTimeout>;
  private selectionQueued = false;
  /** Déplacement de la vue décidé par l'application (pas par l'utilisateur). */
  private programmaticPan = false;
  /** Disposition en cours, et son numéro : une disposition plus récente invalide les suites des anciennes. */
  private activeLayout?: cytoscape.Layouts;
  private layoutGen = 0;
  /** Cytoscape émet aussi un « tap » en fin d'appui long : on l'ignore. */
  private tapholdAt = 0;
  /** Largeur couverte à gauche par le panneau latéral (le cadrage en tient compte). */
  private leftInset = 0;
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private readonly reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly options = signal<ViewOptions>({
    colorBy: 'status',
    sizeBy: 'category',
    widthBy: 'count',
    groupEdges: true,
    nodeLabels: true,
    edgeCounts: false,
    edgeLabels: false,
    badges: true,
  });
  readonly layoutName = signal<LayoutName>('fcose');
  readonly hiddenCategories = signal<ReadonlySet<string>>(new Set());
  /** Valeurs de statut masquées, sous la forme « Catégorie|VALEUR ». */
  readonly hiddenValues = signal<ReadonlySet<string>>(new Set());
  readonly hiddenEdgeTypes = signal<ReadonlySet<string>>(new Set());
  readonly selectedIds = signal<string[]>([]);
  readonly menu = signal<MenuState | null>(null);
  readonly expandDialog = signal<ExpandDialogState | null>(null);
  readonly lassoMode = signal(false);
  /** Panneau latéral ouvert depuis la barre d'icônes de gauche. */
  readonly sidePanel = signal<SidePanelKind | null>(null);
  readonly helpOpen = signal(false);
  /** Incrémenté pour demander le focus du champ de recherche (actions rapides). */
  readonly searchFocus = signal(0);
  readonly loading = signal(false);
  readonly toast = signal<Toast | null>(null);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  /** Incrémenté à chaque changement du graphe : les vues dérivées se recalculent. */
  readonly revision = signal(0);

  readonly selection = computed<Selection>(() => {
    const ids = this.selectedIds();
    if (!ids.length) return null;
    if (ids.length > 1) return { kind: 'multi', ids };
    const id = ids[0];
    return this.visualEdges.has(id) ? { kind: 'edge', id } : { kind: 'node', id };
  });

  readonly counts = computed(() => {
    this.revision();
    return { nodes: this.nodes.size, links: this.edges.size };
  });

  /** Nombre de nœuds par catégorie et par valeur de statut, pour le panneau Filtres. */
  readonly filterCounts = computed(() => {
    this.revision();
    const categories = new Map<string, number>();
    const values = new Map<string, number>();
    for (const n of this.nodes.values()) {
      for (const c of n.categories) {
        categories.set(c, (categories.get(c) ?? 0) + 1);
        const key = categoryDef(c).statusKey;
        if (key) {
          const v = `${c}|${String(n.properties[key])}`;
          values.set(v, (values.get(v) ?? 0) + 1);
        }
      }
    }
    const edgeTypes = new Map<string, number>();
    for (const e of this.edges.values()) edgeTypes.set(e.type, (edgeTypes.get(e.type) ?? 0) + 1);
    return { categories, values, edgeTypes };
  });

  readonly filteredNodeCount = computed(() => {
    this.revision();
    this.hiddenCategories();
    this.hiddenValues();
    return [...this.nodes.values()].filter((n) => this.isFiltered(n)).length;
  });

  // ================================================================ Initialisation

  init(container: HTMLElement): void {
    this.cy?.destroy();
    const cy = cytoscape({
      container,
      style: buildStylesheet(),
      minZoom: 0.05,
      maxZoom: 3,
      boxSelectionEnabled: true,
      selectionType: 'single',
    });
    this.cy = cy;
    // Pratique pour déboguer (et pour les tests automatisés) depuis la console du navigateur.
    Object.assign(window, { cy, explorer: this });
    this.bindEvents(cy);
    // Quitter la zone (vers un menu ou un panneau) annule la mise en évidence au survol.
    container.addEventListener('mouseleave', () => {
      clearTimeout(this.hoverTimer);
      this.clearHighlight();
    });
    document.fonts?.ready.then(() => cy.style().update());
    void this.loadInitialGraph();
  }

  destroy(): void {
    this.cy?.destroy();
    this.cy = undefined;
  }

  /** Quand la zone change de taille (ouverture d'un panneau), le centre de la vue reste en place. */
  resize(): void {
    const cy = this.cy;
    if (!cy) return;
    const w = cy.width();
    const h = cy.height();
    cy.resize();
    const dw = cy.width() - w;
    const dh = cy.height() - h;
    if (!w || !h || (!dw && !dh)) return;
    this.programmaticPan = true;
    cy.panBy({ x: dw / 2, y: dh / 2 });
    this.programmaticPan = false;
    // Un menu ouvert suit son nœud au lieu de se fermer (le panneau de droite vient de s'ouvrir).
    const menu = this.menu();
    if (menu) this.menu.set({ ...menu, x: menu.x + dw / 2, y: menu.y + dh / 2 });
  }

  setLeftInset(px: number): void {
    this.leftInset = px;
  }

  private bindEvents(cy: Core): void {
    cy.on('tap', 'node', (e) => {
      if (Date.now() - this.tapholdAt < 1500) {
        this.tapholdAt = 0;
        return;
      }
      this.closeMenu();
      // Laisse le panneau s'ouvrir (la zone change de taille), puis garde le nœud en vue.
      setTimeout(() => this.keepInView(e.target.id()), 60);
    });
    cy.on('tap', 'edge', () => this.closeMenu());
    cy.on('tap', (e) => {
      if (e.target === cy) this.closeMenu();
    });
    cy.on('select unselect', () => this.queueSelectionSync());
    // Clic droit (ou tap à deux doigts) : menu contextuel. Comme Linkurious, il sélectionne l'élément.
    cy.on('cxttap', (e) => {
      const t = e.target;
      if (t === cy) {
        this.openMenu(e.renderedPosition, { kind: 'canvas' });
        return;
      }
      if (!t.selected()) {
        cy.$(':selected').unselect();
        t.select();
      }
      this.openMenu(e.renderedPosition, t.isNode() ? { kind: 'node', id: t.id() } : { kind: 'edge', id: t.id() });
    });
    // Appui long sur écran tactile : même menu que le clic droit.
    cy.on('taphold', 'node', (e) => {
      if (!this.isTouch(e)) return;
      this.tapholdAt = Date.now();
      if (!e.target.selected()) {
        cy.$(':selected').unselect();
        e.target.select();
      }
      this.openMenu(e.renderedPosition, { kind: 'node', id: e.target.id() });
    });
    cy.on('dbltap', 'node', (e) => void this.expand(e.target.id()));
    cy.on('mouseover', 'node', (e) => {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = setTimeout(() => this.highlight(e.target), 140);
    });
    cy.on('mouseout', 'node', () => {
      clearTimeout(this.hoverTimer);
      this.clearHighlight();
    });
    cy.on('grab', 'node', () => this.closeMenu());
    cy.on('viewport', () => {
      if (this.menu() && !this.programmaticPan) this.closeMenu();
    });
  }

  private isTouch(e: EventObject): boolean {
    const oe = e.originalEvent as (Event & { pointerType?: string }) | undefined;
    return !!oe && ('touches' in oe || oe.pointerType === 'touch');
  }

  private queueSelectionSync(): void {
    if (this.selectionQueued) return;
    this.selectionQueued = true;
    queueMicrotask(() => {
      this.selectionQueued = false;
      const ids = this.cy?.$(':selected').map((e) => e.id()) ?? [];
      const prev = this.selectedIds();
      if (ids.length !== prev.length || ids.some((id, i) => id !== prev[i])) this.selectedIds.set(ids);
    });
  }

  // ================================================================ Chargement & exploration

  /** Affiche le nœud de départ et ses voisins directs. */
  async loadInitialGraph(): Promise<void> {
    this.clearGraph();
    this.undoStack = [];
    this.redoStack = [];
    this.updateHistorySignals();
    await this.run(async () => {
      const root = await firstValueFrom(this.api.getNodes([this.initialNodeId], []));
      this.originId = this.initialNodeId;
      this.applyResponse(root, null, false);
      const neighbors = await firstValueFrom(
        this.api.expand({ nodeIds: [this.initialNodeId], visibleNodeIds: [...this.nodes.keys()] }),
      );
      this.applyResponse(neighbors, this.initialNodeId, false);
      this.runLayout('fcose', { animate: false, record: false });
    }, "Le graphe d'exemple n'a pas pu être chargé.");
  }

  /** Ajoute les voisins de nœuds : tous, ou filtrés par catégorie ou type de relation. */
  async expand(nodeIds: string | string[], opts: ExpandOptions = {}): Promise<void> {
    this.closeMenu();
    const ids = (Array.isArray(nodeIds) ? nodeIds : [nodeIds]).filter((id) => this.nodes.has(id));
    if (!ids.length) return;
    const hidden = this.hiddenEstimate(ids, opts);
    if (!hidden) {
      this.notify('Tous ces voisins sont déjà affichés');
      return;
    }
    if (!opts.confirmed && opts.limit === undefined && hidden > LARGE_EXPAND) {
      this.openExpandDialog(ids, opts);
      return;
    }
    await this.run(async () => {
      const response = await firstValueFrom(
        this.api.expand({
          nodeIds: ids,
          visibleNodeIds: [...this.nodes.keys()],
          edgeTypes: opts.edgeTypes,
          nodeCategories: opts.categories,
          limit: opts.limit,
        }),
      );
      this.checkpoint();
      const added = this.applyResponse(response, ids.length === 1 ? ids[0] : null);
      if (!added.length) {
        this.notify('Tous ces voisins sont déjà affichés');
        return;
      }
      const filtered = added.filter((id) => this.isFiltered(this.nodes.get(id)!)).length;
      const remaining = this.hiddenEstimate(ids, opts);
      this.notify(
        plural(added.length, 'voisin ajouté', 'voisins ajoutés') +
          (filtered ? `, dont ${formatNumber(filtered)} masqués par les filtres` : '') +
          (remaining ? `. Encore ${formatNumber(remaining)} à afficher.` : ''),
      );
    }, "Les voisins n'ont pas pu être chargés. Réessayer dans un instant.");
  }

  openExpandDialog(nodeIds: string[], preset: ExpandOptions = {}): void {
    this.closeMenu();
    const ids = nodeIds.filter((id) => this.nodes.has(id));
    if (!ids.length) return;
    const sum = (f: (id: string) => number) => ids.reduce((s, id) => s + f(id), 0);
    const categories = CATEGORY_KEYS.map((key) => ({
      key,
      label: categoryDef(key).label,
      color: categoryDef(key).color,
      count: sum((id) => this.hiddenByCategory(id, key)),
    })).filter((c) => c.count > 0);
    const edgeTypes = EDGE_TYPE_KEYS.map((key) => ({
      key,
      label: edgeTypeDef(key).label,
      color: edgeTypeDef(key).color,
      count: sum((id) => this.hiddenByEdgeType(id, key)),
    })).filter((t) => t.count > 0);
    this.expandDialog.set({
      nodeIds: ids,
      title: ids.length === 1 ? this.nodeRef(ids[0])!.title : plural(ids.length, 'nœud sélectionné', 'nœuds sélectionnés'),
      hidden: sum((id) => this.hiddenCount(id)),
      categories,
      edgeTypes,
      preset,
    });
  }

  closeExpandDialog(): void {
    this.expandDialog.set(null);
  }

  search(query: string): Observable<SearchHit[]> {
    return this.api.search(query, 8);
  }

  hasNode(id: string): boolean {
    return this.nodes.has(id);
  }

  /** Ajoute un résultat de recherche au graphe (ou le recentre s'il est déjà affiché). */
  async addFromSearch(hit: SearchHit): Promise<void> {
    this.showCategories(hit.categories);
    if (this.nodes.has(hit.id)) {
      this.focusNode(hit.id);
      return;
    }
    await this.run(async () => {
      const response = await firstValueFrom(this.api.getNodes([hit.id], [...this.nodes.keys()]));
      const anchor =
        response.edges.map((e) => (e.source === hit.id ? e.target : e.source)).find((id) => this.nodes.has(id)) ??
        null;
      this.checkpoint();
      if (!this.nodes.size) this.originId = hit.id;
      this.applyResponse(response, anchor);
      this.focusNode(hit.id);
    }, "Ce nœud n'a pas pu être chargé.");
  }

  // ================================================================ Sélection

  select(ids: string[]): void {
    this.closeMenu();
    const cy = this.cy;
    if (!cy) return;
    cy.batch(() => {
      cy.$(':selected').unselect();
      for (const id of ids) cy.getElementById(id).select();
    });
  }

  clearSelection(): void {
    this.select([]);
  }

  selectNeighbors(id: string, category?: string): void {
    const ids = [...(this.neighbors.get(id) ?? [])].filter((n) => {
      const dto = this.nodes.get(n);
      return !!dto && !this.isFiltered(dto) && (!category || dto.categories.includes(category));
    });
    this.select(ids);
    this.notify(plural(ids.length, 'voisin sélectionné', 'voisins sélectionnés'));
  }

  selectAllNodes(): void {
    this.select(this.visibleNodeIds());
  }

  selectLeaves(): void {
    this.select(this.visibleNodeIds().filter((id) => this.visibleDegree(id) === 1));
  }

  selectIsolated(): void {
    this.select(this.visibleNodeIds().filter((id) => this.visibleDegree(id) === 0));
  }

  selectCategory(category: string): void {
    this.select(this.visibleNodeIds().filter((id) => this.nodes.get(id)!.categories.includes(category)));
  }

  selectStatus(category: string, value: string): void {
    const key = categoryDef(category).statusKey;
    if (!key) return;
    this.select(
      this.visibleNodeIds().filter((id) => {
        const n = this.nodes.get(id)!;
        return n.categories.includes(category) && String(n.properties[key]) === value;
      }),
    );
  }

  selectEdgeType(type: string): void {
    this.select([...this.visualEdges.values()].filter((v) => v.type === type).map((v) => v.id));
  }

  invertSelection(): void {
    const selected = new Set(this.selectedIds());
    this.select(this.visibleNodeIds().filter((id) => !selected.has(id)));
  }

  /** Comptes affichés dans « Plus d'actions › Sélectionner ». */
  selectionCounts(): { all: number; leaves: number; isolated: number; categories: CountItem[] } {
    const ids = this.visibleNodeIds();
    const byCategory = new Map<string, number>();
    for (const id of ids) {
      for (const c of this.nodes.get(id)!.categories) byCategory.set(c, (byCategory.get(c) ?? 0) + 1);
    }
    return {
      all: ids.length,
      leaves: ids.filter((id) => this.visibleDegree(id) === 1).length,
      isolated: ids.filter((id) => this.visibleDegree(id) === 0).length,
      categories: this.countItems(byCategory),
    };
  }

  toggleLasso(on = !this.lassoMode()): void {
    this.closeMenu();
    this.lassoMode.set(on);
    if (on) this.notify('Lasso : entourer les nœuds à sélectionner (Maj pour ajouter). Échap pour quitter.');
  }

  /** Sélectionne les nœuds dont le centre est dans le tracé du lasso (coordonnées écran de la zone). */
  selectInPolygon(points: Position[], additive: boolean): void {
    const cy = this.cy;
    this.lassoMode.set(false);
    if (!cy || points.length < 3) return;
    const ids: string[] = [];
    cy.nodes()
      .not('.filtered')
      .forEach((n) => {
        if (pointInPolygon(n.renderedPosition(), points)) ids.push(n.id());
      });
    this.select(additive ? [...new Set([...this.selectedIds(), ...ids])] : ids);
    this.notify(ids.length ? plural(ids.length, 'nœud sélectionné', 'nœuds sélectionnés') : 'Aucun nœud dans le lasso');
  }

  /** Ouvre un panneau de gauche (ou le ferme s'il est déjà ouvert). */
  toggleSidePanel(panel: SidePanelKind): void {
    this.sidePanel.update((current) => (current === panel ? null : panel));
  }

  // ================================================================ Actions sur les nœuds

  focusNode(id: string, select = true): void {
    const cy = this.cy;
    const node = cy?.getElementById(id);
    if (!cy || !node || node.empty()) return;
    if (select) this.select([id]);
    const zoom = Math.max(cy.zoom(), 1);
    const target = this.focusPoint();
    const pos = node.position();
    cy.animate({
      zoom,
      pan: { x: target.x - zoom * pos.x, y: target.y - zoom * pos.y },
      duration: this.reducedMotion ? 0 : 400,
      easing: 'ease-in-out-cubic',
    });
  }

  focusEdge(id: string): void {
    const cy = this.cy;
    const edge = cy?.getElementById(id);
    if (!cy || !edge || edge.empty()) return;
    this.fitTo(edge.connectedNodes(), 120);
  }

  /** « Retirer de la visualisation » : les nœuds restent dans la base, ils quittent seulement l'écran. */
  removeFromView(ids: string[]): void {
    this.closeMenu();
    const nodeIds = ids.filter((id) => this.nodes.has(id));
    if (!nodeIds.length) {
      this.notify('Seuls les nœuds peuvent être retirés de la visualisation');
      return;
    }
    this.checkpoint();
    this.removeNodes(nodeIds);
    this.notify(`${plural(nodeIds.length, 'nœud retiré', 'nœuds retirés')} de la visualisation`);
  }

  removeSelection(): void {
    this.removeFromView(this.selectedIds());
  }

  removeFiltered(): void {
    this.closeMenu();
    const ids = [...this.nodes.values()].filter((n) => this.isFiltered(n)).map((n) => n.id);
    if (!ids.length) {
      this.notify('Aucun élément filtré à retirer');
      return;
    }
    this.checkpoint();
    this.removeNodes(ids);
    this.notify(`${plural(ids.length, 'nœud filtré retiré', 'nœuds filtrés retirés')}`);
  }

  /** Retire les voisins qui ne sont reliés qu'à ce nœud. */
  collapse(id: string): void {
    this.closeMenu();
    const leaves = [...(this.neighbors.get(id) ?? [])].filter(
      (n) => this.neighbors.get(n)?.size === 1 && !this.pinned.has(n) && n !== this.originId,
    );
    if (!leaves.length) {
      this.notify('Aucun voisin isolé à replier');
      return;
    }
    this.checkpoint();
    this.removeNodes(leaves);
    this.notify(plural(leaves.length, 'voisin replié', 'voisins repliés'));
  }

  /** Ne garde que ces nœuds et leurs voisins affichés. */
  isolate(ids: string[]): void {
    this.closeMenu();
    const keep = new Set(ids);
    for (const id of ids) for (const n of this.neighbors.get(id) ?? []) keep.add(n);
    const removed = [...this.nodes.keys()].filter((n) => !keep.has(n));
    if (!removed.length) {
      this.notify('Rien à retirer');
      return;
    }
    this.checkpoint();
    this.removeNodes(removed);
    this.runLayout(undefined, { record: false });
    this.notify(plural(removed.length, 'nœud retiré', 'nœuds retirés'));
  }

  /** Épingle ou libère des nœuds. Sans argument `pin`, bascule selon le premier nœud. */
  togglePin(ids: string[], pin?: boolean): void {
    this.closeMenu();
    const cy = this.cy;
    if (!cy || !ids.length) return;
    const target = pin ?? !this.pinned.has(ids[0]);
    cy.batch(() => {
      for (const id of ids) {
        const node = cy.getElementById(id);
        if (node.empty()) continue;
        if (target) {
          this.pinned.add(id);
          node.lock();
        } else {
          this.pinned.delete(id);
          node.unlock();
        }
        node.data('pin', target ? PIN_IMAGE : NO_IMAGE);
      }
    });
    this.notify(
      target
        ? ids.length > 1
          ? `${formatNumber(ids.length)} nœuds épinglés`
          : 'Position épinglée : le nœud ne bougera plus'
        : 'Position libérée',
    );
    this.bump();
  }

  // ================================================================ Historique

  undo(): void {
    const previous = this.undoStack.pop();
    if (!previous) return;
    this.redoStack.push(this.snapshot());
    this.restore(previous);
    this.updateHistorySignals();
    this.notify('Action annulée');
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.snapshot());
    this.restore(next);
    this.updateHistorySignals();
    this.notify('Action rétablie');
  }

  private checkpoint(): void {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift();
    this.redoStack = [];
    this.updateHistorySignals();
  }

  private updateHistorySignals(): void {
    this.canUndo.set(this.undoStack.length > 0);
    this.canRedo.set(this.redoStack.length > 0);
  }

  private snapshot(): Snapshot {
    const positions: Record<string, Position> = {};
    this.cy?.nodes().forEach((n) => {
      positions[n.id()] = { x: n.position('x'), y: n.position('y') };
    });
    return {
      nodes: [...this.nodes.values()],
      edges: [...this.edges.values()],
      positions,
      pinned: [...this.pinned],
      originId: this.originId,
    };
  }

  private restore(s: Snapshot): void {
    const cy = this.cy;
    if (!cy) return;
    this.stopLayouts();
    this.closeMenu();
    this.nodes.clear();
    this.edges.clear();
    this.pinned.clear();
    for (const n of s.nodes) this.nodes.set(n.id, n);
    for (const e of s.edges) this.edges.set(e.id, e);
    for (const id of s.pinned) this.pinned.add(id);
    this.originId = s.originId;
    this.rebuildNeighborIndex();
    cy.batch(() => {
      cy.elements().remove();
      cy.add(
        s.nodes.map((n) => ({
          group: 'nodes' as const,
          data: { id: n.id, ...this.nodeData(n) },
          position: s.positions[n.id] ?? { x: 0, y: 0 },
        })),
      );
      this.syncEdges();
      this.applyFilters();
      for (const id of s.pinned) cy.getElementById(id).lock();
    });
    this.queueSelectionSync();
    this.bump();
  }

  // ================================================================ Vue globale

  runLayout(name: LayoutName = this.layoutName(), opts: { animate?: boolean; record?: boolean } = {}): void {
    const cy = this.cy;
    this.closeMenu();
    this.layoutName.set(name);
    if (!cy) return;
    const eles = cy.elements().not('.filtered');
    if (eles.nodes().empty()) return;
    if (opts.record !== false) this.checkpoint();
    const big = eles.nodes().length > BIG_GRAPH;
    const animate = (opts.animate ?? true) && !this.reducedMotion && !big;
    const base = { animate, animationDuration: 650, fit: false, padding: 60, nodeDimensionsIncludeLabels: !big };
    const pinnedNodes = eles
      .nodes()
      .filter((n) => this.pinned.has(n.id()))
      .nodes();
    const root = cy.getElementById(this.layoutRootId(eles));
    const options: Record<string, unknown> =
      name === 'fcose'
        ? {
            ...base,
            name,
            quality: big ? 'default' : 'proof',
            randomize: true,
            nodeRepulsion: () => 11000,
            idealEdgeLength: () => 110,
            nodeSeparation: 110,
            gravity: 0.25,
            fixedNodeConstraint: pinnedNodes.nonempty()
              ? pinnedNodes.map((n) => ({ nodeId: n.id(), position: { ...n.position() } }))
              : undefined,
          }
        : name === 'concentric'
          ? { ...base, name, concentric: (n: NodeSingular) => n.degree(false), levelWidth: () => 2, minNodeSpacing: 30 }
          : name === 'breadthfirst'
            ? {
                ...base,
                name,
                directed: false,
                spacingFactor: 1.1,
                roots: root,
                // Arbre de gauche à droite : un niveau très peuplé devient une colonne.
                transform: (_n: NodeSingular, p: Position) => ({ x: p.y * 1.6, y: p.x * 0.6 }),
              }
            : { ...base, name, spacingFactor: 1.05, avoidOverlap: true };
    // Un nœud à des centaines de voisins « feuilles » : on dispose le reste du graphe par forces,
    // puis ses feuilles en disque autour de lui. Bien plus rapide et plus lisible qu'une
    // disposition par forces de milliers de nœuds.
    const hubs = name === 'fcose' ? this.hubLeaves() : new Map<string, string[]>();
    const leafIds = new Set([...hubs.values()].flat());
    const core = leafIds.size
      ? eles.filter((e) =>
          e.isNode() ? !leafIds.has(e.id()) : !leafIds.has(e.source().id()) && !leafIds.has(e.target().id()),
        )
      : eles;
    if (leafIds.size) {
      const small = core.nodes().length <= BIG_GRAPH;
      Object.assign(options, { quality: small ? 'proof' : 'default', nodeDimensionsIncludeLabels: small, animate: false });
    }
    this.stopLayouts();
    const layout = core.layout(options as unknown as LayoutOptions);
    this.startLayout(layout, () => {
      if (leafIds.size) {
        for (const [hubId, leaves] of hubs) {
          const hub = cy.getElementById(hubId) as NodeSingular;
          this.clearSpaceForDisk(hub, leaves, hubs);
          const positions = this.placeInDisk(hub, leaves, hubs);
          cy.batch(() => leaves.forEach((id) => cy.getElementById(id).position(positions.get(id)!)));
        }
        this.fitTo(undefined, 40, false);
      } else if (name === 'fcose') {
        this.removeOverlaps(animate, () => this.fitTo(undefined, 60, animate));
      } else {
        this.fitTo(undefined, 60, animate);
      }
    });
  }

  /** Nœuds affichés qui ont plus de CROWD voisins, avec leurs voisins qui ne sont reliés qu'à eux. */
  private hubLeaves(): Map<string, string[]> {
    const hubs = new Map<string, string[]>();
    for (const [id, set] of this.neighbors) {
      if (set.size <= CROWD || this.isFiltered(this.nodes.get(id)!)) continue;
      const leaves = [...set].filter(
        (n) => this.neighbors.get(n)?.size === 1 && !this.pinned.has(n) && !this.isFiltered(this.nodes.get(n)!),
      );
      if (leaves.length > CROWD) hubs.set(id, leaves);
    }
    return hubs;
  }

  /** Cadre les éléments dans la partie visible de la zone (hors panneau latéral). */
  fitTo(eles?: Collection | NodeCollection, padding = 60, animate = !this.reducedMotion): void {
    const cy = this.cy;
    if (!cy) return;
    const target = eles ?? cy.elements().not('.filtered');
    if (target.empty()) return;
    const bb = target.boundingBox();
    const w = cy.width();
    const h = cy.height();
    if (!w || !h) return;
    const pad = Math.min(padding, w * 0.06);
    const inset = this.effectiveInset();
    const availableW = w - inset - 2 * pad;
    const availableH = h - 2 * pad;
    let zoom = Math.min(availableW / Math.max(bb.w, 1), availableH / Math.max(bb.h, 1));
    zoom = Math.max(cy.minZoom(), Math.min(MAX_FIT_ZOOM, zoom));
    const pan = {
      x: inset + pad + availableW / 2 - (zoom * (bb.x1 + bb.x2)) / 2,
      y: h / 2 - (zoom * (bb.y1 + bb.y2)) / 2,
    };
    if (animate && cy.nodes().length <= BIG_GRAPH) {
      cy.animate({ zoom, pan, duration: ANIMATION_MS, easing: 'ease-in-out-cubic' });
    } else {
      cy.viewport({ zoom, pan });
    }
  }

  zoomBy(factor: number): void {
    const cy = this.cy;
    if (!cy) return;
    const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor));
    cy.animate({
      zoom: { level, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } },
      duration: this.reducedMotion ? 0 : 180,
    });
  }

  exportPng(): void {
    this.closeMenu();
    const cy = this.cy;
    if (!cy || cy.nodes().empty()) {
      this.notify('Le graphe est vide : rien à exporter');
      return;
    }
    const blob = cy.png({ output: 'blob', bg: '#ffffff', full: true, scale: 2, maxWidth: 5000, maxHeight: 5000 });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `graphe-${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.notify('Image PNG exportée');
  }

  emptyGraph(): void {
    this.checkpoint();
    this.clearGraph();
    this.notify('Graphe vidé. Rechercher une entité pour recommencer.');
  }

  updateOptions(patch: Partial<ViewOptions>): void {
    const previous = this.options();
    this.options.set({ ...previous, ...patch });
    const cy = this.cy;
    if (!cy) return;
    cy.batch(() => {
      this.syncEdges();
      this.refreshNodes();
      this.applyFilters();
    });
    this.queueSelectionSync();
    this.bump();
  }

  toggleCategory(category: string): void {
    this.hiddenCategories.update((set) => toggled(set, category));
    this.afterFilterChange();
  }

  toggleValue(category: string, value: string): void {
    this.hiddenValues.update((set) => toggled(set, `${category}|${value}`));
    this.afterFilterChange();
  }

  toggleEdgeType(type: string): void {
    this.hiddenEdgeTypes.update((set) => toggled(set, type));
    this.afterFilterChange();
  }

  closeMenu(): void {
    if (this.menu()) this.menu.set(null);
  }

  // ================================================================ Vues dérivées (panneaux, menus)

  nodeDetails(id: string): NodeDetails | null {
    const dto = this.nodes.get(id);
    if (!dto) return null;
    const p = dto.properties;
    const cats = [...dto.categories].sort((a, b) => categoryDef(a).priority - categoryDef(b).priority);
    const known = new Set<string>();
    const statuses: { label: string; color: string }[] = [];
    const sections: CategorySection[] = cats.map((c) => {
      const def = categoryDef(c);
      def.titleKeys?.forEach((k) => known.add(k));
      def.fields.forEach((f) => known.add(f.key));
      if (def.statusKey) {
        const s = def.statuses?.[String(p[def.statusKey])];
        if (s) statuses.push({ label: s.label, color: s.color });
      }
      return {
        key: c,
        label: def.label,
        color: def.color,
        fields: def.fields
          .filter((f) => !isEmpty(p[f.key]))
          .map((f) => this.fieldView(c, f, p[f.key])),
      };
    });
    const extra: FieldView[] = Object.entries(p)
      .filter(([key, value]) => !known.has(key) && !isEmpty(value))
      .map(([key, value]) => ({ key, label: key, value: formatValue(value) }));

    const neighborViews: NeighborView[] = [];
    const seen = new Set<string>();
    for (const e of this.edges.values()) {
      if (e.source !== id && e.target !== id) continue;
      const otherId = e.source === id ? e.target : e.source;
      if (seen.has(otherId)) continue;
      seen.add(otherId);
      const ref = this.nodeRef(otherId);
      if (ref) neighborViews.push({ ...ref, relation: edgeTypeDef(e.type).label });
    }
    neighborViews.sort((a, b) => a.categoryLabel.localeCompare(b.categoryLabel) || a.title.localeCompare(b.title));

    return {
      ...this.nodeRef(id)!,
      detail: categoryDef(primaryCategory(dto.categories)).detail?.(p) ?? '',
      categories: cats.map((c) => ({ key: c, label: categoryDef(c).label, color: categoryDef(c).color })),
      statuses,
      sections,
      extra,
      relations: this.relationsOf(id),
      neighborCategories: this.neighborCategoriesOf(id),
      neighbors: neighborViews.slice(0, 40),
      neighborsTotal: neighborViews.length,
      hidden: this.hiddenCount(id),
      degree: dto.stats?.degree ?? neighborViews.length,
      pinned: this.pinned.has(id),
      isOrigin: id === this.originId,
    };
  }

  edgeDetails(id: string): EdgeDetails | null {
    const visual = this.visualEdges.get(id);
    if (!visual) return null;
    const def = edgeTypeDef(visual.type);
    const raws = visual.rawIds.map((rid) => this.edges.get(rid)!).filter(Boolean);
    const sortKey = def.fields[0]?.key;
    if (sortKey) raws.sort((a, b) => String(a.properties[sortKey]).localeCompare(String(b.properties[sortKey])));
    const columns: FieldDef[] = def.fields.length
      ? def.fields
      : Object.keys(raws[0]?.properties ?? {}).map((key) => ({ key, label: key }));
    return {
      id,
      typeKey: visual.type,
      typeLabel: def.label,
      color: def.color,
      directed: def.directed,
      source: this.nodeRef(visual.source)!,
      target: this.nodeRef(visual.target)!,
      count: raws.length,
      ended: !!def.endField && raws.every((e) => isPastDate(e.properties[def.endField!])),
      columns: columns.map((c) => c.label),
      rows: raws.map((e) => ({
        id: e.id,
        cells: columns.map((c) => formatValue(e.properties[c.key], c.format)),
      })),
    };
  }

  multiDetails(ids: string[]): MultiDetails {
    const nodeIds = ids.filter((id) => this.nodes.has(id));
    const byCategory = new Map<string, number>();
    for (const id of nodeIds) {
      for (const c of this.nodes.get(id)!.categories) byCategory.set(c, (byCategory.get(c) ?? 0) + 1);
    }
    return {
      nodes: nodeIds.length,
      edges: ids.length - nodeIds.length,
      byCategory: this.countItems(byCategory),
      hidden: nodeIds.reduce((s, id) => s + this.hiddenCount(id), 0),
      items: nodeIds.slice(0, 40).map((id) => this.nodeRef(id)!),
      pinnedAll: nodeIds.length > 0 && nodeIds.every((id) => this.pinned.has(id)),
    };
  }

  nodeMenuModel(id: string): NodeMenuModel | null {
    const ref = this.nodeRef(id);
    if (!ref) return null;
    const selected = this.selectedIds().filter((s) => this.nodes.has(s));
    const targets = selected.length > 1 && selected.includes(id) ? selected : [id];
    const sum = (f: (n: string) => number) => targets.reduce((s, n) => s + f(n), 0);
    const expandCategories = CATEGORY_KEYS.map((key) => ({
      key,
      label: categoryDef(key).label,
      color: categoryDef(key).color,
      count: sum((n) => this.nodes.get(n)?.stats?.degreeByCategory?.[key] ?? 0),
      hidden: sum((n) => this.hiddenByCategory(n, key)),
    })).filter((c) => c.hidden > 0);
    const visible = [...(this.neighbors.get(id) ?? [])].filter((n) => !this.isFiltered(this.nodes.get(n)!));
    const byCategory = new Map<string, number>();
    for (const n of visible) {
      for (const c of this.nodes.get(n)!.categories) byCategory.set(c, (byCategory.get(c) ?? 0) + 1);
    }
    return {
      id,
      ref,
      targets,
      hidden: sum((n) => this.hiddenCount(n)),
      expandCategories,
      visibleNeighbors: visible.length,
      selectCategories: this.countItems(byCategory),
      pinned: this.pinned.has(id),
    };
  }

  nodeRef(id: string): NodeRef | null {
    const dto = this.nodes.get(id);
    if (!dto) return null;
    const def = categoryDef(primaryCategory(dto.categories));
    return {
      id,
      title: nodeTitle(dto.categories, dto.properties),
      categoryLabel: dto.categories.map((c) => categoryDef(c).label).join(' + '),
      icon: def.icon,
      colors: nodeColors(dto.categories, dto.properties, this.options().colorBy === 'category'),
    };
  }

  relationsOf(id: string): RelationView[] {
    const dto = this.nodes.get(id);
    const totals = dto?.stats?.degreeByEdgeType ?? {};
    const shownByType = this.neighborsByType.get(id);
    const types = new Set([...Object.keys(totals), ...(shownByType?.keys() ?? [])]);
    return [...types]
      .map((type) => {
        const def = edgeTypeDef(type);
        const shown = shownByType?.get(type)?.size ?? 0;
        const total = Math.max(totals[type] ?? 0, shown);
        return { type, label: def.label, color: def.color, shown, total, hidden: total - shown };
      })
      .sort((a, b) => b.hidden - a.hidden || b.total - a.total);
  }

  neighborCategoriesOf(id: string): (CountItem & { shown: number; hidden: number })[] {
    const dto = this.nodes.get(id);
    const totals = dto?.stats?.degreeByCategory ?? {};
    return CATEGORY_KEYS.filter((key) => totals[key])
      .map((key) => {
        const hidden = this.hiddenByCategory(id, key);
        return {
          key,
          label: categoryDef(key).label,
          color: categoryDef(key).color,
          count: totals[key],
          shown: totals[key] - hidden,
          hidden,
        };
      })
      .sort((a, b) => b.hidden - a.hidden || b.count - a.count);
  }

  hiddenCount(id: string): number {
    const total = this.nodes.get(id)?.stats?.degree ?? 0;
    return Math.max(0, total - (this.neighbors.get(id)?.size ?? 0));
  }

  isPinned(id: string): boolean {
    return this.pinned.has(id);
  }

  private hiddenByCategory(id: string, category: string): number {
    const total = this.nodes.get(id)?.stats?.degreeByCategory?.[category] ?? 0;
    let shown = 0;
    for (const n of this.neighbors.get(id) ?? []) if (this.nodes.get(n)?.categories.includes(category)) shown++;
    return Math.max(0, total - shown);
  }

  private hiddenByEdgeType(id: string, type: string): number {
    const total = this.nodes.get(id)?.stats?.degreeByEdgeType?.[type] ?? 0;
    return Math.max(0, total - (this.neighborsByType.get(id)?.get(type)?.size ?? 0));
  }

  private hiddenEstimate(ids: string[], opts: ExpandOptions): number {
    return ids.reduce((sum, id) => {
      if (opts.categories?.length) {
        return sum + Math.max(...opts.categories.map((c) => this.hiddenByCategory(id, c)));
      }
      if (opts.edgeTypes?.length) {
        return sum + Math.max(...opts.edgeTypes.map((t) => this.hiddenByEdgeType(id, t)));
      }
      return sum + this.hiddenCount(id);
    }, 0);
  }

  private fieldView(category: string, f: FieldDef, value: unknown): FieldView {
    if (f.format === 'status') {
      const s = categoryDef(category).statuses?.[String(value)];
      return { key: f.key, label: f.label, value: s?.label ?? String(value), color: s?.color };
    }
    return { key: f.key, label: f.label, value: formatValue(value, f.format as FieldFormat) };
  }

  private countItems(counts: Map<string, number>): CountItem[] {
    return CATEGORY_KEYS.filter((k) => counts.get(k)).map((key) => ({
      key,
      label: categoryDef(key).label,
      color: categoryDef(key).color,
      count: counts.get(key)!,
    }));
  }

  // ================================================================ Synchronisation Cytoscape

  /** Fusionne une réponse du backend dans le graphe et renvoie les ids des nouveaux nœuds. */
  private applyResponse(response: GraphResponse, anchorId: string | null, relayout = true): string[] {
    const cy = this.cy;
    if (!cy) return [];
    this.stopLayouts();
    const fresh: GraphNodeDto[] = [];
    for (const n of response.nodes) {
      if (!this.nodes.has(n.id)) fresh.push(n);
      this.nodes.set(n.id, n);
    }
    for (const e of response.edges) {
      if (this.nodes.has(e.source) && this.nodes.has(e.target)) this.edges.set(e.id, e);
    }
    this.rebuildNeighborIndex();

    const anchor = anchorId ? cy.getElementById(anchorId) : null;
    const freshIds = fresh.map((n) => n.id);
    const many = freshIds.length > RING_THRESHOLD;
    const anchorNode = anchor?.nonempty() ? (anchor as NodeSingular) : null;
    let positions: Map<string, Position>;
    if (many && anchorNode) {
      // Le disque regroupe toutes les feuilles du nœud, y compris celles d'une extension précédente.
      const groups = this.hubLeaves();
      const diskIds = [...new Set([...freshIds, ...(groups.get(anchorNode.id()) ?? [])])];
      this.clearSpaceForDisk(anchorNode, diskIds, groups);
      positions = this.placeInDisk(anchorNode, diskIds, groups);
    } else {
      positions = many ? this.placeInDisk(null, freshIds) : this.placeAround(anchorNode, freshIds);
    }
    const freshSet = new Set(freshIds);
    cy.batch(() => {
      for (const [id, position] of positions) if (!freshSet.has(id)) cy.getElementById(id).position(position);
      cy.add(
        fresh.map((n) => ({
          group: 'nodes' as const,
          data: { id: n.id, ...this.nodeData(n) },
          position: positions.get(n.id) ?? { x: 0, y: 0 },
        })),
      );
      this.syncEdges();
      this.refreshNodes();
      this.applyFilters();
    });
    if (!many) this.flash(freshIds);
    if (relayout && freshIds.length) {
      if (many) {
        this.fitTo(undefined, 40, false);
      } else {
        this.incrementalLayout(freshIds);
      }
    }
    this.bump();
    return freshIds;
  }

  private removeNodes(ids: string[]): void {
    const cy = this.cy;
    if (!cy || !ids.length) return;
    const removed = new Set(ids);
    for (const id of ids) {
      this.nodes.delete(id);
      this.pinned.delete(id);
    }
    for (const [edgeId, e] of this.edges) {
      if (removed.has(e.source) || removed.has(e.target)) this.edges.delete(edgeId);
    }
    if (this.originId && removed.has(this.originId)) this.originId = null;
    this.rebuildNeighborIndex();
    cy.batch(() => {
      cy.nodes()
        .filter((n) => removed.has(n.id()))
        .remove();
      this.syncEdges();
      this.refreshNodes();
      this.applyFilters();
    });
    this.queueSelectionSync();
    this.bump();
  }

  private clearGraph(): void {
    this.stopLayouts();
    this.closeMenu();
    this.nodes.clear();
    this.edges.clear();
    this.pinned.clear();
    this.visualEdges.clear();
    this.originId = null;
    this.rebuildNeighborIndex();
    this.cy?.elements().remove();
    this.selectedIds.set([]);
    this.bump();
  }

  /** Crée, met à jour ou supprime les traits Cytoscape à partir des liens bruts. */
  private syncEdges(): void {
    const cy = this.cy!;
    const group = this.options().groupEdges;
    const defs = new Map<string, VisualEdge>();
    for (const e of this.edges.values()) {
      const key = group ? `grp:${e.type}:${e.source}>${e.target}` : e.id;
      let visual = defs.get(key);
      if (!visual) {
        visual = { id: key, type: e.type, source: e.source, target: e.target, rawIds: [] };
        defs.set(key, visual);
      }
      visual.rawIds.push(e.id);
    }
    this.visualEdges = defs;
    const degree = new Map<string, number>();
    for (const v of defs.values()) {
      degree.set(v.source, (degree.get(v.source) ?? 0) + 1);
      degree.set(v.target, (degree.get(v.target) ?? 0) + 1);
    }
    this.visualDegree = degree;
    cy.edges()
      .filter((edge) => !defs.has(edge.id()))
      .remove();
    const toAdd: cytoscape.ElementDefinition[] = [];
    for (const visual of defs.values()) {
      const data = this.edgeData(visual);
      const existing = cy.getElementById(visual.id);
      if (existing.nonempty()) {
        existing.data(data);
      } else {
        toAdd.push({ group: 'edges', data: { id: visual.id, source: visual.source, target: visual.target, ...data } });
      }
    }
    if (toAdd.length) cy.add(toAdd);
  }

  private refreshNodes(): void {
    this.cy?.nodes().forEach((node) => {
      const dto = this.nodes.get(node.id());
      if (dto) node.data(this.nodeData(dto));
    });
  }

  private isFiltered(n: GraphNodeDto): boolean {
    const categories = this.hiddenCategories();
    const values = this.hiddenValues();
    return n.categories.some((c) => {
      if (categories.has(c)) return true;
      const key = categoryDef(c).statusKey;
      return !!key && values.has(`${c}|${String(n.properties[key])}`);
    });
  }

  private applyFilters(): void {
    const cy = this.cy;
    if (!cy) return;
    const hiddenEdges = this.hiddenEdgeTypes();
    cy.nodes().forEach((n) => {
      const dto = this.nodes.get(n.id());
      n.toggleClass('filtered', !!dto && this.isFiltered(dto));
    });
    cy.edges().forEach((e) => {
      e.toggleClass(
        'filtered',
        hiddenEdges.has(e.data('type')) || e.source().hasClass('filtered') || e.target().hasClass('filtered'),
      );
    });
  }

  private afterFilterChange(): void {
    this.cy?.batch(() => this.applyFilters());
    this.cy?.$('.filtered:selected').unselect();
    this.bump();
  }

  private showCategories(categories: string[]): void {
    const hidden = this.hiddenCategories();
    if (categories.some((c) => hidden.has(c))) {
      this.hiddenCategories.set(new Set([...hidden].filter((c) => !categories.includes(c))));
      this.afterFilterChange();
    }
  }

  private nodeData(n: GraphNodeDto): Record<string, unknown> {
    const o = this.options();
    const primary = categoryDef(primaryCategory(n.categories));
    const colors = nodeColors(n.categories, n.properties, o.colorBy === 'category');
    const hidden = this.hiddenCount(n.id);
    const size =
      o.sizeBy === 'uniform' ? 44 : o.sizeBy === 'degree' ? sizeForDegree(n.stats?.degree ?? 0) : primary.size;
    const badge = o.badges && hidden > 0;
    const badgeBox = badge ? badgeSize(hidden, size) : { w: 1, h: 1 };
    return {
      label: o.nodeLabels ? primary.title(n.properties) : '',
      left: colors.left,
      right: colors.right,
      size,
      icon: iconUri(primary.icon, colors.icon),
      badge: badge ? badgeUri(hidden) : NO_IMAGE,
      badgeW: badgeBox.w,
      badgeH: badgeBox.h,
      pin: this.pinned.has(n.id) ? PIN_IMAGE : NO_IMAGE,
      hidden,
    };
  }

  private edgeData(visual: VisualEdge): Record<string, unknown> {
    const def = edgeTypeDef(visual.type);
    const o = this.options();
    const raws = visual.rawIds.map((id) => this.edges.get(id)!);
    const count = raws.length;
    const width = o.widthBy === 'uniform' ? MIN_EDGE_WIDTH : edgeWidthForCount(count);
    const ended = !!def.endField && raws.every((e) => isPastDate(e.properties[def.endField!]));
    const metric = o.edgeCounts && count > 1 ? `×${count}` : '';
    const crowd =
      (this.visualDegree.get(visual.source) ?? 0) > CROWD || (this.visualDegree.get(visual.target) ?? 0) > CROWD;
    return {
      crowd: crowd ? 1 : 0,
      type: visual.type,
      count,
      width,
      color: def.color,
      lineStyle: ended ? 'dashed' : 'solid',
      arrow: def.directed ? 'triangle' : 'none',
      arrowScale: arrowScaleForWidth(width),
      label: o.edgeLabels ? [def.label, count > 1 ? `×${count}` : ''].filter(Boolean).join(' ') : metric,
    };
  }

  private rebuildNeighborIndex(): void {
    const all = new Map<string, Set<string>>();
    const byType = new Map<string, Map<string, Set<string>>>();
    const add = (a: string, b: string, type: string) => {
      let set = all.get(a);
      if (!set) all.set(a, (set = new Set()));
      set.add(b);
      let types = byType.get(a);
      if (!types) byType.set(a, (types = new Map()));
      let typed = types.get(type);
      if (!typed) types.set(type, (typed = new Set()));
      typed.add(b);
    };
    for (const e of this.edges.values()) {
      add(e.source, e.target, e.type);
      add(e.target, e.source, e.type);
    }
    this.neighbors = all;
    this.neighborsByType = byType;
  }

  private visibleNodeIds(): string[] {
    return [...this.nodes.values()].filter((n) => !this.isFiltered(n)).map((n) => n.id);
  }

  private visibleDegree(id: string): number {
    let degree = 0;
    for (const n of this.neighbors.get(id) ?? []) if (!this.isFiltered(this.nodes.get(n)!)) degree++;
    return degree;
  }

  /** Place les nouveaux nœuds en arc autour du nœud étendu, du côté opposé au reste du graphe. */
  private placeAround(anchor: NodeSingular | null, ids: string[]): Map<string, Position> {
    const positions = new Map<string, Position>();
    if (!ids.length) return positions;
    const n = ids.length;
    const { center, base } = this.anchorFrame(anchor, ids);
    const radius = n === 1 && !anchor ? 0 : 150 + Math.max(0, n - 6) * 9;
    const arc = Math.min(2 * Math.PI, Math.PI / 2 + n * (Math.PI / 10));
    const fullCircle = arc >= 2 * Math.PI - 1e-6;
    ids.forEach((id, i) => {
      const t = n === 1 ? 0 : fullCircle ? i / n : i / (n - 1) - 0.5;
      const angle = base + t * (fullCircle ? 2 * Math.PI : arc);
      positions.set(id, { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) });
    });
    return positions;
  }

  /**
   * Éloigne un nœud très connecté du reste du graphe, dans sa direction actuelle,
   * pour que son disque de voisins ne recouvre pas les autres nœuds.
   */
  private clearSpaceForDisk(hub: NodeSingular, diskIds: string[], groups: Map<string, string[]>): void {
    const cy = this.cy!;
    if (this.pinned.has(hub.id())) return;
    const skip = new Set([...diskIds, hub.id()]);
    for (const [other, leaves] of groups) if (other !== hub.id()) leaves.forEach((l) => skip.add(l));
    const others = cy.nodes().filter((n) => !skip.has(n.id()));
    if (others.empty()) return;
    const bb = others.boundingBox({ includeLabels: false });
    const center = { x: (bb.x1 + bb.x2) / 2, y: (bb.y1 + bb.y2) / 2 };
    const p = hub.position();
    let dx = p.x - center.x;
    let dy = p.y - center.y;
    let d = Math.hypot(dx, dy);
    if (d < 1) {
      dx = 1;
      dy = 0;
      d = 1;
    }
    const needed = Math.hypot(bb.w, bb.h) / 2 + diskRadius(diskIds.length) + DISK_MARGIN;
    if (d < needed) hub.position({ x: center.x + (dx / d) * needed, y: center.y + (dy / d) * needed });
  }

  /**
   * Beaucoup de nouveaux nœuds : disque en spirale (phyllotaxie) centré sur le nœud
   * étendu, à densité constante. Les nœuds déjà affichés trop proches sont repoussés
   * hors du disque, dans leur direction actuelle, pour que rien ne se superpose.
   */
  private placeInDisk(
    anchor: NodeSingular | null,
    ids: string[],
    groups: Map<string, string[]> = this.hubLeaves(),
  ): Map<string, Position> {
    const positions = new Map<string, Position>();
    const { center } = this.anchorFrame(anchor, ids);
    const golden = Math.PI * (3 - Math.sqrt(5));
    ids.forEach((id, i) => {
      const r = diskRadius(i);
      const angle = i * golden;
      positions.set(id, { x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) });
    });
    const outer = diskRadius(ids.length) + DISK_MARGIN;
    const fresh = new Set(ids);
    // Les feuilles d'un autre nœud très connecté suivent leur nœud au lieu d'être repoussées une à une.
    const members = new Set<string>();
    for (const [hub, leaves] of groups) if (hub !== anchor?.id()) leaves.forEach((l) => members.add(l));
    const cy = this.cy!;
    cy.nodes().forEach((n) => {
      const id = n.id();
      if (fresh.has(id) || id === anchor?.id() || this.pinned.has(id) || members.has(id)) return;
      const p = n.position();
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      const d = Math.hypot(dx, dy);
      if (d >= outer) return;
      const ux = d > 1 ? dx / d : 1;
      const uy = d > 1 ? dy / d : 0;
      const target = outer + d * 0.6;
      const next = { x: center.x + ux * target, y: center.y + uy * target };
      n.position(next);
      for (const leafId of groups.get(id) ?? []) {
        const leaf = cy.getElementById(leafId);
        if (leaf.nonempty() && !fresh.has(leafId)) {
          leaf.position({ x: leaf.position('x') + next.x - p.x, y: leaf.position('y') + next.y - p.y });
        }
      }
    });
    return positions;
  }

  private anchorFrame(anchor: NodeSingular | null, ids: string[]): { center: Position; base: number } {
    const cy = this.cy!;
    let center: Position = { x: 0, y: 0 };
    let base = -Math.PI / 2;
    const fresh = new Set(ids);
    const others = cy.nodes().filter((node) => !fresh.has(node.id()) && node.id() !== anchor?.id());
    if (anchor) {
      center = { ...anchor.position() };
      if (others.nonempty() && others.length < 2000) {
        const bb = others.boundingBox();
        const dx = center.x - (bb.x1 + bb.x2) / 2;
        const dy = center.y - (bb.y1 + bb.y2) / 2;
        if (Math.hypot(dx, dy) > 1) base = Math.atan2(dy, dx);
      }
    } else if (others.nonempty()) {
      const bb = others.boundingBox();
      center = { x: bb.x2 + 160, y: (bb.y1 + bb.y2) / 2 };
    }
    return { center, base };
  }

  /**
   * Mise en page incrémentale : on repart des positions actuelles (les nouveaux nœuds
   * sont déjà en arc autour du nœud étendu), le graphe se rééquilibre sans tout
   * redistribuer. Les nœuds épinglés ne bougent pas.
   */
  private incrementalLayout(freshIds: string[]): void {
    const cy = this.cy!;
    const eles = cy.elements().not('.filtered');
    const freshSet = new Set(freshIds);
    const freshNodes = eles.nodes().filter((n) => freshSet.has(n.id()));
    if (freshNodes.empty()) return;
    if (eles.nodes().length > BIG_GRAPH) {
      this.ensureVisible(freshNodes);
      return;
    }
    const fixed: { nodeId: string; position: Position }[] = [];
    eles.nodes().forEach((n) => {
      if (this.pinned.has(n.id())) fixed.push({ nodeId: n.id(), position: { x: n.position('x'), y: n.position('y') } });
    });
    const animate = !this.reducedMotion;
    const layout = eles.layout({
      name: 'fcose',
      quality: 'proof',
      randomize: false,
      animate,
      animationDuration: ANIMATION_MS,
      fit: false,
      nodeDimensionsIncludeLabels: true,
      nodeRepulsion: () => 16000,
      idealEdgeLength: () => 120,
      gravity: 0.2,
      numIter: 2500,
      fixedNodeConstraint: fixed.length ? fixed : undefined,
    } as unknown as LayoutOptions);
    this.startLayout(layout, () => this.removeOverlaps(animate, () => this.ensureVisible(freshNodes)));
  }

  /**
   * fCoSE ne garantit pas l'absence de chevauchement : on écarte les nœuds
   * (libellé compris) dont les boîtes se recouvrent encore.
   */
  private removeOverlaps(animate: boolean, done: () => void): void {
    const cy = this.cy;
    if (!cy) return done();
    const nodes = cy.nodes().not('.filtered').nodes();
    if (nodes.length > BIG_GRAPH) return done();
    const boxes = nodes.map((n) => {
      const bb = n.boundingBox({ includeLabels: true, includeOverlays: false });
      const p = n.position();
      return {
        id: n.id(),
        x: p.x,
        y: p.y,
        offsetY: (bb.y1 + bb.y2) / 2 - p.y,
        hw: bb.w / 2,
        hh: bb.h / 2,
        fixed: this.pinned.has(n.id()),
      };
    });
    let moved = false;
    for (let iteration = 0; iteration < 60; iteration++) {
      let overlapping = false;
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          if (a.fixed && b.fixed) continue;
          const dx = b.x - a.x;
          const dy = b.y + b.offsetY - (a.y + a.offsetY);
          const ox = a.hw + b.hw - Math.abs(dx);
          const oy = a.hh + b.hh - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          overlapping = true;
          const shareA = a.fixed ? 0 : b.fixed ? 1 : 0.5;
          const shareB = 1 - shareA;
          if (ox < oy) {
            const shift = (dx >= 0 ? 1 : -1) * (ox + 1);
            a.x -= shift * shareA;
            b.x += shift * shareB;
          } else {
            const shift = (dy >= 0 ? 1 : -1) * (oy + 1);
            a.y -= shift * shareA;
            b.y += shift * shareB;
          }
        }
      }
      if (!overlapping) break;
      moved = true;
    }
    if (!moved) return done();
    const positions = new Map(boxes.map((b) => [b.id, { x: b.x, y: b.y }]));
    const layout = nodes.layout({
      name: 'preset',
      positions: (n: NodeSingular) => positions.get(n.id()) ?? n.position(),
      animate,
      animationDuration: 220,
      fit: false,
    } as unknown as LayoutOptions);
    this.startLayout(layout, done);
  }

  private ensureVisible(eles: Collection | NodeCollection): void {
    const cy = this.cy;
    if (!cy || eles.empty()) return;
    const view = cy.extent();
    const left = view.x1 + this.leftInset / cy.zoom();
    const bb = eles.boundingBox();
    const inside = bb.x1 >= left && bb.x2 <= view.x2 && bb.y1 >= view.y1 && bb.y2 <= view.y2;
    if (!inside) this.fitTo();
  }

  /**
   * Arrête la disposition en cours (et ses animations) avant de déplacer des nœuds :
   * sinon elle continuerait de les bouger, par exemple en décentrant un disque de voisins.
   */
  private stopLayouts(): void {
    this.layoutGen++;
    const layout = this.activeLayout;
    this.activeLayout = undefined;
    layout?.stop();
    this.cy?.nodes().stop(true, false);
  }

  private startLayout(layout: cytoscape.Layouts, onStop: () => void): void {
    const gen = this.layoutGen;
    this.activeLayout = layout;
    layout.one('layoutstop', () => {
      if (gen !== this.layoutGen) return;
      if (this.activeLayout === layout) this.activeLayout = undefined;
      onStop();
    });
    layout.run();
  }

  /** Racine de la disposition hiérarchique : sélection, sinon point de départ, sinon nœud le plus connecté. */
  private layoutRootId(eles: Collection): string {
    const candidates = [this.selectedIds()[0] ?? null, this.originId];
    for (const id of candidates) {
      if (id && eles.getElementById(id).nonempty() && this.nodes.has(id)) return id;
    }
    return eles.nodes().max((n) => n.degree(false)).ele.id();
  }

  /** Point où placer un nœud mis en avant : au-dessus du panneau sur mobile, hors panneau latéral sinon. */
  private focusPoint(): Position {
    const cy = this.cy!;
    const w = cy.width();
    const h = cy.height();
    return this.isNarrow() ? { x: w / 2, y: h * 0.24 } : { x: (w + this.effectiveInset()) / 2, y: h / 2 };
  }

  private keepInView(id: string): void {
    const cy = this.cy;
    const node = cy?.getElementById(id);
    if (!cy || !node || node.empty() || !node.selected()) return;
    const p = node.renderedPosition();
    const w = cy.width();
    const h = cy.height();
    const bottom = this.isNarrow() ? h * 0.38 : h - 40;
    const hidden = p.x < this.effectiveInset() + 30 || p.x > w - 30 || p.y < 30 || p.y > bottom;
    if (hidden) {
      const target = this.focusPoint();
      cy.animate({ panBy: { x: target.x - p.x, y: target.y - p.y }, duration: this.reducedMotion ? 0 : 300 });
    }
  }

  private isNarrow(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 900;
  }

  private effectiveInset(): number {
    const w = this.cy?.width() ?? 0;
    return w - this.leftInset > 360 ? this.leftInset : 0;
  }

  private highlight(node: NodeSingular): void {
    const cy = this.cy;
    if (!cy || this.menu() || node.removed() || cy.elements().length > 3000) return;
    const keep = node.closedNeighborhood();
    cy.batch(() => {
      cy.elements().not(keep).addClass('dimmed');
      keep.edges().addClass('highlighted');
    });
  }

  private clearHighlight(): void {
    const cy = this.cy;
    cy?.batch(() => cy.elements('.dimmed, .highlighted').removeClass('dimmed highlighted'));
  }

  private flash(ids: string[]): void {
    const cy = this.cy;
    if (!cy || !ids.length) return;
    const wanted = new Set(ids);
    const nodes = cy.nodes().filter((n) => wanted.has(n.id()));
    nodes.addClass('fresh');
    setTimeout(() => nodes.removeClass('fresh'), 1600);
  }

  private openMenu(position: Position, target: MenuTarget): void {
    clearTimeout(this.hoverTimer);
    this.clearHighlight();
    this.menu.set({ x: position.x, y: position.y, target });
  }

  private async run(task: () => Promise<void>, errorMessage: string): Promise<void> {
    this.loading.set(true);
    try {
      await task();
    } catch (error) {
      console.error(error);
      this.notify(errorMessage);
    } finally {
      this.loading.set(false);
    }
  }

  notify(text: string): void {
    const id = ++this.toastSeq;
    this.toast.set({ id, text });
    setTimeout(() => {
      if (this.toast()?.id === id) this.toast.set(null);
    }, 3600);
  }

  private bump(): void {
    this.revision.update((v) => v + 1);
  }
}

/** Test du point dans un polygone (lancer de rayon). */
function pointInPolygon(p: Position, polygon: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function toggled(set: ReadonlySet<string>, value: string): ReadonlySet<string> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
