import { useEffect, useState } from "react";
import { getLeaderboard, getMyStats } from "@/api/game-api";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getStoredUser } from "@/lib/session";
import type { PlayerStats } from "@/types/game";

export function ProfilePage(): React.JSX.Element {
  const user = getStoredUser();
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [leaderboard, setLeaderboard] = useState<Array<PlayerStats & { nickname: string }>>([]);

  useEffect(() => {
    void getMyStats().then((data) => setStats(data.stats));
    void getLeaderboard().then((data) => setLeaderboard(data.leaderboard));
  }, []);

  return (
    <section className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <Card className="h-fit border-amber-200/20 bg-black/30">
        <Badge>我的资料</Badge>
        <h1 className="mt-4 text-4xl font-black">{user?.nickname}</h1>
        <p className="mt-2 text-slate-400">@{user?.username}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Stat label="胜场" value={stats?.wins ?? 0} />
          <Stat label="负场" value={stats?.losses ?? 0} />
          <Stat label="平局" value={stats?.draws ?? 0} />
          <Stat label="总局数" value={stats?.totalGames ?? 0} />
        </div>
      </Card>
      <div className="grid gap-6">
        <Card className="bg-black/25">
          <h2 className="text-2xl font-black">排行榜</h2>
          <div className="mt-4 grid gap-2">
            {leaderboard.length === 0 ? <p className="text-slate-400">暂无战绩，先去打一局。</p> : leaderboard.map((item, index) => (
              <div key={item.userId} className="flex items-center justify-between rounded-xl bg-white/5 p-3">
                <span>#{index + 1} {item.nickname}</span>
                <span className="text-amber-100">{item.wins} 胜 / {item.totalGames} 局</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="bg-black/25">
          <h2 className="text-2xl font-black">最近对局</h2>
          <div className="mt-4 grid gap-2">
            {stats?.recentMatches.length ? stats.recentMatches.map((match) => <div key={match.id} className="rounded-xl bg-white/5 p-3">{gameName(match.gameId)} · {match.status === "draw" ? "平局" : match.winnerId === user?.id ? "胜利" : "失败"}</div>) : <p className="text-slate-400">暂无最近对局。</p>}
          </div>
        </Card>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }): React.JSX.Element {
  return <div className="rounded-2xl bg-white/5 p-4"><p className="text-sm text-slate-400">{label}</p><p className="mt-1 text-3xl font-black text-white">{value}</p></div>;
}

function gameName(gameId: string): string {
  return { gomoku: "五子棋", landlord: "斗地主", flight_chess: "飞行棋" }[gameId] ?? gameId;
}
