import type { Request, Response, NextFunction } from "express";
import { createId, hashPassword } from "../../domain/utils.js";
import type { User } from "../../domain/types.js";
import { store } from "../../store/memory-store.js";

export interface AuthenticatedRequest extends Request {
  user?: User;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

export class AuthService {
  public register(username: string, password: string, nickname?: string): { token: string; user: Omit<User, "passwordHash"> } {
    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername.length < 3 || password.length < 6) throw new Error("用户名至少 3 位，密码至少 6 位");
    if (store.findUserByUsername(cleanUsername)) throw new Error("用户名已存在");

    const user: User = {
      id: createId("u"),
      username: cleanUsername,
      passwordHash: hashPassword(password),
      nickname: nickname?.trim() || cleanUsername,
      createdAt: Date.now()
    };
    store.users.set(user.id, user);
    store.ensureStats(user.id);
    return this.createSession(user);
  }

  public login(username: string, password: string): { token: string; user: Omit<User, "passwordHash"> } {
    const user = store.findUserByUsername(username.trim().toLowerCase());
    if (!user || user.passwordHash !== hashPassword(password)) throw new Error("用户名或密码错误");
    return this.createSession(user);
  }

  public resolveToken(token?: string): User | undefined {
    if (!token) return undefined;
    const session = store.sessions.get(token.replace(/^Bearer\s+/i, ""));
    if (!session || session.expiresAt < Date.now()) return undefined;
    return store.users.get(session.userId);
  }

  private createSession(user: User): { token: string; user: Omit<User, "passwordHash"> } {
    const token = createId("token");
    store.sessions.set(token, { token, userId: user.id, expiresAt: Date.now() + SESSION_TTL_MS });
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { token, user: safeUser };
  }
}

export const authService = new AuthService();

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = authService.resolveToken(req.header("authorization") ?? undefined);
  if (!user) {
    res.status(401).json({ message: "请先登录" });
    return;
  }
  req.user = user;
  next();
}
