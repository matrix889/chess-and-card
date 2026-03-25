export interface UserSession {
  userId: string;
  nickname: string;
  token: string;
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
}

export interface RoomState {
  roomId: string;
  hostId: string;
  gameId: string;
  mode: "ai" | "local" | "online";
  players: RoomPlayer[];
  status: "idle" | "matching" | "playing";
}

export interface MatchSession {
  sessionId: string;
  gameId: string;
  roomId: string;
  players: string[];
  state: {
    turn: number;
    currentPlayerId: string;
    winnerId?: string;
    board: Record<string, string>;
    playerOrder?: string[];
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
