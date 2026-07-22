import { Router } from "express";
import { hashPassword, makeSessionToken, verifyPassword } from "../auth.js";
import { usersRepo, sessionsRepo } from "../repository.js";

const router = Router();

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  maxAge: 30 * 24 * 60 * 60 * 1000,
};

const SAFE_NAME_RE = /^[a-zA-Z0-9_\-\u00C0-\u024F\s]+$/;

router.post("/register", (req, res) => {
  const username = String(req.body?.username ?? "").trim();
  const password = String(req.body?.password ?? "");
  const key = username.toLowerCase();

  if (username.length < 3) {
    res.status(400).json({ ok: false, error: "Le nom d'utilisateur doit contenir au moins 3 caractères." });
    return;
  }
  if (!SAFE_NAME_RE.test(username)) {
    res.status(400).json({ ok: false, error: "Le nom d'utilisateur contient des caractères non autorisés." });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ ok: false, error: "Le mot de passe doit contenir au moins 4 caractères." });
    return;
  }
  if (usersRepo.findByUsername(key)) {
    res.status(409).json({ ok: false, error: "Ce nom d'utilisateur existe déjà." });
    return;
  }

  usersRepo.create(key, username, hashPassword(password));
  res.json({ ok: true });
});

router.post("/login", (req, res) => {
  const username = String(req.body?.username ?? "").trim();
  const password = String(req.body?.password ?? "");
  const key = username.toLowerCase();

  const user = usersRepo.findByUsername(key);
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ ok: false, error: "Nom d'utilisateur ou mot de passe incorrect." });
    return;
  }

  const token = makeSessionToken();
  sessionsRepo.create(token, user.id);
  res.cookie("session", token, COOKIE_OPTS);
  res.json({
    ok: true,
    username: user.username,
    displayName: user.display_name,
    isAdmin: usersRepo.effectiveRole(user) === "admin",
  });
});

router.post("/logout", (req, res) => {
  const token = req.cookies?.session as string | undefined;
  if (token) sessionsRepo.destroy(token);
  res.clearCookie("session");
  res.json({ ok: true });
});

router.get("/me", (req, res) => {
  if (!req.user) {
    res.json({ ok: true, loggedIn: false });
    return;
  }
  res.json({
    ok: true,
    loggedIn: true,
    username: req.user.username,
    displayName: req.user.display_name,
    isAdmin: usersRepo.effectiveRole(req.user) === "admin",
  });
});

export default router;
