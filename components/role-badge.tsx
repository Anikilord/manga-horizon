type Role = "reader" | "creator" | "admin";

const roleStyles: Record<Role, string> = {
  reader: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
  creator: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  admin: "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

export function RoleBadge({ role }: { role: string | null | undefined }) {
  const normalized: Role = role === "admin" || role === "creator" ? role : "reader";
  const label = normalized === "admin" ? "Admin" : normalized === "creator" ? "Creator" : "Reader";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${roleStyles[normalized]}`}>
      {label}
    </span>
  );
}
