import type { BotDifficulty, GameAction, GameId, GameOptions, GameState } from "../../domain/types.js";

export interface ApplyResult {
  state: GameState;
  events?: Array<{ type: string; payload?: Record<string, unknown> }>;
  error?: string;
}

export interface GameEngine {
  id: GameId;
  minPlayers: number;
  maxPlayers: number;
  init(players: string[], options?: GameOptions & { botDifficulties?: Record<string, BotDifficulty> }): GameState;
  validate(state: GameState, action: GameAction): string | null;
  apply(state: GameState, action: GameAction): ApplyResult;
  getPlayerView(state: GameState, playerId: string): GameState;
  getPublicView(state: GameState): GameState;
  createBotAction?(state: GameState, playerId: string): GameAction | null;
  createTimeoutAction?(state: GameState, playerId: string): GameAction | null;
}
