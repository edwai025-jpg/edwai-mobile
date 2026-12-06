import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";

import { SetupColors, SetupPalette } from "@/constants/colors";
import { useTheme } from "@/context/theme";
import { ApiError } from "@/services/api";

export function usePalette(): SetupPalette {
  const { isDark } = useTheme();
  return isDark ? SetupColors.dark : SetupColors.light;
}

export function errorText(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

/** True when a failure carries no HTTP status (network/timeout) and the write may have landed. */
export function isAmbiguous(e: unknown): boolean {
  if (e instanceof ApiError) return e.statusCode === 408 || e.statusCode >= 500 || !e.statusCode;
  return true;
}

export type SelectItem = { id: number; name: string; disabled?: boolean };

/** Themed setup selector (light/dark). Disabled items are announced and cannot be chosen. */
export function SetupSelect({ label, items, selectedId, onSelect, placeholder, disabled, searchable = false }: {
  label: string; items: SelectItem[]; selectedId: number | null; onSelect: (i: SelectItem) => void;
  placeholder: string; disabled?: boolean; searchable?: boolean;
}) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const sel = items.find((i) => i.id === selectedId)?.name;
  const q = query.trim().toLocaleLowerCase();
  const visible = searchable && q ? items.filter((i) => i.name.toLocaleLowerCase().includes(q)) : items;
  const isOpen = open && !disabled;
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={[k.label, { color: c.text }]}>{label}</Text>
      <Pressable
        testID={`select-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${sel ?? placeholder}`}
        accessibilityState={{ expanded: isOpen, disabled: !!disabled }}
        disabled={disabled}
        onPress={() => { setQuery(""); if (isOpen) Keyboard.dismiss(); setOpen((o) => !o); }}
        style={[k.inputWrap, k.selRow, { backgroundColor: c.inputBg, borderColor: isOpen ? c.inputFocus : c.inputBorder }, disabled && { opacity: 0.5 }]}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: sel ? c.heading : c.placeholder }}>{sel ?? placeholder}</Text>
        <Feather name={isOpen ? "chevron-up" : "chevron-down"} size={18} color={c.muted} />
      </Pressable>
      {isOpen ? (
        <View style={[k.dd, { backgroundColor: c.panel, borderColor: c.inputBorder }]}>
          {searchable ? (
            <View style={[k.search, { borderBottomColor: c.panelBorder }]}>
              <Feather name="search" size={16} color={c.muted} />
              <TextInput value={query} onChangeText={setQuery} placeholder="Search..." placeholderTextColor={c.placeholder}
                accessibilityLabel={`Search ${label.toLowerCase()} options`} autoCapitalize="none" autoCorrect={false}
                style={{ flex: 1, minHeight: 44, color: c.heading, fontSize: 14 }} />
            </View>
          ) : null}
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 240 }}>
            {visible.map((i) => {
              const on = i.id === selectedId;
              return (
                <Pressable key={i.id} accessibilityRole="menuitem" accessibilityLabel={i.name}
                  accessibilityState={{ selected: on, disabled: !!i.disabled }} disabled={i.disabled}
                  onPress={() => { setOpen(false); setQuery(""); Keyboard.dismiss(); onSelect(i); }}
                  style={({ pressed }) => [k.opt, { borderBottomColor: c.panelBorder }, (on || pressed) && { backgroundColor: c.chipBg }]}>
                  <Text style={{ flex: 1, fontSize: 14, color: i.disabled ? c.muted : on ? c.chipText : c.heading, fontWeight: on ? "700" : "400" }}>{i.name}</Text>
                  {on ? <Feather name="check" size={16} color={c.accent} /> : i.disabled ? <Feather name="lock" size={14} color={c.muted} /> : null}
                </Pressable>
              );
            })}
            {visible.length === 0 ? <Text style={{ padding: 14, color: c.muted, fontSize: 13 }}>{q ? "No matches found. Try another search." : "No options available."}</Text> : null}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export function Field({ label, error, prefix, testID, ...rest }: TextInputProps & { label: string; error?: string; prefix?: string; testID?: string }) {
  const c = usePalette();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={[k.label, { color: c.text }]}>{label}</Text>
      <View style={[k.inputWrap, { backgroundColor: c.inputBg, borderColor: error ? c.errText : focus ? c.inputFocus : c.inputBorder, borderWidth: focus ? 2 : 1 }]}>
        {prefix ? <Text style={[k.prefix, { color: c.accent, borderRightColor: c.inputBorder }]}>{prefix}</Text> : null}
        <TextInput
          {...rest}
          testID={testID}
          accessibilityLabel={label}
          placeholderTextColor={c.placeholder}
          onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
          style={[k.input, { color: c.heading }, rest.editable === false && { opacity: 0.6 }]}
        />
      </View>
      {error ? <Text accessibilityRole="alert" style={[k.fieldErr, { color: c.errText }]}>{error}</Text> : null}
    </View>
  );
}

