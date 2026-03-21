import { Router } from "express";

export interface UserSession {
  userId: string;
  nickname: string;
  token: string;
}

const users = new Map<string, { userId: string; nickname: string; password: string }>();

export const authRouter = Router();

authRouter.post("/register", (req, res) => {
  const { nickname, password } = req.body as { nickname?: string; password?: string };
  if (!nickname || !password) {
    res.status(400).json({ message: "nickname and password are required" });
    return;
  }
  if (users.has(nickname)) {
    res.status(409).json({ message: "nickname already exists" });
    return;
  }

  const userId = `u_${users.size + 1}`;
  users.set(nickname, { userId, nickname, password });
  res.status(201).json({ userId, nickname });
});

authRouter.post("/login", (req, res) => {
  const { nickname, password } = req.body as { nickname?: string; password?: string };
  if (!nickname || !password) {
    res.status(400).json({ message: "nickname and password are required" });
    return;
  }

  const account = users.get(nickname);
  if (!account || account.password !== password) {
    res.status(401).json({ message: "invalid credentials" });
    return;
  }

  const session: UserSession = {
    userId: account.userId,
    nickname: account.nickname,
    token: `token_${account.userId}_${Date.now()}`
  };
  res.json(session);
});
