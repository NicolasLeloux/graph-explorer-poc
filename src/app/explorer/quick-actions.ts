import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import {
  mdiCodeBraces,
  mdiCodeBracesBox,
  mdiDatabase,
  mdiFileTreeOutline,
  mdiHelpCircleOutline,
  mdiMagnify,
  mdiRocketLaunchOutline,
} from '@mdi/js';
import { Icon } from '../ui/icon';
import { GraphExplorerService } from './graph-explorer.service';

/** Bouton « fusée » des actions rapides, en bas à droite comme dans Linkurious. */
@Component({
  selector: 'app-quick-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (open()) {
      <div class="pop" role="menu" aria-labelledby="quick-title">
        <p id="quick-title">Pour commencer, choisir une option :</p>
        <button type="button" role="menuitem" class="pill" (click)="search()">
          <app-icon class="blue" [path]="icons.search" />
          <span>Rechercher des nœuds</span>
        </button>
        <button type="button" role="menuitem" class="pill" disabled title="Hors du périmètre du POC">
          <app-icon [path]="icons.explore" />
          <span>Explorer les requêtes</span>
        </button>
        <button type="button" role="menuitem" class="pill" disabled title="Hors du périmètre du POC">
          <app-icon [path]="icons.code" />
          <span>Écrire une requête</span>
        </button>
        <button type="button" role="menuitem" class="pill" disabled title="Hors du périmètre du POC">
          <app-icon [path]="icons.builder" />
          <span>Requête sans code</span>
        </button>
        <button type="button" role="menuitem" class="pill" (click)="dataModel()">
          <app-icon class="red" [path]="icons.model" />
          <span>Découverte du modèle de données</span>
        </button>
        <button type="button" role="menuitem" class="pill" (click)="help()">
          <app-icon [path]="icons.help" />
          <span>Aide</span>
        </button>
      </div>
    }
    <button
      type="button"
      class="fab"
      [class.on]="open()"
      (click)="open.set(!open())"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      title="Ouvrir le menu des actions rapides"
    >
      <app-icon [path]="icons.rocket" [size]="22" />
      <span class="sr-only">Actions rapides</span>
    </button>
  `,
  styles: `
    :host {
      position: absolute;
      right: 16px;
      bottom: 16px;
      z-index: 22;
    }
    .fab {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--line);
      border-radius: 50%;
      background: var(--paper);
      color: var(--ink-2);
      box-shadow: var(--shadow-float);
      cursor: pointer;
    }
    .fab:hover,
    .fab.on {
      background: var(--menu-hover);
      color: var(--ink);
    }
    .pop {
      position: absolute;
      right: 0;
      bottom: 54px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      width: max-content;
      max-width: calc(100vw - 32px);
      padding: 14px 16px 16px;
      background: var(--paper);
      border-radius: 6px;
      box-shadow: var(--shadow-pop);
    }
    p {
      margin: 0 0 2px;
      font-size: 13.5px;
      color: var(--ink);
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 34px;
      padding: 0 14px 0 10px;
      border: 1px solid #c9d0d8;
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
      font-size: 13.5px;
      font-weight: 500;
      cursor: pointer;
    }
    .pill:hover:not(:disabled) {
      background: var(--menu-hover);
    }
    .pill:disabled {
      color: #a3abb6;
      cursor: default;
    }
    .pill app-icon {
      color: var(--ink-2);
    }
    .pill:disabled app-icon {
      color: #c2c8d0;
    }
    .pill app-icon.blue {
      color: var(--accent);
    }
    .pill app-icon.red {
      color: var(--selection-red);
    }
  `,
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
})
export class QuickActions {
  private readonly service = inject(GraphExplorerService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly open = signal(false);
  protected readonly icons = {
    rocket: mdiRocketLaunchOutline,
    search: mdiMagnify,
    explore: mdiCodeBraces,
    code: mdiCodeBracesBox,
    builder: mdiFileTreeOutline,
    model: mdiDatabase,
    help: mdiHelpCircleOutline,
  };

  protected search(): void {
    this.open.set(false);
    this.service.searchFocus.update((v) => v + 1);
  }

  protected dataModel(): void {
    this.open.set(false);
    this.service.sidePanel.set('legend');
  }

  protected help(): void {
    this.open.set(false);
    this.service.helpOpen.set(true);
  }

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (this.open() && !this.element.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
