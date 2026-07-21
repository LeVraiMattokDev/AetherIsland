import assert from "node:assert/strict";
import { test } from "node:test";
import { GRID_COLS, GRID_ROWS } from "../types.js";
import { gridFromScreen, iso } from "./isoMath.js";

test("round-trip iso correct sur toute la grille", () => {
  let mismatches = 0;
  for (let y = 0; y < GRID_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      const center = iso(x + 0.5, y + 0.5);
      const back = gridFromScreen(center.x, center.y);
      if (!back || back.x !== x || back.y !== y) mismatches++;
    }
  }
  assert.equal(mismatches, 0);
});

test("hors grille -> null", () => {
  assert.equal(gridFromScreen(-1000, -1000), null);
  assert.equal(gridFromScreen(100000, 100000), null);
});
