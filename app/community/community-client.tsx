"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { RoleBadge } from "@/components/role-badge";

type Member = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_path: string | null;
  role: string;
  created_at: string;
  avatar_url: string | null;
};

type Message = {
  id: string;
  user_id: string;
  message: string;
  created_at: string;
};

type Tab = "chat" | "readers" | "wall";

export default function CommunityClient({
  currentUserId,
  currentRole,
  members,
}: {
  currentUserId: string;
  currentRole: string;
  members: Member[];
}) {
  const supabase = useMemo(() => createClient(), []);

  const [tab, setTab] = useState<Tab>("chat");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);

  const canModerate = currentRole === "admin";

  const memberById = useMemo(
    () => new Map(members.map((member) => [member.id, member])),
    [members]
  );

  const loadMessages = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from("global_chat_messages")
      .select("id,user_id,message,created_at")
      .order("created_at", { ascending: true })
      .limit(150);

    if (loadError) {
      setError(
        `Database error: ${loadError.message} (Code: ${loadError.code})`
      );
    } else {
      setMessages((data ?? []) as Message[]);
    }

    setLoading(false);
  }, [supabase]);

  // Global Chat and online presence
  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;

    void loadMessages();

    async function setupChannel() {
      const existingChannels = supabase
        .getChannels()
        .filter(
          (item) => item.topic === "realtime:manga-horizon-presence"
        );

      if (existingChannels.length > 0) {
        await Promise.all(
          existingChannels.map((item) => supabase.removeChannel(item))
        );
      }

      if (cancelled) return;

      channel = supabase.channel("manga-horizon-presence", {
        config: {
          presence: { key: currentUserId },
        },
      });

      channel
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "global_chat_messages",
          },
          (payload) => {
            const next = payload.new as Message;

            setMessages((current) =>
              current.some((item) => item.id === next.id)
                ? current
                : [...current, next].slice(-150)
            );
          }
        )
        .on(
          "postgres_changes",
          {
            event: "DELETE",
            schema: "public",
            table: "global_chat_messages",
          },
          (payload) => {
            const old = payload.old as { id?: string };

            if (old.id) {
              setMessages((current) =>
                current.filter((item) => item.id !== old.id)
              );
            }
          }
        )
        .on("presence", { event: "sync" }, () => {
          if (!channel) return;

          const state = channel.presenceState<{ user_id: string }>();
          setOnlineIds(Object.keys(state));
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED" && !cancelled && channel) {
            await channel.track({
              user_id: currentUserId,
              online_at: new Date().toISOString(),
            });
          }
        });
    }

    void setupChannel();

    return () => {
      cancelled = true;

      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [currentUserId, loadMessages, supabase]);

  // Scroll to the newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const message = draft.trim();

    if (!message || sending) return;

    if (message.length > 500) {
      setError("Messages can contain up to 500 characters.");
      return;
    }

    setSending(true);
    setError("");

    const { error: insertError } = await supabase
      .from("global_chat_messages")
      .insert({
        user_id: currentUserId,
        message,
      });

    if (insertError) {
      setError(
        `Message could not be sent: ${insertError.message} (Code: ${insertError.code})`
      );
    } else {
      setDraft("");
    }

    setSending(false);
  }

  async function deleteMessage(id: string) {
    const { error: deleteError } = await supabase
      .from("global_chat_messages")
      .delete()
      .eq("id", id);

    if (deleteError) {
      setError(
        `Delete error: ${deleteError.message} (Code: ${deleteError.code})`
      );
    }
  }

  const readers = members
    .filter((member) => member.role === "reader")
    .sort(
      (a, b) =>
        Number(onlineIds.includes(b.id)) -
          Number(onlineIds.includes(a.id)) ||
        (a.display_name || a.username || "").localeCompare(
          b.display_name || b.username || ""
        )
    );

  const wall = members
    .filter(
      (member) => member.role === "creator" || member.role === "admin"
    )
    .sort(
      (a, b) =>
        (a.role === "admin" ? 0 : 1) -
          (b.role === "admin" ? 0 : 1) ||
        (a.display_name || a.username || "").localeCompare(
          b.display_name || b.username || ""
        )
    );

  function MemberCard({ member }: { member: Member }) {
    const label =
      member.display_name || member.username || "Manga Horizon member";

    const online = onlineIds.includes(member.id);

    return (
      <Link
        href={member.username ? `/profile/${member.username}` : "/community"}
        className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-violet-500/40 hover:bg-white/[0.05]"
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-600 font-bold text-white">
          {member.avatar_url ? (
            <img
              src={member.avatar_url}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            label.slice(0, 1).toUpperCase()
          )}

          <span
            className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#111114] ${
              online ? "bg-emerald-400" : "bg-zinc-600"
            }`}
          />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {label}
          </span>
          <span className="mt-1 block text-xs text-zinc-500">
            @{member.username || "member"}
          </span>
        </span>

        <RoleBadge role={member.role} />
      </Link>
    );
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4">
        {(
          [
            { id: "chat", label: "Global Chat" },
            { id: "readers", label: `Readers (${readers.length})` },
            { id: "wall", label: `Wall of Fame (${wall.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition ${
              tab === item.id
                ? "bg-violet-600 text-white"
                : "border border-white/10 text-zinc-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      {tab === "chat" && (
        <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-[#111114]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-bold">Global Chat</h2>
              <p className="mt-1 text-xs text-zinc-500">
                A shared space for the Manga Horizon community.
              </p>
            </div>

            <span className="text-xs text-emerald-400">
              Live presence · {onlineIds.length} online
            </span>
          </div>

          <div className="h-[min(60vh,560px)] space-y-4 overflow-y-auto p-5">
            {loading ? (
              <p className="text-sm text-zinc-500">
                Loading messages…
              </p>
            ) : messages.length === 0 ? (
              <div className="py-16 text-center">
                <p className="font-semibold">
                  The conversation starts here.
                </p>
                <p className="mt-2 text-sm text-zinc-500">
                  Be the first to say hello.
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const author = memberById.get(message.user_id);
                const name =
                  author?.display_name ||
                  author?.username ||
                  "Former member";

                return (
                  <article
                    key={message.id}
                    className="group flex gap-3"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-700 text-xs font-bold">
                      {author?.avatar_url ? (
                        <img
                          src={author.avatar_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        name.slice(0, 1).toUpperCase()
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">
                          {name}
                        </span>

                        {author && <RoleBadge role={author.role} />}

                        <time className="text-[10px] text-zinc-600">
                          {new Date(message.created_at).toLocaleString()}
                        </time>

                        {canModerate && (
                          <button
                            onClick={() => void deleteMessage(message.id)}
                            className="ml-auto text-xs text-red-400 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
                          >
                            Delete
                          </button>
                        )}
                      </div>

                      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-zinc-300">
                        {message.message}
                      </p>
                    </div>
                  </article>
                );
              })
            )}

            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={sendMessage}
            className="border-t border-white/10 p-4"
          >
            <div className="flex items-end gap-3">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={500}
                rows={2}
                placeholder="Share your thoughts with the community…"
                className="min-h-12 flex-1 resize-y rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm outline-none placeholder:text-zinc-600 focus:border-violet-500"
              />

              <button
                disabled={!draft.trim() || sending}
                className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? "Sending…" : "Send"}
              </button>
            </div>

            <p className="mt-2 text-right text-[10px] text-zinc-600">
              {draft.length}/500
            </p>
          </form>
        </section>
      )}

      {tab === "readers" && (
        <section className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Readers</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Online readers appear first.
              </p>
            </div>

            <span className="text-sm text-emerald-400">
              {readers.filter((item) => onlineIds.includes(item.id)).length}{" "}
              online
            </span>
          </div>

          {readers.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {readers.map((member) => (
                <MemberCard key={member.id} member={member} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 p-8 text-center text-sm text-zinc-500">
              No reader profiles found yet.
            </p>
          )}
        </section>
      )}

      {tab === "wall" && (
        <section className="mt-6">
          <div className="mb-4">
            <h2 className="text-xl font-bold">Wall of Fame</h2>
            <p className="mt-1 text-sm text-zinc-500">
              The creators and administrators who help build Manga Horizon.
            </p>
          </div>

          {wall.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {wall.map((member) => (
                <MemberCard key={member.id} member={member} />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 p-8 text-center text-sm text-zinc-500">
              No creators or administrators found yet.
            </p>
          )}
        </section>
      )}
    </div>
  );
}