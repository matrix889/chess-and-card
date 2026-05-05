import { useEffect, useState } from "react";
import boardAsset from "@/assets/flight-chess/board.svg";
import planeBlue from "@/assets/flight-chess/plane-blue.svg";
import planeGreen from "@/assets/flight-chess/plane-green.svg";
import planeRed from "@/assets/flight-chess/plane-red.svg";
import planeYellow from "@/assets/flight-chess/plane-yellow.svg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStoredUser } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { Match } from "@/types/game";

interface FlightPlane { id: string; ownerId: string; status: "hangar" | "track" | "home" | "finished"; index?: number; step?: number }
interface Slot { x: number; y: number }
interface AirportLayout { x: number; y: number; slots: Slot[] }

const planeAssets: Record<string, string> = { red: planeRed, yellow: planeYellow, blue: planeBlue, green: planeGreen };
const trackSlots = [
  [35.7, 12.6], [41.7, 12.6], [47.7, 12.6], [53.7, 12.6], [59.7, 12.6], [65.7, 12.6], [47.7, 18.6], [47.7, 24.6], [47.7, 30.6], [47.7, 36.6], [47.7, 42.6], [47.7, 48.6], [50, 48.6],
  [53.7, 12.6], [53.7, 18.6], [53.7, 24.6], [53.7, 30.6], [53.7, 36.6], [53.7, 42.6], [71.7, 35.7], [77.7, 35.7], [83.7, 35.7], [89.7, 35.7], [89.7, 41.7], [89.7, 47.7], [89.7, 53.7],
  [89.7, 59.7], [83.7, 59.7], [83.7, 65.7], [83.7, 71.7], [83.7, 77.7], [83.7, 83.7], [65.7, 83.7], [59.7, 83.7], [53.7, 83.7], [47.7, 83.7], [41.7, 83.7], [35.7, 83.7], [50, 83.7],
  [53.7, 77.7], [53.7, 71.7], [53.7, 65.7], [53.7, 59.7], [53.7, 53.7], [53.7, 51.7], [30.6, 35.7], [24.6, 35.7], [18.6, 35.7], [12.6, 35.7], [12.6, 41.7], [12.6, 47.7], [12.6, 53.7]
].map(([x, y]) => ({ x, y }));
const airportSlots: Record<string, AirportLayout> = {
  red: { x: 20, y: 20, slots: [{ x: 16.6, y: 16.6 }, { x: 25.6, y: 16.6 }, { x: 16.6, y: 25.6 }, { x: 25.6, y: 25.6 }] },
  yellow: { x: 80, y: 20, slots: [{ x: 75.8, y: 16.6 }, { x: 84.8, y: 16.6 }, { x: 75.8, y: 25.6 }, { x: 84.8, y: 25.6 }] },
  blue: { x: 80, y: 80, slots: [{ x: 75.8, y: 75.8 }, { x: 84.8, y: 75.8 }, { x: 75.8, y: 84.8 }, { x: 84.8, y: 84.8 }] },
  green: { x: 20, y: 80, slots: [{ x: 16.6, y: 75.8 }, { x: 25.6, y: 75.8 }, { x: 16.6, y: 84.8 }, { x: 25.6, y: 84.8 }] }
};
const homeSlots: Record<string, Slot[]> = {
  red: [{ x: 18.6, y: 47.7 }, { x: 24.6, y: 47.7 }, { x: 30.6, y: 47.7 }, { x: 36.6, y: 47.7 }, { x: 42.6, y: 47.7 }, { x: 46.6, y: 47.7 }],
  yellow: [{ x: 47.7, y: 18.6 }, { x: 47.7, y: 24.6 }, { x: 47.7, y: 30.6 }, { x: 47.7, y: 36.6 }, { x: 47.7, y: 42.6 }, { x: 47.7, y: 46.6 }],
  blue: [{ x: 83.7, y: 47.7 }, { x: 77.7, y: 47.7 }, { x: 71.7, y: 47.7 }, { x: 65.7, y: 47.7 }, { x: 59.7, y: 47.7 }, { x: 53.4, y: 47.7 }],
  green: [{ x: 53.7, y: 83.7 }, { x: 53.7, y: 77.7 }, { x: 53.7, y: 71.7 }, { x: 53.7, y: 65.7 }, { x: 53.7, y: 59.7 }, { x: 53.7, y: 53.4 }]
};
const finishSlots: Record<string, Slot[]> = {
  red: [{ x: 47, y: 46.8 }, { x: 45.5, y: 49.2 }, { x: 47, y: 51.6 }, { x: 48.4, y: 49.2 }],
  yellow: [{ x: 50, y: 44.8 }, { x: 48.5, y: 47.2 }, { x: 51.5, y: 47.2 }, { x: 50, y: 49 }],
  blue: [{ x: 53, y: 46.8 }, { x: 51.6, y: 49.2 }, { x: 53, y: 51.6 }, { x: 54.5, y: 49.2 }],
  green: [{ x: 50, y: 51 }, { x: 48.5, y: 53 }, { x: 51.5, y: 53 }, { x: 50, y: 55 }]
};

