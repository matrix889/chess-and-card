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
      {match.gameId === "gomoku" ? <GomokuBoard match={match} setMessage={setMessage} message={message} /> : match.gameId === "flight_chess" ? <FlightChessBoard match={match} setMessage={setMessage} message={message} /> : <LandlordTable match={match} setMessage={setMessage} message={message} />}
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
  const ruleSet = (match.state.public.ruleSet as string | undefined) ?? "standard";
  const lastMove = match.state.public.lastMove as { row: number; col: number; playerId: string } | undefined;
  const forbiddenMoves = new Set((match.state.public.forbiddenMoves ?? []) as string[]);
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
              const cellKey = `${row},${col}`;
              const owner = stones[cellKey];
              const stoneColor = owner ? symbols[owner] : undefined;
              const isLastMove = lastMove?.row === row && lastMove.col === col;
              const isForbidden = myTurn && forbiddenMoves.has(cellKey);
              return (
                <button key={index} onClick={() => place(row, col)} className={`group relative grid aspect-square place-items-center border border-amber-950/35 bg-transparent transition hover:bg-amber-100/20 ${isForbidden ? "bg-rose-500/20 hover:bg-rose-500/30" : ""}`} aria-label={`row ${row + 1}, col ${col + 1}`}>
                  <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-950/45" />
                  {!owner && myTurn ? <span className="pointer-events-none absolute h-[72%] w-[72%] rounded-full bg-white/0 ring-2 ring-white/0 transition group-hover:bg-white/10 group-hover:ring-white/35" /> : null}
                  {owner ? <GomokuStone color={stoneColor === "black" ? "black" : "white"} /> : null}
                  {isLastMove ? <span className="pointer-events-none absolute h-2 w-2 rounded-full bg-rose-400 ring-2 ring-white/70" /> : null}
                  {!owner && isForbidden ? <span className="pointer-events-none absolute text-xs font-black text-rose-900">禁</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      </Card>
      <div className="space-y-4"><Card className="bg-black/25"><Badge>{ruleSet === "renju" ? "连珠禁手" : "自由五子棋"}</Badge><p className="mt-3 text-sm text-slate-300">黑方：{shortId(Object.entries(symbols).find(([, symbol]) => symbol === "black")?.[0] ?? "")}</p><p className="mt-2 text-sm text-slate-300">白方：{shortId(Object.entries(symbols).find(([, symbol]) => symbol === "white")?.[0] ?? "")}</p>{ruleSet === "renju" ? <p className="mt-3 text-xs text-amber-100">黑方禁手：长连、双四、双活三。</p> : null}</Card><StatusPanel match={match} message={message} myTurn={myTurn} /></div>
    </section>
  );
}

function GomokuStone({ color }: { color: "black" | "white" }): React.JSX.Element {
  const blackStone = "bg-[radial-gradient(circle_at_32%_24%,#6b7280_0%,#111827_34%,#020617_72%)] shadow-[inset_5px_7px_10px_rgba(255,255,255,.16),inset_-8px_-10px_16px_rgba(0,0,0,.72),0_8px_14px_rgba(0,0,0,.42)] ring-slate-950/60";
  const whiteStone = "bg-[radial-gradient(circle_at_32%_24%,#ffffff_0%,#f8fafc_32%,#cbd5e1_76%)] shadow-[inset_5px_7px_10px_rgba(255,255,255,.86),inset_-8px_-10px_16px_rgba(100,116,139,.36),0_8px_14px_rgba(0,0,0,.32)] ring-slate-300/70";
  return <span className={`pointer-events-none relative h-[78%] w-[78%] rounded-full ring-1 ${color === "black" ? blackStone : whiteStone}`}><span className="absolute left-[24%] top-[18%] h-[22%] w-[18%] rounded-full bg-white/35 blur-[1px]" /></span>;
}


interface FlightPlane { id: string; ownerId: string; status: "hangar" | "track" | "home" | "finished"; index?: number; step?: number }

