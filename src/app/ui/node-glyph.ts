import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NodeColors } from '../core/graph-schema';

/**
 * Pastille d'un nœud, dessinée comme sur le graphe : deux moitiés colorées
 * (matricule à gauche, BCE à droite) et l'icône de la catégorie.
 */
@Component({
  selector: 'app-node-glyph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    viewBox="0 0 40 40"
    [attr.width]="size()"
    [attr.height]="size()"
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="20" cy="20" r="19" fill="#fff" />
    <path d="M20 2 A18 18 0 0 0 20 38 Z" [attr.fill]="colors().left" />
    <path d="M20 2 A18 18 0 0 1 20 38 Z" [attr.fill]="colors().right" />
    @if (ring()) {
      <circle cx="20" cy="20" r="19" fill="none" stroke="#E0322B" stroke-width="1.6" />
    }
    <g transform="translate(9.9 9.9) scale(0.84)">
      <path [attr.d]="icon()" [attr.fill]="colors().icon" />
    </g>
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      line-height: 0;
    }
  `,
})
export class NodeGlyph {
  readonly colors = input.required<NodeColors>();
  readonly icon = input.required<string>();
  readonly size = input(28);
  /** Anneau rouge de sélection, comme sur le graphe. */
  readonly ring = input(false);
}
