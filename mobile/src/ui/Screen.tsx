import { type ReactNode, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, space, type } from '../theme';

/** Opens a part of the WeFit web app inside the native shell, already signed in. */
export function openWeb(path: string, title: string) {
  router.push({ pathname: '/web', params: { path, title } });
}

export function Screen({
  title,
  subtitle,
  right,
  children,
  onRefresh,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  onRefresh?: () => Promise<unknown>;
}) {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + space.md,
        paddingHorizontal: space.xl,
        paddingBottom: space.xxxl * 2,
        gap: space.xxl,
      }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            tintColor={color.brand}
            colors={[color.brand]}
            progressViewOffset={insets.top}
            onRefresh={async () => {
              setRefreshing(true);
              await onRefresh().catch(() => {});
              setRefreshing(false);
            }}
          />
        ) : undefined
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          {subtitle && <Text style={[type.small, { color: color.inkMute }]}>{subtitle}</Text>}
          <Text style={[type.title, { color: color.ink }]} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}
