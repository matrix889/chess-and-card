import type { GameAction, GameState } from "../../../domain/types.js";
import type { ApplyResult, GameEngine } from "../game-engine.js";

type PlaneStatus = "hangar" | "track" | "home" | "finished";
type Phase = "roll" | "move";
interface PlaneState { id: string; ownerId: string; status: PlaneStatus; index?: number; step?: number }
interface MoveOption { planeId: string; from: PlaneStatus; to: PlaneState; captures: string[]; score: number }

const colors = ["red", "yellow", "blue", "green"] as const;
const trackSize = 52;
const homeLength = 6;
const startOffsets = [0, 13, 26, 39];
const eventLimit = 8;

export class FlightChessEngine implements GameEngine {
  public readonly id = "flight_chess" as const;
  public readonly minPlayers = 2;
  public readonly maxPlayers = 4;

  public init(players: string[]): GameState {
    if (players.length < this.minPlayers || players.length > this.maxPlayers) throw new Error("飞行棋需要 2-4 名玩家");
    const planes: Record<string, PlaneState> = {};
    const playerColors: Record<string, string> = {};
    players.forEach((playerId, playerIndex) => {
      playerColors[playerId] = colors[playerIndex];
      for (let index = 0; index < 4; index += 1) {
        const id = `${playerId}_p${index}`;
        planes[id] = { id, ownerId: playerId, status: "hangar" };
      }
    });
    return {
      status: "playing",
      currentPlayerId: players[0],
      playerOrder: players,
      turn: 1,
      public: {
        phase: "roll" satisfies Phase,
        dice: undefined,
        consecutiveSixes: 0,
        playerColors,
        planes,
        legalMoves: [],
        events: ["飞行棋开局，掷到 6 可以起飞。"]
      }
    };
  }

  public validate(state: GameState, action: GameAction): string | null {
    if (state.status !== "playing") return "对局已结束";
    if (action.playerId !== state.currentPlayerId) return "还没轮到你";
    const phase = state.public.phase as Phase;
    if (phase === "roll") return action.type === "roll_dice" ? null : "请先掷骰子";
    if (action.type !== "move_plane") return "请选择飞机移动";
    const planeId = String(action.payload?.planeId ?? "");
    const legalMoves = getLegalMoves(state);
    return legalMoves.some((move) => move.planeId === planeId) ? null : "该飞机不能移动";
  }

  public apply(state: GameState, action: GameAction): ApplyResult {
    const error = this.validate(state, action);
    if (error) return { state, error };
    if (action.type === "roll_dice") return { state: applyRoll(state) };
    return { state: applyMove(state, String(action.payload?.planeId ?? "")) };
  }

  public getPlayerView(state: GameState): GameState {
    return state;
  }

  public getPublicView(state: GameState): GameState {
    return state;
  }

  public createBotAction(state: GameState, playerId: string): GameAction | null {
    if (state.status !== "playing" || state.currentPlayerId !== playerId) return null;
    if (state.public.phase === "roll") return { playerId, type: "roll_dice" };
    const move = getLegalMoves(state).sort((a, b) => b.score - a.score)[0];
    return move ? { playerId, type: "move_plane", payload: { planeId: move.planeId } } : null;
  }
}

function applyRoll(state: GameState): GameState {
  const next = cloneState(state);
  const dice = Math.floor(Math.random() * 6) + 1;
  const consecutiveSixes = dice === 6 ? Number(next.public.consecutiveSixes ?? 0) + 1 : 0;
  next.public = { ...next.public, dice, consecutiveSixes };
  if (consecutiveSixes >= 3) {
    const planes = next.public.planes as Record<string, PlaneState>;
    for (const plane of Object.values(planes)) {
      if (plane.ownerId === next.currentPlayerId && plane.status !== "finished") {
        planes[plane.id] = { id: plane.id, ownerId: plane.ownerId, status: "hangar" };
      }
    }
    next.public = { ...next.public, planes, dice: undefined, consecutiveSixes: 0, phase: "roll", legalMoves: [], events: addEvent(next, `${label(next.currentPlayerId)} 连续掷出 3 个 6，未完成飞机全部回机场。`) };
    next.currentPlayerId = nextPlayer(next);
    next.turn += 1;
    return next;
  }
  const legalMoves = getLegalMoves(next);
  if (!legalMoves.length) {
    next.public = { ...next.public, legalMoves: [], events: addEvent(next, `${label(next.currentPlayerId)} 掷出 ${dice}，没有可移动飞机。`) };
    next.currentPlayerId = nextPlayer(next);
    next.public = { ...next.public, phase: "roll", dice: undefined, consecutiveSixes: 0 };
    next.turn += 1;
    return next;
  }
  next.public = { ...next.public, phase: "move", legalMoves: legalMoves.map((move) => move.planeId), events: addEvent(next, `${label(next.currentPlayerId)} 掷出 ${dice}。`) };
  return next;
}

