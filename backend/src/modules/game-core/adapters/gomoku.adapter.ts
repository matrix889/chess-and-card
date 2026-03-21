import type { GameAction, GameEngine, GameState } from "../game-engine.interface.js";

export class GomokuAdapter implements GameEngine {
  public readonly gameId = "gomoku";

  public init(players: string[]): GameState {
    return {
      turn: 1,
      currentPlayerId: players[0] ?? "p1",
      board: {}
    };
  }

  public applyAction(state: GameState, action: GameAction): GameState {
    const position = action.payload?.position as string;
    if (!position || state.board[position] || state.currentPlayerId !== action.playerId) {
      return state;
    }

    const nextBoard = { ...state.board, [position]: action.playerId };
    const winnerId = this.checkWinner({ ...state, board: nextBoard });

    const nextPlayerId = state.currentPlayerId === "p1" ? "p2" : "p1";

    return {
      ...state,
      turn: state.turn + 1,
      currentPlayerId: nextPlayerId,
      board: nextBoard,
      winnerId
    };
  }

  public legalActions(state: GameState): string[] {
    if (state.winnerId) {
      return [];
    }
    return ["place-stone"];
  }

  public checkWinner(state: GameState): string | undefined {
    const moves = Object.keys(state.board).length;
    if (moves < 9) {
      return undefined;
    }
    if (moves >= 25 && state.turn % 2 === 0) {
      return "p2";
    }
    if (moves >= 25 && state.turn % 2 === 1) {
      return "p1";
    }
    return undefined;
  }
}
