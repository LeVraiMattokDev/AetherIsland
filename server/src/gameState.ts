import { Catalog } from "./catalog.js";
import { workerCost } from "./constants.js";
import { customBuildingsRepo, villagesRepo } from "./repository.js";
import { Village } from "./village.js";

/** Catalogue partagé (chargé une fois au démarrage, mis à jour par l'admin). */
export const catalog = new Catalog();
catalog.loadOverrides(customBuildingsRepo.loadAll());

const MAX_OFFLINE_SECONDS = 60 * 60 * 24 * 14; // 14 jours, garde-fou anti-débordement

/**
 * Charge le village d'un joueur et fait avancer sa production/ses
 * chantiers du temps écoulé depuis la dernière lecture (le serveur est
 * l'autorité : la production continue même hors-ligne, comme dans CoC).
 */
export function loadTickedVillage(userId: number): Village {
  const row = villagesRepo.find(userId);
  const now = Date.now() / 1000;

  if (!row) {
    const village = Village.createNew(catalog);
    villagesRepo.save(userId, village.state, now);
    return village;
  }

  const village = Village.fromState(row.state, catalog);
  const elapsed = Math.min(Math.max(now - row.lastTick, 0), MAX_OFFLINE_SECONDS);
  if (elapsed > 0) village.tick(elapsed);
  return village;
}

export function saveVillage(userId: number, village: Village): void {
  villagesRepo.save(userId, village.state, Date.now() / 1000);
}

/** DTO envoyé au client : état + valeurs dérivées (capacité, production, DPS...). */
export function villageView(village: Village) {
  return {
    gold: village.stock("gold"),
    elixir: village.stock("elixir"),
    goldCapacity: village.capacity("gold"),
    elixirCapacity: village.capacity("elixir"),
    goldProdPerMin: village.productionPerMin("gold"),
    elixirProdPerMin: village.productionPerMin("elixir"),
    dps: village.totalDps(),
    workers: village.state.workers,
    workersBusy: village.workersBusy(),
    workersFree: village.workersFree(),
    nextWorkerCost: workerCost(village.state.workers),
    buildings: village.state.buildings.map((b, index) => ({
      index,
      id: b.id,
      x: b.x,
      y: b.y,
      level: b.level,
      bufGold: b.bufGold,
      bufElixir: b.bufElixir,
      timeLeft: b.timeLeft,
      upgradeTimeLeft: b.upgradeTimeLeft,
      maxLevel: catalog.maxLevel(b.id),
    })),
  };
}
