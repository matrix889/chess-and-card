import type { GameCatalogItem } from "../../domain/types.js";

export const gameCatalog: GameCatalogItem[] = [
  {
    id: "landlord",
    name: "斗地主",
    category: "card",
    minPlayers: 3,
    maxPlayers: 3,
    modes: ["online"],
    description: "三人经典卡牌对局，包含叫地主、出牌、过牌和基础牌型压制。"
  },
  {
    id: "gomoku",
    name: "五子棋",
    category: "board",
    minPlayers: 2,
    maxPlayers: 2,
    modes: ["online"],
    description: "15x15 棋盘黑白轮流落子，率先连成五子获胜。"
  }
];

export function getCatalogItem(gameId: string): GameCatalogItem | undefined {
  return gameCatalog.find((game) => game.id === gameId);
}

