import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'

const PAYSTACK_SECRET = Deno.env.get('PAYSTACK_SECRET_KEY') ?? ''
const PAYSTACK_API = 'https://api.paystack.co'

// Paystack subscription states that will still raise another charge.
const BILLING_STATES = ['active', 'attention']

async function paystack(path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${PAYSTACK_API}${path}`, {
    ...init,
    headers: {
      Authorization:  `Bearer ${PAYSTACK_SECRET}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json.status) {
    console.error(`Paystack ${path} failed ${res.status}: ${json.message ?? ''}`)
    throw Object.assign(
      new Error('We could not stop billing with Paystack. Your subscription is unchanged. Please try again.'),
      { status: 502 },
    )
  }
  return json.data
}

async function disable(code: string, token: string) {
  await paystack('/subscription/disable', {
    method: 'POST',
    body: JSON.stringify({ code, token }),
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const { userId, supabase } = await requireAuth(req)

    const { data: sub, error } = await supabase
      .from('subscriptions')
      .select('id, plan, ends_at, paystack_subscription_code, paystack_customer_code')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw error
    if (!sub) throw Object.assign(new Error('You have no active subscription'), { status: 404 })

    // Stop future charges first. If Paystack refuses, nothing changes locally,
    // so a member is never shown "cancelled" while still being billed.
    const subscriptionCode = sub.paystack_subscription_code as string | null
    const customerCode = sub.paystack_customer_code as string | null
    if (subscriptionCode || customerCode) {
      if (!PAYSTACK_SECRET) {
        throw Object.assign(new Error('Payment service is not configured'), { status: 503 })
      }
      if (subscriptionCode) {
        const remote = await paystack(`/subscription/${encodeURIComponent(subscriptionCode)}`)
        if (BILLING_STATES.includes(remote?.status) && remote?.email_token) {
          await disable(subscriptionCode, remote.email_token)
        }
      } else if (customerCode) {
        // The subscription code was never recorded; find it through the customer.
        const customer = await paystack(`/customer/${encodeURIComponent(customerCode)}`)
        for (const s of (customer?.subscriptions ?? []) as any[]) {
          if (BILLING_STATES.includes(s?.status) && s?.subscription_code && s?.email_token) {
            await disable(s.subscription_code, s.email_token)
          }
        }
      }
    }

    const endsAt = sub.ends_at ? new Date(sub.ends_at as string) : null
    if (endsAt && endsAt.getTime() > Date.now()) {
      // Paid time remains: keep access until the period ends.
      const { error: updateError } = await supabase
        .from('subscriptions')
        .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
        .eq('id', sub.id)
      if (updateError) throw updateError

      return new Response(JSON.stringify({ success: true, access_until: endsAt.toISOString() }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { error: cancelError } = await supabase.rpc('cancel_subscription', { p_user_id: userId })
    if (cancelError) throw cancelError

    return new Response(JSON.stringify({ success: true, access_until: null }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (err: any) {
    const status = err.status ?? (err.message?.includes('Unauthorized') ? 401 : 500)
    return new Response(JSON.stringify({ error: err.message }), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
