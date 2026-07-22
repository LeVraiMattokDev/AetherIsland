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
  requiredThLevel?: number;
  levels?: BuildingLevelStats[];
}

export const CATALOG: Record<string, BuildingDef> = {
  town_hall: {
    name: "Hôtel de Ville", category: "core", maxCount: 1,
    cost: {}, produces: {}, bufferCapacity: 0, storage: { gold: 1000, elixir: 1000 },
    hp: 450, dps: 0, atkRange: 0, buildTime: 0, color: "#d4af37", icon: "HDV",
    levels: [
      { cost: { gold: 1000, elixir: 500 }, storage: { gold: 2000, elixir: 2000 }, hp: 600, buildTime: 60 },
      { cost: { gold: 3000, elixir: 1500 }, storage: { gold: 4000, elixir: 4000 }, hp: 800, buildTime: 180 },
      { cost: { gold: 6000, elixir: 3000 }, storage: { gold: 6000, elixir: 6000 }, hp: 1000, buildTime: 360 },
      { cost: { gold: 12000, elixir: 6000 }, storage: { gold: 10000, elixir: 10000 }, hp: 1400, buildTime: 720 },
    ],
  },
  gold_mine: {
    name: "Mine d'or", category: "resource", maxCount: 6,
    cost: { elixir: 100 }, produces: { gold: 0.6 }, bufferCapacity: 500, storage: {},
    hp: 200, dps: 0, atkRange: 0, buildTime: 10, color: "#caa437", icon: "Or",
    requiredThLevel: 1,
    levels: [
      { cost: { elixir: 200 }, produces: { gold: 0.8 }, bufferCapacity: 600, hp: 250, buildTime: 20 },
      { cost: { elixir: 400 }, produces: { gold: 1.0 }, bufferCapacity: 750, hp: 300, buildTime: 40 },
      { cost: { elixir: 800 }, produces: { gold: 1.2 }, bufferCapacity: 900, hp: 350, buildTime: 80 },
      { cost: { elixir: 1600 }, produces: { gold: 1.5 }, bufferCapacity: 1100, hp: 420, buildTime: 160 },
    ],
  },
  elixir_collector: {
    name: "Collecteur d'élixir", category: "resource", maxCount: 6,
    cost: { gold: 100 }, produces: { elixir: 0.6 }, bufferCapacity: 500, storage: {},
    hp: 200, dps: 0, atkRange: 0, buildTime: 10, color: "#9b4dca", icon: "Éx",
    requiredThLevel: 1,
    levels: [
      { cost: { gold: 200 }, produces: { elixir: 0.8 }, bufferCapacity: 600, hp: 250, buildTime: 20 },
      { cost: { gold: 400 }, produces: { elixir: 1.0 }, bufferCapacity: 750, hp: 300, buildTime: 40 },
      { cost: { gold: 800 }, produces: { elixir: 1.2 }, bufferCapacity: 900, hp: 350, buildTime: 80 },
      { cost: { gold: 1600 }, produces: { elixir: 1.5 }, bufferCapacity: 1100, hp: 420, buildTime: 160 },
    ],
  },
  gold_storage: {
    name: "Réserve d'or", category: "storage", maxCount: 3,
    cost: { elixir: 300 }, produces: {}, bufferCapacity: 0, storage: { gold: 2500 },
    hp: 400, dps: 0, atkRange: 0, buildTime: 20, color: "#8f7420", icon: "$Or",
    requiredThLevel: 1,
    levels: [
      { cost: { elixir: 600 }, storage: { gold: 5000 }, hp: 600, buildTime: 30 },
      { cost: { elixir: 1200 }, storage: { gold: 10000 }, hp: 800, buildTime: 60 },
      { cost: { elixir: 2400 }, storage: { gold: 20000 }, hp: 1000, buildTime: 120 },
    ],
  },
  elixir_storage: {
    name: "Réserve d'élixir", category: "storage", maxCount: 3,
    cost: { gold: 300 }, produces: {}, bufferCapacity: 0, storage: { elixir: 2500 },
    hp: 400, dps: 0, atkRange: 0, buildTime: 20, color: "#6a2f96", icon: "$Éx",
    requiredThLevel: 1,
    levels: [
      { cost: { gold: 600 }, storage: { elixir: 5000 }, hp: 600, buildTime: 30 },
      { cost: { gold: 1200 }, storage: { elixir: 10000 }, hp: 800, buildTime: 60 },
      { cost: { gold: 2400 }, storage: { elixir: 20000 }, hp: 1000, buildTime: 120 },
    ],
  },
  cannon: {
    name: "Canon", category: "defense", maxCount: 4,
    cost: { gold: 250 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 420, dps: 9, atkRange: 4, buildTime: 30, color: "#8a8f98", icon: "Cn",
    requiredThLevel: 1,
    levels: [
      { cost: { gold: 500 }, hp: 500, dps: 12, buildTime: 60 },
      { cost: { gold: 1000 }, hp: 600, dps: 16, buildTime: 120 },
      { cost: { gold: 2000 }, hp: 700, dps: 20, buildTime: 240 },
      { cost: { gold: 4000 }, hp: 850, dps: 25, buildTime: 480 },
    ],
  },
  archer_tower: {
    name: "Tour d'archers", category: "defense", maxCount: 3,
    cost: { gold: 500 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 380, dps: 11, atkRange: 5, buildTime: 45, color: "#6f7a8a", icon: "Ar",
    requiredThLevel: 2,
    levels: [
      { cost: { gold: 800 }, hp: 450, dps: 14, buildTime: 90 },
      { cost: { gold: 1600 }, hp: 550, dps: 18, buildTime: 180 },
      { cost: { gold: 3200 }, hp: 650, dps: 23, buildTime: 360 },
      { cost: { gold: 6400 }, hp: 800, dps: 28, buildTime: 720 },
    ],
  },
  wall: {
    name: "Mur", category: "defense", maxCount: 24,
    cost: { gold: 50 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 300, dps: 0, atkRange: 0, buildTime: 0, color: "#7d7566", icon: "▦",
    requiredThLevel: 1,
    levels: [
      { cost: { gold: 100 }, hp: 500 },
      { cost: { gold: 200 }, hp: 800 },
      { cost: { gold: 400 }, hp: 1200 },
    ],
  },
  wizard_tower: {
    name: "Tour de sorcier", category: "defense", maxCount: 2,
    cost: { gold: 1000, elixir: 500 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 500, dps: 18, atkRange: 4, buildTime: 120, color: "#5b2d8e", icon: "⚡",
    requiredThLevel: 3,
    levels: [
      { cost: { gold: 1500 }, hp: 600, dps: 24, buildTime: 240 },
      { cost: { gold: 3000 }, hp: 750, dps: 30, buildTime: 480 },
      { cost: { gold: 6000 }, hp: 900, dps: 38, buildTime: 960 },
    ],
  },
  mortar: {
    name: "Mortier", category: "defense", maxCount: 2,
    cost: { gold: 2000, elixir: 1000 }, produces: {}, bufferCapacity: 0, storage: {},
    hp: 600, dps: 25, atkRange: 6, buildTime: 240, color: "#4a4a4a", icon: "💣",
    requiredThLevel: 4,
    levels: [
      { cost: { gold: 3000 }, hp: 750, dps: 32, buildTime: 480 },
      { cost: { gold: 6000 }, hp: 900, dps: 40, buildTime: 960 },
    ],
  },
};

function mergeDefs(base: Partial<BuildingDef>, override: Partial<BuildingDef>): BuildingDef {
  return { ...(base as BuildingDef), ...override } as BuildingDef;
}

function mergeStats(base: BuildingLevelStats, override: BuildingLevelStats): BuildingLevelStats {
  return { ...base, ...override };
}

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
