import type { GameAction, GameEngine, GameState, ValidationResult } from "../game-engine.interface.js";

export type LandlordPhase = "bidding" | "rob" | "doubling" | "playing" | "finished";
type Suit = "S" | "H" | "C" | "D" | "J";
type ComboType = "single" | "pair" | "triple" | "triple-single" | "triple-pair" | "straight" | "pair-straight" | "airplane" | "four-two" | "bomb" | "rocket";

interface Card {
  id: string;
  rank: string;
  value: number;
  suit: Suit;
}

interface Combo {
  type: ComboType;
  value: number;
  length: number;
}

interface LandlordPublicState extends Record<string, unknown> {
  phase: LandlordPhase;
  landlordId?: string;
  bottomCards: Card[];
  lastPlay?: { playerId: string; cards: Card[]; combo: Combo };
  passCount: number;
  multiplier: number;
  bids: Record<string, number>;
  robbedBy: string[];
  doubledBy: string[];
  revealedBy: string[];
  handCounts: Record<string, number>;
  winnerTeam?: "landlord" | "farmers";
  aiPlayers: string[];
}

const ranks = [
  { rank: "3", value: 3 },
  { rank: "4", value: 4 },
  { rank: "5", value: 5 },
  { rank: "6", value: 6 },
  { rank: "7", value: 7 },
  { rank: "8", value: 8 },
  { rank: "9", value: 9 },
  { rank: "10", value: 10 },
  { rank: "J", value: 11 },
  { rank: "Q", value: 12 },
  { rank: "K", value: 13 },
  { rank: "A", value: 14 },
  { rank: "2", value: 15 }
];
const suits: Suit[] = ["S", "H", "C", "D"];
const actionTypes = ["bid", "rob", "reveal", "double", "play-cards", "pass"];

export class LandlordAdapter implements GameEngine {
  public readonly gameId = "landlord";
  public readonly minPlayers = 3;
  public readonly maxPlayers = 3;

  public init(players: string[], mode: "ai" | "local" | "online" = "online"): GameState {
    const playerOrder = this.resolvePlayers(players, mode);
    const deck = this.createDeck();
    const privateState: Record<string, { hand: Card[] }> = {};
    const handCounts: Record<string, number> = {};

    playerOrder.forEach((playerId, index) => {
      const hand = deck.slice(index * 17, index * 17 + 17).sort(compareCards);
      privateState[playerId] = { hand };
      handCounts[playerId] = hand.length;
    });

    return {
      turn: 1,
      status: "playing",
      currentPlayerId: playerOrder[0],
      playerOrder,
      public: {
        phase: "bidding",
        bottomCards: deck.slice(51),
        passCount: 0,
        multiplier: 1,
        bids: {},
        robbedBy: [],
        doubledBy: [],
        revealedBy: [],
        handCounts,
        aiPlayers: mode === "ai" ? playerOrder.slice(1) : []
      } satisfies LandlordPublicState,
      private: privateState
    };
  }

  public validateAction(state: GameState, action: GameAction): ValidationResult {
    const publicState = this.getLandlordPublic(state);
    if (publicState.phase === "finished" || state.status === "finished") return { ok: false, message: "对局已结束" };
    if (state.currentPlayerId !== action.playerId) return { ok: false, message: "还未轮到你" };
    if (!actionTypes.includes(action.type)) return { ok: false, message: "未知动作" };

    if (action.type === "bid") return publicState.phase === "bidding" ? { ok: true } : { ok: false, message: "当前不能叫地主" };
    if (action.type === "rob") return publicState.phase === "rob" ? { ok: true } : { ok: false, message: "当前不能抢地主" };
    if (action.type === "reveal" || action.type === "double") return publicState.phase === "doubling" ? { ok: true } : { ok: false, message: "当前不能明牌或加倍" };
    if (action.type === "pass") {
      if (publicState.phase !== "playing") return { ok: false, message: "当前不能过牌" };
      if (!publicState.lastPlay || publicState.lastPlay.playerId === action.playerId) return { ok: false, message: "首家必须出牌" };
      return { ok: true };
    }
    if (action.type === "play-cards") {
      if (publicState.phase !== "playing") return { ok: false, message: "当前不能出牌" };
      const cards = this.resolveActionCards(state, action);
      if (cards.length === 0) return { ok: false, message: "请选择要出的牌" };
      const combo = analyzeCombo(cards);
      if (!combo) return { ok: false, message: "牌型不合法" };
      if (publicState.lastPlay && publicState.lastPlay.playerId !== action.playerId && !canBeat(combo, publicState.lastPlay.combo)) {
        return { ok: false, message: "牌型压不过上家" };
      }
      return { ok: true };
    }

    return { ok: true };
  }

