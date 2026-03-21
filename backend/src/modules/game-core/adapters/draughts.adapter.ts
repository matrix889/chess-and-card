import type { GameAction, GameEngine, GameState } from "../game-engine.interface.js";

const BOARD_SIZE = 8;
const MAX_MOVES_FOR_DECISION = 20;

export class DraughtsAdapter implements GameEngine {
  public readonly gameId = "draughts";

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
    const position = String(action.payload?.position ?? "");
    const positionIndex = Number(position);
    const maxCellIndex = BOARD_SIZE * BOARD_SIZE - 1;

    if (!Number.isInteger(positionIndex) || positionIndex < 0 || positionIndex > maxCellIndex) {
      return state;
    }

    if (state.board[position] || state.currentPlayerId !== action.playerId) {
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
    return ["place-piece"];
  }

  public checkWinner(state: GameState): string | undefined {
    const moves = Object.keys(state.board).length;
    if (moves < MAX_MOVES_FOR_DECISION) {
      return undefined;
    }
    return state.currentPlayerId;
  }
}
