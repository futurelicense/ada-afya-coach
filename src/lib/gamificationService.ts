// Supabase-backed gamification system for badges, streaks, and points
import { supabase } from '@/lib/supabase';
import { scoreFromWorkouts } from '@/lib/activityScore';

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  requirement: number;
  category: 'workout' | 'nutrition' | 'streak' | 'social';
  earned: boolean;
  earnedDate?: Date;
}

export interface UserGamification {
  points: number;
  level: number;
  currentStreak: number;
  longestStreak: number;
  badges: Badge[];
  lastActiveDate: string;
}

interface EarnedBadgeEntry {
  id: string;
  earnedAt: string;
}

const BADGE_CATALOG: Omit<Badge, 'earned' | 'earnedDate'>[] = [
  // Workout Badges
  { id: 'first_workout', name: 'First Steps', description: 'Complete your first workout', icon: '🎯', requirement: 1, category: 'workout' },
  { id: 'workout_warrior', name: 'Workout Warrior', description: 'Complete 10 workouts', icon: '💪', requirement: 10, category: 'workout' },
  { id: 'fitness_master', name: 'Fitness Master', description: 'Complete 50 workouts', icon: '🏆', requirement: 50, category: 'workout' },
  { id: 'burn_1000', name: 'Calorie Crusher', description: 'Burn 1000 calories in one day', icon: '🔥', requirement: 1000, category: 'workout' },

  // Nutrition Badges
  { id: 'first_meal', name: 'Nutrition Beginner', description: 'Log your first meal', icon: '🍽️', requirement: 1, category: 'nutrition' },
  { id: 'meal_planner', name: 'Meal Planner', description: 'Complete 7 days of meal logging', icon: '📋', requirement: 7, category: 'nutrition' },
  { id: 'healthy_eater', name: 'Healthy Eater', description: 'Hit your calorie goal 10 times', icon: '🥗', requirement: 10, category: 'nutrition' },

  // Streak Badges
  { id: 'streak_3', name: 'Getting Consistent', description: '3-day workout streak', icon: '🌟', requirement: 3, category: 'streak' },
  { id: 'streak_7', name: 'Week Warrior', description: '7-day workout streak', icon: '⭐', requirement: 7, category: 'streak' },
  { id: 'streak_30', name: 'Unstoppable', description: '30-day workout streak', icon: '🌠', requirement: 30, category: 'streak' },

  // Level Milestones
  { id: 'level_5', name: 'Rising Star', description: 'Reach Level 5', icon: '✨', requirement: 5, category: 'workout' },
  { id: 'level_10', name: 'Elite Athlete', description: 'Reach Level 10', icon: '👑', requirement: 10, category: 'workout' },
];

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

function buildBadges(earned: EarnedBadgeEntry[]): Badge[] {
  const earnedMap = new Map(earned.map(e => [e.id, e.earnedAt]));
  return BADGE_CATALOG.map(b => {
    const earnedAt = earnedMap.get(b.id);
    return earnedAt
      ? { ...b, earned: true, earnedDate: new Date(earnedAt) }
      : { ...b, earned: false };
  });
}

function rowToData(row: any): UserGamification {
  // Older rows may hold a non-array value here; treat anything else as empty.
  const earned: EarnedBadgeEntry[] = Array.isArray(row?.earned_badges)
    ? row.earned_badges.filter((e: any) => e && typeof e.id === 'string')
    : [];
  return {
    points: row?.points ?? 0,
    level: row?.level ?? 1,
    currentStreak: row?.current_streak ?? 0,
    longestStreak: row?.longest_streak ?? 0,
    badges: buildBadges(earned),
    lastActiveDate: row?.last_active ?? new Date().toISOString().split('T')[0],
  };
}

function emptyData(): UserGamification {
  return {
    points: 0,
    level: 1,
    currentStreak: 0,
    longestStreak: 0,
    badges: buildBadges([]),
    lastActiveDate: new Date().toISOString().split('T')[0],
  };
}

function badgeEarned(
  id: string,
  category: Badge['category'],
  requirement: number,
  score: { level: number; longestStreak: number },
  workoutCount: number,
): boolean {
  if (id === 'first_workout' || id === 'workout_warrior' || id === 'fitness_master') {
    return workoutCount >= requirement;
  }
  if (category === 'streak') return score.longestStreak >= requirement;
  if (id === 'level_5' || id === 'level_10') return score.level >= requirement;
  return false;
}

class GamificationService {
  async getData(): Promise<UserGamification> {
    const userId = await currentUserId();
    if (!userId) return emptyData();

    const [{ data }, { data: sessions }] = await Promise.all([
      supabase.from('gamification').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('workout_sessions').select('date').eq('user_id', userId).eq('completed', true),
    ]);

    const dates = (sessions ?? []).map(row => row.date as string);
    const workoutScore = scoreFromWorkouts(dates.length, dates);
    // Challenge rewards are awarded by the server on top of workout points.
    const bonus = Math.max(0, Number(data?.bonus_points) || 0);
    const points = workoutScore.points + bonus;
    const score = { ...workoutScore, points, level: Math.floor(points / 1000) + 1 };
    const base = data ? rowToData(data) : emptyData();
    const reconciled: UserGamification = {
      ...base,
      points: score.points,
      level: score.level,
      currentStreak: score.currentStreak,
      longestStreak: score.longestStreak,
      badges: base.badges.map(badge => {
        const earned = badgeEarned(badge.id, badge.category, badge.requirement, score, dates.length);
        return earned
          ? { ...badge, earned: true, earnedDate: badge.earned ? badge.earnedDate : undefined }
          : { ...badge, earned: false, earnedDate: undefined };
      }),
    };

    // The stored row is maintained by database triggers (migration 027);
    // clients only read it.
    return reconciled;
  }

  getEarnedBadges(data: UserGamification): Badge[] {
    return data.badges.filter(b => b.earned);
  }

  getUnearnedBadges(data: UserGamification): Badge[] {
    return data.badges.filter(b => !b.earned);
  }
}

export const gamificationService = new GamificationService();
