import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import CommunityClient from "./community-client";
import Link from "next/link";
import { RoleBadge } from "@/components/role-badge";

function CommunityLoading() {
  return (
    <main className="min-h-screen bg-[#09090b] px-6 py-10 text-zinc-100">
      <div className="mx-auto max-w-7xl">
        <p className="text-sm text-zinc-400">Loading community...</p>
      </div>
    </main>
  );
}

async function CommunityContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("profiles")
    .select("role, username, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!me) redirect("/login");

  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_path, role, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error("Could not load community members.");
  }

  const members = await Promise.all(
    (profiles ?? []).map(async (profile) => {
      let avatarUrl: string | null = null;

      if (profile.avatar_path) {
        const { data } = await supabase.storage
          .from("profile-images")
          .createSignedUrl(profile.avatar_path, 3600);

        avatarUrl = data?.signedUrl ?? null;
      }

      return { ...profile, avatar_url: avatarUrl };
    })
  );

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="border-b border-white/10">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link
            href="/"
            className="text-2xl font-black tracking-tighter"
          >
            MANGA<span className="text-violet-500">.</span>HORIZON
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-zinc-400 sm:inline">
              {me.display_name || me.username || user.email}
            </span>

            <RoleBadge role={me.role} />

            {(me.role === "creator" || me.role === "admin") && (
              <Link
                href="/creator/dashboard"
                className="rounded-full border border-violet-500/30 px-4 py-2 text-sm text-violet-300 hover:bg-violet-500/10"
              >
                Dashboard
              </Link>
            )}

            <Link
              href="/"
              className="rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10"
            >
              Home
            </Link>
          </div>
        </nav>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-violet-400">
          Manga Horizon
        </p>

        <h1 className="mt-3 text-4xl font-black">Community</h1>

        <p className="mt-3 text-sm text-zinc-400">
          Talk with readers and creators, discover members and meet the people
          behind the platform.
        </p>

        <CommunityClient
          currentUserId={user.id}
          currentRole={me.role}
          members={members}
        />
      </section>
    </main>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={<CommunityLoading />}>
      <CommunityContent />
    </Suspense>
  );
}