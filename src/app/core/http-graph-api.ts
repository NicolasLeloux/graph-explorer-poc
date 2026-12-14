import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GRAPH_API_URL, GraphApi } from './graph-api';
import { ExpandRequest, GraphResponse, SearchHit } from './graph.models';

/**
 * Implémentation REST du contrat GraphApi, pour brancher le vrai backend.
 *
 *   GET  {baseUrl}/search?q=...&limit=10   -> SearchHit[]
 *   POST {baseUrl}/nodes   { ids, visibleNodeIds } -> GraphResponse
 *   POST {baseUrl}/expand  ExpandRequest           -> GraphResponse
 *
 * Si le format JSON du backend diffère, ajouter ici un `map(...)`
 * qui convertit la réponse vers GraphResponse.
 */
@Injectable()
export class HttpGraphApi extends GraphApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(GRAPH_API_URL);

  search(query: string, limit = 10): Observable<SearchHit[]> {
    return this.http.get<SearchHit[]>(`${this.baseUrl}/search`, {
      params: { q: query, limit },
    });
  }

  getNodes(ids: string[], visibleNodeIds: string[]): Observable<GraphResponse> {
    return this.http.post<GraphResponse>(`${this.baseUrl}/nodes`, { ids, visibleNodeIds });
  }

  expand(request: ExpandRequest): Observable<GraphResponse> {
    return this.http.post<GraphResponse>(`${this.baseUrl}/expand`, request);
  }
}