function applyMove(state: GameState, planeId: string): GameState {
  const next = cloneState(state);
  const move = getLegalMoves(next).find((item) => item.planeId === planeId)!;
  const planes = next.public.planes as Record<string, PlaneState>;
  planes[planeId] = move.to;
  for (const captured of move.captures) {
    const plane = planes[captured];
    planes[captured] = { id: plane.id, ownerId: plane.ownerId, status: "hangar" };
  }
  next.public = { ...next.public, planes, legalMoves: [], events: addEvent(next, describeMove(next, move)) };
  if (Object.values(planes).filter((plane) => plane.ownerId === next.currentPlayerId).every((plane) => plane.status === "finished")) {
    next.status = "finished";
    next.winnerId = next.currentPlayerId;
    next.public = { ...next.public, phase: "roll", dice: undefined, events: addEvent(next, `${label(next.currentPlayerId)} 四架飞机全部到达终点，获得胜利！`) };
    return next;
  }
  const dice = Number(next.public.dice ?? 0);
  if (dice === 6) {
    next.public = { ...next.public, phase: "roll", dice: undefined };
  } else {
    next.currentPlayerId = nextPlayer(next);
    next.public = { ...next.public, phase: "roll", dice: undefined, consecutiveSixes: 0 };
    next.turn += 1;
  }
  return next;
}

function getLegalMoves(state: GameState): MoveOption[] {
  const dice = Number(state.public.dice ?? 0);
  if (!dice) return [];
  const planes = state.public.planes as Record<string, PlaneState>;
  return Object.values(planes)
    .filter((plane) => plane.ownerId === state.currentPlayerId)
    .map((plane) => createMove(state, plane, dice))
    .filter((move): move is MoveOption => Boolean(move));
}

function createMove(state: GameState, plane: PlaneState, dice: number): MoveOption | null {
  if (plane.status === "finished") return null;
  if (plane.status === "hangar") {
    if (dice !== 6) return null;
    return withCaptures(state, plane, { ...plane, status: "track", index: startIndex(state, plane.ownerId), step: 0 }, "hangar");
  }
  if (plane.status === "track") {
    const progress = Number(plane.step ?? progressOf(state, plane.ownerId, Number(plane.index)));
    const nextProgress = progress + dice;
    if (nextProgress <= 50) {
      const jumped = applySpecialProgress(nextProgress);
      return withCaptures(state, plane, { ...plane, status: "track", step: jumped, index: trackIndex(state, plane.ownerId, jumped) }, "track");
    }
    const homeStep = nextProgress - 51;
    if (homeStep >= homeLength) return null;
    return { planeId: plane.id, from: plane.status, to: homeStep === homeLength - 1 ? { ...plane, status: "finished", index: undefined, step: homeStep } : { ...plane, status: "home", index: undefined, step: homeStep }, captures: [], score: scoreMove(plane, homeStep === homeLength - 1, []) };
  }
  const nextStep = Number(plane.step ?? 0) + dice;
  if (nextStep >= homeLength) return null;
  return { planeId: plane.id, from: plane.status, to: nextStep === homeLength - 1 ? { ...plane, status: "finished", step: nextStep } : { ...plane, status: "home", step: nextStep }, captures: [], score: scoreMove(plane, nextStep === homeLength - 1, []) };
}

function withCaptures(state: GameState, plane: PlaneState, to: PlaneState, from: PlaneStatus): MoveOption {
  const planes = state.public.planes as Record<string, PlaneState>;
  const captures = Object.values(planes)
    .filter((item) => item.ownerId !== plane.ownerId && item.status === "track" && item.index === to.index)
    .map((item) => item.id);
  return { planeId: plane.id, from, to, captures, score: scoreMove(to, false, captures) };
}

function applySpecialProgress(progress: number): number {
  let result = progress;
  if (result === 18) result += 12;
  if (result > 0 && result < 50 && result % 4 === 0) result += 4;
  return Math.min(result, 50);
}

function scoreMove(plane: PlaneState, finishes: boolean, captures: string[]): number {
  if (finishes) return 10_000;
  return captures.length * 1_000 + (plane.status === "hangar" ? 500 : 0) + Number(plane.step ?? 0);
}

function describeMove(state: GameState, move: MoveOption): string {
  const captureText = move.captures.length ? `，撞回 ${move.captures.length} 架敌机` : "";
  if (move.to.status === "finished") return `${label(state.currentPlayerId)} 的飞机 ${planeNo(move.planeId)} 到达终点${captureText}。`;
  if (move.from === "hangar") return `${label(state.currentPlayerId)} 的飞机 ${planeNo(move.planeId)} 起飞${captureText}。`;
  return `${label(state.currentPlayerId)} 移动飞机 ${planeNo(move.planeId)}${captureText}。`;
}

function cloneState(state: GameState): GameState {
  return { ...state, public: { ...state.public, planes: { ...(state.public.planes as Record<string, PlaneState>) } } };
}

function addEvent(state: GameState, event: string): string[] {
  return [event, ...((state.public.events ?? []) as string[])].slice(0, eventLimit);
}

function nextPlayer(state: GameState): string {
  const index = state.playerOrder.indexOf(state.currentPlayerId);
  return state.playerOrder[(index + 1) % state.playerOrder.length];
}

function startIndex(state: GameState, playerId: string): number {
  return startOffsets[state.playerOrder.indexOf(playerId)] ?? 0;
}

function trackIndex(state: GameState, playerId: string, progress: number): number {
  return (startIndex(state, playerId) + progress) % trackSize;
}

function progressOf(state: GameState, playerId: string, index: number): number {
  return (index - startIndex(state, playerId) + trackSize) % trackSize;
}

function label(playerId: string): string {
  return playerId.startsWith("bot_") ? "机器人" : playerId.slice(-6);
}

function planeNo(planeId: string): string {
  return String(Number(planeId.split("_p").pop() ?? 0) + 1);
}

