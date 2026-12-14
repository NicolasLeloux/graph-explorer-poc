import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { ExpandRequest, GraphResponse, SearchHit } from './graph.models';

/**
 * Point d'entrée unique vers le backend.
 *
 * L'implémentation est choisie dans app.config.ts :
 * - MockGraphApi : données fictives en mémoire (POC, GitHub Pages) ;
 * - HttpGraphApi : appels REST vers le futur backend.
 */
export abstract class GraphApi {
  /** Recherche plein texte : nom, n° d'entreprise, matricule ONSS, rue... */
  abstract search(query: string, limit?: number): Observable<SearchHit[]>;

  /** Charge des nœuds par id, avec leurs liens vers les nœuds déjà affichés. */
  abstract getNodes(ids: string[], visibleNodeIds: string[]): Observable<GraphResponse>;

  /** Renvoie les voisins des nœuds demandés (exploration). */
  abstract expand(request: ExpandRequest): Observable<GraphResponse>;
}

/** URL de base de l'API REST, utilisée par HttpGraphApi. */
export const GRAPH_API_URL = new InjectionToken<string>('GRAPH_API_URL');

/** Nœud affiché au démarrage de l'application. */
export const INITIAL_NODE_ID = new InjectionToken<string>('INITIAL_NODE_ID');
