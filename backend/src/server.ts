import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { authRouter } from "./modules/auth/auth.controller.js";
import { friendRouter } from "./modules/social/friend.controller.js";
import { RoomGateway } from "./modules/room/room.gateway.js";
import { MatchService } from "./modules/match/match.service.js";
import type { GameEngine } from "./modules/game-core/game-engine.interface.js";
import { GomokuAdapter } from "./modules/game-core/adapters/gomoku.adapter.js";
import { DraughtsAdapter } from "./modules/game-core/adapters/draughts.adapter.js";
import { featureFlags } from "./config/feature-flags.js";


import { StatsService } from "./modules/stats/stats.service.js";
import gameCatalog from "./data/game-catalog.json" with { type: "json" };



const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: Date.now() });
});

app.use("/api/auth", authRouter);
app.use("/api/friends", friendRouter);

const engineMap = new Map<string, GameEngine>([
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
    const session = matchService.createSession(
      room.roomId,
      room.gameId,
      room.players.map((player) => player.userId)
    );
    return { sessionId: session.sessionId, players: session.players };
  },
  (sessionId) => matchService.getSession(sessionId),
  (sessionId, action) => matchService.applyAction(sessionId, action),
  (session) => recordSessionResult(session)
);



app.get("/api/catalog", (_req, res) => {
  res.json(gameCatalog);
});

app.get("/api/rooms", (_req, res) => {
  res.json({ rooms: gateway.listRooms() });
});

app.get("/api/feature-flags", (_req, res) => {
  res.json(featureFlags);
});

app.get("/api/capabilities", (_req, res) => {
  res.json({ supportedGames: [...engineMap.keys()] });
});

app.post("/api/matches", (req, res) => {
  const { roomId, gameId, players, mode } = req.body as {
    roomId?: string;
    gameId?: string;
    players?: string[];
    mode?: unknown;
  };
  if (!roomId || !gameId || !players || players.length === 0) {
    res.status(400).json({ message: "roomId, gameId, players are required" });
    return;
  }

  const resolvedMode = normalizeLaunchMode(mode);
  if (mode !== undefined && !resolvedMode) {
    res.status(400).json({ message: "invalid mode" });
    return;
  }

  try {
    assertMatchLaunchEnabled(gameId, resolvedMode ?? "online");
    const session = matchService.createSession(roomId, gameId, players);
    res.status(201).json(session);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unable to create session";
    res.status(resolveLaunchErrorStatus(message)).json({ message });
  }
});


app.get("/api/matches/:id", (req, res) => {
  const session = matchService.getSession(req.params.id);
  if (!session) {
    res.status(404).json({ message: "session not found" });
    return;
  }
  res.json(session);
});

app.post("/api/matches/:id/actions", (req, res) => {
  const session = matchService.applyAction(req.params.id, req.body);
  if (!session) {
    res.status(404).json({ message: "session not found" });
    return;
  }


  recordSessionResult(session);
  res.json(session);
});


app.get("/api/leaderboard", (_req, res) => {
  res.json({ leaderboard: statsService.leaderboard() });
});

app.get("/api/stats/:userId", (req, res) => {
  const userId = req.params.userId;
  res.json({
    stats: statsService.getPlayerStats(userId),
    rank: statsService.getRank(userId)
  });
});

function normalizeLaunchMode(mode: unknown): LaunchMode | null {
  if (typeof mode !== "string") {
    return null;
  }
  return launchModes.includes(mode as LaunchMode) ? (mode as LaunchMode) : null;
}

function resolveLaunchErrorStatus(message: string): number {
  if (message.includes("尚未开放") || message.includes("暂未开放") || message.includes("引擎暂未接入")) {
    return 403;
  }
  return 400;
}

function assertMatchLaunchEnabled(gameId: string, mode: LaunchMode): void {
  const phase = featureFlags.gamePhases[gameId] ?? "P3";
  if (phase !== "P1") {
    throw new Error(`游戏 ${gameId} 尚未开放`);
  }

  if (!featureFlags.modes[mode]) {
    throw new Error(`模式 ${mode} 暂未开放`);
  }

  if (!engineMap.has(gameId)) {
    throw new Error(`游戏 ${gameId} 引擎暂未接入`);
  }
}


function recordSessionResult(session: { state: { winnerId?: string }; players: string[] }): void {
  if (!session.state.winnerId || session.players.length < 2) {
    return;
  }

  const loser = session.players.find((playerId) => playerId !== session.state.winnerId);
  if (loser) {
    statsService.recordResult(session.state.winnerId, loser);
  }
}

const port = Number(process.env.PORT ?? 4000);

server.listen(port, () => {
  console.log(`Backend running at http://localhost:${port}`);
});
