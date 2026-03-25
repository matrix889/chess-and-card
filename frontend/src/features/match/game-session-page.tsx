import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { applyMatchAction, createMatch, getMatch } from "@/api/game-api";

import { HttpError } from "@/lib/http-client";
import { getStoredSession } from "@/lib/session";
import { getSocketClient } from "@/socket/client";
import type { MatchSession } from "@/types/network";


export function GameSessionPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const roomId = params.get("roomId") ?? "DEMO";
  const gameId = params.get("gameId") ?? "gomoku";
  const selectedMode = (params.get("mode") as "online" | "ai" | "local" | null) ?? "online";
  const sessionId = params.get("sessionId");
  const playersParam = params.get("players");


  const [session, setSession] = useState<MatchSession | null>(null);
  const [feed, setFeed] = useState<string[]>([]);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const currentUserId = getStoredSession()?.userId ?? null;


  const players = useMemo(() => {
    const fromQuery = (playersParam ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const uniquePlayers = [...new Set(fromQuery)];
    if (uniquePlayers.length >= 2) {
      return uniquePlayers.slice(0, 2);
    }

    const fallbackUserId = getStoredSession()?.userId ?? "p1";
    if (uniquePlayers.length === 1 && uniquePlayers[0] !== fallbackUserId) {
      return [uniquePlayers[0], fallbackUserId];
    }

    if (uniquePlayers.length === 1) {
      return [uniquePlayers[0], "p2"];
    }

    return [fallbackUserId, "p2"];
  }, [playersParam]);

  const boardSize = gameId === "draughts" ? 8 : 15;
  const actionType = gameId === "draughts" ? "place-piece" : "place-stone";

  useEffect(() => {
    void loadSessionOrCreate(`房间 ${roomId} 对局开始`);
  }, [gameId, roomId, selectedMode, sessionId, players]);

  useEffect(() => {
    if (!sessionId) {
      return;
    }

    const socket = getSocketClient();

    const joinMatch = (): void => {
      socket.emit("match:join", { roomId, sessionId, userId: currentUserId });
    };


    joinMatch();

    socket.on("connect", joinMatch);
    socket.on("match:start", (payload: { roomId: string; sessionId: string; gameId: string; mode: "online" | "ai" | "local"; players: string[] }) => {
      if (payload.roomId !== roomId) {
        return;
      }
      navigate(
        `/session?roomId=${encodeURIComponent(payload.roomId)}&sessionId=${encodeURIComponent(payload.sessionId)}&gameId=${encodeURIComponent(payload.gameId)}&mode=${encodeURIComponent(payload.mode)}&players=${encodeURIComponent(payload.players.join(","))}`
      );
    });
    socket.on("match:update", (payload: { roomId: string; session: MatchSession }) => {

      if (payload.roomId !== roomId || payload.session.sessionId !== sessionId) {
        return;
      }
      setSession(payload.session);
      setFeed((prev) => [`已同步到第 ${payload.session.state.turn} 回合`, ...prev].slice(0, 20));
    });
    socket.on("room:error", (payload: { message: string }) => {
      setFeed((prev) => [`系统提示：${payload.message}`, ...prev].slice(0, 20));
    });

    return () => {
      socket.off("connect", joinMatch);
      socket.off("match:start");
      socket.off("match:update");
      socket.off("room:error");

    };
  }, [currentUserId, navigate, roomId, sessionId]);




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

  const firstPlayer = session?.players[0];
  const secondPlayer = session?.players[1];
  const isParticipant = !!(currentUserId && session?.players.includes(currentUserId));
  const canAct = !!session && !winner && isParticipant && session.state.currentPlayerId === currentUserId;
  const canRequestRematch = !!winner && isParticipant && !!sessionId;
  const roleLabel = isParticipant ? "参赛玩家" : "观战模式";



  return (
    <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-white">对局中：{gameId}</h2>
          <div className="flex items-center gap-2">
            <Badge>{roleLabel}</Badge>

            <Badge>{statusLabel}</Badge>
          </div>
        </div>

        <div
          className="grid aspect-square max-w-3xl gap-1 rounded-2xl border border-white/20 bg-[#1b2a44]/70 p-4"
          style={{ gridTemplateColumns: `repeat(${boardSize}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: boardSize * boardSize }, (_, index) => {
            const position = String(index);
            const piece = session?.state.board[position];
            return (
              <button
                key={index}
                className="h-5 w-5 cursor-pointer rounded-full border border-white/10 bg-white/5 transition hover:bg-cyan-400/35"
                aria-label={`grid-${index}`}
                onClick={() => void placeStone(position)}
                disabled={!canAct || !!piece}

              >
                {piece === firstPlayer ? "●" : piece === secondPlayer ? "○" : ""}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={resetDemoSession}>
            新开一局
          </Button>
          <Button variant="ghost" onClick={requestRematch} disabled={!canRequestRematch}>
            再来一局
          </Button>
        </div>

        <p className="text-xs text-slate-300">
          {isParticipant ? (canAct ? "当前轮到你落子" : "等待对手回合") : "你当前为观战模式，仅可查看对局"}
        </p>
        {sessionError ? <p className="text-xs text-amber-300">{sessionError}</p> : null}
        {sessionError ? (
          <Button variant="ghost" onClick={() => navigate("/lobby")}>
            返回大厅
          </Button>
        ) : null}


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
    if (!session || session.state.winnerId || !currentUserId) {
      return;
    }

    if (!isParticipant || session.state.currentPlayerId !== currentUserId) {
      return;
    }

    const actorId = currentUserId;

    if (sessionId) {
      const socket = getSocketClient();
      socket.emit("match:action", {
        roomId,
        sessionId,
        action: {
          playerId: actorId,
          type: actionType,
          payload: { position }
        }
      });
      return;
    }

    try {
      const next = await applyMatchAction(session.sessionId, {
        playerId: actorId,
        type: actionType,
        payload: { position }
      });

      setSession(next);
      setFeed((prev) => [`第 ${next.state.turn} 回合：${actorId} 落子 ${position}`, ...prev].slice(0, 20));
    } catch (error) {
      const errMessage = error instanceof Error ? error.message : "落子失败";
      setFeed((prev) => [`系统提示：${errMessage}`, ...prev].slice(0, 20));
    }
  }


  function requestRematch(): void {
    if (!sessionId || !currentUserId || !winner) {
      return;
    }

    const socket = getSocketClient();
    socket.emit("room:rematch", { roomId, userId: currentUserId });
    setFeed((prev) => ["已请求再来一局，等待房主发起", ...prev].slice(0, 20));
  }

  async function resetDemoSession(): Promise<void> {
    await createNewSession(`房间 ${roomId} 重开对局`);
  }


  async function loadSessionOrCreate(message: string): Promise<void> {
    setSessionError(null);

    if (sessionId) {
      try {
        const existing = await getMatch(sessionId);
        setSession(existing);
        setFeed([`${message}（已连接服务端会话）`]);
        return;
      } catch (error) {
        const fallbackMessage = error instanceof Error ? error.message : "会话恢复失败";
        setFeed((prev) => [`系统提示：${fallbackMessage}，正在尝试重建会话`, ...prev].slice(0, 20));
      }
    }

    await createNewSession(message);
  }

  async function createNewSession(message: string): Promise<void> {
    try {
      const result = await createMatch({ roomId, gameId, players, mode: selectedMode });
      setSession(result);
      setSessionError(null);
      setFeed([message]);
    } catch (error) {
      const errMessage = resolveSessionErrorMessage(error);
      setSession(null);
      setSessionError(errMessage);
      setFeed((prev) => [`系统提示：${errMessage}`, ...prev].slice(0, 20));
    }
  }
}

function resolveSessionErrorMessage(error: unknown): string {
  if (error instanceof HttpError && error.status === 403) {
    return "当前游戏或模式暂不可开局，请返回大厅选择可用条目";
  }
  return error instanceof Error ? error.message : "创建对局失败";
}




