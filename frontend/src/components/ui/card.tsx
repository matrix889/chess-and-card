import { cn } from "@/lib/utils";
import { type HTMLAttributes } from "react";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return <div className={cn("rounded-2xl border border-white/15 bg-white/10 p-5 shadow-glass backdrop-blur-xl", className)} {...props} />;
}
