import type { GameAction, GameState } from "../../../domain/types.js";
import type { ApplyResult, GameEngine } from "../game-engine.js";

type Suit = "S" | "H" | "D" | "C" | "J";
interface Card { id: string; rank: string; value: number; suit: Suit }
interface Combo { type: string; value: number; length: number }
interface LastPlay { playerId: string; cards: Card[]; combo: Combo }

const ranks = [
  ["3", 3], ["4", 4], ["5", 5], ["6", 6], ["7", 7], ["8", 8], ["9", 9], ["10", 10],
  ["J", 11], ["Q", 12], ["K", 13], ["A", 14], ["2", 15]
] as const;
const suits: Suit[] = ["S", "H", "D", "C"];

export class LandlordEngine implements GameEngine {
  public readonly id = "landlord" as const;
  public readonly minPlayers = 3;
  public readonly maxPlayers = 3;

  public init(players: string[]): GameState {
    if (players.length !== 3) throw new Error("斗地主需要 3 名玩家");
    const deck = shuffle(createDeck());
    const privateState: Record<string, Record<string, unknown>> = {};
    const handCounts: Record<string, number> = {};
    players.forEach((playerId, index) => {
      const hand = deck.slice(index * 17, index * 17 + 17).sort(compareCards);
      privateState[playerId] = { hand };
      handCounts[playerId] = hand.length;
    });
    return {
      status: "playing",
      currentPlayerId: players[0],
      playerOrder: players,
      turn: 1,
      private: privateState,
      public: {
        phase: "bidding",
        landlordId: undefined,
        bottomCards: deck.slice(51),
        bids: {},
        highestBid: 0,
        bidCount: 0,
        lastPlay: undefined,
        passCount: 0,
        handCounts
      }
    };
  }

  public validate(state: GameState, action: GameAction): string | null {
    if (state.status !== "playing") return "对局已结束";
    if (action.playerId !== state.currentPlayerId) return "还没轮到你";
    const phase = state.public.phase;
    if (phase === "bidding") return this.validateBid(state, action);
    if (phase === "playing") return this.validatePlay(state, action);
    return "未知阶段";
  }

  public apply(state: GameState, action: GameAction): ApplyResult {
    const error = this.validate(state, action);
    if (error) return { state, error };
    if (state.public.phase === "bidding") return { state: this.applyBid(state, action) };
    return { state: this.applyPlay(state, action) };
  }

  public getPlayerView(state: GameState, playerId: string): GameState {
    return { ...state, private: { [playerId]: state.private?.[playerId] ?? { hand: [] } } };
  }

  public getPublicView(state: GameState): GameState {
    return { ...state, private: undefined };
  }
  public createBotAction(state: GameState, playerId: string): GameAction | null {
    if (state.status !== "playing" || state.currentPlayerId !== playerId) return null;
    if (state.public.phase === "bidding") {
      const highestBid = Number(state.public.highestBid ?? 0);
      return { playerId, type: "bid", payload: { score: highestBid < 1 ? 1 : 0 } };
    }
    const hand = ((state.private?.[playerId]?.hand as Card[]) ?? []).sort(compareCards);
    const lastPlay = state.public.lastPlay as LastPlay | undefined;
    if (!lastPlay || lastPlay.playerId === playerId) {
      const card = hand[0];
      return card ? { playerId, type: "play_cards", payload: { cardIds: [card.id] } } : null;
    }
    for (const card of hand) {
      const combo = detectCombo([card]);
      if (combo && beats(combo, lastPlay.combo)) return { playerId, type: "play_cards", payload: { cardIds: [card.id] } };
    }
    return { playerId, type: "pass" };
  }

  private validateBid(state: GameState, action: GameAction): string | null {
    if (action.type !== "bid") return "请先叫地主";
    const score = Number(action.payload?.score);
    const highestBid = Number(state.public.highestBid ?? 0);
    if (![0, 1, 2, 3].includes(score)) return "叫分必须是 0-3";
    if (score > 0 && score <= highestBid) return "叫分必须高于当前最高分";
    return null;
  }

  private applyBid(state: GameState, action: GameAction): GameState {
    const score = Number(action.payload?.score);
    const bids = { ...(state.public.bids as Record<string, number>), [action.playerId]: score };
    const highestBid = Math.max(Number(state.public.highestBid ?? 0), score);
    const bidCount = Number(state.public.bidCount ?? 0) + 1;
    const next = cloneState(state);
    next.public = { ...next.public, bids, highestBid, bidCount };

    if (score === 3 || bidCount >= 3) {
      const landlordId = pickLandlord(next.playerOrder, bids);
      if (!landlordId) {
        next.status = "draw";
        return next;
      }
      const bottomCards = next.public.bottomCards as Card[];
      const hand = [...((next.private?.[landlordId]?.hand as Card[]) ?? []), ...bottomCards].sort(compareCards);
      next.private![landlordId] = { hand };
      next.public = {
        ...next.public,
        phase: "playing",
        landlordId,
        handCounts: makeHandCounts(next),
        lastPlay: undefined,
        passCount: 0
      };
      next.currentPlayerId = landlordId;
    } else {
      next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
    }
    next.turn += 1;
    return next;
  }

