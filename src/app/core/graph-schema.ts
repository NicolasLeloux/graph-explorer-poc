import {
  mdiAccount,
  mdiAccountMultipleOutline,
  mdiBank,
  mdiCardAccountDetailsOutline,
  mdiRoadVariant,
  mdiShapeOutline,
  mdiStorefrontOutline,
} from '@mdi/js';
import { Properties } from './graph.models';

/**
 * Schéma d'affichage, calqué sur le style Linkurious du projet.
 * C'est ici que se règlent les catégories, leurs couleurs, les statuts qui
 * colorent les nœuds et les champs affichés dans le panneau de détails.
 */

export type FieldFormat = 'text' | 'date' | 'number' | 'status';

export interface FieldDef {
  key: string;
  label: string;
  format?: FieldFormat;
}

export interface StatusDef {
  label: string;
  color: string;
  /** Couleur de l'icône quand ce statut colore le nœud (blanc par défaut). */
  iconColor?: string;
}

export interface CategoryDef {
  /** Nom de la catégorie tel que Linkurious l'affiche. */
  label: string;
  /** Explication en français, pour la légende et les infobulles. */
  description: string;
  icon: string;
  /** Couleur de la catégorie (pastilles, filtres, nœud sans statut). */
  color: string;
  /** Moitié du nœud colorée par cette catégorie quand le nœud en a deux. */
  half?: 'left' | 'right';
  /** Propriété dont la valeur choisit la couleur (statut). */
  statusKey?: string;
  statusLabel?: string;
  statuses?: Record<string, StatusDef>;
  /** Plus petit = prioritaire pour le titre, l'icône et la taille d'un nœud multi-catégories. */
  priority: number;
  size: number;
  title: (p: Properties) => string;
  /** Propriétés déjà visibles dans le titre. */
  titleKeys?: string[];
  detail?: (p: Properties) => string;
  fields: FieldDef[];
}

