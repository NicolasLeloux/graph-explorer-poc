import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { mdiClose, mdiMagnify } from '@mdi/js';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { categoryDef, nodeColors, primaryCategory } from '../core/graph-schema';
import { SearchHit } from '../core/graph.models';
import { Icon } from '../ui/icon';
import { NodeGlyph } from '../ui/node-glyph';
import { GraphExplorerService } from './graph-explorer.service';

interface SearchState {
  query: string;
  loading: boolean;
  hits: SearchHit[];
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Découpe le libellé pour surligner la partie qui correspond à la recherche. */
function highlight(label: string, query: string): { text: string; mark: boolean }[] {
  const q = fold(query.trim());
  const folded = fold(label.normalize('NFC'));
  const index = q ? folded.indexOf(q) : -1;
  if (index < 0 || folded.length !== label.length) return [{ text: label, mark: false }];
  return [
    { text: label.slice(0, index), mark: false },
    { text: label.slice(index, index + q.length), mark: true },
    { text: label.slice(index + q.length), mark: false },
  ].filter((part) => part.text);
}

/** Recherche d'une entité pour l'ajouter au graphe (point d'entrée de l'exploration). */
@Component({
  selector: 'app-search-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, NodeGlyph],
  templateUrl: './search-box.html',
  styleUrl: './search-box.css',
})
export class SearchBox {
  private readonly service = inject(GraphExplorerService);
  protected readonly icons = { search: mdiMagnify, clear: mdiClose };

  protected readonly placeholder =
    typeof matchMedia === 'function' && matchMedia('(max-width: 520px)').matches
      ? 'Nom, n° d’entreprise, rue…'
      : 'Rechercher une entreprise, une personne, une rue…';
  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  private readonly state = toSignal(
    toObservable(this.query).pipe(
      map((q) => q.trim()),
      debounceTime(180),
      distinctUntilChanged(),
      switchMap((q) =>
        q.length < 2
          ? of<SearchState>({ query: q, loading: false, hits: [] })
          : this.service.search(q).pipe(
              map((hits) => ({ query: q, loading: false, hits })),
              catchError(() => of<SearchState>({ query: q, loading: false, hits: [] })),
              startWith<SearchState>({ query: q, loading: true, hits: [] }),
            ),
      ),
    ),
    { initialValue: { query: '', loading: false, hits: [] } as SearchState },
  );

  protected readonly results = computed(() => {
    this.service.revision();
    const { query, hits } = this.state();
    return hits.map((hit) => {
      const def = categoryDef(primaryCategory(hit.categories));
      return {
        hit,
        parts: highlight(hit.label, query),
        typeLabel: hit.categories.map((c) => categoryDef(c).label).join(' + '),
        icon: def.icon,
        colors: nodeColors(hit.categories, hit.properties ?? {}),
        shown: this.service.hasNode(hit.id),
      };
    });
  });
  protected readonly loading = computed(() => this.state().loading);
  protected readonly showPanel = computed(
    () =>
      this.open() &&
      this.query().trim().length >= 2 &&
      (this.loading() || this.state().query.length >= 2),
  );

  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  constructor() {
    // Les actions rapides (fusée) peuvent demander le focus du champ.
    let seen = untracked(() => this.service.searchFocus());
    effect(() => {
      const request = this.service.searchFocus();
      if (request === seen) return;
      seen = request;
      const input = this.input().nativeElement;
      input.focus();
      input.select();
    });
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(0);
    this.open.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.open.set(true);
      this.active.update((i) => (i + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.active.update((i) => (i - 1 + count) % count);
    } else if (event.key === 'Enter') {
      const item = this.results()[this.active()];
      if (item) this.pick(item.hit);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  protected pick(hit: SearchHit): void {
    this.open.set(false);
    void this.service.addFromSearch(hit);
  }

  protected clear(input: HTMLInputElement): void {
    this.query.set('');
    input.value = '';
    input.focus();
  }
}
