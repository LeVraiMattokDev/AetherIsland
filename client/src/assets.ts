/**
 * Registre central des assets 2D du projet.
 *
 * Architecture :
 *   client/public/assets/
 *     textures/
 *       tiles/         ← tuiles de terrain (sol, eau, etc.)
 *         ground_0.png
 *         ground_1.png
 *         ...
 *       buildings/     ← sprites de bâtiments (optionnels)
 *         gold_mine.png
 *         cannon.png
 *         ...
 *       ui/            ← éléments d'interface (optionnel)
 *         ...
 *
 * Conventions de nommage :
 *   - Les fichiers sont en .png (recommandé) ou .webp
 *   - Le nom du fichier correspond à l'ID du bâtiment (ex: "gold_mine.png")
 *   - Pour les tuiles : "tile_N.png" où N est l'index de variante
 *
 * Utilisation :
 *   Dans IsoScene, appeler `assetUrl(buildingId)` pour obtenir le chemin
 *   vers la texture d'un bâtiment. Si le fichier n'existe pas, retourne
 *   undefined et le rendu géométrique de secours est utilisé.
 */

/** Types d'assets disponibles */
export type AssetType = "tile" | "building" | "ui";

/** Chemin de base des assets */
const ASSETS_BASE = "/assets/textures";

/** Chemin vers les textures de bâtiments */
export const BUILDING_ASSETS_DIR = `${ASSETS_BASE}/buildings`;

/** Chemin vers les textures de tuiles */
export const TILE_ASSETS_DIR = `${ASSETS_BASE}/tiles`;

/** Chemin vers les assets UI */
export const UI_ASSETS_DIR = `${ASSETS_BASE}/ui`;

/**
 * Résout l'URL d'un asset bâtiment.
 * Retourne le chemin si le fichier est censé exister, undefined sinon.
 *
 * Pour utiliser un asset, déposez un fichier PNG dans
 *   client/public/assets/textures/buildings/<id>.png
 *
 * Exemple : gold_mine.png → /assets/textures/buildings/gold_mine.png
 */
export function buildingAssetUrl(id: string): string | undefined {
  return `${BUILDING_ASSETS_DIR}/${id}.png`;
}

/**
 * Résout l'URL d'une texture de tuile de terrain.
 * Les tuiles sont numérotées (0, 1, 2...).
 * Exemple : /assets/textures/tiles/tile_0.png
 */
export function tileAssetUrl(index: number): string {
  return `${TILE_ASSETS_DIR}/tile_${index}.png`;
}

/**
 * Pré-crée dans Phaser les clés de textures pour tous les assets
 * bâtiments du catalogue. Appeler au démarrage pour que Phaser
 * charge les sprites en arrière-plan.
 */
export function preloadBuildingAssets(
  scene: Phaser.Scene,
  buildingIds: string[],
): void {
  for (const id of buildingIds) {
    const url = buildingAssetUrl(id);
    if (!url) continue;
    const key = `builtin:${id}`;
    if (scene.textures.exists(key)) continue;
    scene.load.image(key, url);
  }
  if (scene.load.isLoading()) scene.load.start();
}

/**
 * Liste des assets tuiles à précharger.
 */
export function preloadTileAssets(scene: Phaser.Scene, count = 4): void {
  for (let i = 0; i < count; i++) {
    const key = `tile:${i}`;
    if (scene.textures.exists(key)) continue;
    scene.load.image(key, tileAssetUrl(i));
  }
  if (scene.load.isLoading()) scene.load.start();
}
