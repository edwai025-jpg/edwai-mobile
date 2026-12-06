const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");
class ApiError extends Error { constructor(message, statusCode, data) { super(message); this.statusCode = statusCode; this.data = data; } }
function load(file, extras = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: false },
  }).outputText, { exports, Uint8Array, TextDecoder, AbortController, atob, setTimeout, clearTimeout, ...extras });
  return exports;
}
function service(fetch) {
  return load("../services/tutorStream.ts", { require: name => name === "expo/fetch" ? { fetch }
    : { ApiError, resolveUrl: route => `https://fixture.invalid${route}` } });
}
const pcm = (sequence = 0, sample_rate = 24000, audio = "AACAfw==") => ({ type: "pcm", sequence, sample_rate, audio });
const line = event => `${JSON.stringify(event)}\n`;
const done = chunks => ({ type: "done", chunks });

test("progressive Tutor preserves equations and incremental multilingual UTF-8 without waiting for done", async () => {
  let url, options, observed = false;
  const answer = "**Energy** $E=mc^2$ and \\(v=-3\\,m/s\\)";
  const transcript = "తెలుగులో — हिंदी";
  const first = line({ type: "preparing" }) + line({ type: "transcript", text: transcript }) + line(pcm());
  const encoder = new TextEncoder(), chunks = [...encoder.encode(first)].map(byte => Uint8Array.of(byte));
  chunks.push(encoder.encode(line(pcm(1)) + line(done(2))));
  const events = [];
  const c = service(async (u, o) => {
    url = u; options = o;
    return new Response(new ReadableStream({ pull(controller) {
      if (chunks.length === 1) observed = events.some(event => event.type === "pcm");
      const bytes = chunks.shift();
      if (bytes) controller.enqueue(bytes); else controller.close();
    } }, { highWaterMark: 0 }), { headers: { "content-type": "application/x-ndjson" } });
  });
  await c.streamTutor("fixture-token", answer, "telugu", event => events.push(event), new AbortController().signal);
  assert.equal(observed, true);
  assert.equal(url, "https://fixture.invalid/api/explain?progressive=true");
  assert.deepEqual(JSON.parse(options.body), { text: answer, language: "telugu" });
  assert.equal(options.headers.Authorization, "Bearer fixture-token");
  assert.equal(events.find(event => event.type === "transcript").text, transcript);
  assert.equal(events.filter(event => event.type === "pcm").length, 2);
});
test("reader rejects malformed, incomplete, repeated, reordered or changing-rate audio", () => {
  const c = service();
  const invalid = [
    [pcm(1), done(1)], [pcm(), pcm(), done(2)], [pcm(), pcm(1, 16000), done(2)],
    [pcm(0, 7999), done(1)], [pcm(0, 48001), done(1)], [pcm(), done(2)],
    [done(0)], [pcm()], [pcm(), done(1), { type: "preparing" }],
    [pcm(0, 24000, "AA=="), done(1)], [pcm(0, 24000, "???="), done(1)],
    [{ type: "audio", audio: "legacy" }], [{ type: "transcript", text: 3 }],
  ];
  for (const events of invalid) {
    const reader = c.createTutorReader(() => {});
    assert.throws(() => { reader.push(events.map(line).join("")); reader.finish(); });
  }
  for (const suffix of ['{"type":"done","chunks":1}', "garbage\n"]) {
    const reader = c.createTutorReader(() => {});
    assert.throws(() => { reader.push(line(pcm()) + suffix); reader.finish(); });
  }
  const valid = c.createTutorReader(() => {});
  valid.push("\n" + line({ type: "preparing" }) + line({ type: "preparing" }) + line(pcm(0, 16000)) + line(done(1)) + "\r\n");
  valid.finish();
});
test("HTTP 200 stream errors and HTTP 429 structured errors never trigger fallback or duplicate POST", async () => {
  for (const status of [200, 429, 503]) {
    let calls = 0;
    const detail = { quota_exceeded: true, feature: "tutor_explanation", message: "Tutor-specific failure" };
    const c = service(async () => {
      calls++;
      return new Response(status === 200 ? line(pcm()) + line({ type: "error", status: 503, detail: detail.message })
        : JSON.stringify({ detail }), { status, headers: { "content-type": "application/x-ndjson" } });
    });
    await assert.rejects(c.streamTutor("fixture", "Answer", "english", () => {}, new AbortController().signal),
      error => error.message === detail.message && error.statusCode === (status === 200 ? 503 : status));
    assert.equal(calls, 1);
  }
});
test("empty/overlong answers are not truncated or posted, and legacy WAV success is rejected", async () => {
  let calls = 0;
  const c = service(async () => { calls++; return new Response("WAV", { headers: { "content-type": "audio/wav" } }); });
  for (const text of ["   ", "x".repeat(30001)]) {
    await assert.rejects(c.streamTutor("t", text, "english", () => {}, new AbortController().signal), /not been truncated/);
  }
  assert.equal(calls, 0);
  await assert.rejects(c.streamTutor("t", "Answer", "english", () => {}, new AbortController().signal), /unsupported response/);
  assert.equal(calls, 1);
});
test("a 401 event inside an accepted stream must not trigger authentication replay", async () => {
  const resources = load("../services/studyResources.ts", { require: () => ({ ApiError }) });
  let calls = 0, refreshes = 0;
  const c = service(async () => { calls++; return new Response(line({ type: "error", status: 401, detail: "Stream interrupted" }),
    { headers: { "content-type": "application/x-ndjson" } }); });
  await assert.rejects(resources.withStudyAuth("token", async () => { refreshes++; return "fresh"; },
    token => c.streamTutor(token, "Answer", "english", () => {}, new AbortController().signal)), /interrupted/);
  assert.equal(calls, 1); assert.equal(refreshes, 0);
});
test("PCM engine queues contiguous buffers, preserves pause while receiving, and replays locally only after completion", async () => {
  const scheduled = [], notices = [], contexts = [];
  class AudioContext {
    constructor() { this.currentTime = 1; contexts.push(this); }
    createBuffer(_channels, length, rate) { return { duration: length / rate, getChannelData: () => new Float32Array(length) }; }
    createBufferSource() {
      const source = { connect() {}, disconnect() {}, start: start => scheduled.push({ source, start, duration: source.buffer.duration }), stop() {} };
      return source;
    }
    async resume() { this.suspended = false; }
    async suspend() { this.suspended = true; }
    async close() {}
  }
  const c = load("../services/tutorPcmEngine.ts", { AudioContext, Float32Array });
  const engine = c.createPcmEngine(notice => notices.push(notice));
  const command = (action, extra) => engine.command({ id: 1, action, ...extra });
  await command("init");
  await command("append", { audio: pcm().audio, rate: 24000 });
  await command("pause");
  await command("append", { audio: pcm().audio, rate: 24000 });
  assert.equal(contexts[0].suspended, true);
  assert.equal(scheduled[1].start, scheduled[0].start + scheduled[0].duration);
  await command("complete");
  assert.equal(notices.at(-1).type, "paused");
  await command("resume");
  scheduled.slice(0, 2).forEach(({ source }) => source.onended());
  assert.equal(notices.at(-1).type, "ended");
  await command("stop"); await command("replay");
  assert.equal(scheduled.length, 4);
  await engine.command({ id: 0, action: "append", audio: pcm().audio, rate: 24000 });
  assert.equal(scheduled.length, 4);
});