export interface EdgeTypeDef {
  label: string;
  color: string;
  directed: boolean;
  /** Colonnes affichées pour chaque lien dans le panneau de détails. */
  fields: FieldDef[];
  /** Propriété de date de fin : un lien terminé est dessiné en pointillé. */
  endField?: string;
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

const RED = '#D7302A';

export const CATEGORIES: Record<string, CategoryDef> = {
  DuplicatePersonGroup: {
    label: 'DuplicatePersonGroup',
    description: 'Groupe de fiches personnes qui sont peut-être la même personne',
    icon: mdiAccountMultipleOutline,
    color: '#A8A93B',
    priority: 5,
    size: 38,
    title: (p) => str(p['label']),
    titleKeys: ['label'],
    detail: (p) => `${str(p['records'])} fiches`,
    fields: [
      { key: 'criterion', label: 'Critère de rapprochement' },
      { key: 'records', label: 'Nombre de fiches', format: 'number' },
    ],
  },
  Enterprise: {
    label: 'Enterprise',
    description: 'Entreprise inscrite à la BCE',
    icon: mdiBank,
    color: '#2F78C4',
    half: 'right',
    statusKey: 'bceStatus',
    statusLabel: 'Statut BCE',
    statuses: {
      ACTIVE: { label: 'Active', color: '#2F78C4' },
      INACTIVE: { label: 'Plus active (autre que faillite)', color: '#A9C9EC', iconColor: '#1F2328' },
      BANKRUPT: { label: 'Plus active pour cause de faillite', color: RED },
    },
    priority: 1,
    size: 52,
    title: (p) => str(p['name']),
    titleKeys: ['name'],
    detail: (p) => str(p['enterpriseNumber']),
    fields: [
      { key: 'enterpriseNumber', label: "N° d'entreprise (BCE)" },
      { key: 'legalForm', label: 'Forme juridique' },
      { key: 'bceStatus', label: 'Statut BCE', format: 'status' },
      { key: 'startDate', label: 'Début', format: 'date' },
      { key: 'endDate', label: 'Fin', format: 'date' },
      { key: 'endReason', label: 'Motif de fin' },
      { key: 'nace', label: 'Activité (NACE)' },
    ],
  },
  EnterpriseIdentifier: {
    label: 'EnterpriseIdentifier',
    description: 'Identifiant rattaché à une entreprise (n° de TVA, ancien numéro…)',
    icon: mdiCardAccountDetailsOutline,
    color: '#5F7C99',
    priority: 6,
    size: 32,
    title: (p) => str(p['value']),
    titleKeys: ['value'],
    detail: (p) => str(p['kind']),
    fields: [{ key: 'kind', label: "Type d'identifiant" }],
  },
  EstablishmentUnit: {
    label: 'EstablishmentUnit',
    description: "Unité d'établissement : lieu physique d'activité d'une entreprise",
    icon: mdiStorefrontOutline,
    color: '#8E5BB5',
    priority: 3,
    size: 40,
    title: (p) => str(p['name']),
    titleKeys: ['name'],
    detail: (p) => str(p['unitNumber']),
    fields: [
      { key: 'unitNumber', label: "N° d'unité d'établissement" },
      { key: 'activity', label: 'Activité' },
      { key: 'startDate', label: 'Début', format: 'date' },
      { key: 'endDate', label: 'Fin', format: 'date' },
    ],
  },
  NssoEmployer: {
    label: 'NssoEmployer',
    description: "Employeur immatriculé à l'ONSS (matricule)",
    icon: mdiBank,
    color: '#B3B436',
    half: 'left',
    statusKey: 'nssoStatus',
    statusLabel: 'Statut du matricule',
    statuses: {
      ACTIVE: { label: 'Matricule actif', color: '#8DB23A' },
      INACTIVE: { label: 'Matricule plus actif', color: '#CFCF8F' },
      CATEGORY_B: { label: 'Matricule catégorisé B', color: RED },
    },
    priority: 2,
    size: 52,
    title: (p) => str(p['name']),
    titleKeys: ['name'],
    detail: (p) => str(p['nssoNumber']),
    fields: [
      { key: 'nssoNumber', label: 'Matricule ONSS' },
      { key: 'nssoStatus', label: 'Statut du matricule', format: 'status' },
      { key: 'nssoRegistration', label: 'Immatriculation', format: 'date' },
      { key: 'jointCommittee', label: 'Commission paritaire' },
      { key: 'declaredWorkers', label: 'Travailleurs déclarés', format: 'number' },
    ],
  },
  Person: {
    label: 'Person',
    description: 'Personne physique (dirigeant, travailleur)',
    icon: mdiAccount,
    color: '#3E9E4A',
    priority: 4,
    size: 40,
    title: (p) => `${str(p['lastName'])} ${str(p['firstName'])}`.trim(),
    titleKeys: ['lastName', 'firstName'],
    detail: (p) => str(p['personId']),
    fields: [
      { key: 'personId', label: 'Identifiant' },
      { key: 'birthYear', label: 'Année de naissance' },
    ],
  },
  Street: {
    label: 'Street',
    description: 'Rue (le numéro est porté par le lien)',
    icon: mdiRoadVariant,
    color: '#8B5A2B',
    priority: 4,
    size: 40,
    title: (p) => `${str(p['streetName'])}\n${str(p['postalCode'])} ${str(p['municipality'])}`.trim(),
    titleKeys: ['streetName'],
    detail: (p) => `${str(p['postalCode'])} ${str(p['municipality'])}`.trim(),
    fields: [
      { key: 'postalCode', label: 'Code postal' },
      { key: 'municipality', label: 'Commune' },
    ],
  },
};

/** Catégorie de repli si le backend renvoie une catégorie inconnue du schéma. */
export const FALLBACK_CATEGORY: CategoryDef = {
  label: 'Autre',
  description: 'Catégorie non décrite dans le schéma',
  icon: mdiShapeOutline,
  color: '#7A869A',
  priority: 9,
  size: 40,
  title: (p) => str(p['name'] ?? p['label'] ?? p['id']),
  fields: [],
};

export const EDGE_TYPES: Record<string, EdgeTypeDef> = {
  ADRESSE: {
    label: 'Adresse',
    color: '#8B5A2B',
    directed: false,
    fields: [
      { key: 'addressType', label: 'Type' },
      { key: 'number', label: 'N°' },
      { key: 'since', label: 'Depuis', format: 'date' },
    ],
  },
  DOUBLON: {
    label: 'Doublon potentiel',
    color: '#A8A93B',
    directed: false,
    fields: [{ key: 'similarity', label: 'Similarité' }],
  },
  IDENTIFIANT: {
    label: 'Identifiant',
    color: '#8C99AB',
    directed: false,
    fields: [{ key: 'since', label: 'Depuis', format: 'date' }],
  },
  MANDATAIRE: {
    label: 'Mandataire',
    color: '#2F78C4',
    directed: true,
    endField: 'endDate',
    fields: [
      { key: 'function', label: 'Fonction' },
      { key: 'startDate', label: 'Début', format: 'date' },
      { key: 'endDate', label: 'Fin', format: 'date' },
    ],
  },
  OCCUPATION: {
    label: 'Occupation (DmfA)',
    color: '#7E9B2E',
    directed: true,
    fields: [
      { key: 'quarter', label: 'Trimestre' },
      { key: 'workerClass', label: 'Catégorie' },
      { key: 'days', label: 'Jours déclarés', format: 'number' },
    ],
  },
  UNITE: {
    label: "Unité d'établissement",
    color: '#8E5BB5',
    directed: false,
    fields: [{ key: 'since', label: 'Depuis', format: 'date' }],
  },
};

export const FALLBACK_EDGE_TYPE: EdgeTypeDef = {
  label: 'Lien',
  color: '#A3AEBD',
  directed: true,
  fields: [],
};

export const categoryDef = (category: string): CategoryDef => CATEGORIES[category] ?? FALLBACK_CATEGORY;
export const edgeTypeDef = (type: string): EdgeTypeDef => EDGE_TYPES[type] ?? FALLBACK_EDGE_TYPE;

/** Catégorie principale (titre, icône, taille) d'un nœud multi-catégories. */
export function primaryCategory(categories: string[]): string {
  return [...categories].sort((a, b) => categoryDef(a).priority - categoryDef(b).priority)[0] ?? 'Autre';
}

/** Libellé d'un nœud sur une seule ligne (recherche, listes, menus). */
export const nodeTitle = (categories: string[], p: Properties): string =>
  categoryDef(primaryCategory(categories)).title(p).replace(/\n/g, ', ');

export interface NodeColors {
  left: string;
  right: string;
  icon: string;
}

/** Couleur de la catégorie selon son statut (ou sa couleur propre sans statut). */
export function categoryColor(def: CategoryDef, p: Properties): StatusDef {
  const status = def.statusKey ? def.statuses?.[String(p[def.statusKey])] : undefined;
  return status ?? { label: def.label, color: def.color };
}

/**
 * Règle Linkurious du projet : un nœud Enterprise + NssoEmployer est coupé en deux,
 * matricule ONSS à gauche, statut BCE à droite. Les autres nœuds sont pleins.
 * L'icône devient noire quand le fond est trop clair (entreprise plus active).
 */
export function nodeColors(categories: string[], p: Properties, byCategoryOnly = false): NodeColors {
  const defs = categories.map(categoryDef);
  const pick = (def: CategoryDef): StatusDef =>
    byCategoryOnly ? { label: def.label, color: def.color } : categoryColor(def, p);
  const left = defs.find((d) => d.half === 'left');
  const right = defs.find((d) => d.half === 'right');
  if (left && right) {
    const l = pick(left);
    const r = pick(right);
    return { left: l.color, right: r.color, icon: r.iconColor ?? l.iconColor ?? '#FFFFFF' };
  }
  const main = pick(categoryDef(primaryCategory(categories)));
  return { left: main.color, right: main.color, icon: main.iconColor ?? '#FFFFFF' };
}

/** Catégories triées comme dans Linkurious (ordre alphabétique). */
export const CATEGORY_KEYS = Object.keys(CATEGORIES).sort((a, b) => a.localeCompare(b));
export const EDGE_TYPE_KEYS = Object.keys(EDGE_TYPES).sort((a, b) =>
  EDGE_TYPES[a].label.localeCompare(EDGE_TYPES[b].label),
);

/** Couleur de texte lisible sur une pastille de la couleur donnée (comme les étiquettes Linkurious). */
export function textOn(color: string): string {
  const hex = color.replace('#', '');
  if (hex.length !== 6) return '#FFFFFF';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55 ? '#1F2328' : '#FFFFFF';
}
