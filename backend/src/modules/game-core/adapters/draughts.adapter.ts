import type { GameAction, GameEngine, GameState, ValidationResult } from "../game-engine.interface.js";

const BOARD_SIZE = 8;
const MAX_MOVES_FOR_DECISION = 20;

export class DraughtsAdapter implements GameEngine {
  public readonly gameId = "draughts";
  public readonly minPlayers = 2;
  public readonly maxPlayers = 2;

  public init(players: string[]): GameState {
    const playerOrder = players.length >= 2 ? players.slice(0, 2) : ["p1", "p2"];
    return {
      turn: 1,
      status: "playing",
      currentPlayerId: playerOrder[0],
      board: {},
      playerOrder
    };
  }

  public validateAction(state: GameState, action: GameAction): ValidationResult {
    const position = String(action.payload?.position ?? "");
    const positionIndex = Number(position);
    const maxCellIndex = BOARD_SIZE * BOARD_SIZE - 1;
    if (state.status === "finished" || state.winnerId) return { ok: false, message: "对局已结束" };
    if (!Number.isInteger(positionIndex) || positionIndex < 0 || positionIndex > maxCellIndex) return { ok: false, message: "位置无效" };
    if (state.board?.[position]) return { ok: false, message: "该位置已有棋子" };
    if (state.currentPlayerId !== action.playerId) return { ok: false, message: "还未轮到你" };
    return { ok: true };
  }

  public applyAction(state: GameState, action: GameAction): { state: GameState; error?: string } {
    const validation = this.validateAction(state, action);
    if (!validation.ok) return { state, error: validation.message };

    const position = String(action.payload?.position ?? "");
    const nextBoard = { ...(state.board ?? {}), [position]: action.playerId };
    const playerOrder = state.playerOrder?.length ? state.playerOrder : ["p1", "p2"];
    const winnerId = this.checkWinner({ ...state, board: nextBoard, playerOrder });
    const currentPlayerIndex = playerOrder.indexOf(action.playerId);
    const nextPlayerId = playerOrder[(currentPlayerIndex + 1) % playerOrder.length] ?? action.playerId;

    return {
      state: {
        ...state,
        turn: state.turn + 1,
        currentPlayerId: winnerId ? action.playerId : nextPlayerId,
        board: nextBoard,
        winnerId,
        status: winnerId ? "finished" : "playing",
        playerOrder
      }
    };
  }

  public legalActions(state: GameState): string[] {
    return state.status === "finished" || state.winnerId ? [] : ["place-piece"];
  }

  public checkWinner(state: GameState): string | undefined {
    const moves = Object.keys(state.board ?? {}).length;
    return moves >= MAX_MOVES_FOR_DECISION ? state.currentPlayerId : undefined;
  }

  public getPlayerView(state: GameState): GameState {
    return state;
  }

  public getPublicView(state: GameState): GameState {
    return state;
  }
}