function FlightChessBoard({ match, message, setMessage }: { match: Match; message: string; setMessage: (message: string) => void }): React.JSX.Element {
  const user = getStoredUser();
  const planes = (match.state.public.planes ?? {}) as Record<string, FlightPlane>;
  const playerColors = (match.state.public.playerColors ?? {}) as Record<string, string>;
  const legalMoves = new Set((match.state.public.legalMoves ?? []) as string[]);
  const events = (match.state.public.events ?? []) as string[];
  const phase = match.state.public.phase as string;
  const dice = match.state.public.dice as number | undefined;
  const myTurn = match.state.currentPlayerId === user?.id && match.status === "playing";
  const trackCells = Array.from({ length: 52 }, (_, index) => index);

  function roll(): void {
    if (!myTurn || phase !== "roll") return;
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "roll_dice" } }, handleReply(setMessage));
  }

  function move(planeId: string): void {
    if (!myTurn || phase !== "move" || !legalMoves.has(planeId)) return;
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "move_plane", payload: { planeId } } }, handleReply(setMessage));
  }

  return (
    <section className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <Card className="overflow-hidden border-sky-200/20 bg-[radial-gradient(circle_at_20%_10%,rgba(125,211,252,.22),transparent_30%),linear-gradient(135deg,rgba(15,23,42,.72),rgba(30,41,59,.42))]">
        <div className="grid gap-5 lg:grid-cols-[1fr_240px]">
          <div className="grid aspect-square max-h-[760px] min-h-[360px] grid-cols-[repeat(13,minmax(0,1fr))] grid-rows-[repeat(13,minmax(0,1fr))] gap-1 rounded-[2rem] border border-white/10 bg-slate-950/45 p-3 shadow-inner">
            {trackCells.map((cell) => <TrackCell key={cell} index={cell} planes={planesAtTrack(planes, cell)} playerColors={playerColors} legalMoves={legalMoves} onMove={move} />)}
            <div className="col-start-5 col-span-5 row-start-5 row-span-5 grid place-items-center rounded-[2rem] border border-white/15 bg-gradient-to-br from-sky-300 via-amber-200 to-rose-300 text-slate-950 shadow-xl">
              <div className="text-center"><p className="text-sm font-black uppercase tracking-[.35em]">Flight</p><p className="text-5xl font-black">{dice ?? "?"}</p><p className="mt-1 text-xs font-bold">{phase === "roll" ? "等待掷骰" : "选择飞机"}</p></div>
            </div>
          </div>
          <div className="grid gap-3">
            {match.players.map((playerId) => <FlightPlayerDock key={playerId} playerId={playerId} active={match.state.currentPlayerId === playerId} color={playerColors[playerId] ?? "slate"} planes={Object.values(planes).filter((plane) => plane.ownerId === playerId)} legalMoves={legalMoves} onMove={move} />)}
          </div>
        </div>
      </Card>
      <div className="space-y-4">
        <Card className="bg-black/25"><Badge>飞行棋</Badge><h2 className="mt-3 text-3xl font-black">{myTurn ? phase === "roll" ? "轮到你掷骰" : "选择飞机移动" : "等待对手"}</h2><p className="mt-3 text-sm text-slate-400">当前骰子：{dice ?? "未掷"}</p>{myTurn && phase === "roll" ? <Button className="mt-5 w-full" onClick={roll}>掷骰子</Button> : null}</Card>
        <StatusPanel match={match} message={message} myTurn={myTurn} />
        <Card className="bg-black/25"><h3 className="font-black">事件</h3><div className="mt-3 space-y-2 text-sm text-slate-300">{events.length ? events.map((event, index) => <p key={`${event}-${index}`}>{event}</p>) : <p>暂无事件</p>}</div></Card>
      </div>
    </section>
  );
}

function TrackCell({ index, planes, playerColors, legalMoves, onMove }: { index: number; planes: FlightPlane[]; playerColors: Record<string, string>; legalMoves: Set<string>; onMove: (planeId: string) => void }): React.JSX.Element {
  const pos = trackPosition(index);
  return <div className="relative grid place-items-center rounded-lg border border-white/10 bg-white/8 text-[10px] text-slate-500" style={{ gridColumn: pos.col, gridRow: pos.row }}><span>{index + 1}</span><div className="absolute inset-0 flex flex-wrap items-center justify-center gap-0.5">{planes.map((plane) => <PlaneToken key={plane.id} plane={plane} color={playerColors[plane.ownerId] ?? "slate"} legal={legalMoves.has(plane.id)} onMove={onMove} />)}</div></div>;
}

