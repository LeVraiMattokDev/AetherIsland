# 🌋 Aether Island

Réplique de **Clash of Clans** développée avec **Godot 4.7**. Les villages
sont bâtis sur une **île volante et volcanique**. Ce dépôt contient la
**base** du jeu.

## Contenu de cette base

| Domaine | Description |
|---------|-------------|
| **Comptes** | Inscription (register) et connexion (login) en local. Mots de passe hachés en SHA-256 salé, jamais stockés en clair. |
| **Village** | Grille de placement avec un **Hôtel de Ville (HDV) de niveau 1** au centre. |
| **Défenses** | Canon, Tour d'archers et Murs, avec points de vie et DPS. |
| **Économie** | **Or** et **Élixir** : collecteurs produisant en continu, réserves (capacité de stockage), récolte et dépenses lors des constructions. |
| **Ouvriers** | Chaque chantier occupe un ouvrier le temps de la construction. Le village démarre avec **2 ouvriers** et peut en employer jusqu'à **6** (coût croissant en or). Les murs se posent instantanément, sans ouvrier. |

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
    Village.gd             Modèle : ressources, bâtiments, production
  ui/
    AuthScreen.gd          Écran d'inscription / connexion
    VillageScreen.gd       Barre de ressources + panneau de construction
    VillageGrid.gd         Plateau : rendu et interactions (pose / récolte)
```

## Lancer le jeu

1. Ouvrir le dossier du projet avec l'éditeur **Godot 4.7**.
2. Lancer la scène principale (`F5`).

Les données sont enregistrées dans le dossier `user://` de Godot :
- `accounts.json` — les comptes créés ;
- `village_<utilisateur>.json` — le village de chaque joueur.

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

## Prochaines étapes envisagées

- Montée de niveau de l'HDV et des bâtiments.
- Ennemis et combats (attaques d'autres îles).
- Backend en ligne pour les comptes et le multijoueur.
- Assets graphiques et animations à la place du rendu par formes.
