import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
} from '@angular/core';
import {
  mdiArrowCollapseAll,
  mdiArrowExpandAll,
  mdiBackupRestore,
  mdiCrosshairsGps,
  mdiEyeOffOutline,
  mdiFitToScreenOutline,
  mdiFormatListBulleted,
  mdiImageOutline,
  mdiInformationOutline,
  mdiPin,
  mdiPinOff,
  mdiSelectGroup,
  mdiTarget,
  mdiTrashCanOutline,
  mdiVectorPolyline,
} from '@mdi/js';
import { Icon } from '../ui/icon';
import { GraphExplorerService } from './graph-explorer.service';

/** Menu du clic droit (ou de l'appui long) sur un nœud, un lien ou le fond. */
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

  protected readonly icons = {
    expand: mdiArrowExpandAll,
    details: mdiInformationOutline,
    center: mdiCrosshairsGps,
    isolate: mdiTarget,
    collapse: mdiArrowCollapseAll,
    pin: mdiPin,
    unpin: mdiPinOff,
    hide: mdiEyeOffOutline,
    list: mdiFormatListBulleted,
    group: mdiSelectGroup,
    layout: mdiVectorPolyline,
    fit: mdiFitToScreenOutline,
    image: mdiImageOutline,
    reload: mdiBackupRestore,
    clear: mdiTrashCanOutline,
  };

  protected readonly nodeMenu = computed(() => {
    const menu = this.service.menu();
    this.service.revision();
    if (menu?.target.kind !== 'node') return null;
    const id = menu.target.id;
    const ref = this.service.nodeRef(id);
    if (!ref) return null;
    const relations = this.service.relationsOf(id);
    return {
      id,
      ref,
      hidden: this.service.hiddenCount(id),
      relations: relations.length > 1 ? relations : [],
      pinned: this.service.isPinned(id),
    };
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
    // Positionne le menu au point du clic, sans jamais dépasser de la zone du graphe.
    afterRenderEffect(() => {
      const menu = this.service.menu();
      this.nodeMenu();
      this.edgeMenu();
      const box = this.element.nativeElement.querySelector<HTMLElement>('.menu');
      const stage = this.element.nativeElement.parentElement;
      if (!menu || !box || !stage) return;
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      let left = menu.x + 6;
      let top = menu.y + 6;
      if (left + w > stage.clientWidth - 8) left = Math.max(8, menu.x - w - 6);
      if (top + h > stage.clientHeight - 8) top = Math.max(8, stage.clientHeight - h - 8);
      box.style.left = `${left}px`;
      box.style.top = `${top}px`;
      box.style.visibility = 'visible';
      box.focus({ preventScroll: true });
    });
  }

  protected showNode(id: string): void {
    this.service.select({ kind: 'node', id });
  }

  protected centerNode(id: string): void {
    this.service.closeMenu();
    this.service.focusNode(id);
  }

  protected showEdge(id: string): void {
    this.service.select({ kind: 'edge', id });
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

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (!this.service.menu()) return;
    const box = this.element.nativeElement.querySelector('.menu');
    if (box && !box.contains(event.target as Node)) this.service.closeMenu();
  }
}
