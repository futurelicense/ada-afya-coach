import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMember } from '../src/lib/session';
import type { UserProfile } from '../src/lib/userDataService';
import { Button, Chip, Field, success } from '../src/ui/kit';
import { color, radius, space, type } from '../src/theme';

const GOALS = [
  { value: 'lose-weight', label: 'Lose weight', emoji: '🔥' },
  { value: 'build-muscle', label: 'Build muscle', emoji: '💪' },
  { value: 'stay-fit', label: 'Stay fit', emoji: '⚡' },
  { value: 'improve-endurance', label: 'Endurance', emoji: '🏃' },
];
const LEVELS: UserProfile['fitnessLevel'][] = ['beginner', 'intermediate', 'advanced'];

export default function EditProfile() {
  const insets = useSafeAreaInsets();
  const { profile, saveProfile } = useMember();
  const [form, setForm] = useState({
    name: profile?.name ?? '',
    age: profile?.age ? String(profile.age) : '',
    location: profile?.location ?? '',
    weight: profile?.weight ? String(profile.weight) : '',
    targetWeight: profile?.targetWeight ? String(profile.targetWeight) : '',
    height: profile?.height ? String(profile.height) : '',
  });
  const [goal, setGoal] = useState(profile?.goals?.[0] ?? '');
  const [level, setLevel] = useState<UserProfile['fitnessLevel']>(profile?.fitnessLevel ?? 'intermediate');
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const num = (v: string, fallback: number) => Number(v.replace(',', '.')) || fallback;

  const save = async () => {
    setSaving(true);
    try {
      await saveProfile({
        name: form.name.trim() || profile?.name || 'Member',
        age: Math.round(num(form.age, profile?.age ?? 25)),
        location: form.location.trim(),
        weight: num(form.weight, profile?.weight ?? 70),
        targetWeight: num(form.targetWeight, profile?.targetWeight ?? 70),
        height: Math.round(num(form.height, profile?.height ?? 170)),
        goals: goal ? [goal] : [],
        fitnessLevel: level,
      });
      success();
      router.back();
    } catch {
      Alert.alert('Couldn’t save', 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: insets.top + space.md, paddingHorizontal: space.xl, paddingBottom: space.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={10} style={{ width: 42, height: 42, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={22} color={color.ink} />
        </Pressable>
        <Text style={[type.h2, { color: color.ink }]}>Body & goals</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.xl, gap: space.lg, paddingBottom: insets.bottom + space.xxxl }}>
        <Field label="Name" icon="person-outline" value={form.name} onChangeText={set('name')} />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field label="Age" value={form.age} onChangeText={set('age')} keyboardType="number-pad" maxLength={2} />
          </View>
          <View style={{ flex: 2 }}>
            <Field label="City" value={form.location} onChangeText={set('location')} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field label="Weight (kg)" value={form.weight} onChangeText={set('weight')} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Target (kg)" value={form.targetWeight} onChangeText={set('targetWeight')} keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Height (cm)" value={form.height} onChangeText={set('height')} keyboardType="number-pad" />
          </View>
        </View>
        <Text style={[type.small, { color: color.inkSoft, fontWeight: '600' }]}>Main goal</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {GOALS.map((g) => (
            <Chip key={g.value} label={g.label} emoji={g.emoji} selected={goal === g.value} onPress={() => setGoal(g.value)} />
          ))}
        </View>
        <Text style={[type.small, { color: color.inkSoft, fontWeight: '600' }]}>Fitness level</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {LEVELS.map((l) => (
            <Chip key={l} label={l[0].toUpperCase() + l.slice(1)} selected={level === l} onPress={() => setLevel(l)} />
          ))}
        </View>
        <Button label="Save changes" icon="checkmark" loading={saving} onPress={save} style={{ marginTop: space.md }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
