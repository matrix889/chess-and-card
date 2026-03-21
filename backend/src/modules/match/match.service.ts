import type { GameAction, GameEngine, GameState } from "../game-core/game-engine.interface.js";

export interface MatchSession {
  sessionId: string;
  gameId: string;
  roomId: string;
  players: string[];
  state: GameState;
}

export class MatchService {
  private readonly sessions = new Map<string, MatchSession>();

  constructor(private readonly engines: Map<string, GameEngine>) {}

  public createSession(roomId: string, gameId: string, players: string[]): MatchSession {
    const engine = this.engines.get(gameId);
    if (!engine) {
      throw new Error(`engine not found for ${gameId}`);
    }

    const sessionId = `s_${Date.now()}`;
    const state = engine.init(players);
    const session: MatchSession = { sessionId, gameId, roomId, players, state };
    this.sessions.set(sessionId, session);
    return session;
  }

  public applyAction(sessionId: string, action: GameAction): MatchSession | undefined {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return undefined;
    }

    const engine = this.engines.get(session.gameId);
    if (!engine) {
      return session;
    }

    session.state = engine.applyAction(session.state, action);
    return session;
  }

  public getSession(sessionId: string): MatchSession | undefined {
    return this.sessions.get(sessionId);
  }
}
