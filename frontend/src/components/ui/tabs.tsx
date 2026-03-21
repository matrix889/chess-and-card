import { cn } from "@/lib/utils";
import { type ButtonHTMLAttributes, type HTMLAttributes } from "react";

export interface TabItem {
  value: string;
  label: string;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
}

export function Tabs({ items, value, onChange }: TabsProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <TabsTrigger key={item.value} active={item.value === value} onClick={() => onChange(item.value)}>
          {item.label}
        </TabsTrigger>
      ))}
    </div>
  );
}

function TabsTrigger({ active, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }): React.JSX.Element {
  return (
    <button
      className={cn(
        "cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition",
        active
          ? "border-indigo-400/80 bg-indigo-500/25 text-white"
          : "border-white/20 bg-white/5 text-slate-200 hover:bg-white/10",
        className
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return <div className={cn("mt-4", className)} {...props} />;
}
