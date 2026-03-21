export interface GameAction {
  playerId: string;
  type: string;
  payload?: Record<string, unknown>;
}

export interface GameState {
  turn: number;
  currentPlayerId: string;
  winnerId?: string;
  board: Record<string, string>;
  playerOrder?: string[];
}


export interface GameEngine {
  gameId: string;
  init(players: string[]): GameState;
  applyAction(state: GameState, action: GameAction): GameState;
  legalActions(state: GameState, playerId: string): string[];
  checkWinner(state: GameState): string | undefined;
}
