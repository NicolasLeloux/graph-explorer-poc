import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import {
  mdiArrowExpandAll,
  mdiArrowTopRight,
  mdiBackupRestore,
  mdiChevronLeft,
  mdiChevronRight,
  mdiCodeBraces,
  mdiCrosshairsGps,
  mdiFitToScreenOutline,
  mdiFormatListBulleted,
  mdiImageOutline,
  mdiMinusCircleOutline,
  mdiPinOffOutline,
  mdiPinOutline,
  mdiSelectAll,
  mdiSelectionDrag,
  mdiSelectGroup,
  mdiTarget,
  mdiTrashCanOutline,
  mdiVectorPolyline,
} from '@mdi/js';
import { textOn } from '../core/graph-schema';
import { Icon } from '../ui/icon';
import { GraphExplorerService, NodeMenuModel } from './graph-explorer.service';

type Sub = 'expand' | 'select' | null;

/** Menu du clic droit (ou de l'appui long), avec les mêmes entrées que Linkurious. */
@Component({
  selector: 'app-context-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './context-menu.html',
  styleUrl: './context-menu.css',
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(document:keydown.escape)': 'service.closeMenu()',
  },
})
export class ContextMenu {
  protected readonly service = inject(GraphExplorerService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly textOn = textOn;

  protected readonly icons = {
    expand: mdiArrowExpandAll,
    select: mdiSelectionDrag,
    queries: mdiCodeBraces,
    pin: mdiPinOutline,
    unpin: mdiPinOffOutline,
    remove: mdiMinusCircleOutline,
    open: mdiArrowTopRight,
    chevron: mdiChevronRight,
    back: mdiChevronLeft,
    center: mdiCrosshairsGps,
    isolate: mdiTarget,
    list: mdiFormatListBulleted,
    group: mdiSelectGroup,
    selectAll: mdiSelectAll,
    layout: mdiVectorPolyline,
    fit: mdiFitToScreenOutline,
    image: mdiImageOutline,
    reload: mdiBackupRestore,
    clear: mdiTrashCanOutline,
  };

  /** Sous-menu ouvert (à droite du menu, ou à sa place sur petit écran). */
  protected readonly sub = signal<Sub>(null);
  protected readonly subTop = signal(0);
  protected readonly compact = typeof window !== 'undefined' && window.innerWidth < 600;

  protected readonly nodeMenu = computed(() => {
    const menu = this.service.menu();
    this.service.revision();
    this.service.selectedIds();
    return menu?.target.kind === 'node' ? this.service.nodeMenuModel(menu.target.id) : null;
  });

  protected readonly edgeMenu = computed(() => {
    const menu = this.service.menu();
    this.service.revision();
    if (menu?.target.kind !== 'edge') return null;
    const details = this.service.edgeDetails(menu.target.id);
    return details ? { details, grouped: this.service.options().groupEdges } : null;
  });

  protected readonly canvasMenu = computed(() => this.service.menu()?.target.kind === 'canvas');

  constructor() {
    effect(() => {
      this.service.menu();
      this.sub.set(null);
    });
    // Positionne le menu au point du clic, et le sous-menu à sa droite (ou à sa gauche faute de place).
    afterRenderEffect(() => {
      const menu = this.service.menu();
      const sub = this.sub();
      this.nodeMenu();
      this.edgeMenu();
      const host = this.element.nativeElement;
      const root = host.querySelector<HTMLElement>('.lk-menu.root');
      const panel = host.querySelector<HTMLElement>('.lk-menu.sub');
      const stage = host.parentElement;
      if (!menu || !stage) return;
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      // Place un panneau au point du clic, en restant dans la zone du graphe.
      const placeAtPoint = (el: HTMLElement) => {
        let left = menu.x + 4;
        let top = menu.y + 4;
        if (left + el.offsetWidth > W - 8) left = Math.max(8, menu.x - el.offsetWidth - 4);
        if (top + el.offsetHeight > H - 8) top = Math.max(8, H - el.offsetHeight - 8);
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.visibility = 'visible';
        return { left, top };
      };
      if (!root) {
        // Petit écran : le sous-menu remplace le menu, au même endroit.
        if (panel) placeAtPoint(panel);
        return;
      }
      const { left, top } = placeAtPoint(root);
      if (panel) {
        let subLeft = left + root.offsetWidth + 2;
        if (subLeft + panel.offsetWidth > W - 8) subLeft = Math.max(8, left - panel.offsetWidth - 2);
        let subTop = top + this.subTop() - 6;
        if (subTop + panel.offsetHeight > H - 8) subTop = Math.max(8, H - panel.offsetHeight - 8);
        panel.style.left = `${subLeft}px`;
        panel.style.top = `${subTop}px`;
        panel.style.visibility = 'visible';
      }
      if (!sub) root.focus({ preventScroll: true });
    });
  }

  protected openSub(sub: Sub, event?: Event): void {
    if (event?.currentTarget instanceof HTMLElement) this.subTop.set(event.currentTarget.offsetTop);
    this.sub.set(sub);
  }

  protected hoverSub(sub: Sub, event: Event): void {
    if (!this.compact) this.openSub(sub, event);
  }

  protected toggleSub(sub: Sub, event: Event): void {
    if (this.sub() === sub && !this.compact) return;
    this.openSub(sub, event);
  }

  protected expandAll(m: NodeMenuModel): void {
    void this.service.expand(m.targets);
  }

  protected expandCategory(m: NodeMenuModel, category: string): void {
    void this.service.expand(m.targets, { categories: [category] });
  }

  protected moreOptions(m: NodeMenuModel): void {
    this.service.openExpandDialog(m.targets);
  }

  protected selectNeighbors(id: string, category?: string): void {
    this.service.selectNeighbors(id, category);
  }

  protected pin(m: NodeMenuModel): void {
    this.service.togglePin(m.targets, !m.pinned);
  }

  protected remove(m: NodeMenuModel): void {
    this.service.removeFromView(m.targets);
  }

  protected center(id: string): void {
    this.service.closeMenu();
    this.service.focusNode(id, false);
  }

  protected isolate(m: NodeMenuModel): void {
    this.service.isolate(m.targets);
  }

  protected showEdge(id: string): void {
    this.service.select([id]);
  }

  protected selectEnds(sourceId: string, targetId: string): void {
    this.service.select([sourceId, targetId]);
  }

  protected centerEdge(id: string): void {
    this.service.closeMenu();
    this.service.focusEdge(id);
  }

  protected toggleGrouping(grouped: boolean): void {
    this.service.closeMenu();
    this.service.updateOptions({ groupEdges: !grouped });
  }

  protected fit(): void {
    this.service.closeMenu();
    this.service.fitTo();
  }

  protected selectAll(): void {
    this.service.selectAllNodes();
  }

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (!this.service.menu()) return;
    const inside = [...this.element.nativeElement.querySelectorAll('.lk-menu')].some((m) =>
      m.contains(event.target as Node),
    );
    if (!inside) this.service.closeMenu();
  }
}
