import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { ASSETS_DIR } from "../db.js";
import { catalog } from "../gameState.js";
import { requireAdmin } from "../middleware/auth.js";
import { customBuildingsRepo } from "../repository.js";
import { EDITABLE_CATEGORIES } from "../constants.js";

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

export default router;
