import { Router } from "express";
import { loadTickedVillage, saveVillage, villageView } from "../gameState.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", (req, res) => {
  const village = loadTickedVillage(req.user!.id);
  saveVillage(req.user!.id, village);
  res.json({ ok: true, village: villageView(village) });
});

router.post("/place", (req, res) => {
  const { id, x, y } = req.body ?? {};
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
    res.status(400).json({ ok: false, error: "Coordonnées invalides." });
    return;
  }
  const village = loadTickedVillage(req.user!.id);
  const result = village.place(String(id ?? ""), x, y);
  saveVillage(req.user!.id, village);
  res.json({ ...result, village: villageView(village) });
});

router.post("/collect", (req, res) => {
  const index = Number(req.body?.index);
  if (!Number.isFinite(index) || index < 0 || !Number.isInteger(index)) {
    res.status(400).json({ ok: false, error: "Index invalide." });
    return;
  }
  const village = loadTickedVillage(req.user!.id);
  if (index >= village.state.buildings.length) {
    res.json({ ok: false, error: "Bâtiment introuvable.", village: villageView(village) });
    return;
  }
  const got = village.collect(index);
  saveVillage(req.user!.id, village);
  res.json({ ok: true, got, village: villageView(village) });
});

router.post("/collect-all", (req, res) => {
  const village = loadTickedVillage(req.user!.id);
  const got = village.collectAll();
  saveVillage(req.user!.id, village);
  res.json({ ok: true, got, village: villageView(village) });
});

router.post("/upgrade", (req, res) => {
  const index = Number(req.body?.index);
  if (!Number.isFinite(index) || index < 0 || !Number.isInteger(index)) {
    res.status(400).json({ ok: false, error: "Index invalide." });
    return;
  }
  const village = loadTickedVillage(req.user!.id);
  if (index >= village.state.buildings.length) {
    res.json({ ok: false, error: "Bâtiment introuvable.", village: villageView(village) });
    return;
  }
  const result = village.startUpgrade(index);
  saveVillage(req.user!.id, village);
  res.json({ ...result, village: villageView(village) });
});

router.post("/buy-worker", (req, res) => {
  const village = loadTickedVillage(req.user!.id);
  const result = village.buyWorker();
  saveVillage(req.user!.id, village);
  res.json({ ...result, village: villageView(village) });
});

export default router;
