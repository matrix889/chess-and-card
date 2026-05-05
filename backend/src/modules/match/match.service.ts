import type { BotDifficulty, GameAction, GameId, GameOptions, Match } from "../../domain/types.js";
import { createId } from "../../domain/utils.js";
import { store } from "../../store/memory-store.js";
import type { GameEngine } from "../game-core/game-engine.js";
import { FlightChessEngine } from "../game-core/engines/flight-chess.engine.js";
import { GomokuEngine } from "../game-core/engines/gomoku.engine.js";
import { LandlordEngine } from "../game-core/engines/landlord.engine.js";

export class MatchService {
  private readonly engines = new Map<GameId, GameEngine>([
    ["gomoku", new GomokuEngine()],
    ["landlord", new LandlordEngine()],
    ["flight_chess", new FlightChessEngine()]
  ]);

  public getEngine(gameId: GameId): GameEngine {
    const engine = this.engines.get(gameId);
    if (!engine) throw new Error("game engine not found");
    return engine;
  }

  public createMatch(roomId: string, gameId: GameId, players: string[], options?: GameOptions & { botDifficulties?: Record<string, BotDifficulty> }): Match {
    const engine = this.getEngine(gameId);
    const match: Match = {
      id: createId("m"),
      roomId,
      gameId,
      players,
      status: "playing",
      state: engine.init(players, options),
      createdAt: Date.now()
    };
    store.matches.set(match.id, match);
    this.scheduleBotIfNeeded(match);
    return match;
  }

  public applyAction(matchId: string, action: GameAction): { match?: Match; error?: string } {
    const match = store.matches.get(matchId);
    if (!match) return { error: "对局不存在" };
    const engine = this.getEngine(match.gameId);
    const result = engine.apply(match.state, action);
    if (result.error) return { match, error: result.error };
    match.state = result.state;
    match.status = result.state.status;
    if (match.status !== "playing" && !match.finishedAt) match.finishedAt = Date.now();
    store.matches.set(match.id, match);
    this.scheduleBotIfNeeded(match);
    this.recordIfFinished(match);
    return { match };
  }

  public getView(match: Match, playerId: string): Match {
    const engine = this.getEngine(match.gameId);
    return { ...match, state: engine.getPlayerView(match.state, playerId) };
  }

  public getPublicView(match: Match): Match {
    const engine = this.getEngine(match.gameId);
    return { ...match, state: engine.getPublicView(match.state) };
  }

  public applyTimeout(matchId: string): { match?: Match; error?: string; changed: boolean } {
    const match = store.matches.get(matchId);
    if (!match || match.status !== "playing") return { match, changed: false };
    const engine = this.getEngine(match.gameId);
    const deadline = Number(match.state.public.turnDeadlineAt ?? 0);
    if (!engine.createTimeoutAction || !deadline || Date.now() < deadline) return { match, changed: false };
    const action = engine.createTimeoutAction(match.state, match.state.currentPlayerId);
    if (!action) return { match, changed: false };
    const result = engine.apply(match.state, action);
    if (result.error) return { match, error: result.error, changed: false };
    match.state = result.state;
    match.status = match.state.status;
    if (match.status !== "playing" && !match.finishedAt) match.finishedAt = Date.now();
    store.matches.set(match.id, match);
    this.scheduleBotIfNeeded(match);
    this.recordIfFinished(match);
    return { match, changed: true };
  }


  public applyDueBotAction(matchId: string): { match?: Match; changed: boolean } {
    const match = store.matches.get(matchId);
    if (!match || match.status !== "playing") return { match, changed: false };
    const dueAt = store.pendingBotActions.get(matchId);
    if (!dueAt || Date.now() < dueAt) return { match, changed: false };
    const currentPlayerId = match.state.currentPlayerId;
    if (!currentPlayerId.startsWith("bot_")) {
      store.pendingBotActions.delete(matchId);
      return { match, changed: false };
    }
    const engine = this.getEngine(match.gameId);
    const action = engine.createBotAction?.(match.state, currentPlayerId);
    store.pendingBotActions.delete(matchId);
    if (!action) return { match, changed: false };
    const result = engine.apply(match.state, action);
    if (result.error) return { match, changed: false };
    match.state = result.state;
    match.status = match.state.status;
    if (match.status !== "playing" && !match.finishedAt) match.finishedAt = Date.now();
    store.matches.set(match.id, match);
    this.scheduleBotIfNeeded(match);
    this.recordIfFinished(match);
    return { match, changed: true };
  }

  private scheduleBotIfNeeded(match: Match): void {
    store.pendingBotActions.delete(match.id);
    if (match.status !== "playing" || !match.state.currentPlayerId.startsWith("bot_")) return;
    const delayMs = 1200 + Math.floor(Math.random() * 2800);
    store.pendingBotActions.set(match.id, Date.now() + delayMs);
  }

  private recordIfFinished(match: Match): void {
    if (match.recorded || match.status === "playing") return;
    match.recorded = true;
    store.matches.set(match.id, match);
    store.addMatchRecord({
      id: match.id,
      gameId: match.gameId,
      players: match.players,
      winnerId: match.state.winnerId,
      status: match.status,
      createdAt: match.createdAt,
      finishedAt: match.finishedAt ?? Date.now()
    });
  }
}

export const matchService = new MatchService();
