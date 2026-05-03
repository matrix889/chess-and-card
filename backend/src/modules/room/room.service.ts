import type { GameId, Room, User } from "../../domain/types.js";
import { createId } from "../../domain/utils.js";
import { store } from "../../store/memory-store.js";
import { getCatalogItem } from "../catalog/catalog.js";
import { matchService } from "../match/match.service.js";

export class RoomService {
  public createRoom(gameId: GameId, owner: User): Room {
    const game = getCatalogItem(gameId);
    if (!game) throw new Error("游戏不存在");
    const room: Room = {
      id: createId("r"),
      code: store.createUniqueRoomCode(),
      gameId,
      ownerId: owner.id,
      players: [{ userId: owner.id, nickname: owner.nickname, ready: true, connected: true }],
      status: "waiting",
      createdAt: Date.now()
    };
    store.rooms.set(room.id, room);
    return room;
  }

  public joinRoom(code: string, user: User): Room {
    const room = store.findRoomByCode(code);
    if (!room) throw new Error("房间不存在");
    const existing = room.players.find((player) => player.userId === user.id);
    if (room.status !== "waiting" && !existing) throw new Error("房间已开局");
    const game = getCatalogItem(room.gameId)!;
    if (existing) {
      existing.connected = true;
      store.rooms.set(room.id, room);
      return room;
    }
    if (room.players.length >= game.maxPlayers) throw new Error("房间已满");
    room.players.push({ userId: user.id, nickname: user.nickname, ready: false, connected: true });
    store.rooms.set(room.id, room);
    return room;
  }

  public leaveRoom(roomId: string, userId: string): Room | undefined {
    const room = store.rooms.get(roomId);
    if (!room || room.status !== "waiting") return room;
    room.players = room.players.filter((player) => player.userId !== userId);
    if (room.players.length === 0) {
      store.rooms.delete(room.id);
      return undefined;
    }
    if (room.ownerId === userId) room.ownerId = room.players[0].userId;
    store.rooms.set(room.id, room);
    return room;
  }

  public setReady(roomId: string, userId: string, ready: boolean): Room {
    const room = store.rooms.get(roomId);
    if (!room) throw new Error("房间不存在");
    if (room.status !== "waiting") throw new Error("房间已开局");
    const player = room.players.find((item) => item.userId === userId);
    if (!player) throw new Error("你不在房间中");
    player.ready = room.ownerId === userId ? true : ready;
    store.rooms.set(room.id, room);
    return room;
  }


  public addBot(roomId: string, userId: string): Room {
    const room = store.rooms.get(roomId);
    if (!room) throw new Error("房间不存在");
    if (room.ownerId !== userId) throw new Error("只有房主可以增加机器人");
    if (room.status !== "waiting") throw new Error("开局前才能增加机器人");
    const game = getCatalogItem(room.gameId)!;
    if (room.players.length >= game.maxPlayers) throw new Error("房间人数已满");
    const botIndex = room.players.filter((player) => player.isBot).length + 1;
    room.players.push({
      userId: createId("bot"),
      nickname: `机器人 ${botIndex}`,
      ready: true,
      connected: true,
      isBot: true
    });
    store.rooms.set(room.id, room);
    return room;
  }
  public startRoom(roomId: string, userId: string): Room {
    const room = store.rooms.get(roomId);
    if (!room) throw new Error("房间不存在");
    if (room.ownerId !== userId) throw new Error("只有房主可以开局");
    if (room.status !== "waiting") throw new Error("房间已开局");
    const game = getCatalogItem(room.gameId)!;
    if (room.players.length !== game.maxPlayers) throw new Error(`需要 ${game.maxPlayers} 名玩家才能开局`);
    if (room.players.some((player) => !player.ready)) throw new Error("所有玩家准备后才能开局");
    const match = matchService.createMatch(room.id, room.gameId, room.players.map((player) => player.userId));
    room.status = "playing";
    room.matchId = match.id;
    store.rooms.set(room.id, room);
    return room;
  }


  public restartRoom(roomId: string, userId: string): Room {
    const room = store.rooms.get(roomId);
    if (!room) throw new Error("房间不存在");
    if (room.ownerId !== userId) throw new Error("只有房主可以再来一局");
    const currentMatch = room.matchId ? store.matches.get(room.matchId) : undefined;
    if (room.status !== "playing" || currentMatch?.status === "playing") throw new Error("当前对局尚未结束");
    const game = getCatalogItem(room.gameId)!;
    if (room.players.length !== game.maxPlayers) throw new Error(`需要 ${game.maxPlayers} 名玩家才能开局`);
    const match = matchService.createMatch(room.id, room.gameId, room.players.map((player) => player.userId));
    room.status = "playing";
    room.matchId = match.id;
    room.players = room.players.map((player) => ({ ...player, ready: player.userId === room.ownerId }));
    store.rooms.set(room.id, room);
    return room;
  }
  public markConnected(userId: string, connected: boolean): Room[] {
    const changed: Room[] = [];
    for (const room of store.rooms.values()) {
      const player = room.players.find((item) => item.userId === userId);
      if (player) {
        player.connected = connected;
        store.rooms.set(room.id, room);
        changed.push(room);
      }
    }
    return changed;
  }
}

export const roomService = new RoomService();





