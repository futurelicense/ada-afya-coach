// Refunds marketplace charges that cannot be honoured: an item sold out or a
// trainer slot was taken before the payment landed, a partnership request was
// cancelled before its payment landed, or an influencer declined a paid one.

export const REFUND_TABLES: Record<string, string> = {
  meal_order:      'orders',
  trainer_booking: 'bookings',
  partnership:     'influencer_partnerships',
}

export const REFUND_MESSAGES: Record<string, string> = {
  meal_order:      'An item in your order sold out before your payment completed. Your payment is being refunded.',
  trainer_booking: 'That session time was booked before your payment completed. Your payment is being refunded.',
  partnership:     'This partnership request was cancelled before your payment completed. Your payment is being refunded.',
}

/**
 * Asks Paystack for a full refund of one charge and records it on the row.
 * Throws with status 502 if Paystack rejects the refund.
 */
export async function sendRefund(supabase: any, table: string, reference: string): Promise<void> {
  const res = await fetch('https://api.paystack.co/refund', {
    method:  'POST',
    headers: {
      Authorization:  `Bearer ${Deno.env.get('PAYSTACK_SECRET_KEY') ?? ''}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ transaction: reference }),
  })
  const json = await res.json().catch(() => ({}))

  // A repeat request for a charge that was already refunded is a success.
  const alreadyRefunded = /already|fully (reversed|refunded)/i.test(String(json?.message ?? ''))
  if (!(res.ok && json?.status) && !alreadyRefunded) {
    console.error(`Paystack refund failed for ${reference}: ${res.status} ${json?.message ?? ''}`)
    throw Object.assign(
      new Error('Your payment could not be fulfilled and the refund has not gone through yet. Please contact support if it does not arrive.'),
      { status: 502, paystackMessage: String(json?.message ?? `HTTP ${res.status}`) },
    )
  }

  const { error } = await supabase
    .from(table)
    .update({ refunded_at: new Date().toISOString() })
    .eq('paystack_reference', reference)
  if (error) throw error
}

/**
 * Sends the refund when the fulfilment result asks for one.
 * Returns true when this payment ended in a refund (now or on an earlier call).
 * A failure throws, so the webhook is retried; process-refunds also retries it.
 */
export async function refundIfRequired(
  supabase: any,
  kind: string,
  reference: string,
  result: { refund?: boolean; refunded?: boolean } | null | undefined,
): Promise<boolean> {
  if (result?.refunded) return true
  if (!result?.refund) return false

  const table = REFUND_TABLES[kind]
  if (!table) return false

  await sendRefund(supabase, table, reference)
  return true
}
