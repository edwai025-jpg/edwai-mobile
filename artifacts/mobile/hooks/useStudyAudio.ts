import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { useAuth } from "@/context/auth";
import { studyResources, withStudyAuth, type StudyAnswerContext, type StudyAudio } from "@/services/studyResources";
import { useTutorAudio, type TutorState } from "./useTutorAudio";

export type StudyPlaybackState = TutorState;
type AudioFile = { uri: string; dispose: () => Promise<void> };
async function storeAudio(audio: StudyAudio): Promise<AudioFile> {
  if (Platform.OS === "web") {
    const uri = URL.createObjectURL(new Blob([new Uint8Array(audio.bytes).buffer], { type: audio.mime }));
    return { uri, dispose: async () => URL.revokeObjectURL(uri) };
  }
  if (!FileSystem.cacheDirectory) throw new Error("Temporary audio storage is unavailable.");
  const suffix = audio.mime.includes("wav") || audio.mime === "audio/wave" ? "wav" : "mp3";
  const uri = `${FileSystem.cacheDirectory}study-audio-${Date.now()}-${Math.random().toString(36).slice(2)}.${suffix}`;
  let binary = "";
  for (let i = 0; i < audio.bytes.length; i += 8192) binary += String.fromCharCode(...audio.bytes.subarray(i, i + 8192));
  try { await FileSystem.writeAsStringAsync(uri, btoa(binary), { encoding: FileSystem.EncodingType.Base64 }); }
  catch (error) { await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); throw error; }
  return { uri, dispose: () => FileSystem.deleteAsync(uri, { idempotent: true }) };
}

/** Read Aloud keeps its existing file player; Tutor owns an ordered PCM session. */
export function useStudyAudio(context: StudyAnswerContext, accessToken: string) {
  const { refreshAccessToken } = useAuth();
  const tutor = useTutorAudio(context, accessToken);
  const tutorRef = useRef(tutor); tutorRef.current = tutor;
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [readState, setReadState] = useState<StudyPlaybackState>("idle");
  const readRef = useRef<StudyPlaybackState>("idle");
  const [error, setError] = useState<string | null>(null);
  const file = useRef<AudioFile | null>(null);
  const version = useRef(0), busy = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateFor = useCallback((value: StudyPlaybackState) => { readRef.current = value; setReadState(value); }, []);
  const clearTimer = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);
  const stopRead = useCallback(() => {
    version.current++; controller.current?.abort(); controller.current = null; busy.current = false; clearTimer();
    try { player.pause(); void player.seekTo(0).catch(() => {}); } catch {}
    stateFor("idle");
  }, [player, clearTimer, stateFor]);
  const stop = useCallback(() => { stopRead(); tutorRef.current.stop(); }, [stopRead]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => { if (state !== "active") stopRead(); });
    const hidden = () => { if (document.hidden) stopRead(); };
    if (Platform.OS === "web") document.addEventListener("visibilitychange", hidden);
    return () => {
      sub.remove(); if (Platform.OS === "web") document.removeEventListener("visibilitychange", hidden);
      version.current++; controller.current?.abort(); clearTimer();
      try { player.pause(); } catch {}
      void file.current?.dispose().catch(() => {}); file.current = null;
      busy.current = false; readRef.current = "idle";
    };
  }, [context.id, context.answer, player, stopRead, clearTimer]);
  useEffect(() => { setReadState("idle"); setError(null); }, [context.id, context.answer]);
  useEffect(() => {
    if (readRef.current === "idle") return;
    if (status.playbackState === "error") { stopRead(); setError("Audio playback failed. Tap Read Aloud to retry the downloaded file."); }
    else if (status.playing) { clearTimer(); stateFor("playing"); }
    else if (status.didJustFinish && readRef.current !== "loading") { clearTimer(); stateFor("idle"); }
    else if (readRef.current === "playing") stateFor("paused");
  }, [status.playing, status.didJustFinish, status.playbackState, stopRead, stateFor, clearTimer]);

  const read = async () => {
    if (busy.current || tutorRef.current.isBusy()) return;
    if (readRef.current === "playing") { player.pause(); stateFor("paused"); return; }
    const previous = readRef.current, id = ++version.current;
    const ctrl = new AbortController(); controller.current = ctrl;
    const valid = () => version.current === id && !ctrl.signal.aborted;
    busy.current = true; setError(null); stateFor("loading");
    try {
      if (!file.current) {
        const audio = await withStudyAuth(accessToken, refreshAccessToken,
          token => studyResources.audio(token, "read", context.answer, context.language, ctrl.signal));
        if (!valid()) return;
        const stored = await storeAudio(audio);
        if (!valid()) { await stored.dispose(); return; }
        file.current = stored;
      }
      if (Platform.OS !== "web") await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false,
        interruptionMode: "doNotMix", shouldRouteThroughEarpiece: false });
      if (!valid()) return;
      if (previous !== "paused") player.replace({ uri: file.current.uri });
      player.play();
      timer.current = setTimeout(() => {
        if (!valid() || readRef.current === "playing") return;
        stopRead(); setError("Audio could not start. Tap Read Aloud again; no new download is needed.");
      }, 15_000);
    } catch (failure) {
      if (valid()) { stateFor("idle"); setError(failure instanceof Error ? failure.message : "Could not load audio."); }
    } finally { if (id === version.current) busy.current = false; }
  };
  const startTutor = () => {
    if (busy.current || readRef.current !== "idle") return;
    setError(null); void tutorRef.current.operate();
  };
  return { readState, tutorState: tutor.state, transcript: tutor.transcript, error: error || tutor.error,
    generationRevision: tutor.revision, quotaDenied: tutor.quotaDenied,
    tutorHostRef: tutor.hostRef, onTutorNotice: tutor.onNotice,
    read, tutor: startTutor, stop };
}
