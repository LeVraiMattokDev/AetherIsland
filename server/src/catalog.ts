import {
  BuildingCategory,
  EDITABLE_CATEGORIES,
  ISO_HEIGHT_BY_CATEGORY,
  ISO_HEIGHT_DEFAULT,
  ISO_HEIGHT_WALL,
} from "./constants.js";

export interface ResourceAmounts {
  gold?: number;
  elixir?: number;
}

/** Statistiques d'un palier (niveau 1 = définition de base, ou une entrée de `levels`). */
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
  category: BuildingCategory;
  maxCount: number;
  color: string;
  icon: string;
  asset?: string;
  levels?: BuildingLevelStats[];
}

/** Catalogue officiel (niveau 1). Reflète exactement GameData.gd (Godot). */
export const CATALOG: Record<string, BuildingDef> = {
  town_hall: {
    name: "Hôtel de Ville", category: "core", maxCount: 1,
    cost: {}, produces: {}, bufferCapacity: 0, storage: { gold: 1000, elixir: 1000 },
    hp: 450, dps: 0, atkRange: 0, buildTime: 0, color: "#d4af37", icon: "HDV",
  },
  gold_mine: {
    name: "Mine d'or", category: "resource", maxCount: 6,
    cost: { elixir: 100 }, produces: { gold: 0.6 }, bufferCapacity: 500, storage: {},
    hp: 200, dps: 0, atkRange: 0, buildTime: 10, color: "#caa437", icon: "Or",
  },
  elixir_collector: {
    name: "Collecteur d'élixir", category: "resource", maxCount: 6,
    cost: { gold: 100 }, produces: { elixir: 0.6 }, bufferCapacity: 500, storage: {},
    hp: 200, dps: 0, atkRange: 0, buildTime: 10, color: "#9b4dca", icon: "Éx",
  },
  gold_storage: {
    name: "Réserve d'or", category: "storage", maxCount: 3,
    cost: { elixir: 300 }, produces: {}, bufferCapacity: 0, storage: { gold: 2500 },
    hp: 400, dps: 0, atkRange: 0, buildTime: 20, color: "#8f7420", icon: "$Or",
  },
  elixir_storage: {
    name: "Réserve d'élixir", category: "storage", maxCount: 3,
    cost: { gold: 300 }, produces: {}, bufferCapacity: 0, storage: { elixir: 2500 },
    hp: 400, dps: 0, atkRange: 0, buildTime: 20, color: "#6a2f96", icon: "$Éx",
  },
  cannon: {
    name: "Canon", category: "defense", maxCount: 4,
    cost: { gold: 250 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 420, dps: 9, atkRange: 4, buildTime: 30, color: "#8a8f98", icon: "Cn",
  },
  archer_tower: {
    name: "Tour d'archers", category: "defense", maxCount: 3,
    cost: { gold: 500 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 380, dps: 11, atkRange: 5, buildTime: 45, color: "#6f7a8a", icon: "Ar",
  },
  wall: {
    name: "Mur", category: "defense", maxCount: 24,
    cost: { gold: 50 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 300, dps: 0, atkRange: 0, buildTime: 0, color: "#7d7566", icon: "▦",
  },
};

function mergeDefs(base: Partial<BuildingDef>, override: Partial<BuildingDef>): BuildingDef {
  return { ...(base as BuildingDef), ...override } as BuildingDef;
}

function mergeStats(base: BuildingLevelStats, override: BuildingLevelStats): BuildingLevelStats {
  return { ...base, ...override };
}

/**
 * Catalogue fusionné (officiel + surcouche admin persistée). Miroir de
 * GameData.gd : les créations/modifications de l'admin sont stockées à
 * part et fusionnées par-dessus la définition de base.
 */
export class Catalog {
  private overrides = new Map<string, Partial<BuildingDef>>();

  loadOverrides(entries: Array<{ id: string; def: Partial<BuildingDef> }>): void {
    this.overrides.clear();
    for (const { id, def } of entries) {
      this.overrides.set(id, def);
    }
  }

  exists(id: string): boolean {
    return id in CATALOG || this.overrides.has(id);
  }

  isBuiltin(id: string): boolean {
    return id in CATALOG;
  }

  getDef(id: string): BuildingDef {
    const base = CATALOG[id] ?? ({} as BuildingDef);
    const override = this.overrides.get(id);
    return override ? mergeDefs(base, override) : (base as BuildingDef);
  }

  allIds(): string[] {
    const ids = new Set<string>([...Object.keys(CATALOG), ...this.overrides.keys()]);
    return [...ids];
  }

  buildableByCategory(): Record<string, string[]> {
    const groups: Record<string, string[]> = {};
    for (const cat of EDITABLE_CATEGORIES) groups[cat] = [];
    for (const id of this.allIds()) {
      const def = this.getDef(id);
      if (def.category in groups) groups[def.category].push(id);
    }
    for (const cat of Object.keys(groups)) groups[cat].sort();
    return groups;
  }

  categoryColor(id: string): string {
    return this.getDef(id).color ?? "#ffffff";
  }

  isoHeight(id: string): number {
    if (id === "wall") return ISO_HEIGHT_WALL;
    const cat = this.getDef(id).category;
    return ISO_HEIGHT_BY_CATEGORY[cat] ?? ISO_HEIGHT_DEFAULT;
  }

  maxLevel(id: string): number {
    const def = this.getDef(id);
    return 1 + (def.levels?.length ?? 0);
  }

  /** Statistiques effectives d'un bâtiment à un niveau donné. */
  statsAt(id: string, level: number): BuildingLevelStats & BuildingDef {
    const base = this.getDef(id);
    if (level <= 1) return base;
    const levels = base.levels ?? [];
    if (levels.length === 0) return base;
    const idx = Math.min(Math.max(level - 2, 0), levels.length - 1);
    return mergeStats(base, levels[idx]) as BuildingLevelStats & BuildingDef;
  }

  saveBuilding(id: string, def: Partial<BuildingDef>): void {
    this.overrides.set(id, def);
  }

  deleteBuilding(id: string): boolean {
    if (this.isBuiltin(id) || !this.overrides.has(id)) return false;
    this.overrides.delete(id);
    return true;
  }

  getOverride(id: string): Partial<BuildingDef> | undefined {
    return this.overrides.get(id);
  }

  allOverrides(): Array<{ id: string; def: Partial<BuildingDef> }> {
    return [...this.overrides.entries()].map(([id, def]) => ({ id, def }));
  }
}
