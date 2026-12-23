import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email_confirmed_at) {
    return NextResponse.json(
      { error: "Please sign in with a confirmed email address." },
      { status: 401 }
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (
    profileError ||
    !profile ||
    !["reader", "creator", "admin"].includes(profile.role)
  ) {
    return NextResponse.json(
      { error: "Your account does not have permission to view manga." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const requestedSlug = searchParams.get("slug") || "";

  if (!requestedSlug) {
    return NextResponse.json(
      { error: "Series slug is required." },
      { status: 400 }
    );
  }

  const { data: seriesRows, error: seriesError } = await supabase
    .from("manga_series")
    .select(
      "id, title, description, genres, language, reading_direction"
    )
    .limit(500);

  if (seriesError) {
    return NextResponse.json(
      { error: seriesError.message },
      { status: 500 }
    );
  }

  const series = (seriesRows || []).find(
    (item) => slugify(item.title) === requestedSlug
  );

  if (!series) {
    return NextResponse.json(
      { error: "Manga series not found." },
      { status: 404 }
    );
  }

  const { data: chapters, error: chaptersError } = await supabase
    .from("manga_chapters")
    .select(
      "id, chapter_number, title, description, status, published_at"
    )
    .eq("series_id", series.id)
    .eq("status", "published")
    .order("created_at", { ascending: true });

  if (chaptersError) {
    return NextResponse.json(
      { error: chaptersError.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    series,
    chapters: chapters || [],
  });
}