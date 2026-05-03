export interface PlayerStats {
  userId: string;
  wins: number;
  losses: number;
  score: number;
  gameId?: string;
}

export interface MatchRecord {
  sessionId: string;
  gameId: string;
  players: string[];
  winnerId: string;
  winnerTeam?: string;
  multiplier?: number;
  endedAt: number;
}

export class StatsService {
  private readonly stats = new Map<string, PlayerStats>();
  private readonly records = new Map<string, MatchRecord>();

  public recordResult(record: MatchRecord): void {
    if (this.records.has(record.sessionId)) return;
    this.records.set(record.sessionId, record);
    const winnerTeam = record.winnerTeam;

    for (const playerId of record.players) {
      const item = this.getPlayerStats(playerId);
      const isWinner = winnerTeam === "farmers" ? playerId !== record.winnerId : playerId === record.winnerId;
      if (isWinner) {
        item.wins += 1;
        item.score += 15 * (record.multiplier ?? 1);
      } else {
        item.losses += 1;
        item.score -= 12 * (record.multiplier ?? 1);
      }
      this.stats.set(playerId, item);
    }
  }

  public leaderboard(type?: "registered" | "guest"): PlayerStats[] {
    return [...this.stats.values()]
      .filter((item) => (type === "registered" ? item.userId.startsWith("u_") : type === "guest" ? item.userId.startsWith("g_") : true))
      .sort((a, b) => b.score - a.score);
  }

  public getPlayerStats(userId: string): PlayerStats {
    return this.stats.get(userId) ?? { userId, wins: 0, losses: 0, score: 1200 };
  }

  public getRank(userId: string): number | null {
    const leaderboard = this.leaderboard();
    const index = leaderboard.findIndex((item) => item.userId === userId);
    return index >= 0 ? index + 1 : null;
  }
}
