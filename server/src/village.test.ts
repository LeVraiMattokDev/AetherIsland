import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "./catalog.js";
import { Village } from "./village.js";

function freshVillage() {
  const catalog = new Catalog();
  const village = Village.createNew(catalog);
  return { catalog, village };
}

test("village neuf : HDV, ressources et ouvriers de départ", () => {
  const { village } = freshVillage();
  assert.equal(village.countOf("town_hall"), 1);
  assert.equal(village.stock("gold"), 500);
  assert.equal(village.stock("elixir"), 500);
  assert.equal(village.capacity("gold"), 1000);
  assert.equal(village.state.workers, 2);
  assert.equal(village.workersBusy(), 0);
  assert.equal(village.workersFree(), 2);
});

test("construction : coût, chantier, collision, quota", () => {
  const { village } = freshVillage();
  const before = village.stock("elixir");
  const res = village.place("gold_mine", 0, 0);
  assert.equal(res.ok, true);
  assert.equal(village.stock("elixir"), before - 100);
  assert.equal(village.canPlace("cannon", 0, 0).ok, false, "case occupée");

  village.tick(100); // dépasse buildTime (10s) : le chantier se termine sur ce tick
  village.tick(1); // un tick supplémentaire pour laisser la production démarrer
  assert.ok(village.pending("gold") > 0, "production accumulée après achèvement");
});

test("ouvriers : limite de chantiers simultanés, murs instantanés", () => {
  const { village } = freshVillage();
  assert.equal(village.place("gold_mine", 0, 0).ok, true);
  assert.equal(village.place("gold_mine", 1, 0).ok, true);
  assert.equal(village.workersBusy(), 2);
  assert.equal(village.workersFree(), 0);

  const blocked = village.place("gold_mine", 2, 0);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error ?? "", /ouvrier/i);

  // Les murs n'ont pas besoin d'ouvrier libre.
  assert.equal(village.place("wall", 3, 0).ok, true);
  assert.equal(village.workersBusy(), 2);
});

test("achat d'ouvriers jusqu'au maximum de 6", () => {
  const { village } = freshVillage();
  // Réserves déjà terminées pour avoir assez de capacité de stockage, et on
  // "recharge" l'or à pleine capacité entre deux achats (comme si le joueur
  // avait continué à en collecter entre-temps) plutôt que de dépasser la
  // capacité directement, ce qui déclencherait le plafonnement anti-triche.
  village.state.buildings.push(
    { id: "gold_storage", x: 1, y: 1, level: 1, bufGold: 0, bufElixir: 0, timeLeft: 0, upgradeTimeLeft: 0 },
    { id: "gold_storage", x: 2, y: 1, level: 1, bufGold: 0, bufElixir: 0, timeLeft: 0, upgradeTimeLeft: 0 },
    { id: "gold_storage", x: 3, y: 1, level: 1, bufGold: 0, bufElixir: 0, timeLeft: 0, upgradeTimeLeft: 0 },
  );
  village.state.gold = village.capacity("gold");
  assert.equal(village.buyWorker().ok, true);
  assert.equal(village.state.workers, 3);
  village.state.gold = village.capacity("gold");
  village.buyWorker();
  village.state.gold = village.capacity("gold");
  village.buyWorker();
  assert.equal(village.state.workers, 5);
  village.state.gold = village.capacity("gold");
  assert.equal(village.buyWorker().ok, true);
  assert.equal(village.state.workers, 6);
  assert.equal(village.buyWorker().ok, false, "6 est le maximum");
});

test("amélioration : reste fonctionnel pendant le chantier, change de niveau à la fin", () => {
  const { catalog, village } = freshVillage();
  catalog.saveBuilding("collecteur_test", {
    name: "Collecteur Test", category: "resource", maxCount: 6,
    cost: { gold: 50 }, produces: { elixir: 1 }, bufferCapacity: 1000, storage: {},
    hp: 100, dps: 0, atkRange: 0, buildTime: 5, color: "#00ff00", icon: "CT",
    levels: [{ cost: { gold: 200 }, buildTime: 5, hp: 150, produces: { elixir: 2 } }],
  });

  assert.equal(village.place("collecteur_test", 0, 0).ok, true);
  const idx = village.buildingAt(0, 0);
  village.tick(6); // dépasse buildTime (5s)
  assert.equal(village.isUnderConstruction(idx), false);
  assert.equal(village.buildingLevel(idx), 1);

  assert.equal(village.canUpgrade(idx).ok, true);
  assert.equal(village.startUpgrade(idx).ok, true);
  assert.equal(village.isUpgrading(idx), true);
  assert.equal(village.workersBusy(), 1, "l'amélioration occupe un ouvrier");
  assert.equal(village.buildingLevel(idx), 1, "toujours niveau 1 pendant le chantier");

  village.collect(idx);
  village.tick(2); // amélioration pas terminée (5s au total)
  assert.ok(village.pending("elixir") > 0, "production continue pendant l'amélioration");

  village.tick(4); // dépasse le temps total (5s)
  assert.equal(village.buildingLevel(idx), 2);
  assert.equal(village.isUpgrading(idx), false);
  assert.equal(village.workersBusy(), 0);
});

test("sérialisation : round-trip préserve niveau, chantiers et ouvriers", () => {
  const { catalog, village } = freshVillage();
  village.place("gold_mine", 0, 0);
  village.state.workers = 4;

  const state = JSON.parse(JSON.stringify(village.state));
  const reloaded = Village.fromState(state, catalog);
  assert.equal(reloaded.state.workers, 4);
  assert.equal(reloaded.buildingAt(0, 0), village.buildingAt(0, 0));
  assert.equal(reloaded.isUnderConstruction(reloaded.buildingAt(0, 0)), true);
});

test("sécurité : une sauvegarde sans HDV en reçoit un automatiquement", () => {
  const { catalog } = freshVillage();
  const reloaded = Village.fromState({ gold: 500, elixir: 500, workers: 2, buildings: [] }, catalog);
  assert.equal(reloaded.countOf("town_hall"), 1);
});

test("capacité plafonne le stock après rechargement (protection anti-triche basique)", () => {
  const { catalog } = freshVillage();
  const reloaded = Village.fromState(
    { gold: 999999, elixir: 999999, workers: 2, buildings: [{ id: "town_hall", x: 5, y: 4, level: 1, bufGold: 0, bufElixir: 0, timeLeft: 0, upgradeTimeLeft: 0 }] },
    catalog,
  );
  assert.equal(reloaded.stock("gold"), reloaded.capacity("gold"));
});
