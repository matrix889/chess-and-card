import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  nickname: text("nickname").notNull(),
  createdAt: integer("created_at").notNull()
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: text("user_id").notNull(),
  expiresAt: integer("expires_at").notNull()
});

export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  gameId: text("game_id").notNull(),
  ownerId: text("owner_id").notNull(),
  status: text("status").notNull(),
  matchId: text("match_id"),
  playersJson: text("players_json").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
});

export const matches = sqliteTable("matches", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull(),
  gameId: text("game_id").notNull(),
  playersJson: text("players_json").notNull(),
  status: text("status").notNull(),
  stateJson: text("state_json").notNull(),
  createdAt: integer("created_at").notNull(),
  finishedAt: integer("finished_at"),
  recorded: integer("recorded", { mode: "boolean" }).notNull().default(false)
});

export const playerStats = sqliteTable("player_stats", {
  userId: text("user_id").primaryKey(),
  wins: integer("wins").notNull().default(0),
  losses: integer("losses").notNull().default(0),
  draws: integer("draws").notNull().default(0),
  totalGames: integer("total_games").notNull().default(0)
});

export const matchRecords = sqliteTable("match_records", {
  id: text("id").primaryKey(),
  gameId: text("game_id").notNull(),
  playersJson: text("players_json").notNull(),
  winnerId: text("winner_id"),
  status: text("status").notNull(),
  createdAt: integer("created_at").notNull(),
  finishedAt: integer("finished_at").notNull()
});
