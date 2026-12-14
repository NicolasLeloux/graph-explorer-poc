/**
 * Contrat d'échange entre le frontend et le backend.
 *
 * Le format s'inspire de celui de Linkurious (nœuds + liens + propriétés libres).
 * Quand le format JSON réel sera connu, il suffira d'adapter ce fichier
 * (ou d'ajouter un mapper dans HttpGraphApi) : le reste de l'application
 * ne dépend que de ces interfaces.
 */

export type Properties = Record<string, unknown>;

export interface GraphNodeDto {
  id: string;
  /** Type métier du nœud : ENTREPRISE, PERSONNE, ADRESSE, COMPTE, TELEPHONE... */
  type: string;
  /** Attributs métier, différents selon le type de nœud. */
  properties: Properties;
  /** Statistiques calculées par le backend, utilisées pour l'exploration. */
  stats?: NodeStats;
}

export interface NodeStats {
  /** Nombre total de voisins distincts dans la base (affichés ou non). */
  degree: number;
  /** Nombre de voisins distincts par type de relation. */
  degreeByEdgeType?: Record<string, number>;
}

export interface GraphEdgeDto {
  id: string;
  /** Type de relation : DIRIGE, EMPLOIE, VIREMENT... */
  type: string;
  source: string;
  target: string;
  properties: Properties;
}

export interface GraphResponse {
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
}

export interface SearchHit {
  id: string;
  type: string;
  label: string;
  /** Identifiant lisible (n° d'entreprise, IBAN, numéro...). */
  detail?: string;
}

export interface ExpandRequest {
  /** Nœuds à étendre. */
  nodeIds: string[];
  /**
   * Nœuds déjà affichés : le backend renvoie aussi les liens entre
   * ces nœuds et les nouveaux voisins, pour que le graphe reste complet.
   */
  visibleNodeIds: string[];
  /** Ne suivre que ces types de relation (tous si absent). */
  edgeTypes?: string[];
  /** Nombre maximum de nouveaux voisins renvoyés. */
  limit?: number;
}