export function FlightChessBoard({ match, message, setMessage }: { match: Match; message: string; setMessage: (message: string) => void }): React.JSX.Element {
  const user = getStoredUser();
  const planes = (match.state.public.planes ?? {}) as Record<string, FlightPlane>;
  const playerColors = (match.state.public.playerColors ?? {}) as Record<string, string>;
  const legalMoves = new Set((match.state.public.legalMoves ?? []) as string[]);
  const events = (match.state.public.events ?? []) as string[];
  const phase = match.state.public.phase as string;
  const dice = match.state.public.dice as number | undefined;
  const myTurn = match.state.currentPlayerId === user?.id && match.status === "playing";
  const [rolling, setRolling] = useState(false);
  const [shownDice, setShownDice] = useState(dice ?? 1);

  useEffect(() => {
    if (!rolling && dice) setShownDice(dice);
  }, [dice, rolling]);

  function roll(): void {
    if (!myTurn || phase !== "roll" || rolling) return;
    setRolling(true);
    window.setTimeout(() => {
      setRolling(false);
      if (dice) setShownDice(dice);
    }, 760);
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "roll_dice" } }, handleReply(setMessage));
  }

  function move(planeId: string): void {
    if (!myTurn || phase !== "move" || !legalMoves.has(planeId)) return;
    getSocketClient().emit("match:action", { matchId: match.id, action: { type: "move_plane", payload: { planeId } } }, handleReply(setMessage));
  }

  return (
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="overflow-hidden border-amber-200/20 bg-[radial-gradient(circle_at_20%_16%,rgba(186,230,253,.7),transparent_28%),linear-gradient(145deg,#60a5fa,#1d4ed8_52%,#0f2f75)] p-3 shadow-2xl shadow-black/40 sm:p-5">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="relative"><PlayerCornerPanels match={match} playerColors={playerColors} planes={planes} /><FlightBoardCanvas planes={planes} playerColors={playerColors} legalMoves={legalMoves} onMove={move} /></div>
          <div className="grid content-start gap-3">
            {match.players.map((playerId) => <PlayerCard key={playerId} playerId={playerId} active={match.state.currentPlayerId === playerId} color={playerColors[playerId] ?? "slate"} planes={Object.values(planes).filter((plane) => plane.ownerId === playerId)} />)}
          </div>
        </div>
      </Card>
      <aside className="space-y-4">
        <Card className="overflow-hidden border-white/10 bg-black/30">
          <Badge>飞行棋</Badge>
          <h2 className="mt-3 text-3xl font-black">{myTurn ? phase === "roll" ? "轮到你摇骰" : "选择飞机移动" : "等待对手"}</h2>
          <div className="mt-5 grid place-items-center rounded-3xl bg-white/10 p-5 [perspective:760px]">
            <DiceCube value={shownDice} rolling={rolling} />
          </div>
          {myTurn && phase === "roll" ? <Button className="mt-5 w-full" size="lg" disabled={rolling} onClick={roll}>{rolling ? "摇骰中..." : "摇骰子"}</Button> : null}
          {myTurn && phase === "move" ? <p className="mt-4 rounded-2xl bg-amber-300/15 p-3 text-sm font-bold text-amber-100">带金色光圈的飞机可以移动，点击飞机完成本回合。</p> : null}
        </Card>
        <StatusMini match={match} message={message} />
        <Card className="bg-black/25"><h3 className="font-black">事件广播</h3><div className="mt-3 space-y-2 text-sm text-slate-300">{events.length ? events.slice(0, 6).map((event, index) => <p key={`${event}-${index}`} className="rounded-xl bg-white/5 px-3 py-2">{event}</p>) : <p>暂无事件</p>}</div></Card>
      </aside>
    </section>
  );
}

function PlayerCornerPanels({ match, playerColors, planes }: { match: Match; playerColors: Record<string, string>; planes: Record<string, FlightPlane> }): React.JSX.Element {
  return <div className="pointer-events-none absolute inset-0 z-20 hidden lg:block">{match.players.map((playerId) => { const color = playerColors[playerId] ?? "red"; const pos = cornerPanelPosition(color); const finished = Object.values(planes).filter((plane) => plane.ownerId === playerId && plane.status === "finished").length; return <div key={playerId} className="absolute w-28 rounded-2xl border border-white/60 bg-sky-100/85 p-2 text-center text-xs font-black text-slate-900 shadow-lg" style={pos}><span className={`mx-auto mb-1 block h-3 w-12 rounded-full ${barColor(color)}`} />{playerId.startsWith("bot_") ? "AI" : shortId(playerId)}<br />完成 {finished}/4</div>; })}</div>;
}