  public applyAction(state: GameState, action: GameAction): { state: GameState; error?: string } {
    const validation = this.validateAction(state, action);
    if (!validation.ok) return { state, error: validation.message };

    const publicState = structuredClone(this.getLandlordPublic(state));
    const privateState = structuredClone((state.private ?? {}) as Record<string, { hand: Card[] }>);
    let currentPlayerId = state.currentPlayerId;
    let winnerId: string | undefined;
    let status = state.status ?? "playing";

    if (action.type === "bid") {
      const bid = Number(action.payload?.bid ?? 0);
      publicState.bids[action.playerId] = bid > 0 ? 1 : 0;
      const bidders = Object.entries(publicState.bids).filter(([, value]) => value > 0).map(([playerId]) => playerId);
      if (Object.keys(publicState.bids).length >= 3) {
        publicState.landlordId = bidders.at(-1) ?? state.playerOrder?.[0];
        publicState.phase = "rob";
        currentPlayerId = nextPlayer(state, publicState.landlordId ?? action.playerId);
      } else {
        currentPlayerId = nextPlayer(state, action.playerId);
      }
    }

    if (action.type === "rob") {
      const rob = Boolean(action.payload?.rob);
      if (rob) {
        publicState.robbedBy.push(action.playerId);
        publicState.landlordId = action.playerId;
        publicState.multiplier *= 2;
      }
      if (publicState.robbedBy.length >= 1 || publicState.robbedBy.length + 1 >= 3) {
        this.giveBottomCards(publicState, privateState);
        publicState.phase = "doubling";
        currentPlayerId = publicState.landlordId ?? action.playerId;
      } else {
        currentPlayerId = nextPlayer(state, action.playerId);
      }
    }

    if (action.type === "reveal") {
      if (!publicState.revealedBy.includes(action.playerId)) {
        publicState.revealedBy.push(action.playerId);
        publicState.multiplier *= 2;
      }
      currentPlayerId = nextPlayer(state, action.playerId);
    }

    if (action.type === "double") {
      const double = Boolean(action.payload?.double);
      if (double && !publicState.doubledBy.includes(action.playerId)) {
        publicState.doubledBy.push(action.playerId);
        publicState.multiplier *= 2;
      }
      if (publicState.doubledBy.length + publicState.revealedBy.length >= 1 || action.playerId === previousPlayer(state, publicState.landlordId ?? action.playerId)) {
        publicState.phase = "playing";
        currentPlayerId = publicState.landlordId ?? action.playerId;
      } else {
        currentPlayerId = nextPlayer(state, action.playerId);
      }
    }

    if (action.type === "pass") {
      publicState.passCount += 1;
      if (publicState.passCount >= 2 && publicState.lastPlay) {
        currentPlayerId = publicState.lastPlay.playerId;
        publicState.lastPlay = undefined;
        publicState.passCount = 0;
      } else {
        currentPlayerId = nextPlayer(state, action.playerId);
      }
    }

    if (action.type === "play-cards") {
      const cards = this.resolveActionCards({ ...state, private: privateState }, action);
      const combo = analyzeCombo(cards)!;
      privateState[action.playerId].hand = privateState[action.playerId].hand.filter((card) => !cards.some((played) => played.id === card.id));
      publicState.handCounts[action.playerId] = privateState[action.playerId].hand.length;
      publicState.lastPlay = { playerId: action.playerId, cards, combo };
      publicState.passCount = 0;
      if (combo.type === "bomb" || combo.type === "rocket") publicState.multiplier *= 2;
      if (privateState[action.playerId].hand.length === 0) {
        winnerId = action.playerId;
        status = "finished";
        publicState.phase = "finished";
        publicState.winnerTeam = action.playerId === publicState.landlordId ? "landlord" : "farmers";
      } else {
        currentPlayerId = nextPlayer(state, action.playerId);
      }
    }

    return {
      state: {
        ...state,
        turn: state.turn + 1,
        status,
        winnerId,
        currentPlayerId,
        public: publicState,
        private: privateState
      }
    };
  }

  public legalActions(state: GameState, playerId: string): string[] {
    if (state.currentPlayerId !== playerId || state.status === "finished") return [];
    const phase = this.getLandlordPublic(state).phase;
    if (phase === "bidding") return ["bid"];
    if (phase === "rob") return ["rob"];
    if (phase === "doubling") return ["reveal", "double"];
    if (phase === "playing") return ["play-cards", "pass"];
    return [];
  }

  public getPlayerView(state: GameState, playerId: string): GameState {
    const publicState = this.getLandlordPublic(state);
    const privateState = (state.private ?? {}) as Record<string, { hand: Card[] }>;
    return {
      ...state,
      public: publicState,
      private: {
        [playerId]: {
          hand: privateState[playerId]?.hand ?? []
        }
      }
    };
  }

  public getPublicView(state: GameState): GameState {
    return { ...state, private: {} };
  }

  public createAiAction(state: GameState, playerId: string): GameAction | null {
    const publicState = this.getLandlordPublic(state);
    if (state.currentPlayerId !== playerId || state.status === "finished") return null;
    if (publicState.phase === "bidding") return { playerId, type: "bid", payload: { bid: publicState.landlordId ? 0 : 1 } };
    if (publicState.phase === "rob") return { playerId, type: "rob", payload: { rob: false } };
    if (publicState.phase === "doubling") return { playerId, type: "double", payload: { double: false } };
    const hand = ((state.private ?? {})[playerId]?.hand ?? []) as Card[];
    if (publicState.lastPlay && publicState.lastPlay.playerId !== playerId) {
      const playable = hand.find((card) => canBeat({ type: "single", value: card.value, length: 1 }, publicState.lastPlay!.combo));
      return playable ? { playerId, type: "play-cards", payload: { cardIds: [playable.id] } } : { playerId, type: "pass" };
    }
    return hand[0] ? { playerId, type: "play-cards", payload: { cardIds: [hand[0].id] } } : null;
  }

