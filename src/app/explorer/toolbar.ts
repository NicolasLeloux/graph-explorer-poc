import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal } from '@angular/core';
import {
  mdiArrowLeft,
  mdiArrowRight,
  mdiBackupRestore,
  mdiCheck,
  mdiChevronRight,
  mdiCodeBraces,
  mdiDotsHorizontal,
  mdiFitToScreenOutline,
  mdiImageOutline,
  mdiLasso,
  mdiMenu,
  mdiMinusCircleOutline,
  mdiPencilOutline,
  mdiRefresh,
  mdiSelectionDrag,
  mdiSwapHorizontal,
  mdiTrashCanOutline,
} from '@mdi/js';
import { textOn } from '../core/graph-schema';
import { Icon } from '../ui/icon';
import { CountItem, GraphExplorerService, LayoutName } from './graph-explorer.service';

type Menu = 'main' | 'more' | null;
type Sub = 'select' | 'layout' | null;

/** Barre d'outils en haut à gauche du graphe : menu, annuler, rétablir, requêtes, plus d'actions. */
@Component({
  selector: 'app-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.css',
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(document:keydown.escape)': 'close()',
  },
})
export class Toolbar {
  protected readonly service = inject(GraphExplorerService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly textOn = textOn;
  protected readonly icons = {
    menu: mdiMenu,
    undo: mdiArrowLeft,
    redo: mdiArrowRight,
    queries: mdiCodeBraces,
    more: mdiDotsHorizontal,
    chevron: mdiChevronRight,
    check: mdiCheck,
    reload: mdiBackupRestore,
    clear: mdiTrashCanOutline,
    image: mdiImageOutline,
    fit: mdiFitToScreenOutline,
    select: mdiSelectionDrag,
    invert: mdiSwapHorizontal,
    lasso: mdiLasso,
    removeFiltered: mdiMinusCircleOutline,
    refresh: mdiRefresh,
    settings: mdiPencilOutline,
  };
  protected readonly layouts: { value: LayoutName; label: string }[] = [
    { value: 'fcose', label: 'Organique (forces)' },
    { value: 'concentric', label: 'Concentrique' },
    { value: 'breadthfirst', label: 'Hiérarchique' },
    { value: 'circle', label: 'Cercle' },
    { value: 'grid', label: 'Grille' },
  ];

  protected readonly menu = signal<Menu>(null);
  protected readonly sub = signal<Sub>(null);
  protected readonly compact = typeof window !== 'undefined' && window.innerWidth < 700;

  protected readonly counts = computed<{ all: number; leaves: number; isolated: number; categories: CountItem[] }>(
    () => {
      this.service.revision();
      this.service.hiddenCategories();
      this.service.hiddenValues();
      return this.menu() === 'more'
        ? this.service.selectionCounts()
        : { all: 0, leaves: 0, isolated: 0, categories: [] };
    },
  );

  protected toggleMenu(menu: Menu): void {
    this.service.closeMenu();
    this.sub.set(null);
    this.menu.update((current) => (current === menu ? null : menu));
  }

  protected openSub(sub: Sub): void {
    this.sub.set(sub);
  }

  protected hoverSub(sub: Sub): void {
    if (!this.compact) this.sub.set(sub);
  }

  protected close(): void {
    this.menu.set(null);
    this.sub.set(null);
  }

  protected run(action: () => void): void {
    this.close();
    action();
  }

  protected selectCategory(key: string): void {
    this.run(() => this.service.selectCategory(key));
  }

  protected layout(name: LayoutName): void {
    this.run(() => this.service.runLayout(name));
  }

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (this.menu() && !this.element.nativeElement.contains(event.target as Node)) this.close();
  }
}
