import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getRoom } from "@/api/game-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStoredUser } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { Room } from "@/types/game";

export function RoomPage(): React.JSX.Element {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const user = getStoredUser();
  const [room, setRoom] = useState<Room | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const socket = getSocketClient();
    socket.on("room:state", setRoom);
    socket.on("match:state", (match: { id: string }) => navigate(`/match/${match.id}`));
    void getRoom(code).then(({ room }) => {
      setRoom(room);
      socket.emit("room:join", { code }, () => undefined);
    }).catch((error) => setMessage(error instanceof Error ? error.message : "房间不存在"));
    return () => {
      socket.off("room:state", setRoom);
      socket.off("match:state");
    };
  }, [code, navigate]);

  function setReady(ready: boolean): void {
    if (!room) return;
    getSocketClient().emit("room:ready", { roomId: room.id, ready }, handleReply);
  }

  function start(): void {
    if (!room) return;
    getSocketClient().emit("room:start", { roomId: room.id }, handleReply);
  }

  function addBot(): void {
    if (!room) return;
    getSocketClient().emit("room:add-bot", { roomId: room.id }, handleReply);
  }

  function handleReply(reply: { ok: boolean; message?: string }): void {
    if (!reply.ok) setMessage(reply.message ?? "操作失败");
  }

  if (!room) return <Card>{message || "正在进入房间..."}</Card>;
  const me = room.players.find((player) => player.userId === user?.id);
  const isOwner = room.ownerId === user?.id;
  const gameName = room.gameId === "landlord" ? "斗地主" : "五子棋";

  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card className="border-amber-200/20 bg-black/30">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge>{gameName}</Badge>
            <h1 className="mt-3 text-5xl font-black">房间 {room.code}</h1>
            <p className="mt-3 text-slate-300">复制房间码邀请好友。所有玩家准备后，房主可以开局。</p>
          </div>
          <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(room.code)}>复制房间码</Button>
        </div>
        {message ? <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-rose-100">{message}</p> : null}
        <div className="mt-8 grid gap-3 md:grid-cols-3">
          {room.players.map((player) => (
            <div key={player.userId} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-lg font-bold">{player.nickname}</p>
              <p className="mt-2 text-sm text-slate-400">{player.isBot ? "机器人" : player.userId === room.ownerId ? "房主" : "玩家"} · {player.connected ? "在线" : "离线"}</p>
              <Badge className="mt-4">{player.ready ? "已准备" : "未准备"}</Badge>
            </div>
          ))}
        </div>
      </Card>
      <Card className="h-fit bg-black/25">
        <h2 className="text-2xl font-black">开局控制</h2>
        <p className="mt-2 text-sm text-slate-400">当前状态：{room.status}</p>
        <div className="mt-6 flex flex-col gap-3">
          {!isOwner ? <Button onClick={() => setReady(!me?.ready)}>{me?.ready ? "取消准备" : "准备"}</Button> : null}
          {isOwner ? <Button onClick={addBot} variant="outline">增加机器人</Button> : null}
          {isOwner ? <Button onClick={start}>开始游戏</Button> : null}
          <Button variant="ghost" onClick={() => navigate("/")}>返回大厅</Button>
        </div>
      </Card>
    </section>
  );
}

