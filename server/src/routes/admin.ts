import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { ASSETS_DIR } from "../db.js";
import { catalog, loadTickedVillage, saveVillage, villageView } from "../gameState.js";
import { requireAdmin } from "../middleware/auth.js";
import { customBuildingsRepo, usersRepo, villagesRepo } from "../repository.js";
import { ADMIN_USERNAME, EDITABLE_CATEGORIES, GRID_COLS, GRID_ROWS } from "../constants.js";

const router = Router();
router.use(requireAdmin);

const ALLOWED_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp"]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ASSETS_DIR),
    filename: (req, file, cb) => {
      const id = String(req.params.id).replace(/[^a-z0-9_]/g, "");
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${id}_${Date.now()}${ALLOWED_EXT.has(ext) ? ext : ".png"}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, ALLOWED_EXT.has(ext));
  },
});

const ID_RE = /^[a-z][a-z0-9_]*$/;

router.get("/buildings", (_req, res) => {
  const list = catalog
    .allIds()
    .filter((id) => catalog.getDef(id).category !== "core")
    .sort()
    .map((id) => ({ id, def: catalog.getDef(id), isBuiltin: catalog.isBuiltin(id) }));
  res.json({ ok: true, buildings: list });
});

router.post("/buildings", (req, res) => {
  const body = req.body ?? {};
  let id = String(body.id ?? "").trim().toLowerCase();
  const isNew = !catalog.exists(id);

  if (isNew) {
    if (!ID_RE.test(id)) {
      res.status(400).json({
        ok: false,
        error: "Identifiant invalide (lettres minuscules, chiffres, _ ; doit commencer par une lettre).",
      });
      return;
    }
  }

  const name = String(body.name ?? "").trim();
  if (!name) {
    res.status(400).json({ ok: false, error: "Indiquez un nom." });
    return;
  }
  const category = EDITABLE_CATEGORIES.includes(body.category) ? body.category : "resource";

  const def = {
    name,
    category,
    maxCount: Number(body.maxCount ?? 1),
    icon: String(body.icon ?? "").slice(0, 6),
    color: String(body.color ?? "#888888"),
    asset: body.asset ? String(body.asset) : "",
    cost: { gold: Number(body.cost?.gold ?? 0), elixir: Number(body.cost?.elixir ?? 0) },
    produces: { gold: Number(body.produces?.gold ?? 0), elixir: Number(body.produces?.elixir ?? 0) },
    bufferCapacity: Number(body.bufferCapacity ?? 0),
    storage: { gold: Number(body.storage?.gold ?? 0), elixir: Number(body.storage?.elixir ?? 0) },
    hp: Number(body.hp ?? 100),
    dps: Number(body.dps ?? 0),
    atkRange: Number(body.atkRange ?? 0),
    buildTime: Number(body.buildTime ?? 0),
    levels: Array.isArray(body.levels) ? body.levels : [],
  };

  catalog.saveBuilding(id, def);
  customBuildingsRepo.save(id, def);
  res.json({ ok: true, id, def: catalog.getDef(id) });
});

router.delete("/buildings/:id", (req, res) => {
  const id = req.params.id;
  if (!catalog.deleteBuilding(id)) {
    res.status(400).json({ ok: false, error: "Bâtiment officiel : suppression impossible." });
    return;
  }
  customBuildingsRepo.delete(id);
  res.json({ ok: true });
});

router.post("/buildings/:id/asset", upload.single("image"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ ok: false, error: "Image invalide (formats acceptés : png, jpg, webp, bmp)." });
    return;
  }
  res.json({ ok: true, url: `/assets/buildings/${req.file.filename}` });
});

// --- Utilisateurs ---

router.get("/users", (_req, res) => {
  const users = usersRepo.list();
  res.json({
    ok: true,
    users: users.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      role: usersRepo.effectiveRole(u),
      createdAt: u.created_at,
    })),
  });
});

router.get("/users/:id", (req, res) => {
  const user = usersRepo.findById(Number(req.params.id));
  if (!user) {
    res.status(404).json({ ok: false, error: "Utilisateur introuvable." });
    return;
  }
  const village = villagesRepo.find(user.id);
  const userId = user.id;
  res.json({
    ok: true,
    user: {
      id: userId,
      username: user.username,
      displayName: user.display_name,
      role: usersRepo.effectiveRole(user),
      createdAt: user.created_at,
    },
    village: village
      ? { gold: village.state.gold, elixir: village.state.elixir, workers: village.state.workers, buildings: village.state.buildings, lastTick: village.lastTick }
      : null,
  });
});

