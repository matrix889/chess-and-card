export interface GameAction {
  playerId: string;
  type: string;
  payload?: Record<string, unknown>;
}

export type GameStatus = "playing" | "finished" | "draw";

export interface GameState {
  turn: number;
  currentPlayerId: string;
  winnerId?: string;
  status?: GameStatus;
  board?: Record<string, string>;
  playerOrder?: string[];
  public?: Record<string, unknown>;
  private?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

export interface ValidationResult {
  ok: boolean;
  message?: string;
}

export interface ApplyResult {
  state: GameState;
  events?: Array<{ type: string; payload?: Record<string, unknown> }>;
  error?: string;
}

export interface GameEngine {
  gameId: string;
  minPlayers: number;
  maxPlayers: number;
  init(players: string[], mode?: "ai" | "local" | "online"): GameState;
  validateAction(state: GameState, action: GameAction): ValidationResult;
  applyAction(state: GameState, action: GameAction): ApplyResult;
  legalActions(state: GameState, playerId: string): string[];
  getPlayerView(state: GameState, playerId: string): GameState;
  getPublicView(state: GameState): GameState;
  createAiAction?(state: GameState, playerId: string): GameAction | null;
}
