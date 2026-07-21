import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "./catalog.js";

test("catalogue officiel", () => {
  const c = new Catalog();
  assert.equal(c.exists("gold_mine"), true);
  assert.equal(c.isBuiltin("gold_mine"), true);
  assert.equal(c.exists("nope"), false);
});

test("override partiel n'écrase que les champs fournis", () => {
  const c = new Catalog();
  const baseCost = c.getDef("gold_mine").cost;
  c.saveBuilding("gold_mine", { hp: 999 });
  assert.equal(c.getDef("gold_mine").hp, 999);
  assert.deepEqual(c.getDef("gold_mine").cost, baseCost);
});

test("bâtiment personnalisé : création, catégorie, niveaux", () => {
  const c = new Catalog();
  c.saveBuilding("test_tower", {
    name: "Tour Test",
    category: "defense",
    maxCount: 2,
    cost: { gold: 300 },
    produces: {},
    bufferCapacity: 0,
    storage: {},
    hp: 500,
    dps: 15,
    atkRange: 5,
    buildTime: 12,
    color: "#ff0000",
    icon: "TT",
    levels: [{ cost: { gold: 800 }, buildTime: 20, hp: 700, dps: 20 }],
  });

  assert.equal(c.exists("test_tower"), true);
  assert.equal(c.isBuiltin("test_tower"), false);
  assert.ok(c.buildableByCategory().defense.includes("test_tower"));
  assert.equal(c.maxLevel("test_tower"), 2);
  assert.equal(c.statsAt("test_tower", 1).hp, 500);
  assert.equal(c.statsAt("test_tower", 2).hp, 700);
  // Au-delà des niveaux définis : reste au dernier niveau connu.
  assert.equal(c.statsAt("test_tower", 5).hp, 700);

  assert.equal(c.deleteBuilding("test_tower"), true);
  assert.equal(c.exists("test_tower"), false);
  assert.equal(c.deleteBuilding("gold_mine"), false, "un bâtiment officiel ne peut pas être supprimé");
});

test("iso_height", () => {
  const c = new Catalog();
  assert.equal(c.isoHeight("wall"), 10);
  assert.equal(c.isoHeight("town_hall"), 40);
  assert.equal(c.isoHeight("gold_mine"), 22);
});
