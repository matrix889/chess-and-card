import { gameCatalog } from "@/data/game-catalog";
import { httpRequest } from "@/lib/http-client";
import type { CatalogSchema } from "@/types/game";
import type { FriendRelation, LeaderboardItem, MatchSession, PlayerStats, RoomState, UserSession } from "@/types/network";

export function register(nickname: string, password: string): Promise<{ userId: string; nickname: string }> {
  return httpRequest("/api/auth/register", { method: "POST", body: { nickname, password } });
}

export function login(nickname: string, password: string): Promise<UserSession> {
  return httpRequest<UserSession>("/api/auth/login", { method: "POST", body: { nickname, password } });
}

export function createGuestSession(guestId?: string | null, nickname?: string): Promise<UserSession> {
  return httpRequest<UserSession>("/api/guest/session", { method: "POST", body: { guestId, nickname } });
}

export async function getCatalog(): Promise<CatalogSchema> {
  try {
    return await httpRequest<CatalogSchema>("/api/catalog");
  } catch {
    return gameCatalog;
  }
}

export function getFeatureFlags(): Promise<{ gamePhases: Record<string, "P1" | "P2" | "P3">; modes: { ai: boolean; local: boolean; online: boolean } }> {
  return httpRequest("/api/feature-flags");
}

export function getCapabilities(): Promise<{ supportedGames: string[]; games?: Array<{ gameId: string; minPlayers: number; maxPlayers: number }> }> {
  return httpRequest("/api/capabilities");
}

export function getRooms(): Promise<{ rooms: RoomState[] }> {
  return httpRequest("/api/rooms");
}

export function createMatch(payload: { roomId: string; gameId: string; players: string[]; mode?: "online" | "ai" | "local" }): Promise<MatchSession> {
  return httpRequest<MatchSession>("/api/matches", { method: "POST", body: payload });
}

export function getMatch(sessionId: string, playerId?: string): Promise<MatchSession> {
  const query = playerId ? `?playerId=${encodeURIComponent(playerId)}` : "";
  return httpRequest<MatchSession>(`/api/matches/${sessionId}${query}`);
}

export function applyMatchAction(sessionId: string, action: { playerId: string; type: string; payload?: Record<string, unknown> }): Promise<MatchSession> {
  return httpRequest<MatchSession>(`/api/matches/${sessionId}/actions`, { method: "POST", body: action });
}

export function getLeaderboard(type?: "registered" | "guest"): Promise<{ leaderboard: LeaderboardItem[] }> {
  return httpRequest(`/api/leaderboard${type ? `?type=${type}` : ""}`);
}

export function getPlayerStats(userId: string): Promise<{ stats: PlayerStats; rank: number | null }> {
  return httpRequest(`/api/stats/${userId}`);
}

export function getFriends(ownerId: string): Promise<{ friends: FriendRelation[] }> {
  return httpRequest(`/api/friends/${ownerId}`);
}

export function requestFriend(ownerId: string, friendId: string): Promise<{ message: string }> {
  return httpRequest("/api/friends/request", { method: "POST", body: { ownerId, friendId } });
}

export function acceptFriend(ownerId: string, friendId: string): Promise<{ message: string }> {
  return httpRequest("/api/friends/accept", { method: "POST", body: { ownerId, friendId } });
}
