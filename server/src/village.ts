import { Catalog, ResourceAmounts } from "./catalog.js";
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_WORKERS,
  RESOURCES,
  ResourceKey,
  START_ELIXIR,
  START_GOLD,
  START_WORKERS,
  workerCost,
} from "./constants.js";

export interface BuildingInstance {
  id: string;
  x: number;
  y: number;
  level: number;
  bufGold: number;
  bufElixir: number;
  /** Temps de chantier initial restant (s). Tant que > 0, non fonctionnel. */
  timeLeft: number;
  /** Temps d'amélioration restant (s). Le bâtiment reste fonctionnel pendant. */
  upgradeTimeLeft: number;
}

export interface VillageState {
  gold: number;
  elixir: number;
  workers: number;
  buildings: BuildingInstance[];
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Miroir de Village.gd (Godot) : ressources, bâtiments, production, ouvriers, niveaux. */
export class Village {
  constructor(public state: VillageState, private catalog: Catalog) {}

  static createNew(catalog: Catalog): Village {
    const v = new Village({ gold: START_GOLD, elixir: START_ELIXIR, workers: START_WORKERS, buildings: [] }, catalog);
    const cx = Math.floor(GRID_COLS / 2) - 1;
    const cy = Math.floor(GRID_ROWS / 2) - 1;
    v.addBuilding("town_hall", cx, cy, 0);
    return v;
  }

  static fromState(state: VillageState, catalog: Catalog): Village {
    const v = new Village(
      {
        gold: state.gold ?? START_GOLD,
        elixir: state.elixir ?? START_ELIXIR,
        workers: clamp(state.workers ?? START_WORKERS, START_WORKERS, MAX_WORKERS),
        buildings: (state.buildings ?? [])
          .filter((b) => catalog.exists(b.id))
          .map((b) => ({
            id: b.id,
            x: b.x,
            y: b.y,
            level: Math.max(1, b.level ?? 1),
            bufGold: b.bufGold ?? 0,
            bufElixir: b.bufElixir ?? 0,
            timeLeft: b.timeLeft ?? 0,
            upgradeTimeLeft: b.upgradeTimeLeft ?? 0,
          })),
      },
      catalog,
    );
    if (v.countOf("town_hall") === 0) {
      const cx = Math.floor(GRID_COLS / 2) - 1;
      const cy = Math.floor(GRID_ROWS / 2) - 1;
      v.addBuilding("town_hall", cx, cy, 0);
    }
    v.state.gold = clamp(v.state.gold, 0, v.capacity("gold"));
    v.state.elixir = clamp(v.state.elixir, 0, v.capacity("elixir"));
    return v;
  }

  // --- Économie ------------------------------------------------------------

  stock(res: ResourceKey): number {
    return res === "gold" ? this.state.gold : this.state.elixir;
  }

  capacity(res: ResourceKey): number {
    let total = 0;
    for (const b of this.state.buildings) {
      if (this.isBuildingPending(b)) continue;
      const stats = this.catalog.statsAt(b.id, b.level);
      total += stats.storage?.[res] ?? 0;
    }
    return total;
  }

  private setStock(res: ResourceKey, value: number): void {
    const capped = clamp(value, 0, this.capacity(res));
    if (res === "gold") this.state.gold = capped;
    else this.state.elixir = capped;
  }

  canAfford(cost: ResourceAmounts): boolean {
    for (const res of RESOURCES) {
      const need = cost[res];
      if (need && this.stock(res) < need) return false;
    }
    return true;
  }

  private spend(cost: ResourceAmounts): void {
    for (const res of RESOURCES) {
      const amount = cost[res];
      if (amount) this.setStock(res, this.stock(res) - amount);
    }
  }

  /** Fait progresser les chantiers/améliorations et la production. */
  tick(delta: number): void {
    if (delta <= 0) return;
    for (const b of this.state.buildings) {
      if (b.timeLeft > 0) {
        b.timeLeft = Math.max(0, b.timeLeft - delta);
        continue;
      }

      if (b.upgradeTimeLeft > 0) {
        b.upgradeTimeLeft = Math.max(0, b.upgradeTimeLeft - delta);
        if (b.upgradeTimeLeft <= 0) {
          b.level += 1;
        }
        // Pas de `continue` : le bâtiment reste fonctionnel à son niveau
        // courant pendant toute la durée de l'amélioration.
      }

      const stats = this.catalog.statsAt(b.id, b.level);
      const produces = stats.produces ?? {};
      if (!produces.gold && !produces.elixir) continue;
      const cap = stats.bufferCapacity ?? 0;
      if (produces.gold) b.bufGold = Math.min(b.bufGold + produces.gold * delta, cap);
      if (produces.elixir) b.bufElixir = Math.min(b.bufElixir + produces.elixir * delta, cap);
    }
  }

  pending(res: ResourceKey): number {
    let total = 0;
    for (const b of this.state.buildings) total += res === "gold" ? b.bufGold : b.bufElixir;
    return total;
  }

  collect(index: number): ResourceAmounts {
    const got: ResourceAmounts = {};
    const b = this.state.buildings[index];
    if (!b) return got;
    for (const res of RESOURCES) {
      const amount = res === "gold" ? b.bufGold : b.bufElixir;
      if (amount <= 0) continue;
      const before = this.stock(res);
      this.setStock(res, before + amount);
      const added = this.stock(res) - before;
      if (res === "gold") b.bufGold = amount - added;
      else b.bufElixir = amount - added;
      if (added > 0) got[res] = added;
    }
    return got;
  }

