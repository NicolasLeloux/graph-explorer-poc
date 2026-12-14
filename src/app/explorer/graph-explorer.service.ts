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
import { formatCompactAmount, formatValue, isEmpty, isPastDate, plural } from '../core/formatters';
import { GraphApi, INITIAL_NODE_ID } from '../core/graph-api';
import {
  edgeTypeDef,
  FieldDef,
  FieldFormat,
  nodeTitle,
  nodeTypeDef,
  situationDef,
  SituationDef,
} from '../core/graph-schema';
import { GraphEdgeDto, GraphNodeDto, GraphResponse, SearchHit } from '../core/graph.models';
import {
  arrowScaleForWidth,
  badgeUri,
  buildStylesheet,
  edgeWidthForAmount,
  edgeWidthForCount,
  iconUri,
  MIN_EDGE_WIDTH,
  NO_IMAGE,
  NODE_SIZE,
  PIN_IMAGE,
  riskColor,
  sizeForDegree,
  sizeForRisk,
} from './graph-style';

cytoscape.use(fcose);

export type ColorMode = 'situation' | 'type' | 'risk';
export type SizeMode = 'uniform' | 'degree' | 'risk';
export type WidthMode = 'count' | 'amount' | 'uniform';
export type LayoutName = 'fcose' | 'concentric' | 'breadthfirst' | 'circle' | 'grid';

export interface ViewOptions {
  colorBy: ColorMode;
  sizeBy: SizeMode;
  widthBy: WidthMode;
  /** Regroupe les liens de même type entre deux nœuds en un seul trait. */
  groupEdges: boolean;
  nodeLabels: boolean;
  edgeLabels: boolean;
  badges: boolean;
}

export type Selection = { kind: 'node'; id: string } | { kind: 'edge'; id: string } | null;
export type MenuTarget =
  { kind: 'node'; id: string } | { kind: 'edge'; id: string } | { kind: 'canvas' };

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

export interface FieldView {
  key: string;
  label: string;
  value: string;
  format: FieldFormat;
  color?: string;
}

export interface RelationView {
  type: string;
  label: string;
  expandLabel: string;
  color: string;
  shown: number;
  total: number;
  hidden: number;
}

export interface NodeRef {
  id: string;
  title: string;
  typeLabel: string;
  icon: string;
  color: string;
}

export interface NeighborView extends NodeRef {
  relation: string;
}

export interface NodeDetails extends NodeRef {
  typeKey: string;
  detail: string;
  situation: SituationDef | null;
  risk: number | null;
  fields: FieldView[];
  extra: FieldView[];
  relations: RelationView[];
  neighbors: NeighborView[];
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
  totalAmount: number | null;
  ended: boolean;
  columns: string[];
  rows: { id: string; cells: string[] }[];
}

interface VisualEdge {
  id: string;
  type: string;
  source: string;
  target: string;
  rawIds: string[];
}

const ANIMATION_MS = 500;
const MAX_FIT_ZOOM = 1.35;

