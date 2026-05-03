import type { CatalogSchema } from "@/types/game";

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
        { id: "chess", name: "国际象棋", type: "board", phase: "P2", complexity: "高", modes: ["ai", "online", "local"], minPlayers: 2, maxPlayers: 2, engineStatus: "planned", releaseStatus: "planned" }
      ]
    },
    {
      id: "jp",
      name: "日式经典",
      games: [
        { id: "renju", name: "连珠", type: "board", phase: "P2", complexity: "中", modes: ["local", "ai", "online"], minPlayers: 2, maxPlayers: 2, engineStatus: "stub", releaseStatus: "preview" },
        { id: "shogi", name: "将棋", type: "board", phase: "P2", complexity: "高", modes: ["ai", "online", "local"], minPlayers: 2, maxPlayers: 2, engineStatus: "planned", releaseStatus: "planned" }
      ]
    }
  ]
};
