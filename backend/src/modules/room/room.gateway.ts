import { Server } from "socket.io";
import type { GameAction } from "../game-core/game-engine.interface.js";
import type { MatchSession } from "../match/match.service.js";

export interface RoomPlayer {
  userId: string;
  nickname: string;
  ready: boolean;
}

export interface RoomState {
  roomId: string;
  hostId: string;
  gameId: string;
  mode: "ai" | "local" | "online";
  players: RoomPlayer[];
  status: "idle" | "matching" | "playing";
}

export interface StartMatchResult {
  sessionId: string;
  players: string[];
}

export class RoomGateway {
  private readonly rooms = new Map<string, RoomState>();
  private readonly roomSessionMap = new Map<string, string>();
  private readonly socketUserMap = new Map<string, string>();


  constructor(
    private readonly io: Server,
    private readonly startMatch: (room: RoomState) => StartMatchResult,
    private readonly getMatchSession: (sessionId: string) => MatchSession | undefined,
    private readonly applyMatchAction: (sessionId: string, action: GameAction) => MatchSession | undefined,
    private readonly onMatchUpdated: (session: MatchSession) => void
  ) {
    this.bindEvents();
  }

  public listRooms(): RoomState[] {
    return [...this.rooms.values()];
  }

  private bindEvents(): void {
    this.io.on("connection", (socket) => {
      socket.on("room:create", ({ roomId, hostId, nickname, gameId, mode }) => {
        this.socketUserMap.set(socket.id, hostId);

        const room: RoomState = {
          roomId,
          hostId,
          gameId,
          mode,
          status: "idle",
          players: [{ userId: hostId, nickname, ready: false }]
        };
        this.rooms.set(roomId, room);
        socket.join(roomId);
        this.io.to(roomId).emit("room:update", room);
      });

      socket.on("room:join", ({ roomId, userId, nickname }) => {
        this.socketUserMap.set(socket.id, userId);

        const room = this.rooms.get(roomId);
        if (!room) {
          socket.emit("room:error", { message: "room not found" });
          return;
        }

        const exists = room.players.some((player) => player.userId === userId);
        if (!exists) {
          room.players.push({ userId, nickname, ready: false });
        }

        socket.join(roomId);
        this.io.to(roomId).emit("room:update", room);
      });

      socket.on("room:toggle-ready", ({ roomId, userId }) => {
        const room = this.rooms.get(roomId);
        if (!room) {
          return;
        }

        room.players = room.players.map((player) =>
          player.userId === userId ? { ...player, ready: !player.ready } : player
        );
        this.io.to(roomId).emit("room:update", room);
      });

      socket.on("room:start", ({ roomId, userId }) => {
        this.startRoomMatch(socket.id, roomId, userId, true, false);
      });

      socket.on("room:rematch", ({ roomId, userId }) => {
        this.startRoomMatch(socket.id, roomId, userId, false, true);
      });


      socket.on("match:join", ({ roomId, sessionId, userId }) => {
        if (typeof userId === "string" && userId) {
          this.socketUserMap.set(socket.id, userId);
        }

        const expectedSessionId = this.roomSessionMap.get(roomId);

        if (!expectedSessionId || expectedSessionId !== sessionId) {
          socket.emit("room:error", { message: "对局不存在或已结束" });
          return;
        }

        socket.join(roomId);
        const session = this.getMatchSession(sessionId);
        if (session) {
          socket.emit("match:update", { roomId, session });
        }
      });

      socket.on("match:action", ({ roomId, sessionId, action }) => {
        const expectedSessionId = this.roomSessionMap.get(roomId);
        if (!expectedSessionId || expectedSessionId !== sessionId) {
          socket.emit("room:error", { message: "对局不存在或已结束" });
          return;
        }

        const currentSession = this.getMatchSession(sessionId);
        if (!currentSession) {
          socket.emit("room:error", { message: "session not found" });
          return;
        }

        const gameAction = action as GameAction;
        if (currentSession.state.winnerId) {
          socket.emit("room:error", { message: "对局已结束" });
          return;
        }

        if (!currentSession.players.includes(gameAction.playerId)) {
          socket.emit("room:error", { message: "非法玩家操作" });
          return;
        }

        if (currentSession.state.currentPlayerId !== gameAction.playerId) {
          socket.emit("room:error", { message: "未轮到你落子" });
          return;
        }

        const previousTurn = currentSession.state.turn;
        const session = this.applyMatchAction(sessionId, gameAction);
        if (!session) {
          socket.emit("room:error", { message: "session not found" });
          return;
        }

        if (session.state.turn === previousTurn) {
          socket.emit("room:error", { message: "无效落子" });
          return;
        }

        this.onMatchUpdated(session);
        this.io.to(roomId).emit("match:update", { roomId, session });

        if (session.state.winnerId) {
          const room = this.rooms.get(roomId);
          if (room) {
            room.status = "idle";
            room.players = room.players.map((player) => ({ ...player, ready: false }));
            this.io.to(roomId).emit("room:update", room);
          }
        }
      });


      socket.on("disconnect", () => {
        this.socketUserMap.delete(socket.id);
      });
    });
  }

  private startRoomMatch(socketId: string, roomId: string, userId: string, requireReady: boolean, requireEnded: boolean): void {
    const room = this.rooms.get(roomId);
    if (!room || room.hostId !== userId) {
      return;
    }

    if (room.players.length < 2) {
      this.io.to(socketId).emit("room:error", { message: "至少需要 2 名玩家才能开局" });
      return;
    }

    const currentSessionId = this.roomSessionMap.get(roomId);
    if (requireEnded) {
      const currentSession = currentSessionId ? this.getMatchSession(currentSessionId) : undefined;
      if (!currentSession || !currentSession.state.winnerId) {
        this.io.to(socketId).emit("room:error", { message: "当前对局尚未结束" });
        return;
      }
    }

    if (requireReady) {
      const allReady = room.players.every((player) => player.ready);
      if (!allReady) {
        this.io.to(socketId).emit("room:error", { message: "请等待所有玩家准备后再开局" });
        return;
      }
    }

    let result: StartMatchResult;
    try {
      result = this.startMatch(room);
    } catch (error) {
      this.io.to(socketId).emit("room:error", {
        message: error instanceof Error ? error.message : "创建对局失败"
      });
      return;
    }

    this.roomSessionMap.set(roomId, result.sessionId);
    room.status = "playing";
    this.io.to(roomId).emit("room:update", room);
    this.io.to(roomId).emit("match:start", {
      roomId,
      sessionId: result.sessionId,
      gameId: room.gameId,
      mode: room.mode,
      players: result.players,
      startedAt: Date.now()
    });
  }
}


