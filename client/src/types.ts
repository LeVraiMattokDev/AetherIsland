export interface ResourceAmounts {
  gold?: number;
  elixir?: number;
}

export interface BuildingLevelStats {
  cost?: ResourceAmounts;
  produces?: ResourceAmounts;
  bufferCapacity?: number;
  storage?: ResourceAmounts;
  hp?: number;
  dps?: number;
  atkRange?: number;
  buildTime?: number;
}

export interface BuildingDef extends BuildingLevelStats {
  name: string;
  category: "core" | "resource" | "storage" | "defense";
  maxCount: number;
  color: string;
  icon: string;
  asset?: string;
  requiredThLevel?: number;
  levels?: BuildingLevelStats[];
}

export interface BuildingInstanceView {
  index: number;
  id: string;
  x: number;
  y: number;
  level: number;
  bufGold: number;
  bufElixir: number;
  timeLeft: number;
  upgradeTimeLeft: number;
  maxLevel: number;
}

export interface VillageView {
  gold: number;
  elixir: number;
  goldCapacity: number;
  elixirCapacity: number;
  goldProdPerMin: number;
  elixirProdPerMin: number;
  dps: number;
  workers: number;
  workersBusy: number;
  workersFree: number;
  nextWorkerCost: number;
  townHallLevel: number;
  buildings: BuildingInstanceView[];
}

export interface MeResponse {
  ok: boolean;
  loggedIn: boolean;
  username?: string;
  displayName?: string;
  isAdmin?: boolean;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  village?: VillageView;
  got?: ResourceAmounts;
}

export interface AdminUser {
  id: number;
  username: string;
  displayName: string;
  role: string;
  createdAt: number;
}

export interface AdminVillageListItem {
  userId: number;
  username: string;
  displayName: string;
  gold: number;
  elixir: number;
  workers: number;
  buildingCount: number;
  lastTick: number;
}

export interface BuildingInstanceData {
  id: string;
  x: number;
  y: number;
  level: number;
  bufGold: number;
  bufElixir: number;
  timeLeft: number;
  upgradeTimeLeft: number;
}

export interface AdminVillageDetail {
  gold: number;
  elixir: number;
  workers: number;
  buildings: BuildingInstanceData[];
  lastTick: number;
}

export const RESOURCE_LABELS: Record<string, string> = { gold: "Or", elixir: "Élixir" };
export const RESOURCE_COLORS: Record<string, number> = { gold: 0xf2c14e, elixir: 0xc471ed };
export const RESOURCE_COLORS_CSS: Record<string, string> = { gold: "#f2c14e", elixir: "#c471ed" };

export const GRID_COLS = 20;
export const GRID_ROWS = 15;
export const EDITABLE_CATEGORIES = ["resource", "storage", "defense"] as const;
export const CATEGORY_LABELS: Record<string, string> = {
  resource: "Ressources",
  storage: "Stockage",
  defense: "Défenses",
};
