import type { GameAction, GameEngine, GameState } from "../game-core/game-engine.interface.js";

export interface MatchSession {
  sessionId: string;
  gameId: string;
  roomId: string;
  players: string[];
  mode: "ai" | "local" | "online";
  state: GameState;
  recorded?: boolean;
}

export class MatchService {
  private readonly sessions = new Map<string, MatchSession>();

  constructor(private readonly engines: Map<string, GameEngine>) {}

  public createSession(roomId: string, gameId: string, players: string[], mode: "ai" | "local" | "online" = "online"): MatchSession {
    const engine = this.engines.get(gameId);
    if (!engine) {
      throw new Error(`engine not found for ${gameId}`);
    }
    if (players.length < engine.minPlayers && mode !== "ai") {
      throw new Error(`游戏 ${gameId} 至少需要 ${engine.minPlayers} 名玩家`);
    }

    const sessionId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const state = engine.init(players, mode);
    const session: MatchSession = { sessionId, gameId, roomId, players: state.playerOrder ?? players, mode, state };
    this.sessions.set(sessionId, session);
    this.advanceAiTurns(session);
    return session;
  }

  public applyAction(sessionId: string, action: GameAction): { session?: MatchSession; error?: string } {
    const session = this.sessions.get(sessionId);
    if (!session) return { error: "session not found" };

    const engine = this.engines.get(session.gameId);
    if (!engine) return { session };

    const result = engine.applyAction(session.state, action);
    if (result.error) return { session, error: result.error };
    session.state = result.state;
    this.advanceAiTurns(session);
    return { session };
  }

  public getSession(sessionId: string): MatchSession | undefined {
    return this.sessions.get(sessionId);
  }

  public getSessionView(sessionId: string, playerId?: string): MatchSession | undefined {
    const session = this.sessions.get(sessionId);
    if (!session) return undefined;
    return this.toView(session, playerId);
  }

  public toView(session: MatchSession, playerId?: string): MatchSession {
    const engine = this.engines.get(session.gameId);
    const state = engine ? (playerId ? engine.getPlayerView(session.state, playerId) : engine.getPublicView(session.state)) : session.state;
    return { ...session, state };
  }

  public markRecorded(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || session.recorded) return false;
    session.recorded = true;
    return true;
  }

  private advanceAiTurns(session: MatchSession): void {
    const engine = this.engines.get(session.gameId);
    if (!engine?.createAiAction) return;

    for (let i = 0; i < 80 && session.state.status !== "finished"; i += 1) {
      const publicState = session.state.public as { aiPlayers?: string[] } | undefined;
      const currentPlayerId = session.state.currentPlayerId;
      if (!publicState?.aiPlayers?.includes(currentPlayerId)) return;
      const action = engine.createAiAction(session.state, currentPlayerId);
      if (!action) return;
      const result = engine.applyAction(session.state, action);
      if (result.error) return;
      session.state = result.state;
    }
  }
}
