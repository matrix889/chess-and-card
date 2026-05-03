import type { UserSession } from "@/types/network";

const SESSION_KEY = "classic-games-session";
const GUEST_KEY = "classic-games-guest-id";

export function getStoredSession(): UserSession | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserSession;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export function setStoredSession(session: UserSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  if (session.kind === "guest") localStorage.setItem(GUEST_KEY, session.userId);
}

export function clearStoredSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function getStoredGuestId(): string | null {
  return localStorage.getItem(GUEST_KEY);
}
