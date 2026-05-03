import type { User } from "@/types/game";

const tokenKey = "chess_card_token";
const userKey = "chess_card_user";

export function getStoredToken(): string | null {
  return localStorage.getItem(tokenKey);
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(userKey);
  return raw ? (JSON.parse(raw) as User) : null;
}

export function setStoredAuth(token: string, user: User): void {
  localStorage.setItem(tokenKey, token);
  localStorage.setItem(userKey, JSON.stringify(user));
}

export function clearStoredAuth(): void {
  localStorage.removeItem(tokenKey);
  localStorage.removeItem(userKey);
}
