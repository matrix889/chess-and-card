import type { GameAction, GameState } from "../../../domain/types.js";
import type { ApplyResult, GameEngine } from "../game-engine.js";

const size = 15;
const directions = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1]
] as const;

export class GomokuEngine implements GameEngine {
  public readonly id = "gomoku" as const;
  public readonly minPlayers = 2;
  public readonly maxPlayers = 2;

  public init(players: string[]): GameState {
    if (players.length !== 2) throw new Error("五子棋需要 2 名玩家");
    return {
      status: "playing",
      currentPlayerId: players[0],
      playerOrder: players,
      turn: 1,
      public: { size, stones: {}, symbols: { [players[0]]: "black", [players[1]]: "white" } }
    };
  }

  public validate(state: GameState, action: GameAction): string | null {
    if (state.status !== "playing") return "对局已结束";
    if (action.type !== "place_stone") return "不支持的行动";
    if (action.playerId !== state.currentPlayerId) return "还没轮到你";
    const row = Number(action.payload?.row);
    const col = Number(action.payload?.col);
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= size || col < 0 || col >= size) return "落子位置无效";
    const stones = state.public.stones as Record<string, string>;
    if (stones[`${row},${col}`]) return "该位置已有棋子";
    return null;
  }

  public apply(state: GameState, action: GameAction): ApplyResult {
    const error = this.validate(state, action);
    if (error) return { state, error };

    const row = Number(action.payload?.row);
    const col = Number(action.payload?.col);
    const stones = { ...(state.public.stones as Record<string, string>), [`${row},${col}`]: action.playerId };
    const next: GameState = { ...state, public: { ...state.public, stones }, turn: state.turn + 1 };

    if (hasFive(stones, action.playerId, row, col)) {
      next.status = "finished";
      next.winnerId = action.playerId;
      next.currentPlayerId = action.playerId;
    } else if (Object.keys(stones).length >= size * size) {
      next.status = "draw";
    } else {
      next.currentPlayerId = state.playerOrder.find((id) => id !== action.playerId)!;
    }
    return { state: next };
  }

  public getPlayerView(state: GameState): GameState {
    return state;
  }

  public getPublicView(state: GameState): GameState {
    return state;
  }
  public createBotAction(state: GameState, playerId: string): GameAction | null {
    if (state.status !== "playing" || state.currentPlayerId !== playerId) return null;
    const stones = state.public.stones as Record<string, string>;
    const center = Math.floor(size / 2);
    const candidates = Array.from({ length: size * size }, (_, index) => ({ row: Math.floor(index / size), col: index % size }))
      .filter(({ row, col }) => !stones[`${row},${col}`])
      .sort((a, b) => Math.abs(a.row - center) + Math.abs(a.col - center) - (Math.abs(b.row - center) + Math.abs(b.col - center)));
    const chosen = candidates[0];
    return chosen ? { playerId, type: "place_stone", payload: chosen } : null;
  }
}

function hasFive(stones: Record<string, string>, playerId: string, row: number, col: number): boolean {
  return directions.some(([dr, dc]) => 1 + count(stones, playerId, row, col, dr, dc) + count(stones, playerId, row, col, -dr, -dc) >= 5);
}

function count(stones: Record<string, string>, playerId: string, row: number, col: number, dr: number, dc: number): number {
  let total = 0;
  for (let r = row + dr, c = col + dc; stones[`${r},${c}`] === playerId; r += dr, c += dc) total += 1;
  return total;
}


