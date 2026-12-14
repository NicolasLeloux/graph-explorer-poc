# Explorateur de graphe : POC Cytoscape.js et Angular

Ce prototype montre qu'une solution maison, basée sur [Cytoscape.js](https://js.cytoscape.org/) (licence MIT), peut remplacer Linkurious dans une application Angular. L'interface reprend les repères de Linkurious : nœuds coupés en deux couleurs, menu du clic droit, barre d'outils, panneau des filtres, actions rapides.

**Démo en ligne : https://nicolasleloux.github.io/graph-explorer-poc/**

> Toutes les données sont fictives : les noms sont inventés, et les numéros d'entreprise et de matricule ont volontairement une clé de contrôle fausse. Le backend est simulé dans le navigateur.

## Ce que montre la démo

| Linkurious | Dans le POC |
| --- | --- |
| Nœud employeur coupé en deux : matricule ONSS à gauche, statut BCE à droite | Même règle. Moitié gauche : actif, plus actif ou catégorisé B. Moitié droite : active, plus active (autre raison) ou faillite. Icône blanche, noire sur fond clair. |
| Anneau rouge autour de la sélection, pastille grise du nombre de voisins non affichés | Identique. La pastille est en bas à gauche du nœud. |
| Clic droit : *Expand ›*, *Select ›*, *Queries ›*, *Pin*, *Remove from visualization*, *Open selection in ›* | Mêmes entrées, en français. *Étendre ›* liste les catégories de voisins cachés et *Plus d'options…*. Sur mobile, l'appui long ouvre le même menu. |
| Barre d'outils ≡ ← → {} … et menu *More actions* | Identique : sélection (tous, feuilles, isolés, par catégorie), inverser la sélection, lasso, retirer les éléments filtrés, réorganiser, paramètres de disposition. Annuler et rétablir fonctionnent aussi au clavier. |
| Panneau *Filters* (Nodes / Edges) | Identique : un interrupteur et un bouton de sélection par catégorie et par type de lien, plus un filtre par valeur de statut. |
| Bouton fusée des actions rapides | Recherche, découverte du modèle de données (légende) et aide. Les requêtes sont grisées. |
| Épaisseur du trait | Plusieurs liens de même type entre deux nœuds forment un seul trait, d'autant plus épais qu'ils sont nombreux. Un clic sur le trait affiche le détail de chaque lien. |
| Propriétés du nœud | Panneau de droite : propriétés par catégorie, voisins dans la base (affichés / total) et bouton *Étendre* par catégorie. |

Les requêtes, la chronologie, les commentaires et *Ouvrir la sélection dans* ne font pas partie du POC : leurs boutons sont présents mais grisés.

## Données d'exemple

La base simulée contient 2 490 nœuds et 6 441 liens, dans les catégories de Linkurious : `Enterprise`, `NssoEmployer`, `EnterpriseIdentifier`, `EstablishmentUnit`, `Person`, `DuplicatePersonGroup` et `Street`.

| Relation | Sens | Couleur |
| --- | --- | --- |
| Mandataire | Personne → entreprise | Bleu, avec flèche ; pointillé si le mandat est terminé |
| Occupation (DmfA) | Travailleur → employeur, un lien par trimestre déclaré | Vert olive, avec flèche |
| Adresse | Entreprise ou personne ↔ rue | Brun |
| Unité d'établissement | Entreprise ↔ unité | Violet |
| Identifiant | Entreprise ↔ n° de TVA | Gris bleu |
| Doublon potentiel | Personne ↔ groupe de doublons | Olive clair |

**OMNIFLEX INTERIM SA** est une agence d'intérim avec 2 408 voisins (5 855 liens). Elle sert à tester le comportement avec un nœud à plusieurs milliers de liens.

## Scénario de démo

1. Le graphe s'ouvre sur **NOVABOUW SRL** : matricule catégorisé B (moitié gauche rouge), entreprise active (moitié droite bleue), et ses 14 voisins.
2. Clic droit sur **DELVAUX Marc**, puis *Étendre › Enterprise* : ses quatre autres sociétés apparaissent. On y retrouve les cas de la note de style : faillite avec matricule actif, faillite avec matricule catégorisé B, matricule plus actif.
3. Les mêmes travailleurs passent d'une société à l'autre : les traits épais comptent les trimestres déclarés. Un clic sur un trait en donne le détail.
4. Clic droit sur DELVAUX Marc, puis *Étendre › DuplicatePersonGroup*. Étendre le groupe de doublons : **DELVEAUX Marc**, une seconde fiche de la même personne, est administrateur de **ZÉNITH BOUW**.
5. Clic droit sur **RUE DES BATELIERS**, puis *Étendre › Tous les voisins* : 11 sociétés sont domiciliées à cette adresse, dont **ALTO TRADING** (icône noire).
6. Dans le panneau *Filtres*, désactiver la valeur *Matricule catégorisé B* : les employeurs concernés disparaissent du graphe.
7. Rechercher « omniflex », puis double-cliquer sur OMNIFLEX INTERIM SA. Le POC demande combien de voisins afficher. Choisir *Tous* : les 2 406 voisins s'affichent en disque autour du nœud en moins de deux secondes.

## Nœuds à milliers de liens

