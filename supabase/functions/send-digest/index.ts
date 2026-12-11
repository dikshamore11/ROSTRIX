// Supabase Edge Function (Deno): sends a ROSTRIX digest email through Resend.
//
// Secrets — set on the server, never in the frontend:
//   supabase secrets set RESEND_API_KEY=re_xxx
//   supabase secrets set DIGEST_FROM="ROSTRIX <digest@your-domain.com>"
//   supabase secrets set DIGEST_ALLOWED_RECIPIENTS="ops.manager@your-domain.com,lead@your-domain.com"
//
// Deploy:  supabase functions deploy send-digest
// The platform verifies the caller's Supabase JWT (verify_jwt defaults to on),
// and this function only sends to allow-listed recipients, so the endpoint
// can't be used to email arbitrary addresses.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const apiKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('DIGEST_FROM')
  const allowed = (Deno.env.get('DIGEST_ALLOWED_RECIPIENTS') ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  if (!apiKey || !from || allowed.length === 0) return json({ error: 'Email provider secrets are not configured on the server.' }, 503)

  let body: { to?: unknown; subject?: unknown; text?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400)
  }
  const to = typeof body.to === 'string' ? body.to.trim() : ''
  const subject = typeof body.subject === 'string' ? body.subject.trim() : ''
  const text = typeof body.text === 'string' ? body.text : ''
  if (!EMAIL.test(to) || !subject || subject.length > 200 || !text || text.length > 20_000) return json({ error: 'Invalid digest: check recipient, subject and body.' }, 400)
  if (!allowed.includes(to.toLowerCase())) return json({ error: `Recipient ${to} is not on the allow-list (DIGEST_ALLOWED_RECIPIENTS).` }, 403)

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
  })
  const result = await res.json().catch(() => ({}))
  if (!res.ok) return json({ error: result?.message ?? `Provider responded ${res.status}.` }, 502)
  return json({ id: result?.id ?? null })
})
