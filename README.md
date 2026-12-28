# Loomway

Live quiz MVP: React + Vite + Supabase. All game logic is in PostgreSQL functions. UI is in Indonesian.

## Run locally (needs Docker)

    npm install
    npx supabase start        # applies supabase/migrations
    cp .env.example .env.local   # paste the URL and anon key printed above
    npm run dev

Teacher: `/`. Players: `/join`. Both work in the same browser.

## Deploy

1. Create a Supabase project, then `npx supabase link` and `npx supabase db push`.
2. In the Supabase dashboard:
   - Authentication: enable anonymous sign-ins; raise the anonymous limit to about 300 per hour.
   - Set up your own SMTP (the built-in email allows about 2 per hour), and/or enable Google login.
   - Set Site URL and redirect URLs to your Vercel address.
   - Realtime settings: turn off public access so only private channels work.
3. Import the repo in Vercel (framework: Vite) and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

Vercel Hobby is for non-commercial use only; paid classes need Pro.

## Tests

    npm test                  # unit tests + database tests (in-memory Postgres, no Docker needed)
    npx playwright install chromium
    npm run e2e               # needs a running Supabase and .env.local, email confirmation off

## Maintenance

Remove anonymous users older than 30 days (SQL editor): `select public.cleanup_anonymous_users();`

## Differences from the design document

- Join and answer signals use a host-only channel `session:{id}:host`, so one answer does not make every player refetch.
- UI components are small hand-written ones in the shadcn style, not installed from shadcn/ui.

## Not done yet

- Not deployed, and not run against a real Supabase project.
- Realtime channels are untested live. A 10-second poll keeps screens updating if they fail.
- Load test with 30-100 players, and a test on real phones.
- Turnstile/CAPTCHA (add before opening to the public).
- Password reset.