- Au-delà de 150 voisins cachés, *Étendre* ouvre une boîte de choix : catégories, relations et nombre de voisins (100, 500 ou tous).
- Au-delà de 120 nouveaux nœuds, ils sont posés en disque autour du nœud étendu, sans calcul de forces. Le nœud et son disque s'écartent du reste du graphe.
- Les traits d'un nœud qui en a plus de 150 deviennent fins et transparents. Sans cela, ils formeraient une tache pleine autour du nœud.
- *Réorganiser* dispose le reste du graphe par forces, puis replace les disques : 0,3 seconde au lieu de 11 pour 2 400 nœuds.

## Architecture

```
src/app/
  core/
    graph.models.ts        Contrat d'échange (nœuds, catégories, liens, propriétés)
    graph-api.ts           Interface GraphApi : search, getNodes, expand
    http-graph-api.ts      Implémentation REST pour le futur backend
    mock/                  Backend simulé et données fictives
    graph-schema.ts        Catégories, statuts, couleurs, icônes et champs (fichier à adapter)
    formatters.ts          Dates et nombres
  explorer/
    graph-explorer.service.ts   État (signaux Angular), pilotage de Cytoscape, historique, filtres
    graph-style.ts              Feuille de style Cytoscape, icônes, pastilles, règles d'épaisseur
    graph-canvas.ts             Conteneur Cytoscape
    context-menu.*              Menu du clic droit et de l'appui long
    toolbar.*                   Barre ≡ ← → {} … et menu « Plus d'actions »
    side-rail.ts, side-panel.*  Barre d'icônes de gauche : filtres, style, légende
    details-panel.*             Panneau des propriétés
    expand-dialog.*             Choix des voisins à afficher pour les gros volumes
    quick-actions.ts            Bouton fusée
    lasso-overlay.ts            Sélection au lasso
    search-box.*                Recherche
  ui/
    icon.ts, node-glyph.ts      Icône Material Design, pastille d'un nœud en HTML
```

Les composants sont *standalone* et la détection de changements fonctionne sans zone.js : l'instance Cytoscape vit dans un service et les composants lisent son état via des signaux.

## Contrat d'API proposé

| Appel | Rôle |
| --- | --- |
| `GET /api/graph/search?q=delvaux&limit=8` | Recherche plein texte |
| `POST /api/graph/nodes` `{ "ids": [...], "visibleNodeIds": [...] }` | Charge des nœuds et leurs liens vers les nœuds déjà affichés |
| `POST /api/graph/expand` `{ "nodeIds": ["C17"], "visibleNodeIds": [...], "nodeCategories": ["Person"], "edgeTypes": ["OCCUPATION"], "limit": 500 }` | Voisins de nœuds, éventuellement filtrés par catégorie ou par relation, et limités en nombre |

Format de réponse de `nodes` et `expand` (exemple abrégé) :

```json
{
  "nodes": [
    {
      "id": "C04",
      "categories": ["Enterprise", "NssoEmployer"],
      "properties": {
        "name": "NOVABOUW SRL",
        "enterpriseNumber": "0716.167.629",
        "bceStatus": "ACTIVE",
        "nssoNumber": "1179324-51",
        "nssoStatus": "CATEGORY_B"
      },
      "stats": {
        "degree": 14,
        "degreeByEdgeType": { "ADRESSE": 1, "IDENTIFIANT": 1, "MANDATAIRE": 1, "OCCUPATION": 10, "UNITE": 1 },
        "degreeByCategory": { "EnterpriseIdentifier": 1, "EstablishmentUnit": 1, "Person": 11, "Street": 1 }
      }
    }
  ],
  "edges": [
    {
      "id": "L00076",
      "type": "OCCUPATION",
      "source": "P101",
      "target": "C04",
      "properties": { "quarter": "2023-T3", "workerClass": "Ouvrier", "days": 59 }
    }
  ]
}
```

Trois points comptent pour l'exploration :

- un nœud peut avoir plusieurs catégories, comme dans Linkurious. La couleur et l'icône en dépendent ;
- le backend renvoie aussi les liens entre les nouveaux nœuds et ceux déjà affichés (`visibleNodeIds`), pour que le graphe reste complet ;
- `stats` donne le nombre total de voisins, par relation et par catégorie. C'est ce qui permet d'afficher les pastilles et les compteurs du menu *Étendre*.

## Brancher le vrai backend

Dans `src/app/app.config.ts`, remplacer `MockGraphApi` par `HttpGraphApi` et renseigner `GRAPH_API_URL`. Si le JSON du backend a une autre forme, il suffit d'ajouter la conversion dans `HttpGraphApi`.

## Adapter le styling

- `src/app/core/graph-schema.ts` : pour chaque catégorie, son libellé, son icône, sa couleur, la moitié du nœud qu'elle colore et les couleurs de ses statuts ; pour chaque relation, sa couleur et son sens.
- `src/app/explorer/graph-style.ts` : tailles des nœuds, position de la pastille, règles d'épaisseur des liens, feuille de style Cytoscape.

## Lancer en local

```bash
npm ci
npm start
```

Puis ouvrir http://localhost:4200. Dans la console du navigateur, `window.cy` donne accès à l'instance Cytoscape et `window.explorer` au service.

## Déploiement

Chaque push sur `main` lance le workflow `.github/workflows/deploy.yml`, qui construit l'application et la publie sur GitHub Pages.

## Bibliothèques

| Bibliothèque | Rôle | Licence |
| --- | --- | --- |
| Angular 22 | Framework | MIT |
| Cytoscape.js 3.35 | Rendu et interactions du graphe | MIT |
| cytoscape-fcose | Disposition organique | MIT |
| @mdi/js | Icônes Material Design | Apache 2.0 |
| Roboto | Police de l'interface, comme Linkurious | SIL OFL |