function FlightBoardCanvas({ planes, playerColors, legalMoves, onMove }: { planes: Record<string, FlightPlane>; playerColors: Record<string, string>; legalMoves: Set<string>; onMove: (planeId: string) => void }): React.JSX.Element {
  const rendered = Object.values(planes).map((plane) => ({ plane, slot: slotForPlane(plane, playerColors), color: playerColors[plane.ownerId] ?? "slate" })).filter((item): item is { plane: FlightPlane; slot: Slot; color: string } => Boolean(item.slot));
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[820px] rounded-[2.25rem] border border-white/15 bg-sky-200 p-2 shadow-[inset_0_0_45px_rgba(146,64,14,.18),0_28px_80px_rgba(0,0,0,.38)] sm:p-3">
      <div className="relative h-full w-full overflow-hidden rounded-[1.75rem] bg-sky-700">
        <img src={boardAsset} alt="飞行棋棋盘" className="absolute inset-0 h-full w-full select-none object-contain" draggable={false} />
        {rendered.map(({ plane, slot, color }, index) => <PlaneOverlay key={plane.id} plane={plane} slot={offsetSlot(slot, index, rendered)} color={color} legal={legalMoves.has(plane.id)} onMove={onMove} />)}
      </div>
    </div>
  );
}

function PlaneOverlay({ plane, slot, color, legal, onMove }: { plane: FlightPlane; slot: Slot; color: string; legal: boolean; onMove: (planeId: string) => void }): React.JSX.Element {
  return <button disabled={!legal} onClick={() => onMove(plane.id)} className={`absolute h-[8.2%] w-[8.2%] -translate-x-1/2 -translate-y-1/2 transition ${legal ? "z-20 scale-110 drop-shadow-[0_0_12px_rgba(250,204,21,.95)] hover:scale-125" : "drop-shadow-[0_7px_7px_rgba(15,23,42,.45)]"}`} style={{ left: `${slot.x}%`, top: `${slot.y}%` }} title={`飞机 ${planeNumber(plane.id)}`}><img src={planeAssets[color] ?? planeRed} alt="飞机" className="h-full w-full" draggable={false} /><span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-slate-950 text-[10px] font-black text-white ring-1 ring-white/70">{planeNumber(plane.id)}</span>{legal ? <span className="absolute inset-0 -z-10 rounded-full bg-amber-200/60 animate-ping" /> : null}</button>;
}

function DiceCube({ value, rolling }: { value: number; rolling: boolean }): React.JSX.Element {
  const transform = rolling ? "rotateX(720deg) rotateY(540deg) rotateZ(360deg) scale(1.08)" : diceTransform(value);
  return <div className="relative h-24 w-24 transition-transform duration-700 [transform-style:preserve-3d]" style={{ transform }}><DiceFace value={1} className="[transform:rotateY(0deg)_translateZ(48px)]" /><DiceFace value={6} className="[transform:rotateY(180deg)_translateZ(48px)]" /><DiceFace value={3} className="[transform:rotateY(90deg)_translateZ(48px)]" /><DiceFace value={4} className="[transform:rotateY(-90deg)_translateZ(48px)]" /><DiceFace value={2} className="[transform:rotateX(90deg)_translateZ(48px)]" /><DiceFace value={5} className="[transform:rotateX(-90deg)_translateZ(48px)]" /></div>;
}

function DiceFace({ value, className }: { value: number; className: string }): React.JSX.Element {
  return <div className={`absolute inset-0 rounded-2xl border-4 border-amber-100 bg-gradient-to-br from-white to-orange-50 shadow-xl ${className}`}><div className="grid h-full w-full grid-cols-3 grid-rows-3 p-4">{dicePips(value).map((pos) => <span key={pos} className="place-self-center rounded-full bg-rose-600" style={{ gridArea: pos, width: 12, height: 12 }} />)}</div></div>;
}

