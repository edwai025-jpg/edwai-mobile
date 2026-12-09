import { Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/context/auth";
import api, { SetupOption, SetupStatus } from "@/services/api";

import AvailableCurricula from "./AvailableCurricula";
import { Btn, Collapsible, errorText, Field, isAmbiguous, Loading, Notice, SetupSelect, usePalette } from "./SetupKit";
import SetupContact from "./SetupContact";
import AgeConsent, { AgeConsentErrors, ageConsentPayload, EMPTY_AGE_CONSENT, validateAgeConsent } from "./AgeConsent";
import { isFieldRejection, readAgeAnswer, rememberAgeAnswer, withoutAgeFields } from "@/services/ageConsentStore";
import { openExternal } from "./ui";
import { legalUrls, validateName } from "@/services/onboarding";

type Props = {
  mode: "own" | "curated";
  status: SetupStatus;
  onBack: () => void;
  onSaved: (learningTermsSaved: boolean) => void;
  onSwitchOwn: () => void;
};

const TERMS_ERR = "Please agree to the terms and privacy notice to continue.";

export { validateName };
export function normalizeName(raw: string) { return raw.trim().replace(/\s+/g, " "); }

export default function DashboardSetup({ mode, status, onBack, onSaved, onSwitchOwn }: Props) {
  const c = usePalette();
  const auth = useAuth();
  const { user } = auth;
  const saveSetupProfile = auth.saveSetupProfile;

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(user?.name ?? "");
  const [nameTouched, setNameTouched] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [termsErr, setTermsErr] = useState("");
  const [termsSaved, setTermsSaved] = useState(false);
  const [alert, setAlert] = useState("");
  const [saving, setSaving] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  const [ageConsent, setAgeConsent] = useState(EMPTY_AGE_CONSENT);
  const [ageErrors, setAgeErrors] = useState<AgeConsentErrors>({});
  const [ageSaved, setAgeSaved] = useState(false);
  const [ageKnownHere, setAgeKnownHere] = useState<boolean | null>(null);
  const saveLock = useRef(false);
  /* Already answered on this phone (the server may not keep it yet): don't ask again. */
  useEffect(() => {
    let alive = true;
    void readAgeAnswer(user?.id).then(a => { if (alive) setAgeKnownHere(!!a); });
    return () => { alive = false; };
  }, [user?.id]);
  /* Ask the age band (and parent consent if under 18) until the account has one. */
  const needsAge = !user?.ageGroup && !ageSaved && ageKnownHere !== true;

  const requiresTerms = status.requires_terms && !termsSaved;
  const nameErr = validateName(name);
  const firstName = normalizeName(user?.name ?? "").split(" ")[0];
  const busy = saving || contactBusy;

  const termsPayload = () => requiresTerms
    ? { learning_terms: { accepted: true as const, terms_version: status.terms_version, privacy_notice_version: status.privacy_notice_version } }
    : {};

  const checkProfile = (): boolean => {
    setNameTouched(true);
    if (nameErr) return false;
    if (requiresTerms && !agreed) { setTermsErr(TERMS_ERR); return false; }
    setTermsErr("");
    if (needsAge) {
      const errs = validateAgeConsent(ageConsent, name);
      setAgeErrors(errs);
      if (Object.keys(errs).length) return false;
    }
    return true;
  };

  const save = async (extra: { state_id?: number; board_id?: number; class_id?: number; medium_id?: number }) => {
    if (saveLock.current) throw new Error("Your profile is already being saved.");
    saveLock.current = true;
    try {
      const agePayload = needsAge
        ? ageConsentPayload(ageConsent, { terms_version: status.terms_version, privacy_notice_version: status.privacy_notice_version })
        : {};
      const payload = { full_name: normalizeName(name), ...extra, ...termsPayload(), ...agePayload };
      let result;
      try {
        result = await saveSetupProfile(payload);
      } catch (e) {
        // Backend not updated for the new fields yet: it refused the whole save, so nothing was
        // stored. Save the profile without them; the answer is kept on the phone and sent later.
        if (!agePayload.age_group || !isFieldRejection(e)) throw e;
        result = await saveSetupProfile(withoutAgeFields(payload));
      }
      if (agePayload.age_group) {
        setAgeSaved(true);
        if (!result.user.ageGroup && user?.id !== undefined) {
          await rememberAgeAnswer(user.id, { age_group: agePayload.age_group, guardian_consent: agePayload.guardian_consent });
        }
      }
      if (result.learningTermsSaved) setTermsSaved(true);
      return result;
    } finally { saveLock.current = false; }
  };

  const saveOwn = async () => {
    if (!checkProfile()) return;
    setSaving(true); setAlert("");
    try { const r = await save({}); onSaved(r.learningTermsSaved); }
    catch (e) { setAlert(errorText(e, "We could not save your profile. Please try again.")); }
    finally { setSaving(false); }
  };

  const useOwnBooks = async () => {
    if (!checkProfile()) return;
    setSaving(true); setAlert("");
    try {
      const r = await save({});
      onSwitchOwn();
      if (r.learningTermsSaved) onSaved(true);
    } catch (e) { setAlert(errorText(e, "We could not save your profile. Please try again.")); }
    finally { setSaving(false); }
  };

  const ownFallback = mode === "own" && !requiresTerms && !validateName(user?.name ?? "");

  return (
    <View style={[st.shell, { backgroundColor: c.bg }]}>
      <View style={[st.shape, { backgroundColor: c.shape, top: -40, right: -50 }]} pointerEvents="none" />
      <View style={[st.shape, { backgroundColor: c.shape, bottom: 60, left: -70, width: 140, height: 140 }]} pointerEvents="none" />
      <View style={[st.accent, { backgroundColor: c.accent }]} />
      <View style={{ padding: 16 }}>
        <Text style={[st.eyebrow, { color: c.label }]}>EDUwAI · learning setup</Text>
        <Text accessibilityRole="header" style={[st.hello, { color: c.heading }]}>
          {firstName ? `Welcome, ${firstName}` : "Start with what works for you"}
        </Text>
        <Text style={[st.side, { color: c.muted }]}>
          Less setup. More learning. Your choice stays yours. You can switch to your own material without starting over.
        </Text>

        <View style={[st.panel, { backgroundColor: c.panel, borderColor: c.panelBorder }]}>
          {alert ? <Notice tone="error" text={alert} /> : null}

          {/* Step 1 is kept mounted (hidden) during step 2 so the draft survives Back to profile. */}
          <View style={step === 1 ? undefined : st.hidden}>
            {ownFallback ? (
              <>
                <Text style={[st.stepLabel, { color: c.label }]}>Your materials, your way</Text>
                <Text accessibilityRole="header" style={[st.h, { color: c.heading }]}>Continue with your material</Text>
              </>
            ) : (
              <>
                <Text style={[st.stepLabel, { color: c.label }]}>{mode === "curated" ? "Step 1/2 — Profile" : "One Quick Step"}</Text>
                <Text accessibilityRole="header" style={[st.h, { color: c.heading }]}>What should we call you?</Text>
                <Text style={[st.p, { color: c.text }]}>Please enter your full name. Adding another contact is optional.</Text>
                {mode === "curated" ? <Text style={[st.p, { color: c.muted }]}>Complete both steps, then save your profile together on step 2.</Text> : null}
              </>
            )}
            <Field testID="setup-full-name" label="Full name" placeholder="Your name" value={name} maxLength={101}
              autoComplete="name" textContentType="name" autoCapitalize="words" editable={!busy}
              onChangeText={setName} onBlur={() => setNameTouched(true)} error={nameTouched ? nameErr : ""} />

            <SetupContact onBusy={setContactBusy} disabled={saving} />

            {needsAge ? (
              <AgeConsent value={ageConsent} errors={ageErrors} disabled={busy}
                onChange={(next) => { setAgeConsent(next); setAgeErrors({}); }} />
            ) : null}

            {requiresTerms ? (
              <Agreement checked={agreed} error={termsErr} disabled={busy}
                onToggle={() => { setAgreed((v) => !v); setTermsErr(""); }} />
            ) : null}

            <View style={st.actions}>
              {mode === "curated" ? (
                <Btn testID="setup-next" label="Next: Academic curriculum" icon="arrow-right" disabled={busy || !!nameErr}
                  onPress={() => { if (checkProfile()) { setAlert(""); setStep(2); } }} />
              ) : (
                <Btn testID="setup-save-own" label={ownFallback ? "Continue to my materials" : "Save and continue"} busyLabel="Saving…"
                  busy={saving} disabled={contactBusy || !!nameErr} onPress={saveOwn} />
              )}
              <Btn testID="setup-back-choices" variant="quiet" label="Back to choices" icon="corner-up-left" disabled={busy} onPress={onBack} />
            </View>
          </View>

          {mode === "curated" ? (
            <View style={step === 2 ? undefined : st.hidden}>
              <CurriculumStep
                active={step === 2}
                saving={saving}
                contactBusy={contactBusy}
                onBackToProfile={() => setStep(1)}
                onUseOwn={useOwnBooks}
                validateProfile={checkProfile}
                stateInit={user?.stateId ?? null}
                boardInit={user?.boardId ?? null}
                classInit={user?.classId ?? null}
                mediumInit={user?.mediumId ?? null}
                onFinal={async (sel) => {
                  if (!checkProfile()) { setStep(1); return; }
                  setSaving(true); setAlert("");
                  try { const r = await save(sel); onSaved(r.learningTermsSaved); }
                  catch (e) { setAlert(errorText(e, "We could not save your profile. Please try again.")); }
                  finally { setSaving(false); }
                }}
                onPartialSave={async (sel) => {
                  const r = await save(sel);
                  onSaved(r.learningTermsSaved);
                }}
              />
            </View>
          ) : null}
        </View>

        <Text style={[st.note, { color: c.muted }]}>Your setup is tied to this signed-in account. No new account will be created.</Text>
      </View>
    </View>
  );
}

/* ---------------- Agreement ---------------- */

function Agreement({ checked, onToggle, error, disabled }: { checked: boolean; onToggle: () => void; error: string; disabled: boolean }) {
  const c = usePalette();
  const [linkErr, setLinkErr] = useState("");
  const open = (url: string, what: string) => {
    setLinkErr("");
    void openExternal(url).then((ok) => { if (!ok) setLinkErr(`We could not open the ${what}. Please try again.`); });
  };
  return (
    <View style={[st.agree, { borderColor: error ? c.errText : c.panelBorder, backgroundColor: c.chipBg }]}>
      <Text style={[st.p, { color: c.text, marginBottom: 8 }]}>Please take a moment to review and agree before continuing.</Text>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Pressable testID="setup-terms-checkbox" accessibilityRole="checkbox" disabled={disabled}
          accessibilityLabel="I agree to the Terms of Service and acknowledge the Privacy Policy."
          accessibilityState={{ checked, disabled }} onPress={onToggle} hitSlop={10} style={st.cbHit}>
          <View style={[st.cb, { borderColor: checked ? c.accent : c.inputBorder, backgroundColor: checked ? c.accent : c.inputBg }]}>
            {checked ? <Feather name="check" size={14} color={c.onAccent} /> : null}
          </View>
        </Pressable>
        <Text style={{ flex: 1, color: c.heading, fontSize: 14, lineHeight: 21, paddingTop: 10 }}>
          I agree to the{" "}
          <Text accessibilityRole="link" style={{ color: c.accent, textDecorationLine: "underline", fontWeight: "600" }} onPress={() => open(legalUrls.terms, "Terms of Service")}>Terms of Service</Text>
          {" "}and acknowledge the{" "}
          <Text accessibilityRole="link" style={{ color: c.accent, textDecorationLine: "underline", fontWeight: "600" }} onPress={() => open(legalUrls.privacy, "Privacy Policy")}>Privacy Policy</Text>.
        </Text>
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: c.errText, fontSize: 13, marginTop: 6 }}>{error}</Text> : null}
      {linkErr ? <Text accessibilityRole="alert" style={{ color: c.errText, fontSize: 13, marginTop: 6 }}>{linkErr}</Text> : null}
    </View>
  );
}

