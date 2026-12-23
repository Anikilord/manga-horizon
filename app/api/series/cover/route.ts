import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const seriesId = searchParams.get("seriesId");

  if (!seriesId) {
    return NextResponse.json({ error: "Series ID is required." }, { status: 400 });
  }

  const { data: series, error: seriesError } = await supabase
    .from("manga_series")
    .select("cover_path")
    .eq("id", seriesId)
    .eq("creator_id", user.id)
    .single();

  if (seriesError || !series?.cover_path) {
    return NextResponse.json({ error: "Cover not found." }, { status: 404 });
  }

  const { data, error } = await supabase.storage
    .from("manga-covers")
    .createSignedUrl(series.cover_path, 3600);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ url: data.signedUrl });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["creator", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Creator access required." }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const seriesId = formData.get("seriesId");

    if (!(file instanceof File) || typeof seriesId !== "string") {
      return NextResponse.json(
        { error: "Cover file and series ID are required." },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Cover must be 5 MB or smaller." }, { status: 400 });
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Only JPG, PNG and WebP images are allowed." },
        { status: 400 }
      );
    }

    const { data: series, error: seriesError } = await supabase
      .from("manga_series")
      .select("id")
      .eq("id", seriesId)
      .eq("creator_id", user.id)
      .single();

    if (seriesError || !series) {
      return NextResponse.json(
        { error: "Series not found or access denied." },
        { status: 404 }
      );
    }

    const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${seriesId}/cover.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("manga-covers")
      .upload(path, file, { upsert: true, contentType: file.type });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { error: updateError } = await supabase
      .from("manga_series")
      .update({ cover_path: path })
      .eq("id", seriesId)
      .eq("creator_id", user.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from("manga-covers")
      .createSignedUrl(path, 3600);

    if (signedUrlError) {
      return NextResponse.json({ error: signedUrlError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, path, url: signedUrlData.signedUrl });
  } catch {
    return NextResponse.json({ error: "Could not upload cover." }, { status: 400 });
  }
}
