import { Router } from "express";
import { store } from "../../store/memory-store.js";
import { requireAuth } from "../auth/auth.service.js";

export const roomRouter = Router();

roomRouter.get("/:code", requireAuth, (req, res) => {
  const room = store.findRoomByCode(req.params.code) ?? store.rooms.get(req.params.code);
  if (!room) {
    res.status(404).json({ message: "房间不存在" });
    return;
  }
  res.json({ room });
});

