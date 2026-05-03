import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCatalog } from "@/api/game-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { GameCatalogItem, Room } from "@/types/game";
import { getSocketClient } from "@/socket/client";

export function LobbyPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => { void getCatalog().then((data) => setGames(data.games)); }, []);

  async function createRoom(gameId: string): Promise<void> {
    setMessage("");
    const socket = getSocketClient();
    socket.emit("room:create", { gameId }, (reply: { ok: boolean; room?: Room; message?: string }) => {
      if (reply.ok && reply.room) navigate(`/room/${reply.room.code}`);
      else setMessage(reply.message ?? "创建房间失败");
    });
  }

  async function joinRoom(): Promise<void> {
    if (!joinCode.trim()) return;
    const socket = getSocketClient();
    socket.emit("room:join", { code: joinCode.trim() }, (reply: { ok: boolean; room?: Room; message?: string }) => {
      if (reply.ok && reply.room) navigate(`/room/${reply.room.code}`);
      else setMessage(reply.message ?? "加入房间失败");
    });
  }

  return (
    <section className="flex flex-col gap-6">
      <Card className="overflow-hidden border-amber-200/20 bg-gradient-to-br from-amber-500/20 via-emerald-500/10 to-slate-950/40">
        <p className="text-sm uppercase tracking-[.35em] text-amber-200">Playable MVP</p>
        <h1 className="mt-3 text-4xl font-black md:text-6xl">开房、邀请、准备，直接开局。</h1>
        <p className="mt-4 max-w-3xl text-slate-300">重构版只保留核心闭环：登录用户、房间码邀请、实时对局、战绩结算。首发斗地主与五子棋。</p>
      </Card>

      <Card className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="输入房间码，例如 A1B2C3" />
        <Button onClick={joinRoom}>加入房间</Button>
        {message ? <p className="text-sm text-rose-200 md:col-span-2">{message}</p> : null}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {games.map((game) => (
          <Card key={game.id} className="flex min-h-64 flex-col justify-between border-white/10 bg-black/25">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <Badge>{game.category === "card" ? "卡牌" : "棋类"}</Badge>
                <span className="text-sm text-slate-400">{game.minPlayers}-{game.maxPlayers} 人</span>
              </div>
              <h2 className="text-3xl font-black text-white">{game.name}</h2>
              <p className="mt-3 text-slate-300">{game.description}</p>
            </div>
            <Button className="mt-6" onClick={() => void createRoom(game.id)}>创建{game.name}房间</Button>
          </Card>
        ))}
      </div>
    </section>
  );
}
