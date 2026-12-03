# Deploying the Edge Functions (Groq)

The console 404s (`functions/v1/generate-workout` etc.) mean the functions were never
deployed to project `njwbvbbsbowtfevsocnn`. Run these once, from the repo root.

## 1. Auth + link

```bash
supabase login            # opens browser for an access token
supabase link --project-ref njwbvbbsbowtfevsocnn
```

## 2. Set the server-side secrets

```bash
supabase secrets set GROQ_API_KEY=<your-groq-key>
supabase secrets set HF_API_TOKEN=<your-hf-token>          # scan-food vision fallback only
# Paystack (only if you want payments working too):
# supabase secrets set PAYSTACK_SECRET_KEY=sk_live_or_test_...
# supabase secrets set SITE_URL=https://wecoach.vercel.app
```

`SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are injected automatically — do not set them.

Optional model overrides (defaults shown):

```bash
# supabase secrets set GROQ_MODEL=openai/gpt-oss-120b               # text / tool-calling
# supabase secrets set HF_VISION_MODEL=Qwen/Qwen2.5-VL-72B-Instruct # scan-food vision
# supabase secrets set GROQ_VISION_MODEL=...   # only if your Groq account exposes a vision model
```

This Groq account's model list (`curl https://api.groq.com/openai/v1/models -H "Authorization: Bearer $GROQ_API_KEY"`)
has **no vision model**, so `scan-food` runs entirely through the Hugging Face router
(`router.huggingface.co/v1/chat/completions`) with `Qwen/Qwen2.5-VL-72B-Instruct`.
Text models available: `openai/gpt-oss-120b` (default), `openai/gpt-oss-20b`, `qwen/qwen3.6-27b`, `groq/compound`.

## 3. Deploy

```bash
# AI functions — JWT-verified (frontend sends the user's access token)
supabase functions deploy chat-ada generate-workout generate-meal-plan analyze-progress scan-food

# Payments / misc
supabase functions deploy paystack-initialize paystack-verify paystack-cancel-subscription process-refunds live-token send-push
supabase functions deploy paystack-webhook --no-verify-jwt   # Paystack calls this with no JWT
```

### Scheduled refunds

`process-refunds` sends every refund that is owed but not yet sent (a payment that
could not be fulfilled, or a paid partnership the influencer declined). Admins can run
it from **Admin → Refunds**. To run it unattended, add a job under
**Supabase Dashboard → Integrations → Cron** that POSTs to
`/functions/v1/process-refunds` every 10 minutes with the header
`Authorization: Bearer <service_role key>` and body `{}`.

## 4. Verify

```bash
supabase functions list
curl -i -X OPTIONS https://njwbvbbsbowtfevsocnn.supabase.co/functions/v1/generate-workout
# expect: HTTP/2 200 with access-control-allow-* headers
```

Then trigger a workout/meal generation from the app while logged in.

## Notes

- The `AuthApiError: Invalid Refresh Token` / `LockManager lock` noise in the console is a
  stale browser session on the deployed domain — unrelated to the functions. It clears on
  next sign-in; a hard sign-out + sign-in removes it.
- Groq has no prompt caching, so the old `anthropic-beta: prompt-caching` headers are gone.
  The Nigerian-food knowledge block is now just part of the system prompt each call.
- `scan-food` has no Groq vision model on this account, so it calls the HF router VLM directly
  (`Qwen/Qwen2.5-VL-72B-Instruct`) — needs `HF_API_TOKEN`. Set `GROQ_VISION_MODEL` to switch it
  back to Groq if the account gains a vision model.
