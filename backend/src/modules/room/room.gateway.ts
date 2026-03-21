import { Server } from "socket.io";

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

  constructor(
    private readonly io: Server,
    private readonly startMatch: (room: RoomState) => StartMatchResult
  ) {
    this.bindEvents();
  }


  public listRooms(): RoomState[] {
    return [...this.rooms.values()];
  }

  private bindEvents(): void {
    this.io.on("connection", (socket) => {
      socket.on("room:create", ({ roomId, hostId, nickname, gameId, mode }) => {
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
        const room = this.rooms.get(roomId);
        if (!room || room.hostId !== userId) {
          return;
        }

        if (room.players.length < 2) {
          socket.emit("room:error", { message: "至少需要 2 名玩家才能开局" });
          return;
        }

        const allReady = room.players.every((player) => player.ready);
        if (!allReady) {
          socket.emit("room:error", { message: "请等待所有玩家准备后再开局" });
          return;
        }

        let result: StartMatchResult;
        try {
          result = this.startMatch(room);
        } catch (error) {
          socket.emit("room:error", {
            message: error instanceof Error ? error.message : "创建对局失败"
          });
          return;
        }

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
      });

    });
  }
}
