# Manga Horizon community update

## What's included

- `/community` with Global Chat, Readers and Wall of Fame.
- Persistent chat messages stored in `public.global_chat_messages` and delivered live through Supabase Realtime.
- Online presence tracked across the site while a signed-in session is active.
- Readers are sorted with online members first.
- Wall of Fame lists profiles with the `creator` and `admin` roles.
- Shared role badges appear in the homepage account menu, community cards/chat and public profiles.
- Dashboard and Creator Studio are checked on the server; Readers are redirected away from both routes.

## Required Supabase step

1. Open the correct Supabase project.
2. Go to **SQL Editor** and create a new query.
3. Open `supabase/migrations/202612230001_global_community.sql` from this project and paste its full contents.
4. Run it once. The migration is safe to re-run and does not replace existing profile, manga, signup or role-protection policies.
5. Confirm that `public.global_chat_messages` exists and has RLS enabled.

The migration creates three policies: authenticated members can read chat, authenticated members can insert their own messages, and only profiles with `role = 'admin'` can delete messages. It also adds the chat table to `supabase_realtime` for live INSERT/DELETE updates.

## Local update

Keep your existing `.env.local` file in the project root. It is intentionally not included in this archive.

If replacing your project folder, first make a backup of your current folder. Extract this archive, then copy your existing `.env.local` into the extracted `manga-platform` folder. Install dependencies if needed with `npm install`, then run `npm run dev`.

## Quick test

1. Sign in as a Reader. Confirm the Community link opens `/community`, but Dashboard and Creator Studio are not accessible.
2. Send a message in Global Chat. Open the site in a second signed-in browser/session and confirm the message appears live.
3. Visit different pages in both sessions, then open Readers. Online users should appear first.
4. Sign in as a Creator and confirm the role badge and Wall of Fame entry.
5. Sign in as an Admin and delete a test chat message. Confirm it disappears from the other session.

Online status is based on Supabase Realtime Presence, so it reflects active connected sessions rather than a stored last-seen timestamp. It can take a moment for presence to synchronize after opening or closing a tab.
