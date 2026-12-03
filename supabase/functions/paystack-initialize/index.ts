import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'

const PAYSTACK_SECRET = Deno.env.get('PAYSTACK_SECRET_KEY') ?? ''

const PLAN_CODES: Record<string, string> = {
  pro:   Deno.env.get('PAYSTACK_PLAN_CODE_PRO')   ?? '',
  elite: Deno.env.get('PAYSTACK_PLAN_CODE_ELITE')  ?? '',
}

const AMOUNTS_KOBO: Record<string, number> = {
  pro:   250_000,
  elite: 500_000,
}

const MARKETPLACE_KINDS = ['meal_order', 'trainer_booking', 'gym_membership', 'partnership'] as const
type MarketplaceKind = typeof MARKETPLACE_KINDS[number]

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  let pendingRecord: { client: any; kind: MarketplaceKind; id: string; userId: string } | null = null

  try {
    if (!PAYSTACK_SECRET) throw Object.assign(new Error('Payment service is not configured'), { status: 503 })

    const { userId, profile, supabase } = await requireAuth(req)
    const bodyIn = await req.json()
    const { plan, callbackUrl, kind } = bodyIn as {
      plan?: string
      callbackUrl?: string
      kind?: string
    }

    const email = profile.email ?? ''
    if (!email) throw new Error('User email is required for payment')

    const site = Deno.env.get('SITE_URL') ?? 'https://wefit.app'
    const paystackBody: Record<string, unknown> = {
      email,
      currency: 'NGN',
    }

    let marketplaceKind: MarketplaceKind | null = null
    let marketplaceRecordId: string | null = null

    if (plan && ['pro', 'elite'].includes(plan)) {
      paystackBody.amount = AMOUNTS_KOBO[plan]
      paystackBody.callback_url = callbackUrl ?? `${site}/dashboard?payment=success`
      paystackBody.metadata = {
        user_id: userId,
        kind: 'subscription',
        plan,
      }
      if (PLAN_CODES[plan]) paystackBody.plan = PLAN_CODES[plan]
    } else if (kind && (MARKETPLACE_KINDS as readonly string[]).includes(kind)) {
      const prepared = await prepareMarketplace(supabase, userId, kind as MarketplaceKind, bodyIn)
      marketplaceKind = kind as MarketplaceKind
      marketplaceRecordId = prepared.recordId
      pendingRecord = { client: supabase, kind: marketplaceKind, id: prepared.recordId, userId }
      paystackBody.amount = prepared.amountKobo
      paystackBody.callback_url = callbackUrl ?? `${site}/explore?payment=success`
      paystackBody.metadata = {
        user_id: userId,
        kind,
        listing_id: prepared.listingId,
        record_id: prepared.recordId,
      }
    } else {
      throw new Error('Invalid plan or marketplace kind')
    }

    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method:  'POST',
      headers: {
        Authorization:  `Bearer ${PAYSTACK_SECRET}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(paystackBody),
    })

    const data = await res.json()
    if (!res.ok || !data.status) {
      throw Object.assign(new Error(data.message ?? 'Paystack initialization failed'), {
        status: res.status >= 500 ? 502 : 400,
      })
    }

    const reference = data.data.reference as string
    if (marketplaceKind && marketplaceRecordId) {
      await stampReference(supabase, marketplaceKind, marketplaceRecordId, reference, userId)
    }

    return new Response(JSON.stringify({
      authorization_url: data.data.authorization_url,
      access_code:       data.data.access_code,
      reference,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (err: any) {
    if (pendingRecord) await removePendingRecord(pendingRecord)
    const status = err.status ?? (err.message?.includes('Unauthorized') ? 401 : 500)
    return new Response(JSON.stringify({ error: err.message }), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})

async function removePendingRecord({ client, kind, id, userId }: { client: any; kind: MarketplaceKind; id: string; userId: string }) {
  const table = kind === 'meal_order' ? 'orders'
    : kind === 'trainer_booking' ? 'bookings'
    : kind === 'gym_membership' ? 'gym_memberships'
    : 'influencer_partnerships'
  const owner = kind === 'partnership' ? 'brand_user_id' : 'user_id'
  await client.from(table).delete().eq('id', id).eq(owner, userId).eq('status', 'pending').is('paystack_reference', null)
}

// The checkout RPCs raise "<CODE>: member-facing message" when stock or a slot
// is gone. Surface that message as a 409; pass any other error through.
function rpcConflict(error: any, code: string): Error {
  const message = String(error?.message ?? '')
  const prefix = `${code}: `
  if (message.startsWith(prefix)) {
    return Object.assign(new Error(message.slice(prefix.length)), { status: 409 })
  }
  return error
}

async function prepareMarketplace(supabase: any, userId: string, kind: MarketplaceKind, body: any) {
  if (kind === 'meal_order') {
    const { data: vendor, error } = await supabase
      .from('vendors')
      .select('id, delivery_fee_naira, min_order_naira, published, is_open')
      .eq('id', body.listingId)
      .eq('published', true)
      .single()
    if (error || !vendor) throw new Error('Vendor not found')
    if (vendor.is_open === false) throw Object.assign(new Error('This vendor is currently closed'), { status: 409 })

    const requested: Array<{ menu_item_id?: string; qty?: number }> = body.items ?? []
    if (!requested.length) throw new Error('Select at least one meal')
    if (requested.some((item) => !item.menu_item_id)) {
      throw Object.assign(new Error('Every meal must reference a menu item'), { status: 400 })
    }

    // Aggregate duplicate item IDs before validating stock and calculating price.
    const quantities = new Map<string, number>()
    for (const item of requested) {
      const id = item.menu_item_id!
      const qty = Math.floor(Number(item.qty) || 1)
      if (qty < 1 || qty > 100) {
        throw Object.assign(new Error('Meal quantity must be between 1 and 100'), { status: 400 })
      }
      quantities.set(id, (quantities.get(id) ?? 0) + qty)
    }

    const ids = [...quantities.keys()]
    const { data: menu, error: menuError } = await supabase
      .from('vendor_menu_items')
      .select('id, name, price_naira, available, quantity')
      .eq('vendor_id', vendor.id)
      .in('id', ids)
    if (menuError) throw menuError

    // Every item and price comes from the selected vendor's live menu.
    const byId = new Map((menu ?? []).map((m: any) => [m.id, m]))
    const items = ids.map((id) => {
      const m = byId.get(id)
      const qty = quantities.get(id)!
      if (!m) throw new Error('A selected dish is no longer on the menu')
      if (!m.available) throw new Error(`"${m.name}" is currently unavailable`)
      if (m.quantity != null && m.quantity < qty) throw new Error(`Only ${m.quantity} of "${m.name}" left`)
      return { menu_item_id: m.id, name: m.name, price_naira: m.price_naira, qty }
    })

    const subtotal = items.reduce((s, i) => s + i.price_naira * i.qty, 0)
    const delivery = vendor.delivery_fee_naira ?? 0
    const total = subtotal + delivery
    if (vendor.min_order_naira && subtotal < vendor.min_order_naira) {
      throw new Error(`Minimum order is ₦${vendor.min_order_naira}`)
    }
    if (total <= 0 || total > 5_000_000) throw new Error('Invalid amount')
    // The RPC locks the menu rows, counts stock held by other open checkouts,
    // and inserts the pending order in one transaction.
    const { data: orderId, error: ins } = await supabase.rpc('create_meal_order', {
      p_user_id: userId,
      p_vendor_id: vendor.id,
      p_items: items,
      p_subtotal: subtotal,
      p_delivery: delivery,
      p_total: total,
      p_address: typeof body.address === 'string' ? body.address : '',
      p_notes: typeof body.phone === 'string' ? body.phone : '',
    })
    if (ins) throw rpcConflict(ins, 'OUT_OF_STOCK')
    if (!orderId) throw new Error('Could not create the order')
    return { amountKobo: total * 100, listingId: vendor.id, recordId: orderId as string }
  }

  if (kind === 'trainer_booking') {
    const { data: trainer, error } = await supabase.from('public_trainers').select('id, price_per_session_naira').eq('id', body.listingId).single()
    if (error || !trainer) throw new Error('Trainer not found')
    const unit = trainer.price_per_session_naira ?? 5000
    const sessions = body.sessionType === 'package-10' ? 10 : body.sessionType === 'package-5' ? 5 : 1
    const discount = sessions === 10 ? 0.85 : sessions === 5 ? 0.9 : 1
    const amount = Math.round(unit * sessions * discount)
    const scheduled = body.scheduledAt ? new Date(body.scheduledAt) : new Date()
    if (Number.isNaN(scheduled.getTime())) throw new Error('Choose a valid date and time')
    if (scheduled.getTime() < Date.now()) throw new Error('Choose a time in the future')

    // If the trainer has published weekly availability, the requested slot must fall inside it.
    // trainer_availability.weekday/start_min/end_min are Lagos-local wall-clock values
    // (entered via an <input type="time"> in the UI), so the check must run in that
    // timezone rather than the edge function's server timezone (UTC).
    const { data: slots } = await supabase.from('trainer_availability')
      .select('weekday, start_min, end_min').eq('trainer_id', trainer.id)
    if (slots && slots.length) {
      const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(scheduled)
      const get = (type: string) => parts.find(p => p.type === type)!.value
      const weekday = weekdayNames.indexOf(get('weekday'))
      const mins = Number(get('hour')) * 60 + Number(get('minute'))
      const ok = slots.some((s: any) => s.weekday === weekday && mins >= s.start_min && mins < s.end_min)
      if (!ok) throw new Error('That time is outside the trainer’s available hours')
    }

    // The RPC takes a per-trainer lock, refuses a slot that is paid for or held
    // by another member's open checkout, and inserts the pending booking.
    const { data: bookingId, error: ins } = await supabase.rpc('create_trainer_booking', {
      p_user_id: userId,
      p_trainer_id: trainer.id,
      p_session_type: body.inPerson ? 'in-person' : 'online',
      p_scheduled_at: scheduled.toISOString(),
      p_duration: 60 * sessions,
      p_amount: amount,
      p_notes: typeof body.notes === 'string' ? body.notes : '',
    })
    if (ins) throw rpcConflict(ins, 'SLOT_TAKEN')
    if (!bookingId) throw new Error('Could not create the booking')
    return { amountKobo: amount * 100, listingId: trainer.id, recordId: bookingId as string }
  }

  if (kind === 'gym_membership') {
    const { data: gym, error } = await supabase.from('gyms').select('id, membership_plans').eq('id', body.listingId).eq('published', true).single()
    if (error || !gym) throw new Error('Gym not found')
    const plans: Array<{ id: string; name: string; amount_naira: number; months: number }> =
      Array.isArray(gym.membership_plans) && gym.membership_plans.length
        ? gym.membership_plans
        : [
            { id: 'monthly', name: 'Monthly', amount_naira: 25000, months: 1 },
            { id: 'quarterly', name: 'Quarterly', amount_naira: 65000, months: 3 },
            { id: 'yearly', name: 'Yearly', amount_naira: 240000, months: 12 },
          ]
    // Only default to the first plan when the client named none; a named plan
    // that no longer exists must not silently charge for a different one.
    const plan = body.planId ? plans.find(p => p.id === body.planId) : plans[0]
    if (!plan) throw Object.assign(new Error('That membership plan is no longer available'), { status: 400 })
    const amount = Number(plan.amount_naira)
    if (!Number.isInteger(amount) || amount <= 0 || amount > 5_000_000) throw new Error('Invalid plan')
    const { data: row, error: ins } = await supabase.from('gym_memberships').insert({
      user_id: userId,
      gym_id: gym.id,
      plan_id: plan.id,
      plan_name: plan.name,
      amount_naira: amount,
      months: plan.months ?? 1,
      status: 'pending',
    }).select('id').single()
    if (ins) throw ins
    return { amountKobo: amount * 100, listingId: gym.id, recordId: row.id }
  }

  // partnership
  const { data: inf, error } = await supabase.from('influencers').select('id, partnership_rate_naira').eq('id', body.listingId).single()
  if (error || !inf) throw new Error('Influencer not found')
  const amount = inf.partnership_rate_naira ?? 50000
  const { data: row, error: ins } = await supabase.from('influencer_partnerships').insert({
    influencer_id: inf.id,
    brand_user_id: userId,
    amount_naira: amount,
    status: 'pending',
    notes: body.notes ?? '',
  }).select('id').single()
  if (ins) throw ins
  return { amountKobo: amount * 100, listingId: inf.id, recordId: row.id }
}

async function stampReference(supabase: any, kind: MarketplaceKind, recordId: string, reference: string, userId: string) {
  let error: any = null
  if (kind === 'meal_order') {
    ;({ error } = await supabase.from('orders').update({ paystack_reference: reference }).eq('id', recordId).eq('user_id', userId).select('id').single())
  } else if (kind === 'trainer_booking') {
    ;({ error } = await supabase.from('bookings').update({ paystack_reference: reference }).eq('id', recordId).eq('user_id', userId).select('id').single())
  } else if (kind === 'gym_membership') {
    ;({ error } = await supabase.from('gym_memberships').update({ paystack_reference: reference }).eq('id', recordId).eq('user_id', userId).select('id').single())
  } else if (kind === 'partnership') {
    ;({ error } = await supabase.from('influencer_partnerships').update({ paystack_reference: reference }).eq('id', recordId).eq('brand_user_id', userId).select('id').single())
  }
  if (error) throw error
}
