import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMember } from '../src/lib/session';
import { ai, AiError } from '../src/lib/ai';
import { userDataService } from '../src/lib/userDataService';
import { tap } from '../src/ui/kit';
import { color, radius, space, type } from '../src/theme';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTIONS = [
  'What should I eat after my workout?',
  'Build me a 20-minute home workout',
  'Is jollof okay when cutting?',
  'How much water should I drink?',
];

/** Renders **bold** spans from Ada's markdown-ish replies. */
function RichText({ text, color: tint }: { text: string; color: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={[type.body, { color: tint }]} selectable>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <Text key={i} style={{ fontWeight: '700' }}>
            {p.slice(2, -2)}
          </Text>
        ) : (
          p.replace(/^#+\s/gm, '').replace(/^\s*[-*]\s/gm, '• ')
        ),
      )}
    </Text>
  );
}

export default function Coach() {
  const insets = useSafeAreaInsets();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const { profile, todayStats, streak } = useMember();
  const sessionId = useMemo(() => Crypto.randomUUID(), []);
  const firstName = (profile?.name ?? '').split(' ')[0];
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'hello',
      role: 'assistant',
      text: `Hi${firstName ? ` ${firstName}` : ''}! I’m Ada, your WeFit coach. Ask me anything about training, Nigerian food, recovery or your plan. 💚`,
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const sentInitial = useRef(false);

  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    tap();
    setInput('');
    setBusy(true);
    const replyId = `${Date.now()}-ada`;
    setMessages((m) => [...m, { id: `${Date.now()}-me`, role: 'user', text: message }, { id: replyId, role: 'assistant', text: '' }]);
    try {
      const weeklyStats = await userDataService.getWeeklyChartData().catch(() => []);
      await ai.chat({ message, sessionId, context: { todayStats, weeklyStats, streak } }, (chunk) =>
        setMessages((m) => m.map((x) => (x.id === replyId ? { ...x, text: x.text + chunk } : x))),
      );
    } catch (err) {
      const text =
        err instanceof AiError && err.status === 429
          ? 'You’ve used today’s free coaching messages. Upgrade to Pro to keep chatting. 🙏'
          : 'I’m having trouble connecting right now. Try again in a moment. 🙏';
      setMessages((m) => m.map((x) => (x.id === replyId ? { ...x, text } : x)));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (q && !sentInitial.current) {
      sentInitial.current = true;
      void send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const data = [...messages].reverse();

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior="padding">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: insets.top + space.sm, paddingHorizontal: space.lg, paddingBottom: space.md, backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} hitSlop={10} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-down" size={26} color={color.ink} />
        </Pressable>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.brand, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="sparkles" size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.h3, { color: color.ink }]}>Coach Ada</Text>
          <Text style={[type.small, { color: busy ? color.brand : color.inkMute }]}>{busy ? 'typing…' : 'AI fitness & nutrition coach'}</Text>
        </View>
      </View>

      <FlatList
        inverted
        data={data}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg, gap: space.md }}
        ListHeaderComponent={
          messages.length === 1 ? (
            <View style={{ gap: space.sm, marginTop: space.md }}>
              {SUGGESTIONS.map((s) => (
                <Pressable key={s} onPress={() => void send(s)} style={{ alignSelf: 'flex-start', paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border }}>
                  <Text style={[type.small, { color: color.brandDeep, fontWeight: '600' }]}>{s}</Text>
                </Pressable>
              ))}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const mine = item.role === 'user';
          return (
            <View
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start',
                maxWidth: '86%',
                paddingHorizontal: space.lg,
                paddingVertical: space.md,
                borderRadius: radius.lg,
                borderBottomRightRadius: mine ? 6 : radius.lg,
                borderBottomLeftRadius: mine ? radius.lg : 6,
                backgroundColor: mine ? color.brand : color.surface,
                borderWidth: mine ? 0 : 1,
                borderColor: color.border,
              }}
            >
              {item.text ? <RichText text={item.text} color={mine ? '#fff' : color.ink} /> : <ActivityIndicator color={color.brand} />}
            </View>
          );
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: insets.bottom + space.sm, backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.border }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask Ada anything…"
          placeholderTextColor={color.inkMute}
          multiline
          maxLength={4000}
          style={{ flex: 1, maxHeight: 120, minHeight: 46, paddingHorizontal: space.lg, paddingTop: 12, paddingBottom: 12, borderRadius: 23, backgroundColor: color.surfaceAlt, fontSize: 16, color: color.ink }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!input.trim() || busy}
          onPress={() => void send(input)}
          style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: input.trim() && !busy ? color.brand : color.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-up" size={22} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
