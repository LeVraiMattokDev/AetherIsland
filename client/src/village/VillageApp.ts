import Phaser from "phaser";
import { api } from "../api";
import { mountAdminPanel } from "../admin/AdminPanel";
import {
  BuildingDef,
  CATEGORY_LABELS,
  EDITABLE_CATEGORIES,
  RESOURCE_LABELS,
  ResourceAmounts,
  VillageView,
} from "../types";
import { BOARD_HEIGHT, BOARD_WIDTH, IsoScene } from "./IsoScene";

export interface MeInfo {
  username: string;
  displayName: string;
  isAdmin: boolean;
}

const POLL_MS = 1500;

function resourceBarPct(value: number, cap: number): number {
  return cap > 0 ? Math.min(value / cap, 1) : 0;
}

function barColor(pct: number): string {
  if (pct < 0.6) return "var(--ok)";
  if (pct < 0.85) return "var(--gold)";
  return "var(--err)";
}

export function mountVillageApp(root: HTMLElement, me: MeInfo, onLogout: () => void): () => void {
  root.innerHTML = "";

  let village: VillageView | null = null;
  let defs: Record<string, BuildingDef> = {};
  let buildableByCategory: Record<string, string[]> = {};
  let selectedBuildId: string | null = null;
  let selectedIndex: number | null = null;
  let feedbackTimer: number | undefined;
  let loading = true;

  const screen = document.createElement("div");
  screen.className = "village-screen";

  const topbar = document.createElement("div");
  topbar.className = "topbar";

  const thStat = document.createElement("div");
  thStat.className = "stat th";
  thStat.innerHTML = '<span class="icon" style="display:inline-block;width:22px;height:22px;background:url(/assets/ui/icon-hdv.png) center/contain no-repeat;vertical-align:middle;margin-right:4px;"></span> HDV 1';

  // Resource row — CoC style
  const resRow = document.createElement("div");
  resRow.className = "res-row";

  const goldEl = document.createElement("div");
  goldEl.className = "res-item gold";
  goldEl.innerHTML = '<span class="icon gold"></span> 0';
  resRow.appendChild(goldEl);

  const elixirEl = document.createElement("div");
  elixirEl.className = "res-item elixir";
  elixirEl.innerHTML = '<span class="icon elixir"></span> 0';
  resRow.appendChild(elixirEl);

  const prodStat = statEl("prod");
  const dpsStat = statEl("dps");
  const workersStat = statEl("workers");

  topbar.append(thStat, resRow, prodStat, dpsStat, workersStat);

  const feedback = document.createElement("div");
  feedback.className = "feedback";
  topbar.appendChild(feedback);

  // Right side
  const rightSide = document.createElement("div");
  rightSide.className = "topbar-right";

  if (me.isAdmin) {
    const adminBtn = document.createElement("button");
    adminBtn.textContent = "🛠 Admin";
    adminBtn.addEventListener("click", () => {
      setLoadingUI(true);
      mountAdminPanel(document.body, async () => {
        const c = await api.catalog();
        defs = c.defs;
        buildableByCategory = c.buildableByCategory;
        rebuildCatalogSections();
        if (village) scene.setVillage(village.buildings, defs);
        setLoadingUI(false);
      });
    });
    rightSide.appendChild(adminBtn);
  }

  const userLabel = document.createElement("div");
  userLabel.className = "user-label";
  userLabel.textContent = "👤 " + me.displayName;
  rightSide.appendChild(userLabel);

  const logoutBtn = document.createElement("button");
  logoutBtn.textContent = "Déconnexion";
  logoutBtn.style.fontSize = "11px";
  logoutBtn.style.padding = "3px 8px";
  logoutBtn.addEventListener("click", async () => {
    await api.logout();
    onLogout();
  });
  rightSide.appendChild(logoutBtn);

  topbar.appendChild(rightSide);

  // Ajouter la topbar à l'écran
  screen.appendChild(topbar);

  const body = document.createElement("div");
  body.className = "body";
  screen.appendChild(body);

  const gameArea = document.createElement("div");
  gameArea.className = "game-area";
  body.appendChild(gameArea);

  const loadingOverlay = document.createElement("div");
  loadingOverlay.className = "loading-overlay";
  const loadingSpinner = document.createElement("div");
  loadingSpinner.className = "loading-spinner";
  loadingOverlay.appendChild(loadingSpinner);
  gameArea.appendChild(loadingOverlay);

  const gameContainer = document.createElement("div");
  gameContainer.style.width = `${BOARD_WIDTH}px`;
  gameContainer.style.height = `${BOARD_HEIGHT}px`;
  gameContainer.style.display = "none";
  gameArea.appendChild(gameContainer);

  const sidePanel = document.createElement("div");
  sidePanel.className = "side-panel";
  body.appendChild(sidePanel);

  root.appendChild(screen);

  const scene = new IsoScene({
    onPlaceRequest: (x, y) => void handlePlace(x, y),
    onCollectRequest: (index) => void handleCollectOrSelect(index),
    onCancelBuild: () => {
      if (selectedBuildId) {
        selectedBuildId = null;
        scene.setBuildMode(null);
        showFeedback("Construction annulée.", true);
        refreshBuildPanel();
      }
    },
  });

  const phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    parent: gameContainer,
    backgroundColor: "#0f1117",
    scene: [scene],
  });

  sidePanel.innerHTML = "";
  const title = document.createElement("h2");
  title.textContent = "CONSTRUCTION";
  sidePanel.appendChild(title);

  const hint = document.createElement("div");
  hint.className = "hint";
  hint.textContent = "Cliquez un bâtiment, puis une case. Clic droit pour annuler.";
  sidePanel.appendChild(hint);

  const catalogBox = document.createElement("div");
  sidePanel.appendChild(catalogBox);

  sidePanel.appendChild(document.createElement("hr"));
  const workersHead = document.createElement("h3");
  workersHead.textContent = "Ouvriers";
  sidePanel.appendChild(workersHead);
  const buyWorkerBtn = document.createElement("button");
  sidePanel.appendChild(buyWorkerBtn);
  buyWorkerBtn.addEventListener("click", () => void handleBuyWorker());

  sidePanel.appendChild(document.createElement("hr"));
  const activeHead = document.createElement("h3");
  activeHead.textContent = "En chantier";
  sidePanel.appendChild(activeHead);
  const activeBox = document.createElement("div");
  sidePanel.appendChild(activeBox);

  sidePanel.appendChild(document.createElement("hr"));
  const selHead = document.createElement("h3");
  selHead.textContent = "Bâtiment sélectionné";
  sidePanel.appendChild(selHead);
  const selectedLabel = document.createElement("div");
  selectedLabel.className = "selected-info";
  selectedLabel.textContent = "Aucun bâtiment sélectionné.";
  sidePanel.appendChild(selectedLabel);
  const upgradeBtn = document.createElement("button");
  upgradeBtn.textContent = "Améliorer";
  upgradeBtn.disabled = true;
  sidePanel.appendChild(upgradeBtn);
  upgradeBtn.addEventListener("click", () => void handleUpgrade());

  sidePanel.appendChild(document.createElement("hr"));
  const collectAllBtn = document.createElement("button");
  collectAllBtn.textContent = "Tout récolter";
  sidePanel.appendChild(collectAllBtn);
  collectAllBtn.addEventListener("click", () => void handleCollectAll());

  const cancelBtn = document.createElement("button");
  cancelBtn.textContent = "Arrêter la construction";
  cancelBtn.disabled = true;
  sidePanel.appendChild(cancelBtn);
  cancelBtn.addEventListener("click", () => {
    selectedBuildId = null;
    scene.setBuildMode(null);
    refreshBuildPanel();
  });

  // Floating build button (FAB) — CoC style
  const fab = document.createElement("button");
  fab.className = "build-fab";
  fab.textContent = "🔨";
  fab.addEventListener("click", () => {
    sidePanel.classList.toggle("open");
    fab.classList.toggle("active");
  });
  gameArea.appendChild(fab);

  // Close panel when clicking outside
  document.addEventListener("click", (e) => {
    const t = e.target as Node;
    if (sidePanel.classList.contains("open") &&
        !sidePanel.contains(t) && !fab.contains(t) &&
        !(t as HTMLElement).closest?.(".admin-overlay")) {
      sidePanel.classList.remove("open");
      fab.classList.remove("active");
    }
  });

  const buildButtons = new Map<string, HTMLButtonElement>();

  function setLoadingUI(on: boolean): void {
    loading = on;
    loadingOverlay.style.display = on ? "flex" : "none";
    gameContainer.style.display = on ? "none" : "block";
  }

  function rebuildCatalogSections(): void {
    catalogBox.innerHTML = "";
    buildButtons.clear();
    const thLevel = village?.townHallLevel ?? 1;
    for (const cat of EDITABLE_CATEGORIES) {
      const ids = buildableByCategory[cat] ?? [];
      if (ids.length === 0) continue;
      catalogBox.appendChild(document.createElement("hr"));
      const head = document.createElement("h3");
      head.textContent = CATEGORY_LABELS[cat] ?? cat;
      catalogBox.appendChild(head);
      for (const id of ids) {
        const def = defs[id];
        if (!def) continue;
        const required = def.requiredThLevel ?? 1;
        const locked = thLevel < required;

        const btn = document.createElement("button");
        btn.className = "build-btn";
        btn.addEventListener("click", () => {
          if (locked) return;
          selectedBuildId = selectedBuildId === id ? null : id;
          scene.setBuildMode(selectedBuildId);
          refreshBuildPanel();
        });
        buildButtons.set(id, btn);
        catalogBox.appendChild(btn);
      }
    }
    refreshBuildPanel();
  }

  function costText(cost?: ResourceAmounts): string {
    const parts: string[] = [];
    if (cost?.gold) parts.push(`${cost.gold} ${RESOURCE_LABELS.gold}`);
    if (cost?.elixir) parts.push(`${cost.elixir} ${RESOURCE_LABELS.elixir}`);
    return parts.length ? "Coût : " + parts.join(", ") : "Gratuit";
  }

  function refreshActiveWorks(): void {
    if (!village) return;
    activeBox.innerHTML = "";
    const works = village.buildings.filter((b) => b.timeLeft > 0 || b.upgradeTimeLeft > 0);
    if (works.length === 0) {
      const empty = document.createElement("div");
      empty.className = "hint";
      empty.textContent = "Aucun chantier en cours.";
      activeBox.appendChild(empty);
      return;
    }
    for (const b of works) {
      const def = defs[b.id];
      const name = def?.name ?? b.id;
      const isTh = b.id === "town_hall";
      const label = isTh ? `HDV niv.${b.level}` : `${name}`;
      const remaining = Math.max(b.timeLeft > 0 ? b.timeLeft : b.upgradeTimeLeft, 0);
      const row = document.createElement("div");
      row.className = "active-work-item";
      const info = document.createElement("div");
      info.className = "grow";
      info.textContent = b.timeLeft > 0 ? `${label} (chantier)` : `${label} → niv.${b.level + 1}`;
      const timeEl = document.createElement("div");
      timeEl.className = "time";
      timeEl.textContent = `${Math.ceil(remaining)}s`;
      row.append(info, timeEl);
      activeBox.appendChild(row);
    }
  }

  function refreshBuildPanel(): void {
    if (!village) return;
    const thLevel = village.townHallLevel;
    for (const [id, btn] of buildButtons) {
      const def = defs[id];
      if (!def) continue;
      const required = def.requiredThLevel ?? 1;
      const locked = thLevel < required;
      const placed = village.buildings.filter((b) => b.id === id).length;
      const maxCount = def.maxCount ?? 0;
      const needsWorker = (def.buildTime ?? 0) > 0;
      const noWorker = needsWorker && village.workersFree <= 0;
      const affordable = (def.cost?.gold ?? 0) <= village.gold && (def.cost?.elixir ?? 0) <= village.elixir;
      const full = placed >= maxCount;

      btn.innerHTML = "";
      const nameEl = document.createElement("div");
      const lockIcon = locked ? "🔒 " : "";
      nameEl.textContent = `${lockIcon}${def.name} (${placed}/${maxCount})`;
      const costEl = document.createElement("div");
      costEl.className = "cost";
      if (locked) {
        costEl.textContent = `Niveau HDV ${required} requis`;
        costEl.style.color = "var(--err)";
      } else {
        costEl.textContent = costText(def.cost) + (noWorker ? " — aucun ouvrier libre" : "");
        costEl.style.color = "";
      }
      btn.append(nameEl, costEl);

      btn.disabled = locked || full || !affordable || noWorker;
      btn.style.opacity = locked ? "0.45" : "";
      btn.classList.toggle("toggled", selectedBuildId === id);
    }
    cancelBtn.disabled = selectedBuildId === null;
    refreshWorkersPanel();
    refreshActiveWorks();
    refreshSelectedPanel();
  }

  function refreshWorkersPanel(): void {
    if (!village) return;
    if (village.nextWorkerCost < 0) {
      buyWorkerBtn.textContent = "Ouvriers au maximum (6)";
      buyWorkerBtn.disabled = true;
    } else {
      buyWorkerBtn.textContent = `Employer un ouvrier — ${village.nextWorkerCost} Or`;
      buyWorkerBtn.disabled = village.gold < village.nextWorkerCost;
    }
  }

  function refreshSelectedPanel(): void {
    if (!village || selectedIndex === null) {
      selectedLabel.textContent = "Aucun bâtiment sélectionné.";
      upgradeBtn.textContent = "Améliorer";
      upgradeBtn.disabled = true;
      return;
    }
    const b = village.buildings.find((x) => x.index === selectedIndex);
    if (!b) {
      selectedIndex = null;
      refreshSelectedPanel();
      return;
    }
    const def = defs[b.id];
    const name = def?.name ?? b.id;
    const isTh = b.id === "town_hall";
    selectedLabel.textContent = isTh
      ? `${name} — niveau ${b.level} (HDV)`
      : `${name} — niveau ${b.level}`;

    if (b.level >= b.maxLevel) {
      upgradeBtn.textContent = isTh ? "HDV au niveau maximum" : "Niveau maximum atteint";
      upgradeBtn.disabled = true;
      return;
    }
    const levels = def?.levels ?? [];
    const nextStats = levels[Math.min(b.level - 1, Math.max(levels.length - 1, 0))] ?? def;
    const noWorker = (nextStats?.buildTime ?? 0) > 0 && village.workersFree <= 0;
    const affordable =
      (nextStats?.cost?.gold ?? 0) <= village.gold && (nextStats?.cost?.elixir ?? 0) <= village.elixir;
    const underConstruction = b.timeLeft > 0;
    const upgrading = b.upgradeTimeLeft > 0;

    if (underConstruction) {
      upgradeBtn.textContent = "Chantier initial en cours";
      upgradeBtn.disabled = true;
    } else if (upgrading) {
      upgradeBtn.textContent = `Amélioration en cours (${Math.ceil(b.upgradeTimeLeft)}s)`;
      upgradeBtn.disabled = true;
    } else if (affordable && !noWorker) {
      const prefix = isTh ? "HDV -> niv. " : "Améliorer -> niv. ";
      upgradeBtn.textContent = `${prefix}${b.level + 1} (${costText(nextStats?.cost)}, ${nextStats?.buildTime ?? 0}s)`;
      upgradeBtn.disabled = false;
    } else {
      upgradeBtn.textContent = noWorker ? "Aucun ouvrier disponible" : "Ressources insuffisantes";
      upgradeBtn.disabled = true;
    }
  }

  // --- Actions --------------------------------------------------------------

  let floatingTexts: Array<{ el: HTMLElement; timer: number }> = [];

  function showFloatingText(x: number, y: number, text: string, color: string): void {
    const el = document.createElement("div");
    el.className = "floating-text";
    el.textContent = text;
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.color = color;
    gameArea.appendChild(el);
    const timer = window.setTimeout(() => {
      el.remove();
      floatingTexts = floatingTexts.filter((f) => f.el !== el);
    }, 1200);
    floatingTexts.push({ el, timer });
  }

  function showFeedback(text: string, ok: boolean): void {
    feedback.textContent = text;
    feedback.className = "feedback " + (ok ? "ok" : "err");
    window.clearTimeout(feedbackTimer);
    feedbackTimer = window.setTimeout(() => {
      feedback.textContent = "";
    }, 3000);
  }

  function applyVillage(v: VillageView): void {
    village = v;
    scene.setVillage(v.buildings, defs);
    updateTopbar();
    refreshBuildPanel();
  }

  function updateTopbar(): void {
    if (!village) return;
    thStat.innerHTML = `<span class="icon" style="display:inline-block;width:22px;height:22px;background:url(/assets/ui/icon-hdv.png) center/contain no-repeat;vertical-align:middle;margin-right:4px;"></span> HDV ${village.townHallLevel}`;
    goldEl.innerHTML = `<span class="icon gold"></span> ${Math.floor(village.gold)} / ${Math.floor(village.goldCapacity)}`;
    elixirEl.innerHTML = `<span class="icon elixir"></span> ${Math.floor(village.elixir)} / ${Math.floor(village.elixirCapacity)}`;
    prodStat.textContent = `+${Math.round(village.goldProdPerMin)}/min · +${Math.round(village.elixirProdPerMin)}/min`;
    dpsStat.textContent = `⚔ ${Math.round(village.dps)} DPS`;
    workersStat.innerHTML = `<span class="icon" style="display:inline-block;width:18px;height:18px;background:url(/assets/ui/icon-worker.png) center/contain no-repeat;vertical-align:middle;margin-right:2px;"></span> ${village.workersBusy}/${village.workers}`;
  }

  async function doAction<T>(action: () => Promise<T>, btn?: HTMLButtonElement): Promise<T> {
    if (btn) btn.classList.add("loading");
    try {
      return await action();
    } finally {
      if (btn) btn.classList.remove("loading");
    }
  }

  async function handlePlace(x: number, y: number): Promise<void> {
    if (!selectedBuildId) return;
    const def = defs[selectedBuildId];
    const res = await doAction(() => api.place(selectedBuildId!, x, y));
    if (res.ok && res.village) {
      const buildTime = def?.buildTime ?? 0;
      showFeedback(
        buildTime > 0 ? `${def?.name} en construction (${Math.ceil(buildTime)}s).` : `${def?.name} construit !`,
        true,
      );
      applyVillage(res.village);
    } else {
      showFeedback(res.error ?? "Impossible.", false);
    }
  }

  async function handleCollectOrSelect(index: number): Promise<void> {
    const res = await api.collect(index);
    if (!res.ok || !res.village) return;
    const got = res.got ?? {};
    if (got.gold || got.elixir) {
      const parts: string[] = [];
      let totalGold = 0;
      let totalElixir = 0;
      if (got.gold) {
        parts.push(`+${Math.round(got.gold)} ${RESOURCE_LABELS.gold}`);
        totalGold = got.gold;
      }
      if (got.elixir) {
        parts.push(`+${Math.round(got.elixir)} ${RESOURCE_LABELS.elixir}`);
        totalElixir = got.elixir;
      }
      showFeedback("Récolté : " + parts.join(", "), true);
      applyVillage(res.village);

      const b = res.village.buildings.find((x) => x.index === index);
      if (b) {
        const screen = scene.gridToScreen(b.x, b.y);
        if (screen) {
          if (totalGold > 0) showFloatingText(screen.x - 10, screen.y - 40, `+${Math.round(totalGold)}`, "#f2c14e");
          if (totalElixir > 0) showFloatingText(screen.x + 10, screen.y - 40, `+${Math.round(totalElixir)}`, "#c471ed");
        }
      }
      return;
    }
    selectedIndex = index;
    applyVillage(res.village);
    const b = res.village.buildings.find((x) => x.index === index);
    const def = b ? defs[b.id] : undefined;
    if (b && def) {
      const isTh = b.id === "town_hall";
      const prefix = isTh ? "HDV" : def.name;
      if (b.timeLeft > 0) {
        showFeedback(`${prefix} — en construction (${Math.ceil(b.timeLeft)}s restantes)`, true);
      } else if (b.upgradeTimeLeft > 0) {
        showFeedback(`${prefix} (niv. ${b.level}) — amélioration en cours (${Math.ceil(b.upgradeTimeLeft)}s restantes)`, true);
      } else {
        const thInfo = isTh ? ` (HDV niv.${b.level})` : "";
        showFeedback(`${def.name} (niv. ${b.level})${thInfo} — ${def.hp ?? 0} PV`, true);
      }
    }
  }

  async function handleCollectAll(): Promise<void> {
    const res = await doAction(() => api.collectAll());
    if (!res.ok || !res.village) return;
    const got = res.got ?? {};
    if (!got.gold && !got.elixir) {
      showFeedback("Rien à récolter pour l'instant.", false);
    } else {
      const parts: string[] = [];
      if (got.gold) parts.push(`+${Math.round(got.gold)} ${RESOURCE_LABELS.gold}`);
      if (got.elixir) parts.push(`+${Math.round(got.elixir)} ${RESOURCE_LABELS.elixir}`);
      showFeedback("Récolté : " + parts.join(", "), true);
    }
    applyVillage(res.village);
  }

  async function handleBuyWorker(): Promise<void> {
    const res = await doAction(() => api.buyWorker());
    if (res.ok && res.village) {
      showFeedback("Nouvel ouvrier employé !", true);
      applyVillage(res.village);
    } else {
      showFeedback(res.error ?? "Impossible.", false);
    }
  }

  async function handleUpgrade(): Promise<void> {
    if (selectedIndex === null) return;
    const res = await doAction(() => api.upgrade(selectedIndex!));
    if (res.ok && res.village) {
      const b = res.village.buildings.find((x) => x.index === selectedIndex);
      const isTh = b?.id === "town_hall";
      showFeedback(isTh ? "Amélioration de l'Hôtel de Ville lancée !" : "Amélioration lancée !", true);
      applyVillage(res.village);
    } else {
      showFeedback(res.error ?? "Impossible.", false);
    }
  }

  function statEl(cls: string): HTMLDivElement {
    const el = document.createElement("div");
    el.className = "stat " + cls;
    return el;
  }

  // --- Démarrage --------------------------------------------------------

  (async () => {
    const [catalogRes, villageRes] = await Promise.all([api.catalog(), api.village()]);
    defs = catalogRes.defs;
    buildableByCategory = catalogRes.buildableByCategory;
    rebuildCatalogSections();
    applyVillage(villageRes.village);
    setLoadingUI(false);
  })();

  const pollHandle = window.setInterval(async () => {
    const res = await api.village();
    if (res.ok) applyVillage(res.village);
  }, POLL_MS);

  return () => {
    window.clearInterval(pollHandle);
    phaserGame.destroy(true);
  };
}
