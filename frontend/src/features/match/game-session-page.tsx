import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { applyMatchAction, createMatch } from "@/api/game-api";
import type { MatchSession } from "@/types/network";

export function GameSessionPage(): React.JSX.Element {
  const [params] = useSearchParams();
  const roomId = params.get("roomId") ?? "DEMO";
  const gameId = params.get("gameId") ?? "gomoku";

  const [session, setSession] = useState<MatchSession | null>(null);
  const [feed, setFeed] = useState<string[]>([]);

  useEffect(() => {
    void (async () => {
      const result = await createMatch({ roomId, gameId, players: ["p1", "p2"] });
      setSession(result);
      setFeed([`房间 ${roomId} 对局开始`]);
    })();
  }, [gameId, roomId]);

  const winner = session?.state.winnerId;
  const turn = session?.state.turn ?? 0;

  const statusLabel = useMemo(() => {
    if (!session) {
      return "正在创建会话";
    }
    if (winner) {
      return `胜者：${winner}`;
    }
    return `当前回合 ${turn} · 行棋方 ${session.state.currentPlayerId}`;
  }, [session, turn, winner]);

  return (
    <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-white">对局中：{gameId}</h2>
          <Badge>{statusLabel}</Badge>
        </div>
        <div
          className="grid aspect-square max-w-3xl gap-1 rounded-2xl border border-white/20 bg-[#1b2a44]/70 p-4"
          style={{ gridTemplateColumns: "repeat(15, minmax(0, 1fr))" }}
        >
          {Array.from({ length: 225 }, (_, index) => {
            const position = String(index);
            const piece = session?.state.board[position];
            return (
              <button
                key={index}
                className="h-5 w-5 cursor-pointer rounded-full border border-white/10 bg-white/5 transition hover:bg-cyan-400/35"
                aria-label={`grid-${index}`}
                onClick={() => void placeStone(position)}
                disabled={!session || !!winner || !!piece}
              >
                {piece === "p1" ? "●" : piece === "p2" ? "○" : ""}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={resetDemoSession}>
            新开一局
          </Button>
        </div>
      </Card>
      <Card className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold text-white">实时事件</h3>
        <div className="flex max-h-80 flex-col gap-2 overflow-auto pr-1">
          {feed.map((item, index) => (
            <p key={`${item}-${index}`} className="rounded-lg border border-white/10 bg-white/5 p-2 text-sm text-slate-200">
              {item}
            </p>
          ))}
        </div>
      </Card>
    </section>
  );

  async function placeStone(position: string): Promise<void> {
    if (!session || session.state.winnerId) {
      return;
    }

    const next = await applyMatchAction(session.sessionId, {
      playerId: session.state.currentPlayerId,
      type: "place-stone",
      payload: { position }
    });
    setSession(next);
    setFeed((prev) => [`第 ${next.state.turn} 回合：${session.state.currentPlayerId} 落子 ${position}`, ...prev].slice(0, 20));
  }

  async function resetDemoSession(): Promise<void> {
    const result = await createMatch({ roomId, gameId, players: ["p1", "p2"] });
    setSession(result);
    setFeed([`房间 ${roomId} 重开对局`]);
  }
}
