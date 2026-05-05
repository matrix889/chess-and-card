export type GameId = "gomoku" | "landlord" | "flight_chess";
export type GameMode = "online";
export type GameCategory = "board" | "card";
export type GomokuRuleSet = "standard" | "renju";
export type BotDifficulty = "beginner" | "normal" | "hard" | "expert";

export interface GameOptions {
  ruleSet?: GomokuRuleSet;
}

export type RoomStatus = "waiting" | "playing" | "finished";
export type MatchStatus = "playing" | "finished" | "draw";

export interface User {
  id: string;
  username: string;
  passwordHash: string;
  nickname: string;
  createdAt: number;
}

export interface Session {
  token: string;
  userId: string;
  expiresAt: number;
}

export interface GameCatalogItem {
  id: GameId;
  name: string;
  category: GameCategory;
  minPlayers: number;
  maxPlayers: number;
  modes: GameMode[];
  description: string;
}

export interface RoomPlayer {
  userId: string;
  nickname: string;
  ready: boolean;
  connected: boolean;
  isBot?: boolean;
  botDifficulty?: BotDifficulty;
}

export interface Room {
  id: string;
  code: string;
  gameId: GameId;
  ownerId: string;
  players: RoomPlayer[];
  status: RoomStatus;
  matchId?: string;
  createdAt: number;
  gameOptions?: GameOptions;
}

export interface GameAction {
  playerId: string;
  type: string;
  payload?: Record<string, unknown>;
}

export interface GameState {
  status: MatchStatus;
  currentPlayerId: string;
  winnerId?: string;
  playerOrder: string[];
  turn: number;
  public: Record<string, unknown>;
  private?: Record<string, Record<string, unknown>>;
}

export interface Match {
  id: string;
  roomId: string;
  gameId: GameId;
  players: string[];
  status: MatchStatus;
  state: GameState;
  createdAt: number;
  finishedAt?: number;
  recorded?: boolean;
}

export interface MatchRecord {
  id: string;
  gameId: GameId;
  players: string[];
  winnerId?: string;
  status: MatchStatus;
  createdAt: number;
  finishedAt: number;
}

export interface PlayerStats {
  userId: string;
  wins: number;
  losses: number;
  draws: number;
  totalGames: number;
  recentMatches: MatchRecord[];
}
