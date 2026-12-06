import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";

import { Colors } from "@/constants/colors";
import { useAuth } from "@/context/auth";
import { useLearningSetup } from "@/context/learningSetup";
import { useTheme } from "@/context/theme";
import { LearningSource, learningSetupReady } from "@/services/learningSetup";
import DashboardSetup from "./DashboardSetup";
import LearningSourceChooser from "./LearningSourceChooser";

export default function DashboardEntry({ source, children }: { source: LearningSource; children: React.ReactNode }) {
  const { user } = useAuth();
  const setup = useLearningSetup();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  const visited = useRef(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));

  const navigate = useCallback((mode: LearningSource) => {
    setup.chooseSource(mode);
    router.replace(mode === "own" ? "/(tabs)/my-docs" : "/(tabs)");
  }, [setup.chooseSource, router]);

  useEffect(() => {
    if (!focused) { visited.current = false; return; }
    if (setup.loading || visited.current) return;
    visited.current = true;
    const initial = setup.takeInitialSource();
    if (initial && initial !== source) {
      router.replace(initial === "own" ? "/(tabs)/my-docs" : "/(tabs)");
      return;
    }
    if ((setup.sourceChosen && setup.mode !== source) || (!setup.sourceChosen && source === "own")) {
      setup.chooseSource(source);
    }
  }, [focused, setup.loading, source, setup.sourceChosen, setup.mode, setup.chooseSource, setup.takeInitialSource, router]);

  const ready = setup.status && learningSetupReady(user, source, setup.sourceChosen, setup.status.requires_terms);
  if (!focused) return null;
  if (!setup.loading && !setup.error && ready) return <React.Fragment key={`${user?.id}:${setup.generation}`}>{children}</React.Fragment>;
  const text = isDark ? Colors.white : Colors.gray900;
  const surface = isDark ? Colors.darkCard : Colors.white;
  return <View style={[styles.root, { backgroundColor: isDark ? Colors.darkBg1 : Colors.backgroundGradientStart }]}>
    <KeyboardAwareScrollViewCompat bottomOffset={40} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, {
      paddingTop: (Platform.OS === "web" ? 67 : insets.top) + 16,
      paddingBottom: Math.max(insets.bottom, 34) + 100,
    }]}>
      <View style={styles.header}>
        <Text style={[styles.brand, { color: text }]}>EDUw<Text style={{ color: Colors.warning }}>AI</Text></Text>
        <Text style={{ color: isDark ? Colors.darkTextSub : Colors.gray500 }}>Your learning dashboard</Text>
      </View>
      {setup.loading ? <View style={[styles.notice, { backgroundColor: surface }]} accessibilityRole="progressbar">
        <ActivityIndicator color={Colors.primary} /><Text style={{ color: text }}>Loading your profile setup…</Text>
      </View> : setup.error || !setup.status ? <View style={[styles.notice, { backgroundColor: surface }]} accessibilityRole="alert">
        <Text style={{ color: text }}>{setup.error || "We could not load your profile setup. Please try again."}</Text>
        <Pressable testID="setup-status-retry" accessibilityRole="button" onPress={setup.retry} style={styles.retry}>
          <Text style={{ color: Colors.white }}>Try again</Text>
        </Pressable>
      </View> : !setup.sourceChosen ? <LearningSourceChooser onChoose={navigate} /> : <>
        <View style={styles.switches}>
          {(["curated", "own"] as LearningSource[]).map(mode => <Pressable key={mode}
            accessibilityRole="button" accessibilityState={{ selected: source === mode }}
            onPress={() => navigate(mode)} testID={`setup-source-${mode}`}
            style={[styles.switch, { backgroundColor: source === mode ? Colors.primary : surface }]}>
            <Feather name={mode === "curated" ? "book-open" : "upload"} size={16} color={source === mode ? Colors.white : Colors.primary} />
            <Text style={{ color: source === mode ? Colors.white : text, flexShrink: 1 }}>
              {mode === "curated" ? "EDUwAI Curated Content" : "Use Own Book"}
            </Text>
          </Pressable>)}
        </View>
        <DashboardSetup key={`${user?.id}:${source}`} mode={source} status={setup.status}
          onBack={setup.backToChoices} onSaved={setup.saved} onSwitchOwn={() => navigate("own")} />
      </>}
    </KeyboardAwareScrollViewCompat>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 20, maxWidth: 600, width: "100%", alignSelf: "center" },
  header: { gap: 8 },
  brand: { fontFamily: "Inter_700Bold", fontSize: 26 },
  notice: { padding: 24, borderRadius: 20, gap: 16 },
  retry: { backgroundColor: Colors.primary, minHeight: 44, padding: 12, borderRadius: 12, alignItems: "center" },
  switches: { flexDirection: "row", gap: 8 },
  switch: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48, padding: 10, borderRadius: 12 },
});
