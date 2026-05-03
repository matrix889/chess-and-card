import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { authRouter, resolveIdentity } from "./modules/auth/auth.controller.js";
import { friendRouter } from "./modules/social/friend.controller.js";
import { RoomGateway, type RoomState } from "./modules/room/room.gateway.js";
import { MatchService, type MatchSession } from "./modules/match/match.service.js";
import type { GameEngine } from "./modules/game-core/game-engine.interface.js";
import { GomokuAdapter } from "./modules/game-core/adapters/gomoku.adapter.js";
import { DraughtsAdapter } from "./modules/game-core/adapters/draughts.adapter.js";
import { LandlordAdapter } from "./modules/game-core/adapters/landlord.adapter.js";
import { featureFlags } from "./config/feature-flags.js";
import { gameCatalog, getGameConfig } from "./data/game-catalog.js";
import { StatsService } from "./modules/stats/stats.service.js";

const app = express();
const server = createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ status: "ok", timestamp: Date.now() }));
app.use("/api/auth", authRouter);
app.use("/api/friends", friendRouter);

const engineMap = new Map<string, GameEngine>([
  ["landlord", new LandlordAdapter()],
  ["gomoku", new GomokuAdapter()],
  ["renju", new GomokuAdapter()],
  ["draughts", new DraughtsAdapter()]
]);
const matchService = new MatchService(engineMap);
const statsService = new StatsService();

type LaunchMode = "ai" | "local" | "online";
const launchModes: LaunchMode[] = ["ai", "local", "online"];

const gateway = new RoomGateway(
  io,
  (room) => {
    assertMatchLaunchEnabled(room.gameId, room.mode);
    const players = room.mode === "ai" ? [room.players[0].userId] : room.players.map((player) => player.userId);
    const session = matchService.createSession(room.roomId, room.gameId, players, room.mode);
    return { sessionId: session.sessionId, players: session.players };
  },
  (sessionId) => matchService.getSession(sessionId),
  (sessionId, playerId) => matchService.getSessionView(sessionId, playerId),
  (sessionId, action) => matchService.applyAction(sessionId, action),
  (session) => recordSessionResult(session),
  (gameId) => getGameConfig(gameId),
  (payload) => {
    const identity = resolveIdentity(payload.token, payload.guestId ?? payload.userId);
    return identity ? { userId: identity.userId, nickname: identity.nickname, kind: identity.kind } : null;
  }
);

app.get("/api/catalog", (_req, res) => res.json(gameCatalog));
app.get("/api/rooms", (_req, res) => res.json({ rooms: gateway.listRooms() }));
app.get("/api/feature-flags", (_req, res) => res.json(featureFlags));
app.get("/api/capabilities", (_req, res) => {
  res.json({
    supportedGames: [...engineMap.keys()],
    games: [...engineMap.values()].map((engine) => ({ gameId: engine.gameId, minPlayers: engine.minPlayers, maxPlayers: engine.maxPlayers }))
  });
});

app.post("/api/guest/session", (req, res) => {
  req.url = "/guest";
  authRouter(req, res, () => undefined);
});

app.post("/api/matches", (req, res) => {
  const { roomId, gameId, players, mode } = req.body as { roomId?: string; gameId?: string; players?: string[]; mode?: unknown };
  if (!roomId || !gameId || !players || players.length === 0) {
    res.status(400).json({ message: "roomId, gameId, players are required" });
    return;
  }
  const resolvedMode = normalizeLaunchMode(mode) ?? "online";
  try {
    assertMatchLaunchEnabled(gameId, resolvedMode);
    const session = matchService.createSession(roomId, gameId, players, resolvedMode);
    res.status(201).json(matchService.toView(session, players[0]));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unable to create session";
    res.status(resolveLaunchErrorStatus(message)).json({ message });
  }
});

app.get("/api/matches/:id", (req, res) => {
  const playerId = typeof req.query.playerId === "string" ? req.query.playerId : undefined;
  const session = matchService.getSessionView(req.params.id, playerId);
  if (!session) {
    res.status(404).json({ message: "session not found" });
    return;
  }
  res.json(session);
});

app.post("/api/matches/:id/actions", (req, res) => {
  const result = matchService.applyAction(req.params.id, req.body);
  if (!result.session) {
    res.status(404).json({ message: result.error ?? "session not found" });
    return;
  }
  if (result.error) {
    res.status(400).json({ message: result.error });
    return;
  }
  recordSessionResult(result.session);
  res.json(matchService.toView(result.session, req.body?.playerId));
});

app.get("/api/leaderboard", (req, res) => {
  const type = req.query.type === "registered" || req.query.type === "guest" ? req.query.type : undefined;
  res.json({ leaderboard: statsService.leaderboard(type) });
});
app.get("/api/stats/:userId", (req, res) => res.json({ stats: statsService.getPlayerStats(req.params.userId), rank: statsService.getRank(req.params.userId) }));

function normalizeLaunchMode(mode: unknown): LaunchMode | null {
  return typeof mode === "string" && launchModes.includes(mode as LaunchMode) ? (mode as LaunchMode) : null;
}

function resolveLaunchErrorStatus(message: string): number {
  return message.includes("尚未开放") || message.includes("暂未开放") || message.includes("引擎暂未接入") ? 403 : 400;
}

function assertMatchLaunchEnabled(gameId: string, mode: LaunchMode): void {
  const config = getGameConfig(gameId);
  const phase = featureFlags.gamePhases[gameId] ?? config?.phase ?? "P3";
  if (!config || phase !== "P1" || config.engineStatus !== "ready") throw new Error(`游戏 ${gameId} 尚未开放`);
  if (!featureFlags.modes[mode] || !config.modes.includes(mode)) throw new Error(`模式 ${mode} 暂未开放`);
  if (!engineMap.has(gameId)) throw new Error(`游戏 ${gameId} 引擎暂未接入`);
}

function recordSessionResult(session: MatchSession): void {
  if (session.state.status !== "finished" && !session.state.winnerId) return;
  if (!session.state.winnerId || !matchService.markRecorded(session.sessionId)) return;
  const publicState = session.state.public as { winnerTeam?: string; multiplier?: number } | undefined;
  statsService.recordResult({
    sessionId: session.sessionId,
    gameId: session.gameId,
    players: session.players.filter((playerId) => !playerId.startsWith("ai_")),
    winnerId: session.state.winnerId,
    winnerTeam: publicState?.winnerTeam,
    multiplier: publicState?.multiplier,
    endedAt: Date.now()
  });
}

const port = Number(process.env.PORT ?? 4100);
server.listen(port, () => console.log(`card-and-board backend listening on :${port}`));

