import { useEffect, useMemo, useState } from "react";
import { Radio, UsersRound } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { createGuestSession, getRooms } from "@/api/game-api";
import { getStoredGuestId, getStoredSession, setStoredSession } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { RoomState, UserSession } from "@/types/network";

export function RoomPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const selectedGame = params.get("gameId") ?? "landlord";
  const selectedMode = (params.get("mode") as "online" | "ai" | "local" | null) ?? "online";
  const [session, setSession] = useState<UserSession | null>(getStoredSession());
  const [roomIdInput, setRoomIdInput] = useState("");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [rooms, setRooms] = useState<RoomState[]>([]);
  const [notice, setNotice] = useState("创建或加入房间后准备开局");

  useEffect(() => {
    void ensureSession();
    const socket = getSocketClient();
    socket.on("room:update", (nextRoom: RoomState) => {
      const current = getStoredSession();
      if (!current || !nextRoom.players.some((player) => player.userId === current.userId)) return;
      setRoom(nextRoom);
      void refreshRooms();
    });
    socket.on("rooms:update", (payload: { rooms: RoomState[] }) => setRooms(payload.rooms));
    socket.on("room:error", (payload: { message: string }) => setNotice(payload.message));
    socket.on("room:left", () => {
      setRoom(null);
      setNotice("已离开房间");
      void refreshRooms();
    });
    socket.on("match:start", (payload: { roomId: string; sessionId: string; gameId: string; mode: "online" | "ai" | "local"; players: string[] }) => {
      navigate(`/session?roomId=${encodeURIComponent(payload.roomId)}&sessionId=${encodeURIComponent(payload.sessionId)}&gameId=${encodeURIComponent(payload.gameId)}&mode=${encodeURIComponent(payload.mode)}&players=${encodeURIComponent(payload.players.join(","))}`);
    });
    void refreshRooms();
    return () => {
      socket.off("room:update");
      socket.off("rooms:update");
      socket.off("room:error");
      socket.off("room:left");
      socket.off("match:start");
    };
  }, [navigate]);

  const isHost = room?.hostId === session?.userId;
  const compatibleRooms = useMemo(() => rooms.filter((item) => item.gameId === selectedGame && item.mode === selectedMode && item.status !== "playing"), [rooms, selectedGame, selectedMode]);

  return (
    <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">斗地主房间：{room ? `#${room.roomId}` : "未加入"}</h2>
            <p className="text-sm text-slate-300">{session?.nickname} · {selectedMode === "ai" ? "一人双 AI" : "在线三人"}</p>
          </div>
          <Badge><Radio size={12} className="mr-1" />{room?.status ?? "大厅"}</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <Input value={roomIdInput} onChange={(event) => setRoomIdInput(event.target.value.toUpperCase())} placeholder="房间号，如 8A88" />
          <Button onClick={() => createRoom()} disabled={!session || Boolean(room)}>创建房间</Button>
          <Button variant="outline" onClick={() => joinRoom(roomIdInput)} disabled={!session || Boolean(room)}>加入房间</Button>
        </div>
        <p className="text-sm text-amber-100">{notice}</p>

        <div className="grid gap-3 md:grid-cols-3">
          {Array.from({ length: room?.maxPlayers ?? (selectedMode === "ai" ? 1 : 3) }).map((_, index) => {
            const player = room?.players[index];
            return (
              <div key={index} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-sm font-semibold text-white">座位 {index + 1}</p>
                {player ? (
                  <div className="mt-2 space-y-2 text-sm text-slate-200">
                    <p>{player.nickname} {player.userId === room?.hostId ? "（房主）" : ""}</p>
                    <Badge className={player.ready ? "border-emerald-300/40 bg-emerald-500/10" : "border-slate-300/30 bg-slate-500/10"}>{player.ready ? "已准备" : "未准备"}</Badge>
                    <Badge>{player.connected === false ? "离线" : player.kind === "guest" ? "游客" : "在线"}</Badge>
                  </div>
                ) : <p className="mt-2 text-sm text-slate-400">等待玩家</p>}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={toggleReady} disabled={!room}>准备/取消准备</Button>
          <Button onClick={startRoom} disabled={!room || !isHost}>开始对局</Button>
          <Button variant="ghost" onClick={leaveRoom} disabled={!room}>离开房间</Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-2"><UsersRound size={18} /><h3 className="font-semibold text-white">可加入房间</h3></div>
        {compatibleRooms.length === 0 ? <p className="text-sm text-slate-300">暂无房间，创建一个吧。</p> : compatibleRooms.map((item) => (
          <button key={item.roomId} className="rounded-xl border border-white/10 bg-white/5 p-3 text-left text-sm text-slate-100 hover:bg-white/10" onClick={() => joinRoom(item.roomId)}>
            #{item.roomId} · {item.players.length}/{item.maxPlayers ?? 3} · {item.players.map((p) => p.nickname).join("、")}
          </button>
        ))}
      </Card>
    </section>
  );

  async function ensureSession(): Promise<void> {
    let current = getStoredSession();
    if (!current) {
      current = await createGuestSession(getStoredGuestId());
      setStoredSession(current);
    }
    setSession(current);
  }

  function identity(): Record<string, string> | null {
    const current = session ?? getStoredSession();
    return current ? { userId: current.userId, nickname: current.nickname, token: current.token, guestId: current.kind === "guest" ? current.userId : "", kind: current.kind ?? "user" } : null;
  }

  function createRoom(): void {
    const id = roomIdInput || randomRoomId();
    const current = identity();
    if (!current) return;
    getSocketClient().emit("room:create", { roomId: id, gameId: selectedGame, mode: selectedMode, identity: current });
    setRoomIdInput(id);
  }

  function joinRoom(id: string): void {
    const current = identity();
    if (!current) return;
    getSocketClient().emit("room:join", { roomId: id, identity: current });
  }

  function toggleReady(): void {
    if (room && session) getSocketClient().emit("room:ready", { roomId: room.roomId, userId: session.userId });
  }

  function startRoom(): void {
    if (room && session) getSocketClient().emit("room:start", { roomId: room.roomId, userId: session.userId });
  }

  function leaveRoom(): void {
    if (room && session) getSocketClient().emit("room:leave", { roomId: room.roomId, userId: session.userId });
  }

  async function refreshRooms(): Promise<void> {
    try {
      const result = await getRooms();
      setRooms(result.rooms);
    } catch {
      setNotice("无法刷新房间列表，请确认后端服务已启动");
    }
  }
}

function randomRoomId(): string {
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}
