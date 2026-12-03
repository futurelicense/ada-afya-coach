import { fetch as streamingFetch } from 'expo/fetch';
import { FUNCTIONS_URL, supabase } from './supabase';
import type { MealLog, WorkoutSession } from './userDataService';

export class AiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  return {
    Authorization: `Bearer ${data.session?.access_token ?? ''}`,
    'Content-Type': 'application/json',
  };
}

async function callFunction<T>(name: string, body: object): Promise<T> {
  const res = await fetch(`${FUNCTIONS_URL}/${name}`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      message = (await res.json()).error ?? message;
    } catch {
      // keep the generic message
    }
    throw new AiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

export function friendlyAiError(err: unknown): string {
  if (err instanceof AiError && err.status === 429) {
    return "You've reached today's AI limit. Upgrade to Pro for more sessions.";
  }
  return 'Coach Ada could not finish that. Check your connection and try again.';
}

export const ai = {
  generateWorkout(durationMinutes: number) {
    return callFunction<Omit<WorkoutSession, 'id'>>('generate-workout', { durationMinutes });
  },

  generateMealPlan() {
    return callFunction<{ meals: (Omit<MealLog, 'id'> & { quickRecipe?: string })[]; totalCalories?: number }>(
      'generate-meal-plan',
      {},
    );
  },

  /**
   * Streams Coach Ada's reply. `onChunk` receives text as it arrives.
   * Resolves with the full reply.
   */
  async chat(
    params: { message: string; sessionId: string; context: object },
    onChunk: (text: string) => void,
  ): Promise<string> {
    const res = await streamingFetch(`${FUNCTIONS_URL}/chat-ada`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(params),
    });
    if (!res.ok || !res.body) {
      let message = `Request failed (${res.status})`;
      try {
        message = (await res.json()).error ?? message;
      } catch {
        // keep the generic message
      }
      throw new AiError(message, res.status);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      full += text;
      onChunk(text);
    }
    return full;
  },
};
