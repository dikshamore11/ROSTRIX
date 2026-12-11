/**
 * Optional Supabase backend.
 *
 * ROSTRIX runs fully in the browser (localStorage). A Supabase project is
 * used only when both public variables are set at build time:
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
 * The anon key is public by design — row-level security policies (see
 * supabase/migrations) decide what each signed-in user can read and write.
 *
 * Secrets are never read here: the email provider key and the service-role
 * key exist only as Supabase function secrets on the server.
 *
 * The SDK is imported lazily, so an unconfigured build ships none of it.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export interface BackendEnv {
  url?: string
  anonKey?: string
  emailFunction?: string
}

const fromBuild = (): BackendEnv => ({
  url: import.meta.env.VITE_SUPABASE_URL?.trim() || undefined,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || undefined,
  emailFunction: import.meta.env.VITE_EMAIL_DIGEST_FUNCTION?.trim() || undefined,
})

let envOverride: BackendEnv | null = null
let clientOverride: SupabaseClient | null = null
let client: Promise<SupabaseClient> | null = null

export const backendEnv = (): BackendEnv => envOverride ?? fromBuild()

export const isSupabaseConfigured = (): boolean => {
  const e = backendEnv()
  return Boolean(e.url && e.anonKey)
}

/** The Supabase client, or null when the backend isn't configured. */
export function getSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured()) return Promise.resolve(null)
  if (clientOverride) return Promise.resolve(clientOverride)
  const { url, anonKey } = backendEnv()
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true } }))
  return client
}

/** Signed-in Supabase user id, or null (not configured / signed out / auth error). */
export async function currentUserId(): Promise<string | null> {
  const sb = await getSupabase()
  if (!sb) return null
  const { data, error } = await sb.auth.getSession()
  if (error) throw error
  return data.session?.user.id ?? null
}

/** Organisation the signed-in user's data belongs to (set by cloudSync). */
let activeOrg: string | null = null
export const setActiveOrganisation = (id: string | null) => {
  activeOrg = id
}
export const activeOrganisationId = () => activeOrg

/** Test hook: simulate a configured backend with a fake client (pass nulls to reset). */
export function configureBackendForTests(env: BackendEnv | null, fake: SupabaseClient | null = null) {
  envOverride = env
  clientOverride = fake
  client = null
}
