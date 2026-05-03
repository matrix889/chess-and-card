import { eq } from "drizzle-orm";
import type { Match, MatchRecord, PlayerStats, Room, RoomPlayer, Session, User, GameId, RoomStatus, MatchStatus, GameState } from "../domain/types.js";
import { createRoomCode } from "../domain/utils.js";
import { db } from "../db/client.js";
import { matches, matchRecords, playerStats, rooms, sessions, users } from "../db/schema.js";

function parseJson<T>(value: string): T {
  return JSON.parse(value) as T;
}

function roomFromRow(row: typeof rooms.$inferSelect): Room {
  return {
    id: row.id,
    code: row.code,
    gameId: row.gameId as GameId,
    ownerId: row.ownerId,
    players: parseJson<RoomPlayer[]>(row.playersJson),
    status: row.status as RoomStatus,
    matchId: row.matchId ?? undefined,
    createdAt: row.createdAt
  };
}

function matchFromRow(row: typeof matches.$inferSelect): Match {
  return {
    id: row.id,
    roomId: row.roomId,
    gameId: row.gameId as GameId,
    players: parseJson<string[]>(row.playersJson),
    status: row.status as MatchStatus,
    state: parseJson<GameState>(row.stateJson),
    createdAt: row.createdAt,
    finishedAt: row.finishedAt ?? undefined,
    recorded: row.recorded
  };
}

function statsFromRow(row: typeof playerStats.$inferSelect, recentMatches: MatchRecord[] = []): PlayerStats {
  return {
    userId: row.userId,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    totalGames: row.totalGames,
    recentMatches
  };
}

function recordFromRow(row: typeof matchRecords.$inferSelect): MatchRecord {
  return {
    id: row.id,
    gameId: row.gameId as GameId,
    players: parseJson<string[]>(row.playersJson),
    winnerId: row.winnerId ?? undefined,
    status: row.status as MatchStatus,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt
  };
}

export class PersistentStore {
  public readonly pendingBotActions = new Map<string, number>();

  public users = {
    values: (): User[] => db.select().from(users).all(),
    get: (id: string): User | undefined => this.getUser(id),
    set: (id: string, user: User): this => {
      this.saveUser({ ...user, id });
      return this;
    }
  };

  public sessions = {
    values: (): Session[] => db.select().from(sessions).all(),
    get: (token: string): Session | undefined => db.select().from(sessions).where(eq(sessions.token, token)).get(),
    set: (token: string, session: Session): this => {
      this.saveSession({ ...session, token });
      return this;
    }
  };

  public rooms = {
    values: (): Room[] => db.select().from(rooms).all().map(roomFromRow),
    get: (id: string): Room | undefined => this.getRoom(id),
    set: (id: string, room: Room): this => {
      this.saveRoom({ ...room, id });
      return this;
    },
    delete: (id: string): boolean => {
      db.delete(rooms).where(eq(rooms.id, id)).run();
      return true;
    }
  };

  public matches = {
    values: (): Match[] => db.select().from(matches).all().map(matchFromRow),
    get: (id: string): Match | undefined => this.getMatch(id),
    set: (id: string, match: Match): this => {
      this.saveMatch({ ...match, id });
      return this;
    }
  };

  public stats = {
    values: (): PlayerStats[] => db.select().from(playerStats).all().map((row) => statsFromRow(row, this.getRecentMatches(row.userId))),
    get: (userId: string): PlayerStats | undefined => {
      const row = db.select().from(playerStats).where(eq(playerStats.userId, userId)).get();
      return row ? statsFromRow(row, this.getRecentMatches(userId)) : undefined;
    },
    set: (userId: string, stats: PlayerStats): this => {
      this.saveStats({ ...stats, userId });
      return this;
    }
  };

  public findUserByUsername(username: string): User | undefined {
    return db.select().from(users).where(eq(users.username, username)).get();
  }

  public getUser(id: string): User | undefined {
    return db.select().from(users).where(eq(users.id, id)).get();
  }

  public saveUser(user: User): void {
    db.insert(users).values(user).onConflictDoUpdate({
      target: users.id,
      set: { username: user.username, passwordHash: user.passwordHash, nickname: user.nickname, createdAt: user.createdAt }
    }).run();
  }

