import { Router } from "express";
import { authService, requireAuth, type AuthenticatedRequest } from "./auth.service.js";

export const authRouter = Router();

authRouter.post("/register", (req, res) => {
  try {
    const { username, password, nickname } = req.body as { username?: string; password?: string; nickname?: string };
    if (!username || !password) {
      res.status(400).json({ message: "username and password are required" });
      return;
    }
    res.status(201).json(authService.register(username, password, nickname));
  } catch (error) {
    res.status(400).json({ message: error instanceof Error ? error.message : "register failed" });
  }
});

authRouter.post("/login", (req, res) => {
  try {
    const { username, password } = req.body as { username?: string; password?: string };
    if (!username || !password) {
      res.status(400).json({ message: "username and password are required" });
      return;
    }
    res.json(authService.login(username, password));
  } catch (error) {
    res.status(401).json({ message: error instanceof Error ? error.message : "login failed" });
  }
});

authRouter.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { passwordHash: _passwordHash, ...safeUser } = user;
  res.json({ user: safeUser });
});