  private resolvePlayers(players: string[], mode: "ai" | "local" | "online"): string[] {
    const unique = [...new Set(players.filter(Boolean))];
    if (mode === "ai") {
      return [unique[0] ?? "guest", "ai_1", "ai_2"];
    }
    return unique.slice(0, 3);
  }

  private createDeck(): Card[] {
    const deck: Card[] = [];
    for (const item of ranks) {
      for (const suit of suits) deck.push({ id: `${item.rank}-${suit}`, rank: item.rank, value: item.value, suit });
    }
    deck.push({ id: "SJ-J", rank: "SJ", value: 16, suit: "J" }, { id: "BJ-J", rank: "BJ", value: 17, suit: "J" });
    return deck;
  }

  private getLandlordPublic(state: GameState): LandlordPublicState {
    return state.public as unknown as LandlordPublicState;
  }

  private resolveActionCards(state: GameState, action: GameAction): Card[] {
    const cardIds = Array.isArray(action.payload?.cardIds) ? action.payload.cardIds.map(String) : [];
    const hand = ((state.private ?? {})[action.playerId]?.hand ?? []) as Card[];
    return cardIds.map((id) => hand.find((card) => card.id === id)).filter((card): card is Card => Boolean(card));
  }

  private giveBottomCards(publicState: LandlordPublicState, privateState: Record<string, { hand: Card[] }>): void {
    const landlordId = publicState.landlordId;
    if (!landlordId || !privateState[landlordId] || privateState[landlordId].hand.length > 17) return;
    privateState[landlordId].hand = [...privateState[landlordId].hand, ...publicState.bottomCards].sort(compareCards);
    publicState.handCounts[landlordId] = privateState[landlordId].hand.length;
  }
}

function analyzeCombo(cards: Card[]): Combo | null {
  const sorted = [...cards].sort(compareCards);
  const values = sorted.map((card) => card.value);
  const counts = countValues(values);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  if (cards.length === 1) return { type: "single", value: values[0], length: 1 };
  if (cards.length === 2 && values.includes(16) && values.includes(17)) return { type: "rocket", value: 99, length: 2 };
  if (cards.length === 2 && groups.length === 1) return { type: "pair", value: groups[0][0], length: 2 };
  if (cards.length === 3 && groups.length === 1) return { type: "triple", value: groups[0][0], length: 3 };
  if (cards.length === 4 && groups.length === 1) return { type: "bomb", value: groups[0][0], length: 4 };
  if (cards.length === 4 && groups[0][1] === 3) return { type: "triple-single", value: groups[0][0], length: 4 };
  if (cards.length === 5 && groups[0][1] === 3 && groups[1]?.[1] === 2) return { type: "triple-pair", value: groups[0][0], length: 5 };
  if (cards.length === 6 && groups[0][1] === 4) return { type: "four-two", value: groups[0][0], length: 6 };
  if (cards.length >= 5 && groups.every(([, count]) => count === 1) && isSequence(values)) return { type: "straight", value: Math.max(...values), length: cards.length };
  if (cards.length >= 6 && cards.length % 2 === 0 && groups.every(([, count]) => count === 2) && isSequence(groups.map(([value]) => value))) return { type: "pair-straight", value: Math.max(...values), length: cards.length };
  if (cards.length >= 6 && cards.length % 3 === 0 && groups.every(([, count]) => count === 3) && isSequence(groups.map(([value]) => value))) return { type: "airplane", value: Math.max(...values), length: cards.length };
  return null;
}

function canBeat(next: Combo, previous: Combo): boolean {
  if (next.type === "rocket") return true;
  if (previous.type === "rocket") return false;
  if (next.type === "bomb" && previous.type !== "bomb") return true;
  if (next.type !== previous.type || next.length !== previous.length) return false;
  return next.value > previous.value;
}

function isSequence(values: number[]): boolean {
  const unique = [...new Set(values)].sort((a, b) => a - b);
  if (unique.some((value) => value >= 15)) return false;
  return unique.every((value, index) => index === 0 || value === unique[index - 1] + 1);
}

function countValues(values: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function compareCards(a: Card, b: Card): number {
  return a.value - b.value || a.id.localeCompare(b.id);
}

function nextPlayer(state: GameState, playerId: string): string {
  const order = state.playerOrder ?? [];
  const index = order.indexOf(playerId);
  return order[(index + 1) % order.length] ?? playerId;
}

function previousPlayer(state: GameState, playerId: string): string {
  const order = state.playerOrder ?? [];
  const index = order.indexOf(playerId);
  return order[(index - 1 + order.length) % order.length] ?? playerId;
}