  public saveSession(session: Session): void {
    db.insert(sessions).values(session).onConflictDoUpdate({
      target: sessions.token,
      set: { userId: session.userId, expiresAt: session.expiresAt }
    }).run();
  }

  public createUniqueRoomCode(): string {
    for (let i = 0; i < 20; i += 1) {
      const code = createRoomCode();
      if (!this.findRoomByCode(code)) return code;
    }
    throw new Error("unable to allocate room code");
  }

  public findRoomByCode(code: string): Room | undefined {
    const row = db.select().from(rooms).where(eq(rooms.code, code.toUpperCase())).get();
    return row ? roomFromRow(row) : undefined;
  }

  public getRoom(id: string): Room | undefined {
    const row = db.select().from(rooms).where(eq(rooms.id, id)).get();
    return row ? roomFromRow(row) : undefined;
  }

  public saveRoom(room: Room): void {
    const values = {
      id: room.id,
      code: room.code,
      gameId: room.gameId,
      ownerId: room.ownerId,
      status: room.status,
      matchId: room.matchId ?? null,
      playersJson: JSON.stringify(room.players),
      createdAt: room.createdAt,
      updatedAt: Date.now()
    };
    db.insert(rooms).values(values).onConflictDoUpdate({
      target: rooms.id,
      set: { code: values.code, gameId: values.gameId, ownerId: values.ownerId, status: values.status, matchId: values.matchId, playersJson: values.playersJson, createdAt: values.createdAt, updatedAt: values.updatedAt }
    }).run();
  }

  public getMatch(id: string): Match | undefined {
    const row = db.select().from(matches).where(eq(matches.id, id)).get();
    return row ? matchFromRow(row) : undefined;
  }

  public saveMatch(match: Match): void {
    const values = {
      id: match.id,
      roomId: match.roomId,
      gameId: match.gameId,
      playersJson: JSON.stringify(match.players),
      status: match.status,
      stateJson: JSON.stringify(match.state),
      createdAt: match.createdAt,
      finishedAt: match.finishedAt ?? null,
      recorded: Boolean(match.recorded)
    };
    db.insert(matches).values(values).onConflictDoUpdate({
      target: matches.id,
      set: { roomId: values.roomId, gameId: values.gameId, playersJson: values.playersJson, status: values.status, stateJson: values.stateJson, finishedAt: values.finishedAt, recorded: values.recorded }
    }).run();
  }

  public ensureStats(userId: string): PlayerStats {
    const existing = this.stats.get(userId);
    if (existing) return existing;
    const created: PlayerStats = { userId, wins: 0, losses: 0, draws: 0, totalGames: 0, recentMatches: [] };
    this.saveStats(created);
    return created;
  }

  public saveStats(stats: PlayerStats): void {
    db.insert(playerStats).values({
      userId: stats.userId,
      wins: stats.wins,
      losses: stats.losses,
      draws: stats.draws,
      totalGames: stats.totalGames
    }).onConflictDoUpdate({
      target: playerStats.userId,
      set: { wins: stats.wins, losses: stats.losses, draws: stats.draws, totalGames: stats.totalGames }
    }).run();
  }

  public addMatchRecord(record: MatchRecord): void {
    db.insert(matchRecords).values({
      id: record.id,
      gameId: record.gameId,
      playersJson: JSON.stringify(record.players),
      winnerId: record.winnerId ?? null,
      status: record.status,
      createdAt: record.createdAt,
      finishedAt: record.finishedAt
    }).onConflictDoNothing().run();

    for (const userId of record.players) {
      if (userId.startsWith("bot_")) continue;
      const stats = this.ensureStats(userId);
      stats.totalGames += 1;
      if (record.status === "draw") stats.draws += 1;
      else if (record.winnerId === userId) stats.wins += 1;
      else stats.losses += 1;
      this.saveStats(stats);
    }
  }

  private getRecentMatches(userId: string): MatchRecord[] {
    return db.select().from(matchRecords).all()
      .map(recordFromRow)
      .filter((record) => record.players.includes(userId))
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, 10);
  }
}

export const store = new PersistentStore();

