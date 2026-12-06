const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");
class ApiError extends Error { constructor(message, statusCode, data) { super(message); this.statusCode = statusCode; this.data = data; } }
function load(file, globals) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: false },
  }).outputText, { exports, Error, AbortController, setTimeout, clearTimeout, ...globals });
  return exports;
}
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness() {
  const slots = [], effects = [], commands = [], requests = [], context = {
    id: "frozen-answer", answer: "**Formula** $x=-3$ — हिंदी", language: "hindi",
  };
  let cursor = 0, result, session = 0;
  const same = (a, b) => a && b && a.length === b.length && a.every((value, i) => value === b[i]);
  const react = {
    useRef(initial) { const index = cursor++; return slots[index] ??= { current: initial }; },
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: initial };
      return [slots[index].value, next => { slots[index].value = typeof next === "function" ? next(slots[index].value) : next; }];
    },
    useCallback(fn, deps) {
      const index = cursor++;
      if (!same(slots[index]?.deps, deps)) slots[index] = { fn, deps };
      return slots[index].fn;
    },
    useEffect(fn, deps) {
      const index = cursor++;
      if (!same(slots[index]?.deps, deps)) {
        effects.push(() => { slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: fn() }; });
      }
    },
  };
  const resources = load("../services/studyResources.ts", { require: () => ({ ApiError }) });
  const module = load("../hooks/useTutorAudio.ts", {
    require: name => name === "react" ? react
      : name === "react-native" ? { Platform: { OS: "web" }, AppState: { addEventListener: () => ({ remove() {} }) } }
      : name === "expo-audio" ? { setAudioModeAsync: async () => {} }
      : name === "@/context/auth" ? { useAuth: () => ({ refreshAccessToken: async () => "fresh" }) }
      : name === "@/services/api" ? { ApiError }
      : name === "@/services/studyResources" ? resources
      : { streamTutor: (token, text, language, emit, signal) => new Promise((resolve, reject) => {
        requests.push({ token, text, language, emit, signal, resolve, reject });
        signal.addEventListener("abort", () => reject(new Error("Aborted")), { once: true });
      }) },
    document: { addEventListener() {}, removeEventListener() {}, hidden: false },
  });
  const host = { send(message) {
    commands.push(message); session = message.id;
    if (message.action === "init") result.onNotice({ id: session, type: "ready" });
  } };
  const render = () => {
    cursor = 0; result = module.useTutorAudio(context, "existing-token");
    result.hostRef.current = host;
    effects.splice(0).forEach(effect => effect());
    return result;
  };
  render();
  return { render, context, commands, requests, notice: type => result.onNotice({ id: session, type }),
    cleanup: () => slots.forEach(slot => slot?.cleanup?.()) };
}
test("Pause/Resume while generating and replay at zero quota never issue another POST", async () => {
  const h = harness();
  const generation = h.render().operate();
  await tick();
  assert.equal(h.requests.length, 1);
  const request = h.requests[0];
  assert.equal(request.text, h.context.answer);
  assert.equal(request.language, "hindi");
  request.emit({ type: "transcript", text: "हिंदी explanation" });
  request.emit({ type: "pcm", audio: "AAAA", sample_rate: 24000, sequence: 0 });
  h.notice("playing");
  await h.render().operate();
  assert.equal(h.render().state, "paused");
  assert.equal(request.signal.aborted, false);
  request.emit({ type: "pcm", audio: "AAAA", sample_rate: 24000, sequence: 1 });
  request.resolve(); await generation;
  assert.equal(h.render().state, "paused");
  assert.equal(h.render().revision, 1);
  assert.equal(h.commands.at(-1).action, "complete");
  await h.render().operate(); h.notice("playing"); h.notice("ended");
  assert.equal(h.render().state, "replay");
  await h.render().operate();
  assert.equal(h.commands.at(-1).action, "replay");
  assert.equal(h.requests.length, 1);
  h.cleanup();
});
test("Stop before first PCM aborts quietly; stale events cannot update a later explanation", async () => {
  const h = harness();
  const first = h.render().operate(); await tick();
  h.render().stop(); await first;
  assert.equal(h.requests[0].signal.aborted, true);
  assert.equal(h.render().state, "idle");
  assert.equal(h.render().error, null);
  const second = h.render().operate(); await tick();
  h.requests[0].emit({ type: "transcript", text: "STALE" });
  assert.equal(h.render().transcript, "");
  h.requests[1].emit({ type: "transcript", text: "Current" });
  h.requests[1].reject(new Error("Connection lost"));
  await second;
  assert.equal(h.render().transcript, "");
  assert.match(h.render().error, /Connection lost/);
  assert.equal(h.render().state, "idle");
  assert.equal(h.commands.filter(command => command.action === "complete").length, 0);
  h.cleanup();
});
test("answer change aborts the prior session, drops replay and clears transcript", async () => {
  const h = harness();
  const first = h.render().operate(); await tick();
  h.requests[0].emit({ type: "transcript", text: "Old" });
  h.context.answer = "A different answer"; h.context.id = "new-answer";
  h.render(); await first;
  assert.equal(h.requests[0].signal.aborted, true);
  assert.equal(h.render().transcript, "");
  assert.equal(h.render().state, "idle");
  assert.equal(h.commands.at(-1).action, "drop");
  h.cleanup();
});
test("nested Tutor quota failure preserves packs without requesting voice-question balance", async () => {
  const h = harness(), generation = h.render().operate();
  await tick();
  const detail = { allowed: false, used: 5, limit: 5, remaining: 0, purchased_remaining: null, quota_exceeded: true, message: "Tutor exhausted" };
  h.requests[0].reject(new ApiError(detail.message, 429, { detail }));
  await generation;
  assert.equal(h.render().quotaDenied.purchased_remaining, null);
  assert.equal(h.requests.length, 1);
  assert.equal(h.render().state, "idle");
  h.cleanup();
});
