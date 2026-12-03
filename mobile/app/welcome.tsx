import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../src/ui/kit';
import { color, radius, space, type } from '../src/theme';

const SLIDES = [
  {
    image: require('../assets/hero-fitness.jpg'),
    kicker: 'WELCOME TO WEFIT',
    title: 'Your whole fitness life,\nin one app.',
    body: 'Workouts, Nigerian meal plans, trainers, gyms and an AI coach that knows you.',
  },
  {
    image: require('../assets/workout-session.jpg'),
    kicker: 'TRAIN',
    title: 'Plans that fit\nyour level.',
    body: 'Coach Ada builds your workout, then talks you through every set.',
  },
  {
    image: require('../assets/nigerian-meal.jpg'),
    kicker: 'EAT',
    title: 'Jollof can be\npart of the plan.',
    body: 'Track meals you actually eat, hit your macros and order healthy food nearby.',
  },
];

export default function Welcome() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const list = useRef<FlatList>(null);

  // Brand intro: the wordmark rises in, then the content fades up.
  const intro = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(intro, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [intro]);

  // Gentle auto-advance until the member swipes.
  const touched = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      if (touched.current) return;
      setPage((p) => {
        const next = (p + 1) % SLIDES.length;
        list.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 4500);
    return () => clearInterval(t);
  }, []);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const p = Math.round(e.nativeEvent.contentOffset.x / width);
    if (p !== page) setPage(p);
  };

  const fadeUp = {
    opacity: intro,
    transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#06140f' }}>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.kicker}
        onScrollBeginDrag={() => {
          touched.current = true;
        }}
        onMomentumScrollEnd={onScroll}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (
          <View style={{ width, height }}>
            <Image source={item.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
            <LinearGradient
              colors={['rgba(6,20,15,0.35)', 'rgba(6,20,15,0)', 'rgba(6,20,15,0.85)', '#06140f']}
              locations={[0, 0.3, 0.62, 0.85]}
              style={StyleSheet.absoluteFill}
            />
            <Animated.View style={[styles.copy, { bottom: insets.bottom + 210 }, fadeUp]}>
              <Text style={styles.kicker}>{item.kicker}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </Animated.View>
          </View>
        )}
      />

      <Animated.View style={[styles.brand, { top: insets.top + space.lg }, fadeUp]} pointerEvents="none">
        <Image source={require('../assets/icon.png')} style={styles.logo} />
        <Text style={styles.wordmark}>WeFit</Text>
      </Animated.View>

      <Animated.View style={[styles.footer, { paddingBottom: insets.bottom + space.xl }, fadeUp]}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.kicker} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
        <Button label="Get started" icon="arrow-forward" onPress={() => router.push('/auth/sign-up')} />
        <Button label="I already have an account" variant="light" onPress={() => router.push('/auth/sign-in')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { position: 'absolute', left: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { width: 34, height: 34, borderRadius: 10 },
  wordmark: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  copy: { position: 'absolute', left: space.xl, right: space.xl, gap: space.sm },
  kicker: { ...type.caption, color: '#7fe0b8' },
  title: { ...type.hero, color: '#fff' },
  body: { ...type.body, color: 'rgba(255,255,255,0.82)', maxWidth: 340 },
  footer: { position: 'absolute', left: space.xl, right: space.xl, bottom: 0, gap: space.md },
  dots: { flexDirection: 'row', gap: 6, marginBottom: space.sm },
  dot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { width: 22, backgroundColor: color.brand },
});
