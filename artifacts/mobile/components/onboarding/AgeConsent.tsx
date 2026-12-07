import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { AgeGroup, GuardianConsent } from "@/services/api";
import { legalUrls, validateName } from "@/services/onboarding";
import { Field, usePalette } from "./SetupKit";
import { openExternal } from "./ui";

/* Under the DPDP Act 2023 (s.9) anyone under 18 is a child, and a parent or lawful guardian must
   consent before their data is processed. Sign-up asks the age band; under 18 needs a parent's
   name, contact and consent before the profile can be saved. */

export type AgeConsentState = {
  ageGroup: AgeGroup | null;
  guardianName: string;
  guardianContact: string;
  relationship: "parent" | "guardian";
  consented: boolean;
};
export const EMPTY_AGE_CONSENT: AgeConsentState = { ageGroup: null, guardianName: "", guardianContact: "", relationship: "parent", consented: false };
export type AgeConsentErrors = { age?: string; name?: string; contact?: string; consent?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Email, or a phone number of 10–15 digits (spaces, dashes and a leading + allowed). */
export function validateGuardianContact(raw: string): string {
  const v = raw.trim();
  if (!v) return "Enter your parent or guardian's email or mobile number.";
  if (v.includes("@")) return EMAIL.test(v) ? "" : "Enter a valid email address.";
  const digits = v.replace(/[\s-]/g, "");
  return /^\+?\d{10,15}$/.test(digits) ? "" : "Enter a valid email address or mobile number.";
}

export function validateAgeConsent(s: AgeConsentState, studentName: string): AgeConsentErrors {
  if (!s.ageGroup) return { age: "Please tell us your age group to continue." };
  if (s.ageGroup === "18_plus") return {};
  const errors: AgeConsentErrors = {};
  const nameErr = validateName(s.guardianName);
  if (nameErr) errors.name = "Enter your parent or guardian's full name.";
  else if (s.guardianName.trim().toLowerCase() === studentName.trim().toLowerCase()) errors.name = "Enter your parent or guardian's name, not yours.";
  const contactErr = validateGuardianContact(s.guardianContact);
  if (contactErr) errors.contact = contactErr;
  if (!s.consented) errors.consent = "Your parent or guardian needs to tick the consent box.";
  return errors;
}

export function ageConsentPayload(s: AgeConsentState, versions: { terms_version?: string; privacy_notice_version?: string }):
  { age_group?: AgeGroup; guardian_consent?: GuardianConsent } {
  if (!s.ageGroup) return {};
  if (s.ageGroup === "18_plus") return { age_group: "18_plus" };
  return {
    age_group: "under_18",
    guardian_consent: {
      accepted: true,
      guardian_name: s.guardianName.trim().replace(/\s+/g, " "),
      guardian_contact: s.guardianContact.trim(),
      relationship: s.relationship,
      ...versions,
    },
  };
}

export default function AgeConsent({ value, onChange, errors, disabled }: {
  value: AgeConsentState; onChange: (next: AgeConsentState) => void; errors: AgeConsentErrors; disabled: boolean;
}) {
  const c = usePalette();
  const set = (patch: Partial<AgeConsentState>) => onChange({ ...value, ...patch });

  const Choice = ({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID: string }) => (
    <Pressable testID={testID} accessibilityRole="radio" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={[st.choice, { borderColor: selected ? c.accent : c.inputBorder, backgroundColor: selected ? c.chipBg : c.inputBg }]}>
      <View style={[st.radio, { borderColor: selected ? c.accent : c.inputBorder }]}>{selected ? <View style={[st.radioDot, { backgroundColor: c.accent }]} /> : null}</View>
      <Text style={{ color: c.heading, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={st.wrap}>
      <Text style={[st.label, { color: c.heading }]}>How old are you?</Text>
      <View accessibilityRole="radiogroup" style={st.row}>
        <Choice testID="setup-age-under18" label="Under 18" selected={value.ageGroup === "under_18"} onPress={() => set({ ageGroup: "under_18" })} />
        <Choice testID="setup-age-18plus" label="18 or older" selected={value.ageGroup === "18_plus"} onPress={() => set({ ageGroup: "18_plus", consented: false })} />
      </View>
      {errors.age ? <Text accessibilityRole="alert" style={[st.err, { color: c.errText }]}>{errors.age}</Text> : null}

      {value.ageGroup === "under_18" ? (
        <View style={[st.box, { borderColor: errors.consent ? c.errText : c.panelBorder, backgroundColor: c.chipBg }]}>
          <Text style={[st.boxTitle, { color: c.heading }]}>Parent or guardian consent</Text>
          <Text style={{ color: c.text, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
            Indian law needs a parent or guardian to agree before students under 18 use EDUwAI. Please ask them to fill this in.
          </Text>

          <View style={[st.row, { marginBottom: 10 }]}>
            <Choice testID="setup-guardian-parent" label="Parent" selected={value.relationship === "parent"} onPress={() => set({ relationship: "parent" })} />
            <Choice testID="setup-guardian-guardian" label="Legal guardian" selected={value.relationship === "guardian"} onPress={() => set({ relationship: "guardian" })} />
          </View>

          <Field testID="setup-guardian-name" label="Parent or guardian's full name" placeholder="Their name" value={value.guardianName}
            maxLength={101} autoCapitalize="words" editable={!disabled} onChangeText={(t) => set({ guardianName: t })} error={errors.name ?? ""} />
          <Field testID="setup-guardian-contact" label="Their email or mobile number" placeholder="name@example.com or 98765 43210" value={value.guardianContact}
            maxLength={120} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" editable={!disabled}
            onChangeText={(t) => set({ guardianContact: t })} error={errors.contact ?? ""} />

          <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", marginTop: 4 }}>
            <Pressable testID="setup-guardian-consent" accessibilityRole="checkbox" disabled={disabled}
              accessibilityLabel="I am this student's parent or legal guardian, and I agree to the Terms of Service and Privacy Policy and to EDUwAI using my child's data to provide the service."
              accessibilityState={{ checked: value.consented, disabled }} onPress={() => set({ consented: !value.consented })} hitSlop={10} style={st.cbHit}>
              <View style={[st.cb, { borderColor: value.consented ? c.accent : c.inputBorder, backgroundColor: value.consented ? c.accent : c.inputBg }]}>
                {value.consented ? <Feather name="check" size={14} color={c.onAccent} /> : null}
              </View>
            </Pressable>
            <Text style={{ flex: 1, color: c.heading, fontSize: 13, lineHeight: 20, paddingTop: 8 }}>
              I am this student's parent or legal guardian. I agree to the{" "}
              <Text accessibilityRole="link" style={[st.link, { color: c.accent }]} onPress={() => void openExternal(legalUrls.terms)}>Terms of Service</Text>
              {" "}and{" "}
              <Text accessibilityRole="link" style={[st.link, { color: c.accent }]} onPress={() => void openExternal(legalUrls.privacy)}>Privacy Policy</Text>
              , and to EDUwAI using my child's information to provide the service. I can withdraw consent at any time by deleting the account.
            </Text>
          </View>
          {errors.consent ? <Text accessibilityRole="alert" style={[st.err, { color: c.errText }]}>{errors.consent}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { marginTop: 14 },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  choice: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 14, minHeight: 44 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 8, height: 8, borderRadius: 4 },
  box: { marginTop: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  boxTitle: { fontSize: 15, fontWeight: "700", marginBottom: 4 },
  err: { fontSize: 13, marginTop: 6 },
  link: { textDecorationLine: "underline", fontWeight: "600" },
  cbHit: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  cb: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
