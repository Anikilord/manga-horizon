"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Keeps the signed-in member present on the community channel across the site. */
export function PresenceTracker() {
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    function start(userId: string) {
      if (cancelled || channel) return;
      channel = supabase.channel("manga-horizon-presence", {
        config: { presence: { key: userId } },
      });
      const activeChannel = channel;
      void activeChannel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await activeChannel.track({ user_id: userId, online_at: new Date().toISOString() });
        }
      });
    }

    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) start(user.id);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) {
        if (channel) void supabase.removeChannel(channel);
        channel = null;
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        start(session.user.id);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  return null;
}
