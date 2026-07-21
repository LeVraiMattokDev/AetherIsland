import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import path from "node:path";
import { ASSETS_DIR } from "./db.js";
import { attachUser } from "./middleware/auth.js";
import adminRoutes from "./routes/admin.js";
import authRoutes from "./routes/auth.js";
import catalogRoutes from "./routes/catalog.js";
import villageRoutes from "./routes/village.js";

export function createApp() {
  const app = express();

  const origin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
  app.use(cors({ origin, credentials: true }));
  app.use(cookieParser());
  app.use(express.json());
  app.use("/assets/buildings", express.static(ASSETS_DIR));

  app.use(attachUser);

  app.use("/api", authRoutes);
  app.use("/api/village", villageRoutes);
  app.use("/api/catalog", catalogRoutes);
  app.use("/api/admin", adminRoutes);

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  // En production : sert le build du client (Vite) s'il est présent.
  const clientDist = process.env.CLIENT_DIST ?? path.join(process.cwd(), "..", "client", "dist");
  app.use(express.static(clientDist));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"), (err) => {
      if (err) res.status(404).send("Client non construit (npm run build dans client/).");
    });
  });

  return app;
}
