import { Server } from "socket.io";
import type { GameAction } from "../game-core/game-engine.interface.js";
import type { MatchSession } from "../match/match.service.js";

export interface RoomPlayer {
  userId: string;
  nickname: string;
  ready: boolean;
  connected: boolean;
  kind?: "user" | "guest" | "ai";
}

export interface RoomState {
  roomId: string;
  hostId: string;
  gameId: string;
  mode: "ai" | "local" | "online";
  players: RoomPlayer[];
  status: "idle" | "matching" | "playing";
  minPlayers: number;
  maxPlayers: number;
}

export interface StartMatchResult {
  sessionId: string;
  players: string[];
}

interface IdentityPayload {
  userId?: string;
  nickname?: string;
  token?: string;
  guestId?: string;
  kind?: "user" | "guest";
}

const roomModes: RoomState["mode"][] = ["ai", "local", "online"];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeRoomId(value: unknown): string | null {
  if (!isNonEmptyString(value)) return null;
  const roomId = value.trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(roomId) ? roomId : null;
}

function normalizeRoomMode(mode: unknown): RoomState["mode"] | null {
  return typeof mode === "string" && roomModes.includes(mode as RoomState["mode"]) ? (mode as RoomState["mode"]) : null;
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
    private readonly getMatchSessionView: (sessionId: string, playerId?: string) => MatchSession | undefined,
    private readonly applyMatchAction: (sessionId: string, action: GameAction) => { session?: MatchSession; error?: string },
    private readonly onMatchUpdated: (session: MatchSession) => void,
    private readonly getGameConfig: (gameId: string) => { minPlayers: number; maxPlayers: number } | undefined,
    private readonly resolveIdentity: (payload: IdentityPayload) => { userId: string; nickname: string; kind: "user" | "guest" } | null
  ) {
    this.bindEvents();
  }

  public listRooms(): RoomState[] {
    return [...this.rooms.values()];
  }

  private bindEvents(): void {
    this.io.on("connection", (socket) => {
      socket.on("room:create", ({ roomId, gameId, mode, identity, hostId, nickname, token, guestId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const normalizedMode = normalizeRoomMode(mode);
        const actor = this.resolveActor(socket.id, identity ?? { userId: hostId, nickname, token, guestId });
        const config = isNonEmptyString(gameId) ? this.getGameConfig(gameId) : undefined;
        if (!normalizedRoomId || !actor || !isNonEmptyString(gameId) || !normalizedMode || !config) {
          socket.emit("room:error", { message: "房间创建参数无效" });
          return;
        }
        if (this.rooms.has(normalizedRoomId)) {
          socket.emit("room:error", { message: "房间号已存在，请更换后重试" });
          return;
        }
        if (!this.bindUserToRoom(actor.userId, normalizedRoomId)) {
          socket.emit("room:error", { message: "你已在其他房间中，请先离开后再创建" });
          return;
        }

        const room: RoomState = {
          roomId: normalizedRoomId,
          hostId: actor.userId,
          gameId,
          mode: normalizedMode,
          status: "idle",
          minPlayers: normalizedMode === "ai" ? 1 : config.minPlayers,
          maxPlayers: normalizedMode === "ai" ? 1 : config.maxPlayers,
          players: [{ userId: actor.userId, nickname: actor.nickname, ready: normalizedMode === "ai", connected: true, kind: actor.kind }]
        };
        this.rooms.set(normalizedRoomId, room);
        socket.join(normalizedRoomId);
        this.io.to(normalizedRoomId).emit("room:update", room);
        this.broadcastRooms();
      });

      socket.on("room:join", ({ roomId, identity, userId, nickname, token, guestId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actor = this.resolveActor(socket.id, identity ?? { userId, nickname, token, guestId });
        if (!normalizedRoomId || !actor) {
          socket.emit("room:error", { message: "加入房间参数无效" });
          return;
        }
        const room = this.rooms.get(normalizedRoomId);
        if (!room) {
          socket.emit("room:error", { message: "room not found" });
          return;
        }
        const exists = room.players.some((player) => player.userId === actor.userId);
        if (!exists && room.players.length >= room.maxPlayers) {
          socket.emit("room:error", { message: "房间已满" });
          return;
        }
        if (!exists && !this.bindUserToRoom(actor.userId, normalizedRoomId)) {
          socket.emit("room:error", { message: "你已在其他房间中，请先离开后再加入" });
          return;
        }
        if (!exists) room.players.push({ userId: actor.userId, nickname: actor.nickname, ready: false, connected: true, kind: actor.kind });
        else room.players = room.players.map((player) => player.userId === actor.userId ? { ...player, connected: true } : player);
        socket.join(normalizedRoomId);
        this.io.to(normalizedRoomId).emit("room:update", room);
        this.broadcastRooms();
      });

      socket.on("room:ready", ({ roomId, userId }) => this.toggleReady(socket.id, roomId, userId));
      socket.on("room:toggle-ready", ({ roomId, userId }) => this.toggleReady(socket.id, roomId, userId));
      socket.on("room:start", ({ roomId, userId }) => this.startRoomMatch(socket.id, roomId, userId, true));
      socket.on("room:leave", ({ roomId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId) return;
        socket.leave(normalizedRoomId);
        this.removePlayerFromRoom(normalizedRoomId, actorId, true);
        socket.emit("room:left", { roomId: normalizedRoomId });
      });

      socket.on("match:join", ({ roomId, sessionId, userId }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        const actorId = this.resolveSocketUserId(socket.id, userId);
        if (!normalizedRoomId || !actorId) return;
        socket.join(normalizedRoomId);
        const session = this.getMatchSessionView(sessionId, actorId);
        if (session) socket.emit("match:view", { roomId: normalizedRoomId, session });
      });

      socket.on("match:action", ({ roomId, sessionId, action }) => {
        const normalizedRoomId = normalizeRoomId(roomId);
        if (!normalizedRoomId || !action?.playerId) return;
        const actorId = this.resolveSocketUserId(socket.id, action.playerId);
        if (!actorId) return;
        const result = this.applyMatchAction(sessionId, action);
        if (!result.session) {
          socket.emit("match:error", { message: result.error ?? "session not found" });
          return;
        }
        if (result.error) {
          socket.emit("match:error", { message: result.error });
          return;
        }
        this.onMatchUpdated(result.session);
        this.emitMatchViews(normalizedRoomId, result.session);
        if (result.session.state.status === "finished" || result.session.state.winnerId) {
          const room = this.rooms.get(normalizedRoomId);
          if (room) {
            room.status = "idle";
            room.players = room.players.map((player) => ({ ...player, ready: false }));
            this.io.to(normalizedRoomId).emit("room:update", room);
            this.io.to(normalizedRoomId).emit("match:end", { roomId: normalizedRoomId, session: this.getMatchSessionView(result.session.sessionId) });
            this.broadcastRooms();
          }
        }
      });

      socket.on("disconnect", () => this.handleSocketDisconnect(socket.id));
    });
  }

  private toggleReady(socketId: string, roomId: unknown, userId: unknown): void {
    const normalizedRoomId = normalizeRoomId(roomId);
    const actorId = this.resolveSocketUserId(socketId, userId);
    const room = normalizedRoomId ? this.rooms.get(normalizedRoomId) : undefined;
    if (!room || !actorId) return;
    room.players = room.players.map((player) => player.userId === actorId ? { ...player, ready: !player.ready } : player);
    this.io.to(normalizedRoomId!).emit("room:update", room);
    this.broadcastRooms();
  }

  private startRoomMatch(socketId: string, roomId: string, userId: string, requireReady: boolean): void {
    const normalizedRoomId = normalizeRoomId(roomId);
    const actorId = this.resolveSocketUserId(socketId, userId);
    const room = normalizedRoomId ? this.rooms.get(normalizedRoomId) : undefined;
    if (!room || !actorId) return;
    if (room.hostId !== actorId) {
      this.io.to(socketId).emit("room:error", { message: "仅房主可发起开局" });
      return;
    }
    if (room.status === "playing") {
      this.io.to(socketId).emit("room:error", { message: "对局进行中" });
      return;
    }
    if (room.players.length < room.minPlayers) {
      this.io.to(socketId).emit("room:error", { message: `至少需要 ${room.minPlayers} 名玩家才能开局` });
      return;
    }
    if (requireReady && !room.players.every((player) => player.ready || player.userId === room.hostId)) {
      this.io.to(socketId).emit("room:error", { message: "请等待所有玩家准备后再开局" });
      return;
    }
    try {
      const result = this.startMatch(room);
      this.roomSessionMap.set(room.roomId, result.sessionId);
      room.status = "playing";
      this.io.to(room.roomId).emit("room:update", room);
      this.io.to(room.roomId).emit("match:start", { roomId: room.roomId, sessionId: result.sessionId, gameId: room.gameId, mode: room.mode, players: result.players, startedAt: Date.now() });
      const session = this.getMatchSession(result.sessionId);
      if (session) this.emitMatchViews(room.roomId, session);
      this.broadcastRooms();
    } catch (error) {
      this.io.to(socketId).emit("room:error", { message: error instanceof Error ? error.message : "创建对局失败" });
    }
  }

  private emitMatchViews(roomId: string, session: MatchSession): void {
    for (const playerId of session.players) {
      this.io.to(roomId).emit("match:update", { roomId, playerId, session: this.getMatchSessionView(session.sessionId, playerId) });
    }
    this.io.to(roomId).emit("match:update", { roomId, session: this.getMatchSessionView(session.sessionId) });
  }

  private handleSocketDisconnect(socketId: string): void {
    const userId = this.socketUserMap.get(socketId);
    this.socketUserMap.delete(socketId);
    if (!userId) return;
    const roomId = this.userRoomMap.get(userId);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.players = room.players.map((player) => player.userId === userId ? { ...player, connected: false } : player);
    this.io.to(roomId).emit("room:update", room);
  }

  private removePlayerFromRoom(roomId: string, userId: string, explicit = false): boolean {
    const room = this.rooms.get(roomId);
    if (!room || !room.players.some((player) => player.userId === userId)) return false;
    room.players = room.players.filter((player) => player.userId !== userId);
    if (this.userRoomMap.get(userId) === roomId) this.userRoomMap.delete(userId);
    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      this.roomSessionMap.delete(roomId);
      this.broadcastRooms();
      return true;
    }
    if (room.hostId === userId) room.hostId = room.players[0].userId;
    if (explicit && room.status !== "playing") this.io.to(roomId).emit("room:update", room);
    this.broadcastRooms();
    return true;
  }

  private bindUserToRoom(userId: string, roomId: string): boolean {
    const occupiedRoomId = this.userRoomMap.get(userId);
    if (occupiedRoomId && occupiedRoomId !== roomId) return false;
    this.userRoomMap.set(userId, roomId);
    return true;
  }

  private resolveActor(socketId: string, payload: IdentityPayload): { userId: string; nickname: string; kind: "user" | "guest" } | null {
    const identity = this.resolveIdentity(payload);
    const fallback = isNonEmptyString(payload.userId) && isNonEmptyString(payload.nickname) ? { userId: payload.userId, nickname: payload.nickname, kind: payload.kind ?? "guest" } : null;
    const actor = identity ?? fallback;
    if (!actor) return null;
    this.socketUserMap.set(socketId, actor.userId);
    return actor;
  }

  private resolveSocketUserId(socketId: string, claimedUserId: unknown): string | null {
    if (!isNonEmptyString(claimedUserId)) return null;
    const mappedUserId = this.socketUserMap.get(socketId);
    if (mappedUserId && mappedUserId !== claimedUserId) return null;
    this.socketUserMap.set(socketId, claimedUserId);
    return claimedUserId;
  }

  private broadcastRooms(): void {
    this.io.emit("rooms:update", { rooms: this.listRooms() });
  }
}
