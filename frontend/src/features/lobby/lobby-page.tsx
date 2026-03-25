import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getCapabilities, getCatalog, getFeatureFlags } from "@/api/game-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import type { CatalogSchema, GameItem } from "@/types/game";
import { getStoredSession } from "@/lib/session";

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

export function LobbyPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [region, setRegion] = useState("all");
  const [phase, setPhase] = useState("all");
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<CatalogSchema>({ regions: [] });
  const [flags, setFlags] = useState<{
    gamePhases: Record<string, "P1" | "P2" | "P3">;
    modes: { ai: boolean; local: boolean; online: boolean };
  } | null>(null);
  const [supportedGames, setSupportedGames] = useState<string[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [catalogData, flagData, capabilityData] = await Promise.all([getCatalog(), getFeatureFlags(), getCapabilities()]);
        setCatalog(catalogData);
        setFlags(flagData);
        setSupportedGames(capabilityData.supportedGames);
      } catch {
        const [catalogData, flagData] = await Promise.all([getCatalog(), getFeatureFlags()]);
        setCatalog(catalogData);
        setFlags(flagData);
        setSupportedGames(null);
      }
    })();
  }, []);

  const games = useMemo(() => {
    const source = region === "all" ? catalog.regions : catalog.regions.filter((r) => r.id === region);
    return source
      .flatMap((r) => r.games.map((g) => ({ ...g, region: r.name })))
      .filter((item) => {
        const phaseOk = phase === "all" || item.phase === phase;
        const textOk = item.name.toLowerCase().includes(query.toLowerCase());
        return phaseOk && textOk;
      });
  }, [catalog.regions, phase, query, region]);

  const playableCount = useMemo(() => games.filter((game) => isOnlineLaunchable(game, flags, supportedGames)).length, [flags, games, supportedGames]);

  return (
    <section className="flex flex-col gap-6">
      <Card className="overflow-hidden bg-gradient-to-r from-indigo-600/30 via-cyan-600/20 to-amber-500/20">
        <div className="flex flex-col gap-3">
          <h2 className="text-[32px] font-bold leading-tight text-white">全球经典卡牌与棋类，一站开局</h2>
          <p className="max-w-3xl text-[16px] text-slate-200">
            覆盖中式、欧式、日式三大分区，统一账号、好友与房间体系，支持人机、本地双人与在线多人分阶段开放。
          </p>
          <div className="grid gap-2 text-sm text-slate-200 md:grid-cols-3">
            <p>总游戏数：{games.length}（当前筛选）</p>
            <p>可直接开局：{playableCount}</p>
            <p>首发平台：Web 响应式（PC + 移动）</p>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <Tabs items={regionTabs} value={region} onChange={setRegion} />
        <Tabs items={phaseTabs} value={phase} onChange={setPhase} />
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 text-slate-400" size={16} />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
            placeholder="搜索游戏，例如：斗地主、国际象棋、将棋"
          />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {games.map((game) => (
          <GameCard key={game.id} game={game} onLaunch={handleLaunch} phase={resolvePhase(game, flags)} launchable={isOnlineLaunchable(game, flags, supportedGames)} />
        ))}
      </div>
    </section>
  );

  function handleLaunch(game: GameItem): void {
    const session = getStoredSession();
    if (!session) {
      navigate("/profile");
      return;
    }

    navigate(`/room?gameId=${encodeURIComponent(game.id)}&mode=online`);
  }
}

function GameCard({
  game,
  onLaunch,
  phase,
  launchable
}: {
  game: GameItem & { region: string };
  onLaunch: (game: GameItem) => void;
  phase: "P1" | "P2" | "P3";
  launchable: boolean;
}): React.JSX.Element {
  const kind = game.type === "card" ? "卡牌" : "棋类";

  return (
    <Card className="flex flex-col gap-4 transition hover:-translate-y-0.5 hover:border-cyan-300/30">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold text-white">{game.name}</h3>
          <p className="text-sm text-slate-300">{game.region}</p>
        </div>
        <Badge>{phase}</Badge>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge className="border-indigo-300/30 bg-indigo-500/10 text-indigo-100">{kind}</Badge>
        <Badge className="border-amber-300/30 bg-amber-500/10 text-amber-100">复杂度 {game.complexity}</Badge>
        {game.modes.map((m) => (
          <Badge key={m} className="border-emerald-300/30 bg-emerald-500/10 text-emerald-100">
            {formatMode(m)}
          </Badge>
        ))}
      </div>
      <Button variant={launchable ? "default" : "outline"} className="w-full" onClick={() => launchable && onLaunch(game)}>
        {launchable ? "立即开局" : phase === "P1" ? "暂不可用" : "即将上线"}
      </Button>
    </Card>
  );
}

function formatMode(mode: GameItem["modes"][number]): string {
  const map: Record<GameItem["modes"][number], string> = {
    ai: "人机",
    local: "本地双人",
    online: "在线多人"
  };
  return map[mode];
}

function resolvePhase(
  game: GameItem,
  flags: {
    gamePhases: Record<string, "P1" | "P2" | "P3">;
    modes: { ai: boolean; local: boolean; online: boolean };
  } | null
): "P1" | "P2" | "P3" {
  return flags?.gamePhases[game.id] ?? game.phase;
}

function isOnlineLaunchable(
  game: GameItem,
  flags: {
    gamePhases: Record<string, "P1" | "P2" | "P3">;
    modes: { ai: boolean; local: boolean; online: boolean };
  } | null,
  supportedGames: string[] | null
): boolean {
  const capabilityReady = supportedGames ? supportedGames.includes(game.id) : true;
  return resolvePhase(game, flags) === "P1" && game.modes.includes("online") && (flags?.modes.online ?? true) && capabilityReady;
}
 