export function Btn({ label, busyLabel, busy, disabled, onPress, variant = "primary", icon, testID }: {
  label: string; busyLabel?: string; busy?: boolean; disabled?: boolean; onPress: () => void;
  variant?: "primary" | "ghost" | "quiet"; icon?: React.ComponentProps<typeof Feather>["name"]; testID?: string;
}) {
  const c = usePalette();
  const off = !!busy || !!disabled;
  const primary = variant === "primary";
  const fg = primary ? c.onAccent : c.accent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={busy ? busyLabel ?? label : label}
      accessibilityState={{ disabled: off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        k.btn,
        primary ? { backgroundColor: pressed ? c.accentHover : c.accent } : variant === "ghost" ? { borderWidth: 1, borderColor: c.inputBorder, backgroundColor: pressed ? c.chipBg : "transparent" } : { backgroundColor: pressed ? c.chipBg : "transparent" },
        off && { opacity: 0.5 },
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : null}
      <Text style={[k.btnText, { color: fg }]}>{busy ? busyLabel ?? label : label}</Text>
      {!busy && icon ? <Feather name={icon} size={16} color={fg} /> : null}
    </Pressable>
  );
}

export function Notice({ tone, text, children }: { tone: "error" | "success" | "info"; text?: string; children?: React.ReactNode }) {
  const c = usePalette();
  const map = {
    error: { bg: c.errBg, bd: c.errBorder, fg: c.errText, icon: "alert-circle" as const },
    success: { bg: c.okBg, bd: c.okBorder, fg: c.okText, icon: "check-circle" as const },
    info: { bg: c.chipBg, bd: c.panelBorder, fg: c.chipText, icon: "info" as const },
  }[tone];
  return (
    <View accessibilityRole={tone === "error" ? "alert" : undefined} accessibilityLiveRegion="polite"
      style={[k.notice, { backgroundColor: map.bg, borderColor: map.bd }]}>
      <Feather name={map.icon} size={16} color={map.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 8 }}>
        {text ? <Text style={{ color: map.fg, fontSize: 13, lineHeight: 19 }}>{text}</Text> : null}
        {children}
      </View>
    </View>
  );
}

export function Loading({ text }: { text: string }) {
  const c = usePalette();
  return (
    <View style={k.loading} accessibilityLiveRegion="polite" accessibilityLabel={text}>
      <ActivityIndicator size="small" color={c.accent} />
      <Text style={{ color: c.muted, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

export function Collapsible({ title, open, onToggle, children, testID }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode; testID?: string }) {
  const c = usePalette();
  return (
    <View style={[k.coll, { borderColor: c.panelBorder }]}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title}
        onPress={onToggle} style={k.collHead}>
        <Text style={{ flex: 1, color: c.accent, fontWeight: "600", fontSize: 14 }}>{title}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={c.accent} />
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View> : null}
    </View>
  );
}

export const k = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "600", marginBottom: 6 },
  inputWrap: { flexDirection: "row", alignItems: "center", borderRadius: 12, minHeight: 48 },
  prefix: { paddingHorizontal: 12, fontWeight: "700", fontSize: 14, borderRightWidth: 1, paddingVertical: 12 },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14 },
  fieldErr: { fontSize: 13, marginTop: 6, lineHeight: 18 },
  btn: { minHeight: 48, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  btnText: { fontSize: 15, fontWeight: "700", textAlign: "center", flexShrink: 1 },
  notice: { flexDirection: "row", gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 14 },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  coll: { borderWidth: 1, borderRadius: 14, marginBottom: 14 },
  selRow: { paddingHorizontal: 14, gap: 8 },
  dd: { marginTop: 4, borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderBottomWidth: 1 },
  opt: { minHeight: 46, paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1 },
  collHead: { minHeight: 48, flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
});
