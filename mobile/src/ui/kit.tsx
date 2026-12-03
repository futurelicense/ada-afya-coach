import { type ComponentProps, type ComponentRef, type ReactNode, forwardRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { color, radius, shadow, space, type } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function tap() {
  void Haptics.selectionAsync().catch(() => {});
}

export function success() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

// ── Button ────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'light' | 'white';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  compact,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const palette = BUTTON[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed && { transform: [{ scale: 0.98 }], opacity: 0.92 },
        inactive && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={compact ? 16 : 19} color={palette.fg} />}
          <Text style={[compact ? type.small : type.bodyStrong, { color: palette.fg, fontWeight: '700' }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const BUTTON: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: color.brand, fg: color.onBrand, border: color.brand },
  secondary: { bg: color.surface, fg: color.ink, border: color.border },
  ghost: { bg: 'transparent', fg: color.brand, border: 'transparent' },
  light: { bg: 'rgba(255,255,255,0.18)', fg: '#fff', border: 'rgba(255,255,255,0.35)' },
  white: { bg: '#ffffff', fg: color.brandDeep, border: '#ffffff' },
};

// ── Card ──────────────────────────────────────────────────

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.card, style, pressed && { transform: [{ scale: 0.985 }], opacity: 0.95 }]}
    >
      {children}
    </Pressable>
  );
}

// ── Section header ────────────────────────────────────────

export function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: space.md }}>
      <View style={styles.sectionHead}>
        <Text style={[type.h2, { color: color.ink }]}>{title}</Text>
        {action && (
          <Pressable hitSlop={10} onPress={onAction} accessibilityRole="button">
            <Text style={[type.small, { color: color.brand, fontWeight: '700' }]}>{action}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

// ── Icon badge ────────────────────────────────────────────

export function IconBadge({ name, tint, bg, size = 40 }: { name: IconName; tint: string; bg: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={size * 0.5} color={tint} />
    </View>
  );
}

// ── Progress ring ─────────────────────────────────────────

export function Ring({
  size,
  stroke,
  progress,
  tint,
  track = color.surfaceAlt,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  tint: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tint}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - p)}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

// ── Progress bar ──────────────────────────────────────────

export function Bar({ progress, tint, height = 8 }: { progress: number; tint: string; height?: number }) {
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: color.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${p * 100}%`, height, borderRadius: height, backgroundColor: tint }} />
    </View>
  );
}

// ── Chip ──────────────────────────────────────────────────

export function Chip({
  label,
  selected,
  onPress,
  emoji,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  emoji?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={[styles.chip, selected && styles.chipOn]}
    >
      {emoji && <Text style={{ fontSize: 15 }}>{emoji}</Text>}
      <Text style={[type.small, { color: selected ? color.brandDeep : color.inkSoft, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

// ── Option tile (onboarding choices) ──────────────────────

export function OptionTile({
  title,
  subtitle,
  emoji,
  selected,
  onPress,
}: {
  title: string;
  subtitle?: string;
  emoji?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.option, selected && styles.optionOn, pressed && { opacity: 0.9 }]}
    >
      {emoji && <Text style={{ fontSize: 26 }}>{emoji}</Text>}
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyStrong, { color: color.ink }]}>{title}</Text>
        {subtitle && <Text style={[type.small, { color: color.inkSoft }]}>{subtitle}</Text>}
      </View>
      <Ionicons
        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={selected ? color.brand : color.border}
      />
    </Pressable>
  );
}

// ── Text field ────────────────────────────────────────────

export const Field = forwardRef<ComponentRef<typeof TextInput>, TextInputProps & { label: string; icon?: IconName; secure?: boolean }>(
  function Field({ label, icon, secure, style, ...rest }, ref) {
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(true);
    return (
      <View style={{ gap: 6 }}>
        <Text style={[type.small, { color: color.inkSoft, fontWeight: '600' }]}>{label}</Text>
        <View style={[styles.field, focused && styles.fieldFocused]}>
          {icon && <Ionicons name={icon} size={19} color={focused ? color.brand : color.inkMute} />}
          <TextInput
            ref={ref}
            placeholderTextColor={color.inkMute}
            secureTextEntry={secure && hidden}
            onFocus={(e) => {
              setFocused(true);
              rest.onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              rest.onBlur?.(e);
            }}
            style={[styles.fieldInput, style]}
            {...rest}
          />
          {secure && (
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
              onPress={() => setHidden((h) => !h)}
            >
              <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={color.inkMute} />
            </Pressable>
          )}
        </View>
      </View>
    );
  },
);

// ── Empty state ───────────────────────────────────────────

export function Empty({
  icon,
  title,
  body,
  children,
}: {
  icon: IconName;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.card, { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }]}>
      <IconBadge name={icon} tint={color.brand} bg={color.brandSoft} size={52} />
      <Text style={[type.h3, { color: color.ink, textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.small, { color: color.inkSoft, textAlign: 'center', maxWidth: 280 }]}>{body}</Text>
      {children && <View style={{ marginTop: space.sm, alignSelf: 'stretch' }}>{children}</View>}
    </View>
  );
}

// ── Pressable row (settings lists) ────────────────────────

export function Row({
  icon,
  tint = color.brand,
  bg = color.brandSoft,
  title,
  subtitle,
  onPress,
  trailing,
  danger,
}: {
  icon: IconName;
  tint?: string;
  bg?: string;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  danger?: boolean;
} & Pick<PressableProps, 'accessibilityHint'>) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.surfaceAlt }]}
    >
      <IconBadge name={icon} tint={danger ? color.danger : tint} bg={danger ? color.coralSoft : bg} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyStrong, { color: danger ? color.danger : color.ink }]}>{title}</Text>
        {subtitle && <Text style={[type.small, { color: color.inkMute }]}>{subtitle}</Text>}
      </View>
      {trailing ?? <Ionicons name="chevron-forward" size={18} color={color.inkMute} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    borderRadius: radius.lg,
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderWidth: 1,
  },
  buttonCompact: { minHeight: 40, borderRadius: radius.md, paddingHorizontal: space.lg },
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border,
    ...shadow.card,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  chipOn: { backgroundColor: color.brandSoft, borderColor: color.brand },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: 1.5,
    borderColor: color.border,
  },
  optionOn: { borderColor: color.brand, backgroundColor: '#f1faf6' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 54,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: 1.5,
    borderColor: color.border,
  },
  fieldFocused: { borderColor: color.brand },
  fieldInput: { flex: 1, fontSize: 16, color: color.ink, paddingVertical: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
});
