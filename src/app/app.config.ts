import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { GRAPH_API_URL, GraphApi, INITIAL_NODE_ID } from './core/graph-api';
import { MockGraphApi } from './core/mock/mock-graph-api';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    { provide: GRAPH_API_URL, useValue: '/api/graph' },
    { provide: INITIAL_NODE_ID, useValue: 'C04' },
    // POC : backend simulé en mémoire (données fictives).
    // Pour le vrai backend : { provide: GraphApi, useClass: HttpGraphApi }
    { provide: GraphApi, useClass: MockGraphApi },
  ],
};
