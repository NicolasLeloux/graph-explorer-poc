import { mdiPin } from '@mdi/js';
import type { NodeSingular, StylesheetJson } from 'cytoscape';

/**
 * Tout ce qui concerne le rendu Cytoscape : feuille de style,
 * icônes SVG des nœuds, badges et règles de taille / épaisseur.
 */

/** Cytoscape n'accepte que les guillemets doubles dans font-family. */
export const FONT = '"Atkinson Hyperlegible Next Variable", "Segoe UI", Arial, sans-serif';
export const INK = '#1B2A41';
export const ACCENT = '#2F5BEA';

const svgUri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

/** Image vide : garde un emplacement libre quand un nœud n'a ni badge ni épingle. */
export const NO_IMAGE = svgUri(`<svg ${SVG_NS} width="1" height="1" viewBox="0 0 1 1"></svg>`);

const iconCache = new Map<string, string>();

/** Icône Material Design blanche, dessinée au centre du nœud. */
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

/** Pastille « +N » : nombre de voisins pas encore affichés. */
export function badgeUri(count: number): string {
  let uri = badgeCache.get(count);
  if (!uri) {
    const text = count > 99 ? '99+' : `+${count}`;
    const h = 20;
    const w = Math.max(h, 9 + text.length * 7);
    uri = svgUri(
      `<svg ${SVG_NS} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
        `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${(h - 2) / 2}" fill="${INK}" stroke="#fff" stroke-width="2"/>` +
        `<text x="${w / 2}" y="14" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="700" fill="#fff">${text}</text>` +
        `</svg>`,
    );
    badgeCache.set(count, uri);
  }
  return uri;
}

/** Pastille « épinglé » : le nœud ne bouge plus lors des réorganisations. */
export const PIN_IMAGE = svgUri(
  `<svg ${SVG_NS} width="20" height="20" viewBox="0 0 20 20">` +
    `<circle cx="10" cy="10" r="9" fill="${INK}" stroke="#fff" stroke-width="2"/>` +
    `<g transform="translate(4.5 4.5) scale(0.46)"><path fill="#fff" d="${mdiPin}"/></g>` +
    `</svg>`,
);

// ------------------------------------------------------------------ Règles de mapping