  private validatePlay(state: GameState, action: GameAction): string | null {
    if (action.type === "pass") {
      const lastPlay = state.public.lastPlay as LastPlay | undefined;
      if (!lastPlay || lastPlay.playerId === action.playerId) return "当前不能过牌";
      return null;
    }
    if (action.type !== "play_cards") return "不支持的出牌行动";
    const cardIds = action.payload?.cardIds;
    if (!Array.isArray(cardIds) || cardIds.length === 0 || !cardIds.every((id) => typeof id === "string")) return "请选择要出的牌";
    const hand = (state.private?.[action.playerId]?.hand as Card[]) ?? [];
    const selected = cardIds.map((id) => hand.find((card) => card.id === id));
    if (selected.some((card) => !card)) return "手牌不存在";
    const combo = detectCombo(selected as Card[]);
    if (!combo) return "暂不支持该牌型";
    const lastPlay = state.public.lastPlay as LastPlay | undefined;
    if (lastPlay && lastPlay.playerId !== action.playerId && !beats(combo, lastPlay.combo)) return "出牌必须大过上家";
    return null;
  }

  private applyPlay(state: GameState, action: GameAction): GameState {
    const next = cloneState(state);
    if (action.type === "pass") {
      const passCount = Number(next.public.passCount ?? 0) + 1;
      if (passCount >= 2) next.public = { ...next.public, passCount: 0, lastPlay: undefined };
      else next.public = { ...next.public, passCount };
      next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
      next.turn += 1;
      return next;
    }

    const cardIds = action.payload!.cardIds as string[];
    const hand = (next.private?.[action.playerId]?.hand as Card[]) ?? [];
    const selected = hand.filter((card) => cardIds.includes(card.id));
    const remaining = hand.filter((card) => !cardIds.includes(card.id));
    const combo = detectCombo(selected)!;
    next.private![action.playerId] = { hand: remaining.sort(compareCards) };
    next.public = {
      ...next.public,
      lastPlay: { playerId: action.playerId, cards: selected.sort(compareCards), combo },
      passCount: 0,
      handCounts: makeHandCounts(next)
    };
    if (remaining.length === 0) {
      next.status = "finished";
      next.winnerId = action.playerId;
      next.currentPlayerId = action.playerId;
    } else {
      next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
    }
    next.turn += 1;
    return next;
  }
}

function createDeck(): Card[] {
  const cards: Card[] = [];
  for (const [rank, value] of ranks) for (const suit of suits) cards.push({ id: `${suit}${rank}`, rank, value, suit });
  cards.push({ id: "BJ", rank: "小王", value: 16, suit: "J" }, { id: "RJ", rank: "大王", value: 17, suit: "J" });
  return cards;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function compareCards(a: Card, b: Card): number {
  return a.value - b.value || a.id.localeCompare(b.id);
}

function cloneState(state: GameState): GameState {
  return structuredClone(state) as GameState;
}

function nextPlayer(players: string[], current: string): string {
  return players[(players.indexOf(current) + 1) % players.length];
}

function pickLandlord(players: string[], bids: Record<string, number>): string | undefined {
  return players.reduce<string | undefined>((best, id) => (bids[id] ?? 0) > (bids[best ?? ""] ?? 0) ? id : best, undefined);
}

function makeHandCounts(state: GameState): Record<string, number> {
  return Object.fromEntries(state.playerOrder.map((id) => [id, ((state.private?.[id]?.hand as Card[]) ?? []).length]));
}

function detectCombo(cards: Card[]): Combo | null {
  const sorted = [...cards].sort(compareCards);
  const values = sorted.map((card) => card.value);
  const counts = countValues(values);
  const groups = Object.entries(counts).map(([value, count]) => ({ value: Number(value), count })).sort((a, b) => a.value - b.value);
  if (cards.length === 1) return { type: "single", value: values[0], length: 1 };
  if (cards.length === 2 && values.includes(16) && values.includes(17)) return { type: "rocket", value: 17, length: 2 };
  if (groups.length === 1 && groups[0].count === 2) return { type: "pair", value: groups[0].value, length: 2 };
  if (groups.length === 1 && groups[0].count === 3) return { type: "triple", value: groups[0].value, length: 3 };
  if (groups.length === 1 && groups[0].count === 4) return { type: "bomb", value: groups[0].value, length: 4 };
  if (cards.length === 4 && groups.some((group) => group.count === 3)) return { type: "triple_single", value: groups.find((group) => group.count === 3)!.value, length: 4 };
  if (cards.length >= 5 && groups.every((group) => group.count === 1) && isConsecutive(groups.map((group) => group.value))) return { type: "straight", value: groups.at(-1)!.value, length: cards.length };
  if (cards.length >= 6 && cards.length % 2 === 0 && groups.every((group) => group.count === 2) && isConsecutive(groups.map((group) => group.value))) return { type: "pair_straight", value: groups.at(-1)!.value, length: cards.length };
  return null;
}

function countValues(values: number[]): Record<number, number> {
  return values.reduce<Record<number, number>>((acc, value) => ({ ...acc, [value]: (acc[value] ?? 0) + 1 }), {});
}

function isConsecutive(values: number[]): boolean {
  return values.every((value) => value < 15) && values.every((value, index) => index === 0 || value === values[index - 1] + 1);
}

function beats(combo: Combo, previous: Combo): boolean {
  if (combo.type === "rocket") return true;
  if (previous.type === "rocket") return false;
  if (combo.type === "bomb" && previous.type !== "bomb") return true;
  if (combo.type !== previous.type || combo.length !== previous.length) return false;
  return combo.value > previous.value;
}


