import type { GameAction, GameState } from "../../../domain/types.js";
import type { ApplyResult, GameEngine } from "../game-engine.js";

type Suit = "S" | "H" | "D" | "C" | "J";
type LandlordPhase = "calling" | "robbing" | "reveal" | "doubling" | "playing";
interface Card { id: string; rank: string; value: number; suit: Suit }
interface Combo { type: string; value: number; length: number; mainCount?: number }
interface LastPlay { playerId: string; cards: Card[]; combo: Combo }
interface LastPlayView { type: "cards" | "pass"; playerId: string; cards?: Card[]; combo?: Combo; at: number }

const ranks = [
  ["3", 3], ["4", 4], ["5", 5], ["6", 6], ["7", 7], ["8", 8], ["9", 9], ["10", 10],
  ["J", 11], ["Q", 12], ["K", 13], ["A", 14], ["2", 15]
] as const;
const suits: Suit[] = ["S", "H", "D", "C"];
const turnDurationMs = 20_000;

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
    return withTimer({
      status: "playing",
      currentPlayerId: players[0],
      playerOrder: players,
      turn: 1,
      private: privateState,
      public: {
        phase: "calling" satisfies LandlordPhase,
        landlordId: undefined,
        landlordCandidateId: undefined,
        bottomCards: deck.slice(51),
        multiplier: 1,
        calledBy: undefined,
        callDecisions: {},
        robbedBy: [],
        robDecisions: {},
        revealedBy: [],
        doubledBy: [],
        doubleDecisions: {},
        lastPlay: undefined,
        lastPlays: {},
        passCount: 0,
        handCounts,
        winnerTeam: undefined,
        springType: undefined,
        landlordPlayedCount: 0,
        farmerPlayedCount: 0,
        turnDurationMs
      }
    });
  }

  public validate(state: GameState, action: GameAction): string | null {
    if (state.status !== "playing") return "对局已结束";
    if (action.playerId !== state.currentPlayerId) return "还没轮到你";
    const phase = state.public.phase as LandlordPhase;
    if (phase === "calling") return action.type === "call_landlord" ? null : "请先选择叫地主";
    if (phase === "robbing") return action.type === "rob_landlord" ? null : "请先选择是否抢地主";
    if (phase === "reveal") return action.type === "reveal" ? null : "请先选择是否明牌";
    if (phase === "doubling") return action.type === "double" ? null : "请先选择是否加倍";
    if (phase === "playing") return this.validatePlay(state, action);
    return "未知阶段";
  }

  public apply(state: GameState, action: GameAction): ApplyResult {
    const error = this.validate(state, action);
    if (error) return { state, error };
    const phase = state.public.phase as LandlordPhase;
    if (phase === "calling") return { state: this.applyCall(state, action) };
    if (phase === "robbing") return { state: this.applyRob(state, action) };
    if (phase === "reveal") return { state: this.applyReveal(state, action) };
    if (phase === "doubling") return { state: this.applyDouble(state, action) };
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
    return this.createTimeoutAction(state, playerId);
  }

  public createTimeoutAction(state: GameState, playerId: string): GameAction | null {
    const phase = state.public.phase as LandlordPhase;
    if (phase === "calling") return { playerId, type: "call_landlord", payload: { call: shouldBotCall(state, playerId) } };
    if (phase === "robbing") return { playerId, type: "rob_landlord", payload: { rob: false } };
    if (phase === "reveal") return { playerId, type: "reveal", payload: { reveal: false } };
    if (phase === "doubling") return { playerId, type: "double", payload: { double: false } };
    const action = findSmallestPlayableAction(state, playerId);
    return action ?? { playerId, type: "pass" };
  }

  private applyCall(state: GameState, action: GameAction): GameState {
    const next = cloneState(state);
    const call = Boolean(action.payload?.call);
    const decisions = { ...(next.public.callDecisions as Record<string, boolean>), [action.playerId]: call };
    next.public = { ...next.public, callDecisions: decisions, calledBy: call ? action.playerId : next.public.calledBy, landlordCandidateId: call ? action.playerId : next.public.landlordCandidateId };
    const currentIndex = next.playerOrder.indexOf(action.playerId);
    const allActed = Object.keys(decisions).length >= next.playerOrder.length;
    if (call) {
      next.public = { ...next.public, phase: "robbing", robDecisions: { [action.playerId]: true }, robbedBy: [action.playerId], multiplier: Number(next.public.multiplier ?? 1) * 2 };
      next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
    } else if (allActed) {
      next.status = "draw";
      next.public = { ...next.public, winnerTeam: "draw" };
    } else {
      next.currentPlayerId = next.playerOrder[(currentIndex + 1) % next.playerOrder.length];
    }
    next.turn += 1;
    return next.status === "playing" ? withTimer(next) : next;
  }

  private applyRob(state: GameState, action: GameAction): GameState {
    const next = cloneState(state);
    const rob = Boolean(action.payload?.rob);
    const decisions = { ...(next.public.robDecisions as Record<string, boolean>), [action.playerId]: rob };
    const robbedBy = [...(next.public.robbedBy as string[] ?? [])];
    if (rob && !robbedBy.includes(action.playerId)) robbedBy.push(action.playerId);
    next.public = {
      ...next.public,
      robDecisions: decisions,
      robbedBy,
      landlordCandidateId: rob ? action.playerId : next.public.landlordCandidateId,
      multiplier: rob ? Number(next.public.multiplier ?? 1) * 2 : next.public.multiplier
    };
    const candidate = next.public.landlordCandidateId as string;
    const nextId = nextPlayer(next.playerOrder, action.playerId);
    const robRoundDone = Object.keys(decisions).length >= next.playerOrder.length;
    if (robRoundDone || nextId === candidate) {
      return this.enterReveal(next, candidate);
    }
    next.currentPlayerId = nextId;
    next.turn += 1;
    return withTimer(next);
  }

  private enterReveal(state: GameState, landlordId: string): GameState {
    const next = cloneState(state);
    const bottomCards = next.public.bottomCards as Card[];
    const hand = [...((next.private?.[landlordId]?.hand as Card[]) ?? []), ...bottomCards].sort(compareCards);
    next.private![landlordId] = { hand };
    next.public = { ...next.public, phase: "reveal", landlordId, landlordCandidateId: landlordId, handCounts: makeHandCounts(next) };
    next.currentPlayerId = landlordId;
    next.turn += 1;
    return withTimer(next);
  }

  private applyReveal(state: GameState, action: GameAction): GameState {
    const next = cloneState(state);
    const reveal = Boolean(action.payload?.reveal);
    const revealedBy = [...(next.public.revealedBy as string[] ?? [])];
    if (reveal && !revealedBy.includes(action.playerId)) revealedBy.push(action.playerId);
    next.public = { ...next.public, revealedBy, multiplier: reveal ? Number(next.public.multiplier ?? 1) * 2 : next.public.multiplier, phase: "doubling", doubleDecisions: {} };
    next.currentPlayerId = next.playerOrder[0];
    next.turn += 1;
    return withTimer(next);
  }

  private applyDouble(state: GameState, action: GameAction): GameState {
    const next = cloneState(state);
    const double = Boolean(action.payload?.double);
    const decisions = { ...(next.public.doubleDecisions as Record<string, boolean>), [action.playerId]: double };
    const doubledBy = [...(next.public.doubledBy as string[] ?? [])];
    if (double && !doubledBy.includes(action.playerId)) doubledBy.push(action.playerId);
    next.public = { ...next.public, doubleDecisions: decisions, doubledBy, multiplier: double ? Number(next.public.multiplier ?? 1) * 2 : next.public.multiplier };
    if (Object.keys(decisions).length >= next.playerOrder.length) {
      const landlordId = next.public.landlordId as string;
      next.public = { ...next.public, phase: "playing", passCount: 0, lastPlay: undefined, lastPlays: {} };
      next.currentPlayerId = landlordId;
    } else {
      next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
    }
    next.turn += 1;
    return withTimer(next);
  }

  private validatePlay(state: GameState, action: GameAction): string | null {
    if (action.type === "pass") {
      const lastPlay = state.public.lastPlay as LastPlay | undefined;
      if (!lastPlay || lastPlay.playerId === action.playerId) return "当前必须出牌";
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
    const lastPlays = { ...(next.public.lastPlays as Record<string, LastPlayView> ?? {}) };
    if (action.type === "pass") {
      const passCount = Number(next.public.passCount ?? 0) + 1;
      lastPlays[action.playerId] = { type: "pass", playerId: action.playerId, at: Date.now() };
      if (passCount >= 2) next.public = { ...next.public, passCount: 0, lastPlay: undefined, lastPlays: {} };
      else next.public = { ...next.public, passCount, lastPlays };
      next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
      next.turn += 1;
      return withTimer(next);
    }

    const cardIds = action.payload!.cardIds as string[];
    const hand = (next.private?.[action.playerId]?.hand as Card[]) ?? [];
    const selected = hand.filter((card) => cardIds.includes(card.id)).sort(compareCards);
    const remaining = hand.filter((card) => !cardIds.includes(card.id));
    const combo = detectCombo(selected)!;
    next.private![action.playerId] = { hand: remaining.sort(compareCards) };
    const multiplier = combo.type === "bomb" || combo.type === "rocket" ? Number(next.public.multiplier ?? 1) * 2 : next.public.multiplier;
    lastPlays[action.playerId] = { type: "cards", playerId: action.playerId, cards: selected, combo, at: Date.now() };
    next.public = {
      ...next.public,
      multiplier,
      lastPlay: { playerId: action.playerId, cards: selected, combo },
      lastPlays,
      passCount: 0,
      handCounts: makeHandCounts(next),
      landlordPlayedCount: action.playerId === next.public.landlordId ? Number(next.public.landlordPlayedCount ?? 0) + 1 : next.public.landlordPlayedCount,
      farmerPlayedCount: action.playerId !== next.public.landlordId ? Number(next.public.farmerPlayedCount ?? 0) + 1 : next.public.farmerPlayedCount
    };
    if (remaining.length === 0) {
      const landlordId = next.public.landlordId as string;
      const winnerTeam = action.playerId === landlordId ? "landlord" : "farmers";
      const springType = resolveSpring(next, winnerTeam);
      next.status = "finished";
      next.winnerId = action.playerId;
      next.currentPlayerId = action.playerId;
      next.public = { ...next.public, winnerTeam, springType, multiplier: springType ? Number(next.public.multiplier ?? 1) * 2 : next.public.multiplier };
      return next;
    }
    next.currentPlayerId = nextPlayer(next.playerOrder, action.playerId);
    next.turn += 1;
    return withTimer(next);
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

function withTimer(state: GameState): GameState {
  const now = Date.now();
  return { ...state, public: { ...state.public, turnDurationMs, turnStartedAt: now, turnDeadlineAt: now + turnDurationMs } };
}

function nextPlayer(players: string[], current: string): string {
  return players[(players.indexOf(current) + 1) % players.length];
}

function shouldBotCall(state: GameState, playerId: string): boolean {
  const hand = ((state.private?.[playerId]?.hand as Card[]) ?? []);
  const power = hand.filter((card) => card.value >= 15).length + hand.filter((card) => card.value === 16 || card.value === 17).length;
  return power >= 2 || playerId.startsWith("bot_");
}

function findSmallestPlayableAction(state: GameState, playerId: string): GameAction | null {
  const hand = ((state.private?.[playerId]?.hand as Card[]) ?? []).sort(compareCards);
  const lastPlay = state.public.lastPlay as LastPlay | undefined;
  if (!lastPlay || lastPlay.playerId === playerId) {
    const card = hand[0];
    return card ? { playerId, type: "play_cards", payload: { cardIds: [card.id] } } : null;
  }
  for (const cards of generateSimpleCandidates(hand)) {
    const combo = detectCombo(cards);
    if (combo && beats(combo, lastPlay.combo)) return { playerId, type: "play_cards", payload: { cardIds: cards.map((card) => card.id) } };
  }
  return { playerId, type: "pass" };
}

function generateSimpleCandidates(hand: Card[]): Card[][] {
  const candidates: Card[][] = hand.map((card) => [card]);
  const byValue = groupByValue(hand);
  for (const group of byValue.values()) {
    if (group.length >= 2) candidates.push(group.slice(0, 2));
    if (group.length >= 3) candidates.push(group.slice(0, 3));
    if (group.length >= 4) candidates.push(group.slice(0, 4));
  }
  const jokers = hand.filter((card) => card.value >= 16);
  if (jokers.length === 2) candidates.push(jokers);
  return candidates.sort((a, b) => (detectCombo(a)?.value ?? 0) - (detectCombo(b)?.value ?? 0));
}

function makeHandCounts(state: GameState): Record<string, number> {
  return Object.fromEntries(state.playerOrder.map((id) => [id, ((state.private?.[id]?.hand as Card[]) ?? []).length]));
}

function detectCombo(cards: Card[]): Combo | null {
  const sorted = [...cards].sort(compareCards);
  const values = sorted.map((card) => card.value);
  const groups = [...groupByValue(sorted).entries()].map(([value, group]) => ({ value, count: group.length, cards: group })).sort((a, b) => a.value - b.value);
  const length = cards.length;
  if (length === 1) return { type: "single", value: values[0], length };
  if (length === 2 && values.includes(16) && values.includes(17)) return { type: "rocket", value: 17, length };
  if (groups.length === 1 && groups[0].count === 2) return { type: "pair", value: groups[0].value, length };
  if (groups.length === 1 && groups[0].count === 3) return { type: "triple", value: groups[0].value, length };
  if (groups.length === 1 && groups[0].count === 4) return { type: "bomb", value: groups[0].value, length };
  const triples = groups.filter((group) => group.count === 3);
  const pairs = groups.filter((group) => group.count === 2);
  const singles = groups.filter((group) => group.count === 1);
  if (length === 4 && triples.length === 1) return { type: "triple_single", value: triples[0].value, length };
  if (length === 5 && triples.length === 1 && pairs.length === 1) return { type: "triple_pair", value: triples[0].value, length };
  if (length >= 5 && groups.every((group) => group.count === 1) && isConsecutive(groups.map((group) => group.value))) return { type: "straight", value: groups.at(-1)!.value, length };
  if (length >= 6 && length % 2 === 0 && groups.every((group) => group.count === 2) && isConsecutive(groups.map((group) => group.value))) return { type: "pair_straight", value: groups.at(-1)!.value, length };
  if (triples.length >= 2 && isConsecutive(triples.map((group) => group.value))) {
    const wingCount = length - triples.length * 3;
    if (wingCount === 0) return { type: "airplane", value: triples.at(-1)!.value, length, mainCount: triples.length };
    if (wingCount === triples.length && singles.length === wingCount) return { type: "airplane_single", value: triples.at(-1)!.value, length, mainCount: triples.length };
    if (wingCount === triples.length * 2 && pairs.length === triples.length) return { type: "airplane_pair", value: triples.at(-1)!.value, length, mainCount: triples.length };
  }
  const fours = groups.filter((group) => group.count === 4);
  if (fours.length === 1 && length === 6) return { type: "four_two_single", value: fours[0].value, length };
  if (fours.length === 1 && length === 8 && pairs.length === 2) return { type: "four_two_pair", value: fours[0].value, length };
  return null;
}

function groupByValue(cards: Card[]): Map<number, Card[]> {
  const map = new Map<number, Card[]>();
  for (const card of cards) map.set(card.value, [...(map.get(card.value) ?? []), card]);
  return map;
}

function isConsecutive(values: number[]): boolean {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.every((value) => value < 15) && sorted.every((value, index) => index === 0 || value === sorted[index - 1] + 1);
}

function beats(combo: Combo, previous: Combo): boolean {
  if (combo.type === "rocket") return true;
  if (previous.type === "rocket") return false;
  if (combo.type === "bomb" && previous.type !== "bomb") return true;
  if (combo.type !== previous.type || combo.length !== previous.length) return false;
  if (combo.type.startsWith("airplane") && combo.mainCount !== previous.mainCount) return false;
  return combo.value > previous.value;
}

function resolveSpring(state: GameState, winnerTeam: string): string | undefined {
  const landlordPlayed = Number(state.public.landlordPlayedCount ?? 0);
  const farmerPlayed = Number(state.public.farmerPlayedCount ?? 0);
  if (winnerTeam === "landlord" && farmerPlayed === 0) return "spring";
  if (winnerTeam === "farmers" && landlordPlayed <= 1) return "anti-spring";
  return undefined;
}

