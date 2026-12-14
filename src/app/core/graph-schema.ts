import { mdiAccount, mdiBank, mdiDomain, mdiMapMarker, mdiPhone, mdiShapeOutline } from '@mdi/js';
import { Properties } from './graph.models';

/**
 * Schéma d'affichage : c'est ici que se règlent les libellés, icônes,
 * couleurs et champs affichés pour chaque type de nœud et de lien.
 * Pour un nouveau type renvoyé par le backend, il suffit d'ajouter une entrée.
 */

export type FieldFormat = 'text' | 'date' | 'number' | 'amount' | 'situation' | 'score';

export interface FieldDef {
  key: string;
  label: string;
  format?: FieldFormat;
}

export interface NodeTypeDef {
  label: string;
  plural: string;
  /** Icône Material Design (chemin SVG, viewBox 24x24). */
  icon: string;
  /** Couleur utilisée en mode « couleur par type ». */
  color: string;
  /** Libellé affiché sous le nœud. */
  title: (p: Properties) => string;
  /** Propriétés déjà utilisées dans le titre (non répétées dans « Autres propriétés »). */
  titleKeys?: string[];
  /** Identifiant lisible affiché dans la recherche et le panneau. */
  detail?: (p: Properties) => string;
  /** Champs affichés dans le panneau de détails, dans l'ordre. */
  fields: FieldDef[];
}

export interface EdgeTypeDef {
  label: string;
  /** Libellé utilisé dans « Étendre par relation ». */
  expandLabel: string;
  color: string;
  directed: boolean;
  /** Colonnes affichées pour chaque lien dans le panneau de détails. */
  fields: FieldDef[];
  /** Propriété numérique sommée en mode « épaisseur = montant ». */
  amountField?: string;
  /** Propriété de date de fin : un lien terminé est dessiné en pointillé. */
  endField?: string;
}

