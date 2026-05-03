import { Router } from "express";
import { store } from "../../store/memory-store.js";
import { requireAuth, type AuthenticatedRequest } from "../auth/auth.service.js";
import { matchService } from "../match/match.service.js";

export const matchRouter = Router();

matchRouter.get("/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  const match = store.matches.get(req.params.id);
  if (!match) {
    res.status(404).json({ message: "对局不存在" });
    return;
  }
  res.json({ match: matchService.getView(match, req.user!.id) });
});
