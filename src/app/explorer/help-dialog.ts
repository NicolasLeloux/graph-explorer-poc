import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GraphExplorerService } from './graph-explorer.service';

/** Aide : gestes et raccourcis clavier. */
@Component({
  selector: 'app-help-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (service.helpOpen()) {
      <div class="scrim" (click)="close()"></div>
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <h2 id="help-title">Aide</h2>
        <dl>
          <div><dt>Clic</dt><dd>Sélectionner un nœud ou un lien et voir ses propriétés</dd></div>
          <div><dt>Clic droit, appui long</dt><dd>Menu du nœud : étendre, sélectionner, épingler, retirer</dd></div>
          <div><dt>Double-clic</dt><dd>Étendre tous les voisins du nœud</dd></div>
          <div><dt>Maj + clic</dt><dd>Ajouter à la sélection</dd></div>
          <div><dt>Maj + glisser</dt><dd>Sélection rectangulaire</dd></div>
          <div><dt>Plus d'actions › Lasso</dt><dd>Entourer des nœuds à main levée</dd></div>
          <div><dt>Ctrl + Z, Ctrl + Maj + Z</dt><dd>Annuler, rétablir</dd></div>
          <div><dt>Ctrl + A</dt><dd>Sélectionner tous les nœuds</dd></div>
          <div><dt>Suppr</dt><dd>Retirer la sélection de la visualisation</dd></div>
          <div><dt>Échap</dt><dd>Fermer un menu, quitter le lasso, vider la sélection</dd></div>
        </dl>
        <p>
          Les requêtes, la chronologie et l'ouverture dans une autre visualisation sont des fonctions de Linkurious qui
          ne font pas partie du POC : leurs boutons sont grisés.
        </p>
        <footer>
          <button type="button" class="btn" (click)="close()">Fermer</button>
        </footer>
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .scrim {
      position: absolute;
      inset: 0;
      z-index: 40;
      background: rgba(31, 35, 40, 0.32);
    }
    .dialog {
      position: absolute;
      top: 50%;
      left: 50%;
      z-index: 41;
      width: min(520px, calc(100% - 24px));
      max-height: calc(100% - 24px);
      overflow-y: auto;
      padding: 18px 20px 14px;
      transform: translate(-50%, -50%);
      background: var(--paper);
      border-radius: 6px;
      box-shadow: var(--shadow-pop);
    }
    h2 {
      margin: 0 0 10px;
      font-size: 17px;
      font-weight: 600;
    }
    dl {
      margin: 0;
    }
    dl > div {
      display: grid;
      grid-template-columns: 42% 1fr;
      gap: 12px;
      padding: 7px 0;
      border-bottom: 1px solid #eef1f4;
      font-size: 13.5px;
    }
    dt {
      font-weight: 500;
    }
    dd {
      margin: 0;
      color: var(--ink-2);
    }
    p {
      margin: 12px 0 0;
      font-size: 13px;
      color: var(--muted);
    }
    footer {
      display: flex;
      justify-content: flex-end;
      margin-top: 12px;
    }
    .btn {
      height: 36px;
      padding: 0 16px;
      border: 0;
      border-radius: 4px;
      background: var(--accent);
      color: #fff;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    }
  `,
  host: { '(document:keydown.escape)': 'close()' },
})
export class HelpDialog {
  protected readonly service = inject(GraphExplorerService);

  protected close(): void {
    this.service.helpOpen.set(false);
  }
}
