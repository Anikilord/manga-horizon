import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import CreatorUpload from "./creator-upload-client";

export const instant = false;

async function CreatorUploadContent() {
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
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !["creator", "admin"].includes(profile.role)) {
    redirect("/");
  }

  return <CreatorUpload />;
}

export default function CreatorUploadPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#09090b] text-zinc-400">
          Loading Creator Studio...
        </main>
      }
    >
      <CreatorUploadContent />
    </Suspense>
  );
}