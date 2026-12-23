"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { RoleBadge } from "@/components/role-badge";

type ProfileSummary = {
  username: string | null;
  display_name: string | null;
  avatar_path: string | null;
  role: "reader" | "creator" | "admin";
};

type ChapterSummary = {
  id: string;
  chapter_number: string;
  title: string | null;
  published_at: string | null;
};

type MangaSeries = {
  id: string;
  title: string;
  description: string;
  genres: string[];
  language: string;
  series_status: string;
  reading_direction: string;
  created_at: string;
  updated_at: string;
  cover_url: string | null;
  chapter_count: number;
  latest_chapter: ChapterSummary | null;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function chapterSlug(chapterNumber: string) {
  const match = chapterNumber.match(/\d+/);
  return match ? `chapter-${Number(match[0])}` : "chapter-1";
}

export default function Home() {
  const [light, setLight] = useState(false);
  const [query, setQuery] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [authLoading, setAuthLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [manga, setManga] = useState<MangaSeries[]>([]);
  const [mangaLoading, setMangaLoading] = useState(true);
  const [mangaError, setMangaError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      setAuthLoading(false);

      if (!session?.user) {
        setProfile(null);
        setAvatarUrl("");
        setProfileMenuOpen(false);
      }
    });

    supabase.auth.getUser().then(({ data, error }) => {
      if (!mounted) return;
      if (!error) setUser(data.user);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProfileSummary() {
      if (!user) {
        setProfile(null);
        setAvatarUrl("");
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("username, display_name, avatar_path, role")
        .eq("id", user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data) {
        setProfile(null);
        setAvatarUrl("");
        return;
      }

      setProfile(data);

      if (data.avatar_path) {
        const { data: signedImage } = await supabase.storage
          .from("profile-images")
          .createSignedUrl(data.avatar_path, 3600);

        if (!cancelled) setAvatarUrl(signedImage?.signedUrl ?? "");
      } else {
        setAvatarUrl("");
      }
    }

    loadProfileSummary();

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    let cancelled = false;

    async function loadManga() {
      if (!user) {
        setManga([]);
        setMangaLoading(false);
        setMangaError("");
        return;
      }

      setMangaLoading(true);
      setMangaError("");

      try {
        const response = await fetch("/api/public/series/list", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load the manga library.");
        }

        if (!cancelled) {
          setManga(Array.isArray(data.series) ? data.series : []);
        }
      } catch (error) {
        if (!cancelled) {
          setManga([]);
          setMangaError(
            error instanceof Error
              ? error.message
              : "Could not load the manga library."
          );
        }
      } finally {
        if (!cancelled) setMangaLoading(false);
      }
    }

    if (!authLoading) loadManga();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  async function handleSignOut() {
    setSigningOut(true);
    setAuthMessage("");

    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    setSigningOut(false);

    if (error) {
      setAuthMessage("Could not sign out. Please try again.");
      return;
    }

    setUser(null);
    setProfile(null);
    setAvatarUrl("");
    setProfileMenuOpen(false);
  }

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) return manga;

    return manga.filter((item) => {
      const searchable = [
        item.title,
        item.description,
        ...(item.genres || []),
        item.language,
        item.series_status,
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(normalizedQuery);
    });
  }, [manga, query]);

  const latestUpdates = useMemo(() => {
    return manga
      .filter((item) => item.latest_chapter)
      .sort((a, b) => {
        const dateA = a.latest_chapter?.published_at
          ? new Date(a.latest_chapter.published_at).getTime()
          : 0;
        const dateB = b.latest_chapter?.published_at
          ? new Date(b.latest_chapter.published_at).getTime()
          : 0;
        return dateB - dateA;
      })
      .slice(0, 5);
  }, [manga]);

  const bg = light
    ? "bg-stone-50 text-zinc-900"
    : "bg-[#09090b] text-zinc-100";
  const muted = light ? "text-zinc-500" : "text-zinc-400";

  const publicName =
    profile?.username ||
    profile?.display_name ||
    user?.email?.split("@")[0] ||
    "My Account";

  return (
    <main className={`min-h-screen ${bg} transition-colors duration-300`}>
      {/* NAVIGATION */}
      <header
        className={`sticky top-0 z-50 border-b ${
          light
            ? "border-zinc-200 bg-white/90"
            : "border-white/10 bg-[#09090b]/90"
        } backdrop-blur-xl`}
      >
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-black tracking-tighter">
            MANGA<span className="text-violet-500">.</span>
            HORIZON
          </Link>

          <div className={`hidden items-center gap-9 text-sm font-medium md:flex ${muted}`}>
            <Link href="/" className="text-violet-500">Home</Link>
            <a href="#browse" className="transition hover:text-violet-500">Browse</a>
            <a href="#latest" className="transition hover:text-violet-500">Latest</a>
            <a href="#about" className="transition hover:text-violet-500">About</a>
            <Link href="/community" className="transition hover:text-violet-500">Community</Link>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLight(!light)}
              className={`rounded-full border px-4 py-2 text-sm transition ${
                light
                  ? "border-zinc-300 hover:bg-zinc-100"
                  : "border-white/15 hover:bg-white/10"
              }`}
            >
              {light ? "☾ Dark" : "☀ Light"}
            </button>

            {authLoading ? (
              <span className="hidden rounded-full border border-white/10 px-5 py-2 text-sm text-zinc-400 sm:block">
                Loading...
              </span>
            ) : user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((open) => !open)}
                  aria-expanded={profileMenuOpen}
                  className={`flex items-center gap-2 rounded-full border px-2 py-1.5 transition ${
                    light
                      ? "border-zinc-300 hover:bg-zinc-100"
                      : "border-white/15 hover:bg-white/10"
                  }`}
                >
                  <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-violet-600 text-xs font-bold text-white">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Profile" className="h-full w-full object-cover" />
                    ) : (
                      publicName.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="max-w-32 truncate px-1 text-sm font-semibold">
                    {publicName}
                  </span>
                  {profile?.role && <span className="hidden sm:inline-flex"><RoleBadge role={profile.role} /></span>}
                  <span className="pr-1 text-xs">▾</span>
                </button>

                {profileMenuOpen && (
                  <div
                    className={`absolute right-0 top-full z-50 mt-3 w-52 overflow-hidden rounded-xl border py-2 shadow-2xl ${
                      light
                        ? "border-zinc-200 bg-white"
                        : "border-white/10 bg-[#18181b]"
                    }`}
                  >
                    <div className="border-b border-white/10 px-4 py-3">
                      <p className="truncate text-sm font-semibold">{publicName}</p>
                      <p className="mt-1 truncate text-xs text-zinc-500">{user.email}</p>
                      {profile?.role && <div className="mt-2"><RoleBadge role={profile.role} /></div>}
                    </div>
                    <Link href="/community" onClick={() => setProfileMenuOpen(false)} className="block px-4 py-3 text-sm transition hover:bg-violet-500/10">Community</Link>
                    {(profile?.role === "creator" || profile?.role === "admin") && (
                      <Link href="/creator/dashboard" onClick={() => setProfileMenuOpen(false)} className="block px-4 py-3 text-sm font-semibold text-violet-400 transition hover:bg-violet-500/10">Dashboard</Link>
                    )}
                    <Link
                      href={profile?.username ? `/profile/${profile.username}` : "/profile/edit"}
                      onClick={() => setProfileMenuOpen(false)}
                      className="block px-4 py-3 text-sm transition hover:bg-violet-500/10"
                    >
                      My Profile
                    </Link>
                    <Link
                      href="/profile/edit"
                      onClick={() => setProfileMenuOpen(false)}
                      className="block px-4 py-3 text-sm transition hover:bg-violet-500/10"
                    >
                      Edit Profile
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="w-full px-4 py-3 text-left text-sm text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                    >
                      {signingOut ? "Signing out..." : "Sign Out"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-full bg-violet-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-violet-500"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className={`hidden rounded-full border px-5 py-2 text-sm font-semibold transition sm:block ${
                    light
                      ? "border-zinc-300 hover:bg-zinc-100"
                      : "border-white/15 hover:bg-white/10"
                  }`}
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </nav>

        {authMessage && (
          <p className="mx-auto max-w-7xl px-6 pb-3 text-right text-xs text-red-400">
            {authMessage}
          </p>
        )}
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-white/5">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-violet-700/20 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-40 left-0 h-96 w-96 rounded-full bg-indigo-700/10 blur-[120px]" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 md:grid-cols-2 md:py-32">
          <div>
            <span className="mb-6 inline-flex rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-violet-400">
              Discover your next world
            </span>
            <h1 className="max-w-xl text-5xl font-black leading-[1.08] tracking-tight md:text-7xl">
              Stories that
              <span className="block text-violet-500">stay with you.</span>
            </h1>
            <p className={`mt-7 max-w-lg text-base leading-8 ${muted}`}>
              Explore extraordinary manga and manhwa worlds. Discover new stories, follow your favourite series and experience every chapter.
            </p>
            <div className="mt-9 flex flex-wrap gap-4">
              <a
                href="#browse"
                className="rounded-full bg-violet-600 px-7 py-3.5 text-sm font-bold text-white transition hover:bg-violet-500"
              >
                Explore Library →
              </a>
              <a
                href="#latest"
                className={`rounded-full border px-7 py-3.5 text-sm font-semibold transition ${
                  light
                    ? "border-zinc-300 hover:bg-zinc-100"
                    : "border-white/15 hover:bg-white/10"
                }`}
              >
                Latest Updates
              </a>
            </div>
            <div className="mt-14 flex gap-10">
              <div>
                <p className="text-2xl font-black">{String(manga.length).padStart(2, "0")}</p>
                <p className={`mt-1 text-xs ${muted}`}>Published series</p>
              </div>
              <div>
                <p className="text-2xl font-black">FREE</p>
                <p className={`mt-1 text-xs ${muted}`}>Read online</p>
              </div>
              <div>
                <p className="text-2xl font-black">∞</p>
                <p className={`mt-1 text-xs ${muted}`}>New worlds</p>
              </div>
            </div>
          </div>

          {/* FEATURED SERIES COVER */}
          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-8 rounded-[2rem] bg-violet-600/25 blur-3xl" />
            <a
              href="/manga/the-pearl-of-wishes"
              className="relative block overflow-hidden rounded-3xl border border-violet-400/25 shadow-[0_25px_100px_rgba(109,40,217,0.22)] transition duration-300 hover:-translate-y-2"
            >
              <Image
                src="/covers/pearl-of-wishes.png"
                alt="The Pearl of Wishes official manga cover"
                width={1000}
                height={1400}
                priority
                className="h-auto w-full object-contain"
              />
            </a>
          </div>
        </div>
      </section>

      {/* LIBRARY */}
      <section id="browse" className="mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-violet-500">
              Find your next obsession
            </p>
            <h2 className="text-3xl font-black tracking-tight md:text-4xl">Explore Library</h2>
            <p className={`mt-3 text-sm ${muted}`}>Discover stories worth reading.</p>
          </div>

          <input
            type="search"
            placeholder="Search manga..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`w-full rounded-xl border px-5 py-3 text-sm outline-none transition focus:border-violet-500 md:w-72 ${
              light
                ? "border-zinc-300 bg-white"
                : "border-white/10 bg-white/5 text-white placeholder:text-zinc-500"
            }`}
          />
        </div>

        {mangaLoading ? (
          <p className={`py-16 text-center text-sm ${muted}`}>Loading manga library...</p>
        ) : mangaError ? (
          <p className="py-16 text-center text-sm text-red-400">{mangaError}</p>
        ) : filtered.length === 0 ? (
          <p className={`py-16 text-center text-sm ${muted}`}>
            {manga.length === 0 ? "No published manga available yet." : "No manga found."}
          </p>
        ) : (
          <div className="mt-10 grid grid-cols-2 gap-5 md:grid-cols-4">
            {filtered.map((item) => {
              const slug = slugify(item.title);

              return (
                <Link
                  key={item.id}
                  href={`/manga/${slug}`}
                  className="group block cursor-pointer text-inherit no-underline"
                >
                  <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10 bg-zinc-900 transition duration-300 group-hover:-translate-y-2">
                    {item.cover_url ? (
                      <Image
                        src={item.cover_url}
                        alt={`${item.title} cover`}
                        fill
                        unoptimized
                        sizes="(max-width: 768px) 50vw, 25vw"
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-gradient-to-br from-violet-950 to-zinc-900 p-4 text-center text-lg font-black text-white">
                        {item.title}
                      </div>
                    )}
                    <span className="absolute left-3 top-3 z-10 rounded bg-black/60 px-2 py-1 text-[9px] font-bold tracking-wider text-white backdrop-blur">
                      {item.series_status || "ONGOING"}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-bold transition group-hover:text-violet-500">
                    {item.title}
                  </h3>
                  <p className={`mt-1 text-xs ${muted}`}>
                    {(item.genres || []).join(" • ") || "Manga"}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-violet-500">
                    {item.chapter_count} {item.chapter_count === 1 ? "chapter" : "chapters"}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* LATEST UPDATES */}
      <section
        id="latest"
        className={`border-y py-20 ${
          light ? "border-zinc-200 bg-white" : "border-white/5 bg-white/[0.02]"
        }`}
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-10">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-violet-500">
              Stay up to date
            </p>
            <h2 className="mt-3 text-3xl font-black md:text-4xl">Latest Updates</h2>
            <p className={`mt-3 text-sm ${muted}`}>
              Follow the latest progress of your favourite stories.
            </p>
          </div>

          {mangaLoading ? (
            <p className={`py-8 text-sm ${muted}`}>Loading latest updates...</p>
          ) : latestUpdates.length === 0 ? (
            <p className={`py-8 text-sm ${muted}`}>No published chapter updates yet.</p>
          ) : (
            <div className="space-y-4">
              {latestUpdates.map((item) => {
                const chapter = item.latest_chapter!;
                const seriesSlug = slugify(item.title);
                const currentChapterSlug = chapterSlug(chapter.chapter_number);

                return (
                  <Link
                    key={item.id}
                    href={`/read/${seriesSlug}/${currentChapterSlug}`}
                    className={`group flex flex-col gap-6 overflow-hidden rounded-2xl border p-5 transition duration-300 hover:border-violet-500/40 sm:flex-row sm:items-center ${
                      light
                        ? "border-zinc-200 bg-stone-50 hover:bg-violet-50/50"
                        : "border-white/10 bg-white/[0.025] hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-zinc-900 sm:w-32 sm:shrink-0">
                      {item.cover_url ? (
                        <Image
                          src={item.cover_url}
                          alt={`${item.title} cover`}
                          fill
                          unoptimized
                          sizes="128px"
                          className="object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center p-3 text-center text-sm font-bold text-white">
                          {item.title}
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <span className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-bold tracking-widest text-emerald-500">
                        NEW CHAPTER
                      </span>
                      <h3 className="mt-4 text-xl font-black transition group-hover:text-violet-500">
                        {item.title}
                      </h3>
                      <p className={`mt-2 text-sm ${muted}`}>
                        {chapter.title || chapter.chapter_number}
                      </p>
                      <p className={`mt-3 text-xs ${muted}`}>
                        {(item.genres || []).join(" • ") || "Manga"}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-center">
                      <span className={`text-xs ${muted}`}>
                        {chapter.published_at
                          ? new Date(chapter.published_at).toLocaleDateString()
                          : "Recently published"}
                      </span>
                      <span className="rounded-full bg-violet-600 px-5 py-2.5 text-xs font-bold text-white transition group-hover:bg-violet-500">
                        Read Chapter →
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* FOOTER */}
      <footer id="about" className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-xl font-black tracking-tight">
              MANGA<span className="text-violet-500">.</span>HORIZON
            </p>
            <p className={`mt-2 text-xs ${muted}`}>
              A world of stories waiting to be discovered.
            </p>
          </div>
          <p className={`text-xs ${muted}`}>© 2026 Manga Horizon. All rights reserved.</p>
        </div>
      </footer>
    </main>
  );
}
