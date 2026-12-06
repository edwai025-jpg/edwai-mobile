import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/context/auth";
import api from "@/services/api";

import { Btn, errorText, Field, Notice, usePalette } from "./SetupKit";

/** Optional missing-contact verification. Each verification is an immediate, independent save. */
export default function SetupContact({ onBusy, disabled }: { onBusy: (b: boolean) => void; disabled: boolean }) {
  const c = usePalette();
  const auth = useAuth();
  const { user, runAuthenticatedRequest, verifyProfilePhone } = auth;
  const verifySetupEmail = auth.verifySetupEmail;
  const missingEmail = !user?.email;
  const missingPhone = !user?.phone;
  const [kind, setKind] = useState<"email" | "phone">(missingEmail ? "email" : "phone");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [reward, setReward] = useState(0);
  const onBusyRef = useRef(onBusy);
  onBusyRef.current = onBusy;
  const alive = useRef(true);
  const lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; onBusyRef.current(false); }; }, []);

  useEffect(() => { onBusyRef.current(sending || checking); }, [sending, checking]);

  const showEmailReward = missingEmail && kind === "email";
  useEffect(() => {
    if (!showEmailReward) return;
    let live = true;
    runAuthenticatedRequest((t) => api.onboarding.getAllowances(t))
      .then((a) => { if (live) setReward(a.eligible_for_email_reward && a.email_reward_questions > 0 ? a.email_reward_questions : 0); })
      .catch(() => { if (live) setReward(0); });
    return () => { live = false; };
  }, [showEmailReward, runAuthenticatedRequest]);

  if (!missingEmail && !missingPhone) return ok ? <Notice tone="success" text={ok} /> : null;

  const reset = () => { setValue(""); setCode(""); setSent(false); setErr(""); setOk(""); };
  const email = value.trim();
  const valid = kind === "email" ? email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) : /^[6-9]\d{9}$/.test(value);

  const send = async () => {
    if (!valid) { setErr(kind === "email" ? "Enter a valid email address." : "Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9."); return; }
    if (lock.current) return;
    lock.current = true;
    setSending(true); setErr(""); setOk("");
    try {
      if (kind === "email") await runAuthenticatedRequest((t) => api.onboarding.sendEmailCode(t, email));
      else await runAuthenticatedRequest((t) => api.profile.sendPhoneOtp(t, `+91${value}`));
      if (alive.current) setSent(true);
    } catch (e) { if (alive.current) setErr(errorText(e, "We could not send the code. Please try again.")); }
    finally { lock.current = false; if (alive.current) setSending(false); }
  };

  const verify = async () => {
    if (lock.current) return;
    lock.current = true;
    setChecking(true); setErr("");
    try {
      if (kind === "email") {
        const r = await verifySetupEmail(email, code);
        if (!alive.current) return;
        setOk(r.rewardQuestionsAwarded > 0
          ? `Email verified and saved. ${r.rewardQuestionsAwarded} bonus questions added.`
          : "Email verified and saved. You can use it to sign in.");
      } else {
        await verifyProfilePhone(`+91${value}`, code);
        if (!alive.current) return;
        setOk("Phone verified and saved. You can use it to sign in.");
      }
      setValue(""); setCode(""); setSent(false);
    } catch (e) { if (alive.current) setErr(errorText(e, "We could not verify that code. Please try again.")); }
    finally { lock.current = false; if (alive.current) setChecking(false); }
  };

  const locked = disabled || sending || checking;
  return (
    <View style={[st.contact, { borderColor: c.panelBorder }]}>
      {missingEmail && missingPhone ? (
        <View style={st.seg} accessibilityRole="radiogroup" accessibilityLabel="Contact type">
          {(["phone", "email"] as const).map((x) => (
            <Pressable key={x} testID={`contact-type-${x}`} accessibilityRole="radio" accessibilityState={{ selected: kind === x, disabled: sent || locked }}
              disabled={sent || locked} onPress={() => { setKind(x); reset(); }}
              style={[st.segBtn, { borderColor: c.inputBorder, backgroundColor: kind === x ? c.accent : "transparent" }]}>
              <Text style={{ color: kind === x ? c.onAccent : c.text, fontWeight: "600" }}>{x === "phone" ? "Phone" : "Email"}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {kind === "email" && reward > 0 ? <Notice tone="info" text={`Verify your email to get ${reward} more questions to try EDUwAI.`} /> : null}
      {kind === "email" ? (
        <Field testID="contact-email" label="Email (optional)" placeholder="name@example.com" value={value} maxLength={254}
          keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
          editable={!sent && !locked} onChangeText={setValue} />
      ) : (
        <Field testID="contact-phone" label="Phone (optional)" prefix="+91" placeholder="10-digit mobile number" value={value} maxLength={10}
          keyboardType="number-pad" autoComplete="tel" editable={!sent && !locked} onChangeText={(t) => setValue(t.replace(/\D/g, ""))} />
      )}
      {sent ? (
        <Field testID="contact-code" label="Verification code" placeholder="6-digit code" value={code} maxLength={6}
          keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" editable={!locked}
          onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} />
      ) : null}
      {err ? <Notice tone="error" text={err} /> : null}
      {ok ? <Notice tone="success" text={ok} /> : null}
      {value || sent || err ? (
        <View style={st.row}>
          {!sent ? (
            <Btn testID="contact-send" variant="ghost" label="Send verification code" busyLabel="Sending…" busy={sending} disabled={locked || !value} onPress={send} />
          ) : (
            <>
              <Btn testID="contact-verify" variant="ghost" label="Verify" busyLabel="Checking…" busy={checking} disabled={locked || code.length < 4} onPress={verify} />
              <Btn testID="contact-resend" variant="quiet" label="Resend code" busyLabel="Sending…" busy={sending} disabled={locked} onPress={send} />
            </>
          )}
          <Btn testID="contact-skip" variant="quiet" label="Skip for now" disabled={locked} onPress={reset} />
        </View>
      ) : null}
    </View>
  );
}


const st = StyleSheet.create({
  contact: { borderTopWidth: 1, paddingTop: 14, marginBottom: 6 },
  seg: { flexDirection: "row", gap: 8, marginBottom: 12 },
  segBtn: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
