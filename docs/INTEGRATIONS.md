# ROSTRIX — backend integrations

ROSTRIX runs entirely in the browser and keeps its data in `localStorage`.
Two features can use an optional **Supabase** backend:

| Feature | Without configuration (current state) | With configuration |
| --- | --- | --- |
| Email digest | Preference is saved. Settings shows **“Email delivery not configured”**. Nothing is sent, and the app never claims it was. | **Send digest now** emails the current summary through the `send-digest` Edge Function. |
| Report history | Kept in this browser. The Reports page shows **“Saved in this browser only”**. | Stored in the `report_history` table for the signed-in user and loaded on every device. Existing browser history is uploaded on the first sync. |

## 1. Supabase project (needed for both features)

1. Create a project at supabase.com.
2. Apply the migration:
   ```sh
   supabase link --project-ref <ref>
   supabase db push        # applies supabase/migrations/*.sql
   ```
3. Copy `.env.example` to `.env.local` and set:
   ```
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon public key>
   ```
4. Rebuild the app with `npm run build`. `VITE_` values are fixed when the app is built.

The anon key is public by design. Access is enforced by row-level security,
not by keeping the key secret. **Never** put the service-role key or a
provider API key in a `VITE_` variable.

## 2. Report history table

`supabase/migrations/20261210120000_report_history.sql` creates
`public.report_history` with these columns: `id`, `report_type`, `title`,
`scope`, `filters` (jsonb with the exact report parameters), `row_count`,
`action` (`generated` / `csv` / `print`), `status`, `created_by` (the auth
user), `creator_name` and `created_at`.

Security:
- Row-level security is enabled and forced.
- The `anon` role has no access.
- Authenticated users can select, insert and delete **only their own rows**
  (`created_by = auth.uid()`).
- There is no update policy, so history is append-only.

### Still required: sign-in

Cloud history is used only when a Supabase user session exists. ROSTRIX does
not have a login screen yet. Until one is added (for example Supabase Auth
email magic link or SSO, which calls `supabase.auth.signInWith…`), the
Reports page shows *“Cloud history is configured but no user is signed in”*
and keeps history in the browser. Everything else (table, policies, sync,
upload of local history) is already in place.

## 3. Email digest

1. Create an account with [Resend](https://resend.com) and verify a sending domain.
2. Set the server-side secrets. These live in Supabase, never in the frontend:
   ```sh
   supabase secrets set RESEND_API_KEY=re_xxx
   supabase secrets set DIGEST_FROM="ROSTRIX <digest@your-domain.com>"
   supabase secrets set DIGEST_ALLOWED_RECIPIENTS="ops.manager@your-domain.com"
   ```
3. Deploy the function, which is `supabase/functions/send-digest/index.ts`:
   ```sh
   supabase functions deploy send-digest
   ```
4. Add `VITE_EMAIL_DIGEST_FUNCTION=send-digest` to `.env.local` and rebuild.

The function:
- requires a Supabase JWT, which the platform verifies
- validates the payload
- sends only to addresses in `DIGEST_ALLOWED_RECIPIENTS`
- returns the provider's message id, or an error that the app shows as-is

To use a different provider, change only the `fetch` call in the function.
The browser code does not change.

### Still required: scheduled sending

The daily or weekly preference is stored, but automatic sending on a schedule
needs a server-side job (for example `pg_cron` calling the function). That
job also needs the workforce data on the server, and today the data lives in
each browser. Until the data is centralised, digests are sent on demand with
**Settings → Notifications → Send digest now**, using the data in the
current browser.
