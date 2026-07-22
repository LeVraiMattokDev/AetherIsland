import { api } from "../api";
import { BuildingDef, BuildingLevelStats, CATEGORY_LABELS, EDITABLE_CATEGORIES, RESOURCE_LABELS } from "../types";

interface StatSpec {
  key: keyof ReturnType<typeof emptyStatControls>;
  label: string;
  min: number;
  max: number;
  step: number;
  get: (s: BuildingLevelStats) => number;
}

const STAT_SPECS: StatSpec[] = [
  { key: "costGold", label: "Coût en or", min: 0, max: 200000, step: 10, get: (s) => s.cost?.gold ?? 0 },
  { key: "costElixir", label: "Coût en élixir", min: 0, max: 200000, step: 10, get: (s) => s.cost?.elixir ?? 0 },
  { key: "producesGold", label: "Production or / s", min: 0, max: 100, step: 0.05, get: (s) => s.produces?.gold ?? 0 },
  { key: "producesElixir", label: "Production élixir / s", min: 0, max: 100, step: 0.05, get: (s) => s.produces?.elixir ?? 0 },
  { key: "bufferCapacity", label: "Réserve interne (collecteur)", min: 0, max: 50000, step: 50, get: (s) => s.bufferCapacity ?? 0 },
  { key: "storageGold", label: "Capacité de stockage : or", min: 0, max: 500000, step: 100, get: (s) => s.storage?.gold ?? 0 },
  { key: "storageElixir", label: "Capacité de stockage : élixir", min: 0, max: 500000, step: 100, get: (s) => s.storage?.elixir ?? 0 },
  { key: "hp", label: "Points de vie", min: 1, max: 100000, step: 10, get: (s) => s.hp ?? 100 },
  { key: "dps", label: "Dégâts / s (défense)", min: 0, max: 1000, step: 1, get: (s) => s.dps ?? 0 },
  { key: "atkRange", label: "Portée (cases, défense)", min: 0, max: 20, step: 0.5, get: (s) => s.atkRange ?? 0 },
  { key: "buildTime", label: "Temps de chantier/amélioration (s)", min: 0, max: 3600, step: 1, get: (s) => s.buildTime ?? 10 },
];

function emptyStatControls() {
  return {
    costGold: null as HTMLInputElement | null,
    costElixir: null as HTMLInputElement | null,
    producesGold: null as HTMLInputElement | null,
    producesElixir: null as HTMLInputElement | null,
    bufferCapacity: null as HTMLInputElement | null,
    storageGold: null as HTMLInputElement | null,
    storageElixir: null as HTMLInputElement | null,
    hp: null as HTMLInputElement | null,
    dps: null as HTMLInputElement | null,
    atkRange: null as HTMLInputElement | null,
    buildTime: null as HTMLInputElement | null,
  };
}
type StatControls = ReturnType<typeof emptyStatControls>;

function buildStatForm(container: HTMLElement, initial: BuildingLevelStats): StatControls {
  const controls = emptyStatControls();
  const grid = document.createElement("div");
  grid.className = "stat-grid";
  container.appendChild(grid);
  for (const spec of STAT_SPECS) {
    const label = document.createElement("label");
    label.textContent = spec.label;
    grid.appendChild(label);
    const input = document.createElement("input");
    input.type = "number";
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    input.value = String(spec.get(initial));
    grid.appendChild(input);
    (controls as Record<string, HTMLInputElement>)[spec.key] = input;
  }
  return controls;
}

function collectStatForm(controls: StatControls): BuildingLevelStats {
  const v = (el: HTMLInputElement | null) => Number(el?.value ?? 0);
  return {
    cost: { gold: v(controls.costGold), elixir: v(controls.costElixir) },
    produces: { gold: v(controls.producesGold), elixir: v(controls.producesElixir) },
    bufferCapacity: v(controls.bufferCapacity),
    storage: { gold: v(controls.storageGold), elixir: v(controls.storageElixir) },
    hp: v(controls.hp),
    dps: v(controls.dps),
    atkRange: v(controls.atkRange),
    buildTime: v(controls.buildTime),
  };
}

function shortCost(cost?: { gold?: number; elixir?: number }): string {
  const parts: string[] = [];
  if (cost?.gold) parts.push(`${cost.gold} ${RESOURCE_LABELS.gold}`);
  if (cost?.elixir) parts.push(`${cost.elixir} ${RESOURCE_LABELS.elixir}`);
  return parts.length ? parts.join(", ") : "gratuit";
}

