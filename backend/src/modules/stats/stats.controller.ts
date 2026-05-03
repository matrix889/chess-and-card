import { Router } from "express";
import { store } from "../../store/memory-store.js";
import { requireAuth, type AuthenticatedRequest } from "../auth/auth.service.js";

export const statsRouter = Router();

statsRouter.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ stats: store.ensureStats(req.user!.id) });
});

statsRouter.get("/leaderboard", (_req, res) => {
  const leaderboard = [...store.stats.values()]
    .map((stats) => ({ ...stats, nickname: store.users.get(stats.userId)?.nickname ?? stats.userId }))
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
    .slice(0, 20);
  res.json({ leaderboard });
});