test("Tutor balances distinguish packs, unknown packs and independent language hints", () => {
  const c = load("../services/studyResources.ts", { require: () => ({ ApiError }) });
  assert.equal(c.resolveTutorLanguage("Hindi", "Telugu", "English answer"), "hindi");
  assert.equal(c.resolveTutorLanguage("unknown", "Marathi Medium", "x"), "marathi");
  assert.equal(c.resolveTutorLanguage("Urdu", "Telugu", "اردو"), "telugu");
  assert.equal(c.resolveTutorLanguage(undefined, undefined, "తెలుగు"), "telugu");
  const q = c.parseExplainQuota({ allowed: true, used: 50, limit: 50, remaining: 0, monthly_remaining: 0, purchased_remaining: 7 });
  assert.equal(c.tutorBalanceLabel(q), "0/50 · 7 pack");
  assert.equal(c.tutorBalanceLabel({ ...q, purchased_remaining: null }), "0/50 · pack balance unavailable");
  assert.equal(c.tutorBalanceLabel({ ...q, purchased_balance_available: false }), "0/50 · pack balance unavailable");
  assert.equal(c.tutorQuotaExhausted({ ...q, allowed: false, purchased_remaining: null }), false);
  assert.equal(c.tutorQuotaExhausted({ ...q, allowed: false, purchased_remaining: 0 }), true);
});