router.patch("/users/:id", (req, res) => {
  const user = usersRepo.findById(Number(req.params.id));
  if (!user) {
    res.status(404).json({ ok: false, error: "Utilisateur introuvable." });
    return;
  }
  const fields: { display_name?: string; role?: string } = {};
  if (req.body.displayName) fields.display_name = String(req.body.displayName);
  if (req.body.role && ["player", "admin"].includes(req.body.role)) fields.role = req.body.role;
  usersRepo.update(user.id, fields);
  res.json({ ok: true });
});

router.delete("/users/:id", (req, res) => {
  const user = usersRepo.findById(Number(req.params.id));
  if (!user) {
    res.status(404).json({ ok: false, error: "Utilisateur introuvable." });
    return;
  }
  if (user.username === ADMIN_USERNAME) {
    res.status(400).json({ ok: false, error: "Impossible de supprimer le compte admin principal." });
    return;
  }
  usersRepo.delete(user.id);
  res.json({ ok: true });
});

// --- Villages ---

router.get("/villages", (_req, res) => {
  const rows = villagesRepo.list();
  const result = rows.map((r) => {
    const user = usersRepo.findById(r.user_id);
    return {
      userId: r.user_id,
      username: user?.username ?? "?",
      displayName: user?.display_name ?? "?",
      gold: r.gold,
      elixir: r.elixir,
      workers: r.workers,
      buildingCount: JSON.parse(r.buildings).length,
      lastTick: r.last_tick,
    };
  });
  res.json({ ok: true, villages: result });
});

router.get("/villages/:userId", (req, res) => {
  const data = villagesRepo.find(Number(req.params.userId));
  if (!data) {
    res.status(404).json({ ok: false, error: "Village introuvable." });
    return;
  }
  res.json({ ok: true, village: { ...data.state, lastTick: data.lastTick } });
});

router.patch("/villages/:userId", (req, res) => {
  const userId = Number(req.params.userId);
  const row = villagesRepo.find(userId);
  if (!row) {
    res.status(404).json({ ok: false, error: "Village introuvable." });
    return;
  }
  const state = { ...row.state };
  if (req.body.gold !== undefined) state.gold = Math.max(0, Number(req.body.gold));
  if (req.body.elixir !== undefined) state.elixir = Math.max(0, Number(req.body.elixir));
  if (req.body.workers !== undefined) state.workers = Math.max(0, Number(req.body.workers));
  villagesRepo.save(userId, state, row.lastTick);
  res.json({ ok: true, village: { ...state, lastTick: row.lastTick } });
});

router.post("/villages/:userId/add-resources", (req, res) => {
  const userId = Number(req.params.userId);
  const village = loadTickedVillage(userId);
  if (req.body.gold) village.state.gold += Number(req.body.gold);
  if (req.body.elixir) village.state.elixir += Number(req.body.elixir);
  saveVillage(userId, village);
  res.json({ ok: true, village: villageView(village) });
});

router.delete("/villages/:userId/buildings/:index", (req, res) => {
  const userId = Number(req.params.userId);
  const index = Number(req.params.index);
  const row = villagesRepo.find(userId);
  if (!row) {
    res.status(404).json({ ok: false, error: "Village introuvable." });
    return;
  }
  if (index < 0 || index >= row.state.buildings.length) {
    res.status(400).json({ ok: false, error: "Index invalide." });
    return;
  }
  if (row.state.buildings[index].id === "town_hall") {
    res.status(400).json({ ok: false, error: "Impossible de retirer l'Hôtel de Ville." });
    return;
  }
  row.state.buildings.splice(index, 1);
  villagesRepo.save(userId, row.state, row.lastTick);
  res.json({ ok: true, village: { ...row.state, lastTick: row.lastTick } });
});

router.post("/villages/:userId/buildings", (req, res) => {
  const userId = Number(req.params.userId);
  const { id, x, y } = req.body ?? {};
  const row = villagesRepo.find(userId);
  if (!row) {
    res.status(404).json({ ok: false, error: "Village introuvable." });
    return;
  }
  if (!catalog.exists(id)) {
    res.status(400).json({ ok: false, error: "Bâtiment inconnu." });
    return;
  }
  const px = Number(x);
  const py = Number(y);
  if (px < 0 || py < 0 || px >= GRID_COLS || py >= GRID_ROWS) {
    res.status(400).json({ ok: false, error: "Hors de l'île." });
    return;
  }
  if (row.state.buildings.find((b) => b.x === px && b.y === py)) {
    res.status(400).json({ ok: false, error: "Case déjà occupée." });
    return;
  }
  row.state.buildings.push({
    id: String(id), x: px, y: py, level: 1,
    bufGold: 0, bufElixir: 0, timeLeft: 0, upgradeTimeLeft: 0,
  });
  villagesRepo.save(userId, row.state, row.lastTick);
  res.json({ ok: true, village: { ...row.state, lastTick: row.lastTick } });
});

export default router;
