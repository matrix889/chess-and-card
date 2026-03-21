import type { GameAction, GameEngine, GameState } from "../game-engine.interface.js";

export class GomokuAdapter implements GameEngine {
  public readonly gameId = "gomoku";

  public init(players: string[]): GameState {
    const playerOrder = players.length >= 2 ? players.slice(0, 2) : ["p1", "p2"];
    return {
      turn: 1,
      currentPlayerId: playerOrder[0],
      board: {},
      playerOrder
    };
  }


  public applyAction(state: GameState, action: GameAction): GameState {
    const position = action.payload?.position as string;
    if (!position || state.board[position] || state.currentPlayerId !== action.playerId) {
      return state;
    }

    const nextBoard = { ...state.board, [position]: action.playerId };
    const playerOrder = state.playerOrder?.length ? state.playerOrder : ["p1", "p2"];
    const winnerId = this.checkWinner({ ...state, board: nextBoard, playerOrder });
    const currentPlayerIndex = playerOrder.indexOf(action.playerId);
    const nextPlayerId = playerOrder[(currentPlayerIndex + 1) % playerOrder.length] ?? action.playerId;

    return {
      ...state,
      turn: state.turn + 1,
      currentPlayerId: nextPlayerId,
      board: nextBoard,
      winnerId,
      playerOrder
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

    if (moves >= 25) {
      const lastMovePlayerId = state.currentPlayerId;
      return lastMovePlayerId;
    }

    return undefined;
  }

}
