import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  mdiBrushVariant,
  mdiClockOutline,
  mdiCodeBraces,
  mdiFilterVariant,
  mdiGraphOutline,
  mdiMessageOutline,
} from '@mdi/js';
import { Icon } from '../ui/icon';
import { GraphExplorerService, SidePanelKind } from './graph-explorer.service';

/** Barre d'icônes verticale de gauche, comme celle de Linkurious. */
@Component({
  selector: 'app-side-rail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <nav class="rail" aria-label="Panneaux">
      <button
        type="button"
        [class.active]="service.sidePanel() === 'filters'"
        [attr.aria-pressed]="service.sidePanel() === 'filters'"
        (click)="toggle('filters')"
        title="Filtres"
      >
        <app-icon [path]="icons.filters" [size]="22" />
        @if (activeFilters()) {
          <span class="mark" aria-hidden="true"></span>
        }
        <span class="sr-only">Filtres</span>
      </button>
      <button type="button" disabled title="Chronologie : hors du périmètre du POC">
        <app-icon [path]="icons.timeline" [size]="22" />
        <span class="sr-only">Chronologie (hors POC)</span>
      </button>
      <button
        type="button"
        [class.active]="service.sidePanel() === 'style'"
        [attr.aria-pressed]="service.sidePanel() === 'style'"
        (click)="toggle('style')"
        title="Style"
      >
        <app-icon [path]="icons.style" [size]="22" />
        <span class="sr-only">Style</span>
      </button>
      <button
        type="button"
        [class.active]="service.sidePanel() === 'legend'"
        [attr.aria-pressed]="service.sidePanel() === 'legend'"
        (click)="toggle('legend')"
        title="Légende"
      >
        <app-icon [path]="icons.legend" [size]="22" />
        <span class="sr-only">Légende</span>
      </button>
      <span class="sep" aria-hidden="true"></span>
      <button type="button" disabled title="Commentaires : hors du périmètre du POC">
        <app-icon [path]="icons.comments" [size]="22" />
        <span class="sr-only">Commentaires (hors POC)</span>
      </button>
      <span class="sep" aria-hidden="true"></span>
      <button type="button" disabled title="Requêtes : hors du périmètre du POC">
        <app-icon [path]="icons.queries" [size]="22" />
        <span class="sr-only">Requêtes (hors POC)</span>
      </button>
    </nav>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
      width: 52px;
      background: var(--paper);
      border-right: 1px solid var(--line);
      z-index: 26;
    }
    .rail {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 8px 0;
    }
    button {
      position: relative;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border: 0;
      border-radius: 4px;
      background: transparent;
      color: var(--ink-2);
      cursor: pointer;
    }
    button:hover:not(:disabled) {
      background: var(--menu-hover);
    }
    button.active {
      background: var(--accent-soft);
      color: var(--accent);
    }
    button:disabled {
      color: #c2c8d0;
      cursor: default;
    }
    .sep {
      width: 28px;
      height: 1px;
      margin: 4px 0;
      background: var(--line);
    }
    .mark {
      position: absolute;
      top: 7px;
      right: 7px;
      width: 8px;
      height: 8px;
      border: 2px solid var(--paper);
      border-radius: 50%;
      background: var(--selection-red);
    }
    @media (max-width: 599px) {
      :host {
        position: absolute;
        top: 64px;
        left: 8px;
        width: auto;
        border: 0;
        border-radius: 6px;
        box-shadow: var(--shadow-float);
      }
      .rail {
        padding: 4px;
      }
      .sep,
      button:disabled {
        display: none;
      }
    }
  `,
})
export class SideRail {
  protected readonly service = inject(GraphExplorerService);
  protected readonly icons = {
    filters: mdiFilterVariant,
    timeline: mdiClockOutline,
    style: mdiBrushVariant,
    legend: mdiGraphOutline,
    comments: mdiMessageOutline,
    queries: mdiCodeBraces,
  };
  protected readonly activeFilters = computed(
    () =>
      this.service.hiddenCategories().size + this.service.hiddenValues().size + this.service.hiddenEdgeTypes().size,
  );

  protected toggle(panel: SidePanelKind): void {
    this.service.toggleSidePanel(panel);
  }
}