  collectAll(): ResourceAmounts {
    const got: ResourceAmounts = {};
    for (let i = 0; i < this.state.buildings.length; i++) {
      const part = this.collect(i);
      for (const res of RESOURCES) {
        if (part[res]) got[res] = (got[res] ?? 0) + (part[res] as number);
      }
    }
    return got;
  }

  // --- Bâtiments -----------------------------------------------------------

  countOf(id: string): number {
    return this.state.buildings.filter((b) => b.id === id).length;
  }

  buildingAt(x: number, y: number): number {
    return this.state.buildings.findIndex((b) => b.x === x && b.y === y);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < GRID_COLS && y < GRID_ROWS;
  }

  canPlace(id: string, x: number, y: number): ActionResult {
    if (!this.catalog.exists(id)) return { ok: false, error: "Bâtiment inconnu." };
    if (!this.inBounds(x, y)) return { ok: false, error: "Hors de l'île." };
    if (this.buildingAt(x, y) !== -1) return { ok: false, error: "Case déjà occupée." };
    const def = this.catalog.getDef(id);
    if (this.countOf(id) >= (def.maxCount ?? 0)) {
      return { ok: false, error: "Quantité maximale atteinte pour le niveau 1." };
    }
    if (!this.canAfford(def.cost ?? {})) return { ok: false, error: "Ressources insuffisantes." };
    if ((def.buildTime ?? 0) > 0 && this.workersFree() <= 0) {
      return { ok: false, error: "Aucun ouvrier disponible." };
    }
    return { ok: true };
  }

  place(id: string, x: number, y: number): ActionResult {
    const check = this.canPlace(id, x, y);
    if (!check.ok) return check;
    const def = this.catalog.getDef(id);
    this.spend(def.cost ?? {});
    this.addBuilding(id, x, y, def.buildTime ?? 0);
    return { ok: true };
  }

  private addBuilding(id: string, x: number, y: number, timeLeft = 0): void {
    this.state.buildings.push({
      id, x, y, level: 1, bufGold: 0, bufElixir: 0, timeLeft, upgradeTimeLeft: 0,
    });
  }

  private isBuildingPending(b: BuildingInstance): boolean {
    return b.timeLeft > 0;
  }

  private isUpgradingPending(b: BuildingInstance): boolean {
    return b.upgradeTimeLeft > 0;
  }

  isUnderConstruction(index: number): boolean {
    const b = this.state.buildings[index];
    return b ? this.isBuildingPending(b) : false;
  }

  isUpgrading(index: number): boolean {
    const b = this.state.buildings[index];
    return b ? this.isUpgradingPending(b) : false;
  }

  buildingLevel(index: number): number {
    return this.state.buildings[index]?.level ?? 1;
  }

  workersBusy(): number {
    return this.state.buildings.filter((b) => this.isBuildingPending(b) || this.isUpgradingPending(b)).length;
  }

  workersFree(): number {
    return Math.max(0, this.state.workers - this.workersBusy());
  }

  buyWorker(): ActionResult {
    const cost = workerCost(this.state.workers);
    if (cost < 0) return { ok: false, error: "Nombre maximum d'ouvriers atteint." };
    if (this.state.gold < cost) return { ok: false, error: "Or insuffisant." };
    this.spend({ gold: cost });
    this.state.workers += 1;
    return { ok: true };
  }

  // --- Amélioration ----------------------------------------------------------

  canUpgrade(index: number): ActionResult {
    const b = this.state.buildings[index];
    if (!b) return { ok: false, error: "Bâtiment introuvable." };
    if (this.isBuildingPending(b)) return { ok: false, error: "Le chantier initial n'est pas terminé." };
    if (this.isUpgradingPending(b)) return { ok: false, error: "Amélioration déjà en cours." };
    if (b.level >= this.catalog.maxLevel(b.id)) return { ok: false, error: "Niveau maximum atteint." };
    const next = this.catalog.statsAt(b.id, b.level + 1);
    if (!this.canAfford(next.cost ?? {})) return { ok: false, error: "Ressources insuffisantes." };
    if ((next.buildTime ?? 0) > 0 && this.workersFree() <= 0) {
      return { ok: false, error: "Aucun ouvrier disponible." };
    }
    return { ok: true };
  }

  startUpgrade(index: number): ActionResult {
    const check = this.canUpgrade(index);
    if (!check.ok) return check;
    const b = this.state.buildings[index];
    const next = this.catalog.statsAt(b.id, b.level + 1);
    this.spend(next.cost ?? {});
    b.upgradeTimeLeft = next.buildTime ?? 0;
    return { ok: true };
  }

  // --- Statistiques ----------------------------------------------------------

  totalDps(): number {
    let dps = 0;
    for (const b of this.state.buildings) {
      if (this.isBuildingPending(b)) continue;
      dps += this.catalog.statsAt(b.id, b.level).dps ?? 0;
    }
    return dps;
  }

  productionPerMin(res: ResourceKey): number {
    let perSec = 0;
    for (const b of this.state.buildings) {
      if (this.isBuildingPending(b)) continue;
      perSec += this.catalog.statsAt(b.id, b.level).produces?.[res] ?? 0;
    }
    return perSec * 60;
  }
}
