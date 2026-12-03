import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import {
  type DailyStats,
  type MealLog,
  type UserProfile,
  type WorkoutSession,
  userDataService,
} from './userDataService';

interface AuthValue {
  session: Session | null;
  /** True until the stored session has been read from disk. */
  restoring: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  resetPassword: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setRestoring(false));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      restoring,
      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        return error ? friendlyAuthError(error.message) : null;
      },
      async signUp(name, email, password) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() } },
        });
        if (error) return { error: friendlyAuthError(error.message), needsConfirmation: false };
        return { error: null, needsConfirmation: !data.session };
      },
      async resetPassword(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: 'https://wecoach.vercel.app/reset-password',
        });
        return error ? friendlyAuthError(error.message) : null;
      },
      async signOut() {
        await supabase.auth.signOut();
      },
    }),
    [session, restoring],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match. Try again.';
  if (m.includes('email not confirmed')) return 'Confirm your email first. Check your inbox for the link we sent.';
  if (m.includes('already registered')) return 'An account with this email already exists. Sign in instead.';
  if (m.includes('password')) return message;
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Check your data or Wi-Fi.';
  return message;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// ── Member data ────────────────────────────────────────────

interface MemberValue {
  profile: UserProfile | null;
  todayWorkouts: WorkoutSession[];
  todayMeals: MealLog[];
  todayStats: DailyStats | null;
  streak: number;
  /** True until the first load for the signed-in user finishes. */
  loading: boolean;
  loadFailed: boolean;
  refresh: () => Promise<void>;
  addWater: (litres: number) => Promise<void>;
  toggleMeal: (meal: MealLog) => Promise<void>;
  toggleExercise: (workout: WorkoutSession, exerciseName: string) => Promise<void>;
  finishWorkout: (workout: WorkoutSession) => Promise<void>;
  saveProfile: (updates: Partial<UserProfile>) => Promise<void>;
}

const MemberContext = createContext<MemberValue | null>(null);

export function MemberProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [todayWorkouts, setTodayWorkouts] = useState<WorkoutSession[]>([]);
  const [todayMeals, setTodayMeals] = useState<MealLog[]>([]);
  const [todayStats, setTodayStats] = useState<DailyStats | null>(null);
  const [streak, setStreak] = useState(0);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const refresh = useCallback(async () => {
    const [profileResult, workouts, meals, stats, currentStreak] = await Promise.all([
      userDataService.getProfileResult(),
      userDataService.getTodayWorkouts(),
      userDataService.getTodayMeals(),
      userDataService.getTodayStats(),
      userDataService.getCurrentStreak(),
    ]);
    if (profileResult.ok) {
      setProfile(profileResult.profile);
      setLoadFailed(false);
    } else {
      setLoadFailed(true);
    }
    setTodayWorkouts(workouts);
    setTodayMeals(meals);
    setTodayStats(stats);
    setStreak(currentStreak);
  }, []);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setTodayWorkouts([]);
      setTodayMeals([]);
      setTodayStats(null);
      setStreak(0);
      setLoadedFor(null);
      return;
    }
    let cancelled = false;
    refresh()
      .catch(() => setLoadFailed(true))
      .finally(() => {
        if (!cancelled) setLoadedFor(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, refresh]);

  const value: MemberValue = {
    profile,
    todayWorkouts,
    todayMeals,
    todayStats,
    streak,
    loading: !!userId && loadedFor !== userId,
    loadFailed,
    refresh,
    async addWater(litres) {
      const current = todayStats?.waterIntake ?? 0;
      const next = Math.max(0, Math.round((current + litres) * 100) / 100);
      setTodayStats((s) => (s ? { ...s, waterIntake: next } : s));
      await userDataService.updateTodayStats({ waterIntake: next });
    },
    async toggleMeal(meal) {
      setTodayMeals((list) => list.map((m) => (m.id === meal.id ? { ...m, eaten: !m.eaten } : m)));
      await userDataService.updateMeal(meal.id, { eaten: !meal.eaten });
      await refresh();
    },
    async toggleExercise(workout, exerciseName) {
      const exercises = workout.exercises.map((ex) =>
        ex.name === exerciseName ? { ...ex, completed: !ex.completed } : ex,
      );
      const allDone = exercises.every((ex) => ex.completed);
      await userDataService.updateWorkout(workout.id, {
        exercises,
        completed: allDone,
        caloriesBurned: allDone ? workout.calories : exercises.filter((e) => e.completed).length * 50,
      });
      await refresh();
    },
    async finishWorkout(workout) {
      await userDataService.updateWorkout(workout.id, {
        completed: true,
        caloriesBurned: workout.calories,
        exercises: workout.exercises.map((ex) => ({ ...ex, completed: true })),
      });
      await refresh();
    },
    async saveProfile(updates) {
      const current = profile ?? (await userDataService.getProfile());
      if (!current) return;
      const next = { ...current, ...updates };
      await userDataService.saveProfile(next);
      setProfile(next);
    },
  };

  return <MemberContext.Provider value={value}>{children}</MemberContext.Provider>;
}

export function useMember() {
  const ctx = useContext(MemberContext);
  if (!ctx) throw new Error('useMember must be used inside MemberProvider');
  return ctx;
}
