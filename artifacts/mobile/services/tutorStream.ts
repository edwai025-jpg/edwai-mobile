import { fetch } from "expo/fetch";
import { ApiError, resolveUrl } from "./api";

export type TutorEvent = { type: "preparing" } | { type: "transcript"; text: string }
  | { type: "pcm"; sample_rate: number; audio: string; sequence: number };
function errorMessage(detail: unknown, fallback: string) {
  if (typeof detail === "string" && detail.trim()) return detail;
  const message = (detail as { message?: unknown } | null)?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

export function decodePcm(audio: unknown): Uint8Array {
  if (typeof audio !== "string" || !audio.length || audio.length % 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(audio)) {
    throw new Error("Tutor returned invalid audio.");
  }
  const binary = atob(audio);
  if (!binary.length || binary.length % 2) throw new Error("Tutor returned incomplete PCM samples.");
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

/** New UTF-8 fragments only, never cumulative responseText. No done means no replay. */
export function createTutorReader(onEvent: (event: TutorEvent) => void) {
  let pending = "", count = 0, rate = 0, completed = false;
  return {
    push(fragment: string) {
      pending += fragment;
      let newline: number;
      while ((newline = pending.indexOf("\n")) >= 0) {
        const line = pending.slice(0, newline).trim();
        pending = pending.slice(newline + 1);
        if (!line) continue;
        if (completed) throw new Error("Tutor sent data after completion.");
        let event;
        try { event = JSON.parse(line); } catch { throw new Error("Tutor returned an invalid stream."); }
        if (!event || typeof event !== "object") throw new Error("Tutor returned an invalid event.");
        if (event.type === "error") {
          throw new ApiError(errorMessage(event.detail, "Tutor audio could not be completed."),
            Number.isInteger(event.status) ? event.status : 503, { ...event, stream_started: true });
        }
        if (event.type === "done") {
          if (!count || !Number.isInteger(event.chunks) || event.chunks !== count) throw new Error("Tutor audio was incomplete.");
          completed = true;
          continue;
        }
        if (event.type === "pcm") {
          if (!Number.isInteger(event.sequence) || event.sequence !== count
            || !Number.isInteger(event.sample_rate) || event.sample_rate < 8000 || event.sample_rate > 48000
            || (rate && rate !== event.sample_rate)) throw new Error("Tutor audio arrived out of order or with an invalid sample rate.");
          decodePcm(event.audio);
          rate = event.sample_rate;
          count++;
        } else if (event.type === "transcript") {
          if (typeof event.text !== "string" || !event.text.trim()) throw new Error("Tutor returned an invalid transcript.");
        } else if (event.type !== "preparing") throw new Error("Tutor returned an unexpected event.");
        onEvent(event);
      }
    },
    finish() {
      if (pending.trim() || !completed) throw new Error("Tutor generation was interrupted. Check your Tutor balance before trying again.");
    },
  };
}

export async function streamTutor(token: string, text: string, language: string,
  onEvent: (event: TutorEvent) => void, signal: AbortSignal) {
  if (!text.trim() || text.length > 30_000) throw new Error("Tutor needs an answer between 1 and 30,000 characters. The answer has not been truncated.");
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  signal.addEventListener("abort", abort);
  const timer = setTimeout(abort, 285_000);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const response = await fetch(resolveUrl("/api/explain?progressive=true"), {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ text, language }), signal: controller.signal,
    });
    if (!response.ok) {
      const raw = await response.text();
      let data;
      try { data = JSON.parse(raw); } catch { data = { detail: raw }; }
      const detail = data?.detail;
      throw new ApiError(errorMessage(detail, `Tutor request failed (HTTP ${response.status}).`), response.status, data);
    }
    if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/x-ndjson")) {
      throw new Error("Tutor returned an unsupported response. No fallback generation was requested.");
    }
    reader = response.body?.getReader();
    if (!reader) throw new Error("Tutor streaming is unavailable.");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const parser = createTutorReader(onEvent);
    while (true) {
      const next = await reader.read();
      if (controller.signal.aborted) throw new Error("Tutor request cancelled.");
      if (next.done) break;
      parser.push(decoder.decode(next.value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.finish();
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted) throw new Error("Tutor generation timed out. Check your Tutor balance before generating again.");
    throw error;
  } finally {
    await reader?.cancel().catch(() => {});
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
