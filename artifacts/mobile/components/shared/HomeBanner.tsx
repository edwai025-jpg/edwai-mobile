import { platformShadow } from "@/constants/shadow";
import { Feather } from "@expo/vector-icons";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  DimensionValue,
  Dimensions,
  Linking,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/context/auth";
import { Colors } from "@/constants/colors";
import { SHOW_WEB_PAYMENTS } from "@/constants/storePolicy";
import { getProfilePhotoSource, UsageInfo } from "@/services/api";
import { getBannerUsage } from "@/services/bannerUsage";
import { getBannerTopLayout } from "@/services/bannerTopLayout";
import { BannerBackground } from "@/components/shared/BannerBackground";

const PRIMARY = "#667eea";
/* Gold-orange from the EDUwAI lotus logo — replaces the blue 🆓 emoji */
const FREE_BADGE = ["#f59e0b", "#f97316"] as const;

/* ─── Upgrade Modal ──────────────────────────────────────────────────────── */
export function UpgradeModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  /* Old: if (!SHOW_WEB_PAYMENTS) return null; — popup was web-only. Now also shown in the store apps
     (owner's decision, Dec 2026, aware of App Store 3.1.1/3.1.3 and Play Payments policy review risk). */
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={um.backdrop}>
        <View style={um.card}>
          <Text style={um.emoji}>🚀</Text>
          <Text style={um.title}>Upgrade Your Plan</Text>
          <Text style={um.body}>
            Visit https://eduwai.in/login to explore plans and upgrade your subscription for unlimited questions and premium features.
          </Text>
          {/* Link button removed (text only, no link out — store review). Old:
          <TouchableOpacity style={um.primaryBtn} onPress={() => { Linking.openURL("https://eduwai.in/login").catch(() => {}); onClose(); }}>
            <Text style={um.primaryBtnText}>Open eduwai.in/login →</Text>
          </TouchableOpacity>
          <TouchableOpacity style={um.secondaryBtn} onPress={onClose}>
            <Text style={um.secondaryBtnText}>Close</Text>
          </TouchableOpacity> */}
          <TouchableOpacity style={um.primaryBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={um.primaryBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
const um = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { backgroundColor: Colors.darkCard, borderRadius: 20, borderWidth: 1, borderColor: Colors.darkCardBorder, padding: 28, alignItems: "center", width: "100%" },
  emoji: { fontSize: 44, marginBottom: 12 },
  title: { fontSize: 20, fontFamily: "Inter_700Bold", color: "#fff", marginBottom: 10, textAlign: "center" },
  body: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.darkTextMuted, textAlign: "center", lineHeight: 22, marginBottom: 24 },
  primaryBtn: { backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 32, width: "100%", alignItems: "center", marginBottom: 10 },
  primaryBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },
  secondaryBtn: { paddingVertical: 10 },
  secondaryBtnText: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.darkTextMuted },
});

/* ─── Plan emoji helper ───────────────────────────────────────────────────── */
export function planEmoji(slug?: string | null) {
  if (!slug) return "🆓";
  if (slug === "free") return "🆓";
  if (slug.includes("tier1") || slug.includes("starter") || slug.includes("bronze")) return "🥉";
  if (slug.includes("tier2") || slug.includes("pro") || slug.includes("silver")) return "🥈";
  if (slug.includes("tier3") || slug.includes("premium") || slug.includes("gold")) return "🥇";
  return "💎";
}

