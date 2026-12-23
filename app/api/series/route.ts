import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function getAuthorizedCreator() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
      user: null,
      response: NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 }
      ),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["creator", "admin"].includes(profile.role)) {
    return {
      supabase,
      user: null,
      response: NextResponse.json(
        { error: "Creator access required." },
        { status: 403 }
      ),
    };
  }

  return { supabase, user, response: null };
}

function cleanSeriesInput(body: Record<string, unknown>) {
  const title = typeof body.title === "string" ? body.title.trim() : "";

  const genres = Array.isArray(body.genres)
    ? body.genres.filter(
        (genre): genre is string => typeof genre === "string"
      )
    : [];

  const seriesStatus =
    body.series_status === "Completed" || body.series_status === "Hiatus"
      ? body.series_status
      : "Ongoing";

  const publicationStatus =
    body.status === "published" ? "published" : "draft";

  return {
    title,
    description:
      typeof body.description === "string" ? body.description.trim() : "",
    genres,
    language:
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim()
        : "English",
    series_status: seriesStatus,
    status: publicationStatus,
    reading_direction: body.reading_direction === "ltr" ? "ltr" : "rtl",
  };
}

export async function GET() {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  const { data, error } = await auth.supabase
    .from("manga_series")
    .select("*")
    .eq("creator_id", auth.user!.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ series: data });
}

export async function POST(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const input = cleanSeriesInput(body);

    if (!input.title) {
      return NextResponse.json(
        { error: "Series title is required." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from("manga_series")
      .insert({
        creator_id: auth.user!.id,
        ...input,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ series: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}

export async function PUT(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const input = cleanSeriesInput(body);

    if (!id) {
      return NextResponse.json(
        { error: "Series ID is required." },
        { status: 400 }
      );
    }

    if (!input.title) {
      return NextResponse.json(
        { error: "Series title is required." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from("manga_series")
      .update({
        ...input,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("creator_id", auth.user!.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ series: data });
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";

    if (!id) {
      return NextResponse.json(
        { error: "Series ID is required." },
        { status: 400 }
      );
    }

    // Confirm ownership and collect the cover path before deleting anything.
    const { data: series, error: seriesLookupError } = await auth.supabase
      .from("manga_series")
      .select("id, cover_path")
      .eq("id", id)
      .eq("creator_id", auth.user!.id)
      .single();

    if (seriesLookupError || !series) {
      return NextResponse.json(
        { error: "Project not found or access denied." },
        { status: 404 }
      );
    }

    const { data: chapters, error: chaptersLookupError } = await auth.supabase
      .from("manga_chapters")
      .select("id")
      .eq("series_id", id);

    if (chaptersLookupError) {
      return NextResponse.json(
        { error: chaptersLookupError.message },
        { status: 500 }
      );
    }

    const chapterIds = (chapters || []).map((chapter) => chapter.id);
    let pageStoragePaths: string[] = [];

    if (chapterIds.length > 0) {
      const { data: pages, error: pagesLookupError } = await auth.supabase
        .from("manga_pages")
        .select("storage_path")
        .in("chapter_id", chapterIds);

      if (pagesLookupError) {
        return NextResponse.json(
          { error: pagesLookupError.message },
          { status: 500 }
        );
      }

      pageStoragePaths = (pages || [])
        .map((page) => page.storage_path)
        .filter((path): path is string => typeof path === "string" && path.length > 0);
    }

    // Delete child records first so the endpoint does not depend on cascade rules.
    if (chapterIds.length > 0) {
      const { error: pagesDeleteError } = await auth.supabase
        .from("manga_pages")
        .delete()
        .in("chapter_id", chapterIds);

      if (pagesDeleteError) {
        return NextResponse.json(
          { error: pagesDeleteError.message },
          { status: 500 }
        );
      }

      const { error: chaptersDeleteError } = await auth.supabase
        .from("manga_chapters")
        .delete()
        .eq("series_id", id);

      if (chaptersDeleteError) {
        return NextResponse.json(
          { error: chaptersDeleteError.message },
          { status: 500 }
        );
      }
    }

    const { error: seriesDeleteError } = await auth.supabase
      .from("manga_series")
      .delete()
      .eq("id", id)
      .eq("creator_id", auth.user!.id);

    if (seriesDeleteError) {
      return NextResponse.json(
        { error: seriesDeleteError.message },
        { status: 500 }
      );
    }

    // Database deletion is complete; clean up files in their respective buckets.
    const storageWarnings: string[] = [];

    if (pageStoragePaths.length > 0) {
      const { error } = await auth.supabase.storage
        .from("manga-pages")
        .remove(pageStoragePaths);
      if (error) storageWarnings.push(error.message);
    }

    if (series.cover_path) {
      const { error } = await auth.supabase.storage
        .from("manga-covers")
        .remove([series.cover_path]);
      if (error) storageWarnings.push(error.message);
    }

    return NextResponse.json({
      success: true,
      storageWarning: storageWarnings.length ? storageWarnings.join("; ") : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}
