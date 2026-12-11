/// <reference types="vite/client" />

/**
 * Build-time configuration (see .env.example). Only PUBLIC values belong here:
 * anything prefixed VITE_ is compiled into the browser bundle. Provider API
 * keys and the Supabase service-role key must never be added as VITE_ vars —
 * they live in Supabase function secrets.
 */
interface ImportMetaEnv {
  /** Supabase project URL, e.g. https://abcd.supabase.co */
  readonly VITE_SUPABASE_URL?: string
  /** Supabase anon (public) key — safe in the browser; row-level security enforces access. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Name of the deployed Edge Function that sends digest emails (e.g. send-digest). */
  readonly VITE_EMAIL_DIGEST_FUNCTION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
