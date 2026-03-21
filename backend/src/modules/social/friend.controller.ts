import { Router } from "express";

interface FriendRelation {
  ownerId: string;
  friendId: string;
  state: "pending" | "accepted";
}

const relations: FriendRelation[] = [];

export const friendRouter = Router();

friendRouter.post("/request", (req, res) => {
  const { ownerId, friendId } = req.body as { ownerId?: string; friendId?: string };
  if (!ownerId || !friendId) {
    res.status(400).json({ message: "ownerId and friendId are required" });
    return;
  }
  relations.push({ ownerId, friendId, state: "pending" });
  res.status(201).json({ message: "request sent" });
});

friendRouter.post("/accept", (req, res) => {
  const { ownerId, friendId } = req.body as { ownerId?: string; friendId?: string };
  const target = relations.find((relation) => relation.ownerId === ownerId && relation.friendId === friendId);
  if (!target) {
    res.status(404).json({ message: "relation not found" });
    return;
  }
  target.state = "accepted";
  res.json({ message: "friend request accepted" });
});

friendRouter.get("/:ownerId", (req, res) => {
  const ownerId = req.params.ownerId;
  const friends = relations.filter((relation) => relation.ownerId === ownerId || relation.friendId === ownerId);
  res.json({ friends });
});
