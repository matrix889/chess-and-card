export interface UserSession {
  userId: string;
  nickname: string;
  token: string;
  kind?: "user" | "guest";
}

export interface FriendRelation {
  ownerId: string;
  friendId: string;
  state: "pending" | "accepted";
}

export interface RoomPlayer {
  userId: string;
  nickname: string;
  ready: boolean;
  connected?: boolean;
  kind?: "user" | "guest" | "ai";
}

export interface RoomState {
  roomId: string;
  hostId: string;
  gameId: string;
  mode: "ai" | "local" | "online";
  players: RoomPlayer[];
  status: "idle" | "matching" | "playing";
  minPlayers?: number;
  maxPlayers?: number;
}

export interface CardView {
  id: string;
  rank: string;
  value: number;
  suit: string;
}

export interface MatchSession {
  sessionId: string;
  gameId: string;
  roomId: string;
  players: string[];
  mode?: "online" | "ai" | "local";
  state: {
    turn: number;
    currentPlayerId: string;
    winnerId?: string;
    status?: "playing" | "finished" | "draw";
    board?: Record<string, string>;
    playerOrder?: string[];
    public?: {
      phase?: string;
      landlordId?: string;
      bottomCards?: CardView[];
      lastPlay?: { playerId: string; cards: CardView[]; combo?: { type: string; value: number; length: number } };
      passCount?: number;
      multiplier?: number;
      handCounts?: Record<string, number>;
      winnerTeam?: "landlord" | "farmers";
      aiPlayers?: string[];
      [key: string]: unknown;
    };
    private?: Record<string, { hand?: CardView[] }>;
  };
}

export interface LeaderboardItem {
  userId: string;
  wins: number;
  losses: number;
  score: number;
}

export interface PlayerStats {
  userId: string;
  wins: number;
  losses: number;
  score: number;
}