function FlightPlayerDock({ playerId, active, color, planes, legalMoves, onMove }: { playerId: string; active: boolean; color: string; planes: FlightPlane[]; legalMoves: Set<string>; onMove: (planeId: string) => void }): React.JSX.Element {
  const grouped = { hangar: planes.filter((plane) => plane.status === "hangar"), home: planes.filter((plane) => plane.status === "home"), finished: planes.filter((plane) => plane.status === "finished") };
  return <div className={`rounded-2xl border p-3 ${active ? "border-amber-200 bg-amber-200/10" : "border-white/10 bg-white/5"}`}><div className="flex items-center justify-between"><p className="font-black">{shortId(playerId)}</p><span className={`rounded-full px-2 py-1 text-xs font-black ${colorClass(color)}`}>{colorLabel(color)}</span></div><div className="mt-3 flex flex-wrap gap-1">{planes.map((plane) => <PlaneToken key={plane.id} plane={plane} color={color} legal={legalMoves.has(plane.id)} onMove={onMove} />)}</div><p className="mt-2 text-xs text-slate-400">机场 {grouped.hangar.length} · 终点道 {grouped.home.length} · 完成 {grouped.finished.length}</p></div>;
}

function PlaneToken({ plane, color, legal, onMove }: { plane: FlightPlane; color: string; legal: boolean; onMove: (planeId: string) => void }): React.JSX.Element {
  return <button disabled={!legal} onClick={() => onMove(plane.id)} className={`grid h-7 w-7 place-items-center rounded-full border text-xs font-black shadow ${colorClass(color)} ${legal ? "ring-2 ring-white animate-pulse" : "opacity-90"}`}>{Number(plane.id.split("_p").pop() ?? 0) + 1}</button>;
}

function planesAtTrack(planes: Record<string, FlightPlane>, index: number): FlightPlane[] {
  return Object.values(planes).filter((plane) => plane.status === "track" && plane.index === index);
}

function trackPosition(index: number): { row: number; col: number } {
  const side = Math.floor(index / 13);
  const offset = index % 13;
  if (side === 0) return { row: 1, col: offset + 1 };
  if (side === 1) return { row: offset + 1, col: 13 };
  if (side === 2) return { row: 13, col: 13 - offset };
  return { row: 13 - offset, col: 1 };
}

function colorClass(color: string): string {
  return { red: "bg-rose-500 text-white border-rose-200", yellow: "bg-amber-300 text-slate-950 border-amber-100", blue: "bg-sky-500 text-white border-sky-200", green: "bg-emerald-500 text-white border-emerald-200" }[color] ?? "bg-slate-400 text-slate-950 border-slate-200";
}

