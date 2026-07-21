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

export function mountVillageApp(root: HTMLElement, me: MeInfo, onLogout: () => void): () => void {
  root.innerHTML = "";

  let village: VillageView | null = null;
  let defs: Record<string, BuildingDef> = {};
  let buildableByCategory: Record<string, string[]> = {};
  let selectedBuildId: string | null = null;
  let selectedIndex: number | null = null;
  let feedbackTimer: number | undefined;

  // --- Structure DOM ---------------------------------------------------

  const screen = document.createElement("div");
  screen.className = "village-screen";

  const topbar = document.createElement("div");
  topbar.className = "topbar";
  screen.appendChild(topbar);

  const goldStat = statEl("gold");
  const elixirStat = statEl("elixir");
  const prodStat = statEl("prod");
  const dpsStat = statEl("dps");
  const workersStat = statEl("workers");
  topbar.append(goldStat, elixirStat, prodStat, dpsStat, workersStat);

  const feedback = document.createElement("div");
  feedback.className = "feedback";
  topbar.appendChild(feedback);

  if (me.isAdmin) {
    const adminBtn = document.createElement("button");
    adminBtn.textContent = "🛠 Admin";
    adminBtn.addEventListener("click", () => {
      mountAdminPanel(document.body, async () => {
        const c = await api.catalog();
        defs = c.defs;
        buildableByCategory = c.buildableByCategory;
        rebuildCatalogSections();
        if (village) scene.setVillage(village.buildings, defs);
      });
    });
    topbar.appendChild(adminBtn);
  }

  const userLabel = document.createElement("div");
  userLabel.className = "user-label";
  userLabel.textContent = "👤 " + me.displayName;
  topbar.appendChild(userLabel);

  const logoutBtn = document.createElement("button");
  logoutBtn.textContent = "Déconnexion";
  logoutBtn.addEventListener("click", async () => {
    await api.logout();
    onLogout();
  });
  topbar.appendChild(logoutBtn);

  const body = document.createElement("div");
  body.className = "body";
  screen.appendChild(body);

  const gameArea = document.createElement("div");
  gameArea.className = "game-area";
  body.appendChild(gameArea);

  const gameContainer = document.createElement("div");
  gameContainer.style.width = `${BOARD_WIDTH}px`;
  gameContainer.style.height = `${BOARD_HEIGHT}px`;
  gameArea.appendChild(gameContainer);

  const sidePanel = document.createElement("div");
  sidePanel.className = "side-panel";
  body.appendChild(sidePanel);

  root.appendChild(screen);

  // --- Phaser -------------------------------------------------------------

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

  new Phaser.Game({
    type: Phaser.AUTO,
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    parent: gameContainer,
    backgroundColor: "#10141f",
    scene: [scene],
  });

  // --- Panneau latéral : sections statiques ---------------------------------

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

  const buildButtons = new Map<string, HTMLButtonElement>();

  function rebuildCatalogSections(): void {
    catalogBox.innerHTML = "";
    buildButtons.clear();
    for (const cat of EDITABLE_CATEGORIES) {
      const ids = buildableByCategory[cat] ?? [];
      if (ids.length === 0) continue;
      catalogBox.appendChild(document.createElement("hr"));
      const head = document.createElement("h3");
      head.textContent = CATEGORY_LABELS[cat] ?? cat;
      catalogBox.appendChild(head);
      for (const id of ids) {
        const btn = document.createElement("button");
        btn.className = "build-btn";
        btn.addEventListener("click", () => {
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

  function refreshBuildPanel(): void {
    if (!village) return;
    for (const [id, btn] of buildButtons) {
      const def = defs[id];
      if (!def) continue;
      const placed = village.buildings.filter((b) => b.id === id).length;
      const maxCount = def.maxCount ?? 0;
      const needsWorker = (def.buildTime ?? 0) > 0;
      const noWorker = needsWorker && village.workersFree <= 0;
      const affordable = (def.cost?.gold ?? 0) <= village.gold && (def.cost?.elixir ?? 0) <= village.elixir;
      const full = placed >= maxCount;

      btn.innerHTML = "";
      const nameEl = document.createElement("div");
      nameEl.textContent = `${def.name} (${placed}/${maxCount})`;
      const costEl = document.createElement("div");
      costEl.className = "cost";
      costEl.textContent = costText(def.cost) + (noWorker ? " — aucun ouvrier libre" : "");
      btn.append(nameEl, costEl);

      btn.disabled = full || !affordable || noWorker;
      btn.classList.toggle("toggled", selectedBuildId === id);
    }
    cancelBtn.disabled = selectedBuildId === null;
    refreshWorkersPanel();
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
    selectedLabel.textContent = `${def?.name ?? b.id} — niveau ${b.level}`;

    if (b.level >= b.maxLevel) {
      upgradeBtn.textContent = "Niveau maximum atteint";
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
      upgradeBtn.textContent = `Améliorer -> niv. ${b.level + 1} (${costText(nextStats?.cost)}, ${nextStats?.buildTime ?? 0}s)`;
      upgradeBtn.disabled = false;
    } else {
      upgradeBtn.textContent = noWorker ? "Aucun ouvrier disponible" : "Ressources insuffisantes";
      upgradeBtn.disabled = true;
    }
  }

  // --- Actions --------------------------------------------------------------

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
    goldStat.textContent = `Or  ${Math.floor(village.gold)} / ${Math.floor(village.goldCapacity)}`;
    elixirStat.textContent = `Élixir  ${Math.floor(village.elixir)} / ${Math.floor(village.elixirCapacity)}`;
    prodStat.textContent = `Prod : +${Math.round(village.goldProdPerMin)} Or/min · +${Math.round(village.elixirProdPerMin)} Éx/min`;
    dpsStat.textContent = `Défense : ${Math.round(village.dps)} DPS`;
    workersStat.textContent = `👷 Ouvriers : ${village.workersBusy}/${village.workers} occupés`;
  }

  async function handlePlace(x: number, y: number): Promise<void> {
    if (!selectedBuildId) return;
    const def = defs[selectedBuildId];
    const res = await api.place(selectedBuildId, x, y);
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
      if (got.gold) parts.push(`+${Math.round(got.gold)} ${RESOURCE_LABELS.gold}`);
      if (got.elixir) parts.push(`+${Math.round(got.elixir)} ${RESOURCE_LABELS.elixir}`);
      showFeedback("Récolté : " + parts.join(", "), true);
      applyVillage(res.village);
      return;
    }
    selectedIndex = index;
    applyVillage(res.village);
    const b = res.village.buildings.find((x) => x.index === index);
    const def = b ? defs[b.id] : undefined;
    if (b && def) {
      if (b.timeLeft > 0) {
        showFeedback(`${def.name} — en construction (${Math.ceil(b.timeLeft)}s restantes)`, true);
      } else if (b.upgradeTimeLeft > 0) {
        showFeedback(`${def.name} (niv. ${b.level}) — amélioration en cours (${Math.ceil(b.upgradeTimeLeft)}s restantes)`, true);
      } else {
        showFeedback(`${def.name} (niv. ${b.level}) — ${def.hp ?? 0} PV`, true);
      }
    }
  }

  async function handleCollectAll(): Promise<void> {
    const res = await api.collectAll();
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
    const res = await api.buyWorker();
    if (res.ok && res.village) {
      showFeedback("Nouvel ouvrier employé !", true);
      applyVillage(res.village);
    } else {
      showFeedback(res.error ?? "Impossible.", false);
    }
  }

  async function handleUpgrade(): Promise<void> {
    if (selectedIndex === null) return;
    const res = await api.upgrade(selectedIndex);
    if (res.ok && res.village) {
      showFeedback("Amélioration lancée !", true);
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
  })();

  const pollHandle = window.setInterval(async () => {
    const res = await api.village();
    if (res.ok) applyVillage(res.village);
  }, POLL_MS);

  return () => window.clearInterval(pollHandle);
}
