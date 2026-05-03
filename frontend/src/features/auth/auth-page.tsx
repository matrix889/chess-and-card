import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { login, register } from "@/api/game-api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { setStoredAuth } from "@/lib/session";

export function AuthPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const result = mode === "login" ? await login({ username, password }) : await register({ username, password, nickname });
      setStoredAuth(result.token, result.user);
      navigate("/", { replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#08111f] px-4 py-10 text-slate-100">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(20,184,166,.32),transparent_28%),radial-gradient(circle_at_80%_10%,rgba(245,158,11,.26),transparent_24%),linear-gradient(135deg,#07111f,#14231f_55%,#1c1308)]" />
      <section className="relative mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl items-center gap-8 md:grid-cols-[1.2fr_.8fr]">
        <div>
          <p className="mb-4 text-sm uppercase tracking-[.45em] text-amber-200">Game Hall</p>
          <h1 className="max-w-3xl text-5xl font-black leading-tight md:text-7xl">登录后开房，马上打一局棋牌。</h1>
          <p className="mt-6 max-w-2xl text-lg text-slate-300">首版重构聚焦可玩闭环：斗地主、五子棋、房间码邀请、实时同步与战绩记录。</p>
        </div>
        <Card className="border-amber-200/20 bg-black/35 p-6 shadow-2xl shadow-amber-950/40">
          <div className="mb-6 flex gap-2 rounded-full bg-white/10 p-1">
            <button className={`flex-1 rounded-full py-2 text-sm ${mode === "login" ? "bg-amber-300 text-slate-950" : "text-slate-300"}`} onClick={() => setMode("login")}>登录</button>
            <button className={`flex-1 rounded-full py-2 text-sm ${mode === "register" ? "bg-amber-300 text-slate-950" : "text-slate-300"}`} onClick={() => setMode("register")}>注册</button>
          </div>
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="用户名" />
            {mode === "register" ? <Input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="昵称（可选）" /> : null}
            <Input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码，至少 6 位" type="password" />
            {message ? <p className="text-sm text-rose-200">{message}</p> : null}
            <Button disabled={loading}>{loading ? "处理中..." : mode === "login" ? "进入大厅" : "创建账号"}</Button>
          </form>
        </Card>
      </section>
    </main>
  );
}