/* ---------------- Curated step 2 ---------------- */

type Sel = { state_id: number; board_id: number; class_id?: number; medium_id?: number };

function CurriculumStep(props: {
  active: boolean; saving: boolean; contactBusy: boolean;
  onBackToProfile: () => void; onUseOwn: () => void; validateProfile: () => boolean;
  stateInit: number | null; boardInit: number | null; classInit: number | null; mediumInit: number | null;
  onFinal: (sel: Required<Sel>) => Promise<void>;
  onPartialSave: (sel: Sel) => Promise<void>;
}) {
  const c = usePalette();
  const { requestCurriculum } = useAuth();
  const [stateId, setStateId] = useState<number | null>(props.stateInit);
  const [boardId, setBoardId] = useState<number | null>(props.boardInit);
  const [classId, setClassId] = useState<number | null>(props.classInit);
  const [mediumId, setMediumId] = useState<number | null>(props.mediumInit);
  const [states, setStates] = useState<SetupOption[]>([]);
  const [boards, setBoards] = useState<SetupOption[]>([]);
  const [classes, setClasses] = useState<SetupOption[]>([]);
  const [catKey, setCatKey] = useState<string | null>(null);
  const [catLoading, setCatLoading] = useState(false);
  const [catErr, setCatErr] = useState("");
  const [mediums, setMediums] = useState<SetupOption[]>([]);
  const [medKey, setMedKey] = useState<string | null>(null);
  const [medLoading, setMedLoading] = useState(false);
  const [medErr, setMedErr] = useState("");
  const catGen = useRef(0);
  const medGen = useRef(0);
  const started = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; catGen.current++; medGen.current++; };
  }, []);

  const loadCat = useCallback((s: number | null, b: number | null) => {
    const g = ++catGen.current;
    setCatLoading(true); setCatErr(""); setCatKey(null);
    api.onboarding.getCatalogue(s ?? undefined, b ?? undefined).then((cat) => {
      if (g !== catGen.current) return;
      const st_ = cat.states ?? [];
      const bd = s != null ? cat.boards ?? [] : [];
      const cl = s != null && b != null ? cat.classes ?? [] : [];
      setStates(st_); setBoards(bd); setClasses(cl);
      setStateId((p) => (p != null && st_.some((x) => x.id === p) ? p : null));
      setBoardId((p) => (p != null && bd.some((x) => x.id === p) ? p : null));
      setClassId((p) => (p != null && cl.some((x) => x.id === p && (x.ready_count ?? 0) > 0) ? p : null));
      setCatKey(`${s ?? ""}-${b ?? ""}`);
    }).catch((e) => {
      if (g !== catGen.current) return;
      setCatErr(errorText(e, "We could not load the choices."));
    }).finally(() => { if (g === catGen.current) setCatLoading(false); });
  }, []);

  useEffect(() => {
    if (!props.active || started.current) return;
    started.current = true;
    loadCat(props.stateInit, props.stateInit != null ? props.boardInit : null);
  }, [props.active, props.stateInit, props.boardInit, loadCat]);

  // If a prefilled board was dropped after load, a state-only reload is needed for board choices; the scoped key handles readiness.
  const scopeKey = `${stateId ?? ""}-${boardId ?? ""}`;
  useEffect(() => {
    if (catKey == null || catLoading || catErr) return;
    if (catKey !== scopeKey) loadCat(stateId, boardId);
  }, [catKey, catLoading, catErr, scopeKey, stateId, boardId, loadCat]);

  const catReady = catKey === scopeKey && !catLoading && !catErr;
  const classScopeReady = catReady && stateId != null && boardId != null;
  const classKey = classScopeReady && classId != null ? `${scopeKey}-${classId}` : null;

  const loadMed = useCallback((key: string, cid: number) => {
    const g = ++medGen.current;
    setMedLoading(true); setMedErr(""); setMedKey(null); setMediums([]);
    api.data.getMediumsForClass(cid).then((list) => {
      if (g !== medGen.current) return;
      if (!Array.isArray(list)) { setMedErr("We could not load the mediums. The response was not valid."); return; }
      const m: SetupOption[] = list;
      setMediums(m);
      setMediumId((p) => (p != null && m.some((x) => x.id === p) ? p : null));
      setMedKey(key);
    }).catch((e) => {
      if (g !== medGen.current) return;
      setMedErr(errorText(e, "We could not load the mediums."));
    }).finally(() => { if (g === medGen.current) setMedLoading(false); });
  }, []);

  useEffect(() => {
    if (!classKey || classId == null) { medGen.current++; setMediums([]); setMedKey(null); setMedLoading(false); setMedErr(""); return; }
    loadMed(classKey, classId);
  }, [classKey, classId, loadMed]);

  // request state
  const [boardReqOpen, setBoardReqOpen] = useState(false);
  const [boardReqName, setBoardReqName] = useState("");
  const [boardReqClass, setBoardReqClass] = useState("");
  const [boardReqBusy, setBoardReqBusy] = useState(false);
  const [boardReqMsg, setBoardReqMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [classReqOpen, setClassReqOpen] = useState(false);
  const [classReqName, setClassReqName] = useState("");
  const [classReqBusy, setClassReqBusy] = useState(false);
  const [classReqMsg, setClassReqMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [partial, setPartial] = useState<{ sel: Sel; saved: boolean; err: string } | null>(null);
  const [partialBusy, setPartialBusy] = useState(false);
  const confirmed = useRef(new Set<string>());
  const ambiguous = useRef(new Set<string>());
  const reqLock = useRef(false);
  const AMBIG = "We could not confirm whether this request was received, so it will not be sent again from here. Please contact EDUwAI support to check, or use your own books meanwhile.";

  const clearRequests = () => {
    setBoardReqMsg(null); setClassReqMsg(null); setPartial(null); setBoardReqOpen(false); setClassReqOpen(false);
  };

  const chooseState = (id: number) => {
    setStateId(id); setBoardId(null); setClassId(null); setMediumId(null); setBoards([]); setClasses([]);
    clearRequests(); loadCat(id, null);
  };
  const chooseBoard = (id: number) => {
    setBoardId(id); setClassId(null); setMediumId(null); setClasses([]);
    setClassReqMsg(null); setPartial(null); setClassReqOpen(false); loadCat(stateId, id);
  };
  const chooseClass = (id: number) => { setClassId(id); setMediumId(null); };

  const submitBoardReq = async () => {
    const bn = boardReqName.trim();
    if (!bn || stateId == null) { setBoardReqMsg({ tone: "error", text: "Please enter the board or university name." }); return; }
    const key = `b|${stateId}|${bn.toLowerCase()}|${boardReqClass.trim().toLowerCase()}`;
    if (confirmed.current.has(key)) { setBoardReqMsg({ tone: "success", text: "We already received this request. EDUwAI will work to make material available." }); return; }
    if (ambiguous.current.has(key)) { setBoardReqMsg({ tone: "error", text: AMBIG }); return; }
    if (reqLock.current) return;
    reqLock.current = true;
    setBoardReqBusy(true); setBoardReqMsg(null);
    try {
      const r = await requestCurriculum({ state_id: stateId, board_id: null, board_name: bn, class_name_requested: boardReqClass.trim() || null });
      if (!r || r.success !== true) { ambiguous.current.add(key); if (alive.current) setBoardReqMsg({ tone: "error", text: AMBIG }); return; }
      confirmed.current.add(key);
      if (!alive.current) return;
      setBoardReqMsg({ tone: "success", text: "Thanks, your request has been sent. EDUwAI will work to make material for this board available. You can use your own books meanwhile." });
    } catch (e) {
      if (isAmbiguous(e)) ambiguous.current.add(key);
      if (alive.current) setBoardReqMsg({ tone: "error", text: isAmbiguous(e) ? AMBIG : errorText(e, "We could not send your request. Please try again.") });
    } finally { reqLock.current = false; if (alive.current) setBoardReqBusy(false); }
  };

  const runPartial = async (sel: Sel) => {
    if (reqLock.current) return false;
    reqLock.current = true;
    setPartialBusy(true);
    try { await props.onPartialSave(sel); if (alive.current) setPartial({ sel, saved: true, err: "" }); return true; }
    catch (e) { if (alive.current) setPartial({ sel, saved: false, err: errorText(e, "We could not save your profile.") }); return false; }
    finally { reqLock.current = false; if (alive.current) setPartialBusy(false); }
  };

  const submitClassReq = async () => {
    const cn = classReqName.trim();
    if (!cn) { setClassReqMsg({ tone: "error", text: "Please enter the class or level you need." }); return; }
    if (stateId == null || boardId == null) return;
    if (!props.validateProfile()) { setClassReqMsg({ tone: "error", text: "Please complete your name and agreement on the Profile step first." }); return; }
    const key = `c|${stateId}|${boardId}|${cn.toLowerCase()}`;
    const sel: Sel = { state_id: stateId, board_id: boardId };
    if (ambiguous.current.has(key)) { setClassReqMsg({ tone: "error", text: AMBIG }); return; }
    if (reqLock.current) return;
    if (!confirmed.current.has(key)) {
      reqLock.current = true;
      setClassReqBusy(true); setClassReqMsg(null);
      try {
        const bName = boards.find((b) => b.id === boardId)?.name ?? null;
        const r = await requestCurriculum({ state_id: stateId, board_id: boardId, board_name: bName, class_name_requested: cn });
        if (!r || r.success !== true) {
          ambiguous.current.add(key);
          if (alive.current) setClassReqMsg({ tone: "error", text: AMBIG });
          return;
        }
        confirmed.current.add(key);
      } catch (e) {
        if (isAmbiguous(e)) ambiguous.current.add(key);
        if (alive.current) setClassReqMsg({ tone: "error", text: isAmbiguous(e) ? AMBIG : errorText(e, "We could not submit your class request. Please try again.") });
        return;
      } finally {
        reqLock.current = false;
        if (alive.current) setClassReqBusy(false);
      }
    }
    if (!alive.current) return;
    const saved = await runPartial(sel);
    if (!alive.current) return;
    setClassReqMsg({ tone: "success", text: saved
      ? "Your class request has been recorded. Your profile is saved too."
      : "Your class request has been recorded. You can retry saving your profile below." });
  };

  const selClass = classes.find((x) => x.id === classId);
  const classReady = !!selClass && (selClass.ready_count ?? 0) > 0;
  const mediumReady = classKey != null && medKey === classKey && !medLoading && !medErr && mediums.some((m) => m.id === mediumId);
  const busy = props.saving || props.contactBusy || boardReqBusy || classReqBusy || partialBusy;
  const canSave = !busy && catReady && classReady && mediumReady;

  return (
    <View>
      <Text style={[st.stepLabel, { color: c.label }]}>Step 2/2 — Academic curriculum</Text>
      <Text accessibilityRole="header" style={[st.h, { color: c.heading }]}>Choose your curriculum</Text>
      <Text style={[st.p, { color: c.text }]}>
        EDUwAI organises curated material by state, board and class. If yours is missing, you can request it below.
      </Text>
      <AvailableCurricula compact />

      {catErr ? (
        <Notice tone="error" text={catErr}>
          <Btn testID="catalogue-retry" variant="ghost" label="Retry loading choices" icon="refresh-cw" onPress={() => loadCat(stateId, boardId)} />
        </Notice>
      ) : null}
      {catLoading ? <Loading text="Loading choices…" /> : null}

      <SetupSelect label="State or region" placeholder="Select a state or region" items={states} selectedId={stateId} searchable
        disabled={busy || catLoading || states.length === 0} onSelect={(i) => chooseState(i.id)} />
      <SetupSelect label="Education board" placeholder="Select a board" items={boards} selectedId={boardId}
        disabled={busy || catLoading || stateId == null || !catReady || boards.length === 0} onSelect={(i) => chooseBoard(i.id)} />

      {stateId != null && catReady ? (
        <Collapsible testID="board-request-toggle" title="Can’t find your board or university?" open={boardReqOpen} onToggle={() => setBoardReqOpen((v) => !v)}>
          {boards.length === 0 ? <Text style={[st.p, { color: c.muted }]}>No boards are listed for this state yet.</Text> : null}
          <Field testID="board-request-name" label="Board or university name" placeholder="Enter the board or university" value={boardReqName}
            onChangeText={(t) => { setBoardReqName(t); setBoardReqMsg(null); }} editable={!boardReqBusy} />
          <Field testID="board-request-class" label="Class or level (optional)" placeholder="For example, Class 11" value={boardReqClass}
            onChangeText={(t) => { setBoardReqClass(t); setBoardReqMsg(null); }} editable={!boardReqBusy} />
          {boardReqMsg ? <Notice tone={boardReqMsg.tone} text={boardReqMsg.text} /> : null}
          <Btn testID="board-request-submit" variant="ghost" label="Request this board" busyLabel="Sending…" busy={boardReqBusy}
            disabled={busy || !boardReqName.trim()} onPress={submitBoardReq} />
        </Collapsible>
      ) : null}

      <SetupSelect label="Class or level" placeholder="Select an available class" selectedId={classId}
        items={classes.map((x) => ({ id: x.id, name: (x.ready_count ?? 0) > 0 ? `${x.name} (${x.ready_count} ready)` : `${x.name} (not ready yet)`, disabled: (x.ready_count ?? 0) <= 0 }))}
        disabled={busy || !classScopeReady || classes.length === 0}
        onSelect={(i) => {
          const opt = classes.find((x) => x.id === i.id);
          if (!opt || (opt.ready_count ?? 0) <= 0) return;
          chooseClass(i.id);
        }} />
      {classScopeReady && classes.length === 0 ? <Text style={[st.p, { color: c.muted }]}>No classes with material are listed for this board yet. You can request your class below.</Text> : null}
      {classScopeReady && classes.some((x) => (x.ready_count ?? 0) <= 0) ? <Text style={[st.hint, { color: c.muted }]}>Classes marked “not ready yet” cannot be selected.</Text> : null}

      {classScopeReady ? (
        <Collapsible testID="class-request-toggle" title="Can’t find your class?" open={classReqOpen} onToggle={() => setClassReqOpen((v) => !v)}>
          <Field testID="class-request-name" label="Class or level you need" placeholder="For example, Class 11" value={classReqName}
            onChangeText={(t) => { setClassReqName(t); if (!partial) setClassReqMsg(null); }} editable={!classReqBusy && !partial} />
          {classReqMsg ? <Notice tone={classReqMsg.tone} text={classReqMsg.text} /> : null}
          {partial && !partial.saved ? (
            <Notice tone="error" text={partial.err}>
              <Btn testID="partial-save-retry" variant="ghost" label="Retry profile save" busyLabel="Saving…" busy={partialBusy}
                disabled={busy} onPress={async () => {
                  if (!props.validateProfile()) return;
                  const ok = await runPartial(partial.sel);
                  if (ok) setClassReqMsg({ tone: "success", text: "Your class request has been recorded. Your profile is saved too." });
                }} />
            </Notice>
          ) : null}
          {!partial ? (
            <Btn testID="class-request-submit" variant="ghost" label="Submit class" busyLabel="Submitting…" busy={classReqBusy || partialBusy}
              disabled={busy || !classReqName.trim()} onPress={submitClassReq} />
          ) : null}
        </Collapsible>
      ) : null}

      <SetupSelect label="Medium of instruction" placeholder="Select a medium" items={mediums} selectedId={mediumId}
        disabled={busy || !classKey || medKey !== classKey || medLoading || mediums.length === 0} onSelect={(i) => setMediumId(i.id)} />
      {classId == null ? <Text style={[st.hint, { color: c.muted }]}>Select your class to see its mediums.</Text> : null}
      {medLoading ? <Loading text="Loading mediums…" /> : null}
      {medErr ? (
        <Notice tone="error" text={medErr}>
          <Btn testID="mediums-retry" variant="ghost" label="Retry loading mediums" icon="refresh-cw"
            onPress={() => { if (classKey && classId != null) loadMed(classKey, classId); }} />
        </Notice>
      ) : null}
      {classKey && medKey === classKey && !medLoading && mediums.length === 0 ? (
        <Text style={[st.p, { color: c.muted }]}>No mediums are listed for this class yet. Please choose another available class or try again later.</Text>
      ) : null}

      <View style={st.actions}>
        <Btn testID="setup-save-curated" label="Save profile and start learning" busyLabel="Saving…" busy={props.saving}
          disabled={!canSave}
          onPress={() => {
            if (!canSave || stateId == null || boardId == null || classId == null || mediumId == null) return;
            void props.onFinal({ state_id: stateId, board_id: boardId, class_id: classId, medium_id: mediumId });
          }} />
        <Btn testID="setup-back-profile" variant="ghost" label="Back to profile" icon="arrow-left" disabled={busy} onPress={props.onBackToProfile} />
        <Btn testID="setup-use-own" variant="quiet" label="Use my own books" busyLabel="Saving…" busy={props.saving} disabled={busy} onPress={props.onUseOwn} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  shell: { borderRadius: 28, overflow: "hidden" },
  shape: { position: "absolute", width: 180, height: 180, borderRadius: 90 },
  accent: { height: 4 },
  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", marginTop: 4 },
  hello: { fontSize: 26, lineHeight: 32, fontWeight: "800", marginTop: 6 },
  side: { fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 16 },
  panel: { borderWidth: 1, borderRadius: 24, padding: 20, shadowColor: "#1e1b4b", shadowOpacity: 0.07, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  hidden: { display: "none" },
  stepLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 6 },
  h: { fontSize: 24, lineHeight: 30, fontWeight: "800", marginBottom: 8 },
  p: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  hint: { fontSize: 13, lineHeight: 18, marginTop: -6, marginBottom: 12 },
  actions: { gap: 10, marginTop: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: { fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 14 },
  agree: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 14 },
  cbHit: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  cb: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
