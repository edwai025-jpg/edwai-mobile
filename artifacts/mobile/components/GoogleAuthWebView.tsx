import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardController } from "react-native-keyboard-controller";

import { Colors } from "@/constants/colors";
import { parseGoogleAuthRedirectUrl, type GoogleRedirectOutcome } from "@/services/phoneSignupPolicy";

// Exact hostnames the backend redirects to after Google OAuth
const AUTH_DONE_HOSTS = ["edwai-prod-70474.web.app", "eduwai.in"];

// CriOS = Chrome for iOS — serves the standard Google sign-in flow without
// Android-specific deep-link redirects (googlegmail://, etc.) that crash WKWebView.
// On Android, use the standard Chrome UA.
const USER_AGENT =
  Platform.OS === "ios"
    ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.111 Mobile/15E148 Safari/604.1"
    : "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

// Injected into every page after load. Uses window.location.hostname (exact match)
// so Google's consent URL — which contains our redirect domain as a query param —
// never triggers a false positive.
const TOKEN_EXTRACTOR_JS = `
(function() {
  try {
    var hostname = window.location.hostname;
    var knownHosts = ${JSON.stringify(AUTH_DONE_HOSTS)};
    var isAuthDone = knownHosts.some(function(h) { return hostname === h; });
    if (!isAuthDone) return;
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: "auth_redirect",
      url: window.location.href
    }));
  } catch (e) {}
})();
true;
`;

export type GoogleAuthResult = GoogleRedirectOutcome;

type Props = {
  visible: boolean;
  authUrl: string;
  onResult: (result: GoogleAuthResult) => void;
};

export function GoogleAuthWebView({ visible, authUrl, onResult }: Props) {
  const insets = useSafeAreaInsets();
  const [initialLoading, setInitialLoading] = useState(true);
  const handledRef = useRef(false);
  const firstLoadRef = useRef(false);

  // useKeyboardController gives us setEnabled to pause react-native-keyboard-controller.
  // On iOS, when a WKWebView text input gains focus the keyboard controller tries to
  // animate a React Native view — but the focused element lives inside WKWebView (not
  // the RN bridge). That mismatch causes a native crash and Expo restarts the app.
  // Pausing the controller while the modal is open prevents this entirely.
  const { setEnabled: setKeyboardEnabled } = useKeyboardController();

  const finish = (result: GoogleAuthResult) => {
    if (handledRef.current) return;
    handledRef.current = true;
    onResult(result);
  };

  const handleRedirectUrl = (url: string): boolean => {
    const outcome = parseGoogleAuthRedirectUrl(url, AUTH_DONE_HOSTS);
    if (!outcome) return false;
    finish(outcome);
    return true;
  };

  // Primary redirect extraction — runs after each page load via injectedJavaScript
  const handleMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "auth_redirect" && typeof data.url === "string") {
        handleRedirectUrl(data.url);
      }
    } catch {
      // Ignore malformed messages
    }
  };

  const handleNavigationStateChange = (navState: { url?: string }) => {
    if (navState.url) handleRedirectUrl(navState.url);
  };

  const handleShouldStartLoad = (request: { url?: string }) => {
    if (request.url && request.url.startsWith("edwai://")) {
      handleRedirectUrl(request.url);
      return false;
    }
    return true;
  };

  const handleClose = () => finish({ type: "cancel" });
  const handleError = () =>
    finish({ type: "error", message: "Failed to load Google sign-in. Please try again." });

  React.useEffect(() => {
    if (visible) {
      handledRef.current = false;
      firstLoadRef.current = false;
      setInitialLoading(true);
      setKeyboardEnabled(false);
    } else {
      setKeyboardEnabled(true);
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleClose}
    >
      <View style={[s.container, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={s.header}>
          <Pressable onPress={handleClose} style={s.closeBtn} hitSlop={14}>
            <Text style={s.closeTxt}>✕</Text>
          </Pressable>
          <Text style={s.title}>Sign in with Google</Text>
          <View style={s.closeBtn} />
        </View>

        {/* WebView */}
        <WebView
          source={{ uri: authUrl }}
          style={s.webview}
          userAgent={USER_AGENT}
          injectedJavaScript={TOKEN_EXTRACTOR_JS}
          onMessage={handleMessage}
          onNavigationStateChange={handleNavigationStateChange}
          onShouldStartLoadWithRequest={handleShouldStartLoad}
          onLoadEnd={() => {
            if (!firstLoadRef.current) {
              firstLoadRef.current = true;
              setInitialLoading(false);
            }
          }}
          onError={handleError}
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState={false}
        />

        {/* Spinner only during the very first page load */}
        {initialLoading && (
          <View style={s.loadingOverlay}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    backgroundColor: "#fff",
  },
  title: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#111827" },
  closeBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  closeTxt: { fontSize: 16, color: "#6b7280" },
  webview: { flex: 1 },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
});
