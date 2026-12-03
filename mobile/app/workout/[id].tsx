import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMember } from '../../src/lib/session';
import { Button, Ring, success, tap } from '../../src/ui/kit';
import { color, radius, space, type } from '../../src/theme';

const REST_SECONDS = 45;

type Phase = 'ready' | 'work' | 'rest' | 'done';

export default function WorkoutPlayer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { todayWorkouts, toggleExercise, finishWorkout } = useMember();
  const workout = useMemo(() => todayWorkouts.find((w) => w.id === id), [todayWorkouts, id]);

  const firstOpen = workout ? Math.max(0, workout.exercises.findIndex((e) => !e.completed)) : 0;
  const [index, setIndex] = useState(firstOpen);
  const [set, setSet] = useState(1);
  const [phase, setPhase] = useState<Phase>(workout?.completed ? 'done' : 'ready');
  const [rest, setRest] = useState(REST_SECONDS);
  const [voice, setVoice] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const saving = useRef(false);

  const exercise = workout?.exercises[index];
  const total = workout?.exercises.length ?? 0;

  const say = (text: string) => {
    if (voice) Speech.speak(text, { rate: 1.0 });
  };

  // Workout clock.
  useEffect(() => {
    if (phase !== 'work' && phase !== 'rest') return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // Rest countdown.
  useEffect(() => {
    if (phase !== 'rest') return;
    if (rest <= 0) {
      setPhase('work');
      say(`Go. ${exercise?.name}, set ${set}.`);
      return;
    }
    if (rest === 10) say('Ten seconds.');
    const t = setTimeout(() => setRest((r) => r - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, rest]);

  useEffect(() => () => void Speech.stop(), []);

  const close = () => {
    if (phase === 'work' || phase === 'rest') {
      Alert.alert('Leave workout?', 'Exercises you finished are saved.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: () => router.back() },
      ]);
    } else {
      router.back();
    }
    return true;
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', close);
    return () => sub.remove();
  });

  if (!workout || !exercise) {
    return (
      <View style={[styles.fill, { alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.lg }]}>
        <Text style={[type.h2, { color: '#fff' }]}>Workout not found</Text>
        <Button label="Back" variant="light" onPress={() => router.back()} />
      </View>
    );
  }

  const start = () => {
    tap();
    setPhase('work');
    say(`Let's go. ${exercise.name}. ${exercise.sets} sets of ${exercise.reps}.`);
  };

  const completeSet = async () => {
    tap();
    if (set < exercise.sets) {
      setSet(set + 1);
      setRest(REST_SECONDS);
      setPhase('rest');
      say(`Nice. Rest for ${REST_SECONDS} seconds.`);
      return;
    }
    // Exercise finished: save it.
    if (saving.current) return;
    saving.current = true;
    if (!exercise.completed) await toggleExercise(workout, exercise.name).catch(() => {});
    saving.current = false;
    success();
    const nextIndex = workout.exercises.findIndex((e, i) => i > index && !e.completed);
    if (nextIndex === -1) {
      await finishWorkout(workout).catch(() => {});
      setPhase('done');
      say('Workout complete. Amazing work!');
      return;
    }
    const next = workout.exercises[nextIndex];
    setIndex(nextIndex);
    setSet(1);
    setRest(REST_SECONDS);
    setPhase('rest');
    say(`Exercise done. Up next, ${next.name}. Rest first.`);
  };

  const mins = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  const completed = workout.exercises.filter((e) => e.completed).length;

  return (
    <LinearGradient colors={['#063d2b', '#0b5c40', '#0f6e4d']} style={[styles.fill, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xl }]}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close workout" onPress={close} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[type.caption, { color: 'rgba(255,255,255,0.7)' }]}>{workout.name.toUpperCase()}</Text>
          <Text style={[type.bodyStrong, { color: '#fff' }]}>{phase === 'done' ? 'Complete' : mins}</Text>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: voice }}
          accessibilityLabel="Voice coaching"
          onPress={() => {
            tap();
            if (voice) void Speech.stop();
            setVoice(!voice);
          }}
          style={styles.iconBtn}
          hitSlop={8}
        >
          <Ionicons name={voice ? 'volume-high' : 'volume-mute'} size={22} color="#fff" />
        </Pressable>
      </View>

      {/* Exercise progress pills */}
      <View style={styles.pills}>
        {workout.exercises.map((e, i) => (
          <View key={`${e.name}-${i}`} style={[styles.pill, (e.completed || i < index) && styles.pillDone, i === index && phase !== 'done' && styles.pillNow]} />
        ))}
      </View>

      <View style={styles.center}>
        {phase === 'done' ? (
          <>
            <Text style={{ fontSize: 72 }}>🏆</Text>
            <Text style={[type.title, { color: '#fff', textAlign: 'center' }]}>Workout complete!</Text>
            <Text style={[type.body, { color: 'rgba(255,255,255,0.8)', textAlign: 'center' }]}>
              {completed || total} exercises · {workout.calories} kcal burned{elapsed ? ` · ${mins}` : ''}
            </Text>
          </>
        ) : phase === 'rest' ? (
          <>
            <Text style={[type.caption, { color: '#7fe0b8' }]}>REST</Text>
            <Ring size={220} stroke={14} progress={rest / REST_SECONDS} tint="#7fe0b8" track="rgba(255,255,255,0.12)">
              <Text style={{ fontSize: 64, fontWeight: '800', color: '#fff' }}>{rest}</Text>
            </Ring>
            <Text style={[type.body, { color: 'rgba(255,255,255,0.85)', textAlign: 'center' }]}>
              Next: {exercise.name} · set {set} of {exercise.sets}
            </Text>
          </>
        ) : (
          <>
            <Text style={[type.caption, { color: '#7fe0b8' }]}>
              EXERCISE {index + 1} OF {total}
            </Text>
            <Text style={[type.hero, { color: '#fff', textAlign: 'center' }]}>{exercise.name}</Text>
            {!!exercise.muscles && <Text style={[type.body, { color: 'rgba(255,255,255,0.75)', textAlign: 'center' }]}>{exercise.muscles}</Text>}
            <View style={styles.stats}>
              <Stat value={`${set}/${exercise.sets}`} label="SET" />
              <View style={styles.divider} />
              <Stat value={`${exercise.reps}`} label={exercise.reps >= 30 ? 'SECS / REPS' : 'REPS'} />
            </View>
          </>
        )}
      </View>

      <View style={{ paddingHorizontal: space.xl, gap: space.md }}>
        {phase === 'ready' && <Button label="Start workout" icon="play" onPress={start} variant="white" />}
        {phase === 'work' && <Button label={set < exercise.sets ? 'Set done' : 'Exercise done'} icon="checkmark" onPress={() => void completeSet()} variant="white" />}
        {phase === 'rest' && (
          <Button
            label="Skip rest"
            icon="play-skip-forward"
            variant="light"
            onPress={() => {
              tap();
              setRest(0);
            }}
          />
        )}
        {phase === 'done' && <Button label="Back to today" icon="home" onPress={() => router.back()} variant="white" />}
      </View>
    </LinearGradient>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', minWidth: 90 }}>
      <Text style={{ fontSize: 40, fontWeight: '800', color: '#fff' }}>{value}</Text>
      <Text style={[type.caption, { color: 'rgba(255,255,255,0.65)' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#063d2b' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', gap: 4, paddingHorizontal: space.xl, marginTop: space.lg },
  pill: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)' },
  pillDone: { backgroundColor: '#7fe0b8' },
  pillNow: { backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  stats: { flexDirection: 'row', alignItems: 'center', gap: space.xl, marginTop: space.lg, paddingVertical: space.lg, paddingHorizontal: space.xxl, borderRadius: radius.xl, backgroundColor: 'rgba(255,255,255,0.08)' },
  divider: { width: 1, height: 48, backgroundColor: 'rgba(255,255,255,0.2)' },
});
