import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { setAudioModeAsync } from "expo-audio";
import { useAuth } from "@/context/auth";
import { ApiError } from "@/services/api";
import { parseExplainQuota, resolveTutorLanguage, withStudyAuth, type ExplainQuota, type StudyAnswerContext } from "@/services/studyResources";
import { streamTutor } from "@/services/tutorStream";
import type { PcmMessage, PcmNotice } from "@/services/tutorPcmEngine";
import type { TutorAudioHandle } from "@/components/study/TutorAudioHost";

export type TutorState = "idle" | "loading" | "playing" | "paused" | "replay";
export function useTutorAudio(context: StudyAnswerContext, token: string) {
  const { refreshAccessToken } = useAuth();
  const hostRef = useRef<TutorAudioHandle>(null);
  const [state, setState] = useState<TutorState>("idle");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [quotaDenied, setQuotaDenied] = useState<ExplainQuota | null>(null);
  const current = useRef({ id: 0, state: "idle" as TutorState, complete: false, generating: false, controller: null as AbortController | null });
  const ready = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);
  const stateFor = (next: TutorState) => { current.current.state = next; setState(next); };
  const send = (action: PcmMessage["action"], extra: Partial<PcmMessage> = {}) =>
    hostRef.current?.send({ id: current.current.id, action, ...extra });
  const stop = useCallback(() => {
    const value = current.current;
    const retain = value.complete;
    value.controller?.abort(); value.controller = null; value.generating = false;
    ready.current?.reject(new Error("Tutor cancelled.")); ready.current = null;
    hostRef.current?.send({ id: value.id, action: retain ? "stop" : "drop" });
    // Retained complete audio still belongs to this session ID.
    if (!retain) value.id++;
    value.state = retain ? "replay" : "idle";
    setState(value.state);
    if (!retain) setTranscript("");
  }, []);
  const onNotice = useCallback((notice: PcmNotice) => {
    const value = current.current;
    if (notice.id !== value.id) return;
    if (notice.type === "ready") { ready.current?.resolve(); ready.current = null; return; }
    if (notice.type === "error") {
      ready.current?.reject(new Error(notice.message)); ready.current = null;
      value.controller?.abort(); value.generating = false;
      if (notice.lost) value.complete = false;
      if (!value.complete) {
        hostRef.current?.send({ id: value.id, action: "drop" }); value.id++;
        setTranscript("");
      }
      value.state = value.complete ? "replay" : "idle";
      setState(value.state); setError(notice.message || "Tap Resume again to allow audio playback.");
      return;
    }
    if ((notice.type === "playing" || notice.type === "paused") && (value.state === "idle" || value.state === "replay")) return;
    const next = notice.type === "ended" ? (value.complete ? "replay" : value.state) : notice.type;
    value.state = next; setState(next);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", value => { if (value !== "active") stop(); });
    const hidden = () => { if (document.hidden) stop(); };
    if (Platform.OS === "web") document.addEventListener("visibilitychange", hidden);
    return () => {
      sub.remove(); if (Platform.OS === "web") document.removeEventListener("visibilitychange", hidden);
      const value = current.current;
      value.controller?.abort(); ready.current?.reject(new Error("Tutor closed.")); ready.current = null;
      hostRef.current?.send({ id: value.id, action: "drop" }); value.id++;
      value.complete = false; value.generating = false; value.state = "idle";
    };
  }, [stop, context.id, context.answer, context.language]);
  // The answer renderer keys this component by the frozen answer ID. Also clear
  // display state if an existing caller replaces content without remounting.
  useEffect(() => { setState("idle"); setTranscript(""); setError(null); setQuotaDenied(null); }, [context.id, context.answer, context.language]);

  const operate = async () => {
    const value = current.current;
    if (value.state === "playing") { stateFor("paused"); send("pause"); return; }
    if (value.state === "paused") { setError(null); send("resume"); return; }
    if (value.state === "loading") return;
    if (value.complete) { setError(null); stateFor("loading"); send("replay"); return; }
    value.id++; const id = value.id;
    const controller = new AbortController();
    value.controller = controller; value.generating = true; value.complete = false;
    setTranscript(""); setError(null); setQuotaDenied(null); stateFor("loading");
    const valid = () => value.id === id && !controller.signal.aborted;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // Start output from the tap, before the network. No recording permission.
      const initialized = new Promise<void>((resolve, reject) => {
        ready.current = { resolve, reject };
        timer = setTimeout(() => reject(new Error("Tutor audio did not initialize. Tap Tutor to try again.")), 12_000);
      });
      send("init");
      await Promise.all([initialized, Platform.OS !== "web" ? setAudioModeAsync({ playsInSilentMode: true,
        shouldPlayInBackground: false, interruptionMode: "doNotMix", shouldRouteThroughEarpiece: false }) : Promise.resolve()]);
      clearTimeout(timer);
      if (!valid()) return;
      await withStudyAuth(token, refreshAccessToken, accessToken => {
        if (!valid()) throw new Error("Tutor cancelled.");
        return streamTutor(accessToken, context.answer, context.tutorLanguage ?? resolveTutorLanguage(context.language, undefined, context.answer), event => {
          if (!valid()) return;
          if (event.type === "transcript") setTranscript(event.text);
          else if (event.type === "pcm") send("append", { audio: event.audio, rate: event.sample_rate });
        }, controller.signal);
      });
      if (!valid()) return;
      value.complete = true; value.generating = false; value.controller = null;
      send("complete");
      setRevision(x => x + 1);
    } catch (failure) {
      if (!valid()) return;
      send("drop"); value.id++; value.complete = false; value.generating = false; value.controller = null;
      stateFor("idle"); setTranscript("");
      if (failure instanceof ApiError && failure.statusCode === 429) {
        const detail = (failure.data as { detail?: unknown })?.detail;
        try { setQuotaDenied(parseExplainQuota(detail)); } catch { /* POST remains authoritative even with a minimal error envelope. */ }
      }
      setError(failure instanceof Error ? failure.message : "Tutor generation failed. Retry only when you choose.");
      setRevision(x => x + 1); // Display refresh only; never infer a charge/refund.
    } finally {
      clearTimeout(timer);
      if (value.id === id) ready.current = null;
    }
  };
  return { state, transcript, error, revision, quotaDenied, hostRef, onNotice, operate, stop,
    isBusy: () => ["loading", "playing", "paused"].includes(current.current.state),
    busy: state === "loading" || state === "playing" || state === "paused" };
}