function field(labelText: string, control: HTMLElement): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "field";
  const label = document.createElement("label");
  label.textContent = labelText;
  wrap.append(label, control);
  return wrap;
}

const ID_RE = /^[a-z][a-z0-9_]*$/;

// --- Onglets ----------------------------------------------------------------

type TabId = "buildings" | "users" | "villages";

export function mountAdminPanel(root: HTMLElement, onClose: () => void | Promise<void>): void {
  const overlay = document.createElement("div");
  overlay.className = "admin-overlay";

  const box = document.createElement("div");
  box.className = "admin-box";
  overlay.appendChild(box);

  const header = document.createElement("div");
  header.className = "admin-header";
  const headerTitle = document.createElement("h2");
  headerTitle.textContent = "🛠 Panneau Admin";
  const closeBtn = document.createElement("button");
  closeBtn.textContent = "Fermer";
  header.append(headerTitle, closeBtn);
  box.appendChild(header);

  const tabBar = document.createElement("div");
  tabBar.className = "admin-tabs";
  box.appendChild(tabBar);

  const body = document.createElement("div");
  body.className = "admin-body";
  box.appendChild(body);

  root.appendChild(overlay);

  closeBtn.addEventListener("click", async () => {
    overlay.remove();
    await onClose();
  });

  let currentTab: TabId = "buildings";

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "buildings", label: "Bâtiments" },
    { id: "users", label: "Utilisateurs" },
    { id: "villages", label: "Villages" },
  ];

  for (const t of tabs) {
    const btn = document.createElement("button");
    btn.textContent = t.label;
    btn.dataset.tab = t.id;
    btn.addEventListener("click", () => switchTab(t.id));
    tabBar.appendChild(btn);
  }

  function switchTab(tabId: TabId): void {
    currentTab = tabId;
    body.innerHTML = "";
    tabBar.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", (btn as HTMLButtonElement).dataset.tab === tabId);
    });
    switch (tabId) {
      case "buildings":
        renderBuildingsTab(body);
        break;
      case "users":
        renderUsersTab(body);
        break;
      case "villages":
        renderVillagesTab(body);
        break;
    }
  }

  switchTab("buildings");

  // ======================== ONGLET BÂTIMENTS ========================

  function renderBuildingsTab(container: HTMLElement): void {
    const listBox = document.createElement("div");
    listBox.className = "admin-list";
    container.appendChild(listBox);

    const formBox = document.createElement("div");
    formBox.className = "admin-form";
    container.appendChild(formBox);

    let selectedId = "";
    let isNew = false;
    let levels: BuildingLevelStats[] = [];
    let assetUrl = "";
    let pendingAssetFile: File | null = null;

    let statControls: StatControls | null = null;
    let idInput: HTMLInputElement;
    let nameInput: HTMLInputElement;
    let categorySelect: HTMLSelectElement;
    let iconInput: HTMLInputElement;
    let maxCountInput: HTMLInputElement;
    let colorInput: HTMLInputElement;
    let assetPreview: HTMLDivElement;
    let levelsBox: HTMLDivElement;
    let formMessage: HTMLDivElement;

    function updateAssetPreview(): void {
      if (pendingAssetFile) {
        assetPreview.style.backgroundImage = `url(${URL.createObjectURL(pendingAssetFile)})`;
      } else if (assetUrl) {
        assetPreview.style.backgroundImage = `url(${assetUrl})`;
      } else {
        assetPreview.style.backgroundImage = "none";
      }
    }

    async function refreshList(): Promise<void> {
      listBox.innerHTML = "";
      const newBtn = document.createElement("button");
      newBtn.textContent = "+ Nouveau bâtiment";
      newBtn.addEventListener("click", () => selectNew());
      listBox.appendChild(newBtn);
      listBox.appendChild(document.createElement("hr"));

      const res = await api.adminList();
      for (const b of res.buildings) {
        const row = document.createElement("button");
        row.textContent = b.def.name + (b.isBuiltin ? "" : " (perso)");
        row.classList.toggle("toggled", b.id === selectedId && !isNew);
        row.addEventListener("click", () => void selectExisting(b.id));
        listBox.appendChild(row);
      }
    }

    function selectNew(): void {
      selectedId = "";
      isNew = true;
      levels = [];
      assetUrl = "";
      pendingAssetFile = null;
      loadForm({
        name: "Nouveau bâtiment",
        category: "resource",
        maxCount: 5,
        cost: { gold: 100 },
        hp: 200,
        buildTime: 10,
        color: "#6f7a8a",
        icon: "Nv",
      });
      void refreshList();
    }

    async function selectExisting(id: string): Promise<void> {
      selectedId = id;
      isNew = false;
      const res = await api.adminList();
      const found = res.buildings.find((b) => b.id === id);
      if (!found) return;
      levels = [...(found.def.levels ?? [])];
      assetUrl = found.def.asset ?? "";
      pendingAssetFile = null;
      loadForm(found.def);
      void refreshList();
    }

    function loadForm(def: Partial<BuildingDef>): void {
      formBox.innerHTML = "";

      const heading = document.createElement("h3");
      heading.style.color = "var(--gold)";
      heading.textContent = isNew ? "Nouveau bâtiment" : "Modifier : " + (def.name ?? selectedId);
      formBox.appendChild(heading);

      idInput = document.createElement("input");
      idInput.value = isNew ? "" : selectedId;
      idInput.disabled = !isNew;
      idInput.placeholder = "ex : tour_de_pierre";
      formBox.appendChild(field("Identifiant (unique, minuscules/chiffres/_)", idInput));

      nameInput = document.createElement("input");
      nameInput.value = def.name ?? "";
      formBox.appendChild(field("Nom affiché", nameInput));

      categorySelect = document.createElement("select");
      for (const cat of EDITABLE_CATEGORIES) {
        const opt = document.createElement("option");
        opt.value = cat;
        opt.textContent = CATEGORY_LABELS[cat] ?? cat;
        if (cat === def.category) opt.selected = true;
        categorySelect.appendChild(opt);
      }
      formBox.appendChild(field("Catégorie", categorySelect));

      iconInput = document.createElement("input");
      iconInput.value = def.icon ?? "";
      iconInput.maxLength = 6;
      formBox.appendChild(field("Icône (texte court, utilisé si aucune image)", iconInput));

      maxCountInput = document.createElement("input");
      maxCountInput.type = "number";
      maxCountInput.min = "1";
      maxCountInput.max = "50";
      maxCountInput.value = String(def.maxCount ?? 1);
      formBox.appendChild(field("Nombre maximum sur le village", maxCountInput));

      colorInput = document.createElement("input");
      colorInput.type = "color";
      colorInput.value = def.color ?? "#888888";
      formBox.appendChild(field("Couleur (utilisée si aucune image)", colorInput));

      const assetRow = document.createElement("div");
      assetRow.className = "asset-row";
      assetPreview = document.createElement("div");
      assetPreview.className = "asset-preview";
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/png,image/jpeg,image/webp,image/bmp";
      fileInput.addEventListener("change", () => {
        pendingAssetFile = fileInput.files?.[0] ?? null;
        updateAssetPreview();
      });
      const clearBtn = document.createElement("button");
      clearBtn.textContent = "Retirer l'image";
      clearBtn.addEventListener("click", () => {
        assetUrl = "";
        pendingAssetFile = null;
        fileInput.value = "";
        updateAssetPreview();
      });
      assetRow.append(assetPreview, fileInput, clearBtn);
      formBox.appendChild(field("Image du bâtiment (facultatif)", assetRow));
      updateAssetPreview();

      formBox.appendChild(document.createElement("hr"));
      const statHead = document.createElement("h3");
      statHead.textContent = "Statistiques du niveau 1";
      formBox.appendChild(statHead);
      statControls = buildStatForm(formBox, def);

      formBox.appendChild(document.createElement("hr"));
      const levelsHead = document.createElement("h3");
      levelsHead.textContent = "Niveaux d'amélioration supplémentaires";
      formBox.appendChild(levelsHead);
      levelsBox = document.createElement("div");
      formBox.appendChild(levelsBox);
      refreshLevelsBox();

      const addLevelBtn = document.createElement("button");
      addLevelBtn.textContent = "+ Ajouter un niveau";
      addLevelBtn.addEventListener("click", () => openLevelEditor(-1));
      formBox.appendChild(addLevelBtn);

      formBox.appendChild(document.createElement("hr"));
      const actions = document.createElement("div");
      actions.style.display = "flex";
      actions.style.gap = "8px";
      const saveBtn = document.createElement("button");
      saveBtn.className = "primary";
      saveBtn.textContent = "Enregistrer";
      saveBtn.addEventListener("click", () => void saveBuilding());
      actions.appendChild(saveBtn);
      if (!isNew && def.category !== "core") {
        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "Supprimer ce bâtiment";
        deleteBtn.addEventListener("click", () => void deleteBuilding());
        actions.appendChild(deleteBtn);
      }
      formBox.appendChild(actions);

      formMessage = document.createElement("div");
      formMessage.className = "form-message";
      formBox.appendChild(formMessage);
    }

    function refreshLevelsBox(): void {
      levelsBox.innerHTML = "";
      if (levels.length === 0) {
        const empty = document.createElement("div");
        empty.className = "hint";
        empty.textContent = "Aucun niveau supplémentaire : le bâtiment reste au niveau 1.";
        levelsBox.appendChild(empty);
        return;
      }
      levels.forEach((lvl, i) => {
        const row = document.createElement("div");
        row.className = "level-row";
        const info = document.createElement("div");
        info.className = "grow";
        info.textContent = `Niveau ${i + 2} — ${shortCost(lvl.cost)}, ${lvl.buildTime ?? 0}s, ${lvl.hp ?? 0} PV, ${lvl.dps ?? 0} DPS`;
        const editBtn = document.createElement("button");
        editBtn.textContent = "Modifier";
        editBtn.addEventListener("click", () => openLevelEditor(i));
        const delBtn = document.createElement("button");
        delBtn.textContent = "Suppr.";
        delBtn.addEventListener("click", () => {
          levels.splice(i, 1);
          refreshLevelsBox();
        });
        row.append(info, editBtn, delBtn);
        levelsBox.appendChild(row);
      });
    }

    function openLevelEditor(index: number): void {
      const base: BuildingLevelStats = index >= 0 ? levels[index] : (levels[levels.length - 1] ?? (statControls ? collectStatForm(statControls) : {}));

      const sub = document.createElement("div");
      sub.className = "admin-overlay";
      const subBox = document.createElement("div");
      subBox.className = "admin-box";
      subBox.style.width = "460px";
      subBox.style.height = "auto";
      sub.appendChild(subBox);

      const subHeader = document.createElement("div");
      subHeader.className = "admin-header";
      const subTitle = document.createElement("h2");
      subTitle.textContent = `Niveau ${index >= 0 ? index + 2 : levels.length + 2}`;
      subHeader.appendChild(subTitle);
      subBox.appendChild(subHeader);

      const subForm = document.createElement("div");
      subForm.className = "admin-form";
      subBox.appendChild(subForm);
      const subControls = buildStatForm(subForm, base);

      const actions = document.createElement("div");
      actions.style.display = "flex";
      actions.style.gap = "8px";
      const saveBtn = document.createElement("button");
      saveBtn.className = "primary";
      saveBtn.textContent = "Enregistrer le niveau";
      saveBtn.addEventListener("click", () => {
        const stats = collectStatForm(subControls);
        if (index >= 0) levels[index] = stats;
        else levels.push(stats);
        sub.remove();
        refreshLevelsBox();
      });
      const cancelBtn = document.createElement("button");
      cancelBtn.textContent = "Annuler";
      cancelBtn.addEventListener("click", () => sub.remove());
      actions.append(saveBtn, cancelBtn);
      subForm.appendChild(actions);

      document.body.appendChild(sub);
    }

    async function saveBuilding(): Promise<void> {
      let id = selectedId;
      if (isNew) {
        const raw = idInput.value.trim().toLowerCase().replace(/\s+/g, "_");
        if (!ID_RE.test(raw)) {
          formMessage.textContent = "Identifiant invalide (lettres minuscules, chiffres, _ ; doit commencer par une lettre).";
          formMessage.classList.add("err");
          return;
        }
        id = raw;
      }
      if (!nameInput.value.trim()) {
        formMessage.textContent = "Indiquez un nom.";
        formMessage.classList.add("err");
        return;
      }

      let finalAsset = assetUrl;
      if (pendingAssetFile) {
        const uploaded = await api.adminUploadAsset(id, pendingAssetFile);
        if (!uploaded.ok || !uploaded.url) {
          formMessage.textContent = uploaded.error ?? "Échec de l'import de l'image.";
          formMessage.classList.add("err");
          return;
        }
        finalAsset = uploaded.url;
      }

      const def = {
        name: nameInput.value.trim(),
        category: categorySelect.value,
        maxCount: Number(maxCountInput.value),
        icon: iconInput.value.trim(),
        color: colorInput.value,
        asset: finalAsset,
        levels,
        ...collectStatForm(statControls!),
      };

      const res = await api.adminSave(id, def);
      if (!res.ok) {
        formMessage.textContent = res.error ?? "Erreur à l'enregistrement.";
        formMessage.classList.remove("ok");
        formMessage.classList.add("err");
        return;
      }
      selectedId = id;
      isNew = false;
      assetUrl = finalAsset;
      pendingAssetFile = null;
      formMessage.textContent = "Bâtiment enregistré.";
      formMessage.classList.remove("err");
      formMessage.classList.add("ok");
      void refreshList();
    }

    async function deleteBuilding(): Promise<void> {
      if (!selectedId) return;
      const res = await api.adminDelete(selectedId);
      if (!res.ok) {
        formMessage.textContent = res.error ?? "Suppression impossible.";
        formMessage.classList.add("err");
        return;
      }
      selectedId = "";
      isNew = false;
      formBox.innerHTML = "";
      void refreshList();
    }

    void refreshList();
  }

  // ======================== ONGLET UTILISATEURS ========================

  async function renderUsersTab(container: HTMLElement): Promise<void> {
    container.innerHTML = "<p class='hint'>Chargement...</p>";

    const res = await api.adminUsers();
    if (!res.ok || !res.users) {
      container.innerHTML = "<p class='hint' style='color:var(--err)'>Erreur de chargement.</p>";
      return;
    }

    container.innerHTML = "";

    const tableWrap = document.createElement("div");
    tableWrap.style.flex = "1";
    tableWrap.style.overflowY = "auto";
    container.appendChild(tableWrap);

    const table = document.createElement("table");
    table.className = "admin-table";
    const thead = document.createElement("thead");
    thead.innerHTML = "<tr><th>ID</th><th>Pseudo</th><th>Nom affiché</th><th>Rôle</th><th>Inscrit le</th><th>Actions</th></tr>";
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    table.appendChild(tbody);

    for (const u of res.users) {
      const tr = document.createElement("tr");
      const date = new Date(u.createdAt).toLocaleDateString("fr-FR");

      const roleCell = document.createElement("td");
      roleCell.textContent = u.role === "admin" ? "Admin" : "Joueur";
      roleCell.className = u.role === "admin" ? "role-admin" : "role-player";

      const actions = document.createElement("td");
      actions.className = "actions";
      const toggleBtn = document.createElement("button");
      toggleBtn.textContent = u.role === "admin" ? "Rétrograder" : "Promouvoir admin";
      toggleBtn.addEventListener("click", async () => {
        const newRole = u.role === "admin" ? "player" : "admin";
        const upRes = await api.adminUserUpdate(u.id, { role: newRole });
        if (upRes.ok) renderUsersTab(container);
      });
      actions.appendChild(toggleBtn);

      if (u.username !== "matt0k") {
        const delBtn = document.createElement("button");
        delBtn.textContent = "Supprimer";
        delBtn.style.color = "var(--err)";
        delBtn.addEventListener("click", async () => {
          if (!confirm(`Supprimer définitivement "${u.displayName}" (${u.username}) ?\nSon village et sa session seront effacés.`)) return;
          const delRes = await api.adminUserDelete(u.id);
          if (delRes.ok) renderUsersTab(container);
        });
        actions.appendChild(delBtn);
      } else {
        const badge = document.createElement("span");
        badge.className = "hint";
        badge.textContent = " (admin principal)";
        actions.appendChild(badge);
      }

      tr.innerHTML = `<td>${u.id}</td><td>${u.username}</td><td>${u.displayName}</td>`;
      tr.appendChild(roleCell);
      tr.innerHTML += `<td>${date}</td>`;
      tr.appendChild(actions);
      tbody.appendChild(tr);
    }

    tableWrap.appendChild(table);
  }

  // ======================== ONGLET VILLAGES ========================

  async function renderVillagesTab(container: HTMLElement): Promise<void> {
    container.innerHTML = "";

    const listBox = document.createElement("div");
    listBox.className = "admin-list";
    container.appendChild(listBox);

    const detailBox = document.createElement("div");
    detailBox.className = "admin-form";
    detailBox.innerHTML = "<p class='hint'>Sélectionnez un village.</p>";
    container.appendChild(detailBox);

    listBox.innerHTML = "<p class='hint'>Chargement...</p>";

    const listRes = await api.adminVillages();
    if (!listRes.ok || !listRes.villages) {
      listBox.innerHTML = "<p class='hint' style='color:var(--err)'>Erreur de chargement.</p>";
      return;
    }

    listBox.innerHTML = "";
    for (const v of listRes.villages) {
      const btn = document.createElement("button");
      btn.textContent = `${v.displayName} (@${v.username})`;
      btn.addEventListener("click", () => {
        listBox.querySelectorAll(".toggled").forEach((el) => el.classList.remove("toggled"));
        btn.classList.add("toggled");
        renderVillageDetail(detailBox, v.userId, listBox);
      });
      listBox.appendChild(btn);
    }
  }

  async function renderVillageDetail(detailBox: HTMLElement, userId: number, listBox: HTMLElement): Promise<void> {
    detailBox.innerHTML = "<p class='hint'>Chargement...</p>";

    const res = await api.adminVillageGet(userId);
    if (!res.ok || !res.village) {
      detailBox.innerHTML = "<p class='hint' style='color:var(--err)'>Erreur de chargement.</p>";
      return;
    }

    const v = res.village;
    detailBox.innerHTML = "";

    const h3 = document.createElement("h3");
    h3.style.color = "var(--gold)";
    h3.textContent = `Village #${userId}`;
    detailBox.appendChild(h3);

    const goldInput = document.createElement("input");
    goldInput.type = "number";
    goldInput.min = "0";
    goldInput.value = String(Math.floor(v.gold));

    const elixirInput = document.createElement("input");
    elixirInput.type = "number";
    elixirInput.min = "0";
    elixirInput.value = String(Math.floor(v.elixir));

    const workersInput = document.createElement("input");
    workersInput.type = "number";
    workersInput.min = "0";
    workersInput.max = "6";
    workersInput.value = String(v.workers);

    detailBox.appendChild(field("Or", goldInput));
    detailBox.appendChild(field("Élixir", elixirInput));
    detailBox.appendChild(field("Ouvriers", workersInput));

    const saveBtn = document.createElement("button");
    saveBtn.className = "primary";
    saveBtn.textContent = "Enregistrer les ressources";
    saveBtn.addEventListener("click", async () => {
      await api.adminVillageUpdate(userId, {
        gold: Number(goldInput.value),
        elixir: Number(elixirInput.value),
        workers: Number(workersInput.value),
      });
      saveBtn.textContent = "✓ Enregistré";
      setTimeout(() => { saveBtn.textContent = "Enregistrer les ressources"; }, 2000);
      refreshVillageList(listBox);
    });
    detailBox.appendChild(saveBtn);

    const addRow = document.createElement("div");
    addRow.style.display = "flex";
    addRow.style.gap = "4px";
    addRow.style.marginTop = "4px";
    const addGoldInput = document.createElement("input");
    addGoldInput.type = "number";
    addGoldInput.min = "0";
    addGoldInput.placeholder = "Or à ajouter";
    addGoldInput.style.width = "120px";
    const addElixirInput = document.createElement("input");
    addElixirInput.type = "number";
    addElixirInput.min = "0";
    addElixirInput.placeholder = "Élixir à ajouter";
    addElixirInput.style.width = "120px";
    const addBtn = document.createElement("button");
    addBtn.textContent = "Ajouter ressources";
    addBtn.addEventListener("click", async () => {
      const ag = Number(addGoldInput.value) || 0;
      const ae = Number(addElixirInput.value) || 0;
      if (ag <= 0 && ae <= 0) return;
      const addRes = await api.adminVillageAddResources(userId, ag, ae);
      if (addRes.ok) {
        goldInput.value = String(Math.floor(Number(goldInput.value) + ag));
        elixirInput.value = String(Math.floor(Number(elixirInput.value) + ae));
        addGoldInput.value = "";
        addElixirInput.value = "";
        refreshVillageList(listBox);
      }
    });
    addRow.append(addGoldInput, addElixirInput, addBtn);
    detailBox.appendChild(addRow);

    detailBox.appendChild(document.createElement("hr"));
    const bHead = document.createElement("h3");
    bHead.textContent = `Bâtiments (${v.buildings.length})`;
    detailBox.appendChild(bHead);

    const catalogRes = await api.catalog();
    const defs = catalogRes.defs ?? {};

    for (let i = 0; i < v.buildings.length; i++) {
      const b = v.buildings[i];
      const def = defs[b.id];
      const name = def?.name ?? b.id;
      const pending = b.timeLeft > 0 ? " (chantier)" : b.upgradeTimeLeft > 0 ? " (amélioration)" : "";
      const row = document.createElement("div");
      row.className = "level-row";
      const info = document.createElement("div");
      info.className = "grow";
      info.textContent = `${name} — x:${b.x} y:${b.y} — niv.${b.level}${pending}`;
      row.appendChild(info);
      if (b.id !== "town_hall") {
        const removeBtn = document.createElement("button");
        removeBtn.textContent = "Retirer";
        removeBtn.style.color = "var(--err)";
        removeBtn.addEventListener("click", async () => {
          if (!confirm(`Retirer ${name} du village #${userId} ?`)) return;
          const remRes = await api.adminVillageRemoveBuilding(userId, i);
          if (remRes.ok) renderVillageDetail(detailBox, userId, listBox);
        });
        row.appendChild(removeBtn);
      } else {
        const badge = document.createElement("span");
        badge.className = "hint";
        badge.textContent = " (HDV)";
        row.appendChild(badge);
      }
      detailBox.appendChild(row);
    }

    detailBox.appendChild(document.createElement("hr"));
    const ph3 = document.createElement("h3");
    ph3.textContent = "Ajouter un bâtiment";
    detailBox.appendChild(ph3);

    const placeRow = document.createElement("div");
    placeRow.style.display = "flex";
    placeRow.style.gap = "4px";
    placeRow.style.flexWrap = "wrap";
    placeRow.style.alignItems = "flex-end";

    const idSelect = document.createElement("select");
    idSelect.style.minWidth = "180px";
    const ids = Object.keys(defs).sort();
    for (const bid of ids) {
      if (defs[bid].category === "core") continue;
      const opt = document.createElement("option");
      opt.value = bid;
      opt.textContent = defs[bid].name;
      idSelect.appendChild(opt);
    }

    const pxInput = document.createElement("input");
    pxInput.type = "number";
    pxInput.min = "0";
    pxInput.max = "11";
    pxInput.value = "0";
    pxInput.placeholder = "X";
    pxInput.style.width = "60px";

    const pyInput = document.createElement("input");
    pyInput.type = "number";
    pyInput.min = "0";
    pyInput.max = "8";
    pyInput.value = "0";
    pyInput.placeholder = "Y";
    pyInput.style.width = "60px";

    const placeBtn = document.createElement("button");
    placeBtn.textContent = "Placer";
    placeBtn.addEventListener("click", async () => {
      const bid = idSelect.value;
      const px = Number(pxInput.value);
      const py = Number(pyInput.value);
      const placeRes = await api.adminVillagePlaceBuilding(userId, bid, px, py);
      if (placeRes.ok) {
        renderVillageDetail(detailBox, userId, listBox);
      }
    });

    placeRow.append(idSelect, pxInput, pyInput, placeBtn);
    detailBox.appendChild(placeRow);
  }

  function refreshVillageList(listBox: HTMLElement): void {
    const selected = listBox.querySelector(".toggled");
    const text = selected?.textContent ?? "";
    void api.adminVillages().then((listRes) => {
      if (!listRes.ok || !listRes.villages) return;
      listBox.innerHTML = "";
      for (const v of listRes.villages) {
        const btn = document.createElement("button");
        btn.textContent = `${v.displayName} (@${v.username})`;
        if (btn.textContent === text) btn.classList.add("toggled");
        btn.addEventListener("click", () => {
          listBox.querySelectorAll(".toggled").forEach((el) => el.classList.remove("toggled"));
          btn.classList.add("toggled");
          const body = listBox.parentElement!;
          const detailBox = body.querySelector(".admin-form") as HTMLElement;
          renderVillageDetail(detailBox, v.userId, listBox);
        });
        listBox.appendChild(btn);
      }
    });
  }
}
