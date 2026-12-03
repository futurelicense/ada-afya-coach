import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMember } from '../../src/lib/session';
import { nutritionTargetsFor } from '../../src/lib/nutritionTargets';
import { ai, friendlyAiError } from '../../src/lib/ai';
import { type Food, loadFoods } from '../../src/lib/foods';
import { type MealLog, userDataService } from '../../src/lib/userDataService';
import { Bar, Button, Card, Chip, IconBadge, Ring, Section, success, tap } from '../../src/ui/kit';
import { openWeb, Screen } from '../../src/ui/Screen';
import { color, radius, space, type } from '../../src/theme';

type Slot = MealLog['mealType'];
const SLOTS: { value: Slot; label: string; emoji: string }[] = [
  { value: 'breakfast', label: 'Breakfast', emoji: '🍳' },
  { value: 'lunch', label: 'Lunch', emoji: '🍛' },
  { value: 'dinner', label: 'Dinner', emoji: '🍲' },
  { value: 'snack', label: 'Snack', emoji: '🍌' },
];

function slotForNow(): Slot {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 16) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

export default function Eat() {
  const { profile, todayMeals, refresh, toggleMeal } = useMember();
  const targets = nutritionTargetsFor(profile);
  const eaten = todayMeals.filter((m) => m.eaten);
  const sum = (k: 'calories' | 'protein' | 'carbs' | 'fats') => eaten.reduce((s, m) => s + (m[k] ?? 0), 0);
  const [planning, setPlanning] = useState(false);
  const [sheetSlot, setSheetSlot] = useState<Slot | null>(null);

  const generatePlan = async () => {
    setPlanning(true);
    try {
      const plan = await ai.generateMealPlan();
      await Promise.all((plan.meals ?? []).map((m) => userDataService.addMeal(m)));
      await refresh();
      success();
    } catch (err) {
      Alert.alert('Couldn’t build a meal plan', friendlyAiError(err));
    } finally {
      setPlanning(false);
    }
  };

  const removeMeal = (meal: MealLog) => {
    Alert.alert('Remove meal?', meal.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await userDataService.deleteMeal(meal.id);
          await refresh();
        },
      },
    ]);
  };

  return (
    <Screen
      title="Eat"
      subtitle="Fuel the work"
      onRefresh={refresh}
      right={<Button label="Log" icon="add" compact onPress={() => setSheetSlot(slotForNow())} />}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
        <Ring size={118} stroke={12} progress={sum('calories') / targets.calories} tint={color.brand}>
          <Text style={[type.stat, { color: color.ink }]}>{sum('calories')}</Text>
          <Text style={[type.caption, { color: color.inkMute }]}>OF {targets.calories}</Text>
        </Ring>
        <View style={{ flex: 1, gap: space.md }}>
          <Macro label="Protein" value={sum('protein')} target={targets.protein} tint={color.coral} />
          <Macro label="Carbs" value={sum('carbs')} target={targets.carbs} tint={color.sun} />
          <Macro label="Fats" value={sum('fats')} target={targets.fats} tint={color.violet} />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Card style={{ flex: 1, gap: space.sm }} onPress={() => openWeb('/nutrition?scan=1', 'Scan food')}>
          <IconBadge name="camera" tint={color.water} bg={color.waterSoft} />
          <Text style={[type.bodyStrong, { color: color.ink }]}>Scan a plate</Text>
          <Text style={[type.small, { color: color.inkMute }]}>Snap it, get the macros</Text>
        </Card>
        <Card style={{ flex: 1, gap: space.sm }} onPress={() => openWeb('/explore?type=stores', 'Healthy meals')}>
          <IconBadge name="bicycle" tint={color.sun} bg={color.sunSoft} />
          <Text style={[type.bodyStrong, { color: color.ink }]}>Order healthy</Text>
          <Text style={[type.small, { color: color.inkMute }]}>Meals from local kitchens</Text>
        </Card>
      </View>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <IconBadge name="sparkles" tint={color.brand} bg={color.brandSoft} />
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyStrong, { color: color.ink }]}>Today’s meal plan by Ada</Text>
          <Text style={[type.small, { color: color.inkMute }]}>Nigerian meals that hit your {targets.calories} kcal</Text>
        </View>
        <Button label={planning ? '' : 'Plan'} compact loading={planning} onPress={generatePlan} />
      </Card>

      {SLOTS.map((slot) => {
        const meals = todayMeals.filter((m) => m.mealType === slot.value);
        return (
          <Section key={slot.value} title={`${slot.emoji}  ${slot.label}`} action="+ Add" onAction={() => setSheetSlot(slot.value)}>
            {meals.length === 0 ? (
              <Pressable onPress={() => setSheetSlot(slot.value)} style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: color.border, borderRadius: radius.lg, padding: space.lg, alignItems: 'center' }}>
                <Text style={[type.small, { color: color.inkMute }]}>Nothing yet — tap to log {slot.label.toLowerCase()}</Text>
              </Pressable>
            ) : (
              <Card style={{ padding: 0 }}>
                {meals.map((m, i) => (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      tap();
                      void toggleMeal(m);
                    }}
                    onLongPress={() => removeMeal(m)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: m.eaten }}
                    accessibilityHint="Long press to remove"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderTopWidth: i ? 1 : 0, borderTopColor: color.border }}
                  >
                    <Ionicons name={m.eaten ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={m.eaten ? color.brand : color.border} />
                    <View style={{ flex: 1 }}>
                      <Text style={[type.bodyStrong, { color: color.ink, textDecorationLine: m.eaten ? 'none' : 'none' }]}>{m.name}</Text>
                      <Text style={[type.small, { color: color.inkMute }]}>
                        P {m.protein}g · C {m.carbs}g · F {m.fats}g
                      </Text>
                    </View>
                    <Text style={[type.bodyStrong, { color: m.eaten ? color.brandDeep : color.inkMute }]}>{m.calories}</Text>
                  </Pressable>
                ))}
              </Card>
            )}
          </Section>
        );
      })}

      <LogMealSheet slot={sheetSlot} onClose={() => setSheetSlot(null)} />
    </Screen>
  );
}

