import { mdiPin } from '@mdi/js';
import type { NodeSingular, StylesheetJson } from 'cytoscape';

/**
 * Rendu Cytoscape calqué sur Linkurious : nœuds coupés en deux couleurs,
 * icône blanche ou noire, pastille sombre du nombre de voisins à gauche,
 * anneau rouge autour de la sélection.
 */

/** Cytoscape n'accepte que les guillemets doubles dans font-family. */
export const FONT = '"Roboto Variable", Roboto, "Segoe UI", Arial, sans-serif';
export const INK = '#1F2328';
export const SELECTION_RED = '#E0322B';

const svgUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

/** Image vide : garde un emplacement libre quand un nœud n'a ni pastille ni épingle. */
export const NO_IMAGE = svgUri(`<svg ${SVG_NS} width="1" height="1" viewBox="0 0 1 1"></svg>`);

const iconCache = new Map<string, string>();

/** Icône Material Design dessinée au centre du nœud. */
export function iconUri(path: string, color = '#ffffff'): string {
  const key = `${color}${path}`;
  let uri = iconCache.get(key);
  if (!uri) {
    uri = svgUri(
      `<svg ${SVG_NS} width="24" height="24" viewBox="0 0 24 24"><path fill="${color}" d="${path}"/></svg>`,
    );
    iconCache.set(key, uri);
  }
  return uri;
}

const badgeCache = new Map<number, string>();
const BADGE_H = 24;

const badgeText = (count: number) => (count > 9999 ? '9999+' : String(count));

/** Largeur intrinsèque de la pastille : un rond jusqu'à 2 chiffres, une gélule au-delà. */
const badgeIntrinsicWidth = (count: number) => Math.max(BADGE_H, 10 + badgeText(count).length * 7.4);

/** Pastille sombre « 27 » : nombre de voisins pas encore affichés, comme dans Linkurious. */
export function badgeUri(count: number): string {
  let uri = badgeCache.get(count);
  if (!uri) {
    const text = badgeText(count);
    const h = BADGE_H;
    const w = badgeIntrinsicWidth(count);
    uri = svgUri(
      `<svg ${SVG_NS} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
        `<rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${(h - 1.5) / 2}" fill="#3B4049" stroke="#fff" stroke-width="1.5"/>` +
        `<text x="${w / 2}" y="16.6" text-anchor="middle" font-family="Roboto, Arial, Helvetica, sans-serif" font-size="12.5" font-weight="700" fill="#fff">${text}</text>` +
        `</svg>`,
    );
    badgeCache.set(count, uri);
  }
  return uri;
}

/** Taille de la pastille sur le graphe : proportionnelle au nœud (environ 44 % de son diamètre). */
export function badgeSize(count: number, nodeSize: number): { w: number; h: number } {
  const h = Math.max(16, Math.min(30, nodeSize * 0.44));
  return { w: (h * badgeIntrinsicWidth(count)) / BADGE_H, h };
}

/** Pastille « épinglé » : le nœud ne bouge plus lors des réorganisations. */
export const PIN_IMAGE = svgUri(
  `<svg ${SVG_NS} width="20" height="20" viewBox="0 0 20 20">` +
    `<circle cx="10" cy="10" r="9" fill="${INK}" stroke="#fff" stroke-width="2"/>` +
    `<g transform="translate(4.5 4.5) scale(0.46)"><path fill="#fff" d="${mdiPin}"/></g>` +
    `</svg>`,
);

// ------------------------------------------------------------------ Règles de mapping

export const sizeForDegree = (degree: number) => Math.min(84, 34 + 7 * Math.sqrt(degree));

export const MIN_EDGE_WIDTH = 1.6;
/** Épaisseur logarithmique : 1 lien = 1,6 px, 4 = 7,8 px, 16 liens et plus = 14 px. */
export const edgeWidthForCount = (count: number) =>
  Math.min(14, MIN_EDGE_WIDTH + Math.log2(Math.max(1, count)) * 3.1);

/** Cytoscape agrandit les flèches avec l'épaisseur du trait : on les garde lisibles. */
export function arrowScaleForWidth(width: number): number {
  const natural = Math.max(Math.pow(width * 13.37, 0.9), 29);
  const wanted = 29 * (1 + (width - MIN_EDGE_WIDTH) * 0.07);
  return Math.min(1, wanted / natural) * 0.85;
}

