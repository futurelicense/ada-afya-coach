import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, radius, space, type } from '../theme';

export function AuthScaffold({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + space.xl,
          paddingHorizontal: space.xl,
          gap: space.xl,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
          style={{
            width: 42,
            height: 42,
            borderRadius: radius.md,
            backgroundColor: color.surface,
            borderWidth: 1,
            borderColor: color.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="chevron-back" size={22} color={color.ink} />
        </Pressable>
        <View style={{ gap: space.sm }}>
          <Text style={[type.title, { color: color.ink }]}>{title}</Text>
          <Text style={[type.body, { color: color.inkSoft }]}>{subtitle}</Text>
        </View>
        <View style={{ gap: space.lg }}>{children}</View>
        <View style={{ flex: 1 }} />
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: color.coralSoft }}
    >
      <Ionicons name="alert-circle" size={18} color={color.danger} />
      <Text style={[type.small, { color: color.danger, flex: 1 }]}>{message}</Text>
    </View>
  );
}

export function SwitchLink({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ alignItems: 'center', padding: space.sm }}>
      <Text style={[type.body, { color: color.inkSoft }]}>
        {prompt} <Text style={{ color: color.brand, fontWeight: '700' }}>{action}</Text>
      </Text>
    </Pressable>
  );
}
