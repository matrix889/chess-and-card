import type { GameAction, GameState, GomokuRuleSet } from "../../../domain/types.js";
import type { ApplyResult, GameEngine } from "../game-engine.js";

const size = 15;
const directions = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1]
] as const;
const botDifficulties = ["beginner", "normal", "hard", "expert"] as const;
type BotDifficulty = typeof botDifficulties[number];
type Point = { row: number; col: number };
type StoneColor = "black" | "white";

interface GomokuOptions {
  ruleSet?: GomokuRuleSet;
  botDifficulties?: Record<string, BotDifficulty>;
}

interface LineWindow {
  cells: string[];
  moveIndex: number;
}

export class GomokuEngine implements GameEngine {
  public readonly id = "gomoku" as const;
  public readonly minPlayers = 2;
  public readonly maxPlayers = 2;

  public init(players: string[], options?: GomokuOptions): GameState {
    if (players.length !== 2) throw new Error("五子棋需要 2 名玩家");
    const ruleSet = normalizeRuleSet(options?.ruleSet);
    return {
      status: "playing",
      currentPlayerId: players[0],
      playerOrder: players,
      turn: 1,
      public: {
        size,
        stones: {},
        symbols: { [players[0]]: "black", [players[1]]: "white" },
        ruleSet,
        botDifficulties: options?.botDifficulties ?? {},
        lastMove: undefined
      }
    };
  }

  public validate(state: GameState, action: GameAction): string | null {
    if (state.status !== "playing") return "对局已结束";
    if (action.type !== "place_stone") return "不支持的行动";
    if (action.playerId !== state.currentPlayerId) return "还没轮到你";
    const row = Number(action.payload?.row);
    const col = Number(action.payload?.col);
    if (!Number.isInteger(row) || !Number.isInteger(col) || !inBounds(row, col)) return "落子位置无效";
    const stones = state.public.stones as Record<string, string>;
    if (stones[key(row, col)]) return "该位置已有棋子";
    const forbidden = getForbiddenReason(state, action.playerId, row, col);
    if (forbidden) return `黑方禁手：${forbidden}`;
    return null;
  }

