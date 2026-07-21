# 🌋 Aether Island (prototype Godot — archivé)

> **Ce prototype n'est plus la version active du jeu.** Le projet a migré
> vers une stack web (Node/TypeScript + Phaser), voir le README à la racine
> du dépôt. Ce dossier est conservé pour référence et parce que toute la
> logique de jeu y a été validée avant portage.

Réplique de **Clash of Clans** développée avec **Godot 4.7**. Les villages
sont bâtis sur une **île volante et volcanique**. Ce dépôt contient la
**base** du jeu.

## Contenu de cette base

| Domaine | Description |
|---------|-------------|
| **Comptes** | Inscription (register) et connexion (login) en local. Mots de passe hachés en SHA-256 salé, jamais stockés en clair. |
| **Village** | Grille de placement en **vue isométrique** (façon Clash of Clans) avec un **Hôtel de Ville (HDV) de niveau 1** au centre. |
| **Défenses** | Canon, Tour d'archers et Murs, avec points de vie et DPS. |
| **Économie** | **Or** et **Élixir** : collecteurs produisant en continu, réserves (capacité de stockage), récolte et dépenses lors des constructions. |
| **Ouvriers** | Chaque chantier occupe un ouvrier le temps de la construction. Le village démarre avec **2 ouvriers** et peut en employer jusqu'à **6** (coût croissant en or). Les murs se posent instantanément, sans ouvrier. |
| **Améliorations** | Chaque bâtiment peut monter de niveau (coût, temps, statistiques propres à chaque palier). Il reste fonctionnel à son niveau actuel pendant toute la durée de l'amélioration. |
| **Panneau admin** | Le compte **`matt0k`** est administrateur par défaut. Il peut créer, modifier et supprimer des bâtiments (statistiques, image/asset choisie sur le disque, niveaux d'amélioration) depuis un panneau dédié — les créations apparaissent immédiatement dans le jeu. |

## Structure du projet

```
project.godot              Configuration (autoloads, scène principale)
icon.svg                   Icône du jeu
scenes/
  Main.tscn                Scène de départ (aiguillage auth / village)
scripts/
  Main.gd                  Bascule entre écran de connexion et village
  autoload/
    GameData.gd            Catalogue des bâtiments + grille (constantes)
    AuthManager.gd         Inscription / connexion (comptes locaux)
    SaveManager.gd         Sauvegarde du village par compte
  model/
    Village.gd             Modèle : ressources, bâtiments, production, niveaux
  ui/
    AuthScreen.gd          Écran d'inscription / connexion
    VillageScreen.gd       Barre de ressources + panneau de construction
    VillageGrid.gd         Plateau isométrique : rendu et interactions
    AdminPanel.gd          Panneau admin : CRUD des bâtiments et niveaux
```

## Lancer le jeu

1. Ouvrir le dossier du projet avec l'éditeur **Godot 4.7**.
2. Lancer la scène principale (`F5`).

Les données sont enregistrées dans le dossier `user://` de Godot :
- `accounts.json` — les comptes créés ;
- `village_<utilisateur>.json` — le village de chaque joueur ;
- `custom_buildings.json` — les bâtiments créés/modifiés depuis le panneau admin ;
- `assets/buildings/` — les images choisies par l'admin pour ses bâtiments.

## Comment jouer

1. **Créer un compte** puis se connecter.
2. Le village démarre avec un **HDV**, **500 Or** et **500 Élixir**.
3. Dans le panneau **Construction**, choisir un bâtiment puis cliquer une
   case libre de l'île. Clic droit pour annuler.
4. Les **collecteurs** (mine d'or, collecteur d'élixir) se remplissent avec
   le temps : cliquer dessus (ou **Tout récolter**) pour encaisser les
   ressources, dans la limite de la **capacité de stockage**.
5. Construire des **réserves** pour augmenter la capacité, et des
   **défenses** pour protéger le village.
6. Chaque construction (sauf les murs) occupe un **ouvrier** pendant sa
   durée de chantier. Avec 2 ouvriers, 2 chantiers peuvent avancer en même
   temps ; au-delà, il faut attendre qu'un ouvrier se libère ou en employer
   un nouveau (jusqu'à 6) depuis le panneau **Construction**.
7. Cliquer un bâtiment déjà construit affiche ses infos dans le panneau
   **Bâtiment sélectionné**, avec un bouton **Améliorer** s'il a un niveau
   supérieur défini (coût et temps affichés). L'amélioration occupe aussi
   un ouvrier, mais le bâtiment continue de fonctionner à son niveau actuel
   pendant tout le chantier.

## Panneau admin

Le compte `matt0k` (n'importe quelle casse à l'inscription, la clé est
toujours en minuscules) est **administrateur par défaut**, y compris s'il a
été créé avant l'ajout de cette fonctionnalité. Une fois connecté, un
bouton **🛠 Admin** apparaît dans la barre du haut et ouvre un panneau pour :

- **Créer** un nouveau bâtiment : nom, catégorie, quantité maximale, coût,
  production, capacité de stockage, PV, DPS, portée, temps de chantier,
  icône/couleur de secours, et une **image choisie sur le disque** (copiée
  dans `user://assets/buildings/`).
- **Modifier** n'importe quel bâtiment, y compris les bâtiments officiels
  (les champs non modifiés restent hérités de la version de base).
- **Supprimer** un bâtiment personnalisé (les bâtiments officiels ne
  peuvent pas être supprimés, pour ne pas casser les sauvegardes existantes).
- **Ajouter des niveaux d'amélioration** à un bâtiment : chaque niveau a son
  propre coût, temps et statistiques.

Les bâtiments créés ou modifiés apparaissent immédiatement dans le panneau
de construction de tous les joueurs (le catalogue est partagé, stocké dans
`user://custom_buildings.json`).

## Prochaines étapes envisagées

- Montée de niveau de l'HDV lui-même (débloquer de nouveaux bâtiments/quotas).
- Ennemis et combats (attaques d'autres îles).
- Backend en ligne pour les comptes, le multijoueur et un catalogue
  d'admin partagé entre plusieurs machines.
- Vraies animations pour les bâtiments (au-delà de l'image statique).
