import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import AvailableCurricula from "./AvailableCurricula";
import { usePalette } from "./SetupKit";

export default function LearningSourceChooser({ onChoose }: { onChoose: (mode: "curated" | "own") => void }) {
  const c = usePalette();
  const cards = [
    { mode: "curated" as const, icon: "book-open" as const, title: "EDUwAI Curated Content", desc: "Select your board and class to study available material.", bg: c.curatedBg, bd: c.curatedBorder, fg: c.curatedIcon, ibg: c.curatedIconBg },
    { mode: "own" as const, icon: "upload" as const, title: "Upload Your Own Study Material", desc: "Upload a PDF or add a supported video to start learning with AI Assistant.", bg: c.ownBg, bd: c.ownBorder, fg: c.ownIcon, ibg: c.ownIconBg },
  ];
  return (
    <View>
      <View style={[st.panel, { backgroundColor: c.panel, borderColor: c.panelBorder }]}>
        <Text style={[st.eyebrow, { color: c.label }]}>Your learning dashboard</Text>
        <Text accessibilityRole="header" style={[st.title, { color: c.heading }]}>How would you like to start with EDUwAI today?</Text>
        <Text style={[st.sub, { color: c.muted }]}>You can always switch between academic content and Own Material at any time.</Text>
        <View style={{ gap: 12 }}>
          {cards.map((x) => (
            <Pressable key={x.mode} testID={`source-card-${x.mode}`} accessibilityRole="button"
              accessibilityLabel={`${x.title}. ${x.desc} Get started`} onPress={() => onChoose(x.mode)}
              style={({ pressed }) => [st.card, { backgroundColor: x.bg, borderColor: x.bd }, pressed && { transform: [{ scale: 0.985 }] }]}>
              <View style={[st.icon, { backgroundColor: x.ibg }]}><Feather name={x.icon} size={20} color={x.fg} /></View>
              <Text style={[st.cardTitle, { color: c.heading }]}>{x.title}</Text>
              <Text style={[st.cardDesc, { color: c.text }]}>{x.desc}</Text>
              <View style={st.go}>
                <Text style={{ color: x.fg, fontWeight: "700", fontSize: 14 }}>Get started</Text>
                <Feather name="arrow-right" size={16} color={x.fg} />
              </View>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ marginTop: 16 }}><AvailableCurricula /></View>
    </View>
  );
}

const st = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 24, padding: 24, shadowColor: "#1e1b4b", shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "800", marginBottom: 8 },
  sub: { fontSize: 14, lineHeight: 20, marginBottom: 20 },
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 8 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  cardTitle: { fontSize: 18, fontWeight: "700" },
  cardDesc: { fontSize: 14, lineHeight: 20 },
  go: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, minHeight: 28 },
});
