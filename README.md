# Hay delivery request

A small Next.js app where a customer requests hay delivery and sees their delivery fee, or why the order does not
qualify yet. Every valid request is saved in Supabase. The public can submit requests; only staff can read them.

## Delivery rules

| Zone | Road miles from the store | Fee | Minimum order |
| --- | --- | --- | --- |
| Zone 1 | 0 up to and including 25.0 | $40 | 10 three-string or 15 two-string bales |
| Zone 2 | over 25.0 up to and including 40.0 | $55 | 25 three-string or 40 two-string bales |
| Custom | over 40.0 | "Call for a custom quote: (352) 528-1255" | none |

- Boundaries are inclusive: exactly 25.0 miles is Zone 1 and exactly 40.0 miles is Zone 2.
- One bale type per request. Only the minimum for the chosen type applies.
- Below the minimum, the customer is told how many more bales they need.
- A ZIP code not in the list gets "call for a quote" with the store number.
- Distances come from a hardcoded list of five sample ZIP codes (32696, 32621, 32669, 34470, 32601), not a map API.

The rules live in `src/lib/delivery-rules.ts` as pure functions with no database or UI code.

## Run it locally

You need Node.js 22 or newer and a free Supabase project.

1. **Install**

   ```bash
   git clone https://github.com/jasper-0918/hay-delivery-request.git
   cd hay-delivery-request
   npm install
   ```

2. **Create a Supabase project** at [supabase.com](https://supabase.com) (the free plan is enough).

3. **Create the table and policies.** In the Supabase dashboard, open the SQL Editor, paste the contents of
   `supabase/migrations/20261202133601_delivery_requests.sql` and run it. The migration grants every privilege
   explicitly, so it does not depend on the project's automatic API grants setting. It was tested on a project with
   automatic grants turned off.

4. **Add your keys.** Copy `.env.example` to `.env.local` and fill in the values from Project Settings > API Keys:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | the project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | the publishable key (`sb_publishable_...`), or the legacy anon key |
   | `SUPABASE_SECRET_KEY` | only needed for `npm run test:rls`, see below |

   `.env.local` is gitignored. The keys are read on the server only and never sent to the browser.

5. **Start it**

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>.

Free Supabase projects pause after a week without activity. If saving fails with the "We couldn't save your request"
message, check that the project is running.

## Staff access

There is no staff page. Staff read requests through Supabase Auth: a signed-in user whose id is in
`public.staff_members` can read `delivery_requests`; everyone else cannot.

To make someone staff, create the user under Authentication > Users, then run in the SQL Editor:

```sql
insert into public.staff_members (user_id)
select id from auth.users where email = 'staff@example.com';
```

They can then sign in with the publishable key and read requests, for example with supabase-js:

```ts
await supabase.auth.signInWithPassword({ email, password });
const { data } = await supabase.from("delivery_requests").select("*").order("created_at", { ascending: false });
```

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Unit tests, no network: zone and minimum rules (all five sample ZIPs, the 25.0 and 40.0 edges, every minimum), customer messages, input validation, and the request handler with a mocked save. |
| `npm run test:rls` | Integration test against your Supabase project, through the API the app uses. Proves who can insert, read, update and delete, and that the database accepts the rows the app builds. |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |

`npm run test:rls` needs `SUPABASE_SECRET_KEY` in `.env.local`. It uses that key only to create two throwaway users
(one staff, one not) and to clean up its own rows and users afterwards. Run it against a test project, not one with
real customer data. The app itself never uses the secret key.

## How the data is protected

- **Row Level Security** is on. Anyone may insert and only staff may select. No visitor or signed-in user, staff
  included, may update or delete. Only the secret key can delete, and only the RLS test uses it.
- **Grants are explicit.** The public roles get INSERT on the customer columns only (not `id` or `created_at`), and
  only `authenticated` gets SELECT, which RLS then limits to staff. The staff check, `private.is_staff()`, sits in a
  schema the API does not expose.
- **Validation runs on the server** in the server action (`src/lib/validation.ts`). The browser only marks fields as
  required.
- **The database repeats the rules** as CHECK constraints, because the publishable key is public and anyone can call
  the Supabase API directly without going through this app.
- **The quote is computed on the server.** A fee or outcome posted with the form is ignored.

## Known limits

- The quote columns (`outcome`, `zone`, `road_miles`, `delivery_fee_cents`) are a snapshot from the server. Someone
  calling the Supabase API directly could insert believable but made-up values. Staff should treat the customer's
  ZIP, bale type and count as the source of truth.
- Phone numbers are checked for US (NANP) structure, not whether the number is in service.
- There is no rate limiting or spam protection, and submitting the same request twice saves two rows.

## Project layout

```text
src/app/actions.ts                   server action: the form posts here
src/app/page.tsx                     the page
src/components/DeliveryForm.tsx      the form and result
src/lib/delivery-rules.ts            zones, fees, minimums (pure)
src/lib/quote-messages.ts            customer-facing wording
src/lib/validation.ts                input validation
src/lib/delivery-request.ts          validate, quote, save, respond
src/lib/supabase/delivery-requests.ts  server-only insert
supabase/migrations/                 table, RLS policies, grants
tests/                               unit tests and the RLS integration test
```
