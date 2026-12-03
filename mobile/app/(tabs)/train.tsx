import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMember } from '../../src/lib/session';
import { ai, friendlyAiError } from '../../src/lib/ai';
import { userDataService, type WorkoutSession } from '../../src/lib/userDataService';
import { Bar, Button, Card, Chip, Empty, IconBadge, Section, success, tap } from '../../src/ui/kit';
import { openWeb, Screen } from '../../src/ui/Screen';
import { color, space, type } from '../../src/theme';

const DURATIONS = [20, 30, 45, 60];

const STARTERS = [
  { name: 'Push-ups', sets: 3, reps: 12, muscles: 'Chest, triceps, shoulders', icon: '💪' },
  { name: 'Bodyweight squats', sets: 4, reps: 15, muscles: 'Quads, glutes, hamstrings', icon: '🦵' },
  { name: 'Plank hold', sets: 3, reps: 45, muscles: 'Core, shoulders', icon: '🧱' },
  { name: 'Mountain climbers', sets: 3, reps: 20, muscles: 'Full body, cardio', icon: '⛰️' },
  { name: 'Glute bridges', sets: 3, reps: 15, muscles: 'Glutes, lower back', icon: '🍑' },
  { name: 'Jumping jacks', sets: 3, reps: 30, muscles: 'Full body, cardio', icon: '⭐' },
];

const today = () => new Date().toISOString().split('T')[0];

export default function Train() {
  const { profile, todayWorkouts, refresh } = useMember();
  const level = profile?.fitnessLevel ?? 'intermediate';
  const [duration, setDuration] = useState(level === 'beginner' ? 30 : level === 'advanced' ? 60 : 45);
  const [generating, setGenerating] = useState(false);
  const [history, setHistory] = useState<WorkoutSession[]>([]);

  const loadHistory = useCallback(async () => {
    const all = await userDataService.getWorkouts();
    setHistory(all.filter((w) => w.completed && w.date !== today()).slice(0, 6));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory]),
  );

  const generate = async () => {
    setGenerating(true);
    try {
      const workout = await ai.generateWorkout(duration);
      await userDataService.addWorkout(workout);
      await refresh();
      success();
    } catch (err) {
      Alert.alert('Couldn’t build a workout', friendlyAiError(err));
    } finally {
      setGenerating(false);
    }
  };

  const addStarter = async (move: (typeof STARTERS)[number]) => {
    tap();
    await userDataService.addWorkout({
      date: today(),
      name: move.name,
      duration: 15,
      difficulty: level,
      calories: 80,
      caloriesBurned: 0,
      completed: false,
      exercises: [{ name: move.name, sets: move.sets, reps: move.reps, muscles: move.muscles, completed: false }],
    });
    await refresh();
    success();
  };

  return (
    <Screen title="Train" subtitle="Move today" onRefresh={async () => Promise.all([refresh(), loadHistory()])}>
      <Card style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <IconBadge name="sparkles" tint={color.brand} bg={color.brandSoft} />
          <View style={{ flex: 1 }}>
            <Text style={[type.h3, { color: color.ink }]}>Build a workout with Ada</Text>
            <Text style={[type.small, { color: color.inkMute }]}>Personalised to your {level} level and goal</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {DURATIONS.map((d) => (
            <Chip key={d} label={`${d} min`} selected={duration === d} onPress={() => setDuration(d)} />
          ))}
        </View>
        <Button label={generating ? 'Ada is planning…' : 'Generate workout'} icon="flash" loading={generating} onPress={generate} />
      </Card>

      <Section title="Today’s plan">
        {todayWorkouts.length === 0 ? (
          <Empty icon="barbell-outline" title="Nothing planned yet" body="Generate a workout above or add a quick move below." />
        ) : (
          todayWorkouts.map((w) => {
            const done = w.exercises.filter((e) => e.completed).length;
            const total = Math.max(1, w.exercises.length);
            return (
              <Card key={w.id} onPress={() => router.push(`/workout/${w.id}`)} style={{ gap: space.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[type.h3, { color: color.ink }]}>{w.name}</Text>
                    <Text style={[type.small, { color: color.inkMute, textTransform: 'capitalize' }]}>
                      {w.duration} min · {w.difficulty} · {w.calories} kcal
                    </Text>
                  </View>
                  {w.completed ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name="checkmark-circle" size={22} color={color.brand} />
                      <Text style={{ color: color.brand, fontWeight: '700' }}>Done</Text>
                    </View>
                  ) : (
                    <Button label={done ? 'Resume' : 'Start'} icon="play" compact onPress={() => router.push(`/workout/${w.id}`)} />
                  )}
                </View>
                <Bar progress={done / total} tint={w.completed ? color.brand : color.sun} />
                <Text style={[type.small, { color: color.inkMute }]}>
                  {done} of {w.exercises.length} exercises
                </Text>
              </Card>
            );
          })
        )}
      </Section>

      <Section title="Quick moves">
        <Card style={{ padding: 0 }}>
          {STARTERS.map((m, i) => (
            <View
              key={m.name}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                padding: space.lg,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: color.border,
              }}
            >
              <Text style={{ fontSize: 24 }}>{m.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyStrong, { color: color.ink }]}>{m.name}</Text>
                <Text style={[type.small, { color: color.inkMute }]}>
                  {m.sets} × {m.reps} · {m.muscles}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add ${m.name} to today`}
                hitSlop={8}
                onPress={() => void addStarter(m)}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color.brandSoft, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="add" size={22} color={color.brand} />
              </Pressable>
            </View>
          ))}
        </Card>
      </Section>

      <Section title="More ways to train">
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Card style={{ flex: 1, gap: space.sm }} onPress={() => openWeb('/workouts', 'Live classes')}>
            <IconBadge name="radio" tint={color.coral} bg={color.coralSoft} />
            <Text style={[type.bodyStrong, { color: color.ink }]}>Live classes</Text>
            <Text style={[type.small, { color: color.inkMute }]}>Train with coaches in real time</Text>
          </Card>
          <Card style={{ flex: 1, gap: space.sm }} onPress={() => openWeb('/explore?type=trainers', 'Trainers')}>
            <IconBadge name="person" tint={color.violet} bg={color.violetSoft} />
            <Text style={[type.bodyStrong, { color: color.ink }]}>Book a trainer</Text>
            <Text style={[type.small, { color: color.inkMute }]}>1-on-1 sessions near you</Text>
          </Card>
        </View>
      </Section>

      {history.length > 0 && (
        <Section title="Recently completed" action="Progress" onAction={() => openWeb('/analytics', 'Progress')}>
          <Card style={{ gap: space.md }}>
            {history.map((w) => (
              <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Ionicons name="checkmark-circle" size={20} color={color.brand} />
                <Text style={[type.body, { color: color.ink, flex: 1 }]} numberOfLines={1}>{w.name}</Text>
                <Text style={[type.small, { color: color.inkMute }]}>
                  {new Date(`${w.date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </Text>
              </View>
            ))}
          </Card>
        </Section>
      )}
    </Screen>
  );
}
