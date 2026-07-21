import Phaser from "phaser";
import { BuildingDef, BuildingInstanceView, RESOURCE_COLORS } from "../types";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  darken,
  gridFromScreen,
  hexToNum,
  iso,
  isoHeight,
  tilePolygon,
  TILE_W,
} from "./isoMath";
import { GRID_COLS, GRID_ROWS } from "../types";

export interface IsoCallbacks {
  onPlaceRequest: (x: number, y: number) => void;
  onCollectRequest: (index: number) => void;
  onCancelBuild: () => void;
}

interface BuildingVisual {
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  countdown: Phaser.GameObjects.Text;
  image: Phaser.GameObjects.Image;
}

export class IsoScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private visuals = new Map<number, BuildingVisual>();
  private loadingTextures = new Set<string>();

  private buildings: BuildingInstanceView[] = [];
  private defs: Record<string, BuildingDef> = {};
  private fetchedAt = 0;

  private selectedBuildId: string | null = null;
  private hoverCell: { x: number; y: number } | null = null;

  constructor(private callbacks: IsoCallbacks) {
    super("iso");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#10141f");
    this.gfx = this.add.graphics();

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      this.hoverCell = gridFromScreen(p.x, p.y);
    });
    this.input.on("pointerout", () => {
      this.hoverCell = null;
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown()) {
        this.callbacks.onCancelBuild();
        return;
      }
      const cell = gridFromScreen(p.x, p.y);
      if (cell) this.handleClick(cell.x, cell.y);
    });
    this.input.mouse?.disableContextMenu();
  }

  update(): void {
    this.redraw();
  }

  setVillage(buildings: BuildingInstanceView[], defs: Record<string, BuildingDef>): void {
    this.buildings = buildings;
    this.defs = defs;
    this.fetchedAt = performance.now();
  }

  setBuildMode(id: string | null): void {
    this.selectedBuildId = id;
  }

  private handleClick(x: number, y: number): void {
    if (this.selectedBuildId) {
      this.callbacks.onPlaceRequest(x, y);
      return;
    }
    const found = this.buildings.find((b) => b.x === x && b.y === y);
    if (found) this.callbacks.onCollectRequest(found.index);
  }

  private getVisual(index: number): BuildingVisual {
    let v = this.visuals.get(index);
    if (!v) {
      const label = this.add.text(0, 0, "", { fontSize: "13px", color: "#ffffff" }).setOrigin(0.5);
      const badge = this.add
        .text(0, 0, "", { fontSize: "10px", color: "#8fd1ff", backgroundColor: "#000000" })
        .setOrigin(0.5)
        .setPadding(3, 2, 3, 2);
      const countdown = this.add.text(0, 0, "", { fontSize: "10px", color: "#f2c14e" }).setOrigin(0.5);
      const image = this.add.image(0, 0, "__DEFAULT").setVisible(false);
      v = { label, badge, countdown, image };
      this.visuals.set(index, v);
    }
    return v;
  }

  private ensureTexture(url: string): string {
    const key = "asset:" + url;
    if (this.textures.exists(key) || this.loadingTextures.has(key)) return key;
    this.loadingTextures.add(key);
    this.load.image(key, url);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.loadingTextures.delete(key));
    if (!this.load.isLoading()) this.load.start();
    return key;
  }

  private redraw(): void {
    this.gfx.clear();

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const poly = tilePolygon(x, y);
        this.gfx.fillStyle((x + y) % 2 === 0 ? 0x223052 : 0x263a63, 1);
        this.gfx.fillPoints(poly, true);
        this.gfx.lineStyle(1, 0xffffff, 0.05);
        this.gfx.strokePoints([...poly, poly[0]], false);
      }
    }

    const elapsedSec = (performance.now() - this.fetchedAt) / 1000;
    const sorted = [...this.buildings].sort((a, b) => {
      const da = a.x + a.y;
      const db = b.x + b.y;
      return da !== db ? da - db : a.x - b.x;
    });
    for (const b of sorted) this.drawBuilding(b, elapsedSec);

    if (this.hoverCell) this.drawHover(this.hoverCell.x, this.hoverCell.y);
  }

  private drawBuilding(b: BuildingInstanceView, elapsedSec: number): void {
    const def = this.defs[b.id];
    if (!def) return;

    const predTimeLeft = Math.max(0, b.timeLeft - elapsedSec);
    const underConstruction = predTimeLeft > 0;
    const predUpgradeLeft = underConstruction ? 0 : Math.max(0, b.upgradeTimeLeft - elapsedSec);
    const upgrading = !underConstruction && predUpgradeLeft > 0;

    const floorPoly = tilePolygon(b.x, b.y);
    let height = isoHeight(b.id, def.category);
    let color = hexToNum(def.color);
    if (underConstruction) {
      height *= 0.35;
      color = darken(color, 0.55);
    }
    const topPoly = floorPoly.map((p) => ({ x: p.x, y: p.y - height }));

    this.gfx.fillStyle(darken(color, 0.35), 1);
    this.gfx.fillPoints([floorPoly[3], floorPoly[2], topPoly[2], topPoly[3]], true);
    this.gfx.fillStyle(darken(color, 0.15), 1);
    this.gfx.fillPoints([floorPoly[1], floorPoly[2], topPoly[2], topPoly[1]], true);
    this.gfx.fillStyle(color, 1);
    this.gfx.fillPoints(topPoly, true);
    this.gfx.lineStyle(upgrading ? 2 : 1, upgrading ? 0x8fd1ff : 0x000000, upgrading ? 1 : 0.4);
    this.gfx.strokePoints([...topPoly, topPoly[0]], false);

    const center = iso(b.x + 0.5, b.y + 0.5);
    center.y -= height;

    const v = this.getVisual(b.index);
    const depth = 100 + b.x + b.y;
    v.label.setDepth(depth);
    v.badge.setDepth(depth);
    v.countdown.setDepth(depth);
    v.image.setDepth(depth);

    this.drawFace(v, def, center, underConstruction ? 0.7 : 1);

    if (underConstruction || upgrading) {
      const totalTime = underConstruction ? (def.buildTime ?? 1) : this.nextLevelBuildTime(b, def);
      const remaining = underConstruction ? predTimeLeft : predUpgradeLeft;
      const frac = 1 - remaining / Math.max(totalTime, 0.01);
      this.drawProgressBar(floorPoly[2], Math.min(Math.max(frac, 0), 1), underConstruction ? 0xf2c14e : 0x8fd1ff);
      v.countdown.setText(`${Math.ceil(remaining)}s`).setPosition(floorPoly[2].x, floorPoly[2].y - 10).setVisible(true);
      v.badge.setVisible(false);
    } else {
      v.countdown.setVisible(false);
      this.drawGauge(b, def, floorPoly[2]);
      if (b.level > 1) {
        v.badge.setText(`N${b.level}`).setPosition(topPoly[0].x, topPoly[0].y + 10).setVisible(true);
      } else {
        v.badge.setVisible(false);
      }
    }
  }

  private nextLevelBuildTime(b: BuildingInstanceView, def: BuildingDef): number {
    const levels = def.levels ?? [];
    const idx = Math.min(Math.max(b.level - 1, 0), Math.max(levels.length - 1, 0));
    return levels[idx]?.buildTime ?? def.buildTime ?? 1;
  }

  private drawFace(v: BuildingVisual, def: BuildingDef, center: { x: number; y: number }, alpha: number): void {
    if (def.asset) {
      const key = this.ensureTexture(def.asset);
      if (this.textures.exists(key)) {
        v.image
          .setTexture(key)
          .setPosition(center.x, center.y)
          .setDisplaySize(TILE_W * 0.7, TILE_W * 0.7)
          .setAlpha(alpha)
          .setVisible(true);
        v.label.setVisible(false);
        return;
      }
    }
    v.image.setVisible(false);
    v.label.setText(def.icon || "?").setPosition(center.x, center.y).setAlpha(alpha).setVisible(true);
  }

  private drawGauge(b: BuildingInstanceView, def: BuildingDef, bottom: { x: number; y: number }): void {
    const stats = this.statsForLevel(b, def);
    const cap = stats.bufferCapacity ?? 0;
    if (cap <= 0) return;
    const buffered = b.bufGold + b.bufElixir;
    const frac = Math.min(Math.max(buffered / cap, 0), 1);
    const w = TILE_W * 0.55;
    this.gfx.fillStyle(0x000000, 0.5);
    this.gfx.fillRect(bottom.x - w / 2, bottom.y - 8, w, 4);
    if (frac > 0) {
      const resKey = stats.produces?.gold ? "gold" : "elixir";
      this.gfx.fillStyle(RESOURCE_COLORS[resKey], 1);
      this.gfx.fillRect(bottom.x - w / 2, bottom.y - 8, w * frac, 4);
    }
    if (frac >= 0.98) {
      this.gfx.fillStyle(0x6ee7a0, 1);
      this.gfx.fillCircle(bottom.x, bottom.y - 12, 4);
    }
  }

  private statsForLevel(b: BuildingInstanceView, def: BuildingDef) {
    if (b.level <= 1) return def;
    const levels = def.levels ?? [];
    if (levels.length === 0) return def;
    const idx = Math.min(Math.max(b.level - 2, 0), levels.length - 1);
    return { ...def, ...levels[idx] };
  }

  private drawProgressBar(bottom: { x: number; y: number }, frac: number, color: number): void {
    const w = TILE_W * 0.55;
    this.gfx.fillStyle(0x000000, 0.55);
    this.gfx.fillRect(bottom.x - w / 2, bottom.y - 6, w, 4);
    this.gfx.fillStyle(color, 1);
    this.gfx.fillRect(bottom.x - w / 2, bottom.y - 6, w * frac, 4);
  }

  private drawHover(x: number, y: number): void {
    const poly = tilePolygon(x, y);
    if (this.selectedBuildId) {
      const occupied = this.buildings.some((b) => b.x === x && b.y === y);
      const color = occupied ? 0xef6f6f : 0x6ee7a0;
      this.gfx.fillStyle(color, 0.28);
      this.gfx.fillPoints(poly, true);
      this.gfx.lineStyle(2, color, 1);
      this.gfx.strokePoints([...poly, poly[0]], false);
    } else {
      this.gfx.fillStyle(0xffffff, 0.12);
      this.gfx.fillPoints(poly, true);
    }
  }
}

export { BOARD_WIDTH, BOARD_HEIGHT };
