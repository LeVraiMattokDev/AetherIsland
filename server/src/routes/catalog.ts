import { Router } from "express";
import { catalog } from "../gameState.js";

const router = Router();

router.get("/", (_req, res) => {
  const defs: Record<string, ReturnType<typeof catalog.getDef>> = {};
  for (const id of catalog.allIds()) defs[id] = catalog.getDef(id);
  res.json({
    ok: true,
    defs,
    buildableByCategory: catalog.buildableByCategory(),
  });
});

export default router;
