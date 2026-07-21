# 🌋 Aether Island

Réplique de **Clash of Clans** : des villages bâtis sur une île volante et
volcanique, en **vue isométrique**. Jouable directement dans le navigateur.

Stack : **Node.js/TypeScript + Express** (backend, autorité du jeu) et
**Phaser 3 + Vite/TypeScript** (client web, rendu isométrique + chrome HTML).

> Une première version du prototype avait été développée avec Godot 4.7 ;
> elle est conservée dans [`godot-legacy/`](./godot-legacy) pour référence,
> mais n'est plus maintenue. Toute la logique de jeu de cette version web a
> été re-portée et re-validée à partir de celle-ci.

## Contenu

| Domaine | Description |
|---------|-------------|
| **Comptes** | Inscription / connexion, sessions par cookie httpOnly, mots de passe hachés (bcrypt). |
| **Village** | Grille isométrique 12×9 avec un **Hôtel de Ville de niveau 1** au centre, rendu en blocs pseudo-3D (Phaser). |
| **Défenses** | Canon, Tour d'archers, Murs (PV, DPS ; les murs sont instantanés, sans ouvrier). |
| **Économie** | Or et Élixir : collecteurs produisant en continu (calculé côté serveur, y compris hors-ligne), réserves de stockage, récolte. |
| **Ouvriers** | 2 ouvriers au départ, jusqu'à 6 (coût croissant en or) ; chaque chantier/amélioration en occupe un. |
| **Améliorations** | Chaque bâtiment peut monter de niveau (coût/temps/stats propres à chaque palier), reste fonctionnel pendant le chantier. |
| **Panneau admin** | Le compte **`matt0k`** est administrateur par défaut : création/édition/suppression de bâtiments (stats, image uploadée, niveaux), disponibles immédiatement pour tous les joueurs. |

Le serveur est l'autorité du jeu : la production et les chantiers avancent
en fonction du temps réel écoulé entre deux requêtes (le village continue
de produire même si le joueur ferme l'onglet), pas d'une boucle par image
côté client.

## Structure du dépôt

```
server/                 Backend Express + TypeScript
  src/
    catalog.ts           Catalogue des bâtiments (officiel + surcouche admin)
    village.ts             Modèle de village : ressources, chantiers, niveaux
    db.ts / repository.ts   Persistance (node:sqlite, intégré à Node 22+)
    auth.ts                  Hachage des mots de passe, jetons de session
    gameState.ts               Catalogue partagé + calcul du tick serveur
    routes/                    /api/register, /login, /village, /catalog, /admin/*
    *.test.ts                   Tests (node:test)
client/                 Frontend Phaser 3 + Vite + TypeScript
  src/
    village/IsoScene.ts    Scène Phaser : rendu isométrique, interactions
    village/VillageApp.ts   Barre du haut + panneau latéral (DOM)
    admin/AdminPanel.ts      Panneau admin (DOM, CRUD bâtiments + upload)
    auth/AuthScreen.ts        Écran de connexion / inscription (DOM)
godot-legacy/           Ancien prototype Godot 4.7 (archivé)
```

## Lancer le jeu en local

Deux terminaux :

```bash
cd server && npm install && npm run dev     # http://localhost:3001
cd client && npm install && npm run dev     # http://localhost:5173
```

Ouvrir `http://localhost:5173`. Le serveur de dev Vite redirige `/api/*`
vers le backend (voir `client/vite.config.ts`).

Pour un déploiement simple (un seul processus) :

```bash
cd client && npm run build     # génère client/dist
cd ../server && npm run build && npm start
```

Le serveur sert alors le client construit directement (voir `server/src/app.ts`).

### Tests

```bash
cd server && npm run typecheck && npm test
cd client && npm run typecheck && npm test
```

## Comment jouer

1. Créer un compte puis se connecter. Le village démarre avec un HDV, 500 Or
   et 500 Élixir.
2. Dans le panneau **Construction**, choisir un bâtiment puis cliquer une
   case libre de l'île (vue isométrique). Clic droit pour annuler.
3. Les collecteurs se remplissent avec le temps (même hors-ligne) : cliquer
   dessus (ou **Tout récolter**) pour encaisser, dans la limite de la
   capacité de stockage.
4. Chaque construction (sauf les murs) occupe un **ouvrier** pendant sa
   durée de chantier ; en employer d'autres (jusqu'à 6) pour paralléliser.
5. Cliquer un bâtiment construit affiche ses infos et, s'il a un niveau
   supérieur défini, un bouton **Améliorer**.

## Panneau admin

Le compte `matt0k` (n'importe quelle casse à l'inscription) est
administrateur par défaut. Un bouton **🛠 Admin** ouvre un panneau pour
créer, modifier ou supprimer des bâtiments : statistiques, catégorie,
**image envoyée depuis le disque**, et niveaux d'amélioration. Les
créations apparaissent immédiatement dans le jeu pour tous les joueurs
(catalogue stocké en base, partagé).

## Prochaines étapes envisagées

- Combats / attaques d'autres villages (le cœur du gameplay CoC).
- Montée de niveau de l'HDV lui-même (débloquer bâtiments/quotas).
- Base de données plus robuste que SQLite pour un vrai déploiement multi-instances.
- Clans, chat, classement.
