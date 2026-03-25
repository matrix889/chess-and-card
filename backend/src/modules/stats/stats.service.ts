export interface PlayerStats {
  userId: string;
  wins: number;
  losses: number;
  score: number;
}

export class StatsService {
  private readonly stats = new Map<string, PlayerStats>();

  public recordResult(winnerId: string, loserId: string): void {
    const winner = this.getPlayerStats(winnerId);
    const loser = this.getPlayerStats(loserId);

    winner.wins += 1;
    winner.score += 15;
    loser.losses += 1;
    loser.score -= 12;

    this.stats.set(winnerId, winner);
    this.stats.set(loserId, loser);
  }

  public leaderboard(): PlayerStats[] {
    return [...this.stats.values()].sort((a, b) => b.score - a.score);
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
