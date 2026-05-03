import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { applyMatchAction, createMatch, getMatch } from "@/api/game-api";
import { getStoredSession } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { CardView, MatchSession } from "@/types/network";

export function GameSessionPage(): React.JSX.Element {
  const [params] = useSearchParams();
  const roomId = params.get("roomId") ?? "solo";
  const sessionId = params.get("sessionId");
  const gameId = params.get("gameId") ?? "landlord";
  const mode = (params.get("mode") as "online" | "ai" | "local" | null) ?? "online";
  const playerIds = (params.get("players") ?? getStoredSession()?.userId ?? "guest").split(",").filter(Boolean);
  const currentUser = getStoredSession();
  const currentUserId = currentUser?.userId ?? playerIds[0];
  const [session, setSession] = useState<MatchSession | null>(null);
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [feed, setFeed] = useState<string[]>(["正在进入对局..."]);

  useEffect(() => {
    const socket = getSocketClient();
    socket.on("match:view", (payload: { session: MatchSession }) => setSession(payload.session));
    socket.on("match:update", (payload: { playerId?: string; session: MatchSession }) => {
      if (!payload.playerId || payload.playerId === currentUserId) setSession(payload.session);
    });
    socket.on("match:error", (payload: { message: string }) => setFeed((prev) => [payload.message, ...prev].slice(0, 8)));
    void loadSession();
    return () => {
      socket.off("match:view");
      socket.off("match:update");
      socket.off("match:error");
    };
  }, [sessionId, currentUserId]);

  const publicState = session?.state.public;
  const hand = useMemo(() => session?.state.private?.[currentUserId]?.hand ?? [], [session, currentUserId]);
  const isMyTurn = session?.state.currentPlayerId === currentUserId;
  const isLandlord = publicState?.landlordId === currentUserId;

  if (gameId !== "landlord") {
    return <section className="text-sm text-slate-200">当前优化主线为斗地主，请从大厅进入斗地主。</section>;
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Card className="flex min-h-[620px] flex-col gap-4 bg-gradient-to-br from-emerald-950/80 via-slate-950/80 to-amber-950/70">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white">欢乐斗地主</h2>
            <p className="text-sm text-slate-300">房间 #{roomId} · 阶段 {phaseLabel(publicState?.phase)} · 当前 {session?.state.currentPlayerId ?? "-"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>倍数 x{publicState?.multiplier ?? 1}</Badge>
            <Badge>{isLandlord ? "地主" : "农民/待定"}</Badge>
            <Badge>{isMyTurn ? "轮到你" : "等待对手"}</Badge>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {(session?.players ?? playerIds).map((playerId) => (
            <div key={playerId} className="rounded-2xl border border-white/10 bg-black/20 p-3 text-sm text-slate-100">
              <p className="font-semibold">{playerId}{publicState?.landlordId === playerId ? " · 地主" : ""}</p>
              <p>剩余 {publicState?.handCounts?.[playerId] ?? "-"} 张</p>
            </div>
          ))}
        </div>

        <div className="rounded-3xl border border-amber-300/20 bg-amber-950/20 p-5 text-center">
          <p className="text-sm text-slate-300">上轮出牌</p>
          {publicState?.lastPlay ? (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {publicState.lastPlay.cards.map((card) => <PlayingCard key={card.id} card={card} compact />)}
            </div>
          ) : <p className="mt-3 text-slate-400">暂无，需要首家出牌</p>}
          <p className="mt-3 text-xs text-slate-400">底牌：{publicState?.landlordId ? publicState.bottomCards?.map(cardName).join(" ") : "地主确定后公开"}</p>
        </div>

        <div className="mt-auto">
          <p className="mb-3 text-sm text-slate-300">我的手牌（{hand.length}）</p>
          <div className="flex flex-wrap gap-2">
            {hand.map((card) => (
              <button key={card.id} onClick={() => toggleCard(card.id)} className={selectedCards.includes(card.id) ? "-translate-y-3" : ""}>
                <PlayingCard card={card} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {publicState?.phase === "bidding" && <><Button onClick={() => sendAction("bid", { bid: 1 })} disabled={!isMyTurn}>叫地主</Button><Button variant="outline" onClick={() => sendAction("bid", { bid: 0 })} disabled={!isMyTurn}>不叫</Button></>}
          {publicState?.phase === "rob" && <><Button onClick={() => sendAction("rob", { rob: true })} disabled={!isMyTurn}>抢地主</Button><Button variant="outline" onClick={() => sendAction("rob", { rob: false })} disabled={!isMyTurn}>不抢</Button></>}
          {publicState?.phase === "doubling" && <><Button onClick={() => sendAction("double", { double: true })} disabled={!isMyTurn}>加倍</Button><Button variant="outline" onClick={() => sendAction("double", { double: false })} disabled={!isMyTurn}>不加倍</Button></>}
          {publicState?.phase === "playing" && <><Button onClick={() => sendAction("play-cards", { cardIds: selectedCards })} disabled={!isMyTurn || selectedCards.length === 0}>出牌</Button><Button variant="outline" onClick={() => sendAction("pass")} disabled={!isMyTurn}>过牌</Button></>}
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h3 className="font-semibold text-white">对局动态</h3>
        {feed.map((item, index) => <p key={`${item}-${index}`} className="rounded-xl bg-white/5 p-2 text-sm text-slate-200">{item}</p>)}
        {session?.state.status === "finished" && <Badge className="border-amber-300/40 bg-amber-500/10">胜方：{publicState?.winnerTeam === "landlord" ? "地主" : "农民"}</Badge>}
      </Card>
    </section>
  );

  async function loadSession(): Promise<void> {
    try {
      if (sessionId) {
        const existing = await getMatch(sessionId, currentUserId);
        setSession(existing);
        getSocketClient().emit("match:join", { roomId, sessionId, userId: currentUserId });
        setFeed(["已连接服务端对局"]);
      } else {
        const created = await createMatch({ roomId, gameId, players: playerIds, mode });
        setSession(created);
        setFeed(["已创建人机对局"]);
      }
    } catch (error) {
      setFeed([error instanceof Error ? error.message : "加载对局失败"]);
    }
  }

  function toggleCard(cardId: string): void {
    setSelectedCards((prev) => prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]);
  }

  async function sendAction(type: string, payload?: Record<string, unknown>): Promise<void> {
    if (!session) return;
    setSelectedCards([]);
    if (sessionId) {
      getSocketClient().emit("match:action", { roomId, sessionId: session.sessionId, action: { playerId: currentUserId, type, payload } });
    } else {
      try {
        const next = await applyMatchAction(session.sessionId, { playerId: currentUserId, type, payload });
        setSession(next);
      } catch (error) {
        setFeed((prev) => [error instanceof Error ? error.message : "动作失败", ...prev].slice(0, 8));
      }
    }
  }
}

function PlayingCard({ card, compact = false }: { card: CardView; compact?: boolean }): React.JSX.Element {
  const red = card.suit === "H" || card.suit === "D";
  return <div className={`${compact ? "h-16 w-11" : "h-24 w-16"} rounded-xl border border-white/30 bg-slate-50 p-2 text-left font-bold shadow-lg ${red ? "text-rose-600" : "text-slate-900"}`}>{card.rank}<span className="block text-xs">{card.suit}</span></div>;
}

function cardName(card: CardView): string {
  return `${card.rank}${card.suit}`;
}

function phaseLabel(phase?: string): string {
  return { bidding: "叫地主", rob: "抢地主", doubling: "明牌/加倍", playing: "出牌", finished: "结束" }[phase ?? ""] ?? "准备";
}
