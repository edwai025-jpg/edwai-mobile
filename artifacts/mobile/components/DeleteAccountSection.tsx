import { Feather } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { DELETE_CONFIRM_WORD, isDeleteConfirmed, type DeleteOutcome } from "@/services/accountDeletion";

/** "Danger Zone" from the web Profile → Account tab: a collapsed entry that expands an inline
 *  confirmation. Type DELETE exactly, then Delete Account. Cancel before sending makes no request. */
export default function DeleteAccountSection({ isDark, onDelete, onSignOutHere, onFocusInput }: {
  isDark: boolean;
  /** Runs the single DELETE request; resolves with the outcome. On "deleted" the parent signs out. */
  onDelete: () => Promise<DeleteOutcome>;
  /** Local sign-out on this phone, offered when the result is uncertain. */
  onSignOutHere: () => void;
  onFocusInput?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Exclude<DeleteOutcome, { kind: "deleted" }> | null>(null);
  const [localErr, setLocalErr] = useState("");
  const inFlight = useRef(false);
  const confirmed = isDeleteConfirmed(typed);

  const c = isDark
    ? { bg: "rgba(239,68,68,0.10)", border: "rgba(239,68,68,0.30)", heading: "#f87171", warn: "#fca5a5",
        inputBg: "#1f2937", inputText: "#ffffff", placeholder: "#9ca3af", cancelBg: "#374151", cancelText: "#f3f4f6" }
    : { bg: "#fef2f2", border: "#fecaca", heading: "#dc2626", warn: "#991b1b",
        inputBg: "#ffffff", inputText: "#111827", placeholder: "#9ca3af", cancelBg: "#e5e7eb", cancelText: "#1f2937" };

  const cancel = () => { setOpen(false); setTyped(""); setLocalErr(""); setResult(null); };

  const submit = async () => {
    if (inFlight.current) return;
    if (!confirmed) { setLocalErr(`Please type ${DELETE_CONFIRM_WORD} to confirm`); return; }
    inFlight.current = true; setBusy(true); setLocalErr(""); setResult(null);
    try {
      const outcome = await onDelete();
      if (outcome.kind !== "deleted") setResult(outcome);
    } finally {
      inFlight.current = false; setBusy(false);
    }
  };

  return (
    <View style={[st.box, { backgroundColor: c.bg, borderColor: c.border }]}>
      <Text accessibilityRole="header" style={[st.heading, { color: c.heading }]}>Danger Zone</Text>

      {!open ? (
        <Pressable testID="delete-account-open" accessibilityRole="button" accessibilityLabel="Delete my account permanently"
          onPress={() => setOpen(true)} hitSlop={6} style={({ pressed }) => [st.openRow, pressed && { opacity: 0.7 }]}>
          <Feather name="trash-2" size={16} color={c.heading} />
          <Text style={[st.openText, { color: c.heading }]}>Delete my account permanently</Text>
        </Pressable>
      ) : (
        <View>
          <Text style={[st.warn, { color: c.warn }]}>
            This will permanently delete your account and all associated data. Type {DELETE_CONFIRM_WORD} to confirm.
          </Text>
          <TextInput
            testID="delete-account-input"
            value={typed}
            onChangeText={(t) => { setTyped(t); setLocalErr(""); }}
            placeholder={`Type ${DELETE_CONFIRM_WORD} to confirm`}
            placeholderTextColor={c.placeholder}
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            editable={!busy}
            onFocus={onFocusInput}
            accessibilityLabel={`Type ${DELETE_CONFIRM_WORD} in capital letters to confirm deleting your account`}
            style={[st.input, { backgroundColor: c.inputBg, color: c.inputText }]}
          />
          <View style={st.row}>
            <Pressable testID="delete-account-cancel" accessibilityRole="button" accessibilityLabel="Cancel"
              onPress={cancel} style={({ pressed }) => [st.btn, { backgroundColor: c.cancelBg }, pressed && { opacity: 0.8 }]}>
              <Text style={[st.btnText, { color: c.cancelText }]}>Cancel</Text>
            </Pressable>
            <Pressable testID="delete-account-confirm" accessibilityRole="button"
              accessibilityLabel={busy ? "Deleting account" : "Delete Account"}
              accessibilityState={{ disabled: busy || !confirmed, busy }}
              disabled={busy || !confirmed} onPress={submit}
              style={({ pressed }) => [st.btn, st.deleteBtn, (busy || !confirmed) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}>
              {busy ? <ActivityIndicator size="small" color="#fff" style={{ marginRight: 6 }} /> : null}
              <Text style={[st.btnText, { color: "#ffffff" }]}>{busy ? "Deleting..." : "Delete Account"}</Text>
            </Pressable>
          </View>
          {busy ? <Text style={[st.note, { color: c.warn }]}>Please keep the app open until this finishes.</Text> : null}
        </View>
      )}

      {localErr || result ? (
        <View accessibilityRole="alert" style={[st.errBox, { borderColor: c.border }]}>
          <Text style={[st.errText, { color: c.heading }]}>{localErr || result?.message}</Text>
          {result?.kind === "uncertain" ? (
            <Pressable testID="delete-account-signout-here" accessibilityRole="button" onPress={onSignOutHere} hitSlop={6} style={{ marginTop: 8 }}>
              <Text style={[st.link, { color: c.heading }]}>Sign out on this phone</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  box: { marginTop: 24, padding: 16, borderRadius: 8, borderWidth: 1 },
  heading: { fontSize: 14, fontWeight: "600", marginBottom: 10 },
  openRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  openText: { fontSize: 14, fontWeight: "600", textDecorationLine: "underline" },
  warn: { fontSize: 14, lineHeight: 20, marginBottom: 10 },
  input: { borderWidth: 1, borderColor: "rgba(239,68,68,0.5)", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, marginBottom: 12 },
  row: { flexDirection: "row", gap: 12 },
  btn: { flex: 1, minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", flexDirection: "row", paddingHorizontal: 12 },
  deleteBtn: { backgroundColor: "#ef4444" },
  btnText: { fontSize: 14, fontWeight: "600" },
  note: { fontSize: 12, marginTop: 8 },
  errBox: { marginTop: 12, padding: 10, borderRadius: 8, borderWidth: 1, backgroundColor: "rgba(239,68,68,0.08)" },
  errText: { fontSize: 13, lineHeight: 19 },
  link: { fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
});
