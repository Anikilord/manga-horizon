
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export default async function DashboardContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, username, display_name")
    .eq("id", user.id)
    .single();

  if (!profile || !["creator", "admin"].includes(profile.role)) {
    redirect("/");
  }

  const creatorName =
    profile.display_name || profile.username || user.email || "Creator";

  const sections = [
    {
      title: "My Series",
      description: "Manage your manga series, descriptions, genres and covers.",
      href: "/creator/upload?section=series",
      label: "Manage Series",
      icon: "▤",
    },
    {
      title: "Chapter Manager",
      description: "Create, organize and manage your manga chapters.",
      href: "/creator/upload?section=chapters",
      label: "Manage Chapters",
      icon: "▣",
    },
    {
      title: "Page Editor",
      description: "Upload ZIP archives or images, arrange and preview pages.",
      href: "/creator/upload?section=editor",
      label: "Open Editor",
      icon: "▧",
    },
    {
      title: "Publishing Schedule",
      description: "Plan your upcoming chapter releases.",
      href: "/creator/upload?section=schedule",
      label: "Manage Schedule",
      icon: "▦",
    },
    {
      title: "Analytics",
      description: "Review readership, views and engagement statistics.",
      href: "/creator/upload?section=analytics",
      label: "View Analytics",
      icon: "↗",
    },
    {
      title: "Settings",
      description: "Manage your creator workspace and preferences.",
      href: "/creator/upload?section=settings",
      label: "Open Settings",
      icon: "⚙",
    },
  ];

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="border-b border-white/10 px-6 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="text-2xl font-black tracking-tighter">
            MANGA<span className="text-violet-500">.</span>HORIZON
          </Link>

          <Link
            href="/"
            className="text-sm text-zinc-400 transition hover:text-white"
          >
            Back to Home
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-violet-400">
              Creator Area
            </p>

            <h1 className="mt-3 text-4xl font-black">
              Creator Dashboard
            </h1>

            <p className="mt-3 text-zinc-400">
              Manage your manga, chapters and publishing activity.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-5 py-3">
            <p className="text-xs text-zinc-500">Signed in as</p>
            <p className="mt-1 font-semibold text-violet-300">
              {creatorName}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-zinc-500">
              {profile.role}
            </p>
          </div>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition duration-300 hover:-translate-y-1 hover:border-violet-500/40 hover:bg-violet-500/5"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/10 text-2xl text-violet-400 transition group-hover:bg-violet-500/20">
                {item.icon}
              </div>

              <h2 className="mt-5 text-xl font-bold transition group-hover:text-violet-400">
                {item.title}
              </h2>

              <p className="mt-2 min-h-12 text-sm leading-6 text-zinc-400">
                {item.description}
              </p>

              <p className="mt-6 text-xs font-bold text-violet-400">
                {item.label} →
              </p>
            </Link>
          ))}
        </div>

        <div className="mt-10 rounded-2xl border border-violet-500/20 bg-violet-500/5 p-6">
          <h2 className="text-lg font-bold">Your Creator Workspace</h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            Your workspace brings together your manga projects, chapter
            preparation and publishing tools. You can continue working on
            your saved drafts in Creator Studio.
          </p>

          <Link
            href="/creator/upload"
            className="mt-5 inline-flex rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-500"
          >
            Open Creator Studio →
          </Link>
        </div>
      </section>
    </main>
  );
}
