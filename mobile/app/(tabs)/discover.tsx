import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Card, IconBadge, type IconName, Section, tap } from '../../src/ui/kit';
import { openWeb, Screen } from '../../src/ui/Screen';
import { color, radius, shadow, space, type } from '../../src/theme';

type Tile = { title: string; sub: string; path: string; icon: IconName; tint: string; bg: string };

const MARKET: Tile[] = [
  { title: 'Gyms', sub: 'Memberships & day passes', path: '/explore?type=gyms', icon: 'business', tint: color.water, bg: color.waterSoft },
  { title: 'Trainers', sub: '1-on-1 & group sessions', path: '/explore?type=trainers', icon: 'barbell', tint: color.violet, bg: color.violetSoft },
  { title: 'Healthy kitchens', sub: 'Meals delivered', path: '/explore?type=stores', icon: 'fast-food', tint: color.sun, bg: color.sunSoft },
  { title: 'Nutritionists', sub: 'Expert diet plans', path: '/explore?type=nutritionists', icon: 'nutrition', tint: color.brand, bg: color.brandSoft },
];

const COMMUNITY: Tile[] = [
  { title: 'Community', sub: 'Posts, wins and challenges', path: '/community', icon: 'people', tint: color.coral, bg: color.coralSoft },
  { title: 'Groups', sub: 'Train with your crew', path: '/groups', icon: 'chatbubbles', tint: color.water, bg: color.waterSoft },
  { title: 'Creators', sub: 'Follow fitness creators', path: '/explore?type=influencers', icon: 'star', tint: color.sun, bg: color.sunSoft },
];

export default function Discover() {
  const [q, setQ] = useState('');

  return (
    <Screen title="Discover" subtitle="Everything fitness, near you">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1.5, borderColor: color.border, paddingHorizontal: space.lg, ...shadow.card }}>
        <Ionicons name="search" size={19} color={color.inkMute} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search gyms, trainers, meals…"
          placeholderTextColor={color.inkMute}
          returnKeyType="search"
          onSubmitEditing={() => openWeb(`/explore?q=${encodeURIComponent(q.trim())}`, q.trim() || 'Explore')}
          style={{ flex: 1, minHeight: 52, fontSize: 16, color: color.ink }}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          tap();
          openWeb('/journey', 'Journeys');
        }}
        style={{ borderRadius: radius.xl, overflow: 'hidden', height: 180, ...shadow.lifted }}
      >
        <Image source={require('../../assets/hero-fitness.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={['rgba(6,20,15,0.05)', 'rgba(6,20,15,0.85)']} style={{ flex: 1, justifyContent: 'flex-end', padding: space.xl, gap: 4 }}>
          <Text style={[type.caption, { color: '#7fe0b8' }]}>GUIDED JOURNEYS</Text>
          <Text style={[type.h2, { color: '#fff' }]}>Transform in 30, 60 or 90 days</Text>
          <Text style={[type.small, { color: 'rgba(255,255,255,0.85)' }]}>Training + meals + coaching, bundled</Text>
        </LinearGradient>
      </Pressable>

      <Section title="Marketplace">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {MARKET.map((t) => (
            <Card key={t.title} onPress={() => openWeb(t.path, t.title)} style={{ width: '47.5%', gap: space.sm }}>
              <IconBadge name={t.icon} tint={t.tint} bg={t.bg} />
              <Text style={[type.bodyStrong, { color: color.ink }]}>{t.title}</Text>
              <Text style={[type.small, { color: color.inkMute }]}>{t.sub}</Text>
            </Card>
          ))}
        </View>
      </Section>

      <Section title="Live & on-demand">
        <Card onPress={() => openWeb('/workouts', 'Live classes')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <IconBadge name="radio" tint={color.coral} bg={color.coralSoft} />
          <View style={{ flex: 1 }}>
            <Text style={[type.bodyStrong, { color: color.ink }]}>Live classes</Text>
            <Text style={[type.small, { color: color.inkMute }]}>Join coaches streaming right now</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={color.inkMute} />
        </Card>
      </Section>

      <Section title="Community">
        <Card style={{ padding: 0 }}>
          {COMMUNITY.map((t, i) => (
            <Pressable
              key={t.title}
              accessibilityRole="button"
              onPress={() => {
                tap();
                openWeb(t.path, t.title);
              }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderTopWidth: i ? 1 : 0, borderTopColor: color.border, backgroundColor: pressed ? color.surfaceAlt : 'transparent' })}
            >
              <IconBadge name={t.icon} tint={t.tint} bg={t.bg} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyStrong, { color: color.ink }]}>{t.title}</Text>
                <Text style={[type.small, { color: color.inkMute }]}>{t.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={color.inkMute} />
            </Pressable>
          ))}
        </Card>
      </Section>
    </Screen>
  );
}
