import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { RoleBadge } from "@/components/role-badge";

type ProfilePageProps = {
  params: Promise<{ username: string }>;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function ProfileLoading() {
  return (
    <main className="min-h-screen bg-[#09090b] px-4 py-10 text-zinc-100">
      <div className="mx-auto max-w-5xl">
        <p className="text-sm text-zinc-400">Loading profile...</p>
      </div>
    </main>
  );
}

async function ProfileContent({ params }: ProfilePageProps) {
  await connection();

  const { username } = await params;
  const supabase = await createClient();

  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "id, username, display_name, bio, avatar_path, banner_path, role, created_at"
    )
    .ilike("username", username)
    .maybeSingle();

  if (error || !profile) {
    notFound();
  }

  let avatarUrl: string | null = null;
  let bannerUrl: string | null = null;

  if (profile.avatar_path) {
    const { data } = await supabase.storage
      .from("profile-images")
      .createSignedUrl(profile.avatar_path, 3600);

    avatarUrl = data?.signedUrl ?? null;
  }

  if (profile.banner_path) {
    const { data } = await supabase.storage
      .from("profile-images")
      .createSignedUrl(profile.banner_path, 3600);

    bannerUrl = data?.signedUrl ?? null;
  }

  // Load published manga belonging to this profile
  const { data: seriesRows, error: seriesError } = await supabase
    .from("manga_series")
    .select(
      "id, title, description, genres, language, series_status, cover_path, created_at"
    )
    .eq("creator_id", profile.id)
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (seriesError) {
    console.error("Profile manga loading error:", seriesError);
  }

  const series = seriesRows ?? [];
  const seriesIds = series.map((item) => item.id);

  let chapters: { id: string; series_id: string }[] = [];

  if (seriesIds.length > 0) {
    const { data: chapterRows, error: chaptersError } = await supabase
      .from("manga_chapters")
      .select("id, series_id")
      .in("series_id", seriesIds)
      .eq("status", "published");

    if (chaptersError) {
      console.error("Profile chapter loading error:", chaptersError);
    } else {
      chapters = chapterRows ?? [];
    }
  }

  const publishedWorks = await Promise.all(
    series.map(async (item) => {
      let coverUrl: string | null = null;

      if (item.cover_path) {
        const { data } = await supabase.storage
          .from("manga-covers")
          .createSignedUrl(item.cover_path, 3600);

        coverUrl = data?.signedUrl ?? null;
      }

      const chapterCount = chapters.filter(
        (chapter) => chapter.series_id === item.id
      ).length;

      return {
        ...item,
        cover_url: coverUrl,
        chapter_count: chapterCount,
      };
    })
  );

  const displayName = profile.display_name || profile.username;

  const joinedDate = new Date(profile.created_at).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });

  const isOwner = currentUser?.id === profile.id;

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <Link
          href="/"
          className="text-sm text-zinc-400 transition hover:text-white"
        >
          ← Back to Home
        </Link>

        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#111113]">
          <div className="relative h-48 bg-gradient-to-r from-violet-950 via-zinc-900 to-indigo-950">
            {bannerUrl && (
              <img
                src={bannerUrl}
                alt="Profile banner"
                className="h-full w-full object-cover"
              />
            )}
          </div>

          <div className="px-6 pb-8">
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#111113] bg-zinc-800 text-3xl font-bold">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    displayName.charAt(0).toUpperCase()
                  )}
                </div>

                <div className="pb-2">
                  <h1 className="text-2xl font-bold">{displayName}</h1>
                  <p className="text-sm text-zinc-400">
                    @{profile.username}
                  </p>
                </div>
              </div>

              {isOwner && (
                <Link
                  href="/profile/edit"
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:bg-white/5"
                >
                  Edit Profile
                </Link>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <RoleBadge role={profile.role} />
              <span className="text-sm text-zinc-500">
                Joined {joinedDate}
              </span>
            </div>

            {profile.bio && (
              <p className="mt-6 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-zinc-300">
                {profile.bio}
              </p>
            )}
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-black">Published Works</h2>
              <p className="mt-2 text-sm text-zinc-500">
                Published manga by {displayName}.
              </p>
            </div>

            <span className="text-sm text-zinc-500">
              {publishedWorks.length}{" "}
              {publishedWorks.length === 1 ? "work" : "works"}
            </span>
          </div>

          {publishedWorks.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-12 text-center">
              <p className="font-semibold text-zinc-300">
                No published manga yet.
              </p>
              <p className="mt-2 text-sm text-zinc-500">
                Published works by this creator will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4">
              {publishedWorks.map((item) => (
                <Link
                  key={item.id}
                  href={`/manga/${slugify(item.title)}`}
                  className="group block"
                >
                  <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10 bg-zinc-900 transition duration-300 group-hover:-translate-y-1 group-hover:border-violet-500/50">
                    {item.cover_url ? (
                      <img
                        src={item.cover_url}
                        alt={`${item.title} cover`}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-gradient-to-br from-violet-950 to-zinc-900 p-4 text-center text-lg font-black">
                        {item.title}
                      </div>
                    )}

                    <span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur">
                      {item.series_status || "Ongoing"}
                    </span>
                  </div>

                  <h3 className="mt-3 text-sm font-bold transition group-hover:text-violet-400">
                    {item.title}
                  </h3>

                  <p className="mt-1 text-xs text-zinc-500">
                    {(item.genres || []).join(" • ") || "Manga"}
                  </p>

                  <p className="mt-2 text-xs font-semibold text-violet-400">
                    {item.chapter_count}{" "}
                    {item.chapter_count === 1 ? "chapter" : "chapters"}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function PublicProfilePage({ params }: ProfilePageProps) {
  return (
    <Suspense fallback={<ProfileLoading />}>
      <ProfileContent params={params} />
    </Suspense>
  );
}