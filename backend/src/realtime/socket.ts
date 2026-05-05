import type { Server, Socket } from "socket.io";
import { authService } from "../modules/auth/auth.service.js";
import { roomService } from "../modules/room/room.service.js";
import { matchService } from "../modules/match/match.service.js";
import { store } from "../store/memory-store.js";
import type { GameAction, GameId, Match, Room } from "../domain/types.js";

interface AuthedSocket extends Socket {
  userId?: string;
}

export function registerRealtime(io: Server): void {
  startTimeoutLoop(io);
  io.use((socket: AuthedSocket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    const user = authService.resolveToken(token);
    if (!user) return next(new Error("unauthorized"));
    socket.userId = user.id;
    socket.join(user.id);
    next();
  });

  io.on("connection", (socket: AuthedSocket) => {
    const user = store.users.get(socket.userId!);
    if (!user) return socket.disconnect(true);
    for (const room of roomService.markConnected(user.id, true)) emitRoom(io, room);

    socket.on("room:create", (payload: { gameId: GameId }, reply) => {
      safe(reply, () => {
        const room = roomService.createRoom(payload.gameId, user);
        socket.join(room.id);
        emitRoom(io, room);
        return { room };
      });
    });

    socket.on("room:join", (payload: { code: string }, reply) => {
      safe(reply, () => {
        const room = roomService.joinRoom(payload.code, user);
        socket.join(room.id);
        emitRoom(io, room);
        return { room };
      });
    });


    socket.on("room:add-bot", (payload: { roomId: string; difficulty?: string }, reply) => {
      safe(reply, () => {
        const room = roomService.addBot(payload.roomId, user.id, payload.difficulty as never);
        emitRoom(io, room);
        return { room };
      });
    });
    socket.on("room:set-options", (payload: { roomId: string; ruleSet?: string }, reply) => {
      safe(reply, () => {
        const room = roomService.setGameOptions(payload.roomId, user.id, { ruleSet: payload.ruleSet as never });
        emitRoom(io, room);
        return { room };
      });
    });

    socket.on("room:ready", (payload: { roomId: string; ready: boolean }, reply) => {
      safe(reply, () => {
        const room = roomService.setReady(payload.roomId, user.id, payload.ready);
        emitRoom(io, room);
        return { room };
      });
    });

    socket.on("room:leave", (payload: { roomId: string }, reply) => {
      safe(reply, () => {
        const room = roomService.leaveRoom(payload.roomId, user.id);
        socket.leave(payload.roomId);
        if (room) emitRoom(io, room);
        return { room };
      });
    });

    socket.on("room:start", (payload: { roomId: string }, reply) => {
      safe(reply, () => {
        const room = roomService.startRoom(payload.roomId, user.id);
        emitRoom(io, room);
        emitMatch(io, room);
        return { room, match: store.matches.get(room.matchId!) };
      });
    });


    socket.on("room:restart", (payload: { roomId: string }, reply) => {
      safe(reply, () => {
        const room = roomService.restartRoom(payload.roomId, user.id);
        emitRoom(io, room);
        emitMatch(io, room);
        return { room, match: store.matches.get(room.matchId!) };
      });
    });
    socket.on("match:action", (payload: { matchId: string; action: Omit<GameAction, "playerId"> }, reply) => {
      safe(reply, () => {
        const result = matchService.applyAction(payload.matchId, { ...payload.action, playerId: user.id });
        if (result.error) throw new Error(result.error);
        const room = [...store.rooms.values()].find((item) => item.matchId === payload.matchId);
        if (room) {
          emitMatch(io, room);
          emitRoom(io, room);
        }
        return { match: result.match ? matchService.getView(result.match, user.id) : undefined };
      });
    });

    socket.on("match:resync", (payload: { matchId: string }, reply) => {
      safe(reply, () => {
        const match = store.matches.get(payload.matchId);
        if (!match) throw new Error("对局不存在");
        return { match: matchService.getView(match, user.id) };
      });
    });

    socket.on("disconnect", () => {
      for (const room of roomService.markConnected(user.id, false)) emitRoom(io, room);
    });
  });
}


function startTimeoutLoop(io: Server): void {
  setInterval(() => {
    for (const match of store.matches.values()) {
      if (match.status !== "playing") continue;
      const timeoutResult = matchService.applyTimeout(match.id);
      const botResult = timeoutResult.changed ? timeoutResult : matchService.applyDueBotAction(match.id);
      if (!botResult.changed || !botResult.match) continue;
      emitMatchForMatch(io, botResult.match);
      const room = store.rooms.get(botResult.match.roomId);
      if (room) emitRoom(io, room);
    }
  }, 1000);
}

function emitMatchForMatch(io: Server, match: Match): void {
  for (const playerId of match.players) {
    if (!playerId.startsWith("bot_")) io.to(playerId).emit("match:state", matchService.getView(match, playerId));
  }
}
function emitRoom(io: Server, room: Room): void {
  for (const player of room.players) io.sockets.sockets.forEach((socket) => { if ((socket as AuthedSocket).userId === player.userId) socket.join(room.id); });
  io.to(room.id).emit("room:state", room);
}

function emitMatch(io: Server, room: Room): void {
  const match = room.matchId ? store.matches.get(room.matchId) : undefined;
  if (!match) return;
  emitMatchForMatch(io, match)
}

function safe(reply: unknown, handler: () => unknown): void {
  try {
    const data = handler();
    if (typeof reply === "function") reply({ ok: true, ...data as object });
  } catch (error) {
    if (typeof reply === "function") reply({ ok: false, message: error instanceof Error ? error.message : "操作失败" });
  }
}

