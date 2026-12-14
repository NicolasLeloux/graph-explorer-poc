/**
 * Contrat d'échange entre le frontend et le backend.
 *
 * Le format suit celui de Linkurious : un nœud peut porter plusieurs catégories
 * (comme les labels Neo4j), et nœuds comme liens ont des propriétés libres.
 * Quand le format JSON réel sera connu, il suffira d'adapter ce fichier
 * (ou d'ajouter un mapper dans HttpGraphApi).
 */

export type Properties = Record<string, unknown>;

export interface GraphNodeDto {
  id: string;
  /** Catégories du nœud : Enterprise, NssoEmployer, Person... Un nœud peut en avoir plusieurs. */
  categories: string[];
  /** Attributs métier, différents selon les catégories. */
  properties: Properties;
  /** Statistiques calculées par le backend, utilisées pour l'exploration. */
  stats?: NodeStats;
}

export interface NodeStats {
  /** Nombre total de voisins distincts dans la base (affichés ou non). */
  degree: number;
  /** Nombre de voisins distincts par type de relation. */
  degreeByEdgeType?: Record<string, number>;
  /** Nombre de voisins distincts par catégorie (un voisin à deux catégories compte dans les deux). */
  degreeByCategory?: Record<string, number>;
}

export interface GraphEdgeDto {
  id: string;
  /** Type de relation : MANDATAIRE, OCCUPATION, ADRESSE... */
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
  categories: string[];
  label: string;
  /** Identifiant lisible (n° d'entreprise, matricule, identifiant de personne...). */
  detail?: string;
  /** Propriétés du nœud, pour colorer le résultat comme sur le graphe (facultatif). */
  properties?: Properties;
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
  /** Ne renvoyer que les voisins de ces catégories (toutes si absent). */
  nodeCategories?: string[];
  /** Nombre maximum de nouveaux voisins renvoyés. */
  limit?: number;
}
