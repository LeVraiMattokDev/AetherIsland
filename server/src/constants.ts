export const GRID_COLS = 12;
export const GRID_ROWS = 9;

export const RESOURCES = ["gold", "elixir"] as const;
export type ResourceKey = (typeof RESOURCES)[number];

export const START_GOLD = 500;
export const START_ELIXIR = 500;

export const START_WORKERS = 2;
export const MAX_WORKERS = 6;
// Coût en or du 3e, 4e, 5e et 6e ouvrier (index 0 -> 3e ouvrier, etc.).
export const WORKER_COSTS = [500, 1200, 2500, 5000];

export function workerCost(currentCount: number): number {
  if (currentCount >= MAX_WORKERS) return -1;
  return WORKER_COSTS[currentCount - START_WORKERS];
}

// Le pseudo "matt0k" (n'importe quelle casse) est toujours admin, même sur
// un compte créé avant l'introduction du panneau d'administration.
export const ADMIN_USERNAME = "matt0k";

export const EDITABLE_CATEGORIES = ["resource", "storage", "defense"] as const;
export type BuildingCategory = "core" | (typeof EDITABLE_CATEGORIES)[number];

export const ISO_HEIGHT_BY_CATEGORY: Record<string, number> = {
  core: 40,
  defense: 30,
  storage: 26,
  resource: 22,
};
export const ISO_HEIGHT_DEFAULT = 22;
export const ISO_HEIGHT_WALL = 10;
