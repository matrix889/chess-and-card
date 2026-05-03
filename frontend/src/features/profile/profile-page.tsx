import { useEffect, useState } from "react";
import { Trophy, Medal, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { acceptFriend, createGuestSession, getFriends, getLeaderboard, getPlayerStats, login, register, requestFriend } from "@/api/game-api";

import { clearStoredSession, getStoredGuestId, getStoredSession, setStoredSession } from "@/lib/session";
import type { FriendRelation, LeaderboardItem, PlayerStats, UserSession } from "@/types/network";

export function ProfilePage(): React.JSX.Element {
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("可登录或使用游客身份进入斗地主");
  const [session, setSession] = useState<UserSession | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [friends, setFriends] = useState<FriendRelation[]>([]);
  const [myStats, setMyStats] = useState<PlayerStats | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [friendTargetId, setFriendTargetId] = useState("");


  useEffect(() => {
    const stored = getStoredSession();
    setSession(stored);
    void refreshLeaderboard();
    if (stored) {
      void refreshFriends(stored.userId);
      void refreshMyStats(stored.userId);
    }
  }, []);

  return (
    <section className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">{session?.nickname ?? "未登录玩家"}</h2>
            <p className="text-sm text-slate-300">{session ? `用户ID：${session.userId}` : "游客也可玩，登录后可使用好友关系"}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge className="border-indigo-300/40 bg-indigo-500/10 text-indigo-100">登录/游客：已接入</Badge>
          <Badge className="border-cyan-300/40 bg-cyan-500/10 text-cyan-100">好友房：已接入</Badge>
          <Badge className="border-amber-300/40 bg-amber-500/10 text-amber-100">实时模式：房间 + 对局</Badge>
        </div>
      </Card>

      <Card className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <div className="space-y-2">
          <label className="text-sm text-slate-300">昵称</label>
          <Input value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="输入昵称" />
        </div>
        <div className="space-y-2">
          <label className="text-sm text-slate-300">密码</label>
          <Input value={password} type="password" onChange={(event) => setPassword(event.target.value)} placeholder="输入密码" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void handleRegister()}>注册</Button>
          <Button variant="outline" onClick={() => void handleLogin()}>
            登录
          </Button>
          <Button variant="outline" onClick={() => void handleGuest()}>游客进入</Button>
          <Button variant="ghost" onClick={handleLogout}>
            退出
          </Button>
        </div>
        <p className="text-xs text-slate-300 md:col-span-3">{message}</p>
      </Card>

      <Card className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
        <div className="space-y-2">
          <label className="text-sm text-slate-300">好友用户ID</label>
          <Input value={friendTargetId} onChange={(event) => setFriendTargetId(event.target.value)} placeholder="例如 u_2" />
        </div>
        <Button variant="outline" onClick={() => void handleRequestFriend()}>
          发送好友请求
        </Button>
        <Button variant="ghost" onClick={() => void handleAcceptFriend()}>
          接受好友请求
        </Button>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Medal size={18} className="text-indigo-200" />
            <h3 className="text-base font-semibold text-white">我的战绩</h3>
          </div>
          <div className="flex flex-col gap-2 text-sm text-slate-200">
            {!session ? (
              <p className="text-slate-300">登录后可查看个人战绩</p>
            ) : !myStats ? (
              <p className="text-slate-300">暂无对局数据</p>
            ) : (
              <>
                <p className="rounded-lg border border-white/10 bg-white/5 p-2">用户：{myStats.userId}</p>
                <p className="rounded-lg border border-white/10 bg-white/5 p-2">战绩：{myStats.wins}W/{myStats.losses}L</p>
                <p className="rounded-lg border border-white/10 bg-white/5 p-2">积分：{myStats.score}</p>
                <p className="rounded-lg border border-white/10 bg-white/5 p-2">排名：{myRank ? `#${myRank}` : "暂未上榜"}</p>
              </>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Trophy size={18} className="text-cyan-200" />
            <h3 className="text-base font-semibold text-white">全站排行榜</h3>
          </div>
          <div className="flex flex-col gap-2">
            {leaderboard.length === 0 ? (
              <p className="text-sm text-slate-300">暂无对局数据</p>
            ) : (
              leaderboard.map((item, index) => (
                <p key={item.userId} className="rounded-lg border border-white/10 bg-white/5 p-2 text-sm text-slate-200">
                  #{index + 1} {item.userId} · {item.wins}W/{item.losses}L · 分数 {item.score}
                </p>
              ))
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Medal size={18} className="text-amber-200" />
            <h3 className="text-base font-semibold text-white">我的好友关系</h3>
          </div>
          <div className="flex flex-col gap-2">
            {!session ? (
              <p className="text-sm text-slate-300">登录后可查看好友关系</p>
            ) : friends.length === 0 ? (
              <p className="text-sm text-slate-300">暂无好友关系记录</p>
            ) : (
              friends.map((item, index) => (
                <p key={`${item.ownerId}-${item.friendId}-${index}`} className="rounded-lg border border-white/10 bg-white/5 p-2 text-sm text-slate-200">
                  {item.ownerId} ↔ {item.friendId} · {item.state === "accepted" ? "已成为好友" : "待确认"}
                </p>
              ))
            )}
          </div>
        </Card>
      </div>
    </section>
  );

  async function refreshLeaderboard(): Promise<void> {
    const response = await getLeaderboard();
    setLeaderboard(response.leaderboard);
  }

  async function refreshFriends(userId: string): Promise<void> {
    const response = await getFriends(userId);
    setFriends(response.friends);
  }

  async function refreshMyStats(userId: string): Promise<void> {
    const response = await getPlayerStats(userId);
    setMyStats(response.stats);
    setMyRank(response.rank);
  }

  async function handleRegister(): Promise<void> {
    if (!nickname || !password) {
      setMessage("请输入昵称和密码");
      return;
    }
    const result = await register(nickname, password);
    setMessage(`注册成功：${result.userId}，请继续登录`);
  }

  async function handleLogin(): Promise<void> {
    if (!nickname || !password) {
      setMessage("请输入昵称和密码");
      return;
    }
    const result = await login(nickname, password);
    setStoredSession(result);
    setSession(result);
    setMessage(`登录成功，欢迎 ${result.nickname}`);
    await Promise.all([refreshFriends(result.userId), refreshMyStats(result.userId)]);
  }

  async function handleRequestFriend(): Promise<void> {
    if (!session) {
      setMessage("请先登录");
      return;
    }
    if (!friendTargetId) {
      setMessage("请输入好友用户ID");
      return;
    }
    await requestFriend(session.userId, friendTargetId);
    setMessage(`已向 ${friendTargetId} 发送好友请求`);
    await refreshFriends(session.userId);
  }

  async function handleAcceptFriend(): Promise<void> {
    if (!session) {
      setMessage("请先登录");
      return;
    }
    if (!friendTargetId) {
      setMessage("请输入好友用户ID");
      return;
    }
    await acceptFriend(friendTargetId, session.userId);
    setMessage(`已接受 ${friendTargetId} 的好友请求`);
    await refreshFriends(session.userId);
  }

  async function handleGuest(): Promise<void> {
    try {
      const result = await createGuestSession(getStoredGuestId());
      setStoredSession(result);
      setSession(result);
      setMessage("已以游客身份进入，可直接游玩斗地主");
      await Promise.all([refreshMyStats(result.userId), refreshLeaderboard()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "游客身份创建失败");
    }
  }
  function handleLogout(): void {
    clearStoredSession();
    setSession(null);
    setFriends([]);
    setMyStats(null);
    setMyRank(null);
    setMessage("已退出登录");
  }
}




