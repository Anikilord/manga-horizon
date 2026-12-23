
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "manga-pages";
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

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

export async function GET(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const chapterId = searchParams.get("chapterId");

  if (!chapterId) {
    return NextResponse.json(
      { error: "Chapter ID is required." },
      { status: 400 }
    );
  }

  const { data: chapter, error: chapterError } = await auth.supabase
    .from("manga_chapters")
    .select("id, series_id, manga_series!inner(creator_id)")
    .eq("id", chapterId)
    .eq("manga_series.creator_id", auth.user!.id)
    .single();

  if (chapterError || !chapter) {
    return NextResponse.json(
      { error: "Chapter not found or access denied." },
      { status: 404 }
    );
  }

  const { data: pages, error } = await auth.supabase
    .from("manga_pages")
    .select("*")
    .eq("chapter_id", chapterId)
    .order("page_number", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const pagesWithUrls = await Promise.all(
    (pages || []).map(async (page) => {
      const { data, error: urlError } = await auth.supabase.storage
        .from(BUCKET)
        .createSignedUrl(page.storage_path, 3600);

      return {
        ...page,
        url: urlError ? null : data.signedUrl,
      };
    })
  );

  return NextResponse.json({ pages: pagesWithUrls });
}

export async function POST(request: Request) {
  const auth = await getAuthorizedCreator();
  if (auth.response) return auth.response;

  try {
    const formData = await request.formData();
    const chapterId = formData.get("chapterId");
    const files = formData.getAll("files").filter(
      (item): item is File => item instanceof File && item.size > 0
    );

    if (typeof chapterId !== "string" || !chapterId) {
      return NextResponse.json(
        { error: "Chapter ID is required." },
        { status: 400 }
      );
    }

    if (!files.length) {
      return NextResponse.json(
        { error: "At least one image is required." },
        { status: 400 }
      );
    }

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: `Unsupported image type: ${file.name}` },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `${file.name} exceeds the 20 MB limit.` },
          { status: 400 }
        );
      }
    }

    const { data: chapter, error: chapterError } = await auth.supabase
      .from("manga_chapters")
      .select("id, series_id, manga_series!inner(creator_id)")
      .eq("id", chapterId)
      .eq("manga_series.creator_id", auth.user!.id)
      .single();

    if (chapterError || !chapter) {
      return NextResponse.json(
        { error: "Chapter not found or access denied." },
        { status: 404 }
      );
    }

    const { data: existingPages, error: pagesError } = await auth.supabase
      .from("manga_pages")
      .select("page_number")
      .eq("chapter_id", chapterId)
      .order("page_number", { ascending: false })
      .limit(1);

    if (pagesError) {
      return NextResponse.json(
        { error: pagesError.message },
        { status: 500 }
      );
    }

    let nextPageNumber = (existingPages?.[0]?.page_number || 0) + 1;
    const uploadedPaths: string[] = [];
    const insertedPages: {
      chapter_id: string;
      page_number: number;
      storage_path: string;
    }[] = [];

    for (const file of files) {
      const extension =
        file.type === "image/png"
          ? "png"
          : file.type === "image/webp"
            ? "webp"
            : file.type === "image/gif"
              ? "gif"
              : "jpg";

      const pageNumber = nextPageNumber++;
      const path =
        `${auth.user!.id}/${chapter.series_id}/${chapterId}/` +
        `page-${String(pageNumber).padStart(4, "0")}.${extension}`;

      const { error: uploadError } = await auth.supabase.storage
        .from(BUCKET)
        .upload(path, file, {
          upsert: false,
          contentType: file.type,
        });

      if (uploadError) {
        if (uploadedPaths.length) {
          await auth.supabase.storage.from(BUCKET).remove(uploadedPaths);
        }

        return NextResponse.json(
          { error: uploadError.message },
          { status: 500 }
        );
      }

      uploadedPaths.push(path);
      insertedPages.push({
        chapter_id: chapterId,
        page_number: pageNumber,
        storage_path: path,
      });
    }

    const { data, error: insertError } = await auth.supabase
      .from("manga_pages")
      .insert(insertedPages)
      .select()
      .order("page_number", { ascending: true });

    if (insertError) {
      await auth.supabase.storage.from(BUCKET).remove(uploadedPaths);

      return NextResponse.json(
        { error: insertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { success: true, pages: data },
      { status: 201 }
    );
  } catch (error) {
    console.error("Page upload error:", error);

    return NextResponse.json(
      { error: "Could not upload chapter pages." },
      { status: 500 }
    );
  }
}
