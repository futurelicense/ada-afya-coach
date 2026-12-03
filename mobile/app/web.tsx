import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest, WebViewOpenWindowEvent } from 'react-native-webview/lib/WebViewTypes';
import { SESSION_KEY, supabase, WEB_URL } from '../src/lib/supabase';
import { useMember } from '../src/lib/session';
import { bridgeScript, parseBridgeMessage } from '../src/lib/webBridge';
import { Button } from '../src/ui/kit';
import { color, radius, space, type } from '../src/theme';

const WEB_ORIGIN = new URL(WEB_URL).origin;

/** Schemes the WebView cannot open itself: hand them to Android. */
function isExternalScheme(url: string) {
  return !/^(https?|about|data|blob):/i.test(url);
}

/** Web routes that have a native home: leaving the embedded page for one closes it. */
function isNativeHome(url: string) {
  try {
    const u = new URL(url);
    if (u.origin !== WEB_ORIGIN) return false;
    if (u.searchParams.has('payment') || u.searchParams.has('reference')) return false;
    return u.pathname === '/' || u.pathname === '/dashboard' || u.pathname === '/auth' || u.pathname === '/onboarding';
  } catch {
    return false;
  }
}

/**
 * A part of the WeFit web app (marketplace, community, payments, business
 * workspaces) shown inside the native app, already signed in.
 */
export default function WebScreen() {
  const { path = '/', title = 'WeFit' } = useLocalSearchParams<{ path?: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const { refresh } = useMember();
  const webView = useRef<ComponentRef<typeof WebView>>(null);
  const canGoBack = useRef(false);
  const sawPayment = useRef(false);
  const [sessionJson, setSessionJson] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  // Read the stored session (after making sure it's fresh) before loading the page.
  useEffect(() => {
    void (async () => {
      await supabase.auth.getSession().catch(() => null);
      setSessionJson(await AsyncStorage.getItem(SESSION_KEY));
    })();
  }, []);

  // Only one side may refresh tokens at a time: the web page does it while it's open.
  useFocusEffect(
    useCallback(() => {
      void supabase.auth.stopAutoRefresh();
      return () => {
        void supabase.auth.startAutoRefresh();
        void refresh();
      };
    }, [refresh]),
  );

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current) {
        webView.current?.goBack();
      } else {
        close();
      }
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const onNavigationStateChange = (nav: WebViewNavigation) => {
    canGoBack.current = nav.canGoBack;
    if (nav.url.includes('payment=') || nav.url.includes('reference=')) sawPayment.current = true;
    if (!nav.loading && isNativeHome(nav.url)) {
      // After a payment the web app confirms it, then lands on its dashboard.
      // Give the confirmation a moment to show, then return to the native app.
      setTimeout(close, sawPayment.current ? 2500 : 0);
    }
  };

  const onShouldStartLoadWithRequest = (req: ShouldStartLoadRequest) => {
    if (isExternalScheme(req.url)) {
      void Linking.openURL(req.url).catch(() => {});
      return false;
    }
    return true;
  };

  const onMessage = async (event: { nativeEvent: { data: string; url: string } }) => {
    const msg = parseBridgeMessage(event.nativeEvent.data);
    if (!msg) return;
    if (msg.type === 'session') {
      // Trust session updates only from the WeFit site itself.
      if (!event.nativeEvent.url.startsWith(WEB_ORIGIN)) return;
      if (!msg.value) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        return;
      }
      setSessionJson(msg.value);
      try {
        const s = JSON.parse(msg.value);
        if (s?.access_token && s?.refresh_token) {
          await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
        }
      } catch {
        // Ignore malformed values.
      }
    } else if (msg.type === 'share') {
      const message = [msg.text, msg.url].filter(Boolean).join('\n');
      void Share.share({ title: msg.title, message: message || msg.title || '' }).catch(() => {});
    } else if (msg.type === 'speak' && msg.text) {
      Speech.speak(msg.text, { rate: msg.rate ?? 1, pitch: msg.pitch ?? 1, language: msg.lang || undefined });
    } else if (msg.type === 'speech-stop') {
      void Speech.stop();
    }
  };

  useEffect(() => () => void Speech.stop(), []);

  const uri = `${WEB_URL}${path.startsWith('/') ? path : `/${path}`}`;

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + space.xs }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={close} hitSlop={10} style={styles.headerBtn}>
          <Ionicons name="chevron-back" size={24} color={color.ink} />
        </Pressable>
        <Text style={[type.h3, styles.title]} numberOfLines={1}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reload"
          onPress={() => {
            setFailed(false);
            webView.current?.reload();
          }}
          hitSlop={10}
          style={styles.headerBtn}
        >
          <Ionicons name="refresh" size={21} color={color.inkSoft} />
        </Pressable>
      </View>

      {sessionJson === undefined ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={color.brand} />
        </View>
      ) : (
        <WebView
          ref={webView}
          source={{ uri }}
          style={{ flex: 1, backgroundColor: color.bg }}
          applicationNameForUserAgent="WeFitApp/1.0"
          injectedJavaScriptBeforeContentLoaded={bridgeScript(sessionJson)}
          onMessage={(e) => void onMessage(e)}
          onNavigationStateChange={onNavigationStateChange}
          onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
          setSupportMultipleWindows
          onOpenWindow={(e: WebViewOpenWindowEvent) => {
            void Linking.openURL(e.nativeEvent.targetUrl).catch(() => {});
          }}
          onError={() => setFailed(true)}
          onRenderProcessGone={() => webView.current?.reload()}
          domStorageEnabled
          javaScriptEnabled
          thirdPartyCookiesEnabled
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          pullToRefreshEnabled
          overScrollMode="never"
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <ActivityIndicator size="large" color={color.brand} />
            </View>
          )}
        />
      )}

      {failed && (
        <View style={[StyleSheet.absoluteFill, styles.center, { top: insets.top + 56, padding: space.xxl, gap: space.md }]}>
          <Ionicons name="cloud-offline-outline" size={48} color={color.inkMute} />
          <Text style={[type.h2, { color: color.ink }]}>You’re offline</Text>
          <Text style={[type.body, { color: color.inkSoft, textAlign: 'center' }]}>Check your data or Wi-Fi and try again.</Text>
          <Button
            label="Try again"
            icon="refresh"
            onPress={() => {
              setFailed(false);
              webView.current?.reload();
            }}
            style={{ alignSelf: 'stretch' }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
    backgroundColor: color.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  headerBtn: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: color.ink, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg },
});
