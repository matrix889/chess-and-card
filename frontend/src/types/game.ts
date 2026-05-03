export type GameMode = "ai" | "local" | "online";
export type GameType = "card" | "board";
export type LaunchPhase = "P1" | "P2" | "P3";

export interface GameItem {
  id: string;
  name: string;
  type: GameType;
  phase: LaunchPhase;
  complexity: "低" | "中" | "高";
  modes: GameMode[];
  minPlayers?: number;
  maxPlayers?: number;
  engineStatus?: "ready" | "stub" | "planned";
  releaseStatus?: "playable" | "preview" | "planned";
}

export interface RegionGroup {
  id: string;
  name: string;
  games: GameItem[];
}

export interface CatalogSchema {
  regions: RegionGroup[];
}