/* ─── Banner Area ────────────────────────────────────────────────────────── */
export function HomeBanner({
  usage,
  usageLoading,
  onUpgrade,
  onLogout,
  isDark,
  onToggleTheme,
}: {
  usage: UsageInfo | null;
  usageLoading: boolean;
  onUpgrade: () => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}) {
  const { user, hasPhoto, accessToken, photoRevision } = useAuth();
  const photoKey = `${user?.id}:${photoRevision}`;
  const [photoFailedKey, setPhotoFailedKey] = useState<string | null>(null);
  const showPhoto = !!(hasPhoto && accessToken) && photoFailedKey !== photoKey;
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [phoneNudgeDismissed, setPhoneNudgeDismissed] = useState(true);
  const [payhallVisible, setPayhallVisible] = useState(false);
  const topLayout = getBannerTopLayout(usage?.status, phoneNudgeDismissed, insets.top, Platform.OS);

  // Off-screen tabs must not override the active screen's system indicators.
  useFocusEffect(useCallback(() => {
    if (Platform.OS === "web") return;
    const entry = StatusBar.pushStackEntry({ barStyle: topLayout.statusBarStyle });
    return () => StatusBar.popStackEntry(entry);
  }, [topLayout.statusBarStyle]));

  const displayName = user?.name ?? "Student";
  const nameShort = displayName.split(" ")[0] ?? "Student";
  const initial = (displayName.trim()[0] ?? "S").toUpperCase();

  /* phone nudge */
  useEffect(() => {
    AsyncStorage.getItem("phoneNudgeDismissed").then((v) => {
      const noPhone = !user?.phone;
      const profileComplete = !!user?.profileComplete;
      setPhoneNudgeDismissed(!!v || !noPhone || !profileComplete);
    }).catch(() => setPhoneNudgeDismissed(true));
  }, [user?.phone, user?.profileComplete]);

  const dismissPhoneNudge = () => {
    AsyncStorage.setItem("phoneNudgeDismissed", "1").catch(() => {});
    setPhoneNudgeDismissed(true);
  };

  /* payhall — show when questions exhausted */
  useEffect(() => {
    if (usage && (usage.percent_used ?? 0) >= 100) setPayhallVisible(true);
  }, [usage?.percent_used]);

  const bu = getBannerUsage(usage);
  const pct = Math.max(0, Math.min(100, Number.isFinite(bu.percent) ? bu.percent : 0));
  const barColors = pct >= 90 ? Colors.bannerBarHigh : pct >= 70 ? Colors.bannerBarMid : Colors.bannerBarLow;
  const planLabel = usage?.tier_name ?? usage?.plan_name ?? "Plan";
  const isFreePlan = !usage?.tier_slug || usage.tier_slug === "free";
  /* Upgrade prompt + plans page only where selling is allowed (web). The store apps (Android/iOS)
     may not show plans/prices or link out to pay until in-app purchases exist (App Store 3.1.1,
     Google Play Payments policy), so there the card shows usage only. */
  const showPlansUpsell = isFreePlan && SHOW_WEB_PAYMENTS;

  /* Free card animation: fade + slide between "Free 5/10 Q" and "Upgrade to Pro" */
  const [showPro, setShowPro] = useState(false);
  const proAnim = useRef(new Animated.Value(1)).current;
  const proShift = proAnim.interpolate({ inputRange: [0, 1], outputRange: [5, 0] });
  useEffect(() => {
    // Old: if (!isFreePlan) { ... }  — the animation now runs only where the upgrade prompt is allowed
    if (!showPlansUpsell) { setShowPro(false); proAnim.setValue(1); return; }
    const timer = setInterval(() => {
      Animated.timing(proAnim, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) return;
        setShowPro(p => !p);
        Animated.timing(proAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
      });
    }, 30000); // switch every 30 seconds (was 2200 ms)
    return () => { clearInterval(timer); proAnim.stopAnimation(); };
  }, [showPlansUpsell, proAnim]);

  /* plan menu — positioned under the plan card */
  const planWidgetRef = useRef<View>(null);
  const [planMenu, setPlanMenu] = useState<{ top: number; right: number } | null>(null);
  const openPlanMenu = () => {
    const node = planWidgetRef.current;
    if (!node) { setPlanMenu({ top: insets.top + 120, right: 12 }); return; }
    node.measureInWindow((x, y, width, height) => {
      const screenW = Dimensions.get("window").width;
      setPlanMenu({ top: y + height + 6, right: Math.max(8, screenW - (x + width)) });
    });
  };

  /* reset date — "↺ 2 Jun" format */
  const resetLabel = (() => {
    if (!usage?.period_end) return null;
    try {
      const d = new Date(usage.period_end);
      return "↺ " + d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    } catch { return null; }
  })();

  return (
    <View>
      {/* ── Layer 0: Grace Period Banner (priority 1) ── */}
      {topLayout.alert === "grace_period" && (
        <View style={[bn.grace, { paddingTop: topLayout.alertPaddingTop }]}>
          <View style={bn.graceInner}>
            <View style={{ flex: 1 }}>
              <Text style={bn.graceText}>
                {SHOW_WEB_PAYMENTS ? "⚠️ Your last payment failed. Update your payment method to avoid losing access." : "⚠️ There is an issue with your plan."}
                {usage?.grace_period_ends
                  ? ` (${Math.max(0, Math.ceil((new Date(usage.grace_period_ends).getTime() - Date.now()) / 86400000))} days remaining)`
                  : ""}
              </Text>
            </View>
            {SHOW_WEB_PAYMENTS && <Pressable
              onPress={() => {
                if (usage?.payment_method_update_url) {
                  Linking.openURL(usage.payment_method_update_url).catch(() => {});
                } else {
                  onUpgrade();
                }
              }}
              style={bn.graceCta}
            >
              <Text style={bn.graceCtaText}>
                {usage?.payment_method_update_url ? "Update Card →" : "Resolve Now →"}
              </Text>
            </Pressable>}
          </View>
        </View>
      )}

      {/* ── Layer 0: Past Due Banner (priority 2) ── */}
      {topLayout.alert === "past_due" && (
        <View style={[bn.pastDue, { paddingTop: topLayout.alertPaddingTop }]}>
          <View style={bn.pastDueInner}>
            <View style={{ flex: 1 }}>
              <Text style={bn.pastDueText}>{SHOW_WEB_PAYMENTS ? "⛔ Your account has been downgraded. Questions are now limited. Renew to restore full access." : "⛔ Your account has been downgraded. Questions are now limited."}</Text>
            </View>
            {SHOW_WEB_PAYMENTS && <Pressable onPress={onUpgrade} style={bn.pastDueCta}>
              <Text style={bn.pastDueCtaText}>Restore Access →</Text>
            </Pressable>}
          </View>
        </View>
      )}

      {/* ── Layer 0: Phone Nudge Banner ── */}
      {topLayout.alert === "phone" && (
        <View style={[bn.phone, { paddingTop: topLayout.alertPaddingTop }]}>
          <View style={bn.phoneInner}>
            <Pressable style={{ flex: 1 }} onPress={() => router.push("/(tabs)/profile")}>
              <Text style={bn.phoneText}>
                {SHOW_WEB_PAYMENTS ? "📱 Add your mobile number to enable phone OTP login and faster payments →" : "📱 Add your mobile number to enable phone OTP login →"}{" "}
                <Text style={bn.phoneCta}>My Profile › Account</Text>
              </Text>
            </Pressable>
            <Pressable onPress={dismissPhoneNudge} hitSlop={12} style={bn.phoneDismiss}>
              <Feather name="x" size={14} color="#1e3a5f" />
            </Pressable>
          </View>
        </View>
      )}

      {/* ── Layer 1: Main Nav ── */}
      <LinearGradient
        colors={[...Colors.bannerGradient]}
        locations={[...Colors.bannerGradientLocations]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={nb.shell}
      >
        <BannerBackground />
      <View
        style={[
          nb.nav,
          { paddingTop: topLayout.navPaddingTop },
        ]}
      >
        <View style={nb.navRow}>
          {/* Logo */}
          <View style={nb.logoWrap}>
            <ExpoImage
              source={require("@/assets/images/eduwai-logo.png")}
              style={nb.logo}
              contentFit="contain"
              accessibilityLabel="EDUwAI"
              testID="student-banner-logo"
            />
          </View>

          {/* Divider */}
          <View style={nb.divider} />

          {/* Avatar + Name */}
          <View style={nb.userBlock}>
            <View>
              <LinearGradient
                colors={[...Colors.bannerAvatarHaloGradient]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={nb.avatarHalo} pointerEvents="none"
              />
              <View style={nb.avatarWrap}>
                {showPhoto
                  ? (
                    <ExpoImage
                      source={getProfilePhotoSource(accessToken as string, user?.id, photoRevision)}
                      style={nb.avatarImg}
                      contentFit="cover"
                      cachePolicy="none"
                      recyclingKey={`${user?.id}:${photoRevision}`}
                      onError={() => setPhotoFailedKey(photoKey)}
                    />
                  )
                  : (
                    <LinearGradient colors={[Colors.bannerAvatarFrom, Colors.bannerAvatarTo]} style={[nb.avatarImg, { alignItems: "center", justifyContent: "center" }]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                      <Text style={nb.avatarInitials}>{initial}</Text>
                    </LinearGradient>
                  )
                }
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={nb.userName} numberOfLines={1}>{nameShort}</Text>
              {(user?.email || user?.phone) && (
                <Text style={nb.userSub} numberOfLines={1}>{user?.email || user?.phone}</Text>
              )}
            </View>
          </View>

          {/* Action buttons */}
          <View style={nb.actions}>
            <Pressable style={nb.themeBtn} onPress={onToggleTheme} hitSlop={8} accessibilityRole="button" accessibilityLabel={isDark ? "Switch to light theme" : "Switch to dark theme"}>
              <Text style={nb.themeBtnIcon}>{isDark ? "☀️" : "🌙"}</Text>
            </Pressable>
            <Pressable style={nb.logoutBtn} onPress={onLogout} hitSlop={8} accessibilityRole="button" accessibilityLabel="Log out">
              <Ionicons name="log-out-outline" size={17} color="#fff" />
            </Pressable>
          </View>
        </View>
      </View>

      {/* ── Layer 2: Sub-Row — Board / Class chips hidden; Free plan widget shown (right-aligned) ── */}
      <View style={[nb.subRow, { justifyContent: "flex-end" }]}>
        {/* ── Board + Class chips — hidden for now, uncomment to restore ──
        <View style={nb.chipsGroup}>
          {user?.board ? (
            <View style={nb.chip}>
              <Ionicons name="business-outline" size={10} color="rgba(255,255,255,0.5)" />
              <Text style={nb.chipLabel}>Board: </Text>
              <Text style={nb.chipValue} numberOfLines={1}>{user.board}</Text>
            </View>
          ) : null}
          <View style={nb.chip}>
            <Feather name="book-open" size={10} color="rgba(255,255,255,0.5)" />
            <Text style={nb.chipLabel}>Class: </Text>
            <Text style={nb.chipValue}>{user?.className ?? "Individual"}</Text>
          </View>
        </View>
        ── end Board + Class chips ── */}

        {/* Plan widget + Upgrade */}
        <View style={nb.planGroup}>
          {/* Store apps (Android/iOS), Free plan: the "FREE · 5/10 Q" card is replaced by an "Upgrade"
              button in the PRO gradient; tap opens the Upgrade Your Plan popup (UpgradeModal).
              Previous version: plain text, no tap —
              <View style={nb.planWidget}><Text style={nb.visitText}>Visit eduwai.in</Text></View>
              Web and paid plans keep the usage card below. */}
          {!SHOW_WEB_PAYMENTS && isFreePlan && !usageLoading ? (
            <Pressable onPress={onUpgrade} hitSlop={6} accessibilityRole="button" accessibilityLabel="Upgrade plan">
              <LinearGradient colors={["#667eea", "#a855f7"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={nb.upgradePill}>
                <Text style={nb.upgradePillText}>🚀 Upgrade</Text>
              </LinearGradient>
            </Pressable>
          ) : usageLoading ? (
            <ActivityIndicator size="small" color="rgba(255,255,255,0.5)" />
          ) : usage ? (
            <>
              {/* Old: tap only worked on web (opened the upgrade modal)
              <Pressable style={nb.planWidget} onPress={SHOW_WEB_PAYMENTS ? onUpgrade : undefined} disabled={!SHOW_WEB_PAYMENTS} ...>
              */}
              {/* Previous version: tap opened a Free / Pro dropdown menu (kept below, no longer opened)
              <Pressable ref={planWidgetRef} style={nb.planWidget} onPress={openPlanMenu} ...>
              */}
              {/* Free plan: card animates between "FREE · Free 5/10 Q" and "PRO · Upgrade to Pro"
                  (like the language button); tap goes straight to the subscription page.
                  Store apps: usage only — no animation, no tap, no plans page (see showPlansUpsell).
                  Old: onPress={isFreePlan ? () => router.push("/subscription") : undefined} disabled={!isFreePlan} */}
              <Pressable
                ref={planWidgetRef}
                style={nb.planWidget}
                onPress={showPlansUpsell ? () => router.push("/subscription") : undefined}
                disabled={!showPlansUpsell}
                hitSlop={6}
                accessibilityRole={showPlansUpsell ? "button" : "text"}
                accessibilityLabel={`${planLabel}, ${bu.countLabel} questions used${bu.remaining != null && isFinite(bu.remaining) ? `, ${bu.remaining} remaining` : ""}${showPlansUpsell ? ". Upgrade to Pro" : ""}`}
              >
                {/* Old: <Text style={nb.planEmoji}>{planEmoji(usage.tier_slug)}</Text> — the 🆓 emoji renders blue */}
                {isFreePlan ? (
                  <Animated.View style={{ opacity: proAnim, transform: [{ translateY: proShift }] }}>
                    <LinearGradient colors={showPro ? ["#667eea", "#a855f7"] : [...FREE_BADGE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={nb.freeBadge}>
                      <Text style={nb.freeBadgeText}>{showPro ? "PRO" : "FREE"}</Text>
                    </LinearGradient>
                  </Animated.View>
                ) : (
                  <Text style={nb.planEmoji}>{planEmoji(usage.tier_slug)}</Text>
                )}
                <View style={{ gap: 2 }}>
                  <Animated.View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, minWidth: 84 }, isFreePlan && { opacity: proAnim, transform: [{ translateY: proShift }] }]}>
                    {isFreePlan && showPro ? (
                      <Text style={[nb.planName, { maxWidth: 90 }]} numberOfLines={1}>Upgrade to Pro</Text>
                    ) : (
                      <>
                        {/* Free plan: the FREE badge already says it, so the "Free" name isn't repeated.
                            Old: <Text style={nb.planName} numberOfLines={1}>{planLabel}</Text> (shown for every plan) */}
                        {!isFreePlan && <Text style={nb.planName} numberOfLines={1}>{planLabel}</Text>}
                        <Text style={[nb.planCount, isFreePlan && nb.planCountFree]}>{bu.countLabel}</Text>
                      </>
                    )}
                  </Animated.View>
                  <View style={nb.planBarBg}>
                    <LinearGradient
                      colors={[...barColors]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[nb.planBarFill, { width: `${pct}%` as DimensionValue }]}
                    />
                  </View>
                  {/* Reset date hidden on the plan card: {resetLabel ? <Text style={nb.planReset}>{resetLabel}</Text> : null} */}
                </View>
                {/* <Feather name={planMenu ? "chevron-up" : "chevron-down"} size={12} color="rgba(255,255,255,0.7)" /> */}
                {/* Old: {isFreePlan && <Feather name="chevron-right" ... />} */}
                {showPlansUpsell && <Feather name="chevron-right" size={12} color="rgba(255,255,255,0.7)" />}
              </Pressable>
              {SHOW_WEB_PAYMENTS && <Pressable style={nb.upgradeBtn} onPress={onUpgrade} hitSlop={6} accessibilityRole="button" accessibilityLabel="Upgrade plan">
                <Text style={nb.upgradeBtnText}>Upgrade</Text>
              </Pressable>}
            </>
          ) : null}
        </View>
      </View>
      </LinearGradient>

      {/* ── Plan menu (opens under the plan card) ── */}
      <Modal visible={planMenu !== null} transparent animationType="fade" onRequestClose={() => setPlanMenu(null)}>
        <Pressable style={pm.backdrop} onPress={() => setPlanMenu(null)} accessibilityLabel="Close plans">
          <View style={[pm.menu, { top: planMenu?.top ?? 120, right: planMenu?.right ?? 12 }]} onStartShouldSetResponder={() => true}>
            {/* Free — current plan */}
            <View style={[pm.row, isFreePlan && pm.rowActive]}>
              <LinearGradient colors={[...FREE_BADGE]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={nb.freeBadge}>
                <Text style={nb.freeBadgeText}>FREE</Text>
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={pm.rowTitle}>Free</Text>
                <Text style={pm.rowSub}>
                  {bu.limit ?? "—"} questions{bu.remaining != null ? ` · ${bu.remaining} left` : ""}{resetLabel ? ` · resets ${resetLabel.replace("↺ ", "")}` : ""}
                </Text>
              </View>
              {isFreePlan && <Feather name="check" size={16} color="#fbbf24" />}
            </View>

            {/* Pro */}
            <View style={pm.row}>
              <LinearGradient colors={["#667eea", "#a855f7"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={nb.freeBadge}>
                <Text style={nb.freeBadgeText}>PRO</Text>
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={pm.rowTitle}>Pro</Text>
                <Text style={pm.rowSub}>Unlimited questions & premium features</Text>
              </View>
              {!isFreePlan && <Feather name="check" size={16} color="#fbbf24" />}
            </View>

            {isFreePlan && (
              <Pressable
                onPress={() => { setPlanMenu(null); router.push("/subscription"); }}
                accessibilityRole="button"
                accessibilityLabel="Upgrade to Pro"
                style={({ pressed }) => [pm.upgrade, pressed && { opacity: 0.85 }]}
              >
                <LinearGradient colors={["#667eea", "#764ba2"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
                <Text style={pm.upgradeText}>⭐ Upgrade to Pro</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>

      {/* ── Payhall Banner ── */}
      {payhallVisible && (
        <View style={bn.payhall}>
          <Text style={bn.payhallText}>{SHOW_WEB_PAYMENTS ? "🎯 You've used your last free question. Upgrade to keep learning!" : "🎯 You've used all your free questions for this period."}</Text>
          <View style={bn.payhallActions}>
            {SHOW_WEB_PAYMENTS && <Pressable style={bn.payhallUpgrade} onPress={onUpgrade}>
              <Text style={bn.payhallUpgradeText}>Upgrade Now</Text>
            </Pressable>}
            <Pressable onPress={() => setPayhallVisible(false)} hitSlop={10}>
              <Feather name="x" size={16} color="#92400e" />
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/* Banner styles */
const bn = StyleSheet.create({
  pastDue: { backgroundColor: "#dc2626", paddingBottom: 10, paddingHorizontal: 14 },
  pastDueInner: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  pastDueText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#fff", lineHeight: 19 },
  pastDueCta: { marginLeft: 4, marginTop: 2 },
  pastDueCtaText: { fontSize: 13, fontFamily: "Inter_700Bold", color: "#fff", textDecorationLine: "underline", textAlign: "right" },
  grace: { backgroundColor: "#f59e0b", paddingBottom: 10, paddingHorizontal: 14 },
  graceInner: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  graceText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#451a03", lineHeight: 19 },
  graceCta: { marginLeft: 4, marginTop: 2 },
  graceCtaText: { fontSize: 13, fontFamily: "Inter_700Bold", color: "#451a03", textDecorationLine: "underline" },
  phone: { backgroundColor: "#eff6ff", borderBottomWidth: 1, borderBottomColor: "#bfdbfe", paddingBottom: 10, paddingHorizontal: 14 },
  phoneInner: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  phoneText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "#1e3a5f", lineHeight: 19 },
  phoneCta: { fontFamily: "Inter_700Bold", textDecorationLine: "underline" },
  phoneDismiss: { padding: 4, marginTop: 2 },
  payhall: { backgroundColor: "rgba(245,158,11,0.12)", borderWidth: 1, borderColor: "rgba(245,158,11,0.3)", marginHorizontal: 12, marginTop: 10, borderRadius: 10, padding: 12 },
  payhallText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#fcd34d", lineHeight: 20, marginBottom: 10 },
  payhallActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  payhallUpgrade: { backgroundColor: PRIMARY, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  payhallUpgradeText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
});

/* Nav styles */
const nb = StyleSheet.create({
  shell: { overflow: "hidden", ...platformShadow(Colors.bannerShadow, 0, 4, 1, 12), elevation: 4 },
  nav: { paddingHorizontal: 14, paddingBottom: 12 },
  avatarHalo: { position: "absolute", top: -2, left: -2, right: -2, bottom: -2, borderRadius: 18, opacity: 0.65 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  logoWrap: { width: 58, height: 42, padding: 3, borderRadius: 7, backgroundColor: "#fff", overflow: "hidden", flexShrink: 0 },
  logo: { width: "100%", height: "100%" },
  divider: { width: 1, height: 22, backgroundColor: "rgba(255,255,255,0.2)", marginHorizontal: 4 },
  userBlock: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  avatarWrap: { width: 32, height: 32, borderRadius: 16, overflow: "hidden", borderWidth: 1.5, borderColor: Colors.bannerAvatarBorder },
  avatarImg: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  avatarInitials: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#fff" },
  userName: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#fff", maxWidth: 110 },
  userSub: { fontSize: 10, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.45)", maxWidth: 110 },
  actions: { flexDirection: "row", gap: 6 },
  themeBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.10)", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  themeBtnIcon: { fontSize: 14 },
  logoutBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: "rgba(239,68,68,0.70)", borderWidth: 1, borderColor: "rgba(252,165,165,0.40)", alignItems: "center", justifyContent: "center" },
  subRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" },
  chipsGroup: { flexDirection: "row", gap: 6, flex: 1, minWidth: 0, maxWidth: 140, flexWrap: "wrap" },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: Colors.navChipBg, borderWidth: 1, borderColor: Colors.navChipBorder, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4, maxWidth: "100%" },
  chipLabel: { fontSize: 10, color: "rgba(255,255,255,0.5)", fontFamily: "Inter_400Regular" },
  chipValue: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#fff", flexShrink: 1 },
  planGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  planWidget: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(10,6,40,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  planEmoji: { fontSize: 14 },
  freeBadge: { minWidth: 34, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 3, alignItems: "center", justifyContent: "center" },
  freeBadgeText: { fontSize: 8, fontFamily: "Inter_700Bold", color: "#fff", letterSpacing: 0.5 },
  planName: { fontSize: 9, fontFamily: "Inter_600SemiBold", color: "#fff", maxWidth: 64 },
  planBarBg: { width: 60, height: 5, borderRadius: 2.5, backgroundColor: "rgba(255,255,255,0.18)", overflow: "hidden" },
  planBarFill: { height: "100%", borderRadius: 2.5 },
  planCount: { fontSize: 9, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)" },
  planCountFree: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: "#fff" }, // count is the only text on the Free card
  visitText: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#fff" },
  upgradePill: { flexDirection: "row", alignItems: "center", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" },
  upgradePillText: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#fff", letterSpacing: 0.3 },
  planReset: { fontSize: 9, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.55)" },
  upgradeBtn: { backgroundColor: "rgba(10,6,40,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  upgradeBtnText: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#fff" },
});

/* Plan menu styles */
const pm = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.25)" },
  menu: { position: "absolute", width: 270, backgroundColor: "#1b1240", borderWidth: 1, borderColor: "rgba(167,139,250,0.35)", borderRadius: 12, padding: 8, gap: 4, ...platformShadow("#000", 0, 6, 0.35, 16), elevation: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 8 },
  rowActive: { backgroundColor: "rgba(167,139,250,0.14)" },
  rowTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
  rowSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.65)", marginTop: 1 },
  upgrade: { marginTop: 4, minHeight: 44, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  upgradeText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
