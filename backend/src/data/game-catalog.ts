export interface CatalogGame {
  id: string;
  name: string;
  type: "card" | "board";
  phase: "P1" | "P2" | "P3";
  complexity: "低" | "中" | "高";
  modes: Array<"ai" | "local" | "online">;
  minPlayers: number;
  maxPlayers: number;
  engineStatus: "ready" | "stub" | "planned";
  releaseStatus: "playable" | "preview" | "planned";
}

export interface CatalogRegion {
  id: string;
  name: string;
  games: CatalogGame[];
}

export interface CatalogSchema {
  regions: CatalogRegion[];
}

export const gameCatalog: CatalogSchema = {
  regions: [
    {
      id: "cn",
      name: "中式经典",
      games: [
        { id: "landlord", name: "斗地主", type: "card", phase: "P1", complexity: "中", modes: ["online", "ai"], minPlayers: 3, maxPlayers: 3, engineStatus: "ready", releaseStatus: "playable" },
        { id: "gomoku", name: "五子棋", type: "board", phase: "P1", complexity: "低", modes: ["local", "online"], minPlayers: 2, maxPlayers: 2, engineStatus: "stub", releaseStatus: "preview" },
        { id: "chinese-chess", name: "中国象棋", type: "board", phase: "P2", complexity: "中", modes: ["ai", "local", "online"], minPlayers: 2, maxPlayers: 2, engineStatus: "planned", releaseStatus: "planned" }
      ]
    },
    {
      id: "eu",
      name: "欧式经典",
      games: [
        { id: "draughts", name: "西洋跳棋", type: "board", phase: "P2", complexity: "低", modes: ["ai", "local", "online"], minPlayers: 2, maxPlayers: 2, engineStatus: "stub", releaseStatus: "preview" },
        { id: "chess", name: "国际象棋", type: "board", phase: "P2", complexity: "高", modes: ["ai", "online", "local"], minPlayers: 2, maxPlayers: 2, engineStatus: "planned", releaseStatus: "planned" },
        { id: "hearts", name: "红心大战", type: "card", phase: "P3", complexity: "中", modes: ["online", "ai", "local"], minPlayers: 4, maxPlayers: 4, engineStatus: "planned", releaseStatus: "planned" }
      ]
    },
    {
      id: "jp",
      name: "日式经典",
      games: [
        { id: "renju", name: "连珠", type: "board", phase: "P2", complexity: "中", modes: ["local", "ai", "online"], minPlayers: 2, maxPlayers: 2, engineStatus: "stub", releaseStatus: "preview" },
        { id: "shogi", name: "将棋", type: "board", phase: "P2", complexity: "高", modes: ["ai", "online", "local"], minPlayers: 2, maxPlayers: 2, engineStatus: "planned", releaseStatus: "planned" },
        { id: "koi-koi", name: "花札（こいこい）", type: "card", phase: "P3", complexity: "中", modes: ["ai", "online", "local"], minPlayers: 2, maxPlayers: 2, engineStatus: "planned", releaseStatus: "planned" }
      ]
    }
  ]
};

export function getGameConfig(gameId: string): CatalogGame | undefined {
  return gameCatalog.regions.flatMap((region) => region.games).find((game) => game.id === gameId);
}
