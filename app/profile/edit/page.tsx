
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string;
  avatar_path: string | null;
  banner_path: string | null;
};

export default function EditProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [userId, setUserId] = useState("");

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");

  const [avatar, setAvatar] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);

  const [avatarPreview, setAvatarPreview] = useState("");
  const [bannerPreview, setBannerPreview] = useState("");

  useEffect(() => {
    async function loadProfile() {
      const supabase = createClient();

      const { data: { user }, error: authError } =
        await supabase.auth.getUser();

      if (authError || !user) {
        window.location.href = "/login";
        return;
      }

      setUserId(user.id);

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error) {
        setMessage("Could not load your profile.");
        setLoading(false);
        return;
      }

      const profile = data as Profile;

      setUsername(profile.username ?? "");
      setDisplayName(profile.display_name ?? "");
      setBio(profile.bio ?? "");

      if (profile.avatar_path) {
        const { data: image } = await supabase.storage
          .from("profile-images")
          .createSignedUrl(profile.avatar_path, 3600);

        if (image?.signedUrl) setAvatarPreview(image.signedUrl);
      }

      if (profile.banner_path) {
        const { data: image } = await supabase.storage
          .from("profile-images")
          .createSignedUrl(profile.banner_path, 3600);

        if (image?.signedUrl) setBannerPreview(image.signedUrl);
      }

      setLoading(false);
    }

    loadProfile();
  }, []);

  function validateImage(file: File | null) {
    if (!file) return true;

    if (!file.type.startsWith("image/")) {
      setMessage("Please select an image file.");
      return false;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Images must be smaller than 5 MB.");
      return false;
    }

    return true;
  }

  function handleAvatarChange(file: File | null) {
    if (!validateImage(file)) return;

    setAvatar(file);

    if (file) {
      setAvatarPreview(URL.createObjectURL(file));
    }
  }

  function handleBannerChange(file: File | null) {
    if (!validateImage(file)) return;

    setBanner(file);

    if (file) {
      setBannerPreview(URL.createObjectURL(file));
    }
  }

  async function uploadImage(file: File, type: string) {
    const supabase = createClient();

    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${userId}/${type}-${Date.now()}.${extension}`;

    const { error } = await supabase.storage
      .from("profile-images")
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) throw error;

    return filePath;
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    const cleanUsername = username.trim().toLowerCase();

    if (
      cleanUsername &&
      !/^[a-z0-9_]{3,20}$/.test(cleanUsername)
    ) {
      setMessage(
        "Username must be 3–20 characters and contain only letters, numbers or underscores."
      );
      setSaving(false);
      return;
    }

    try {
      const supabase = createClient();

      let avatarPath: string | null = null;
      let bannerPath: string | null = null;

      if (avatar) {
        avatarPath = await uploadImage(avatar, "avatar");
      }

      if (banner) {
        bannerPath = await uploadImage(banner, "banner");
      }

      const updates: {
        username: string | null;
        display_name: string | null;
        bio: string;
        updated_at: string;
        avatar_path?: string;
        banner_path?: string;
      } = {
        username: cleanUsername || null,
        display_name: displayName.trim() || null,
        bio: bio.trim(),
        updated_at: new Date().toISOString(),
      };

      if (avatarPath) updates.avatar_path = avatarPath;
      if (bannerPath) updates.banner_path = bannerPath;

      const { error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", userId);

      if (error) throw error;

      setAvatar(null);
      setBanner(null);
      setMessage("Profile saved successfully!");
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Something went wrong.";

      if (errorMessage.toLowerCase().includes("duplicate")) {
        setMessage("This username is already taken.");
      } else {
        setMessage(errorMessage);
      }
    }

    setSaving(false);
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#09090b] text-white flex items-center justify-center">
        Loading profile...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#09090b] text-white px-6 py-12">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="text-sm text-zinc-400 hover:text-white"
        >
          ← Back to Manga Horizon
        </Link>

        <h1 className="mt-8 text-4xl font-black">
          Edit Profile
        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          Customize your Manga Horizon identity.
        </p>

        <form onSubmit={handleSave} className="mt-10 space-y-8">

          {/* PROFILE BANNER */}
          <section>
            <label className="mb-3 block text-sm font-semibold">
              Profile Banner
            </label>

            <div className="relative flex h-48 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#18181b]">
              {bannerPreview ? (
                <img
                  src={bannerPreview}
                  alt="Profile banner preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-sm text-zinc-500">
                  No banner selected
                </span>
              )}
            </div>

            <input
              type="file"
              accept="image/*"
              onChange={(e) =>
                handleBannerChange(e.target.files?.[0] ?? null)
              }
              className="mt-3 block w-full text-sm text-zinc-400 file:mr-4 file:rounded-lg file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:font-semibold file:text-white"
            />

            <p className="mt-2 text-xs text-zinc-500">
              Recommended: wide image, maximum 5 MB.
            </p>
          </section>

          {/* PROFILE PICTURE */}
          <section>
            <label className="mb-3 block text-sm font-semibold">
              Profile Picture
            </label>

            <div className="flex items-center gap-5">
              <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#18181b]">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile picture preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-zinc-500">
                    No image
                  </span>
                )}
              </div>

              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handleAvatarChange(e.target.files?.[0] ?? null)
                }
                className="block w-full text-sm text-zinc-400 file:mr-4 file:rounded-lg file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:font-semibold file:text-white"
              />
            </div>
          </section>

          {/* USERNAME */}
          <section>
            <label className="mb-2 block text-sm font-semibold">
              Username
            </label>

            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="your_username"
              maxLength={20}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-4 py-3 outline-none focus:border-violet-500"
            />

            <p className="mt-2 text-xs text-zinc-500">
              3–20 characters. Letters, numbers and underscores only.
            </p>
          </section>

          {/* DISPLAY NAME */}
          <section>
            <label className="mb-2 block text-sm font-semibold">
              Display Name
            </label>

            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your public name"
              maxLength={40}
              className="w-full rounded-xl border border-white/10 bg-[#18181b] px-4 py-3 outline-none focus:border-violet-500"
            />
          </section>

          {/* BIO */}
          <section>
            <label className="mb-2 block text-sm font-semibold">
              About Me
            </label>

            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell the community something about yourself..."
              maxLength={300}
              rows={4}
              className="w-full resize-none rounded-xl border border-white/10 bg-[#18181b] px-4 py-3 outline-none focus:border-violet-500"
            />

            <p className="mt-2 text-xs text-zinc-500">
              {bio.length}/300 characters
            </p>
          </section>

          {message && (
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-zinc-300">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-violet-600 py-4 font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            {saving ? "Saving profile..." : "Save Changes"}
          </button>

        </form>
      </div>
    </main>
  );
}
