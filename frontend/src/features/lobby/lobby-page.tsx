import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createGuestSession, getCatalog, getFeatureFlags } from "@/api/game-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import type { CatalogSchema, GameItem, GameMode } from "@/types/game";
import { getStoredGuestId, getStoredSession, setStoredSession } from "@/lib/session";

const regionTabs = [
  { value: "all", label: "全部地区" },
  { value: "cn", label: "中式" },
  { value: "eu", label: "欧式" },
  { value: "jp", label: "日式" }
];
const phaseTabs = [
  { value: "all", label: "全部阶段" },
  { value: "P1", label: "P1 已上线" },
  { value: "P2", label: "P2 规划中" },
  { value: "P3", label: "P3 储备" }
];
const modeTabs = [
  { value: "online", label: "在线" },
  { value: "ai", label: "人机" }
];

export function LobbyPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [region, setRegion] = useState("all");
  const [phase, setPhase] = useState("all");
  const [mode, setMode] = useState<GameMode>("online");
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<CatalogSchema>({ regions: [] });
  const [flags, setFlags] = useState<{ gamePhases: Record<string, "P1" | "P2" | "P3">; modes: { ai: boolean; local: boolean; online: boolean } } | null>(null);

  useEffect(() => {
    void Promise.all([getCatalog(), getFeatureFlags()]).then(([catalogData, flagData]) => {
      setCatalog(catalogData);
      setFlags(flagData);
    });
  }, []);

  const games = useMemo(() => {
    const source = region === "all" ? catalog.regions : catalog.regions.filter((r) => r.id === region);
    return source
      .flatMap((r) => r.games.map((g) => ({ ...g, region: r.name })))
      .filter((item) => (phase === "all" || item.phase === phase) && item.name.toLowerCase().includes(query.toLowerCase()));
  }, [catalog.regions, phase, query, region]);

  const playableCount = games.filter((game) => getLaunchState(game, mode, flags).allowed).length;

  return (
    <section className="flex flex-col gap-6">
      <Card className="overflow-hidden bg-gradient-to-r from-rose-700/30 via-amber-600/20 to-emerald-500/20">
        <div className="flex flex-col gap-3">
          <h2 className="text-[32px] font-bold leading-tight text-white">斗地主首发上线，游客即刻开局</h2>
          <p className="max-w-3xl text-[16px] text-slate-200">当前主线聚焦三人在线斗地主与一人双 AI，人气棋类作为后续扩展入口展示。</p>
          <div className="grid gap-2 text-sm text-slate-200 md:grid-cols-3">
            <p>当前筛选：{games.length} 款</p>
            <p>可直接开局：{playableCount}</p>
            <p>身份：登录用户或持久游客均可玩</p>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <Tabs items={regionTabs} value={region} onChange={setRegion} />
        <Tabs items={phaseTabs} value={phase} onChange={setPhase} />
        <Tabs items={modeTabs} value={mode} onChange={(value) => setMode(value as GameMode)} />
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 text-slate-400" size={16} />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" placeholder="搜索游戏，例如：斗地主、五子棋" />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {games.map((game) => {
          const state = getLaunchState(game, mode, flags);
          return <GameCard key={game.id} game={game} mode={mode} onLaunch={handleLaunch} launchState={state} />;
        })}
      </div>
    </section>
  );

  async function handleLaunch(game: GameItem): Promise<void> {
    let session = getStoredSession();
    if (!session) {
      session = await createGuestSession(getStoredGuestId());
      setStoredSession(session);
    }
    navigate(`/room?gameId=${encodeURIComponent(game.id)}&mode=${encodeURIComponent(mode)}`);
  }
}

function GameCard({ game, mode, onLaunch, launchState }: { game: GameItem & { region: string }; mode: GameMode; onLaunch: (game: GameItem) => void; launchState: { allowed: boolean; reason: string } }): React.JSX.Element {
  return (
    <Card className="flex flex-col gap-4 transition hover:-translate-y-0.5 hover:border-amber-300/30">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-white">{game.name}</h3>
          <p className="text-sm text-slate-300">{game.region} · {game.minPlayers ?? 2}-{game.maxPlayers ?? 2} 人</p>
        </div>
        <Badge>{game.phase}</Badge>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge className="border-amber-300/30 bg-amber-500/10 text-amber-100">{game.type === "card" ? "卡牌" : "棋类"}</Badge>
        <Badge className="border-emerald-300/30 bg-emerald-500/10 text-emerald-100">{statusLabel(game)}</Badge>
        {game.modes.map((m) => <Badge key={m}>{formatMode(m)}</Badge>)}
      </div>
      <p className="min-h-5 text-xs text-slate-300">{launchState.reason}</p>
      <Button variant={launchState.allowed ? "default" : "outline"} className="w-full" disabled={!launchState.allowed} onClick={() => void onLaunch(game)}>
        {launchState.allowed ? `${formatMode(mode)}开局` : "暂不可用"}
      </Button>
    </Card>
  );
}

function getLaunchState(game: GameItem, mode: GameMode, flags: { gamePhases: Record<string, "P1" | "P2" | "P3">; modes: { ai: boolean; local: boolean; online: boolean } } | null): { allowed: boolean; reason: string } {
  const phase = flags?.gamePhases[game.id] ?? game.phase;
  if (phase !== "P1") return { allowed: false, reason: "该游戏仍在规划阶段" };
  if (game.engineStatus !== "ready") return { allowed: false, reason: "规则引擎尚未完整接入" };
  if (!game.modes.includes(mode)) return { allowed: false, reason: "当前模式暂未开放" };
  if (!(flags?.modes[mode] ?? true)) return { allowed: false, reason: "平台开关暂未开放该模式" };
  return { allowed: true, reason: game.id === "landlord" ? "欢乐斗地主不洗牌经典口径，支持游客战绩" : "可进入房间" };
}

function statusLabel(game: GameItem): string {
  if (game.engineStatus === "ready") return "可玩";
  if (game.engineStatus === "stub") return "演示";
  return "规划中";
}

function formatMode(mode: GameMode): string {
  return { ai: "人机", local: "本地", online: "在线" }[mode];
}
