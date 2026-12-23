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

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (
    profileError ||
    !profile ||
    !["creator", "admin"].includes(profile.role)
  ) {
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

export async function GET(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const seriesId = searchParams.get("seriesId");

  if (!seriesId) {
    return NextResponse.json(
      { error: "Series ID is required." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("manga_chapters")
    .select("*")
    .eq("series_id", seriesId)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ chapters: data });
}

export async function POST(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();

    const seriesId =
      typeof body.seriesId === "string" ? body.seriesId : "";

    const chapterNumber =
      typeof body.chapterNumber === "string"
        ? body.chapterNumber.trim()
        : "";

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    if (!seriesId || !chapterNumber) {
      return NextResponse.json(
        { error: "Series and chapter number are required." },
        { status: 400 }
      );
    }

    const { data: series, error: seriesError } = await auth.supabase
      .from("manga_series")
      .select("id")
      .eq("id", seriesId)
      .eq("creator_id", auth.user!.id)
      .single();

    if (seriesError || !series) {
      return NextResponse.json(
        { error: "Series not found or access denied." },
        { status: 404 }
      );
    }

    const { data, error } = await auth.supabase
      .from("manga_chapters")
      .insert({
        series_id: seriesId,
        chapter_number: chapterNumber,
        title,
        description,
        status: "draft",
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ chapter: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();

    const chapterId =
      typeof body.chapterId === "string" ? body.chapterId : "";

    const action =
      typeof body.action === "string" ? body.action : "";

    if (!chapterId || !["publish", "unpublish"].includes(action)) {
      return NextResponse.json(
        { error: "Chapter ID and a valid action are required." },
        { status: 400 }
      );
    }

    // 1. Намираме главата.
    const { data: chapter, error: chapterError } = await auth.supabase
      .from("manga_chapters")
      .select("id, series_id")
      .eq("id", chapterId)
      .single();

    if (chapterError || !chapter) {
      return NextResponse.json(
        { error: chapterError?.message || "Chapter not found." },
        { status: 404 }
      );
    }

    // 2. Проверяваме собствеността върху серията.
    const { data: series, error: seriesError } = await auth.supabase
      .from("manga_series")
      .select("id")
      .eq("id", chapter.series_id)
      .eq("creator_id", auth.user!.id)
      .single();

    if (seriesError || !series) {
      return NextResponse.json(
        { error: "You do not have permission to edit this chapter." },
        { status: 403 }
      );
    }

    // 3. При публикуване проверяваме дали има поне една страница.
    if (action === "publish") {
      const { count, error: pagesError } = await auth.supabase
        .from("manga_pages")
        .select("id", { count: "exact", head: true })
        .eq("chapter_id", chapterId);

      if (pagesError) {
        return NextResponse.json(
          { error: pagesError.message },
          { status: 500 }
        );
      }

      if (!count || count < 1) {
        return NextResponse.json(
          {
            error:
              "You must upload at least one page before publishing.",
          },
          { status: 400 }
        );
      }
    }

    // 4. Променяме статуса.
    const updateData =
      action === "publish"
        ? {
            status: "published",
            published_at: new Date().toISOString(),
          }
        : {
            status: "draft",
            published_at: null,
          };

    const { data, error: updateError } = await auth.supabase
      .from("manga_chapters")
      .update(updateData)
      .eq("id", chapterId)
      .select()
      .single();

    if (updateError || !data) {
      return NextResponse.json(
        {
          error:
            updateError?.message || "The chapter status was not updated.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message:
        action === "publish"
          ? "Chapter published successfully."
          : "Chapter moved back to draft.",
      chapter: data,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}