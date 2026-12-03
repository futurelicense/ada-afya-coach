import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../src/lib/supabase';
import { useAuth, useMember } from '../src/lib/session';
import { Bar, Button, Chip, Field, OptionTile, success } from '../src/ui/kit';
import { FormError } from '../src/ui/AuthScaffold';
import { color, radius, space, type } from '../src/theme';

const GOALS = [
  { value: 'lose-weight', label: 'Lose weight', emoji: '🔥', desc: 'Burn fat, feel lighter' },
  { value: 'build-muscle', label: 'Build muscle', emoji: '💪', desc: 'Get stronger and fuller' },
  { value: 'stay-fit', label: 'Stay fit', emoji: '⚡', desc: 'Keep moving, stay healthy' },
  { value: 'improve-endurance', label: 'Improve endurance', emoji: '🏃', desc: 'Go longer without gassing out' },
];

const LEVELS = [
  { value: 'beginner', label: 'Beginner', emoji: '🌱', desc: 'Just starting out' },
  { value: 'intermediate', label: 'Intermediate', emoji: '🏋️', desc: 'Training 2–4× a week' },
  { value: 'advanced', label: 'Advanced', emoji: '🏆', desc: 'Training 5+× a week' },
];

const DIETS = [
  { value: 'everything', label: 'Everything', emoji: '🍖' },
  { value: 'vegetarian', label: 'Vegetarian', emoji: '🥗' },
  { value: 'vegan', label: 'Vegan', emoji: '🌱' },
  { value: 'pescatarian', label: 'Pescatarian', emoji: '🐟' },
];

const GENDERS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Prefer not to say' },
];

const STEPS = [
  { title: 'Let’s get to know you', sub: 'Coach Ada uses this to personalise everything.' },
  { title: 'What’s your main goal?', sub: 'You can change this any time.' },
  { title: 'How active are you?', sub: 'So your first workouts feel right.' },
  { title: 'Your body & food', sub: 'For calorie targets and Nigerian meal picks.' },
];

export default function Setup() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const { refresh } = useMember();
  const metaName = (session?.user.user_metadata?.name as string | undefined) ?? '';
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: metaName,
    gender: '',
    age: '',
    location: '',
    goal: '',
    level: '',
    weight: '',
    height: '',
    diet: '',
  });
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const canContinue = [
    form.name.trim().length > 0 && Number(form.age) >= 13,
    !!form.goal,
    !!form.level,
    Number(form.weight) > 20 && Number(form.height) > 90,
  ][step];

  const finish = async () => {
    if (!session) return;
    setSaving(true);
    setError(null);
    const weight = parseFloat(form.weight) || 70;
    const { error: err } = await supabase.from('profiles').upsert(
      {
        id: session.user.id,
        email: session.user.email,
        name: form.name.trim() || 'Member',
        age: parseInt(form.age, 10) || 25,
        gender: form.gender || null,
        location: form.location.trim() || null,
        weight,
        height: parseInt(form.height, 10) || 170,
        target_weight: weight,
        fitness_level: form.level || 'intermediate',
        goals: form.goal ? [form.goal] : [],
        diet_preference: form.diet || null,
        onboarding_done: true,
      },
      { onConflict: 'id' },
    );
    if (err) {
      setSaving(false);
      setError('We couldn’t save your profile. Check your connection and try again.');
      return;
    }
    success();
    await refresh(); // The root layout now opens the app.
  };

  const next = () => (step < STEPS.length - 1 ? setStep(step + 1) : void finish());

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + space.md, paddingHorizontal: space.xl, gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={step === 0 ? 'Sign out' : 'Back'}
            hitSlop={12}
            onPress={() => (step === 0 ? void signOut() : setStep(step - 1))}
            style={{ width: 42, height: 42, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name={step === 0 ? 'close' : 'chevron-back'} size={22} color={color.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Bar progress={(step + 1) / STEPS.length} tint={color.brand} />
          </View>
          <Text style={[type.small, { color: color.inkMute }]}>
            {step + 1}/{STEPS.length}
          </Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={[type.title, { color: color.ink }]}>{STEPS[step].title}</Text>
          <Text style={[type.body, { color: color.inkSoft }]}>{STEPS[step].sub}</Text>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.xl, gap: space.md }}>
        {step === 0 && (
          <>
            <Field label="First name" icon="person-outline" value={form.name} onChangeText={set('name')} placeholder="Ada" />
            <Field label="Age" icon="calendar-outline" value={form.age} onChangeText={set('age')} keyboardType="number-pad" maxLength={2} placeholder="28" />
            <Text style={[type.small, { color: color.inkSoft, fontWeight: '600' }]}>Gender</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {GENDERS.map((g) => (
                <Chip key={g.value} label={g.label} selected={form.gender === g.value} onPress={() => set('gender')(g.value)} />
              ))}
            </View>
            <Field label="City (optional)" icon="location-outline" value={form.location} onChangeText={set('location')} placeholder="Lagos" />
          </>
        )}

        {step === 1 &&
          GOALS.map((g) => (
            <OptionTile key={g.value} title={g.label} subtitle={g.desc} emoji={g.emoji} selected={form.goal === g.value} onPress={() => set('goal')(g.value)} />
          ))}

        {step === 2 &&
          LEVELS.map((l) => (
            <OptionTile key={l.value} title={l.label} subtitle={l.desc} emoji={l.emoji} selected={form.level === l.value} onPress={() => set('level')(l.value)} />
          ))}

        {step === 3 && (
          <>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Field label="Weight (kg)" value={form.weight} onChangeText={set('weight')} keyboardType="decimal-pad" maxLength={5} placeholder="70" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Height (cm)" value={form.height} onChangeText={set('height')} keyboardType="number-pad" maxLength={3} placeholder="170" />
              </View>
            </View>
            <Text style={[type.small, { color: color.inkSoft, fontWeight: '600', marginTop: space.sm }]}>How do you eat?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {DIETS.map((d) => (
                <Chip key={d.value} label={d.label} emoji={d.emoji} selected={form.diet === d.value} onPress={() => set('diet')(d.value)} />
              ))}
            </View>
          </>
        )}
        <FormError message={error} />
      </ScrollView>

      <View style={{ paddingHorizontal: space.xl, paddingBottom: insets.bottom + space.lg, paddingTop: space.sm }}>
        <Button
          label={step === STEPS.length - 1 ? 'Build my plan' : 'Continue'}
          icon={step === STEPS.length - 1 ? 'sparkles' : 'arrow-forward'}
          disabled={!canContinue}
          loading={saving}
          onPress={next}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
