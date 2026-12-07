import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from "react-native";
import type { UsageInfo } from "@/services/api";
import {
  cycleLabel, formatCycleDate, meterAccessibilityLabel, meterBarColor, meterPercent,
  parseBackendDate, tierBadgeColors,
} from "@/services/questionMeter";

/** Compact question meter, matching the web header card (HeaderUsageCard.jsx):
 *  [★ Plan | bar]  |  68/2000 Questions Used  |  Cycle ends 15 Dec
 *  Read-only information: no Upgrade text, no tap target, no plans. */
export function QuestionMeter({ usage, loading, stale }: { usage: UsageInfo | null; loading: boolean; stale: boolean }) {
  const percent = usage ? meterPercent(usage) : 0;
  const width = useRef(new Animated.Value(percent)).current;
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (cancelled) return;
      if (reduce) width.setValue(percent);
      else Animated.timing(width, { toValue: percent, duration: 500, useNativeDriver: false }).start();
    }).catch(() => width.setValue(percent));
    return () => { cancelled = true; };
  }, [percent, width]);

  if (loading && !usage) {
    return (
      <View style={[s.card, s.skeletonCard]} accessibilityLabel="Loading question usage">
        <View style={[s.skeleton, { width: 70, height: 16 }]} />
        <View style={[s.skeleton, { width: 44, height: 16 }]} />
        <View style={[s.skeleton, { width: 44, height: 16 }]} />
      </View>
    );
  }
  if (!usage) {
    return (
      <View style={s.card} accessibilityLabel="Question usage is unavailable right now">
        <Text style={s.caption}>Usage unavailable</Text>
      </View>
    );
  }

  const badge = tierBadgeColors(usage.tier_slug);
  const name = usage.tier_name?.trim() || "Plan";
  const end = parseBackendDate(usage.period_end);

  return (
    <View style={s.card} accessible accessibilityRole="text" accessibilityLabel={meterAccessibilityLabel(usage, stale)}>
      <View style={s.badgeGroup}>
        <View style={[s.badge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
          <Text style={[s.badgeText, { color: badge.text }]} numberOfLines={1}>★ {name}</Text>
        </View>
        <View style={s.track}>
          <Animated.View
            style={[s.fill, {
              backgroundColor: meterBarColor(percent),
              width: width.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"], extrapolate: "clamp" }),
            }]}
          />
        </View>
      </View>
      <View style={s.countGroup}>
        <Text style={s.count}>{usage.questions_used}/{usage.question_limit}</Text>
        <Text style={s.caption}>{stale ? "May be out of date" : "Questions Used"}</Text>
      </View>
      {end && (
        <View style={s.dateGroup}>
          <Text style={s.caption} numberOfLines={1}>{cycleLabel(usage)}</Text>
          <Text style={s.date} numberOfLines={1}>{formatCycleDate(end)}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1,
    backgroundColor: "rgba(120,91,180,0.24)", borderWidth: 1, borderColor: "rgba(196,181,253,0.36)",
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6,
  },
  skeletonCard: { minHeight: 40 },
  skeleton: { borderRadius: 4, backgroundColor: "rgba(255,255,255,0.14)" },
  badgeGroup: { gap: 4, flexShrink: 1 },
  badge: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, maxWidth: 100, alignSelf: "flex-start" },
  badgeText: { fontSize: 12, fontFamily: "Inter_700Bold" },
  track: { height: 6, minWidth: 60, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.2)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
  countGroup: { alignItems: "center" },
  count: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#fff", fontVariant: ["tabular-nums"] },
  caption: { fontSize: 9, fontFamily: "Inter_400Regular", color: "#c4b5fd" },
  dateGroup: { borderLeftWidth: 1, borderLeftColor: "rgba(196,181,253,0.36)", paddingLeft: 8, alignItems: "flex-start" },
  date: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