// ------------------------------------------------------------------ Feuille de style

const size = (n: NodeSingular) => Number(n.data('size'));

export function buildStylesheet(): StylesheetJson {
  const style = [
    {
      selector: 'node',
      style: {
        shape: 'ellipse',
        width: 'data(size)',
        height: 'data(size)',
        // Deux moitiés : statut BCE à droite (part 1), statut du matricule à gauche (part 2).
        'background-color': 'data(left)',
        'pie-size': '100%',
        'pie-1-background-color': 'data(right)',
        'pie-1-background-size': 50,
        'pie-2-background-color': 'data(left)',
        'pie-2-background-size': 50,
        'background-image': (n: NodeSingular) => [n.data('icon'), n.data('badge'), n.data('pin')],
        // Pastille en bas à gauche, à cheval sur le bord du nœud ; épingle en haut à droite.
        'background-width': (n: NodeSingular) => ['56%', `${n.data('badgeW') || 1}px`, 'auto'],
        'background-height': (n: NodeSingular) => ['56%', `${n.data('badgeH') || 1}px`, 'auto'],
        'background-fit': ['none', 'none', 'none'],
        'background-position-x': ['50%', '50%', '50%'],
        'background-position-y': ['50%', '50%', '50%'],
        'background-offset-x': (n: NodeSingular) => [0, -size(n) * 0.36, size(n) * 0.38],
        'background-offset-y': (n: NodeSingular) => [0, size(n) * 0.4, -size(n) * 0.38],
        'background-clip': ['none', 'none', 'none'],
        'background-image-containment': ['over', 'over', 'over'],
        'bounds-expansion': 22,
        'border-width': 2.5,
        'border-color': '#ffffff',
        'border-position': 'outside',
        label: 'data(label)',
        'font-family': FONT,
        'font-size': 11,
        'font-weight': 700,
        color: INK,
        'text-valign': 'bottom',
        'text-halign': 'center',
        'text-margin-y': 6,
        'text-wrap': 'wrap',
        'text-max-width': '150px',
        'text-outline-color': '#ffffff',
        'text-outline-width': 2,
        'min-zoomed-font-size': 7,
        'overlay-opacity': 0,
        'transition-property': 'opacity',
        'transition-duration': 120,
      },
    },
    {
      selector: 'node.fresh',
      style: {
        'underlay-color': '#2F78C4',
        'underlay-opacity': 0.18,
        'underlay-padding': 12,
        'underlay-shape': 'ellipse',
      },
    },
    {
      selector: 'node:selected',
      style: { 'outline-width': 3, 'outline-color': SELECTION_RED, 'outline-offset': 0 },
    },
    {
      selector: 'edge',
      style: {
        'curve-style': 'bezier',
        'control-point-step-size': 34,
        width: 'data(width)',
        'line-color': 'data(color)',
        'line-style': 'data(lineStyle)',
        'line-dash-pattern': [7, 5],
        'target-arrow-shape': 'data(arrow)',
        'target-arrow-color': 'data(color)',
        'arrow-scale': 'data(arrowScale)',
        opacity: 0.9,
        label: 'data(label)',
        'font-family': FONT,
        'font-size': 10,
        'font-weight': 600,
        color: '#3A4A61',
        'text-rotation': 'autorotate',
        'text-outline-color': '#ffffff',
        'text-outline-width': 2,
        'min-zoomed-font-size': 8,
        'overlay-opacity': 0,
        'transition-property': 'opacity',
        'transition-duration': 120,
      },
    },
    {
      // Éventail de centaines de traits autour d'un même nœud : traits fins, sans flèche.
      selector: 'edge[crowd = 1]',
      style: { width: 1, opacity: 0.32, 'target-arrow-shape': 'none', label: '' },
    },
    {
      selector: 'edge:selected',
      style: { 'line-outline-width': 2.5, 'line-outline-color': SELECTION_RED, opacity: 1 },
    },
    { selector: '.dimmed', style: { opacity: 0.14 } },
    { selector: 'edge.highlighted', style: { opacity: 1 } },
    { selector: '.filtered', style: { display: 'none' } },
  ];
  // Les types Cytoscape ne décrivent pas les valeurs multiples calculées par fonction.
  return style as unknown as StylesheetJson;
}
