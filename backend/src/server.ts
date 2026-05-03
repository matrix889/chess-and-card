import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { authRouter } from "./modules/auth/auth.controller.js";
import { gameCatalog } from "./modules/catalog/catalog.js";
import { matchRouter } from "./modules/match/match.controller.js";
import { roomRouter } from "./modules/room/room.controller.js";
import { statsRouter } from "./modules/stats/stats.controller.js";
import { registerRealtime } from "./realtime/socket.js";

const app = express();
const server = createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ status: "ok", timestamp: Date.now() }));
app.get("/api/catalog", (_req, res) => res.json({ games: gameCatalog }));
app.use("/api/auth", authRouter);
app.use("/api/rooms", roomRouter);
app.use("/api/matches", matchRouter);
app.use("/api/stats", statsRouter);

registerRealtime(io);

const port = Number(process.env.PORT ?? 4100);
server.listen(port, () => {
  console.log(`Chess and card lobby API listening on http://localhost:${port}`);
});

