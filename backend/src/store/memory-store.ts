import type { Match, MatchRecord, PlayerStats, Room, Session, User } from "../domain/types.js";
import { createRoomCode } from "../domain/utils.js";

export class MemoryStore {
  public readonly users = new Map<string, User>();
  public readonly sessions = new Map<string, Session>();
  public readonly rooms = new Map<string, Room>();
  public readonly matches = new Map<string, Match>();
  public readonly stats = new Map<string, PlayerStats>();
  public readonly pendingBotActions = new Map<string, number>();

  public findUserByUsername(username: string): User | undefined {
    return [...this.users.values()].find((user) => user.username === username);
  }

  public createUniqueRoomCode(): string {
    for (let i = 0; i < 20; i += 1) {
      const code = createRoomCode();
      if (!this.findRoomByCode(code)) return code;
    }
    throw new Error("unable to allocate room code");
  }

  public findRoomByCode(code: string): Room | undefined {
    return [...this.rooms.values()].find((room) => room.code === code.toUpperCase());
  }

  public ensureStats(userId: string): PlayerStats {
    const existing = this.stats.get(userId);
    if (existing) return existing;
    const created: PlayerStats = { userId, wins: 0, losses: 0, draws: 0, totalGames: 0, recentMatches: [] };
    this.stats.set(userId, created);
    return created;
  }

  public addMatchRecord(record: MatchRecord): void {
    for (const userId of record.players) {
      if (userId.startsWith("bot_")) continue;
      const stats = this.ensureStats(userId);
      stats.totalGames += 1;
      if (record.status === "draw") stats.draws += 1;
      else if (record.winnerId === userId) stats.wins += 1;
      else stats.losses += 1;
      stats.recentMatches = [record, ...stats.recentMatches].slice(0, 10);
    }
  }
}

export const store = new MemoryStore();



