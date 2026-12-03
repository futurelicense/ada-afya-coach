import { supabase } from './supabase'

const FUNCTIONS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

async function authHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession()
  return {
    Authorization:  `Bearer ${session?.access_token ?? ''}`,
    'Content-Type': 'application/json',
  }
}

export interface ActiveSubscription {
  id: string
  plan: 'free' | 'pro' | 'elite'
  status: string
  starts_at: string | null
  ends_at: string | null
  amount_naira: number | null
  cancel_at_period_end?: boolean
}

export interface OwedRefund {
  kind: string
  id: string
  reference: string
  amount_naira: number
  requested_at: string
}

export interface RefundRun {
  owed: OwedRefund[]
  refunded: number
  failed: { reference: string; error: string }[]
}

export const paystackService = {
  /**
   * Admin only. Lists refunds that are owed but not yet sent (`dryRun`), or
   * sends them and returns whatever is still outstanding.
   */
  async processRefunds(dryRun: boolean): Promise<RefundRun> {
    const headers = await authHeaders()

    const res = await fetch(`${FUNCTIONS_URL}/process-refunds`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ dryRun }),
    })

    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Could not process refunds')
    return { owed: data.owed ?? [], refunded: data.refunded ?? 0, failed: data.failed ?? [] }
  },

  /**
   * Initialise a Paystack transaction and redirect the browser to the payment page.
   * Returns to /dashboard?payment=success after the user pays.
   */
  async startCheckout(plan: 'pro' | 'elite'): Promise<void> {
    const headers = await authHeaders()
    const callbackUrl = `${window.location.origin}/dashboard?payment=success&plan=${plan}`

    const res = await fetch(`${FUNCTIONS_URL}/paystack-initialize`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ plan, callbackUrl }),
    })

    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Failed to initialise payment')

    window.location.href = data.authorization_url
  },

  /**
   * Verify a payment after the user returns from Paystack.
   * Returns the confirmed plan on success.
   */
  /**
   * Verify a payment after the user returns from Paystack.
   */
  async verifyPayment(reference: string): Promise<{ plan?: string; kind?: string; refunded?: boolean; message?: string }> {
    const headers = await authHeaders()

    const res = await fetch(`${FUNCTIONS_URL}/paystack-verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reference }),
    })

    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Payment verification failed')
    return data
  },

  /** Return the user's current active subscription, or null. */
  async getActiveSubscription() {
    const { data } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    return data as ActiveSubscription | null
  },

  /**
   * Stop future billing. Access continues until `access_until` when paid time
   * remains; null means the plan ended immediately.
   */
  async cancelSubscription(): Promise<{ access_until: string | null }> {
    const headers = await authHeaders()

    const res = await fetch(`${FUNCTIONS_URL}/paystack-cancel-subscription`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    })

    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Could not cancel your subscription')
    return { access_until: data.access_until ?? null }
  },
}