function colorLabel(color: string): string {
  return { red: "红", yellow: "黄", blue: "蓝", green: "绿" }[color] ?? color;
}
function LandlordTable({ match, message, setMessage }: { match: Match; message: string; setMessage: (message: string) => void }): React.JSX.Element {
  const user = getStoredUser();
  const [selected, setSelected] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const hand = ((match.state.private?.[user?.id ?? ""]?.hand ?? []) as CardItem[]).sort((a, b) => a.value - b.value);
  const phase = match.state.public.phase as string;
  const handCounts = match.state.public.handCounts as Record<string, number>;
  const lastPlays = (match.state.public.lastPlays ?? {}) as Record<string, { type: "cards" | "pass"; cards?: CardItem[]; combo?: { type: string } }>;
  const bottomCards = (match.state.public.bottomCards ?? []) as CardItem[];
  const currentPlayerId = match.state.currentPlayerId;
  const myTurn = currentPlayerId === user?.id && match.status === "playing";
  const deadline = Number(match.state.public.turnDeadlineAt ?? 0);
  const duration = Number(match.state.public.turnDurationMs ?? 20000);
  const secondsLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
  const progress = deadline ? Math.max(0, Math.min(1, (deadline - now) / duration)) : 0;
  const players = orderLandlordPlayers(match.players, user?.id);

  useEffect(() => setSelected([]), [match.state.turn]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  function action(type: string, payload?: Record<string, unknown>): void {
    getSocketClient().emit("match:action", { matchId: match.id, action: { type, payload } }, handleReply(setMessage));
  }

  function play(): void {
    action("play_cards", { cardIds: selected });
  }

  return (
    <section className="grid min-w-0 gap-4">
      <Card className="relative min-w-0 overflow-hidden border-emerald-200/20 bg-[radial-gradient(circle_at_center,rgba(16,185,129,.28),transparent_34%),linear-gradient(145deg,#123d2a,#071a16_58%,#2a1607)] p-2 shadow-2xl shadow-black/40 sm:p-4">
        <div className="absolute inset-x-4 top-20 h-56 sm:inset-x-10 sm:top-16 sm:h-64 rounded-[50%] border border-emerald-100/10 bg-emerald-400/10 blur-sm" />
        <div className="relative grid min-w-0 min-h-[calc(100svh-8rem)] grid-rows-[auto_minmax(180px,1fr)_auto] gap-3">
          <div className="grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(150px,190px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(170px,220px)_minmax(0,1fr)]">
            <OpponentSeat playerId={players.left} match={match} handCount={handCounts?.[players.left] ?? 0} lastPlay={lastPlays[players.left]} active={currentPlayerId === players.left} secondsLeft={secondsLeft} progress={progress} align="left" />
            <TableInfo phase={phase} match={match} bottomCards={bottomCards} secondsLeft={secondsLeft} progress={progress} />
            <OpponentSeat playerId={players.right} match={match} handCount={handCounts?.[players.right] ?? 0} lastPlay={lastPlays[players.right]} active={currentPlayerId === players.right} secondsLeft={secondsLeft} progress={progress} align="right" />
          </div>

          <div className="relative grid min-w-0 place-items-center">
            <div className="w-full min-w-0 max-w-2xl rounded-[1.5rem] sm:rounded-[2rem] border border-emerald-100/10 bg-black/18 p-3 text-center sm:p-5 shadow-[inset_0_0_50px_rgba(16,185,129,.12)]">
              <p className="text-xs uppercase tracking-[.4em] text-emerald-100/60">{tablePrompt(phase)}</p>
              <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-3 sm:gap-4">
                {phase === "playing" ? match.players.map((playerId) => <PlayedCards key={playerId} playerId={playerId} play={lastPlays[playerId]} />) : <PhaseDecisionPanel phase={phase} match={match} />}
              </div>
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-slate-950/35 p-2 shadow-2xl shadow-black/30 sm:p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-3 sm:gap-3">
              <PlayerBadge playerId={players.me} match={match} handCount={hand.length} active={currentPlayerId === players.me} secondsLeft={secondsLeft} progress={progress} />
              <ActionPanel phase={phase} myTurn={myTurn} selectedCount={selected.length} onAction={action} onPlay={play} />
            </div>
            <div className="flex min-h-44 max-w-full items-end overflow-x-auto overflow-y-visible overscroll-x-contain px-8 pb-9 pt-12 sm:min-h-48 sm:px-10 sm:pb-10 sm:pt-14">
              {hand.map((card, index) => {
                const active = selected.includes(card.id);
                return <PokerCard key={card.id} card={card} active={active} index={index} onClick={() => setSelected((prev) => active ? prev.filter((id) => id !== card.id) : [...prev, card.id])} />;
              })}
            </div>
          </div>
        </div>
      </Card>
      <StatusPanel match={match} message={message} myTurn={myTurn} />
    </section>
  );
}

function TableInfo({ phase, match, bottomCards, secondsLeft, progress }: { phase: string; match: Match; bottomCards: CardItem[]; secondsLeft: number; progress: number }): React.JSX.Element {
  const landlordId = match.state.public.landlordId as string | undefined;
  return (
    <div className="justify-self-center rounded-3xl border border-amber-200/20 bg-black/35 p-3 text-center shadow-xl shadow-black/30">
      <div className="mb-2 flex justify-center gap-1">{bottomCards.map((card) => <MiniCard key={card.id} card={card} revealed={Boolean(landlordId)} />)}</div>
      <Badge>{phaseLabel(phase)}</Badge>
      <p className="mt-2 text-sm text-slate-300">倍率 x{String(match.state.public.multiplier ?? 1)}</p>
      <Countdown secondsLeft={secondsLeft} progress={progress} />
    </div>
  );
}

function OpponentSeat({ playerId, match, handCount, lastPlay, active, secondsLeft, progress, align }: { playerId: string; match: Match; handCount: number; lastPlay?: { type: "cards" | "pass"; cards?: CardItem[] }; active: boolean; secondsLeft: number; progress: number; align: "left" | "right" }): React.JSX.Element {
  return (
    <div className={`flex min-w-0 ${align === "right" ? "md:flex-row-reverse md:text-right" : "md:text-left"} items-start gap-2 text-left sm:gap-3`}>
      <PlayerBadge playerId={playerId} match={match} handCount={handCount} active={active} secondsLeft={secondsLeft} progress={progress} />
      <div className="mt-4 min-w-0 flex-1 md:mt-8 md:min-w-28"><PlayedCards playerId={playerId} play={lastPlay} compact /></div>
    </div>
  );
}

function PlayerBadge({ playerId, match, handCount, active, secondsLeft, progress }: { playerId: string; match: Match; handCount: number; active: boolean; secondsLeft: number; progress: number }): React.JSX.Element {
  const isLandlord = match.state.public.landlordId === playerId;
  return (
    <div className={`relative rounded-2xl border p-2 sm:rounded-3xl sm:p-3 ${active ? "border-amber-200 bg-amber-300/15 shadow-[0_0_24px_rgba(251,191,36,.35)]" : "border-white/10 bg-black/35"}`}>
      <div className="grid h-11 w-11 sm:h-14 sm:w-14 place-items-center rounded-2xl bg-gradient-to-br from-amber-200 to-orange-500 text-lg font-black sm:text-xl text-slate-950">{playerId.startsWith("bot_") ? "AI" : shortId(playerId).slice(-2)}</div>
      <p className="mt-2 max-w-16 truncate sm:max-w-20 text-xs sm:text-sm font-bold">{playerId.startsWith("bot_") ? "机器人" : shortId(playerId)}</p>
      <p className="text-[11px] text-slate-300 sm:text-xs">{isLandlord ? "地主" : "农民"} · {handCount}张</p>
      {active ? <div className="absolute -right-2 -top-2"><Countdown secondsLeft={secondsLeft} progress={progress} small /></div> : null}
    </div>
  );
}

function Countdown({ secondsLeft, progress, small = false }: { secondsLeft: number; progress: number; small?: boolean }): React.JSX.Element {
  const size = small ? 40 : 58;
  return <div className="relative grid min-w-0 place-items-center rounded-full bg-slate-950 text-amber-100 ring-2 ring-amber-200/40" style={{ width: size, height: size }}><div className="absolute inset-1 rounded-full" style={{ background: `conic-gradient(#fbbf24 ${progress * 360}deg, rgba(255,255,255,.12) 0deg)` }} /><div className="relative grid h-[78%] w-[78%] place-items-center rounded-full bg-slate-950 text-sm font-black">{secondsLeft}</div></div>;
}

function ActionPanel({ phase, myTurn, selectedCount, onAction, onPlay }: { phase: string; myTurn: boolean; selectedCount: number; onAction: (type: string, payload?: Record<string, unknown>) => void; onPlay: () => void }): React.JSX.Element {
  if (!myTurn) return <p className="rounded-full bg-white/10 px-3 py-2 text-xs text-slate-300 sm:px-4 sm:text-sm">等待其他玩家行动</p>;
  if (phase === "calling") return <div className="flex flex-wrap gap-2"><Button onClick={() => onAction("call_landlord", { call: true })}>叫地主</Button><Button variant="outline" onClick={() => onAction("call_landlord", { call: false })}>不叫</Button></div>;
  if (phase === "robbing") return <div className="flex flex-wrap gap-2"><Button onClick={() => onAction("rob_landlord", { rob: true })}>抢地主</Button><Button variant="outline" onClick={() => onAction("rob_landlord", { rob: false })}>不抢</Button></div>;
  if (phase === "reveal") return <div className="flex flex-wrap gap-2"><Button onClick={() => onAction("reveal", { reveal: true })}>明牌 x2</Button><Button variant="outline" onClick={() => onAction("reveal", { reveal: false })}>不明牌</Button></div>;
  if (phase === "doubling") return <div className="flex flex-wrap gap-2"><Button onClick={() => onAction("double", { double: true })}>加倍</Button><Button variant="outline" onClick={() => onAction("double", { double: false })}>不加倍</Button></div>;
  return <div className="flex flex-wrap gap-2"><Button disabled={selectedCount === 0} onClick={onPlay}>出牌</Button><Button variant="outline" onClick={() => onAction("pass")}>不出</Button></div>;
}

function PhaseDecisionPanel({ phase, match }: { phase: string; match: Match }): React.JSX.Element {
  const players = match.players;
  const decisions = phase === "calling"
    ? (match.state.public.callDecisions as Record<string, boolean> | undefined)
    : phase === "robbing"
      ? (match.state.public.robDecisions as Record<string, boolean> | undefined)
      : phase === "doubling"
        ? (match.state.public.doubleDecisions as Record<string, boolean> | undefined)
        : {};
  if (phase === "reveal") {
    const landlordId = match.state.public.landlordId as string | undefined;
    const revealedBy = (match.state.public.revealedBy as string[] | undefined) ?? [];
    return <div className="sm:col-span-3 rounded-2xl bg-slate-950/40 p-4 text-slate-200">地主 {landlordId ? shortId(landlordId) : "待定"} 正在选择是否明牌{landlordId && revealedBy.includes(landlordId) ? "：已明牌" : ""}</div>;
  }
  return (
    <div className="sm:col-span-3 grid gap-2 sm:grid-cols-3">
      {players.map((playerId) => {
        const value = decisions?.[playerId];
        return <div key={playerId} className="rounded-2xl bg-slate-950/40 p-3 text-sm text-slate-200"><span className="font-bold">{shortId(playerId)}</span><p className="mt-1 text-slate-400">{decisionLabel(phase, value)}</p></div>;
      })}
    </div>
  );
}
function PlayedCards({ playerId, play, compact = false }: { playerId: string; play?: { type: "cards" | "pass"; cards?: CardItem[]; combo?: { type: string } }; compact?: boolean }): React.JSX.Element {
  if (!play) return <div className="text-sm text-slate-500">{compact ? "" : shortId(playerId)} 待出牌</div>;
  if (play.type === "pass") return <div className="inline-flex rounded-full bg-slate-950/70 px-4 py-2 text-sm font-black text-slate-200">不出</div>;
  const isBoom = play.combo?.type === "bomb" || play.combo?.type === "rocket";
  return <div className="min-w-0"><div className="flex max-w-full justify-center overflow-x-auto px-2 py-1 -space-x-3">{play.cards?.map((card) => <TinyPokerCard key={card.id} card={card} />)}</div>{isBoom ? <p className="mt-2 text-sm font-black text-amber-200">{play.combo?.type === "rocket" ? "火箭!" : "炸弹!"}</p> : null}</div>;
}

function PokerCard({ card, active, index, onClick }: { card: CardItem; active: boolean; index: number; onClick: () => void }): React.JSX.Element {
  const red = card.suit === "H" || card.suit === "D";
  return <button onClick={onClick} className={`relative -ml-7 first:ml-0 h-28 w-14 sm:-ml-6 sm:h-32 sm:w-16 lg:-ml-5 lg:w-[4.6rem] shrink-0 rounded-xl border bg-white p-1.5 text-left shadow-lg transition hover:-translate-y-3 sm:hover:-translate-y-4 ${active ? "-translate-y-5 border-amber-300 sm:-translate-y-7 ring-4 ring-amber-300/40" : "border-slate-200"}`} style={{ zIndex: index }}><span className={`block text-lg font-black sm:text-xl ${red ? "text-red-600" : "text-slate-950"}`}>{card.rank}</span><span className={`text-xl sm:text-2xl ${red ? "text-red-600" : "text-slate-950"}`}>{suitSymbol(card.suit)}</span></button>;
}

function TinyPokerCard({ card }: { card: CardItem }): React.JSX.Element {
  const red = card.suit === "H" || card.suit === "D";
  return <span className={`grid h-10 w-7 sm:h-14 sm:w-9 place-items-center rounded-md border border-slate-200 bg-white text-xs font-black shadow ${red ? "text-red-600" : "text-slate-950"}`}>{card.rank}{suitSymbol(card.suit)}</span>;
}

function MiniCard({ card, revealed }: { card: CardItem; revealed: boolean }): React.JSX.Element {
  return <span className={`grid h-10 w-7 sm:h-12 sm:w-8 place-items-center rounded-md border text-[10px] font-black ${revealed ? "border-slate-200 bg-white text-slate-950" : "border-amber-200/30 bg-gradient-to-br from-red-800 to-slate-950 text-amber-100"}`}>{revealed ? `${card.rank}${suitSymbol(card.suit)}` : "底"}</span>;
}

function orderLandlordPlayers(players: string[], me?: string): { me: string; left: string; right: string } {
  const meId = me && players.includes(me) ? me : players[0];
  const index = players.indexOf(meId);
  return { me: meId, left: players[(index + 1) % players.length], right: players[(index + 2) % players.length] };
}

function phaseLabel(phase: string): string {
  return { calling: "叫地主", robbing: "抢地主", reveal: "明牌", doubling: "加倍", playing: "出牌" }[phase] ?? phase;
}

function tablePrompt(phase: string): string {
  return { calling: "叫地主阶段", robbing: "抢地主阶段", reveal: "明牌选择", doubling: "加倍选择", playing: "本轮出牌" }[phase] ?? "对局进行中";
}

function decisionLabel(phase: string, value: boolean | undefined): string {
  if (value === undefined) return "等待选择";
  if (phase === "calling") return value ? "叫地主" : "不叫";
  if (phase === "robbing") return value ? "抢地主" : "不抢";
  if (phase === "doubling") return value ? "加倍" : "不加倍";
  return value ? "已选择" : "跳过";
}

function suitSymbol(suit: string): string {
  return { S: "♠", H: "♥", D: "♦", C: "♣", J: "🃏" }[suit] ?? "";
}
function StatusPanel({ match, message, myTurn }: { match: Match; message: string; myTurn: boolean }): React.JSX.Element {
  return <Card className="h-fit bg-black/25"><Badge>{gameName(match.gameId)}</Badge><h1 className="mt-3 text-3xl font-black">{match.status === "playing" ? (myTurn ? "轮到你" : "等待对手") : match.status === "draw" ? "平局" : "对局结束"}</h1><p className="mt-3 text-sm text-slate-400">回合：{match.state.turn}</p><p className="mt-2 text-sm text-slate-400">当前玩家：{shortId(match.state.currentPlayerId)}</p>{match.state.winnerId ? <p className="mt-2 text-amber-100">赢家：{shortId(match.state.winnerId)}</p> : null}{message ? <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-rose-100">{message}</p> : null}</Card>;
}

function handleReply(setMessage: (message: string) => void) {
  return (reply: { ok: boolean; message?: string }) => setMessage(reply.ok ? "" : reply.message ?? "行动失败");
}

function formatCard(card: CardItem): string {
  const suit = { S: "♠", H: "♥", D: "♦", C: "♣", J: "" }[card.suit] ?? "";
  return `${suit}${card.rank}`;
}


function gameName(gameId: string): string {
  return { gomoku: "五子棋", landlord: "斗地主", flight_chess: "飞行棋" }[gameId] ?? gameId;
}
function shortId(id: string): string {
  return id.slice(-6);
}

