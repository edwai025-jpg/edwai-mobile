import { BlurView } from "expo-blur";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { SymbolView } from "expo-symbols";
import { Feather, Ionicons } from "@expo/vector-icons";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";

import { Colors } from "@/constants/colors";
import { useTheme } from "@/context/theme";
import { useAuth } from "@/context/auth";

const DARK_TAB_BG = "#16213e";
const DARK_ACTIVE = "#a78bfa";
const DARK_INACTIVE = "rgba(255,255,255,0.38)";
const DARK_BORDER = "rgba(102,126,234,0.22)";

function NativeTabLayout() {
  const { isDark } = useTheme();
  const tabActive = isDark ? DARK_ACTIVE : Colors.primary;
  const tabInactive = isDark ? DARK_INACTIVE : Colors.gray400;

  return (
    <NativeTabs
      tintColor={tabActive}
      iconColor={{ default: tabInactive, selected: tabActive }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          sf={{ default: "books.vertical", selected: "books.vertical.fill" }}
        />
        <NativeTabs.Trigger.Label>Textbooks</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="my-docs">
        <NativeTabs.Trigger.Icon
          sf={{ default: "doc.text", selected: "doc.text.fill" }}
        />
        <NativeTabs.Trigger.Label>Own Books</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon
          sf={{ default: "person", selected: "person.fill" }}
        />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { isDark } = useTheme();

  const tabBg = isDark ? DARK_TAB_BG : "#ffffff";
  const tabActive = isDark ? DARK_ACTIVE : Colors.primary;
  const tabInactive = isDark ? DARK_INACTIVE : Colors.gray400;
  const tabBorder = isDark ? DARK_BORDER : Colors.gray200;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: tabActive,
        tabBarInactiveTintColor: tabInactive,
        headerShown: false,
        tabBarStyle: {
          position: "absolute",
          backgroundColor: isIOS ? "transparent" : tabBg,
          borderTopWidth: 1,
          borderTopColor: tabBorder,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={80}
              tint={isDark ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
          ) : isWeb ? (
            <View
              style={[StyleSheet.absoluteFill, { backgroundColor: tabBg }]}
            />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Textbooks",
          tabBarIcon: ({ focused }) => {
            const iconColor = focused ? tabActive : tabInactive;
            return isIOS ? (
              <SymbolView name="books.vertical" tintColor={iconColor} size={22} />
            ) : (
              <Ionicons name="book-outline" size={22} color={iconColor} />
            );
          },
        }}
      />
      <Tabs.Screen
        name="my-docs"
        options={{
          title: "Own Books",
          tabBarIcon: ({ focused }) => {
            const iconColor = focused ? tabActive : tabInactive;
            return isIOS ? (
              <SymbolView name="doc.text" tintColor={iconColor} size={22} />
            ) : (
              <Feather name="upload-cloud" size={22} color={iconColor} />
            );
          },
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ focused }) => {
            const iconColor = focused ? tabActive : tabInactive;
            return isIOS ? (
              <SymbolView name="person" tintColor={iconColor} size={22} />
            ) : (
              <Feather name="user" size={22} color={iconColor} />
            );
          },
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  const { isRestored, isLoggedIn } = useAuth();
  if (!isRestored || !isLoggedIn) return null;
  if (Platform.OS === "ios" && isLiquidGlassAvailable()) {
    return <NativeTabLayout />;
  }
  return <ClassicTabLayout />;
}