function Macro({ label, value, target, tint }: { label: string; value: number; target: number; tint: string }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[type.small, { color: color.inkSoft }]}>{label}</Text>
        <Text style={[type.small, { color: color.inkMute }]}>
          {Math.round(value)} / {target}g
        </Text>
      </View>
      <Bar progress={value / target} tint={tint} />
    </View>
  );
}

function LogMealSheet({ slot, onClose }: { slot: Slot | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { refresh } = useMember();
  const [foods, setFoods] = useState<Food[]>([]);
  const [query, setQuery] = useState('');
  const [mealType, setMealType] = useState<Slot>('breakfast');
  const [custom, setCustom] = useState(false);
  const [customForm, setCustomForm] = useState({ name: '', calories: '', protein: '', carbs: '', fats: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!slot) return;
    setMealType(slot);
    setQuery('');
    setCustom(false);
    void loadFoods().then(setFoods);
  }, [slot]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? foods.filter((f) => f.name.toLowerCase().includes(q)) : foods;
  }, [foods, query]);

  const log = async (food: Food) => {
    setSaving(true);
    try {
      await userDataService.addMeal({
        date: new Date().toISOString().split('T')[0],
        mealType,
        name: food.name,
        calories: Math.round(food.calories),
        protein: Math.round(food.protein),
        carbs: Math.round(food.carbs),
        fats: Math.round(food.fats),
        eaten: true,
      });
      await refresh();
      success();
      onClose();
    } catch {
      Alert.alert('Couldn’t log that meal', 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const num = (v: string) => Number(v.replace(',', '.')) || 0;

  return (
    <Modal visible={!!slot} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: space.lg, paddingBottom: insets.bottom }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl, gap: space.md }}>
          <Text style={[type.h2, { color: color.ink, flex: 1 }]}>Log a meal</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={color.ink} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.lg, flexWrap: 'wrap' }}>
          {SLOTS.map((s) => (
            <Chip key={s.value} label={s.label} emoji={s.emoji} selected={mealType === s.value} onPress={() => setMealType(s.value)} />
          ))}
        </View>

        {custom ? (
          <View style={{ paddingHorizontal: space.xl, gap: space.md }}>
            {(['name', 'calories', 'protein', 'carbs', 'fats'] as const).map((k) => (
              <TextInput
                key={k}
                placeholder={k === 'name' ? 'What did you eat?' : k === 'calories' ? 'Calories (kcal)' : `${k[0].toUpperCase()}${k.slice(1)} (g)`}
                placeholderTextColor={color.inkMute}
                keyboardType={k === 'name' ? 'default' : 'decimal-pad'}
                value={customForm[k]}
                onChangeText={(v) => setCustomForm((f) => ({ ...f, [k]: v }))}
                style={{ backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.border, borderRadius: radius.md, paddingHorizontal: space.lg, minHeight: 52, fontSize: 16, color: color.ink }}
              />
            ))}
            <Button
              label="Log meal"
              loading={saving}
              disabled={!customForm.name.trim() || !num(customForm.calories)}
              onPress={() =>
                void log({
                  name: customForm.name.trim(),
                  calories: num(customForm.calories),
                  protein: num(customForm.protein),
                  carbs: num(customForm.carbs),
                  fats: num(customForm.fats),
                })
              }
            />
            <Button label="Pick from the food list" variant="ghost" onPress={() => setCustom(false)} />
          </View>
        ) : (
          <>
            <View style={{ marginHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: color.border, paddingHorizontal: space.lg }}>
              <Ionicons name="search" size={18} color={color.inkMute} />
              <TextInput
                placeholder="Search jollof, egusi, moi moi…"
                placeholderTextColor={color.inkMute}
                value={query}
                onChangeText={setQuery}
                style={{ flex: 1, minHeight: 50, fontSize: 16, color: color.ink }}
              />
            </View>
            <FlatList
              data={results}
              keyExtractor={(f) => f.name}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: space.xl, gap: space.sm }}
              ListFooterComponent={<Button label="Enter it myself" variant="secondary" icon="create-outline" onPress={() => setCustom(true)} style={{ marginTop: space.md }} />}
              renderItem={({ item }) => (
                <Pressable
                  disabled={saving}
                  onPress={() => void log(item)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: pressed ? color.surfaceAlt : color.surface, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: color.border })}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyStrong, { color: color.ink }]}>{item.name}</Text>
                    <Text style={[type.small, { color: color.inkMute }]}>
                      P {Math.round(item.protein)}g · C {Math.round(item.carbs)}g · F {Math.round(item.fats)}g
                    </Text>
                  </View>
                  <Text style={[type.bodyStrong, { color: color.brandDeep }]}>{Math.round(item.calories)} kcal</Text>
                  <Ionicons name="add-circle" size={24} color={color.brand} />
                </Pressable>
              )}
            />
          </>
        )}
      </View>
    </Modal>
  );
}
