import { Injectable } from '@angular/core';
import { delay, Observable, of } from 'rxjs';
import { GraphApi } from '../graph-api';
import { NODE_TYPES, nodeTitle } from '../graph-schema';
import {
  ExpandRequest,
  GraphEdgeDto,
  GraphNodeDto,
  GraphResponse,
  NodeStats,
  SearchHit,
} from '../graph.models';
import { createMockDataset } from './mock-dataset';

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const compact = (s: string) => s.replace(/[\s.\-/]/g, '');
const TYPE_ORDER = Object.keys(NODE_TYPES);

/**
 * Backend simulé : répond au contrat GraphApi à partir des données fictives,
 * avec une petite latence pour reproduire le comportement d'un vrai serveur.
 */
@Injectable()
export class MockGraphApi extends GraphApi {
  private readonly nodes = new Map<string, GraphNodeDto>();
  private readonly edges: GraphEdgeDto[] = [];
  private readonly adjacency = new Map<string, GraphEdgeDto[]>();
  private readonly searchIndex = new Map<
    string,
    { text: string; compact: string; title: string }
  >();

  constructor() {
    super();
    const dataset = createMockDataset();
    for (const n of dataset.nodes) {
      this.nodes.set(n.id, n);
      this.adjacency.set(n.id, []);
    }
    for (const e of dataset.edges) {
      this.edges.push(e);
      this.adjacency.get(e.source)?.push(e);
      this.adjacency.get(e.target)?.push(e);
    }
    for (const n of dataset.nodes) {
      n.stats = this.computeStats(n.id);
      const title = normalize(nodeTitle(n.type, n.properties));
      const text = normalize(
        [title, ...Object.values(n.properties).filter((v) => typeof v === 'string')].join(' '),
      );
      this.searchIndex.set(n.id, { text, compact: compact(text), title });
    }
  }

  search(query: string, limit = 8): Observable<SearchHit[]> {
    const q = normalize(query.trim());
    if (q.length < 2) {
      return of([]);
    }
    const qc = compact(q);
    const hits = [...this.nodes.values()]
      .map((n) => ({ n, index: this.searchIndex.get(n.id)! }))
      .filter(
        ({ index }) => index.text.includes(q) || (qc.length >= 3 && index.compact.includes(qc)),
      )
      .sort((a, b) => {
        const rank = (x: typeof a) =>
          x.index.title.startsWith(q) ? 0 : x.index.title.includes(q) ? 1 : 2;
        return rank(a) - rank(b) || a.index.title.localeCompare(b.index.title);
      })
      .slice(0, limit)
      .map(({ n }) => ({
        id: n.id,
        type: n.type,
        label: nodeTitle(n.type, n.properties),
        detail: NODE_TYPES[n.type]?.detail?.(n.properties),
      }));
    return this.respond(hits);
  }

  getNodes(ids: string[], visibleNodeIds: string[]): Observable<GraphResponse> {
    const wanted = new Set(ids.filter((id) => this.nodes.has(id)));
    const scope = new Set([...visibleNodeIds, ...wanted]);
    return this.respond({
      nodes: [...wanted].map((id) => this.nodes.get(id)!),
      edges: this.edges.filter(
        (e) =>
          scope.has(e.source) &&
          scope.has(e.target) &&
          (wanted.has(e.source) || wanted.has(e.target)),
      ),
    });
  }

  expand(request: ExpandRequest): Observable<GraphResponse> {
    const visible = new Set(request.visibleNodeIds);
    const expanded = new Set(request.nodeIds);
    const types = request.edgeTypes?.length ? new Set(request.edgeTypes) : null;

    const found = new Set<string>();
    for (const id of request.nodeIds) {
      for (const e of this.adjacency.get(id) ?? []) {
        if (types && !types.has(e.type)) continue;
        const other = e.source === id ? e.target : e.source;
        if (!visible.has(other) && !expanded.has(other)) found.add(other);
      }
    }

    // Tri par type puis par nom : les voisins d'un même type restent groupés à l'affichage.
    const fresh = [...found]
      .map((id) => this.nodes.get(id)!)
      .sort(
        (a, b) =>
          TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
          nodeTitle(a.type, a.properties).localeCompare(nodeTitle(b.type, b.properties)),
      )
      .slice(0, request.limit ?? Number.POSITIVE_INFINITY);

    const freshIds = new Set(fresh.map((n) => n.id));
    const scope = new Set([...visible, ...expanded, ...freshIds]);
    const edges = this.edges.filter(
      (e) =>
        scope.has(e.source) &&
        scope.has(e.target) &&
        (freshIds.has(e.source) ||
          freshIds.has(e.target) ||
          expanded.has(e.source) ||
          expanded.has(e.target)),
    );
    return this.respond({ nodes: fresh, edges });
  }

  private computeStats(id: string): NodeStats {
    const all = new Set<string>();
    const byType: Record<string, Set<string>> = {};
    for (const e of this.adjacency.get(id) ?? []) {
      const other = e.source === id ? e.target : e.source;
      all.add(other);
      (byType[e.type] ??= new Set()).add(other);
    }
    return {
      degree: all.size,
      degreeByEdgeType: Object.fromEntries(Object.entries(byType).map(([t, s]) => [t, s.size])),
    };
  }

  /** Copie profonde + latence réseau simulée. */
  private respond<T>(payload: T): Observable<T> {
    return of(structuredClone(payload)).pipe(delay(180 + Math.random() * 220));
  }
}
