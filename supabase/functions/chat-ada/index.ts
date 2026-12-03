import { corsHeaders } from '../_shared/cors.ts'
import { requireAuth } from '../_shared/auth.ts'
import { checkAndIncrementUsage } from '../_shared/usage.ts'
import { ADA_SYSTEM_PROMPT } from '../_shared/nigerian-foods.ts'
import { llmStream, type ChatMessage } from '../_shared/llm.ts'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const { userId, profile, supabase } = await requireAuth(req)

    // Validate before consuming quota so a rejected request costs nothing.
    const { message, sessionId, context } = await req.json()
    if (typeof message !== 'string' || !message.trim()) {
      throw Object.assign(new Error('Empty message'), { status: 400 })
    }
    if (message.length > 4000) {
      throw Object.assign(new Error('Message is too long (max 4000 characters)'), { status: 400 })
    }
    await checkAndIncrementUsage(supabase, userId, 'chat')

    // Load the most recent 10 messages from this session, then restore
    // chronological order for the model.
    const { data: recent } = await supabase
      .from('ai_conversations')
      .select('role, content')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false })
      .limit(10)
    const history = (recent ?? []).slice().reverse()

    const userContext = `CURRENT USER CONTEXT:
Name: ${profile.name ?? 'User'}
Age: ${profile.age ?? 'unknown'} | Weight: ${profile.weight ?? '?'}kg | Height: ${profile.height ?? '?'}cm
Fitness level: ${profile.fitness_level ?? 'intermediate'}
Goals: ${(profile.goals ?? []).join(', ') || 'general fitness'}

TODAY'S STATS:
- Calories burned:      ${context?.todayStats?.caloriesBurned ?? 0}
- Workouts completed:   ${context?.todayStats?.workoutsCompleted ?? 0}
- Water intake:         ${context?.todayStats?.waterIntake ?? 0}L
- Current streak:       ${context?.streak ?? 0} days

THIS WEEK:
${(context?.weeklyStats ?? []).map((d: any) => `  ${d.day}: ${d.workouts ?? 0} workout(s), ${d.calories ?? 0} cal burned`).join('\n') || '  No data yet'}`

    const messages: ChatMessage[] = [
      { role: 'system', content: `${ADA_SYSTEM_PROMPT}\n\n${userContext}` },
      ...(history ?? []).map((h: any) => ({ role: h.role as 'user' | 'assistant', content: h.content })),
      { role: 'user', content: message },
    ]

    // Persist the user message only after we have a successful response, to avoid
    // orphaned turns polluting the next request's history.
    const readable = llmStream(
      { messages, maxTokens: 1024 },
      async (full) => {
        await supabase.from('ai_conversations').insert([
          { user_id: userId, session_id: sessionId, role: 'user',      content: message },
          { user_id: userId, session_id: sessionId, role: 'assistant', content: full },
        ])
      },
    )

    return new Response(readable, {
      headers: {
        ...corsHeaders,
        'Content-Type':           'text/plain; charset=utf-8',
        'Transfer-Encoding':      'chunked',
        'X-Content-Type-Options': 'nosniff',
      },
    })

  } catch (err: any) {
    const status = err.status ?? (err.message?.includes('Unauthorized') ? 401 : 500)
    return new Response(JSON.stringify({ error: err.message }), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
