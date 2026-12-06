export type PcmMessage = { id: number; action: "init" | "append" | "complete" | "pause" | "resume" | "replay" | "stop" | "drop"; audio?: string; rate?: number };
export type PcmNotice = { id: number; type: "ready" | "playing" | "paused" | "ended" | "error"; message?: string; lost?: boolean };

/**
 * Self-contained engine: used directly on web and inside the installed native
 * WebView's audio runtime. No network, provider credentials, or microphone.
 */
// Literal source survives native Hermes bytecode builds; Function#toString
// is not a portable way to obtain JavaScript for a separate WebView runtime.
export const PCM_ENGINE_SOURCE = String.raw`function(notify) {
  let context = null, id = 0, next = 0, finished = false, paused = false;
  let retained = [], sources = [];
  let epoch = 0;
  function clear() {
    epoch++;
    sources.forEach(source => { source.onended = null; try { source.stop(); } catch {} });
    sources = [];
    next = 0;
  }
  function queue(buffer) {
    if (!context) throw new Error("Tutor audio is not ready.");
    const source = context.createBufferSource(), current = epoch;
    source.buffer = buffer;
    source.connect(context.destination);
    sources.push(source);
    const start = Math.max(next, context.currentTime + 0.04);
    next = start + buffer.duration;
    source.onended = () => {
      if (current !== epoch) return;
      sources = sources.filter(item => item !== source);
      source.disconnect();
      if (!sources.length && finished) notify({ id, type: "ended" });
    };
    source.start(start);
  }
  async function command(message) {
    if (message.action !== "init" && message.id !== id) return;
    try {
      if (message.action === "init") {
        clear();
        const old = context;
        context = null;
        void old?.close().catch(() => {});
        id = message.id; retained = []; finished = false; paused = false;
        const AudioCtor = globalThis.AudioContext
          ?? globalThis.webkitAudioContext;
        if (!AudioCtor) throw new Error("Progressive Tutor audio is unavailable on this device.");
        context = new AudioCtor();
        context.onstatechange = () => {
          if (context && context.state !== "running" && sources.length && !paused) {
            paused = true; notify({ id, type: "paused" });
          }
        };
        await context.resume();
        notify({ id: message.id, type: "ready" });
      } else if (message.action === "append") {
        const raw = atob(message.audio);
        const buffer = context.createBuffer(1, raw.length / 2, message.rate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
          const value = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8;
          samples[i] = (value >= 32768 ? value - 65536 : value) / 32768;
        }
        const first = retained.length === 0;
        retained.push(buffer); queue(buffer);
        if (first && !paused) {
          if (["suspended", "interrupted"].includes(String(context.state))) {
            paused = true; notify({ id, type: "paused" });
          } else notify({ id, type: "playing" });
        }
      } else if (message.action === "complete") {
        finished = true;
        if (!sources.length) notify({ id, type: "ended" });
      } else if (message.action === "pause") {
        paused = true; await context.suspend(); notify({ id: message.id, type: "paused" });
      } else if (message.action === "resume" || message.action === "replay") {
        if (message.action === "replay") { clear(); retained.forEach(queue); }
        paused = false; await context.resume(); notify({ id: message.id, type: "playing" });
      } else {
        clear();
        if (message.action === "drop" || !finished) { retained = []; finished = false; }
        if (context) await context.suspend();
        if (message.action === "drop") { await context?.close(); context = null; }
      }
    } catch (error) {
      if (message.id === id) notify({ id, type: "error", message: error instanceof Error ? error.message : "Tutor playback failed." });
    }
  }
  return { command };
}`;

export function createPcmEngine(notify: (notice: PcmNotice) => void): { command: (message: PcmMessage) => Promise<void> } {
  // Only the web adapter executes this factory. Native loads the same literal
  // directly as an inline script in its offline WebView, without evaluating it
  // in the Hermes application runtime.
  return new Function("notify", `return (${PCM_ENGINE_SOURCE})(notify);`)(notify);
}
