import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getMatch } from "@/api/game-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStoredUser } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { Match } from "@/types/game";

interface CardItem { id: string; rank: string; value: number; suit: string }

export function GameSessionPage(): React.JSX.Element {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [match, setMatch] = useState<Match | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const socket = getSocketClient();
    socket.on("match:state", setMatch);
    void getMatch(id).then(({ match }) => setMatch(match)).catch((error) => setMessage(error instanceof Error ? error.message : "对局不存在"));
    socket.emit("match:resync", { matchId: id }, (reply: { ok: boolean; match?: Match; message?: string }) => {
      if (reply.ok && reply.match) setMatch(reply.match);
    });
    return () => { socket.off("match:state", setMatch); };
  }, [id]);

  if (!match) return <Card>{message || "正在同步对局..."}</Card>;
  return (
    <>
      {match.gameId === "gomoku" ? <GomokuBoard match={match} setMessage={setMessage} message={message} /> : <LandlordTable match={match} setMessage={setMessage} message={message} />}
      {match.status !== "playing" ? <GameOverDialog match={match} onMessage={setMessage} onNavigate={navigate} /> : null}
    </>
  );
}


function GameOverDialog({ match, onMessage, onNavigate }: { match: Match; onMessage: (message: string) => void; onNavigate: (path: string) => void }): React.JSX.Element {
  const user = getStoredUser();
  const winnerText = match.status === "draw" ? "本局平局" : match.state.winnerId === user?.id ? "你赢了" : match.state.winnerId?.startsWith("bot_") ? "机器人获胜" : "对手获胜";

  function rematch(): void {
    getSocketClient().emit("room:restart", { roomId: match.roomId }, (reply: { ok: boolean; match?: Match; message?: string }) => {
      if (reply.ok && reply.match) onNavigate(`/match/${reply.match.id}`);
      else onMessage(reply.message ?? "再来一局失败");
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <Card className="w-full max-w-md border-amber-200/30 bg-[#111827]/95 p-6 text-center shadow-2xl shadow-black/50">
        <Badge>对局结束</Badge>
        <h2 className="mt-4 text-4xl font-black text-white">{winnerText}</h2>
        <p className="mt-3 text-slate-300">可以留在当前房间，由房主直接发起下一局；其他玩家会自动同步进入新对局。</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Button onClick={rematch}>再来一局</Button>
          <Button variant="outline" onClick={() => onNavigate(`/room/${match.roomId}`)}>回到房间</Button>
        </div>
      </Card>
    </div>
  );
}
function GomokuBoard({ match, message, setMessage }: { match: Match; message: string; setMessage: (message: string) => void }): React.JSX.Element {
  const user = getStoredUser();
  const stones = match.state.public.stones as Record<string, string>;
  const size = Number(match.state.public.size ?? 15);
  const symbols = match.state.public.symbols as Record<string, string>;
  const myTurn = match.state.currentPlayerId === user?.id && match.status === "playing";

  function place(row: number, col: number): void {
    if (!myTurn) return;
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "place_stone", payload: { row, col } } }, handleReply(setMessage));
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Card className="overflow-auto border-amber-200/20 bg-[radial-gradient(circle_at_30%_20%,rgba(251,191,36,.18),transparent_28%),linear-gradient(135deg,rgba(120,53,15,.34),rgba(41,37,36,.24))] p-3 sm:p-5">
        <div className="w-fit rounded-[1.75rem] border border-amber-950/35 bg-[#c88a3a] p-3 shadow-[inset_0_2px_18px_rgba(255,237,213,.35),inset_0_-18px_35px_rgba(92,38,12,.34),0_24px_80px_rgba(0,0,0,.38)] sm:p-5">
          <div className="grid w-fit overflow-hidden rounded-2xl border border-amber-950/30 bg-[linear-gradient(45deg,rgba(120,53,15,.10)_25%,transparent_25%),linear-gradient(-45deg,rgba(120,53,15,.10)_25%,transparent_25%),linear-gradient(90deg,#e4ad5f,#d49444)] bg-[length:18px_18px,18px_18px,100%_100%] shadow-[inset_0_0_26px_rgba(69,26,3,.28)]" style={{ gridTemplateColumns: `repeat(${size}, minmax(1.9rem, 2.45rem))` }}>
            {Array.from({ length: size * size }).map((_, index) => {
              const row = Math.floor(index / size);
              const col = index % size;
              const owner = stones[`${row},${col}`];
              const stoneColor = owner ? symbols[owner] : undefined;
              return (
                <button key={index} onClick={() => place(row, col)} className="group relative grid aspect-square place-items-center border border-amber-950/35 bg-transparent transition hover:bg-amber-100/20" aria-label={`row ${row + 1}, col ${col + 1}`}>
                  <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-950/45" />
                  {!owner && myTurn ? <span className="pointer-events-none absolute h-[72%] w-[72%] rounded-full bg-white/0 ring-2 ring-white/0 transition group-hover:bg-white/10 group-hover:ring-white/35" /> : null}
                  {owner ? <GomokuStone color={stoneColor === "black" ? "black" : "white"} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </Card>
      <StatusPanel match={match} message={message} myTurn={myTurn} />
    </section>
  );
}

function GomokuStone({ color }: { color: "black" | "white" }): React.JSX.Element {
  const blackStone = "bg-[radial-gradient(circle_at_32%_24%,#6b7280_0%,#111827_34%,#020617_72%)] shadow-[inset_5px_7px_10px_rgba(255,255,255,.16),inset_-8px_-10px_16px_rgba(0,0,0,.72),0_8px_14px_rgba(0,0,0,.42)] ring-slate-950/60";
  const whiteStone = "bg-[radial-gradient(circle_at_32%_24%,#ffffff_0%,#f8fafc_32%,#cbd5e1_76%)] shadow-[inset_5px_7px_10px_rgba(255,255,255,.86),inset_-8px_-10px_16px_rgba(100,116,139,.36),0_8px_14px_rgba(0,0,0,.32)] ring-slate-300/70";
  return <span className={`pointer-events-none relative h-[78%] w-[78%] rounded-full ring-1 ${color === "black" ? blackStone : whiteStone}`}><span className="absolute left-[24%] top-[18%] h-[22%] w-[18%] rounded-full bg-white/35 blur-[1px]" /></span>;
}


function LandlordTable({ match, message, setMessage }: { match: Match; message: string; setMessage: (message: string) => void }): React.JSX.Element {
  const user = getStoredUser();
  const [selected, setSelected] = useState<string[]>([]);
  const hand = ((match.state.private?.[user?.id ?? ""]?.hand ?? []) as CardItem[]).sort((a, b) => a.value - b.value);
  const phase = match.state.public.phase as string;
  const lastPlay = match.state.public.lastPlay as { playerId: string; cards: CardItem[]; combo: { type: string } } | undefined;
  const handCounts = match.state.public.handCounts as Record<string, number>;
  const myTurn = match.state.currentPlayerId === user?.id && match.status === "playing";
  const bids = [0, 1, 2, 3];

  useEffect(() => setSelected([]), [match.state.turn]);

  function bid(score: number): void {
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "bid", payload: { score } } }, handleReply(setMessage));
  }
  function play(): void {
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "play_cards", payload: { cardIds: selected } } }, handleReply(setMessage));
  }
  function pass(): void {
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "pass" } }, handleReply(setMessage));
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <Card className="min-h-[520px] bg-[radial-gradient(circle_at_center,rgba(20,184,166,.20),transparent_45%),rgba(0,0,0,.28)]">
        <div className="flex flex-wrap gap-3">
          {match.players.map((playerId) => <Badge key={playerId}>{shortId(playerId)}：{handCounts?.[playerId] ?? 0} 张{match.state.public.landlordId === playerId ? " · 地主" : ""}</Badge>)}
        </div>
        <div className="my-10 rounded-3xl border border-dashed border-white/20 p-6 text-center">
          <p className="text-sm text-slate-400">上次出牌</p>
          <p className="mt-3 text-2xl font-black">{lastPlay ? `${shortId(lastPlay.playerId)}：${lastPlay.cards.map(formatCard).join(" ")}` : "暂无"}</p>
        </div>
        {phase === "bidding" ? <div className="flex flex-wrap gap-3">{bids.map((score) => <Button key={score} disabled={!myTurn} onClick={() => bid(score)}>{score === 0 ? "不叫" : `${score} 分`}</Button>)}</div> : null}
        {phase === "playing" ? <div className="flex flex-wrap gap-3"><Button disabled={!myTurn || selected.length === 0} onClick={play}>出牌</Button><Button variant="outline" disabled={!myTurn} onClick={pass}>过牌</Button></div> : null}
        <div className="mt-8 flex flex-wrap gap-2">
          {hand.map((card) => {
            const active = selected.includes(card.id);
            return <button key={card.id} onClick={() => setSelected((prev) => active ? prev.filter((id) => id !== card.id) : [...prev, card.id])} className={`h-20 w-12 rounded-xl border text-sm font-black transition ${active ? "-translate-y-3 border-amber-200 bg-amber-200 text-slate-950" : "border-white/20 bg-white text-slate-950"}`}>{formatCard(card)}</button>;
          })}
        </div>
      </Card>
      <StatusPanel match={match} message={message} myTurn={myTurn} />
    </section>
  );
}