function PlayerCard({ playerId, active, color, planes }: { playerId: string; active: boolean; color: string; planes: FlightPlane[] }): React.JSX.Element {
  const finished = planes.filter((plane) => plane.status === "finished").length;
  const hangar = planes.filter((plane) => plane.status === "hangar").length;
  return <div className={`rounded-2xl border p-3 ${active ? "border-amber-200 bg-amber-200/15 shadow-lg shadow-amber-950/20" : "border-white/10 bg-white/8"}`}><div className="flex items-center justify-between"><div><p className="font-black">{playerId.startsWith("bot_") ? "AI 机器人" : shortId(playerId)}</p><p className="text-xs text-slate-400">机场 {hangar} · 完成 {finished}/4</p></div><span className={`rounded-full px-2 py-1 text-xs font-black ${colorClass(color)}`}>{colorLabel(color)}</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full ${barColor(color)}`} style={{ width: `${finished * 25}%` }} /></div></div>;
}

function slotForPlane(plane: FlightPlane, playerColors: Record<string, string>): Slot | undefined {
  const color = playerColors[plane.ownerId] ?? "red";
  if (plane.status === "track") return trackSlots[Number(plane.index ?? 0)];
  if (plane.status === "home") return homeSlots[color]?.[Number(plane.step ?? 0)];
  if (plane.status === "finished") return finishSlots[color]?.[planeNumber(plane.id) - 1];
  return airportSlots[color]?.slots[planeNumber(plane.id) - 1];
}

function offsetSlot(slot: Slot, index: number, all: Array<{ plane: FlightPlane; slot: Slot; color: string }>): Slot {
  const same = all.filter((item) => Math.abs(item.slot.x - slot.x) < 0.01 && Math.abs(item.slot.y - slot.y) < 0.01);
  const localIndex = Math.max(0, same.findIndex((item) => all[index]?.plane.id === item.plane.id));
  if (same.length <= 1) return slot;
  const offsets = [{ x: -1.2, y: -1.2 }, { x: 1.2, y: -1.2 }, { x: -1.2, y: 1.2 }, { x: 1.2, y: 1.2 }];
  return { x: slot.x + offsets[localIndex % offsets.length].x, y: slot.y + offsets[localIndex % offsets.length].y };
}

function cornerPanelPosition(color: string): React.CSSProperties {
  return { red: { left: "1%", top: "1%" }, yellow: { right: "1%", top: "1%" }, blue: { right: "1%", bottom: "1%" }, green: { left: "1%", bottom: "1%" } }[color] ?? { left: "1%", top: "1%" };
}

function handleReply(setMessage: (message: string) => void) {
  return (reply: { ok: boolean; message?: string }) => setMessage(reply.ok ? "" : reply.message ?? "行动失败");
}

function shortId(id: string): string {
  return id.slice(-6);
}

function planeNumber(id: string): number {
  return Number(id.split("_p").pop() ?? 0) + 1;
}

function diceTransform(value: number): string {
  return { 1: "rotateX(0deg) rotateY(0deg)", 2: "rotateX(-90deg) rotateY(0deg)", 3: "rotateX(0deg) rotateY(-90deg)", 4: "rotateX(0deg) rotateY(90deg)", 5: "rotateX(90deg) rotateY(0deg)", 6: "rotateX(0deg) rotateY(180deg)" }[value] ?? "rotateX(0deg) rotateY(0deg)";
}

function dicePips(value: number): string[] {
  return { 1: ["2 / 2"], 2: ["1 / 1", "3 / 3"], 3: ["1 / 1", "2 / 2", "3 / 3"], 4: ["1 / 1", "1 / 3", "3 / 1", "3 / 3"], 5: ["1 / 1", "1 / 3", "2 / 2", "3 / 1", "3 / 3"], 6: ["1 / 1", "1 / 3", "2 / 1", "2 / 3", "3 / 1", "3 / 3"] }[value] ?? ["2 / 2"];
}

function StatusMini({ match, message }: { match: Match; message: string }): React.JSX.Element {
  return <Card className="bg-black/25"><p className="text-sm text-slate-400">回合：{match.state.turn}</p><p className="mt-2 text-sm text-slate-400">当前玩家：{shortId(match.state.currentPlayerId)}</p>{match.state.winnerId ? <p className="mt-2 text-amber-100">赢家：{shortId(match.state.winnerId)}</p> : null}{message ? <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-rose-100">{message}</p> : null}</Card>;
}

function colorClass(color: string): string {
  return { red: "bg-rose-500 text-white border-rose-200", yellow: "bg-amber-300 text-slate-950 border-amber-100", blue: "bg-sky-500 text-white border-sky-200", green: "bg-emerald-500 text-white border-emerald-200" }[color] ?? "bg-slate-400 text-slate-950 border-slate-200";
}

function colorLabel(color: string): string {
  return { red: "红", yellow: "黄", blue: "蓝", green: "绿" }[color] ?? color;
}

function barColor(color: string): string {
  return { red: "bg-rose-400", yellow: "bg-amber-300", blue: "bg-sky-400", green: "bg-emerald-400" }[color] ?? "bg-slate-400";
}
