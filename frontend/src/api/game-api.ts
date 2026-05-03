import type { GameCatalogItem, Match, PlayerStats, Room, User } from "@/types/game";
import { api } from "@/lib/http-client";

export function register(payload: { username: string; password: string; nickname?: string }): Promise<{ token: string; user: User }> {
  return api("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
}

export function login(payload: { username: string; password: string }): Promise<{ token: string; user: User }> {
  return api("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
}

export function getCatalog(): Promise<{ games: GameCatalogItem[] }> {
  return api("/api/catalog");
}

export function getRoom(code: string): Promise<{ room: Room }> {
  return api(`/api/rooms/${code}`);
}

export function getMatch(id: string): Promise<{ match: Match }> {
  return api(`/api/matches/${id}`);
}

export function getMyStats(): Promise<{ stats: PlayerStats }> {
  return api("/api/stats/me");
}

export function getLeaderboard(): Promise<{ leaderboard: Array<PlayerStats & { nickname: string }> }> {
  return api("/api/stats/leaderboard");
}