/** Dégradé vert → ambre → rouge pour le score de risque (0-100). */
export function riskColor(score: number): string {
  const stops: [number, [number, number, number]][] = [
    [0, [0x2e, 0x9e, 0x6a]],
    [0.5, [0xe0, 0xa5, 0x26]],
    [1, [0xd9, 0x48, 0x3b]],
  ];
  const t = Math.max(0, Math.min(1, score / 100));
  const i = t <= 0.5 ? 0 : 1;
  const [t0, c0] = stops[i];
  const [t1, c1] = stops[i + 1];
  const k = (t - t0) / (t1 - t0);
  const rgb = c0.map((c, j) => Math.round(c + (c1[j] - c) * k));
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export const NODE_SIZE = 46;
export const sizeForDegree = (degree: number) => Math.min(80, 34 + 8 * Math.sqrt(degree));
export const sizeForRisk = (score: number) => 34 + Math.max(0, Math.min(100, score)) * 0.42;

export const MIN_EDGE_WIDTH = 1.6;
/** Épaisseur logarithmique : 1 lien = 1,6 px, 2 = 4,7 px, 5 = 8,8 px, 14 = 13,4 px. */
export const edgeWidthForCount = (count: number) =>
  Math.min(14, MIN_EDGE_WIDTH + Math.log2(Math.max(1, count)) * 3.1);
/** Épaisseur selon le montant total : 1 000 € = 1,6 px, 100 000 € = 8,8 px. */
export const edgeWidthForAmount = (amount: number) =>
  amount > 0
    ? Math.min(14, Math.max(MIN_EDGE_WIDTH, MIN_EDGE_WIDTH + (Math.log10(amount) - 3) * 3.6))
    : MIN_EDGE_WIDTH;

/** Cytoscape agrandit les flèches avec l'épaisseur du trait : on les garde lisibles. */
export function arrowScaleForWidth(width: number): number {
  const natural = Math.max(Math.pow(width * 13.37, 0.9), 29);
  const wanted = 29 * (1 + (width - MIN_EDGE_WIDTH) * 0.07);
  return Math.min(1, wanted / natural) * 0.85;
}

// ------------------------------------------------------------------ Feuille de style

/** Position des pastilles (badge à droite, épingle à gauche) selon la taille du nœud. */
const decorationOffset = (n: NodeSingular, side: 1 | -1) => side * Number(n.data('size')) * 0.36;

export function buildStylesheet(): StylesheetJson {
  const style = [
    {
      selector: 'node',
      style: {
        shape: 'ellipse',
        width: 'data(size)',
        height: 'data(size)',
        'background-color': 'data(color)',
        'background-image': (n: NodeSingular) => [n.data('icon'), n.data('badge'), n.data('pin')],
        'background-width': ['54%', 'auto', 'auto'],
        'background-height': ['54%', 'auto', 'auto'],
        'background-fit': ['none', 'none', 'none'],
        'background-position-x': ['50%', '50%', '50%'],
        'background-position-y': ['50%', '50%', '50%'],
        'background-offset-x': (n: NodeSingular) => [
          0,
          decorationOffset(n, 1),
          decorationOffset(n, -1),
        ],
        'background-offset-y': (n: NodeSingular) => [
          0,
          decorationOffset(n, -1),
          decorationOffset(n, -1),
        ],
        'background-clip': ['node', 'none', 'none'],
        'background-image-containment': ['inside', 'over', 'over'],
        'bounds-expansion': 14,
        'border-width': 3,
        'border-color': '#ffffff',
        label: 'data(label)',
        'font-family': FONT,
        'font-size': 11,
        'font-weight': 600,
        color: INK,
        'text-valign': 'bottom',
        'text-halign': 'center',
        'text-margin-y': 6,
        'text-wrap': 'wrap',
        'text-max-width': '150px',
        'text-background-color': '#ffffff',
        'text-background-opacity': 0.88,
        'text-background-padding': '2px',
        'text-background-shape': 'roundrectangle',
        'min-zoomed-font-size': 7,
        'overlay-opacity': 0,
        'transition-property': 'opacity',
        'transition-duration': 120,
      },
    },
    {
      selector: 'node.origin',
      style: { 'border-color': INK, 'border-width': 3 },
    },
    {
      selector: 'node.fresh',
      style: {
        'underlay-color': ACCENT,
        'underlay-opacity': 0.22,
        'underlay-padding': 12,
        'underlay-shape': 'ellipse',
      },
    },
    {
      selector: 'node:selected',
      style: {
        'border-color': ACCENT,
        'border-width': 4,
        'underlay-color': ACCENT,
        'underlay-opacity': 0.2,
        'underlay-padding': 10,
        'underlay-shape': 'ellipse',
      },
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
        opacity: 0.92,
        label: 'data(label)',
        'font-family': FONT,
        'font-size': 10,
        'font-weight': 600,
        color: '#3A4A61',
        'text-rotation': 'autorotate',
        'text-background-color': '#ffffff',
        'text-background-opacity': 0.92,
        'text-background-padding': '2px',
        'text-background-shape': 'roundrectangle',
        'min-zoomed-font-size': 8,
        'overlay-opacity': 0,
        'transition-property': 'opacity',
        'transition-duration': 120,
      },
    },
    {
      selector: 'edge:selected',
      style: {
        'line-outline-width': 3,
        'line-outline-color': ACCENT,
        opacity: 1,
      },
    },
    { selector: '.dimmed', style: { opacity: 0.14 } },
    { selector: 'edge.highlighted', style: { opacity: 1 } },
    { selector: '.filtered', style: { display: 'none' } },
  ];
  // Les types Cytoscape ne décrivent pas les valeurs multiples calculées par fonction.
  return style as unknown as StylesheetJson;
}
