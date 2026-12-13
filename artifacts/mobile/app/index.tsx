import { platformShadow } from "@/constants/shadow";
import { Feather, FontAwesome } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import * as AppleAuthentication from "expo-apple-authentication";
import { GoogleAuthWebView, type GoogleAuthResult } from "@/components/GoogleAuthWebView";
import RightsFooter from "@/components/RightsFooter";
import { APPLE_SIGNIN_ENABLED, SHOW_GOOGLE_LOGIN } from "@/constants/storePolicy";
import { Colors } from "@/constants/colors";
import { useAuth } from "@/context/auth";
import api, { ApiError } from "@/services/api";
import { rememberChallenge, recoverPendingChallenge, resumeChallenge, retryDeadline } from "@/services/otpChallenge";
import {
  isPhoneSignupRequiredError,
  PHONE_SIGNUP_REQUIRED_CODE,
  PHONE_SIGNUP_REQUIRED_MESSAGE,
  validateLoginEmail,
} from "@/services/phoneSignupPolicy";

type LoginTab = "phone" | "email";

type EntryMode = "signup" | "login";

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; error?: string }>();
  const insets = useSafeAreaInsets();
  const { loginWithGoogleToken, loginWithApple } = useAuth();
  const [appleLoading, setAppleLoading] = useState(false);
  const initialPhoneNotice = params.error === PHONE_SIGNUP_REQUIRED_CODE;
  const [mode, setMode] = useState<EntryMode>(
    initialPhoneNotice || params.mode === "signup" ? "signup" : "login",
  );
  const [activeTab, setActiveTab] = useState<LoginTab>("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showGoogleAuth, setShowGoogleAuth] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [phoneSignupNotice, setPhoneSignupNotice] = useState(initialPhoneNotice);
  const [sendRetryAt, setSendRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!sendRetryAt) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [sendRetryAt]);
  useEffect(() => {
    if (params.error === PHONE_SIGNUP_REQUIRED_CODE) {
      setMode("signup");
      setActiveTab("phone");
      setErrorMsg("");
      setSendRetryAt(0);
      setPhoneSignupNotice(true);
    } else if (params.mode === "signup") {
      setMode("signup");
      setActiveTab("phone");
    } else if (params.mode === "login") {
      setMode("login");
    }
  }, [params.error, params.mode]);
  const cooldown = Math.max(0, Math.ceil((sendRetryAt - now) / 1000));

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;
  const canSend = cooldown === 0 && (activeTab === "phone" ? phone.length === 10 : email.trim().length > 0);

  const authBusy = loading || googleLoading || appleLoading || showGoogleAuth;
  const showSocial = mode === "login";

  const triggerPhoneSignupRequired = () => {
    setMode("signup");
    setActiveTab("phone");
    setErrorMsg("");
    setSendRetryAt(0);
    setPhoneSignupNotice(true);
    if (typeof router.setParams === "function") {
      router.setParams({ mode: "signup", error: PHONE_SIGNUP_REQUIRED_CODE });
    }
  };

  const changeMode = (next: EntryMode) => {
    if (authBusy || next === mode) return;
    setMode(next);
    setActiveTab("phone");
    setErrorMsg("");
    setPhoneSignupNotice(false);
    setSendRetryAt(0);
    if (typeof router.setParams === "function") {
      router.setParams({ mode: next, error: undefined });
    }
  };

  const switchMethod = (next: LoginTab) => {
    if (authBusy || mode !== "login") return;
    setActiveTab(next);
    setErrorMsg("");
    setPhoneSignupNotice(false);
    setSendRetryAt(0);
  };

  const handleHome = async () => {
    try {
      await Linking.openURL("https://eduwai.in/");
    } catch {
      Alert.alert("Unable to open website", "Please try opening https://eduwai.in/ in your browser.");
    }
  };

  const validatePhone = () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length !== 10) return "Please enter a valid 10-digit phone number";
    if (!/^[6-9]/.test(digits)) return "Phone number must start with 6, 7, 8, or 9";
    return null;
  };

  const validateEmail = () => validateLoginEmail(email);

  const handleSendOTP = async () => {
    if (authBusy || !canSend) return;
    setErrorMsg("");
    if (activeTab === "phone") {
      const err = validatePhone();
      if (err) { setErrorMsg(err); return; }
    } else {
      const err = validateEmail();
      if (err) { setErrorMsg(err); return; }
    }

    setLoading(true);
    const recipient = activeTab === "phone" ? `+91${phone.replace(/\D/g, "")}` : email.trim();
    try {
      if (!resumeChallenge(activeTab, recipient)) {
        const response = activeTab === "phone"
          ? await api.auth.sendPhoneOtp(recipient) : await api.auth.sendEmailOtp(recipient);
        rememberChallenge(activeTab, recipient, response);
      }
      setPhoneSignupNotice(false);
      router.push("/otp");
    } catch (e) {
      if (isPhoneSignupRequiredError(e)) {
        triggerPhoneSignupRequired();
        return;
      }
      if (recoverPendingChallenge(activeTab, recipient, e)) { router.push("/otp"); return; }
      const deadline = retryDeadline(e);
      if (deadline) { setSendRetryAt(deadline); setNow(Date.now()); }
      let msg = "Something went wrong. Please try again.";
      if (e instanceof ApiError) {
        msg = e.message;
      } else if (e instanceof TypeError && String(e.message).toLowerCase().includes("fetch")) {
        msg = "Network error — check your connection and try again.";
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleApple = async () => {
    setErrorMsg("");
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!cred.identityToken) throw new Error("Apple did not return an identity token.");
      setAppleLoading(true);
      const fullName = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(" ") || null;
      const { profileComplete } = await loginWithApple({
        identity_token: cred.identityToken,
        authorization_code: cred.authorizationCode ?? null,
        full_name: fullName,
        email: cred.email ?? null,
      });
      router.replace("/(tabs)");
    } catch (e: unknown) {
      if ((e as { code?: string })?.code === "ERR_REQUEST_CANCELED") return;
      setErrorMsg(e instanceof ApiError ? e.message : "Apple sign-in failed. Please try again.");
    } finally {
      setAppleLoading(false);
    }
  };

  const handleGoogle = () => {
    if (loading || googleLoading) return;
    if (Platform.OS === "web") {
      Linking.openURL(api.googleAuthUrl);
      return;
    }
    setErrorMsg("");
    setShowGoogleAuth(true);
  };

  const handleGoogleResult = async (result: GoogleAuthResult) => {
    setShowGoogleAuth(false);
    if (result.type === "cancel") return;
    if (result.type === "phone_signup_required") {
      triggerPhoneSignupRequired();
      return;
    }
    if (result.type === "error") {
      setErrorMsg(result.message ?? "Google sign-in failed. Please try again.");
      return;
    }
    if (result.type === "success" && result.token) {
      setGoogleLoading(true);
      try {
        await loginWithGoogleToken(result.token, result.refreshToken ?? "", result.profileComplete ?? false);
        router.replace("/(tabs)");
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : "Google sign-in failed. Please try again.";
        setErrorMsg(msg);
      } finally {
        setGoogleLoading(false);
      }
    }
  };

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: topInset + 12 }]}>
        <Pressable
          testID="login-home"
          accessibilityRole="link"
          accessibilityLabel="Home — open EDUwAI website in browser"
          onPress={handleHome}
          style={({ pressed }) => [styles.homeButton, pressed && { opacity: 0.7 }]}
        >
          <Feather name="home" size={17} color={Colors.gray600} />
          <Text style={styles.homeText}>Home</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingTop: 12, paddingBottom: bottomInset + 72 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.column}>
            <Image
              source={require("@/assets/images/eduwai-logo.png")}
              style={styles.logo}
              contentFit="contain"
              accessibilityLabel="EDUwAI"
              testID="login-logo"
            />
            <Text style={styles.subtitle}>
              <Text style={styles.subtitleDark}>AI Assistant </Text>
              <Text style={styles.subtitleMuted}>for </Text>
              <Text style={styles.subtitleAccent}>Indian Exam Preparation</Text>
            </Text>

            <View style={styles.modeRow} accessibilityRole="tablist">
              {(["signup", "login"] as EntryMode[]).map((m) => {
                const selected = mode === m;
                return (
                  <Pressable
                    key={m}
                    testID={`login-mode-${m}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected, disabled: authBusy }}
                    accessibilityLabel={m === "signup" ? "Sign up" : "Login"}
                    disabled={authBusy}
                    onPress={() => changeMode(m)}
                    style={({ pressed }) => [styles.modeTab, selected && styles.modeTabActive, pressed && !selected && { opacity: 0.8 }]}
                  >
                    <Text style={[styles.modeText, selected && styles.modeTextActive]}>
                      {m === "signup" ? "Sign up" : "Login"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {phoneSignupNotice && (
              <View
                style={styles.noticeBanner}
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                testID="login-phone-signup-notice"
              >
                <Feather name="info" size={15} color={Colors.authNoticeText} style={{ marginTop: 1 }} />
                <Text style={styles.noticeText}>{PHONE_SIGNUP_REQUIRED_MESSAGE}</Text>
              </View>
            )}

            {activeTab === "phone" ? (
              <>
                <Text style={styles.label} testID="login-label-phone" nativeID="login-label-phone">Phone number</Text>
                <View style={[styles.phoneRow, !!errorMsg && styles.inputError]}>
                  <View style={styles.phonePrefix}>
                    <Feather name="phone" size={15} color={Colors.primary} />
                    <Text style={styles.phonePrefixText}>+91</Text>
                  </View>
                  <TextInput
                    testID="login-phone-input"
                    accessibilityLabel="Phone number"
                    accessibilityLabelledBy="login-label-phone"
                    style={styles.phoneInput}
                    placeholder="10-digit phone number"
                    placeholderTextColor={Colors.placeholder}
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    editable={!authBusy}
                    value={phone}
                    onChangeText={(t) => { setPhone(t.replace(/\D/g, "").slice(0, 10)); setErrorMsg(""); }}
                    maxLength={10}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={styles.label} testID="login-label-email" nativeID="login-label-email">Email address</Text>
                <View style={[styles.emailRow, !!errorMsg && styles.inputError]}>
                  <Feather name="mail" size={16} color={Colors.gray400} style={styles.emailIcon} />
                  <TextInput
                    testID="login-email-input"
                    accessibilityLabel="Email address"
                    accessibilityLabelledBy="login-label-email"
                    style={styles.emailInput}
                    placeholder="Enter your email address"
                    placeholderTextColor={Colors.placeholder}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="send"
                    editable={!authBusy}
                    onBlur={() => {
                      if (email.trim()) {
                        const err = validateEmail();
                        if (err) setErrorMsg(err);
                      }
                    }}
                    onSubmitEditing={() => { if (canSend && !authBusy) handleSendOTP(); }}
                    value={email}
                    onChangeText={(t) => { setEmail(t); setErrorMsg(""); }}
                  />
                </View>
              </>
            )}

            {!!errorMsg && (
              <View style={styles.errorBanner} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="login-error">
                <Feather name="alert-circle" size={14} color={Colors.authErrorText} />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}
            {cooldown > 0 && <Text accessibilityLiveRegion="polite" style={styles.errorText}>
              Try again in {Math.floor(cooldown / 60)}:{String(cooldown % 60).padStart(2, "0")}
            </Text>}

            <Pressable
              testID="login-send-otp"
              accessibilityRole="button"
              accessibilityLabel={loading ? "Sending OTP" : "Send OTP"}
              accessibilityState={{ disabled: !canSend || authBusy, busy: loading }}
              style={({ pressed }) => [styles.sendBtn, (!canSend || authBusy) && styles.sendBtnDisabled, pressed && canSend && { opacity: 0.85 }]}
              onPress={handleSendOTP}
              disabled={!canSend || authBusy}
            >
              {loading ? (
                <View style={styles.sendInner}>
                  <ActivityIndicator size="small" color={Colors.white} />
                  <Text style={styles.sendBtnText}>Sending…</Text>
                </View>
              ) : (
                <View style={styles.sendInner}>
                  <Text style={styles.sendBtnText}>Send OTP</Text>
                  <Feather name="arrow-right" size={16} color={Colors.white} />
                </View>
              )}
            </Pressable>

            {mode === "login" && (
              <View style={styles.altRow}>
                <Text style={styles.altOr}>or</Text>
                <Pressable
                  testID="login-alternate-method"
                  accessibilityRole="button"
                  accessibilityLabel={activeTab === "phone" ? "Use email instead" : "Use phone instead"}
                  accessibilityState={{ disabled: authBusy }}
                  disabled={authBusy}
                  onPress={() => switchMethod(activeTab === "phone" ? "email" : "phone")}
                  hitSlop={6}
                  style={({ pressed }) => [styles.altBtn, pressed && { opacity: 0.6 }, authBusy && { opacity: 0.5 }]}
                >
                  <Feather name={activeTab === "phone" ? "mail" : "phone"} size={15} color={Colors.primary} />
                  <Text style={styles.altText}>{activeTab === "phone" ? "use email" : "use phone"}</Text>
                </Pressable>
              </View>
            )}

            {showSocial && (APPLE_SIGNIN_ENABLED || SHOW_GOOGLE_LOGIN) && <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.orLine} />
            </View>}

            {showSocial && APPLE_SIGNIN_ENABLED && (
              <AppleAuthentication.AppleAuthenticationButton
                testID="login-apple"
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={12}
                style={[styles.appleBtn, authBusy && { opacity: 0.6 }]}
                onPress={authBusy ? () => {} : handleApple}
              />
            )}

            {showSocial && SHOW_GOOGLE_LOGIN && <Pressable
              testID="login-google"
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              accessibilityState={{ disabled: authBusy, busy: googleLoading }}
              style={({ pressed }) => [styles.googleBtn, (pressed || authBusy) && { opacity: 0.6 }]}
              onPress={handleGoogle}
              disabled={authBusy}
            >
              {googleLoading ? (
                <ActivityIndicator size="small" color={Colors.gray700} />
              ) : (
                <FontAwesome name="google" size={18} color={Colors.authGoogleRed} />
              )}
              <Text style={styles.googleBtnText}>Continue with Google</Text>
            </Pressable>}

            <View style={styles.trustRow}>
              <Feather name="shield" size={14} color={Colors.success} />
              <Text style={styles.trustText}>Evaluated by trusted teachers  {"\u00B7"}</Text>
              <View style={styles.flag} accessible={false}>
                <View style={[styles.flagBand, { backgroundColor: Colors.authFlagSaffron }]} />
                <View style={[styles.flagBand, styles.flagMid]}><View style={styles.flagChakra} /></View>
                <View style={[styles.flagBand, { backgroundColor: Colors.authFlagGreen }]} />
              </View>
              <Text style={styles.trustText}>Made in India</Text>
            </View>
            <RightsFooter />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Google OAuth WebView — intercepts https://edwai-prod-70474.web.app redirect */}
      <GoogleAuthWebView
        visible={showGoogleAuth}
        authUrl={api.googleAuthUrl}
        onResult={handleGoogleResult}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  appleBtn: { height: 50, width: "100%", marginBottom: 12 },
  root: { flex: 1, backgroundColor: Colors.authBg },
  topBar: { paddingHorizontal: 20, paddingBottom: 8 },
  homeButton: {
    alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8,
    minHeight: 44, paddingHorizontal: 14, borderRadius: 14,
    borderWidth: 1, borderColor: Colors.gray200, backgroundColor: Colors.gray50,
  },
  homeText: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.gray600 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, justifyContent: "center" },
  column: { width: "100%", maxWidth: 420, alignSelf: "center" },
  logo: { width: 170, height: 124, alignSelf: "center", marginBottom: 10 },
  subtitle: { textAlign: "center", fontSize: 14, marginBottom: 26 },
  subtitleDark: { color: Colors.authInk, fontFamily: "Inter_500Medium" },
  subtitleMuted: { color: Colors.gray400, fontFamily: "Inter_500Medium" },
  subtitleAccent: { color: Colors.authAccent, fontFamily: "Inter_500Medium" },
  modeRow: { flexDirection: "row", gap: 12, marginBottom: 22 },
  modeTab: {
    flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center",
    borderRadius: 12, borderWidth: 1.5, borderColor: Colors.gray200, backgroundColor: Colors.gray50,
  },
  modeTabActive: {
    backgroundColor: Colors.primary, borderColor: Colors.primary,
    ...platformShadow(Colors.primary, 0, 3, 0.25, 6), elevation: 3,
  },
  modeText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.gray700 },
  modeTextActive: { color: Colors.white },
  label: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: Colors.gray700, marginBottom: 8 },
  inputError: { borderColor: Colors.authErrorBorder },
  errorBanner: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: Colors.authErrorBg, borderWidth: 1, borderColor: Colors.authErrorBorder,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 14,
  },
  errorText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.authErrorText, lineHeight: 18 },
  noticeBanner: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: Colors.authNoticeBg, borderWidth: 1, borderColor: Colors.authNoticeBorder,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 14,
  },
  noticeText: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.authNoticeText, lineHeight: 19 },
  altRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6, marginTop: -6, marginBottom: 14 },
  altOr: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.gray500 },
  altBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 6 },
  altText: { fontSize: 14, fontFamily: "Inter_500Medium", color: Colors.primary },
  flag: { width: 18, height: 12, borderRadius: 2, overflow: "hidden", borderWidth: 0.5, borderColor: Colors.gray200 },
  flagBand: { flex: 1 },
  flagMid: { backgroundColor: Colors.white, alignItems: "center", justifyContent: "center" },
  flagChakra: { width: 3, height: 3, borderRadius: 2, backgroundColor: Colors.authFlagChakra },
  phoneRow: {
    flexDirection: "row", borderWidth: 1, borderColor: Colors.gray200,
    borderRadius: 12, backgroundColor: Colors.white, marginBottom: 16, overflow: "hidden",
  },
  phonePrefix: {
    paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8, borderRightWidth: 1,
    borderRightColor: Colors.gray200, backgroundColor: Colors.primaryUltraLight,
  },
  phonePrefixText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.primary },
  phoneInput: { flex: 1, minHeight: 52, paddingHorizontal: 14, fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.gray900 },
  emailRow: {
    flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: Colors.gray200,
    borderRadius: 14, backgroundColor: Colors.white, paddingHorizontal: 14, marginBottom: 16,
  },
  emailIcon: { marginRight: 10 },
  emailInput: {
    flex: 1, minHeight: 52, fontSize: 15,
    fontFamily: "Inter_400Regular", color: Colors.gray900,
  },
  sendBtn: {
    minHeight: 52, borderRadius: 14, backgroundColor: Colors.primary, alignItems: "center",
    justifyContent: "center", marginBottom: 22,
  },
  sendBtnDisabled: { backgroundColor: Colors.authDisabled },
  sendInner: { flexDirection: "row", alignItems: "center", gap: 6 },
  sendBtnText: { color: Colors.white, fontSize: 15, fontFamily: "Inter_600SemiBold" },
  orRow: { flexDirection: "row", alignItems: "center", marginBottom: 22 },
  orLine: { flex: 1, height: 1, backgroundColor: Colors.gray200 },
  orText: { marginHorizontal: 12, fontSize: 11, letterSpacing: 1, color: Colors.gray400, fontFamily: "Inter_600SemiBold" },
  googleBtn: {
    minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    borderWidth: 1.5, borderColor: Colors.gray200, borderRadius: 14, backgroundColor: Colors.white, marginBottom: 28,
  },
  googleBtnText: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.gray800 },
  trustRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, flexWrap: "wrap" },
  trustText: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.gray400 },
});
