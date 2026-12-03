import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useMember } from '../../src/lib/session';
import { nutritionTargetsFor } from '../../src/lib/nutritionTargets';
import { Card, IconBadge, type IconName, Ring, Section, tap } from '../../src/ui/kit';
import { openWeb, Screen } from '../../src/ui/Screen';
import { color, radius, shadow, space, type } from '../../src/theme';

const WATER_GOAL = 2.5;

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const DISCOVER: { title: string; sub: string; path: string; icon: IconName; tint: string; bg: string }[] = [
  { title: 'Trainers', sub: 'Book a session', path: '/explore?type=trainers', icon: 'barbell', tint: color.violet, bg: color.violetSoft },
  { title: 'Gyms', sub: 'Near you', path: '/explore?type=gyms', icon: 'business', tint: color.water, bg: color.waterSoft },
  { title: 'Healthy meals', sub: 'Order in', path: '/explore?type=stores', icon: 'fast-food', tint: color.sun, bg: color.sunSoft },
  { title: 'Journeys', sub: 'Guided programs', path: '/journey', icon: 'trail-sign', tint: color.brand, bg: color.brandSoft },
];

export default function Today() {
  const { profile, todayStats, todayMeals, todayWorkouts, streak, refresh, addWater } = useMember();
  const targets = nutritionTargetsFor(profile);
  const eaten = todayMeals.filter((m) => m.eaten).reduce((s, m) => s + m.calories, 0);
  const burned = todayWorkouts.filter((w) => w.completed).reduce((s, w) => s + w.caloriesBurned, 0);
  const water = todayStats?.waterIntake ?? 0;
  const nextWorkout = todayWorkouts.find((w) => !w.completed) ?? todayWorkouts[0];
  const firstName = (profile?.name ?? '').split(' ')[0] || 'there';
  const initials = (profile?.name ?? 'WF').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  return (
    <Screen
      title={`${greeting()}, ${firstName}`}
      subtitle={new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      onRefresh={refresh}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/me')} style={styles.avatar}>
          <Text style={{ color: color.brandDeep, fontWeight: '800' }}>{initials}</Text>
        </Pressable>
      }
    >
      {/* Daily rings */}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
        <Ring size={132} stroke={13} progress={eaten / targets.calories} tint={color.brand}>
          <Ring size={98} stroke={11} progress={water / WATER_GOAL} tint={color.water}>
            <Text style={[type.stat, { color: color.ink }]}>{Math.max(0, targets.calories - eaten)}</Text>
            <Text style={[type.caption, { color: color.inkMute }]}>KCAL LEFT</Text>
          </Ring>
        </Ring>
        <View style={{ flex: 1, gap: space.md }}>
          <Metric dot={color.brand} label="Eaten" value={`${eaten} / ${targets.calories}`} unit="kcal" />
          <Metric dot={color.water} label="Water" value={`${water.toFixed(1)} / ${WATER_GOAL}`} unit="L" />
          <Metric dot={color.sun} label="Burned" value={`${burned}`} unit="kcal" />
        </View>
      </Card>

      {/* Streak + water quick add */}
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Card style={{ flex: 1, gap: 6 }}>
          <IconBadge name="flame" tint={color.coral} bg={color.coralSoft} size={36} />
          <Text style={[type.stat, { color: color.ink }]}>{streak} day{streak === 1 ? '' : 's'}</Text>
          <Text style={[type.small, { color: color.inkMute }]}>{streak > 0 ? 'Workout streak — keep it alive' : 'Finish a workout to start a streak'}</Text>
        </Card>
        <Card style={{ flex: 1, gap: 6 }}>
          <IconBadge name="water" tint={color.water} bg={color.waterSoft} size={36} />
          <Text style={[type.stat, { color: color.ink }]}>{water.toFixed(2).replace(/0$/, '')} L</Text>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove a glass of water"
              onPress={() => {
                tap();
                void addWater(-0.25);
              }}
              style={[styles.waterBtn, { backgroundColor: color.surfaceAlt }]}
            >
              <Ionicons name="remove" size={18} color={color.inkSoft} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a glass of water"
              onPress={() => {
                tap();
                void addWater(0.25);
              }}
              style={[styles.waterBtn, { flex: 1, backgroundColor: color.water }]}
            >
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700' }}>250ml</Text>
            </Pressable>
          </View>
        </Card>
      </View>

      {/* Coach Ada */}
      <Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/coach'); }}>
        <LinearGradient colors={[color.brandDeep, color.brand]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ada}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={styles.adaIcon}>
              <Ionicons name="sparkles" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.h3, { color: '#fff' }]}>Ask Coach Ada</Text>
              <Text style={[type.small, { color: 'rgba(255,255,255,0.8)' }]}>Your AI coach for training, food and recovery</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#fff" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {['What should I eat tonight?', 'Plan my week', 'I’m sore, what now?'].map((q) => (
              <Pressable
                key={q}
                accessibilityRole="button"
                onPress={() => {
                  tap();
                  router.push({ pathname: '/coach', params: { q } });
                }}
                style={styles.adaChip}
              >
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 13 }}>{q}</Text>
              </Pressable>
            ))}
          </View>
        </LinearGradient>
      </Pressable>

      {/* Today's workout */}
      <Section title="Today’s workout" action="All workouts" onAction={() => router.navigate('/train')}>
        {nextWorkout ? (
          <Card onPress={() => router.push(`/workout/${nextWorkout.id}`)} style={{ padding: 0, overflow: 'hidden' }}>
            <Image source={require('../../assets/workout-session.jpg')} style={{ height: 130 }} contentFit="cover" />
            <View style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.h3, { color: color.ink }]}>{nextWorkout.name}</Text>
                <Text style={[type.small, { color: color.inkMute }]}>
                  {nextWorkout.duration} min · {nextWorkout.exercises.length} exercises · {nextWorkout.calories} kcal
                </Text>
              </View>
              <View style={[styles.play, nextWorkout.completed && { backgroundColor: color.brandSoft }]}>
                <Ionicons name={nextWorkout.completed ? 'checkmark' : 'play'} size={20} color={nextWorkout.completed ? color.brand : '#fff'} />
              </View>
            </View>
          </Card>
        ) : (
          <Card onPress={() => router.navigate('/train')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <IconBadge name="barbell" tint={color.brand} bg={color.brandSoft} />
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyStrong, { color: color.ink }]}>No workout planned yet</Text>
              <Text style={[type.small, { color: color.inkMute }]}>Let Ada build one for you in seconds</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={color.inkMute} />
          </Card>
        )}
      </Section>

      {/* Meals */}
      <Section title="Meals today" action="Nutrition" onAction={() => router.navigate('/eat')}>
        <Card style={{ gap: space.md }}>
          {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((slot) => {
            const meals = todayMeals.filter((m) => m.mealType === slot);
            const kcal = meals.filter((m) => m.eaten).reduce((s, m) => s + m.calories, 0);
            return (
              <Pressable key={slot} onPress={() => router.navigate('/eat')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Text style={{ fontSize: 22 }}>{MEAL_EMOJI[slot]}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[type.bodyStrong, { color: color.ink, textTransform: 'capitalize' }]}>{slot}</Text>
                  <Text style={[type.small, { color: color.inkMute }]} numberOfLines={1}>
                    {meals.length ? meals.map((m) => m.name).join(', ') : 'Nothing logged'}
                  </Text>
                </View>
                <Text style={[type.small, { color: kcal ? color.brandDeep : color.inkMute, fontWeight: '700' }]}>{kcal ? `${kcal} kcal` : '—'}</Text>
              </Pressable>
            );
          })}
        </Card>
      </Section>

      {/* Discover */}
      <Section title="Discover" action="See all" onAction={() => router.navigate('/discover')}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingRight: space.xl }} style={{ marginHorizontal: -space.xl, paddingLeft: space.xl }}>
          {DISCOVER.map((d) => (
            <Card key={d.title} onPress={() => openWeb(d.path, d.title)} style={{ width: 140, gap: space.sm }}>
              <IconBadge name={d.icon} tint={d.tint} bg={d.bg} />
              <Text style={[type.bodyStrong, { color: color.ink }]}>{d.title}</Text>
              <Text style={[type.small, { color: color.inkMute }]}>{d.sub}</Text>
            </Card>
          ))}
        </ScrollView>
      </Section>
    </Screen>
  );
}

const MEAL_EMOJI = { breakfast: '🍳', lunch: '🍛', dinner: '🍲', snack: '🍌' } as const;

function Metric({ dot, label, value, unit }: { dot: string; label: string; value: string; unit: string }) {
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
        <Text style={[type.small, { color: color.inkMute }]}>{label}</Text>
      </View>
      <Text style={[type.bodyStrong, { color: color.ink }]}>
        {value} <Text style={[type.small, { color: color.inkMute }]}>{unit}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.brandSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff', ...shadow.card },
  waterBtn: { height: 36, borderRadius: radius.sm, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  ada: { borderRadius: radius.xl, padding: space.xl, gap: space.lg, ...shadow.lifted },
  adaIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  adaChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  play: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.brand, alignItems: 'center', justifyContent: 'center' },
});
