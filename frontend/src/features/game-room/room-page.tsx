import { useEffect, useMemo, useState } from "react";
import { UsersRound, UserPlus, Radio } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { getCapabilities, getFeatureFlags, getRooms } from "@/api/game-api";
import { getStoredSession } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { RoomState } from "@/types/network";

export function RoomPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const selectedGame = params.get("gameId") ?? "gomoku";
  const selectedMode = (params.get("mode") as "online" | "ai" | "local" | null) ?? "online";

  const session = getStoredSession();
  const [roomIdInput, setRoomIdInput] = useState("");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomState[]>([]);

  const [friendId, setFriendId] = useState("");
  const [notice, setNotice] = useState("准备后由房主开局");
  const [launchGuard, setLaunchGuard] = useState<{ allowed: boolean; reason: string }>({ allowed: true, reason: "" });

  useEffect(() => {
    if (!session) {
      navigate("/profile");
      return;
    }

    void (async () => {
      try {
        const [flags, capabilities] = await Promise.all([getFeatureFlags(), getCapabilities()]);
        const guard = resolveLaunchGuard(selectedGame, selectedMode, flags, capabilities.supportedGames);
        setLaunchGuard(guard);
        if (!guard.allowed) {
          setNotice(guard.reason);
        }
      } catch {
        try {
          const flags = await getFeatureFlags();
          const guard = resolveLaunchGuard(selectedGame, selectedMode, flags, null);
          setLaunchGuard(guard);
          if (!guard.allowed) {
            setNotice(guard.reason);
          }
        } catch {
          setLaunchGuard({ allowed: true, reason: "" });
          setNotice("连接服务异常，已进入兼容模式，请稍后重试");
        }
      }
    })();

    const socket = getSocketClient();
    socket.on("room:update", (nextRoom: RoomState) => {
      if (!isCurrentUserInRoom(nextRoom, session.userId)) {
        return;
      }
      if (activeRoomId && nextRoom.roomId !== activeRoomId) {
        return;
      }
      setRoom(nextRoom);
      setActiveRoomId(nextRoom.roomId);
      void refreshRooms();
    });

    socket.on("room:error", (payload: { message: string }) => setNotice(payload.message));
    socket.on("room:left", (payload: { roomId: string }) => {
      if (activeRoomId && payload.roomId !== activeRoomId) {
        return;
      }
      setRoom(null);
      setActiveRoomId(null);
      setNotice(`已离开房间 #${payload.roomId}`);
      void refreshRooms();
    });
    socket.on("match:start", (payload: { roomId: string; sessionId: string; gameId: string; mode: "online" | "ai" | "local"; players: string[] }) => {
      navigate(
        `/session?roomId=${encodeURIComponent(payload.roomId)}&sessionId=${encodeURIComponent(payload.sessionId)}&gameId=${encodeURIComponent(payload.gameId)}&mode=${encodeURIComponent(payload.mode)}&players=${encodeURIComponent(payload.players.join(","))}`
      );
    });

    void refreshRooms();

    return () => {
      socket.off("room:update");
      socket.off("room:error");
      socket.off("room:left");
      socket.off("match:start");
    };
  }, [activeRoomId, navigate, selectedGame, selectedMode, session]);

  const isHost = useMemo(() => room?.hostId === session?.userId, [room?.hostId, session?.userId]);
  const roomActionsDisabled = !launchGuard.allowed;
  const compatibleRooms = useMemo(() => rooms.filter((item) => item.gameId === selectedGame && item.mode === selectedMode), [rooms, selectedGame, selectedMode]);


  if (!session) {
    return <section className="text-sm text-slate-200">请先登录后再使用好友房间。</section>;
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">好友房间：{room ? `#${room.roomId}` : "未加入"}</h2>
            <p className="text-sm text-slate-300">游戏：{selectedGame} · 模式：{formatMode(selectedMode)}</p>
          </div>
          <Badge className="border-emerald-300/40 bg-emerald-500/10 text-emerald-100">
            <Radio size={12} className="mr-1" />{room ? "房间在线" : "大厅状态"}
          </Badge>
        </div>

        <div className="flex flex-wrap gap-2">
          <Input value={roomIdInput} onChange={(event) => setRoomIdInput(event.target.value.toUpperCase().replace(/\s+/g, ""))} placeholder="输入房间号，如 A7K9（4-12位字母数字）" />

          <Button onClick={createRoom} disabled={roomActionsDisabled}>创建房间</Button>
          <Button variant="outline" onClick={joinRoom} disabled={roomActionsDisabled}>
            加入房间
          </Button>
          <Button variant="ghost" onClick={() => void refreshRooms()}>
            刷新大厅
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {(room?.players ?? []).map((item) => (
            <Card key={item.userId} className="border-white/10 bg-white/5 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UsersRound size={15} />
                  <p className="text-sm font-medium text-white">{item.nickname}</p>
                </div>
                <span className="text-xs text-slate-300">{item.ready ? "已准备" : "未准备"}</span>
              </div>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={toggleReady} disabled={!room || roomActionsDisabled}>
            准备 / 取消准备
          </Button>
          <Button variant="outline" onClick={startMatch} disabled={!room || !isHost || roomActionsDisabled}>
            开始对局
          </Button>
          <Button variant="ghost" onClick={leaveRoom} disabled={!room}>
            离开房间
          </Button>
        </div>

        <p className="text-xs text-slate-300">{notice}</p>
        {roomActionsDisabled ? (
          <p className="text-xs text-amber-300">当前游戏或模式暂不可用，请返回大厅选择可开局条目。</p>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold text-white">在线房间（可加入）</h3>
        <div className="flex max-h-72 flex-col gap-2 overflow-auto pr-1">
          {compatibleRooms.length === 0 ? (
            <p className="text-sm text-slate-300">当前游戏/模式暂无可加入房间</p>
          ) : (
            compatibleRooms.map((item) => (
              <button
                key={item.roomId}
                className="rounded-lg border border-white/10 bg-white/5 p-2 text-left text-sm text-slate-200 hover:bg-white/10"
                onClick={() => {
                  setRoomIdInput(item.roomId);
                }}
              >
                #{item.roomId} · {item.gameId} · {formatMode(item.mode)} · {item.players.length}/2 人 · {item.status === "playing" ? "对局中" : "可加入"}
              </button>
            ))
          )}
        </div>

        <h3 className="text-lg font-semibold text-white">邀请好友</h3>
        <Input value={friendId} onChange={(event) => setFriendId(event.target.value)} placeholder="输入好友ID，例如 u_2" />
        <Button
          className="w-full"
          onClick={() => setNotice(friendId ? `已向 ${friendId} 发送房间邀请（演示）` : "请输入好友ID")}
        >
          <UserPlus size={16} className="mr-1" />发送邀请
        </Button>
      </Card>
    </section>
  );

  async function refreshRooms(): Promise<void> {
    try {
      const response = await getRooms();
      setRooms(response.rooms);
    } catch {
      setNotice("房间列表刷新失败，请稍后重试");
    }
  }


  function createRoom(): void {
    if (!launchGuard.allowed) {
      setNotice(launchGuard.reason);
      return;
    }

    const currentSession = session;
    if (!currentSession) {
      setNotice("请先登录");
      return;
    }

    const roomId = normalizeRoomId(roomIdInput) ?? randomRoomId();
    if (!normalizeRoomId(roomId)) {
      setNotice("房间号需为 4-12 位字母数字");
      return;
    }

    const socket = getSocketClient();
    setRoomIdInput(roomId);
    socket.emit("room:create", {
      roomId,
      hostId: currentSession.userId,
      nickname: currentSession.nickname,
      gameId: selectedGame,
      mode: selectedMode
    });
    setActiveRoomId(roomId);
    setNotice(`已创建房间 #${roomId}`);

  }

  function joinRoom(): void {
    if (!launchGuard.allowed) {
      setNotice(launchGuard.reason);
      return;
    }

    const currentSession = session;
    if (!currentSession) {
      setNotice("请先登录");
      return;
    }

    const roomId = normalizeRoomId(roomIdInput);
    if (!roomId) {
      setNotice("房间号需为 4-12 位字母数字");
      return;
    }

    const targetRoom = rooms.find((item) => item.roomId === roomId);
    if (targetRoom && (targetRoom.gameId !== selectedGame || targetRoom.mode !== selectedMode)) {
      setNotice("该房间与当前游戏/模式不匹配，请切换后再加入");
      return;
    }
    if (targetRoom?.status === "playing") {
      setNotice("该房间正在对局中，暂不可加入");
      return;
    }
    if (targetRoom && targetRoom.players.length >= 2 && !targetRoom.players.some((item) => item.userId === currentSession.userId)) {
      setNotice("该房间已满");
      return;
    }

    const socket = getSocketClient();

    socket.emit("room:join", {
      roomId,
      userId: currentSession.userId,
      nickname: currentSession.nickname
    });
    setActiveRoomId(roomId);
    setNotice(`正在加入 #${roomId}`);

  }

  function toggleReady(): void {
    const currentSession = session;
    if (!room || !currentSession) {
      return;
    }
    const socket = getSocketClient();
    socket.emit("room:toggle-ready", { roomId: room.roomId, userId: currentSession.userId });
  }

  function startMatch(): void {
    if (!launchGuard.allowed) {
      setNotice(launchGuard.reason);
      return;
    }

    const currentSession = session;
    if (!room || !currentSession) {
      return;
    }
    const socket = getSocketClient();
    socket.emit("room:start", { roomId: room.roomId, userId: currentSession.userId });
  }

  function leaveRoom(): void {
    const currentSession = session;
    if (!room || !currentSession) {
      return;
    }
    const socket = getSocketClient();
    socket.emit("room:leave", { roomId: room.roomId, userId: currentSession.userId });
  }


}

function isCurrentUserInRoom(room: RoomState, userId: string): boolean {
  return room.players.some((player) => player.userId === userId);
}

function normalizeRoomId(value: string): string | null {
  const roomId = value.trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(roomId) ? roomId : null;
}


function randomRoomId(): string {
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function formatMode(mode: "online" | "ai" | "local"): string {
  const map = {
    online: "在线多人",
    ai: "人机",
    local: "本地双人"
  };
  return map[mode];
}

function resolveLaunchGuard(
  gameId: string,
  mode: "online" | "ai" | "local",
  flags: { gamePhases: Record<string, "P1" | "P2" | "P3">; modes: { ai: boolean; local: boolean; online: boolean } },
  supportedGames: string[] | null
): { allowed: boolean; reason: string } {
  const phase = flags.gamePhases[gameId] ?? "P3";
  if (phase !== "P1") {
    return { allowed: false, reason: `游戏 ${gameId} 尚未开放` };
  }
  if (!flags.modes[mode]) {
    return { allowed: false, reason: `模式 ${mode} 暂未开放` };
  }
  if (supportedGames && !supportedGames.includes(gameId)) {
    return { allowed: false, reason: `游戏 ${gameId} 引擎暂未接入` };
  }
  return { allowed: true, reason: "" };
}