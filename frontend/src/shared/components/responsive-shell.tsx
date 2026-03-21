import { NavLink } from "react-router-dom";
import { Trophy, House, Gamepad2, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { type PropsWithChildren } from "react";

const links = [
  { to: "/", label: "大厅", icon: House },
  { to: "/room", label: "房间", icon: Gamepad2 },
  { to: "/session", label: "对局", icon: Trophy },
  { to: "/profile", label: "我的", icon: UserRound }
];

export function ResponsiveShell({ children }: PropsWithChildren): React.JSX.Element {
  return (
    <div className="min-h-screen bg-hero-gradient text-slate-100">
      <header className="fixed left-0 right-0 top-0 z-30 border-b border-white/10 bg-[#0b1020]/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <h1 className="text-lg font-bold tracking-wide text-white">经典卡牌与棋类合集</h1>
          <div className="hidden items-center gap-2 md:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    "rounded-lg px-3 py-2 text-sm transition",
                    isActive ? "bg-indigo-500/25 text-white" : "text-slate-300 hover:bg-white/10"
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col px-4 pb-24 pt-20 md:pt-24">{children}</main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-white/10 bg-[#0b1020]/80 backdrop-blur-xl md:hidden">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn("flex cursor-pointer flex-col items-center gap-0.5 text-xs", isActive ? "text-cyan-200" : "text-slate-300")
            }
          >
            <Icon size={16} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
