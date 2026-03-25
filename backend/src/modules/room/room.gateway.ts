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

const roomModes: RoomState["mode"][] = ["ai", "local", "online"];
const maxRoomPlayers = 2;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeRoomId(value: unknown): string | null {
  if (!isNonEmptyString(value)) {
    return null;
  }
  const roomId = value.trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(roomId) ? roomId : null;
}

function normalizeRoomMode(mode: unknown): RoomState["mode"] | null {
  if (typeof mode !== "string") {
    return null;
  }
  return roomModes.includes(mode as RoomState["mode"]) ? (mode as RoomState["mode"]) : null;
}


export class RoomGateway {
  private readonly rooms = new Map<string, RoomState>();
  private readonly roomSessionMap = new Map<string, string>();
  private readonly socketUserMap = new Map<string, string>();
  private readonly userRoomMap = new Map<string, string>();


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
        const normalizedRoomId = normalizeRoomId(roomId);
        const normalizedMode = normalizeRoomMode(mode);
        const actorId = this.resolveSocketUserId(socket.id, hostId);
        if (!normalizedRoomId || !actorId || !isNonEmptyString(nickname) || !isNonEmptyString(gameId) || !normalizedMode) {
          socket.emit("room:error", { message: "房间创建参数无效" });
          return;
        }

        if (this.rooms.has(normalizedRoomId)) {
          socket.emit("room:error", { message: "房间号已存在，请更换后重试" });
          return;
        }

        if (!this.bindUserToRoom(actorId, normalizedRoomId)) {
          socket.emit("room:error", { message: "你已在其他房间中，请先离开后再创建" });
          return;
        }

