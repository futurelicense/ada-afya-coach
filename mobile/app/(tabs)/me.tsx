import { useCallback, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth, useMember } from '../../src/lib/session';
import { userDataService } from '../../src/lib/userDataService';
import { supabase, WEB_URL } from '../../src/lib/supabase';
import { Card, Row } from '../../src/ui/kit';
import { openWeb, Screen } from '../../src/ui/Screen';
import { color, radius, space, type } from '../../src/theme';

const WORKSPACE: Record<string, { path: string; title: string }> = {
  vendor: { path: '/vendor', title: 'Vendor workspace' },
  trainer: { path: '/trainer', title: 'Trainer workspace' },
  gym_owner: { path: '/gym', title: 'Gym workspace' },
  influencer: { path: '/influencer', title: 'Creator workspace' },
  admin: { path: '/admin', title: 'Admin' },
};

const GOAL_LABEL: Record<string, string> = {
  'lose-weight': 'Lose weight',
  'build-muscle': 'Build muscle',
  'stay-fit': 'Stay fit',
  'improve-endurance': 'Improve endurance',
};

type Totals = Awaited<ReturnType<typeof userDataService.getTotalStats>>;

export default function Me() {
  const { session, signOut } = useAuth();
  const { profile, streak, refresh } = useMember();
  const [totals, setTotals] = useState<Totals | null>(null);
  const [plan, setPlan] = useState<string>(profile?.plan ?? 'free');

  const load = useCallback(async () => {
    const [t, sub] = await Promise.all([
      userDataService.getTotalStats(),
      supabase
        .from('subscriptions')
        .select('plan')
        .eq('user_id', session?.user.id ?? '')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    setTotals(t);
    setPlan((sub.data?.plan as string | undefined) ?? profile?.plan ?? 'free');
  }, [session?.user.id, profile?.plan]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const name = profile?.name || 'Member';
  const initials = name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const workspace = profile?.role ? WORKSPACE[profile.role] : undefined;

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You can sign back in any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <Screen title="Me" onRefresh={async () => Promise.all([refresh(), load()])}>
      <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: color.brandSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: color.brand }}>
          <Text style={{ fontSize: 30, fontWeight: '800', color: color.brandDeep }}>{initials}</Text>
        </View>
        <Text style={[type.h2, { color: color.ink }]}>{name}</Text>
        <Text style={[type.small, { color: color.inkMute }]}>
          {session?.user.email}
          {profile?.location ? ` · ${profile.location}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
          <Badge label={`${plan.toUpperCase()} PLAN`} tint={plan === 'free' ? color.inkSoft : color.sun} bg={plan === 'free' ? color.surfaceAlt : color.sunSoft} />
          {profile?.fitnessLevel && <Badge label={profile.fitnessLevel.toUpperCase()} tint={color.brandDeep} bg={color.brandSoft} />}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Stat value={totals?.totalWorkouts ?? '–'} label="Workouts" />
        <Stat value={totals ? Math.round(totals.totalActiveMinutes / 60) : '–'} label="Active hrs" />
        <Stat value={streak} label="Day streak" />
      </View>

      <Card style={{ padding: 0 }}>
        <Row
          icon="body"
          title="My body & goals"
          subtitle={[
            profile?.weight ? `${profile.weight} kg` : null,
            profile?.height ? `${profile.height} cm` : null,
            profile?.goals?.[0] ? GOAL_LABEL[profile.goals[0]] ?? profile.goals[0] : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          onPress={() => router.push('/edit-profile')}
        />
        <Row icon="stats-chart" tint={color.water} bg={color.waterSoft} title="Progress & analytics" subtitle="Charts, photos and trends" onPress={() => openWeb('/analytics', 'Progress')} />
        <Row icon="calendar" tint={color.violet} bg={color.violetSoft} title="Bookings & orders" subtitle="Sessions, memberships, meals" onPress={() => openWeb('/my-bookings', 'Bookings & orders')} />
        <Row icon="trophy" tint={color.sun} bg={color.sunSoft} title="Goals & badges" subtitle="Points, levels and achievements" onPress={() => openWeb('/profile', 'Goals & badges')} />
      </Card>

      <Card style={{ padding: 0 }}>
        <Row
          icon="diamond"
          tint={color.sun}
          bg={color.sunSoft}
          title={plan === 'free' ? 'Upgrade to Pro' : 'Manage subscription'}
          subtitle={plan === 'free' ? 'More AI coaching, plans and live classes' : `You’re on ${plan[0].toUpperCase()}${plan.slice(1)}`}
          onPress={() => openWeb(plan === 'free' ? '/pricing' : '/profile', plan === 'free' ? 'Plans' : 'Subscription')}
        />
        {workspace ? (
          <Row icon="briefcase" title={workspace.title} subtitle="Manage your business on WeFit" onPress={() => openWeb(workspace.path, workspace.title)} />
        ) : (
          <Row icon="storefront" title="Grow with WeFit" subtitle="List your gym, training or kitchen" onPress={() => openWeb('/role-selection', 'Grow with WeFit')} />
        )}
      </Card>

      <Card style={{ padding: 0 }}>
        <Row icon="shield-checkmark" tint={color.inkSoft} bg={color.surfaceAlt} title="Privacy policy" onPress={() => void Linking.openURL(`${WEB_URL}/privacy`)} />
        <Row icon="document-text" tint={color.inkSoft} bg={color.surfaceAlt} title="Terms of service" onPress={() => void Linking.openURL(`${WEB_URL}/terms`)} />
        <Row icon="log-out" title="Sign out" danger onPress={confirmSignOut} trailing={<View />} />
      </Card>

      <Text style={[type.small, { color: color.inkMute, textAlign: 'center' }]}>
        WeFit {Constants.expoConfig?.version ?? ''} · Made in Nigeria 🇳🇬
      </Text>
    </Screen>
  );
}

function Badge({ label, tint, bg }: { label: string; tint: string; bg: string }) {
  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: bg }}>
      <Text style={[type.caption, { color: tint }]}>{label}</Text>
    </View>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <Card style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: space.lg }}>
      <Text style={[type.stat, { color: color.ink }]}>{value}</Text>
      <Text style={[type.small, { color: color.inkMute }]}>{label}</Text>
    </Card>
  );
}
