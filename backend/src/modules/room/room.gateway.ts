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

export class RoomGateway {
  private readonly rooms = new Map<string, RoomState>();

  constructor(private readonly io: Server) {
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

        room.status = "playing";
        this.io.to(roomId).emit("room:update", room);
        this.io.to(roomId).emit("match:start", {
          roomId,
          gameId: room.gameId,
          mode: room.mode,
          players: room.players.map((player) => player.userId),
          startedAt: Date.now()
        });

      });
    });
  }
}
