export interface PlayerStats {
  userId: string;
  wins: number;
  losses: number;
  score: number;
}

export class StatsService {
  private readonly stats = new Map<string, PlayerStats>();

  public recordResult(winnerId: string, loserId: string): void {
    const winner = this.stats.get(winnerId) ?? { userId: winnerId, wins: 0, losses: 0, score: 1200 };
    const loser = this.stats.get(loserId) ?? { userId: loserId, wins: 0, losses: 0, score: 1200 };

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
}
