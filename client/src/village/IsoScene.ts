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
  TILE_H,
} from "./isoMath";
import { GRID_COLS, GRID_ROWS } from "../types";
import { buildingAssetUrl, tileAssetUrl } from "../assets";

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

type TextureSource = "builtin" | "admin" | "none";

export class IsoScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private visuals = new Map<number, BuildingVisual>();
  private loadingTextures = new Set<string>();
  private tileImages: Phaser.GameObjects.Image[][] = [];

  private buildings: BuildingInstanceView[] = [];
  private defs: Record<string, BuildingDef> = {};
  private fetchedAt = 0;

  /** Cache des sources de texture par ID de bâtiment */
  private textureCache = new Map<string, { key: string; source: TextureSource }>();

  private selectedBuildId: string | null = null;
  private hoverCell: { x: number; y: number } | null = null;

  private dragStartX = 0;
  private dragStartY = 0;
  private isDragging = false;
  private dragThreshold = 5;
  private camStartX = 0;
  private camStartY = 0;

  private tooltipEl: HTMLElement | null = null;

  // Zoom
  private minZoom = 0.4;
  private maxZoom = 2.0;
  private zoomSpeed = 0.001;
  private lastPinchDist = 0;

  constructor(private callbacks: IsoCallbacks) {
    super("iso");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#10141f");
    this.gfx = this.add.graphics();

    // Zoom initial centré
    this.cameras.main.setZoom(1);

    // Fond de décor (ciel, île volante, nuages)
    this.load.image("background", "/assets/textures/background.png");
    this.load.start();

    // Placer le fond une fois chargé
    this.load.once("complete", () => {
      if (this.textures.exists("background")) {
        this.add.image(BOARD_WIDTH / 2, BOARD_HEIGHT / 2, "background")
          .setDepth(-10)
          .setDisplaySize(BOARD_WIDTH, BOARD_HEIGHT);
      }
    });

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown()) {
        this.callbacks.onCancelBuild();
        return;
      }
      // Pinch start : si 2 doigts
      if (this.input.pointer1?.isDown && this.input.pointer2?.isDown) {
        this.lastPinchDist = Phaser.Math.Distance.Between(
          this.input.pointer1.x, this.input.pointer1.y,
          this.input.pointer2.x, this.input.pointer2.y,
        );
      }
      this.dragStartX = p.x;
      this.dragStartY = p.y;
      this.isDragging = false;
      this.camStartX = this.cameras.main.scrollX;
      this.camStartY = this.cameras.main.scrollY;
    });

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      // Pinch zoom
      if (this.input.pointer1?.isDown && this.input.pointer2?.isDown) {
        const dist = Phaser.Math.Distance.Between(
          this.input.pointer1.x, this.input.pointer1.y,
          this.input.pointer2.x, this.input.pointer2.y,
        );
        if (this.lastPinchDist > 0) {
          const delta = dist - this.lastPinchDist;
          this.adjustZoom(delta * 0.01);
        }
        this.lastPinchDist = dist;
        return;
      }
      const pointerDown = p.isDown && !p.rightButtonDown();
      if (pointerDown) {
        const dx = p.x - this.dragStartX;
        const dy = p.y - this.dragStartY;
        if (Math.abs(dx) > this.dragThreshold || Math.abs(dy) > this.dragThreshold) {
          this.isDragging = true;
          this.cameras.main.scrollX = this.camStartX - dx / this.cameras.main.zoom;
          this.cameras.main.scrollY = this.camStartY - dy / this.cameras.main.zoom;
        }
      }
      this.hoverCell = this.screenToGrid(p.x, p.y);
      this.updateTooltip(p);
    });

    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      // Si on relâche un doigt après un pinch, ne pas déclencher de clic
      const wasPinching = this.lastPinchDist > 0;
      this.lastPinchDist = 0;
      if (wasPinching || this.isDragging || p.rightButtonDown()) return;
      const cell = this.screenToGrid(p.x, p.y);
      if (cell) this.handleClick(cell.x, cell.y);
    });

    this.input.on("pointerout", () => {
      this.hoverCell = null;
      this.hideTooltip();
    });

    this.input.mouse?.disableContextMenu();

    // Molette de souris pour zoomer/dézoomer
    this.input.on("wheel", (_pointer: Phaser.Input.Pointer, _gos: any[], _dx: number, dy: number) => {
      this.adjustZoom(-dy * 0.001);
    });

    this.preloadTileTextures();
  }

  /** Ajuste le zoom en le clampant entre min et max */
  private adjustZoom(delta: number): void {
    const cam = this.cameras.main;
    const newZoom = Phaser.Math.Clamp(cam.zoom + delta * cam.zoom, this.minZoom, this.maxZoom);
    cam.setZoom(newZoom);
  }

  /** Pré-charge les textures de terrain et crée les images de tuiles */
  private preloadTileTextures(): void {
    for (let i = 0; i < 4; i++) {
      const url = tileAssetUrl(i);
      const key = `tile:${i}`;
      if (this.textures.exists(key)) continue;
      this.load.image(key, url);
    }
    // Pré-charge les éléments de décor
    const decorAssets = [
      ["decor:tree", "/assets/textures/tree.png"],
      ["decor:rock", "/assets/textures/rock.png"],
      ["decor:bush", "/assets/textures/bush.png"],
    ];
    for (const [key, url] of decorAssets) {
      if (!this.textures.exists(key)) this.load.image(key, url);
    }
    // Quand toutes les textures sont chargées, créer les images de tuiles + décor
    this.load.once("complete", () => {
      this.createTileImages();
      this.createDecor();
    });
    if (this.load.isLoading()) this.load.start();
  }

  /** Crée les images de tuiles une fois pour toutes (appelé après chargement) */
  private createTileImages(): void {
    if (this.tileImages.length > 0) return;

    for (let y = 0; y < GRID_ROWS; y++) {
      const row: Phaser.GameObjects.Image[] = [];
      for (let x = 0; x < GRID_COLS; x++) {
        const fromCenter = iso(x + 0.5, y + 0.5);
        const tileIdx = (x + y) % 4;
        const key = `tile:${tileIdx}`;
        if (!this.textures.exists(key)) continue;
        const img = this.add.image(fromCenter.x, fromCenter.y, key)
          .setDepth(0)
          .setDisplaySize(TILE_W, TILE_H);
        row.push(img);
      }
      this.tileImages.push(row);
    }
  }

  /** Place des éléments de décor (arbres, rochers, buissons) sur l'île */
  private createDecor(): void {
    const decorTypes = ["decor:tree", "decor:rock", "decor:bush"];
    const sizes: Record<string, { w: number; h: number }> = {
      "decor:tree": { w: 48, h: 48 },
      "decor:rock": { w: 36, h: 24 },
      "decor:bush": { w: 32, h: 24 },
    };

    // Positions possibles : bords + quelques cellules intérieures
    const positions: Array<{ x: number; y: number }> = [];

    // Bordures
    for (let x = 0; x < GRID_COLS; x++) {
      positions.push({ x, y: -1 });   // haut
      positions.push({ x, y: GRID_ROWS + 0 }); // bas
    }
    for (let y = 0; y < GRID_ROWS; y++) {
      positions.push({ x: -1, y });   // gauche
      positions.push({ x: GRID_COLS, y }); // droite
    }
    // coins supplémentaires
    positions.push({ x: -1, y: -1 });
    positions.push({ x: GRID_COLS, y: -1 });
    positions.push({ x: -1, y: GRID_ROWS });
    positions.push({ x: GRID_COLS, y: GRID_ROWS });

    for (const pos of positions) {
      const type = decorTypes[Math.floor(Math.random() * decorTypes.length)];
      const key = type;
      if (!this.textures.exists(key)) continue;
      const center = iso(pos.x + 0.5, pos.y + 0.5);
      const size = sizes[type];
      this.add.image(center.x, center.y, key)
        .setDepth(-1)
        .setDisplaySize(size.w, size.h);
    }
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
    if (!id) this.hideTooltip();
  }

  gridToScreen(gx: number, gy: number): { x: number; y: number } {
    const pt = iso(gx + 0.5, gy + 0.5);
    return {
      x: pt.x - this.cameras.main.scrollX,
      y: pt.y - this.cameras.main.scrollY,
    };
  }

  private screenToGrid(px: number, py: number): { x: number; y: number } | null {
    return gridFromScreen(px + this.cameras.main.scrollX, py + this.cameras.main.scrollY);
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
      const label = this.add.text(0, 0, "", { fontSize: "16px", color: "#ffffff" }).setOrigin(0.5);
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

  // --- Rendu principal -----------------------------------------------------

  private redraw(): void {
    this.gfx.clear();

    // Ligne subtile de grille par-dessus les textures
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const poly = tilePolygon(x, y);
        this.gfx.lineStyle(1, 0xffffff, 0.04);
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

    if (this.hoverCell) {
      if (this.selectedBuildId) {
        this.drawGhostPreview(this.hoverCell.x, this.hoverCell.y);
      }
      this.drawHover(this.hoverCell.x, this.hoverCell.y);
    }
  }

  private drawGhostPreview(x: number, y: number): void {
    const id = this.selectedBuildId;
    if (!id) return;
    const def = this.defs[id];
    if (!def) return;
    const occupied = this.buildings.some((b) => b.x === x && b.y === y);
    if (occupied) return;

    const poly = tilePolygon(x, y);
    const color = hexToNum(def.color);

    this.gfx.fillStyle(color, 0.2);
    this.gfx.fillPoints(poly, true);
    this.gfx.lineStyle(1, color, 0.3);
    this.gfx.strokePoints([...poly, poly[0]], false);

    const center = iso(x + 0.5, y + 0.5);
    this.gfx.fillStyle(0xffffff, 0.15);
    this.gfx.fillCircle(center.x, center.y, 12);
  }

  // --- Tooltip ---------------------------------------------------------------

  private updateTooltip(p: Phaser.Input.Pointer): void {
    if (this.selectedBuildId || this.isDragging) {
      this.hideTooltip();
      return;
    }
    const cell = this.screenToGrid(p.x, p.y);
    if (!cell) { this.hideTooltip(); return; }
    const b = this.buildings.find((bld) => bld.x === cell.x && bld.y === cell.y);
    if (!b) { this.hideTooltip(); return; }
    const def = this.defs[b.id];
    if (!def) { this.hideTooltip(); return; }

    const stats = this.statsForLevel(b, def);
    const pv = stats.hp ?? 0;
    const dps = stats.dps ?? 0;
    const prodParts: string[] = [];
    if (stats.produces?.gold) prodParts.push(`+${stats.produces.gold}/s Or`);
    if (stats.produces?.elixir) prodParts.push(`+${stats.produces.elixir}/s Éx`);
    const prodStr = prodParts.length ? prodParts.join(" ") : "";
    const isTh = b.id === "town_hall";
    const name = isTh ? `HDV (niv.${b.level})` : `${def.name} niv.${b.level}`;

    const lines = [`<div class="tt-name">${name}</div>`];
    if (pv > 0) lines.push(`<div class="tt-row"><span class="tt-label">PV</span><span class="tt-value">${pv}</span></div>`);
    if (dps > 0) lines.push(`<div class="tt-row"><span class="tt-label">DPS</span><span class="tt-value">${dps}</span></div>`);
    if (prodStr) lines.push(`<div class="tt-row"><span class="tt-label">Prod.</span><span class="tt-value">${prodStr}</span></div>`);
    if (stats.bufferCapacity && (b.bufGold > 0 || b.bufElixir > 0)) {
      const stored = b.bufGold + b.bufElixir;
      const pct = Math.round(stored / stats.bufferCapacity * 100);
      lines.push(`<div class="tt-row"><span class="tt-label">Réserve</span><span class="tt-value">${Math.floor(stored)}/${stats.bufferCapacity} (${pct}%)</span></div>`);
    }
    if (b.timeLeft > 0) lines.push(`<div class="tt-row"><span class="tt-label">Chantier</span><span class="tt-value">${Math.ceil(b.timeLeft)}s</span></div>`);
    if (b.upgradeTimeLeft > 0) lines.push(`<div class="tt-row"><span class="tt-label">Amélioration</span><span class="tt-value">${Math.ceil(b.upgradeTimeLeft)}s</span></div>`);

    this.showTooltip(p.x + 16, p.y - 10, lines.join(""));
  }

  private showTooltip(x: number, y: number, html: string): void {
    if (!this.tooltipEl) {
      this.tooltipEl = document.createElement("div");
      this.tooltipEl.className = "tooltip";
      document.body.appendChild(this.tooltipEl);
    }
    this.tooltipEl.innerHTML = html;
    this.tooltipEl.style.left = Math.min(x, window.innerWidth - 230) + "px";
    this.tooltipEl.style.top = Math.max(4, Math.min(y, window.innerHeight - 120)) + "px";
    this.tooltipEl.style.display = "block";
  }

  private hideTooltip(): void {
    if (this.tooltipEl) this.tooltipEl.style.display = "none";
  }

  // --- Rendu simplifié (2D isométrique) ------------------------------------

  private drawBuilding(b: BuildingInstanceView, elapsedSec: number): void {
    const def = this.defs[b.id];
    if (!def) return;

    const predTimeLeft = Math.max(0, b.timeLeft - elapsedSec);
    const underConstruction = predTimeLeft > 0;
    const predUpgradeLeft = underConstruction ? 0 : Math.max(0, b.upgradeTimeLeft - elapsedSec);
    const upgrading = !underConstruction && predUpgradeLeft > 0;

    const justCompleted = !underConstruction && b.timeLeft > 0 && predTimeLeft <= 0 && elapsedSec < 0.5;
    const justUpgraded = !underConstruction && !upgrading && b.upgradeTimeLeft > 0 && predUpgradeLeft <= 0 && elapsedSec < 0.5;

    const poly = tilePolygon(b.x, b.y);
    const color = hexToNum(def.color);
    const baseColor = underConstruction ? darken(color, 0.55) : color;

    // Base plate colorée (pas d'extrusion 3D)
    this.gfx.fillStyle(baseColor, 0.85);
    this.gfx.fillPoints(poly, true);
    this.gfx.lineStyle(1, darken(baseColor, 0.3), 0.6);
    this.gfx.strokePoints([...poly, poly[0]], false);

    // Ombre portée
    const shadowOfs = 4;
    const shadowPoly = poly.map((p) => ({ x: p.x + shadowOfs, y: p.y + shadowOfs }));
    this.gfx.fillStyle(0x000000, 0.15);
    this.gfx.fillPoints(shadowPoly, true);

    // Icône / image au centre
    const center = iso(b.x + 0.5, b.y + 0.5);

    const v = this.getVisual(b.index);
    const depth = 100 + b.x + b.y;
    v.label.setDepth(depth);
    v.badge.setDepth(depth);
    v.countdown.setDepth(depth);
    v.image.setDepth(depth);

    const alpha = underConstruction ? 0.65 : 1;
    this.drawFace(b.id, v, def, center, alpha);

    // Effet de fin de construction
    if (justCompleted || justUpgraded) {
      const cx = (poly[0].x + poly[2].x) / 2;
      const cy = (poly[0].y + poly[2].y) / 2;
      this.gfx.fillStyle(justCompleted ? 0x6ee7a0 : 0x8fd1ff, 0.35);
      this.gfx.fillCircle(cx, cy, 16 + elapsedSec * 30);
    }

    if (underConstruction || upgrading) {
      const totalTime = underConstruction ? (def.buildTime ?? 1) : this.nextLevelBuildTime(b, def);
      const remaining = underConstruction ? predTimeLeft : predUpgradeLeft;
      const frac = 1 - remaining / Math.max(totalTime, 0.01);
      this.drawProgressBar(poly[2], Math.min(Math.max(frac, 0), 1), underConstruction ? 0xf2c14e : 0x8fd1ff);
      v.countdown.setText(`${Math.ceil(remaining)}s`).setPosition(poly[2].x, poly[2].y - 10).setVisible(true);
      v.badge.setVisible(false);
    } else {
      v.countdown.setVisible(false);
      this.drawGauge(b, def, poly[2]);
      if (b.level > 1) {
        v.badge.setText(`N${b.level}`).setPosition(poly[0].x, poly[0].y + 8).setVisible(true);
      } else {
        v.badge.setVisible(false);
      }
    }
  }

  private resolveBuildingTexture(id: string, adminAsset?: string): { key: string; source: TextureSource } | undefined {
    const cached = this.textureCache.get(id);
    if (cached) return this.textures.exists(cached.key) ? cached : undefined;

    const builtinUrl = buildingAssetUrl(id);
    if (builtinUrl) {
      const builtinKey = `builtin:${id}`;
      if (this.textures.exists(builtinKey)) {
        const entry = { key: builtinKey, source: "builtin" as TextureSource };
        this.textureCache.set(id, entry);
        return entry;
      }
      if (!this.loadingTextures.has(builtinKey)) {
        this.loadingTextures.add(builtinKey);
        this.load.image(builtinKey, builtinUrl);
        if (!this.load.isLoading()) this.load.start();
      }
    }

    if (adminAsset) {
      const adminKey = `admin:${id}`;
      if (this.textures.exists(adminKey)) {
        const entry = { key: adminKey, source: "admin" as TextureSource };
        this.textureCache.set(id, entry);
        return entry;
      }
      if (!this.loadingTextures.has(adminKey)) {
        this.loadingTextures.add(adminKey);
        this.load.image(adminKey, adminAsset);
        if (!this.load.isLoading()) this.load.start();
      }
    }

    return undefined;
  }

  private drawFace(buildingId: string, v: BuildingVisual, def: BuildingDef, center: { x: number; y: number }, alpha: number): void {
    const tex = this.resolveBuildingTexture(buildingId, def.asset);
    if (tex && this.textures.exists(tex.key)) {
      v.image
        .setTexture(tex.key)
        .setPosition(center.x, center.y)
        .setDisplaySize(TILE_W * 0.85, TILE_W * 0.85)
        .setAlpha(alpha)
        .setVisible(true);
      v.label.setVisible(false);
      return;
    }
    if (def.asset && !this.loadingTextures.has(`admin:${buildingId}`)) {
      const adminKey = `admin:${buildingId}`;
      this.loadingTextures.add(adminKey);
      this.load.image(adminKey, def.asset);
      if (!this.load.isLoading()) this.load.start();
    }
    v.image.setVisible(false);
    v.label.setText(def.icon || "?").setPosition(center.x, center.y).setAlpha(alpha).setVisible(true);
  }

  private nextLevelBuildTime(b: BuildingInstanceView, def: BuildingDef): number {
    const levels = def.levels ?? [];
    const idx = Math.min(Math.max(b.level - 1, 0), Math.max(levels.length - 1, 0));
    return levels[idx]?.buildTime ?? def.buildTime ?? 1;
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
      this.gfx.fillStyle(color, 0.2);
      this.gfx.fillPoints(poly, true);
      this.gfx.lineStyle(2, color, 0.8);
      this.gfx.strokePoints([...poly, poly[0]], false);
    } else {
      this.gfx.fillStyle(0xffffff, 0.1);
      this.gfx.fillPoints(poly, true);
    }
  }
}

export { BOARD_WIDTH, BOARD_HEIGHT };
