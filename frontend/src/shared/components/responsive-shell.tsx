import { NavLink, useNavigate } from "react-router-dom";
import { House, LogOut, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { type PropsWithChildren } from "react";
import { clearStoredAuth, getStoredUser } from "@/lib/session";
import { resetSocketClient } from "@/socket/client";

const links = [
  { to: "/", label: "大厅", icon: House },
  { to: "/profile", label: "我的", icon: UserRound }
];

export function ResponsiveShell({ children }: PropsWithChildren): React.JSX.Element {
  const navigate = useNavigate();
  const user = getStoredUser();
  function logout(): void {
    clearStoredAuth();
    resetSocketClient();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_20%_0%,rgba(20,184,166,.18),transparent_30%),radial-gradient(circle_at_80%_20%,rgba(245,158,11,.16),transparent_26%),linear-gradient(135deg,#07111f,#10231f_52%,#1f1609)] text-slate-100">
      <header className="fixed left-0 right-0 top-0 z-30 border-b border-white/10 bg-[#08111f]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <NavLink to="/" className="text-lg font-black tracking-wide text-white">棋牌会馆</NavLink>
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 md:flex">
              {links.map((link) => <TopLink key={link.to} {...link} />)}
            </div>
            <span className="hidden rounded-full bg-white/10 px-3 py-1 text-sm text-amber-100 sm:inline">{user?.nickname}</span>
            <button onClick={logout} className="rounded-full bg-white/10 p-2 text-slate-200 hover:bg-white/20" title="退出登录"><LogOut size={16} /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-7xl flex-col px-4 pb-24 pt-20 md:pt-24">{children}</main>
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-white/10 bg-[#08111f]/85 backdrop-blur-xl md:hidden">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cn("flex flex-col items-center gap-0.5 text-xs", isActive ? "text-amber-200" : "text-slate-300")}>
            <Icon size={16} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function TopLink({ to, label }: { to: string; label: string }): React.JSX.Element {
  return <NavLink to={to} className={({ isActive }) => cn("rounded-lg px-3 py-2 text-sm transition", isActive ? "bg-amber-300/20 text-amber-100" : "text-slate-300 hover:bg-white/10")}>{label}</NavLink>;
}
