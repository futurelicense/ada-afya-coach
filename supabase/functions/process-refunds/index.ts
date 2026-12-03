// Sends every refund that is owed but not yet recorded as sent.
//
// Callers: an admin from the dashboard (user JWT), or a scheduler using the
// service-role key as the bearer token. Body: { "dryRun": true } only lists
// what is owed.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'
import { sendRefund } from '../_shared/refund.ts'

const SOURCES = [
  { kind: 'meal_order',      table: 'orders',                  amount: 'total_naira' },
  { kind: 'trainer_booking', table: 'bookings',                amount: 'amount_naira' },
  { kind: 'partnership',     table: 'influencer_partnerships', amount: 'amount_naira' },
]

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')

    let supabase: any
    if (serviceKey && bearer === serviceKey) {
      supabase = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, { auth: { persistSession: false } })
    } else {
      const ctx = await requireAuth(req)
      if (ctx.profile.role !== 'admin') {
        throw Object.assign(new Error('Administrators only'), { status: 403 })
      }
      supabase = ctx.supabase
    }

    const body = await req.json().catch(() => ({}))
    const dryRun = body?.dryRun === true

    const owed: Array<{ kind: string; table: string; id: string; reference: string; amount_naira: number; requested_at: string }> = []
    for (const source of SOURCES) {
      const { data, error } = await supabase
        .from(source.table)
        .select(`id, paystack_reference, refund_requested_at, ${source.amount}`)
        .not('refund_requested_at', 'is', null)
        .is('refunded_at', null)
        .not('paystack_reference', 'is', null)
        .order('refund_requested_at', { ascending: true })
        .limit(200)
      if (error) throw error
      for (const row of data ?? []) {
        owed.push({
          kind: source.kind,
          table: source.table,
          id: row.id,
          reference: row.paystack_reference,
          amount_naira: Number(row[source.amount]) || 0,
          requested_at: row.refund_requested_at,
        })
      }
    }

    if (dryRun) return json({ owed, refunded: 0, failed: [] })

    if (owed.length && !Deno.env.get('PAYSTACK_SECRET_KEY')) {
      throw Object.assign(new Error('Payment service is not configured'), { status: 503 })
    }

    let refunded = 0
    const failed: Array<{ reference: string; error: string }> = []
    for (const item of owed) {
      try {
        await sendRefund(supabase, item.table, item.reference)
        refunded++
      } catch (err: any) {
        failed.push({ reference: item.reference, error: err.paystackMessage ?? err.message ?? 'Refund failed' })
      }
    }

    const failedRefs = new Set(failed.map(f => f.reference))
    return json({ owed: owed.filter(o => failedRefs.has(o.reference)), refunded, failed })

  } catch (err: any) {
    const status = err.status ?? (err.message?.includes('Unauthorized') ? 401 : 500)
    return json({ error: err.message }, status)
  }
})