function StatusPanel({ match, message, myTurn }: { match: Match; message: string; myTurn: boolean }): React.JSX.Element {
  return <Card className="h-fit bg-black/25"><Badge>{match.gameId === "gomoku" ? "五子棋" : "斗地主"}</Badge><h1 className="mt-3 text-3xl font-black">{match.status === "playing" ? (myTurn ? "轮到你" : "等待对手") : match.status === "draw" ? "平局" : "对局结束"}</h1><p className="mt-3 text-sm text-slate-400">回合：{match.state.turn}</p><p className="mt-2 text-sm text-slate-400">当前玩家：{shortId(match.state.currentPlayerId)}</p>{match.state.winnerId ? <p className="mt-2 text-amber-100">赢家：{shortId(match.state.winnerId)}</p> : null}{message ? <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-rose-100">{message}</p> : null}</Card>;
}

function handleReply(setMessage: (message: string) => void) {
  return (reply: { ok: boolean; message?: string }) => setMessage(reply.ok ? "" : reply.message ?? "行动失败");
}

function formatCard(card: CardItem): string {
  const suit = { S: "♠", H: "♥", D: "♦", C: "♣", J: "" }[card.suit] ?? "";
  return `${suit}${card.rank}`;
}

function shortId(id: string): string {
  return id.slice(-6);
}


