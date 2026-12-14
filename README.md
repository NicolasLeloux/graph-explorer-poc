# Explorateur de graphe : POC Cytoscape.js et Angular

Ce prototype montre qu'une solution maison, basée sur [Cytoscape.js](https://js.cytoscape.org/) (licence MIT), peut remplacer Linkurious dans une application Angular.

**Démo en ligne : https://nicolasleloux.github.io/graph-explorer-poc/**

> Toutes les données sont fictives : les noms sont inventés, et les numéros d'entreprise et IBAN ont volontairement une clé de contrôle fausse. Le backend est simulé dans le navigateur.

## Ce que montre la démo

| Besoin | Dans le POC |
| --- | --- |
| Exploration | Recherche par nom, n° d'entreprise, IBAN ou téléphone. Clic droit sur un nœud pour étendre tous ses voisins ou un seul type de relation. Double-clic pour tout étendre. Isoler, replier, masquer ou épingler un nœud. Sur mobile, l'appui long ouvre le même menu. |
| Styling | Couleur selon la situation, le type ou le score de risque. Icône selon le type de nœud. Taille selon le nombre de connexions ou le risque. Épaisseur du trait selon le nombre de liens entre deux nœuds, ou selon le montant des virements. Pointillés pour les relations terminées. Une pastille « +N » indique les voisins pas encore affichés. |
| Métadonnées | Un clic sur un nœud affiche ses propriétés (selon son type), ses relations (affichées / total) et ses voisins. Un clic sur un lien regroupé affiche le détail de chaque lien (dates, montants, etc.). |
| Divers | Cinq dispositions (organique fCoSE, concentrique, hiérarchique, cercle, grille), filtres par type, légende et export PNG. |

## Scénario de démo

1. Le graphe s'ouvre sur **Novabouw SRL**, une société signalée, et ses voisins directs.
2. Clic droit sur **Marc Delvaux**, puis *Étendre tous les voisins* : ses sociétés précédentes apparaissent. Elles sont toutes en faillite et partagent le même dépôt, le même téléphone et les mêmes travailleurs.
3. Double-clic sur le compte **BE00 0631 0000 4401** pour faire apparaître les flux financiers. Le trait le plus épais représente 14 virements vers le sous-traitant ; un clic dessus en affiche le détail.
4. Dans l'onglet *Style*, choisir *Épaisseur : Montant* puis *Couleur : Risque*.
5. Clic droit sur **Rue des Bateliers 24**, puis *Étendre tous les voisins* : les 11 sociétés domiciliées à cette adresse s'affichent.
6. Rechercher « Orion » : la holding apparaît. En l'étendant, on trouve son compte au Luxembourg, alimenté par MD Services.

## Architecture

```
src/app/
  core/
    graph.models.ts        Contrat d'échange (nœuds, liens, propriétés)
    graph-api.ts           Interface GraphApi : search, getNodes, expand
    http-graph-api.ts      Implémentation REST pour le futur backend
    mock/                  Backend simulé et données fictives
    graph-schema.ts        Libellés, icônes, couleurs et champs par type (fichier à adapter)
    formatters.ts          Dates, montants, nombres
  explorer/
    graph-explorer.service.ts   État (signaux Angular) et pilotage de Cytoscape
    graph-style.ts              Feuille de style Cytoscape, icônes, pastilles, règles d'épaisseur
    graph-canvas.ts             Conteneur Cytoscape
    context-menu.*              Menu du clic droit et de l'appui long
    details-panel.*             Panneau des métadonnées
    control-panel.*             Légende, style et filtres
    search-box.*                Recherche
```

Les composants sont *standalone* et la détection de changements fonctionne sans zone.js : l'instance Cytoscape vit dans un service et les composants lisent son état via des signaux.

## Contrat d'API proposé

| Appel | Rôle |
| --- | --- |
| `GET /api/graph/search?q=delvaux&limit=8` | Recherche plein texte |
| `POST /api/graph/nodes` `{ "ids": [...], "visibleNodeIds": [...] }` | Charge des nœuds et leurs liens vers les nœuds déjà affichés |
| `POST /api/graph/expand` `{ "nodeIds": ["P01"], "visibleNodeIds": [...], "edgeTypes": ["DIRIGE"], "limit": 60 }` | Voisins d'un nœud, éventuellement filtrés par type de relation |

Format de réponse de `nodes` et `expand` (exemple abrégé) :

```json
{
  "nodes": [
    {
      "id": "C04",
      "type": "ENTREPRISE",
      "properties": { "name": "Novabouw SRL", "situation": "SIGNALE", "riskScore": 93 },
      "stats": {
        "degree": 15,
        "degreeByEdgeType": { "DIRIGE": 1, "EMPLOIE": 10, "SIEGE": 2, "TITULAIRE": 1, "UTILISE": 1 }
      }
    }
  ],
  "edges": [
    {
      "id": "L0042",
      "type": "VIREMENT",
      "source": "B01",
      "target": "B06",
      "properties": { "date": "2024-03-18", "amount": 23450, "reference": "Sous-traitance chantier 3" }
    }
  ]
}
```

Deux points comptent pour l'exploration :

- le backend renvoie aussi les liens entre les nouveaux nœuds et ceux déjà affichés (`visibleNodeIds`), pour que le graphe reste complet ;
- `stats.degree` et `stats.degreeByEdgeType` donnent le nombre total de voisins. C'est ce qui permet d'afficher les pastilles « +N » et les compteurs du menu.

Plusieurs liens de même type entre deux nœuds (plusieurs virements, plusieurs contrats) sont regroupés côté front en un seul trait, dont l'épaisseur dépend du nombre de liens.

## Brancher le vrai backend

Dans `src/app/app.config.ts`, remplacer `MockGraphApi` par `HttpGraphApi` et renseigner `GRAPH_API_URL`. Si le JSON du backend a une autre forme, il suffit d'ajouter la conversion dans `HttpGraphApi`.

## Adapter le styling

- `src/app/core/graph-schema.ts` : couleurs des situations, et pour chaque type de nœud ou de lien son libellé, son icône, sa couleur et les champs affichés dans le panneau.
- `src/app/explorer/graph-style.ts` : tailles des nœuds, règles d'épaisseur des liens, feuille de style Cytoscape.

## Lancer en local

```bash
npm ci
npm start
```

Puis ouvrir http://localhost:4200. Dans la console du navigateur, `window.cy` donne accès à l'instance Cytoscape.

## Déploiement

Chaque push sur `main` lance le workflow `.github/workflows/deploy.yml`, qui construit l'application et la publie sur GitHub Pages.

## Bibliothèques

| Bibliothèque | Rôle | Licence |
| --- | --- | --- |
| Angular 22 | Framework | MIT |
| Cytoscape.js 3.35 | Rendu et interactions du graphe | MIT |
| cytoscape-fcose | Disposition organique | MIT |
| @mdi/js | Icônes Material Design | Apache 2.0 |
| Atkinson Hyperlegible Next | Police très lisible pour les identifiants | SIL OFL |