  public apply(state: GameState, action: GameAction): ApplyResult {
    const error = this.validate(state, action);
    if (error) return { state, error };

    const row = Number(action.payload?.row);
    const col = Number(action.payload?.col);
    const stones = { ...(state.public.stones as Record<string, string>), [key(row, col)]: action.playerId };
    const next: GameState = {
      ...state,
      public: { ...state.public, stones, lastMove: { row, col, playerId: action.playerId } },
      turn: state.turn + 1
    };

    if (isWinningMove(next, action.playerId, row, col)) {
      next.status = "finished";
      next.winnerId = action.playerId;
      next.currentPlayerId = action.playerId;
    } else if (Object.keys(stones).length >= size * size) {
      next.status = "draw";
    } else {
      next.currentPlayerId = state.playerOrder.find((id) => id !== action.playerId)!;
      next.public = { ...next.public, forbiddenMoves: collectForbiddenMoves(next) };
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
    const candidates = getCandidates(state, playerId, difficultyOf(state, playerId));
    const chosen = chooseBotMove(state, playerId, candidates);
    return chosen ? { playerId, type: "place_stone", payload: chosen } : null;
  }
}

function chooseBotMove(state: GameState, playerId: string, candidates: Point[]): Point | null {
  if (!candidates.length) return null;
  const difficulty = difficultyOf(state, playerId);
  if (difficulty === "beginner") {
    const pool = candidates.slice(0, Math.min(10, candidates.length));
    return pool[Math.floor(Math.random() * pool.length)];
  }
  if (difficulty === "normal") return bestOnePly(state, playerId, candidates);
  const depth = difficulty === "expert" ? 3 : 2;
  return bestSearchMove(state, playerId, candidates, depth);
}

function bestOnePly(state: GameState, playerId: string, candidates: Point[]): Point {
  return candidates.map((point) => ({ point, score: evaluateMove(state, playerId, point, playerId) }))
    .sort((a, b) => b.score - a.score)[0].point;
}

function bestSearchMove(state: GameState, playerId: string, candidates: Point[], depth: number): Point {
  const opponent = otherPlayer(state, playerId);
  let best = candidates[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const point of candidates) {
    const next = placeVirtual(state, playerId, point);
    if (isWinningMove(next, playerId, point.row, point.col)) return point;
    const score = -negamax(next, opponent, playerId, depth - 1, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
    if (score > bestScore) {
      bestScore = score;
      best = point;
    }
  }
  return best;
}

function negamax(state: GameState, playerId: string, botId: string, depth: number, alpha: number, beta: number): number {
  if (depth <= 0 || state.status !== "playing") return evaluateBoard(state, botId);
  const candidates = getCandidates(state, playerId, "normal").slice(0, 10);
  if (!candidates.length) return evaluateBoard(state, botId);
  let best = Number.NEGATIVE_INFINITY;
  for (const point of candidates) {
    const next = placeVirtual(state, playerId, point);
    const win = isWinningMove(next, playerId, point.row, point.col);
    const score = win ? (playerId === botId ? 1_000_000 : -1_000_000) : -negamax(next, otherPlayer(state, playerId), botId, depth - 1, -beta, -alpha);
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

function evaluateBoard(state: GameState, botId: string): number {
  const opponent = otherPlayer(state, botId);
  const candidates = getCandidates(state, botId, "normal").slice(0, 18);
  const attack = candidates.reduce((total, point) => total + evaluateMove(state, botId, point, botId), 0);
  const defense = candidates.reduce((total, point) => total + evaluateMove(state, opponent, point, botId), 0);
  return attack - defense * 0.9;
}

function evaluateMove(state: GameState, playerId: string, point: Point, botId: string): number {
  const stones = state.public.stones as Record<string, string>;
  const nextStones = { ...stones, [key(point.row, point.col)]: playerId };
  if (hasExactFive(nextStones, playerId, point.row, point.col)) return playerId === botId ? 1_000_000 : 900_000;
  if (hasOverline(nextStones, playerId, point.row, point.col)) return getRuleSet(state) === "renju" && stoneColor(state, playerId) === "black" ? -50_000 : 800_000;
  let score = centerScore(point);
  for (const [dr, dc] of directions) {
    const run = 1 + count(nextStones, playerId, point.row, point.col, dr, dc) + count(nextStones, playerId, point.row, point.col, -dr, -dc);
    const openEnds = openEndsForRun(nextStones, playerId, point.row, point.col, dr, dc);
    if (run >= 4 && openEnds >= 1) score += openEnds === 2 ? 80_000 : 35_000;
    else if (run === 3 && openEnds === 2) score += 12_000;
    else if (run === 3 && openEnds === 1) score += 2_000;
    else if (run === 2 && openEnds === 2) score += 800;
  }
  return score;
}

function getCandidates(state: GameState, playerId: string, difficulty: BotDifficulty): Point[] {
  const stones = state.public.stones as Record<string, string>;
  const occupied = Object.keys(stones);
  const all = Array.from({ length: size * size }, (_, index) => ({ row: Math.floor(index / size), col: index % size }));
  const raw = occupied.length === 0 ? [{ row: Math.floor(size / 2), col: Math.floor(size / 2) }] : all.filter((point) => !stones[key(point.row, point.col)] && hasNeighbor(stones, point, difficulty === "beginner" ? 1 : 2));
  const legal = raw.filter((point) => !getForbiddenReason(state, playerId, point.row, point.col));
  const scored = legal.map((point) => ({ point, score: evaluateMove(state, playerId, point, playerId) + evaluateMove(state, otherPlayer(state, playerId), point, playerId) * 0.96 }));
  const limit = difficulty === "expert" ? 16 : difficulty === "hard" ? 12 : difficulty === "normal" ? 20 : 30;
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.point);
}

function getForbiddenReason(state: GameState, playerId: string, row: number, col: number): string | null {
  if (getRuleSet(state) !== "renju" || stoneColor(state, playerId) !== "black") return null;
  const stones = { ...(state.public.stones as Record<string, string>), [key(row, col)]: playerId };
  if (hasOverline(stones, playerId, row, col)) return "长连";
  if (countFourThreats(stones, playerId, row, col) >= 2) return "双四";
  if (countOpenThreeThreats(stones, playerId, row, col) >= 2) return "双活三";
  return null;
}

function collectForbiddenMoves(state: GameState): string[] {
  if (getRuleSet(state) !== "renju") return [];
  const blackId = state.playerOrder.find((playerId) => stoneColor(state, playerId) === "black");
  if (!blackId) return [];
  const stones = state.public.stones as Record<string, string>;
  return Array.from({ length: size * size }, (_, index) => ({ row: Math.floor(index / size), col: index % size }))
    .filter(({ row, col }) => !stones[key(row, col)] && getForbiddenReason(state, blackId, row, col))
    .map(({ row, col }) => key(row, col));
}

function countFourThreats(stones: Record<string, string>, playerId: string, row: number, col: number): number {
  return directions.filter(([dr, dc]) => lineWindows(row, col, dr, dc).some((window) => isFourWindow(window, stones, playerId))).length;
}

function countOpenThreeThreats(stones: Record<string, string>, playerId: string, row: number, col: number): number {
  return directions.filter(([dr, dc]) => lineWindows(row, col, dr, dc).some((window) => isOpenThreeWindow(window, stones, playerId))).length;
}

function isFourWindow(window: LineWindow, stones: Record<string, string>, playerId: string): boolean {
  const values = window.cells.map((cell) => stones[cell] ?? "");
  return values.filter((value) => value === playerId).length === 4 && values.filter((value) => value === "").length === 1 && values[window.moveIndex] === playerId;
}

function isOpenThreeWindow(window: LineWindow, stones: Record<string, string>, playerId: string): boolean {
  const values = window.cells.map((cell) => stones[cell] ?? "#");
  if (values[0] !== "" || values[4] !== "") return false;
  const middle = values.slice(1, 4);
  return middle.filter((value) => value === playerId).length === 3 && middle.every((value) => value === playerId || value === "");
}

function lineWindows(row: number, col: number, dr: number, dc: number): LineWindow[] {
  const windows: LineWindow[] = [];
  for (let offset = -4; offset <= 0; offset += 1) {
    const cells: string[] = [];
    let moveIndex = -1;
    let valid = true;
    for (let step = 0; step < 5; step += 1) {
      const r = row + (offset + step) * dr;
      const c = col + (offset + step) * dc;
      if (!inBounds(r, c)) {
        valid = false;
        break;
      }
      if (r === row && c === col) moveIndex = step;
      cells.push(key(r, c));
    }
    if (valid && moveIndex >= 0) windows.push({ cells, moveIndex });
  }
  return windows;
}

function isWinningMove(state: GameState, playerId: string, row: number, col: number): boolean {
  const stones = state.public.stones as Record<string, string>;
  if (getRuleSet(state) === "renju" && stoneColor(state, playerId) === "black") return hasExactFive(stones, playerId, row, col);
  return hasExactFive(stones, playerId, row, col) || hasOverline(stones, playerId, row, col);
}

function hasExactFive(stones: Record<string, string>, playerId: string, row: number, col: number): boolean {
  return directions.some(([dr, dc]) => 1 + count(stones, playerId, row, col, dr, dc) + count(stones, playerId, row, col, -dr, -dc) === 5);
}

function hasOverline(stones: Record<string, string>, playerId: string, row: number, col: number): boolean {
  return directions.some(([dr, dc]) => 1 + count(stones, playerId, row, col, dr, dc) + count(stones, playerId, row, col, -dr, -dc) > 5);
}

function count(stones: Record<string, string>, playerId: string, row: number, col: number, dr: number, dc: number): number {
  let total = 0;
  for (let r = row + dr, c = col + dc; inBounds(r, c) && stones[key(r, c)] === playerId; r += dr, c += dc) total += 1;
  return total;
}

function openEndsForRun(stones: Record<string, string>, playerId: string, row: number, col: number, dr: number, dc: number): number {
  const forward = count(stones, playerId, row, col, dr, dc);
  const backward = count(stones, playerId, row, col, -dr, -dc);
  const a = { row: row + (forward + 1) * dr, col: col + (forward + 1) * dc };
  const b = { row: row - (backward + 1) * dr, col: col - (backward + 1) * dc };
  return Number(inBounds(a.row, a.col) && !stones[key(a.row, a.col)]) + Number(inBounds(b.row, b.col) && !stones[key(b.row, b.col)]);
}

function placeVirtual(state: GameState, playerId: string, point: Point): GameState {
  const stones = { ...(state.public.stones as Record<string, string>), [key(point.row, point.col)]: playerId };
  return { ...state, currentPlayerId: otherPlayer(state, playerId), public: { ...state.public, stones }, turn: state.turn + 1 };
}

function hasNeighbor(stones: Record<string, string>, point: Point, radius: number): boolean {
  for (let dr = -radius; dr <= radius; dr += 1) {
    for (let dc = -radius; dc <= radius; dc += 1) {
      if ((dr !== 0 || dc !== 0) && stones[key(point.row + dr, point.col + dc)]) return true;
    }
  }
  return false;
}

function otherPlayer(state: GameState, playerId: string): string {
  return state.playerOrder.find((id) => id !== playerId) ?? playerId;
}

function stoneColor(state: GameState, playerId: string): StoneColor {
  const symbols = state.public.symbols as Record<string, StoneColor>;
  return symbols[playerId] ?? "white";
}

function difficultyOf(state: GameState, playerId: string): BotDifficulty {
  const difficulties = (state.public.botDifficulties ?? {}) as Record<string, string>;
  const value = difficulties[playerId];
  return botDifficulties.includes(value as BotDifficulty) ? value as BotDifficulty : "normal";
}

function getRuleSet(state: GameState): GomokuRuleSet {
  return normalizeRuleSet(state.public.ruleSet);
}

function normalizeRuleSet(value: unknown): GomokuRuleSet {
  return value === "renju" ? "renju" : "standard";
}

function centerScore(point: Point): number {
  const center = Math.floor(size / 2);
  return 20 - Math.abs(point.row - center) - Math.abs(point.col - center);
}

function key(row: number, col: number): string {
  return `${row},${col}`;
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < size && col >= 0 && col < size;
}