export interface SituationDef {
  label: string;
  color: string;
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

export const SITUATIONS: Record<string, SituationDef> = {
  ACTIF: { label: 'Actif', color: '#2E9E6A' },
  SURVEILLANCE: { label: 'Sous surveillance', color: '#E0A526' },
  SIGNALE: { label: 'Signalé', color: '#D9483B' },
  FAILLITE: { label: 'En faillite', color: '#6E4BC2' },
  INACTIF: { label: 'Radié ou clôturé', color: '#8C99AB' },
};

export const UNKNOWN_SITUATION: SituationDef = { label: 'Inconnue', color: '#8C99AB' };

export const NODE_TYPES: Record<string, NodeTypeDef> = {
  ENTREPRISE: {
    label: 'Entreprise',
    plural: 'Entreprises',
    icon: mdiDomain,
    color: '#2F5BEA',
    title: (p) => str(p['name']),
    titleKeys: ['name'],
    detail: (p) => str(p['enterpriseNumber']),
    fields: [
      { key: 'enterpriseNumber', label: "N° d'entreprise" },
      { key: 'legalForm', label: 'Forme juridique' },
      { key: 'situation', label: 'Situation', format: 'situation' },
      { key: 'riskScore', label: 'Score de risque', format: 'score' },
      { key: 'creationDate', label: 'Date de création', format: 'date' },
      { key: 'endDate', label: 'Date de fin', format: 'date' },
      { key: 'nace', label: 'Activité (NACE)' },
      { key: 'jointCommittee', label: 'Commission paritaire' },
      { key: 'declaredWorkers', label: 'Travailleurs déclarés', format: 'number' },
    ],
  },
  PERSONNE: {
    label: 'Personne',
    plural: 'Personnes',
    icon: mdiAccount,
    color: '#1E9AA8',
    title: (p) => `${str(p['firstName'])} ${str(p['lastName'])}`.trim(),
    titleKeys: ['firstName', 'lastName'],
    detail: (p) => str(p['personId']),
    fields: [
      { key: 'personId', label: 'Identifiant' },
      { key: 'quality', label: 'Qualité' },
      { key: 'situation', label: 'Situation', format: 'situation' },
      { key: 'riskScore', label: 'Score de risque', format: 'score' },
      { key: 'birthYear', label: 'Année de naissance' },
    ],
  },
  ADRESSE: {
    label: 'Adresse',
    plural: 'Adresses',
    icon: mdiMapMarker,
    color: '#A0712B',
    title: (p) => `${str(p['street'])}\n${str(p['postalCode'])} ${str(p['municipality'])}`.trim(),
    detail: (p) => `${str(p['postalCode'])} ${str(p['municipality'])}`.trim(),
    fields: [
      { key: 'street', label: 'Rue' },
      { key: 'postalCode', label: 'Code postal' },
      { key: 'municipality', label: 'Commune' },
      { key: 'addressType', label: "Type d'adresse" },
      { key: 'situation', label: 'Situation', format: 'situation' },
      { key: 'riskScore', label: 'Score de risque', format: 'score' },
    ],
  },
  COMPTE: {
    label: 'Compte bancaire',
    plural: 'Comptes bancaires',
    icon: mdiBank,
    color: '#B5487F',
    title: (p) => str(p['iban']),
    detail: (p) => str(p['bank']),
    fields: [
      { key: 'iban', label: 'IBAN' },
      { key: 'bank', label: 'Banque' },
      { key: 'situation', label: 'Situation', format: 'situation' },
      { key: 'riskScore', label: 'Score de risque', format: 'score' },
      { key: 'openingDate', label: 'Ouverture', format: 'date' },
      { key: 'closingDate', label: 'Clôture', format: 'date' },
      { key: 'totalIn', label: 'Total reçu', format: 'amount' },
      { key: 'totalOut', label: 'Total envoyé', format: 'amount' },
    ],
  },
  TELEPHONE: {
    label: 'Téléphone',
    plural: 'Téléphones',
    icon: mdiPhone,
    color: '#5D6B82',
    title: (p) => str(p['number']),
    detail: (p) => str(p['lineType']),
    fields: [
      { key: 'number', label: 'Numéro' },
      { key: 'lineType', label: 'Type de ligne' },
      { key: 'situation', label: 'Situation', format: 'situation' },
      { key: 'riskScore', label: 'Score de risque', format: 'score' },
    ],
  },
};

/** Type de repli si le backend renvoie un type inconnu du schéma. */
export const FALLBACK_NODE_TYPE: NodeTypeDef = {
  label: 'Autre',
  plural: 'Autres',
  icon: mdiShapeOutline,
  color: '#5D6B82',
  title: (p) => str(p['name'] ?? p['label'] ?? p['id']),
  fields: [],
};

export const EDGE_TYPES: Record<string, EdgeTypeDef> = {
  DIRIGE: {
    label: 'Dirige',
    expandLabel: 'Mandats de direction',
    color: '#5B6FD6',
    directed: true,
    endField: 'endDate',
    fields: [
      { key: 'role', label: 'Fonction' },
      { key: 'startDate', label: 'Début', format: 'date' },
      { key: 'endDate', label: 'Fin', format: 'date' },
    ],
  },
  EMPLOIE: {
    label: 'Emploie',
    expandLabel: 'Emplois',
    color: '#3E9CC4',
    directed: true,
    endField: 'endDate',
    fields: [
      { key: 'contractType', label: 'Contrat' },
      { key: 'occupation', label: 'Fonction' },
      { key: 'startDate', label: 'Début', format: 'date' },
      { key: 'endDate', label: 'Fin', format: 'date' },
    ],
  },
  SIEGE: {
    label: 'Adresse',
    expandLabel: 'Adresses',
    color: '#A3AEBD',
    directed: false,
    fields: [
      { key: 'addressType', label: 'Type' },
      { key: 'since', label: 'Depuis', format: 'date' },
    ],
  },
  TITULAIRE: {
    label: 'Titulaire',
    expandLabel: 'Comptes et titulaires',
    color: '#3F9E86',
    directed: false,
    fields: [
      { key: 'role', label: 'Qualité' },
      { key: 'since', label: 'Depuis', format: 'date' },
    ],
  },
  VIREMENT: {
    label: 'Virement',
    expandLabel: 'Virements',
    color: '#E07B39',
    directed: true,
    amountField: 'amount',
    fields: [
      { key: 'date', label: 'Date', format: 'date' },
      { key: 'amount', label: 'Montant', format: 'amount' },
      { key: 'reference', label: 'Communication' },
    ],
  },
  UTILISE: {
    label: 'Téléphone',
    expandLabel: 'Téléphones partagés',
    color: '#9A86C9',
    directed: false,
    fields: [{ key: 'since', label: 'Depuis', format: 'date' }],
  },
};

export const FALLBACK_EDGE_TYPE: EdgeTypeDef = {
  label: 'Lien',
  expandLabel: 'Autres liens',
  color: '#A3AEBD',
  directed: true,
  fields: [],
};

export const nodeTypeDef = (type: string): NodeTypeDef => NODE_TYPES[type] ?? FALLBACK_NODE_TYPE;
export const edgeTypeDef = (type: string): EdgeTypeDef => EDGE_TYPES[type] ?? FALLBACK_EDGE_TYPE;
export const situationDef = (value: unknown): SituationDef =>
  SITUATIONS[String(value)] ?? UNKNOWN_SITUATION;

/** Libellé d'un nœud sur une seule ligne (recherche, listes, menus). */
export const nodeTitle = (type: string, p: Properties): string =>
  nodeTypeDef(type).title(p).replace(/\n/g, ', ');