/**
 * Cœur de l'explorateur : garde les nœuds et liens affichés, pilote l'instance
 * Cytoscape et expose l'état (sélection, menu, options de style, filtres)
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
  private neighbors = new Map<string, Set<string>>();
  private neighborsByType = new Map<string, Map<string, Set<string>>>();
  private originId: string | null = null;
  private toastSeq = 0;
  private hoverTimer?: ReturnType<typeof setTimeout>;
  /** Cytoscape émet aussi un « tap » en fin d'appui long : on l'ignore. */
  private tapholdAt = 0;
  private viewportListener?: (pan: Position, zoom: number) => void;
  /** Largeur couverte à gauche par le panneau flottant (le cadrage en tient compte). */
  private leftInset = 0;
  private readonly reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly options = signal<ViewOptions>({
    colorBy: 'situation',
    sizeBy: 'degree',
    widthBy: 'count',
    groupEdges: true,
    nodeLabels: true,
    edgeLabels: false,
    badges: true,
  });
  readonly layoutName = signal<LayoutName>('fcose');
  readonly hiddenNodeTypes = signal<ReadonlySet<string>>(new Set());
  readonly hiddenEdgeTypes = signal<ReadonlySet<string>>(new Set());
  readonly selection = signal<Selection>(null);
  readonly menu = signal<MenuState | null>(null);
  readonly loading = signal(false);
  readonly toast = signal<Toast | null>(null);
  /** Incrémenté à chaque changement du graphe : les vues dérivées se recalculent. */
  readonly revision = signal(0);

  readonly counts = computed(() => {
    this.revision();
    return { nodes: this.nodes.size, links: this.edges.size };
  });

  readonly nodeTypeCounts = computed(() => {
    this.revision();
    return this.countBy(this.nodes.values());
  });

  readonly edgeTypeCounts = computed(() => {
    this.revision();
    return this.countBy(this.edges.values());
  });

  // ================================================================ Initialisation

  init(container: HTMLElement): void {
    this.cy?.destroy();
    const cy = cytoscape({
      container,
      style: buildStylesheet(),
      minZoom: 0.15,
      maxZoom: 3,
      boxSelectionEnabled: false,
      selectionType: 'single',
    });
    this.cy = cy;
    // Pratique pour déboguer depuis la console du navigateur.
    (window as unknown as { cy: Core }).cy = cy;
    this.bindEvents(cy);
    document.fonts?.ready.then(() => cy.style().update());
    void this.loadInitialGraph();
  }

  destroy(): void {
    this.cy?.destroy();
    this.cy = undefined;
  }

  /** Quand la zone change de taille (ouverture du panneau), le centre de la vue reste en place. */
  resize(): void {
    const cy = this.cy;
    if (!cy) return;
    const w = cy.width();
    const h = cy.height();
    cy.resize();
    const dw = cy.width() - w;
    const dh = cy.height() - h;
    if (w && h && (dw || dh)) cy.panBy({ x: dw / 2, y: dh / 2 });
  }

  setLeftInset(px: number): void {
    this.leftInset = px;
  }

  onViewport(listener: (pan: Position, zoom: number) => void): void {
    this.viewportListener = listener;
    if (this.cy) listener(this.cy.pan(), this.cy.zoom());
  }

  private bindEvents(cy: Core): void {
    cy.on('tap', 'node', (e) => {
      if (Date.now() - this.tapholdAt < 1500) {
        this.tapholdAt = 0;
        return;
      }
      this.closeMenu();
      this.selection.set({ kind: 'node', id: e.target.id() });
      // Laisse le panneau s'ouvrir (la zone change de taille), puis garde le nœud en vue.
      setTimeout(() => this.keepInView(e.target.id()), 60);
    });
    cy.on('tap', 'edge', (e) => {
      this.closeMenu();
      this.selection.set({ kind: 'edge', id: e.target.id() });
    });
    cy.on('tap', (e) => {
      if (e.target === cy) {
        this.closeMenu();
        this.selection.set(null);
      }
    });
    // Clic droit (ou tap à deux doigts) : menu contextuel.
    cy.on('cxttap', (e) => {
      const t = e.target;
      const target: MenuTarget =
        t === cy
          ? { kind: 'canvas' }
          : t.isNode()
            ? { kind: 'node', id: t.id() }
            : { kind: 'edge', id: t.id() };
      this.openMenu(e.renderedPosition, target);
    });
    // Appui long sur écran tactile : même menu que le clic droit.
    cy.on('taphold', 'node', (e) => {
      if (!this.isTouch(e)) return;
      this.tapholdAt = Date.now();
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
      if (this.menu()) this.closeMenu();
      this.viewportListener?.(cy.pan(), cy.zoom());
    });
  }

  private isTouch(e: EventObject): boolean {
    const oe = e.originalEvent as (Event & { pointerType?: string }) | undefined;
    return !!oe && ('touches' in oe || oe.pointerType === 'touch');
  }

  // ================================================================ Chargement & exploration

  /** Affiche le nœud de départ et ses voisins directs. */
  async loadInitialGraph(): Promise<void> {
    this.clearGraph();
    await this.run(async () => {
      const root = await firstValueFrom(this.api.getNodes([this.initialNodeId], []));
      this.originId = this.initialNodeId;
      this.applyResponse(root, null, false);
      const neighbors = await firstValueFrom(
        this.api.expand({ nodeIds: [this.initialNodeId], visibleNodeIds: [...this.nodes.keys()] }),
      );
      this.applyResponse(neighbors, this.initialNodeId, false);
      this.runLayout('fcose', { animate: false });
    }, "Le graphe d'exemple n'a pas pu être chargé.");
  }

  /** Ajoute les voisins d'un nœud, tous ou pour un seul type de relation. */
  async expand(nodeId: string, edgeType?: string): Promise<void> {
    this.closeMenu();
    if (!this.nodes.has(nodeId)) return;
    await this.run(async () => {
      const response = await firstValueFrom(
        this.api.expand({
          nodeIds: [nodeId],
          visibleNodeIds: [...this.nodes.keys()],
          edgeTypes: edgeType ? [edgeType] : undefined,
          limit: 60,
        }),
      );
      const added = this.applyResponse(response, nodeId);
      if (!added.length) {
        this.notify('Tous ces voisins sont déjà affichés');
        return;
      }
      const filtered = added.filter((id) =>
        this.hiddenNodeTypes().has(this.nodes.get(id)!.type),
      ).length;
      this.notify(
        `${plural(added.length, 'voisin ajouté', 'voisins ajoutés')}` +
          (filtered ? `, dont ${filtered} masqué${filtered > 1 ? 's' : ''} par les filtres` : ''),
      );
    }, "Les voisins n'ont pas pu être chargés. Réessayer dans un instant.");
  }

  search(query: string): Observable<SearchHit[]> {
    return this.api.search(query, 8);
  }

  hasNode(id: string): boolean {
    return this.nodes.has(id);
  }

  /** Ajoute un résultat de recherche au graphe (ou le recentre s'il est déjà affiché). */
  async addFromSearch(hit: SearchHit): Promise<void> {
    if (this.hiddenNodeTypes().has(hit.type)) this.toggleNodeType(hit.type);
    if (this.nodes.has(hit.id)) {
      this.focusNode(hit.id);
      return;
    }
    await this.run(async () => {
      const response = await firstValueFrom(this.api.getNodes([hit.id], [...this.nodes.keys()]));
      const anchor =
        response.edges
          .map((e) => (e.source === hit.id ? e.target : e.source))
          .find((id) => this.nodes.has(id)) ?? null;
      if (!this.nodes.size) this.originId = hit.id;
      this.applyResponse(response, anchor);
      this.focusNode(hit.id);
    }, "Ce nœud n'a pas pu être chargé.");
  }

  // ================================================================ Actions sur les nœuds

  focusNode(id: string, select = true): void {
    const cy = this.cy;
    const node = cy?.getElementById(id);
    if (!cy || !node || node.empty()) return;
    if (select) this.select({ kind: 'node', id });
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

  /** Point où placer un nœud mis en avant : au-dessus du panneau sur mobile, hors panneau flottant sinon. */
  private focusPoint(): Position {
    const cy = this.cy!;
    const w = cy.width();
    const h = cy.height();
    return this.isNarrow()
      ? { x: w / 2, y: h * 0.24 }
      : { x: (w + this.effectiveInset()) / 2, y: h / 2 };
  }

  private keepInView(id: string): void {
    const cy = this.cy;
    const node = cy?.getElementById(id);
    if (!cy || !node || node.empty() || this.selection()?.id !== id) return;
    const p = node.renderedPosition();
    const w = cy.width();
    const h = cy.height();
    const bottom = this.isNarrow() ? h * 0.38 : h - 40;
    const hidden = p.x < this.effectiveInset() + 30 || p.x > w - 30 || p.y < 30 || p.y > bottom;
    if (hidden) {
      const target = this.focusPoint();
      cy.animate({
        panBy: { x: target.x - p.x, y: target.y - p.y },
        duration: this.reducedMotion ? 0 : 300,
      });
    }
  }

  private isNarrow(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 900;
  }

  private effectiveInset(): number {
    const w = this.cy?.width() ?? 0;
    return w - this.leftInset > 360 ? this.leftInset : 0;
  }

  focusEdge(id: string): void {
    const cy = this.cy;
    const edge = cy?.getElementById(id);
    if (!cy || !edge || edge.empty()) return;
    this.fitTo(edge.connectedNodes(), 120);
  }

  select(selection: Selection): void {
    this.closeMenu();
    const cy = this.cy;
    if (!cy) return;
    cy.$(':selected').unselect();
    if (selection) cy.getElementById(selection.id).select();
    this.selection.set(selection);
  }

  hideNode(id: string): void {
    this.closeMenu();
    this.removeNodes([id]);
    this.notify('Nœud masqué. Il réapparaîtra en étendant un de ses voisins.');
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
    this.removeNodes(leaves);
    this.notify(plural(leaves.length, 'voisin replié', 'voisins repliés'));
  }

  /** Ne garde que ce nœud et ses voisins affichés. */
  isolate(id: string): void {
    this.closeMenu();
    const keep = new Set([id, ...(this.neighbors.get(id) ?? [])]);
    const removed = [...this.nodes.keys()].filter((n) => !keep.has(n));
    if (removed.length) this.removeNodes(removed);
    this.runLayout();
    this.notify(
      removed.length ? plural(removed.length, 'nœud retiré', 'nœuds retirés') : 'Rien à retirer',
    );
  }

  togglePin(id: string): void {
    this.closeMenu();
    const node = this.cy?.getElementById(id);
    if (!node || node.empty()) return;
    if (this.pinned.has(id)) {
      this.pinned.delete(id);
      node.unlock();
      this.notify('Position libérée');
    } else {
      this.pinned.add(id);
      node.lock();
      this.notify('Position épinglée : le nœud ne bougera plus');
    }
    node.data('pin', this.pinned.has(id) ? PIN_IMAGE : NO_IMAGE);
    this.bump();
  }

  // ================================================================ Vue globale

  runLayout(name: LayoutName = this.layoutName(), opts: { animate?: boolean } = {}): void {
    const cy = this.cy;
    this.closeMenu();
    this.layoutName.set(name);
    if (!cy) return;
    const eles = cy.elements().not('.filtered');
    if (eles.nodes().empty()) return;
    const animate = (opts.animate ?? true) && !this.reducedMotion;
    const base = {
      animate,
      animationDuration: 650,
      fit: false,
      padding: 60,
      nodeDimensionsIncludeLabels: true,
    };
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
            quality: 'proof',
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
          ? {
              ...base,
              name,
              concentric: (n: NodeSingular) => n.degree(false),
              levelWidth: () => 2,
              minNodeSpacing: 30,
            }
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
    const layout = eles.layout(options as unknown as LayoutOptions);
    layout.one('layoutstop', () => {
      if (name === 'fcose') {
        this.removeOverlaps(animate, () => this.fitTo(undefined, 60, animate));
      } else {
        this.fitTo(undefined, 60, animate);
      }
    });
    layout.run();
  }

  /** Cadre les éléments dans la partie visible de la zone (hors panneau flottant). */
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
    if (animate) {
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
    const blob = cy.png({
      output: 'blob',
      bg: '#ffffff',
      full: true,
      scale: 2,
      maxWidth: 5000,
      maxHeight: 5000,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `graphe-${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.notify('Image PNG exportée');
  }

  emptyGraph(): void {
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
    const sel = this.selection();
    if (sel?.kind === 'edge' && cy.getElementById(sel.id).empty()) this.selection.set(null);
    this.bump();
  }

  toggleNodeType(type: string): void {
    this.hiddenNodeTypes.update((set) => toggled(set, type));
    this.afterFilterChange();
  }

  toggleEdgeType(type: string): void {
    this.hiddenEdgeTypes.update((set) => toggled(set, type));
    this.afterFilterChange();
  }

  closeMenu(): void {
    if (this.menu()) this.menu.set(null);
  }

  // ================================================================ Vues dérivées (panneaux, menu)

  nodeDetails(id: string): NodeDetails | null {
    const dto = this.nodes.get(id);
    if (!dto) return null;
    const def = nodeTypeDef(dto.type);
    const p = dto.properties;
    const fields: FieldView[] = def.fields
      .filter((f) => !isEmpty(p[f.key]))
      .map((f) => ({
        key: f.key,
        label: f.label,
        format: f.format ?? 'text',
        value: formatValue(p[f.key], f.format),
        color: f.format === 'situation' ? situationDef(p[f.key]).color : undefined,
      }));
    const known = new Set([...def.fields.map((f) => f.key), ...(def.titleKeys ?? [])]);
    const extra: FieldView[] = Object.entries(p)
      .filter(([key, value]) => !known.has(key) && !isEmpty(value))
      .map(([key, value]) => ({ key, label: key, format: 'text', value: formatValue(value) }));

    const relations = this.relationsOf(id);
    const neighborViews: NeighborView[] = [];
    for (const e of this.edges.values()) {
      if (e.source !== id && e.target !== id) continue;
      const otherId = e.source === id ? e.target : e.source;
      if (neighborViews.some((n) => n.id === otherId)) continue;
      const ref = this.nodeRef(otherId);
      if (ref) neighborViews.push({ ...ref, relation: edgeTypeDef(e.type).label });
    }
    neighborViews.sort(
      (a, b) => a.typeLabel.localeCompare(b.typeLabel) || a.title.localeCompare(b.title),
    );

    return {
      ...this.nodeRef(id)!,
      typeKey: dto.type,
      detail: def.detail?.(p) ?? '',
      situation: isEmpty(p['situation']) ? null : situationDef(p['situation']),
      risk: isEmpty(p['riskScore']) ? null : Number(p['riskScore']),
      fields,
      extra,
      relations,
      neighbors: neighborViews,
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
    const sortKey = def.fields.find((f) => f.format === 'date')?.key;
    if (sortKey)
      raws.sort((a, b) =>
        String(a.properties[sortKey]).localeCompare(String(b.properties[sortKey])),
      );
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
      totalAmount: def.amountField
        ? raws.reduce((sum, e) => sum + (Number(e.properties[def.amountField!]) || 0), 0)
        : null,
      ended: !!def.endField && raws.every((e) => isPastDate(e.properties[def.endField!])),
      columns: columns.map((c) => c.label),
      rows: raws.map((e) => ({
        id: e.id,
        cells: columns.map((c) => formatValue(e.properties[c.key], c.format)),
      })),
    };
  }

  nodeRef(id: string): NodeRef | null {
    const dto = this.nodes.get(id);
    if (!dto) return null;
    const def = nodeTypeDef(dto.type);
    return {
      id,
      title: nodeTitle(dto.type, dto.properties),
      typeLabel: def.label,
      icon: def.icon,
      color: this.nodeColor(dto),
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
        return {
          type,
          label: def.label,
          expandLabel: def.expandLabel,
          color: def.color,
          shown,
          total,
          hidden: total - shown,
        };
      })
      .sort((a, b) => b.hidden - a.hidden || b.total - a.total);
  }

  hiddenCount(id: string): number {
    const total = this.nodes.get(id)?.stats?.degree ?? 0;
    return Math.max(0, total - (this.neighbors.get(id)?.size ?? 0));
  }

  isPinned(id: string): boolean {
    return this.pinned.has(id);
  }

  // ================================================================ Synchronisation Cytoscape

  /** Fusionne une réponse du backend dans le graphe et renvoie les ids des nouveaux nœuds. */
  private applyResponse(
    response: GraphResponse,
    anchorId: string | null,
    relayout = true,
  ): string[] {
    const cy = this.cy;
    if (!cy) return [];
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
    const positions = this.placeAround(
      anchor?.nonempty() ? (anchor as NodeSingular) : null,
      freshIds,
    );
    cy.batch(() => {
      cy.add(
        fresh.map((n) => ({
          group: 'nodes' as const,
          data: { id: n.id, ...this.nodeData(n) },
          position: positions.get(n.id) ?? { x: 0, y: 0 },
          classes: n.id === this.originId ? 'origin' : '',
        })),
      );
      this.syncEdges();
      this.refreshNodes();
      this.applyFilters();
    });
    this.flash(freshIds);
    if (relayout && freshIds.length) this.incrementalLayout(freshIds);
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
      ids.forEach((id) => cy.getElementById(id).remove());
      this.syncEdges();
      this.refreshNodes();
      this.applyFilters();
    });
    const sel = this.selection();
    if (sel && cy.getElementById(sel.id).empty()) this.selection.set(null);
    this.bump();
  }

  private clearGraph(): void {
    this.closeMenu();
    this.nodes.clear();
    this.edges.clear();
    this.pinned.clear();
    this.visualEdges.clear();
    this.originId = null;
    this.rebuildNeighborIndex();
    this.cy?.elements().remove();
    this.selection.set(null);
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
    cy.edges().forEach((edge) => {
      if (!defs.has(edge.id())) edge.remove();
    });
    for (const visual of defs.values()) {
      const data = this.edgeData(visual);
      const existing = cy.getElementById(visual.id);
      if (existing.nonempty()) {
        existing.data(data);
      } else {
        cy.add({
          group: 'edges',
          data: { id: visual.id, source: visual.source, target: visual.target, ...data },
        });
      }
    }
  }

  private refreshNodes(): void {
    this.cy?.nodes().forEach((node) => {
      const dto = this.nodes.get(node.id());
      if (dto) node.data(this.nodeData(dto));
    });
  }

  private applyFilters(): void {
    const cy = this.cy;
    if (!cy) return;
    const hiddenNodes = this.hiddenNodeTypes();
    const hiddenEdges = this.hiddenEdgeTypes();
    cy.nodes().forEach((n) => {
      n.toggleClass('filtered', hiddenNodes.has(n.data('type')));
    });
    cy.edges().forEach((e) => {
      e.toggleClass(
        'filtered',
        hiddenEdges.has(e.data('type')) ||
          e.source().hasClass('filtered') ||
          e.target().hasClass('filtered'),
      );
    });
  }

  private afterFilterChange(): void {
    this.cy?.batch(() => this.applyFilters());
    const sel = this.selection();
    if (sel && this.cy?.getElementById(sel.id).hasClass('filtered')) this.select(null);
    this.bump();
  }

  private nodeData(n: GraphNodeDto): Record<string, unknown> {
    const def = nodeTypeDef(n.type);
    const o = this.options();
    const risk = Number(n.properties['riskScore'] ?? 0);
    const hidden = this.hiddenCount(n.id);
    return {
      type: n.type,
      label: o.nodeLabels ? def.title(n.properties) : '',
      color: this.nodeColor(n),
      size:
        o.sizeBy === 'uniform'
          ? NODE_SIZE
          : o.sizeBy === 'risk'
            ? sizeForRisk(risk)
            : sizeForDegree(n.stats?.degree ?? 0),
      icon: iconUri(def.icon),
      badge: o.badges && hidden > 0 ? badgeUri(hidden) : NO_IMAGE,
      pin: this.pinned.has(n.id) ? PIN_IMAGE : NO_IMAGE,
      hidden,
    };
  }

  private nodeColor(n: GraphNodeDto): string {
    const mode = this.options().colorBy;
    if (mode === 'type') return nodeTypeDef(n.type).color;
    if (mode === 'risk') return riskColor(Number(n.properties['riskScore'] ?? 0));
    return situationDef(n.properties['situation']).color;
  }

  private edgeData(visual: VisualEdge): Record<string, unknown> {
    const def = edgeTypeDef(visual.type);
    const o = this.options();
    const raws = visual.rawIds.map((id) => this.edges.get(id)!);
    const count = raws.length;
    const amount = def.amountField
      ? raws.reduce((sum, e) => sum + (Number(e.properties[def.amountField!]) || 0), 0)
      : 0;
    const width =
      o.widthBy === 'uniform'
        ? MIN_EDGE_WIDTH
        : o.widthBy === 'amount'
          ? def.amountField
            ? edgeWidthForAmount(amount)
            : MIN_EDGE_WIDTH
          : edgeWidthForCount(count);
    const ended = !!def.endField && raws.every((e) => isPastDate(e.properties[def.endField!]));
    const metric =
      o.widthBy === 'amount' && def.amountField
        ? formatCompactAmount(amount)
        : count > 1
          ? `×${count}`
          : '';
    return {
      type: visual.type,
      count,
      amount,
      width,
      color: def.color,
      lineStyle: ended ? 'dashed' : 'solid',
      arrow: def.directed ? 'triangle' : 'none',
      arrowScale: arrowScaleForWidth(width),
      label: o.edgeLabels ? [def.label, metric].filter(Boolean).join(' ') : metric,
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

  /** Place les nouveaux nœuds en arc autour du nœud étendu, du côté opposé au reste du graphe. */
  private placeAround(anchor: NodeSingular | null, ids: string[]): Map<string, Position> {
    const positions = new Map<string, Position>();
    const cy = this.cy!;
    if (!ids.length) return positions;
    const n = ids.length;
    let center: Position = { x: 0, y: 0 };
    let base = -Math.PI / 2;
    const others = cy
      .nodes()
      .filter((node) => !ids.includes(node.id()) && node.id() !== anchor?.id());
    if (anchor) {
      center = { ...anchor.position() };
      if (others.nonempty()) {
        const bb = others.boundingBox();
        const dx = center.x - (bb.x1 + bb.x2) / 2;
        const dy = center.y - (bb.y1 + bb.y2) / 2;
        if (Math.hypot(dx, dy) > 1) base = Math.atan2(dy, dx);
      }
    } else if (others.nonempty()) {
      const bb = others.boundingBox();
      center = { x: bb.x2 + 160, y: (bb.y1 + bb.y2) / 2 };
    }
    const radius = n === 1 && !anchor ? 0 : 150 + Math.max(0, n - 6) * 9;
    const arc = Math.min(2 * Math.PI, Math.PI / 2 + n * (Math.PI / 10));
    const fullCircle = arc >= 2 * Math.PI - 1e-6;
    ids.forEach((id, i) => {
      const t = n === 1 ? 0 : fullCircle ? i / n : i / (n - 1) - 0.5;
      const angle = base + t * (fullCircle ? 2 * Math.PI : arc);
      positions.set(id, {
        x: center.x + radius * Math.cos(angle),
        y: center.y + radius * Math.sin(angle),
      });
    });
    return positions;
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
    const fixed: { nodeId: string; position: Position }[] = [];
    eles.nodes().forEach((n) => {
      if (this.pinned.has(n.id()))
        fixed.push({ nodeId: n.id(), position: { x: n.position('x'), y: n.position('y') } });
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
    layout.one('layoutstop', () =>
      this.removeOverlaps(animate, () => this.ensureVisible(freshNodes)),
    );
    layout.run();
  }

  /**
   * fCoSE ne garantit pas l'absence de chevauchement : on écarte les nœuds
   * (libellé compris) dont les boîtes se recouvrent encore.
   */
  private removeOverlaps(animate: boolean, done: () => void): void {
    const cy = this.cy;
    if (!cy) return done();
    const nodes = cy.nodes().not('.filtered').nodes();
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
    layout.one('layoutstop', () => done());
    layout.run();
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

  /** Racine de la disposition hiérarchique : sélection, sinon point de départ, sinon nœud le plus connecté. */
  private layoutRootId(eles: Collection): string {
    const sel = this.selection();
    const candidates = [sel?.kind === 'node' ? sel.id : null, this.originId];
    for (const id of candidates) {
      if (id && eles.getElementById(id).nonempty()) return id;
    }
    return eles
      .nodes()
      .max((n) => n.degree(false))
      .ele.id();
  }

  private highlight(node: NodeSingular): void {
    const cy = this.cy;
    if (!cy || this.menu() || node.removed()) return;
    const keep = node.closedNeighborhood();
    cy.batch(() => {
      cy.elements().not(keep).addClass('dimmed');
      keep.edges().addClass('highlighted');
    });
  }

  private clearHighlight(): void {
    const cy = this.cy;
    cy?.batch(() => cy.elements().removeClass('dimmed highlighted'));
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
    }, 3400);
  }

  private bump(): void {
    this.revision.update((v) => v + 1);
  }

  private countBy(items: Iterable<{ type: string }>): Map<string, number> {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
    return counts;
  }
}

function toggled(set: ReadonlySet<string>, value: string): ReadonlySet<string> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
