import { GRID_COLS, GRID_ROWS } from "../types";

// Projection isométrique 2:1 classique — mêmes constantes que la version
// Godot d'origine (VillageGrid.gd), pour un rendu identique.
export const TILE_W = 64;
export const TILE_H = 32;
export const PAD = 24;
export const MAX_ISO_HEIGHT = 44;

const footprintW = ((GRID_COLS + GRID_ROWS) * TILE_W) / 2;
const footprintH = ((GRID_COLS + GRID_ROWS) * TILE_H) / 2;

export const ORIGIN = { x: PAD + (GRID_ROWS * TILE_W) / 2, y: PAD + MAX_ISO_HEIGHT };
export const BOARD_WIDTH = footprintW + PAD * 2;
export const BOARD_HEIGHT = footprintH + MAX_ISO_HEIGHT + PAD * 2 + 24;

export interface Pt {
  x: number;
  y: number;
}

/** Coin (gx, gy) de la grille (coordonnées continues) -> position écran. */
export function iso(gx: number, gy: number): Pt {
  return {
    x: ORIGIN.x + (gx - gy) * (TILE_W / 2),
    y: ORIGIN.y + (gx + gy) * (TILE_H / 2),
  };
}

/** Les 4 coins (nord, est, sud, ouest) du losange au sol de la case (gx, gy). */
export function tilePolygon(gx: number, gy: number): Pt[] {
  return [iso(gx, gy), iso(gx + 1, gy), iso(gx + 1, gy + 1), iso(gx, gy + 1)];
}

/** Position écran -> case de grille, ou null si hors grille. */
export function gridFromScreen(px: number, py: number): { x: number; y: number } | null {
  const lx = px - ORIGIN.x;
  const ly = py - ORIGIN.y;
  const a = (lx * 2) / TILE_W; // = gx - gy
  const b = (ly * 2) / TILE_H; // = gx + gy
  const gx = Math.floor((a + b) / 2);
  const gy = Math.floor((b - a) / 2);
  if (gx < 0 || gy < 0 || gx >= GRID_COLS || gy >= GRID_ROWS) return null;
  return { x: gx, y: gy };
}

export const ISO_HEIGHT_BY_CATEGORY: Record<string, number> = {
  core: 40,
  defense: 30,
  storage: 26,
  resource: 22,
};
export const ISO_HEIGHT_DEFAULT = 22;
export const ISO_HEIGHT_WALL = 10;

export function isoHeight(id: string, category: string): number {
  if (id === "wall") return ISO_HEIGHT_WALL;
  return ISO_HEIGHT_BY_CATEGORY[category] ?? ISO_HEIGHT_DEFAULT;
}

export function hexToNum(hex: string): number {
  return parseInt(hex.replace("#", ""), 16) || 0x888888;
}

export function darken(colorNum: number, amount: number): number {
  const r = (colorNum >> 16) & 0xff;
  const g = (colorNum >> 8) & 0xff;
  const b = colorNum & 0xff;
  const f = (c: number) => Math.max(0, Math.round(c * (1 - amount)));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}
