# CLAUDE.md

Hay delivery request form. Next.js 16 App Router, TypeScript, Supabase. See README.md for setup.

## Commands

- `npm test`: unit tests, offline. Run after every change.
- `npm run test:rls`: RLS integration test against the Supabase project in `.env.local`. Run after any change to
  the migration, grants, policies or the row the app inserts.
- `npm run typecheck`, `npm run lint`, `npm run build`.

## Where things are

- `src/lib/delivery-rules.ts`: zones, fees, minimums. Pure functions, no I/O.
- `src/lib/quote-messages.ts`: customer-facing wording, kept out of the rules.
- `src/lib/validation.ts`: Zod schema, used on the server for every submission.
- `src/lib/delivery-request.ts`: validate, quote, save, respond. Takes the save function as a parameter.
- `src/lib/supabase/delivery-requests.ts`: the only code that talks to Supabase. Server only.
- `supabase/migrations/`: table, constraints, grants, RLS policies.

## Rules that must hold

- Zone boundaries are inclusive: 25.0 is Zone 1, 40.0 is Zone 2. One bale type per request, never combined.
  Change a rule by changing its test first.
- Never turn off RLS or add a broad policy to make something work. Find the missing grant or policy instead.
- The app uses the publishable key only. The secret key is for `tests/rls.integration.test.ts` and must never be
  imported from `src/`.
- No `.select()` after the insert: the public role cannot read rows back, so the insert would fail.
- The quote is computed on the server. Never take a fee, zone or outcome from the form.
- Only show success after the insert succeeded.
- Validation changes go in both `validation.ts` and the migration's CHECK constraints.
- New database changes go in a new migration file. Grant every privilege explicitly: the project has automatic API
  grants turned off.
- Prove RLS with `npm run test:rls`. Checks from the SQL editor or with the secret key bypass RLS and prove nothing.
- No secrets in the repo. `.env.local` is gitignored; `.env.example` holds placeholders only.
