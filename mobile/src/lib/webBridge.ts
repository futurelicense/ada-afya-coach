import { SESSION_KEY, WEB_URL } from './supabase';

/**
 * JavaScript injected into embedded web screens before the page loads.
 *
 * - On the WeFit origin only, hands the native session to the web app (same storage key), so the member
 *   is already signed in, and reports any change the web app makes back to
 *   native so both sides keep using the newest refresh token.
 * - Sets `__WEFIT_EMBED__`, which tells the web app to hide its own header,
 *   sidebar, bottom tabs and install prompt.
 * - Shims the Web Share and Speech APIs, which Android's WebView lacks.
 */
export function bridgeScript(sessionJson: string | null): string {
  return `
(function () {
  var KEY = ${JSON.stringify(SESSION_KEY)};
  var post = function (msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  };
  window.__WEFIT_EMBED__ = true;
  window.__WEFIT_NATIVE__ = true;

  // Only the WeFit site gets the session — never Paystack, banks or other pages.
  if (window.location.origin === ${JSON.stringify(new URL(WEB_URL).origin)}) try {
    var initial = ${JSON.stringify(sessionJson)};
    if (initial) window.localStorage.setItem(KEY, initial);
    else window.localStorage.removeItem(KEY);

    var proto = Object.getPrototypeOf(window.localStorage);
    var setItem = proto.setItem;
    var removeItem = proto.removeItem;
    proto.setItem = function (k, v) {
      setItem.apply(this, arguments);
      if (k === KEY) post({ type: 'session', value: String(v) });
    };
    proto.removeItem = function (k) {
      removeItem.apply(this, arguments);
      if (k === KEY) post({ type: 'session', value: null });
    };
  } catch (e) {}

  if (!navigator.share) {
    navigator.share = function (data) {
      post({ type: 'share', title: data && data.title, text: data && data.text, url: data && data.url });
      return Promise.resolve();
    };
  }

  if (!('speechSynthesis' in window)) {
    window.SpeechSynthesisUtterance = function (text) {
      this.text = String(text || '');
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.lang = '';
    };
    window.speechSynthesis = {
      speaking: false,
      pending: false,
      paused: false,
      speak: function (u) {
        post({ type: 'speak', text: u && u.text, rate: u && u.rate, pitch: u && u.pitch, lang: u && u.lang });
      },
      cancel: function () { post({ type: 'speech-stop' }); },
      pause: function () {},
      resume: function () {},
      getVoices: function () { return []; },
      addEventListener: function () {},
      removeEventListener: function () {},
    };
  }
})();
true;
`;
}

export type BridgeMessage =
  | { type: 'session'; value: string | null }
  | { type: 'share'; title?: string; text?: string; url?: string }
  | { type: 'speak'; text?: string; rate?: number; pitch?: number; lang?: string }
  | { type: 'speech-stop' };

const TYPES = new Set(['session', 'share', 'speak', 'speech-stop']);

export function parseBridgeMessage(raw: string): BridgeMessage | null {
  try {
    const msg = JSON.parse(raw);
    if (msg && TYPES.has(msg.type)) return msg as BridgeMessage;
  } catch {
    // Not one of ours.
  }
  return null;
}
