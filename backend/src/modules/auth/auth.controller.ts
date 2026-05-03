import { Router } from "express";
import { createHash, randomUUID } from "node:crypto";

export interface UserSession {
  userId: string;
  nickname: string;
  token: string;
  kind: "user" | "guest";
}

const users = new Map<string, { userId: string; nickname: string; passwordHash: string }>();
const tokens = new Map<string, UserSession>();
const guests = new Map<string, UserSession>();

export const authRouter = Router();

export function resolveIdentity(token?: string, guestId?: string): UserSession | null {
  if (token && tokens.has(token)) return tokens.get(token)!;
  if (guestId && guests.has(guestId)) return guests.get(guestId)!;
  return null;
}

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
  users.set(nickname, { userId, nickname, passwordHash: hashPassword(password) });
  res.status(201).json({ userId, nickname });
});

authRouter.post("/login", (req, res) => {
  const { nickname, password } = req.body as { nickname?: string; password?: string };
  if (!nickname || !password) {
    res.status(400).json({ message: "nickname and password are required" });
    return;
  }

  const account = users.get(nickname);
  if (!account || account.passwordHash !== hashPassword(password)) {
    res.status(401).json({ message: "invalid credentials" });
    return;
  }

  const session: UserSession = {
    userId: account.userId,
    nickname: account.nickname,
    token: `token_${randomUUID()}`,
    kind: "user"
  };
  tokens.set(session.token, session);
  res.json(session);
});

authRouter.post("/guest", (req, res) => {
  const { guestId, nickname } = req.body as { guestId?: string; nickname?: string };
  if (guestId && guests.has(guestId)) {
    res.json(guests.get(guestId));
    return;
  }
  const id = guestId?.startsWith("g_") ? guestId : `g_${randomUUID()}`;
  const session: UserSession = {
    userId: id,
    nickname: nickname?.trim() || `游客${id.slice(2, 6)}`,
    token: `guest_${id}`,
    kind: "guest"
  };
  guests.set(id, session);
  res.status(201).json(session);
});

function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}