        const room: RoomState = {
          roomId: normalizedRoomId,
          hostId: actorId,
          gameId,
          mode: normalizedMode,
          status: "idle",
          players: [{ userId: actorId, nickname, ready: false }]
        };
        this.rooms.set(normalizedRoomId, room);
        socket.join(normalizedRoomId);
        this.io.to(normalizedRoomId).emit("room:update", room);
      });

      socket.on("room:join", ({ roomId, userId, nickname }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId || !isNonEmptyString(nickname)) {
          socket.emit("room:error", { message: "加入房间参数无效" });
          return;
        }


        const room = this.rooms.get(normalizedRoomId);
        if (!room) {
          socket.emit("room:error", { message: "room not found" });
          return;
        }

        if (room.status === "playing") {
          socket.emit("room:error", { message: "对局进行中，暂不可加入" });
          return;
        }

        const exists = room.players.some((player) => player.userId === actorId);
        if (!exists && !this.bindUserToRoom(actorId, normalizedRoomId)) {
          socket.emit("room:error", { message: "你已在其他房间中，请先离开后再加入" });
          return;
        }

        if (!exists && room.players.length >= maxRoomPlayers) {
          socket.emit("room:error", { message: "房间已满" });
          return;
        }

        if (!exists) {
          room.players.push({ userId: actorId, nickname, ready: false });
        } else {
          this.userRoomMap.set(actorId, normalizedRoomId);
        }


        socket.join(normalizedRoomId);
        this.io.to(normalizedRoomId).emit("room:update", room);
      });

      socket.on("room:toggle-ready", ({ roomId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId) {
          socket.emit("room:error", { message: "身份校验失败" });
          return;
        }

        const room = this.rooms.get(normalizedRoomId);
        if (!room) {
          socket.emit("room:error", { message: "room not found" });
          return;
        }

        if (!room.players.some((player) => player.userId === actorId)) {
          socket.emit("room:error", { message: "你不在该房间中" });
          return;
        }

        room.players = room.players.map((player) =>
          player.userId === actorId ? { ...player, ready: !player.ready } : player
        );
        this.io.to(normalizedRoomId).emit("room:update", room);
      });

      socket.on("room:start", ({ roomId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId) {
          socket.emit("room:error", { message: "身份校验失败" });
          return;
        }
        this.startRoomMatch(socket.id, normalizedRoomId, actorId, true, false);
      });

      socket.on("room:rematch", ({ roomId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId) {
          socket.emit("room:error", { message: "身份校验失败" });
          return;
        }
        this.startRoomMatch(socket.id, normalizedRoomId, actorId, false, true);
      });

      socket.on("room:leave", ({ roomId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId) {
          socket.emit("room:error", { message: "身份校验失败" });
          return;
        }

        const room = this.rooms.get(normalizedRoomId);
        if (!room) {
          socket.emit("room:error", { message: "room not found" });
          return;
        }

        if (!room.players.some((player) => player.userId === actorId)) {
          socket.emit("room:error", { message: "你不在该房间中" });
          return;
        }

        this.removePlayerFromRoom(normalizedRoomId, actorId);
        socket.leave(normalizedRoomId);
        socket.emit("room:left", { roomId: normalizedRoomId });
      });

      socket.on("match:join", ({ roomId, sessionId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !isNonEmptyString(sessionId) || !actorId) {
          socket.emit("room:error", { message: "加入对局参数无效" });
          return;
        }

        const expectedSessionId = this.roomSessionMap.get(normalizedRoomId);

        if (!expectedSessionId || expectedSessionId !== sessionId) {
          socket.emit("room:error", { message: "对局不存在或已结束" });
          return;
        }

        const room = this.rooms.get(normalizedRoomId);
        if (!room || !room.players.some((player) => player.userId === actorId)) {
          socket.emit("room:error", { message: "你不在该房间中" });
          return;
        }

        socket.join(normalizedRoomId);
        const session = this.getMatchSession(sessionId);
        if (session) {
          socket.emit("match:update", { roomId: normalizedRoomId, session });
        }
      });

      socket.on("match:action", ({ roomId, sessionId, action }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const gameAction = action as GameAction;
        const actorId = this.resolveSocketUserId(socket.id, gameAction?.playerId);

        if (!normalizedRoomId || !isNonEmptyString(sessionId) || !gameAction || !actorId) {
          socket.emit("room:error", { message: "落子参数无效" });
          return;
        }

        const expectedSessionId = this.roomSessionMap.get(normalizedRoomId);
        if (!expectedSessionId || expectedSessionId !== sessionId) {
          socket.emit("room:error", { message: "对局不存在或已结束" });
          return;
        }

        gameAction.playerId = actorId;

        const currentSession = this.getMatchSession(sessionId);
        if (!currentSession) {
          socket.emit("room:error", { message: "session not found" });
          return;
        }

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
        this.io.to(normalizedRoomId).emit("match:update", { roomId: normalizedRoomId, session });

        if (session.state.winnerId) {
          const room = this.rooms.get(normalizedRoomId);
          if (room) {
            room.status = "idle";
            room.players = room.players.map((player) => ({ ...player, ready: false }));
            this.io.to(normalizedRoomId).emit("room:update", room);
          }
        }
      });


      socket.on("disconnect", () => {
        this.handleSocketDisconnect(socket.id);
      });
    });
  }

  private handleSocketDisconnect(socketId: string): void {
    const userId = this.socketUserMap.get(socketId);
    this.socketUserMap.delete(socketId);
    if (!userId) {
      return;
    }

    const mappedRoomId = this.userRoomMap.get(userId);
    if (mappedRoomId) {
      this.removePlayerFromRoom(mappedRoomId, userId);
      return;
    }

    for (const roomId of this.rooms.keys()) {
      if (this.removePlayerFromRoom(roomId, userId)) {
        return;
      }
    }
  }


  private removePlayerFromRoom(roomId: string, userId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room || !room.players.some((player) => player.userId === userId)) {
      return false;
    }

    room.players = room.players.filter((player) => player.userId !== userId);

    if (this.userRoomMap.get(userId) === roomId) {
      this.userRoomMap.delete(userId);
    }

    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      this.roomSessionMap.delete(roomId);
      return true;
    }

    if (room.hostId === userId) {
      room.hostId = room.players[0].userId;
    }

    if (room.status === "playing" && room.players.length < 2) {
      room.status = "idle";
      room.players = room.players.map((player) => ({ ...player, ready: false }));
      this.roomSessionMap.delete(roomId);
    }

    this.io.to(roomId).emit("room:update", room);
    return true;
  }

  private bindUserToRoom(userId: string, roomId: string): boolean {
    const occupiedRoomId = this.userRoomMap.get(userId);
    if (occupiedRoomId && occupiedRoomId !== roomId) {
      return false;
    }
    this.userRoomMap.set(userId, roomId);
    return true;
  }


  private resolveSocketUserId(socketId: string, claimedUserId: unknown): string | null {
    if (!isNonEmptyString(claimedUserId)) {
      return null;
    }
    const mappedUserId = this.socketUserMap.get(socketId);
    if (mappedUserId && mappedUserId !== claimedUserId) {
      return null;
    }
    this.socketUserMap.set(socketId, claimedUserId);
    return claimedUserId;
  }



  private startRoomMatch(socketId: string, roomId: string, userId: string, requireReady: boolean, requireEnded: boolean): void {
    const room = this.rooms.get(roomId);
    if (!room) {
      this.io.to(socketId).emit("room:error", { message: "room not found" });
      return;
    }

    if (room.hostId !== userId) {
      this.io.to(socketId).emit("room:error", { message: "仅房主可发起开局" });
      return;
    }

    if (room.status === "playing") {
      this.io.to(socketId).emit("room:error", { message: "对局进行中，请等待结束后再操作" });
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


